import { it, expect, describe } from 'vitest';
import { checkWord, patchSector, checkSector } from '../src/main/hid/hero';
import { ajSetting, rkPackets } from '../src/main/hid/extraGear';
import { rkModels, keysFor, rkMap } from '../src/shared/rk';

const original = Buffer.alloc(256, 255);
original.set([1, 0, 0, 32, 3, 206, 99, 0, 100, 0, 0, 0, 0]);
const buttons = [0x80010001, 0x80010002, 0x80010004, 0x80010008, 0x80010010, 0x90050000];
buttons.forEach((v, i) => original.writeUInt32BE(v, 32 + i * 4));
original.writeUInt16BE(checkWord(original), 254);
const base = {
  stages: [800, 25550, 25600, 0, 0],
  buttons,
  main: 0,
  shift: 0,
  rate: 1,
  mask: 139,
  crc: original.readUInt16BE(254),
  current: 800,
  interval: 1,
};

describe('G403 memory', () => {
  it('uses the standard CCITT-FALSE vector', () => expect(checkWord(Buffer.from('123456789'))).toBe(0x29b1));
  it('preserves unknown bytes across a binding change', () => {
    expect(patchSector(original, base, 139)).toEqual(original);
    const updated = patchSector(
      original,
      { ...base, buttons: buttons.map((v, i) => (i === 4 ? 0x80020106 : v)) },
      139,
    );
    expect(checkSector(updated).readUInt32BE(48)).toBe(0x80020106);
    expect(updated.subarray(52, 254)).toEqual(original.subarray(52, 254));
  });
  it('rejects stale drafts and invalid memory', () => {
    expect(() => patchSector(original, { ...base, crc: 1 }, 139)).toThrow();
    expect(() => checkSector(Buffer.alloc(256))).toThrow();
  });
  it('rejects removal of the last primary button', () => {
    expect(() => patchSector(original, { ...base, buttons: buttons.map(() => 0x80010002) }, 139)).toThrow();
  });
  it('rejects illegal rates, stages and sparse DPI tables', () => {
    for (const delta of [
      { rate: 3 },
      { shift: 4 },
      { stages: [450, 0, 800, 0, 0] },
      { stages: [850, 1337, 0, 0, 0] },
    ])
      expect(() => patchSector(original, { ...base, ...delta }, 139)).toThrow();
  });
});
describe('RK classic', () => {
  for (const pid of Object.keys(rkModels).map(Number))
    it('encodes all keys on ' + pid, () => {
      const keys = keysFor(pid);
      expect(keys.length).toBeGreaterThan(60);
      const frames = rkMap(pid, {});
      expect(frames).toHaveLength(9);
      expect([...frames[0].subarray(0, 5)]).toEqual([10, 9, 1, 1, 248]);
      expect(frames.every((f) => f.length === 65)).toBe(true);
      for (const row of keys.filter((k) => k[4] === 250)) expect(rkMap(pid, { [row[5]]: 65 })).toEqual(frames);
    });
  it('encodes effect controls and rejects invalid sleep', () => {
    const effect = { type: 'rkEffect' as const, color: '#102030', effect: 17, brightness: 3, speed: 5, sleep: 2 };
    expect([...rkPackets(200, effect)[0].slice(0, 14)]).toEqual([10, 1, 1, 2, 41, 17, 0, 5, 3, 16, 32, 48, 0, 2]);
    expect(() => rkPackets(200, { ...effect, sleep: 60 })).toThrow();
  });
});
it('encodes AJ DPI and prevents changing primary buttons', () => {
  const packet = ajSetting({ type: 'ajDpi', slot: 1, active: 1, stages: [400, 800, 1600] });
  expect(packet.readUInt16LE(11)).toBe(800);
  expect(packet[64]).toBe(packet.subarray(1, 64).reduce((a, b) => a + b, 0) & 127);
  const a = { type: 'ajKey' as const, slot: 0, key: 4, usage: 6, mods: 1 };
  expect([...ajSetting(a).subarray(9, 13)]).toEqual([0, 1, 6, 0]);
  expect(() => ajSetting({ ...a, key: 0 })).toThrow();
});
it('writes RK custom effect followed by model-indexed color packets', () => {
  const first = keysFor(0xc8)[0][5];
  const frames = rkPackets(0xc8, {
    type: 'rkColors',
    colors: { [first]: '#123456' },
    brightness: 3,
    speed: 2,
    sleep: 5,
  });
  expect(frames).toHaveLength(8);
  expect(frames[0][5]).toBe(14);
  expect([...frames[1].slice(0, 6)]).toEqual([10, 7, 1, 3, 126, 1]);
  const data = Buffer.concat(frames.slice(1).map((f, i) => Buffer.from(f.slice(i ? 3 : 6))));
  expect([...data.slice(first * 3, first * 3 + 3)]).toEqual([18, 52, 86]);
  expect(() =>
    rkPackets(0xc8, { type: 'rkColors', colors: { 999: '#123456' }, brightness: 3, speed: 2, sleep: 5 }),
  ).toThrow();
});
