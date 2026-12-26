import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { hardwareTransaction, checksum } from '../src/main/hid/transaction';
import { F75_KEYS } from '@shared/models/f75.layout';
import { encodeF75Binding, patchPerKey, PER_KEY_SIZE } from '@shared/protocols/g5kb';

it('encodes wired ANSI assignments and preserves other LED positions', () => {
  const a = F75_KEYS.find(key => key.name === 'A')!;
  expect(encodeF75Binding(a, { type: 'key', code: 4, mods: 1 })).toEqual(Uint8Array.of(0, 1, 0, 4));
  expect(encodeF75Binding(a, { type: 'media', usage: 0x223 })).toEqual(Uint8Array.of(2, 0, 2, 0x23));
  expect(() => encodeF75Binding(F75_KEYS.find(key => key.name === 'FN')!, { type: 'key', code: 4, mods: 0 })).toThrow('NOT_SUPPORTED');
  expect(() => encodeF75Binding(a, { type: 'macro', index: 0, mode: 0 })).toThrow('NOT_SUPPORTED');
  const original = new Uint8Array(PER_KEY_SIZE).fill(17);
  const planned = patchPerKey(original, F75_KEYS, { 4: [60, 100, 200] });
  expect([planned[9], planned[135], planned[261]]).toEqual([60, 100, 200]);
  expect([planned[0], planned[126], planned[252]]).toEqual([0, 0, 0]); // erased Esc
  expect([planned[125], planned[251], planned[377]]).toEqual([17, 17, 17]); // unmapped LED position
});

it('backs up both banks and verifies rollback when the second bank fails', async () => {
  const root = await mkdtemp(join(tmpdir(), 'f75-test-'));
  let live = [Buffer.of(1), Buffer.of(2)];
  const writes: [number, number][] = [];
  const banks = live.map((before, index) => ({
    before, after: Buffer.of(index + 3), read: async () => live[index],
    write: async (bytes: Uint8Array) => {
      live[index] = Buffer.from(bytes);
      writes.push([index, bytes[0]]);
      if (index === 1 && bytes[0] === 4) throw Error('Timeout after device applied the write');
    },
  }));
  try {
    await expect(hardwareTransaction('rgb', banks, root)).rejects.toThrow('Timeout');
    expect(live).toEqual([Buffer.of(1), Buffer.of(2)]);
    expect(writes).toEqual([[0, 3], [1, 4], [1, 2], [0, 1]]);
    const dir = join(root, 'backups', 'hardware', 'rgb');
    const files = await readdir(dir);
    const file = join(dir, files.find(name => name.endsWith('.bin'))!);
    const backup = await readFile(file);
    expect(backup).toEqual(Buffer.of(1, 2));
    expect(await readFile(file + '.sha256', 'utf8')).toBe(checksum(backup));
  } finally { await rm(root, { recursive: true }); }
});

it('rejects a stale snapshot and avoids blind rollback if the device disappears', async () => {
  const root = await mkdtemp(join(tmpdir(), 'f75-test-'));
  const before = Buffer.of(1), after = Buffer.of(2);
  const write = vi.fn(async () => { throw Error('Disconnected'); });
  try {
    await expect(hardwareTransaction('base', [{ before, after, read: async () => Buffer.of(3), write }], root))
      .rejects.toThrow('changed since backup');
    expect(write).not.toHaveBeenCalled();
    const read = vi.fn().mockResolvedValueOnce(before).mockRejectedValue(Error('Disconnected'));
    await expect(hardwareTransaction('base', [{ before, after, read, write }], root))
      .rejects.toThrow('UNKNOWN: hardware rollback unconfirmed');
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(after);
  } finally { await rm(root, { recursive: true }); }
});
