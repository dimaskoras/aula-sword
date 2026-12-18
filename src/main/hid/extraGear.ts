import type { GearAction } from '../../shared/gear';
import { parseColor } from './gearLighting';
import { keysFor, rkMap } from '../../shared/rk';
const between = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

export function rkPackets(pid: number, a: Extract<GearAction, { type: 'rkKeys' | 'rkEffect' | 'rkColors' }>) {
  if (a.type === 'rkKeys') return rkMap(pid, a.keys);
  if (a.type === 'rkColors') {
    if (!between(a.speed, 1, 5) || !between(a.brightness, 1, 5) || !between(a.sleep, 1, 5)) throw Error('Effect');
    const data = Buffer.alloc(431);
    const valid = new Set(keysFor(pid).map((k) => k[5]));
    for (const [key, color] of Object.entries(a.colors)) {
      const i = Number(key);
      if (!valid.has(i) || i * 3 + 3 > data.length) throw Error('LED index');
      data.set(parseColor(color), i * 3);
    }
    const effect = Buffer.alloc(65);
    effect.set([10, 1, 1, 2, 41, 14, 0, a.speed, a.brightness, 0, 0, 0, 0, a.sleep]);
    let offset = 0;
    const packets = Array.from({ length: 7 }, (_, i) => {
      const b = Buffer.alloc(65);
      const header = i ? [10, 7, i + 1] : [10, 7, 1, 3, 126, 1];
      b.set(header);
      b.set(data.subarray(offset, offset + 65 - header.length), header.length);
      offset += 65 - header.length;
      return b;
    });
    return [effect, ...packets];
  }
  if (
    !between(a.effect, 1, 21) ||
    a.effect === 14 ||
    !between(a.speed, 1, 5) ||
    !between(a.brightness, 1, 5) ||
    !between(a.sleep, 1, 5)
  )
    throw Error('Effect');
  const b = Buffer.alloc(65);
  b.set([10, 1, 1, 2, 41, a.effect, 0, a.speed, a.brightness, ...parseColor(a.color), 0, a.sleep]);
  return [b];
}

export function ajSetting(a: Extract<GearAction, { type: 'ajDpi' | 'ajKey' }>) {
  if (!between(a.slot, 0, 2)) throw Error('Slot');
  const b = Buffer.alloc(65);
  if (a.type === 'ajDpi') {
    if (!Array.isArray(a.stages) || !between(a.stages.length, 1, 7) || !between(a.active, 0, a.stages.length - 1))
      throw Error('Stage');
    b.set([5, 0x54, a.slot, a.active, a.stages.length]);
    for (let i = 0; i < a.stages.length; i++) {
      const v = a.stages[i];
      if (!between(v, 100, 16000) || v % 50 !== 0) throw Error('DPI');
      b.writeUInt16LE(v, 9 + 2 * i);
      b.set(
        [
          [0, 170, 255],
          [30, 220, 100],
          [255, 180, 0],
          [255, 60, 35],
          [180, 80, 255],
          [255, 120, 190],
          [50, 240, 240],
        ][i],
        41 + i * 3,
      );
    }
  } else {
    if (!between(a.key, 2, 5) || !between(a.usage, 4, 115) || !between(a.mods, 0, 15)) throw Error('Key');
    b.set([5, 0x50, a.slot, a.key]);
    b.set([0, a.mods, a.usage, 0], 9);
  }
  b[64] = b.subarray(1, 64).reduce((s, x) => s + x, 0) & 127;
  return b;
}
