import type { KeyAction, Macro } from '@shared/types';

const MEDIA_VK: Record<number, number> = {
  0xcd: 0xb3, 0xb7: 0xb2, 0xb6: 0xb1, 0xb5: 0xb0, 0xe9: 0xaf, 0xea: 0xae, 0xe2: 0xad,
  0x192: 0xb7, 0x18a: 0xb4, 0x183: 0xb5, 0x194: 0xb6, 0x223: 0xac, 0x227: 0xa8,
  0x226: 0xa9, 0x224: 0xa6, 0x225: 0xa7, 0x22a: 0xab, 0x221: 0xaa,
};
const KEY_VK: Record<number, number> = {
  0x28: 0x0d, 0x29: 0x1b, 0x2a: 8, 0x2b: 9, 0x2c: 32, 0x2d: 0xbd, 0x2e: 0xbb,
  0x2f: 0xdb, 0x30: 0xdd, 0x31: 0xdc, 0x32: 0xe2, 0x33: 0xba, 0x34: 0xde, 0x35: 0xc0,
  0x36: 0xbc, 0x37: 0xbe, 0x38: 0xbf, 0x39: 0x14, 0x46: 0x2c, 0x47: 0x91, 0x48: 0x13,
  0x49: 0x2d, 0x4a: 0x24, 0x4b: 0x21, 0x4c: 0x2e, 0x4d: 0x23, 0x4e: 0x22,
  0x4f: 0x27, 0x50: 0x25, 0x51: 0x28, 0x52: 0x26, 0x53: 0x90, 0x54: 0x6f, 0x55: 0x6a,
  0x56: 0x6d, 0x57: 0x6b, 0x58: 0xd, 0x62: 0x60, 0x63: 0x6e, 0x64: 0xe2, 0x65: 0x5d,
  0xe0: 0xa2, 0xe1: 0xa0, 0xe2: 0xa4, 0xe3: 0x5b, 0xe4: 0xa3, 0xe5: 0xa1, 0xe6: 0xa5, 0xe7: 0x5c,
};
for (let i = 0; i < 26; i++) KEY_VK[4 + i] = 0x41 + i;
for (let i = 0; i < 9; i++) {
  KEY_VK[0x1e + i] = 0x31 + i;
  KEY_VK[0x59 + i] = 0x61 + i;
}
KEY_VK[0x27] = 0x30;
for (let i = 0; i < 12; i++) {
  KEY_VK[0x3a + i] = 0x70 + i;
  KEY_VK[0x68 + i] = 0x7c + i;
}

type Step = { down: string; up: string };
const key = (vk: number, ext = false): Step => ({ down: 'key '+vk+' '+Number(ext), up: 'key '+vk+' '+(Number(ext)+2) });
const hid = (code: number) => KEY_VK[code] ? key(KEY_VK[code],
  (code >= 0x49 && code <= 0x54) || [0x58,0x65,0xe3,0xe4,0xe6,0xe7].includes(code)) : undefined;
const click = (down: number, up: number, data = 0): Step => ({ down: 'mouse '+down+' '+data, up: 'mouse '+up+' '+data });
const mouse: Record<number, Step> = {
  1: click(2,4), 2: click(8,16), 3: click(32,64), 7: click(128,256,1), 8: click(128,256,2),
  4: click(2,4), 5: {down:'mouse 2048 120',up:''}, 6: {down:'mouse 2048 65416',up:''},
};
export const nativeMedia = (vk: number) => {
  const operation = key(vk, true);
  return [operation.down, operation.up];
};

export function knobAction(action: KeyAction, macros: Macro[]): (string | number)[] | undefined {
  switch (action.type) {
    case 'disable': return [];
    case 'media': return MEDIA_VK[action.usage] ? nativeMedia(MEDIA_VK[action.usage]) : undefined;
    case 'mouse': {
      const pair = mouse[action.id];
      return pair ? [...(action.id === 4 ? [pair.down,pair.up] : []), pair.down, pair.up].filter(Boolean) : undefined;
    }
    case 'key': {
      const pair = hid(action.code);
      if (!pair) return;
      const modifiers = Array.from({length:8},(_,i) => i)
        .filter(i => (action.mods & (1 << i)) !== 0 && action.code !== 0xe0 + i)
        .map(i => hid(0xe0 + i)!);
      return [...modifiers.map(m => m.down),pair.down,pair.up,...modifiers.reverse().map(m => m.up)];
    }
    case 'macro': {
      const macro = macros[action.index];
      if (!macro || (action.mode !== 0 && action.mode !== 1)) return;
      const repeats = action.mode === 1 ? Math.max(1, Math.min(20, action.loops ?? 1)) : 1;
      const steps: (string | number)[] = [];
      const held = new Map<string, Step>();
      for (const step of macro.steps.slice(0, 300)) {
        if (step.kind === 'delay') {
          steps.push(Math.max(0, Math.min(5000, step.ms ?? 0)));
          continue;
        }
        const code = step.code ?? 0;
        const pair = step.kind.startsWith('KEY') ? hid(code) : mouse[code === 2 ? 3 : code === 4 ? 2 : code];
        if (!pair) continue;
        if (step.kind.endsWith('DOWN')) {
          steps.push(pair.down);
          held.set(pair.down, pair);
        } else {
          steps.push(pair.up);
          held.delete(pair.down);
        }
      }
      steps.push(...[...held.values()].reverse().map(pair => pair.up));
      return Array.from({length:repeats}, () => steps).flat();
    }
    default: return undefined;
  }
}
