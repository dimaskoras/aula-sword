// Adapted from OpenKey rk-classic/keytable.ts, MIT. See resources/peripherals/OpenKey-LICENSE.txt.
import tables from './rkData.json';
/** Windows virtual-key code → [HID keyboard usage (or consumer usage for media keys), label]. */
const VK: Record<number, readonly [number, string, 'consumer'?]> = {
  0x08: [0x2a, 'Backspace'],
  0x09: [0x2b, 'Tab'],
  0x0d: [0x28, 'Enter'],
  0x13: [0x48, 'Pause'],
  0x14: [0x39, 'Caps'],
  0x1b: [0x29, 'Esc'],
  0x20: [0x2c, 'Space'],
  0x21: [0x4b, 'PgUp'],
  0x22: [0x4e, 'PgDn'],
  0x23: [0x4d, 'End'],
  0x24: [0x4a, 'Home'],
  0x25: [0x50, '←'],
  0x26: [0x52, '↑'],
  0x27: [0x4f, '→'],
  0x28: [0x51, '↓'],
  0x2c: [0x46, 'PrtSc'],
  0x2d: [0x49, 'Ins'],
  0x2e: [0x4c, 'Del'],
  0x5b: [0xe3, 'Win'],
  0x5c: [0xe7, 'Win'],
  0x5d: [0x65, 'Menu'],
  0x60: [0x62, 'Num 0'],
  0x6a: [0x55, 'Num *'],
  0x6b: [0x57, 'Num +'],
  0x6d: [0x56, 'Num -'],
  0x6e: [0x63, 'Num .'],
  0x6f: [0x54, 'Num /'],
  0x8d: [0xe9, 'Vol +', 'consumer'],
  0x8e: [0xea, 'Vol −', 'consumer'],
  0x8f: [0xe2, 'Mute', 'consumer'],
  0x90: [0x53, 'Num Lock'],
  0x91: [0x47, 'ScrLk'],
  0x99: [0x192, 'Calc', 'consumer'],
  0xa0: [0xe1, 'Shift'],
  0xa1: [0xe5, 'Shift'],
  0xa2: [0xe0, 'Ctrl'],
  0xa3: [0xe4, 'Ctrl'],
  0xa4: [0xe2, 'Alt'],
  0xa5: [0xe6, 'Alt'],
  0xad: [0xe2, 'Mute', 'consumer'],
  0xae: [0xea, 'Vol −', 'consumer'],
  0xaf: [0xe9, 'Vol +', 'consumer'],
  0xb0: [0xb5, 'Next', 'consumer'],
  0xb1: [0xb6, 'Prev', 'consumer'],
  0xb2: [0xb7, 'Stop', 'consumer'],
  0xb3: [0xcd, 'Play', 'consumer'],
  0xba: [0x33, ';'],
  0xbb: [0x2e, '='],
  0xbc: [0x36, ','],
  0xbd: [0x2d, '-'],
  0xbe: [0x37, '.'],
  0xbf: [0x38, '/'],
  0xc0: [0x35, '`'],
  0xdb: [0x2f, '['],
  0xdc: [0x31, '\\'],
  0xdd: [0x30, ']'],
  0xde: [0x34, "'"],
  0xe2: [0x64, '\\'],
  0xfd: [0x58, 'Num Enter'],
};
for (let i = 0; i < 26; i++) VK[0x41 + i] = [0x04 + i, String.fromCharCode(0x41 + i)];
for (let i = 1; i <= 9; i++) VK[0x30 + i] = [0x1d + i, String(i)];
VK[0x30] = [0x27, '0'];
for (let i = 0; i < 12; i++) VK[0x70 + i] = [0x3a + i, `F${i + 1}`];
for (let i = 1; i <= 9; i++) VK[0x60 + i] = [0x58 + i, `Num ${i}`];
export const FN_VK = 0xfa;
export const rkModels: Record<number, string> = {
  0xc8: 'RK84N',
  0x10d: 'RK84',
  0x4a: 'RK61',
  0x4c: 'RK87',
  0x56: 'RK100',
  0x64: 'RK68',
  0x4b: 'RK100',
};
export const keysFor = (pid: number) => (tables as Record<string, number[][]>)[pid.toString(16).padStart(4, '0')];
export const rkLabel = (v: number) => (v === FN_VK ? 'Fn' : (VK[v]?.[1] ?? '?'));
export const targets = Object.keys(VK).map(Number);
export function rkMap(pid: number, slots: Record<number, number>) {
  const data = new Uint8Array(556);
  for (const row of keysFor(pid)) {
    const vk = row[4],
      i = row[5];
    if (row.length !== 6 || (!VK[vk] && vk !== FN_VK)) throw Error('Layout');
    const target = vk === FN_VK ? vk : (slots[i] ?? vk);
    if (!Number.isInteger(target) || (target === FN_VK && vk !== FN_VK)) throw Error('Key');
    const [u, , media] = VK[target] ?? [0];
    if (target !== FN_VK && !u) throw Error('Unknown key');
    const code =
      target === FN_VK ? 0xb000 : media ? 0x01000000 | u : u >= 224 && u <= 231 ? (1 << (u - 224)) << 16 : u << 8;
    data.set([code >>> 24, code >>> 16, code >>> 8, code], i * 4);
  }
  let pos = 0;
  return Array.from({ length: 9 }, (_, i) => {
    const frame = new Uint8Array(65),
      head = i ? [10, 9, i + 1] : [10, 9, 1, 1, 248];
    frame.set(head);
    frame.set(data.subarray(pos, pos + 65 - head.length), head.length);
    pos += 65 - head.length;
    return frame;
  });
}
