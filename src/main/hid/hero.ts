import type { GearAction, MouseProfile } from '../../shared/gear';
import { transaction } from './transaction';
import { hidpp } from './gearLighting';
import type { HidPort } from './transport';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function checkWord(bytes: Buffer) {
  let crc = 65535;
  for (const v of bytes.subarray(0, 254)) {
    crc ^= v << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 32768 ? 0x1021 : 0)) & 65535;
  }
  return crc;
}
export function checkSector(b: Buffer) {
  if (b.length !== 256 || checkWord(b) !== b.readUInt16BE(254)) throw Error('Profile CRC');
  return b;
}
const isDpi = (v: number) => Number.isInteger(v) && v >= 100 && v <= 25600 && v % 50 === 0;
const isRate = (v: number, mask: number) => Number.isInteger(v) && v >= 1 && v <= 8 && !!(mask & (1 << (v - 1)));
export function patchSector(b: Buffer, p: MouseProfile, mask: number) {
  const out = Buffer.from(checkSector(b));
  if (p.crc !== b.readUInt16BE(254) || !isRate(p.rate, mask) || p.buttons.length !== 6 || p.stages.length !== 5)
    throw Error('Stale profile');
  const count = p.stages.filter(Boolean).length;
  if (![p.main, p.shift].every((i) => Number.isInteger(i) && i >= 0 && i < count)) throw Error('Stage');
  out.set([p.rate, p.main, p.shift]);
  for (let i = 0; i < 5; i++) {
    const v = p.stages[i];
    if (i < count ? !isDpi(v) : v !== 0) throw Error('DPI');
    out.writeUInt16LE(v, 3 + i * 2);
  }
  if (!p.buttons.includes(0x80010001)) throw Error('Left click required');
  for (let i = 0; i < 6; i++) {
    const v = p.buttons[i];
    if (v === b.readUInt32BE(32 + i * 4)) continue;
    const valid = [
      0x80000000, 0x80010001, 0x80010002, 0x80010004, 0x80010008, 0x80010010, 0x90030000, 0x90040000, 0x90050000,
      0x90060000, 0x90070000, 0x800300e2, 0x800300e9, 0x800300ea, 0x800300cd, 0x800300b5, 0x800300b6,
    ];
    if (
      !Number.isInteger(v) ||
      (!valid.includes(v) && !(v >= 0x80020004 && v <= 0x80020f73 && (v & 255) >= 4 && (v & 255) <= 115))
    )
      throw Error('Button');
    out.writeUInt32BE(v, 32 + i * 4);
  }
  out.writeUInt16BE(checkWord(out), 254);
  return out;
}

export async function hero(
  port: HidPort,
  a: Extract<GearAction, { type: 'profile' | 'dpi' | 'rate' | 'micLevel' }>,
  dir: string,
) {
  const q = hidpp(port);
  async function feature(id: number) {
    const [idx] = await q(0, 0, id >> 8, id & 255);
    if (!idx) throw Error('Unsupported HID++ feature');
    return idx;
  }
  const dpi = await feature(0x2201),
    rate = await feature(0x8060);
  const [mask] = await q(rate, 0);
  const readDpi = async () => (await q(dpi, 32, 0)).readUInt16BE(1);
  const readRate = async () => (await q(rate, 16))[0];
  if (a.type === 'dpi' && isDpi(a.value)) {
    await q(dpi, 48, 0, a.value >> 8, a.value & 255);
    const actual = await readDpi();
    if (actual !== a.value) throw Error('DPI not applied');
    return actual;
  }
  if (a.type === 'rate' && isRate(a.value, mask)) {
    await q(rate, 32, a.value);
    const actual = await readRate();
    if (actual !== a.value) throw Error('Rate not applied');
    return actual;
  }
  if (a.type !== 'profile') throw Error('Invalid setting');
  const idx = await feature(0x8100);
  const caps = await q(idx, 0);
  if (
    !caps.subarray(0, 9).equals(Buffer.from([1, 2, 1, 1, 1, 6, 7, 1, 0])) ||
    (await q(idx, 80, 0, 0, 0, 0)).readUInt16BE() !== 1
  )
    throw Error('Unsupported profile layout');
  async function read() {
    const chunks: Buffer[] = [];
    for (let i = 0; i < 256; i += 16) chunks.push(await q(idx, 80, 0, 1, 0, i));
    const block = checkSector(Buffer.concat(chunks));
    const stages = Array.from({ length: 5 }, (_, i) => block.readUInt16LE(3 + i * 2));
    const valid = stages.filter(Boolean).length;
    if (!valid || stages.some((v, i) => (i < valid ? !isDpi(v) : v !== 0)))
      throw Error('Invalid DPI stages in read-back');
    return block;
  }
  let b: Buffer;
  try {
    b = await read();
  } catch {
    b = await read();
  }
  if (a.save || a.restore) {
    if ((await q(idx, 32))[0] !== 1) throw Error('Onboard mode required');
    const backup = join(dir, 'G403-before.bin');
    const next = a.restore ? checkSector(await readFile(backup)) : patchSector(b, a.save!, mask);
    if (!b.equals(next)) {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'G403-' + Date.now() + '.bin'), b, { flag: 'wx' });
      if (!a.restore) await writeFile(backup, b);
      await transaction('G403', b, next, read, async block => {
        await q(idx, 96, 0, 1, 0, 0, 1, 0);
        for (let off = 0; off < 256; off += 16) await q(idx, 112, ...block.subarray(off, off + 16));
        await q(idx, 128);
      }, dir);
      b = next;
    }
  }
  return {
    stages: Array.from({ length: 5 }, (_, i) => b.readUInt16LE(3 + i * 2)),
    buttons: Array.from({ length: 6 }, (_, i) => b.readUInt32BE(32 + i * 4)),
    rate: b[0],
    main: b[1],
    shift: b[2],
    crc: b.readUInt16BE(254),
    current: await readDpi(),
    interval: await readRate(),
    mask,
  };
}
