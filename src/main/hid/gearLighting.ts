import type { GearAction } from '../../shared/gear';
import type { HidPort } from './transport';

type Light = Extract<GearAction, { type: 'rgb' }>;
export function parseColor(color: string) {
  if (!/^#[a-f0-9]{6}$/i.test(color)) throw Error('RGB');
  return [...Buffer.from(color.slice(1), 'hex')];
}

export function ajFrame(rgb: number[]) {
  const frame = Buffer.alloc(65);
  const white = rgb.every((n) => n === 255);
  frame.set([5, 7, 1, 4, rgb.some(Boolean) ? 5 : 0, 7, ...(white ? [250, 250, 250] : rgb)]);
  frame[64] = frame.subarray(1, 64).reduce((a, b) => a + b, 0) & 127;
  return frame;
}

export function rkFrames(rgb: number[]) {
  const empty = new Set([23, 29, 41, 47, 71, 75, 76, 77, 82, 85, 86, 87]);
  const frames = Array.from({ length: 7 }, (_, i) => {
    const b = Buffer.alloc(65);
    b.set([10, 7, i + 1, i === 0 ? 6 : 0]);
    return b;
  });
  let frame = 0,
    pos = 5;
  for (let i = 0; i < 96; i++) {
    for (const byte of empty.has(i) ? [0, 0, 0] : rgb) {
      if (pos === 65) {
        frame++;
        pos = 3;
      }
      frames[frame][pos++] = byte;
    }
  }
  return frames;
}

// HID++ 2.0 COLOR_LED_EFFECTS. Match replies to the feature, function and software ID.
export function hidpp(port: Pick<HidPort, 'write' | 'nextInput'>) {
  async function request(index: number, fn: number, ...params: number[]) {
    const data = Buffer.alloc(19);
    data.set([255, index, fn | 7, ...params]);
    await port.write(17, data);
    const end = Date.now() + 600;
    while (Date.now() < end) {
      const r = await port.nextInput(Math.max(1, end - Date.now()));
      if (!r) break;
      if (r[0] !== 17 || r[1] !== 255) continue;
      if (r[2] === 255 && r[3] === index && r[4] === data[2]) throw Error('HID++ rejected');
      if (r.length >= 20 && r[2] === index && r[3] === data[2]) return r.subarray(4);
    }
    throw Error('HID++ timeout');
  }
  return request;
}
export async function g403(port: Pick<HidPort, 'write' | 'nextInput'>, light?: Light) {
  const request = hidpp(port);
  const [idx] = await request(0, 0, 128, 112);
  if (!idx || (await request(idx, 0))[0] !== 2) throw Error('Unsupported lighting');
  if (light?.mode === 'device') {
    await request(idx, 128, 0);
    return;
  }
  const effects: number[][] = [];
  for (let z = 0; z < 2; z++) {
    const count = (await request(idx, 16, z))[3];
    if (!count || count > 16) throw Error('Invalid LED list');
    effects[z] = [];
    for (let j = 0; j < count; j++) effects[z].push((await request(idx, 32, z, j)).readUInt16BE(2));
  }
  if (!light) return effects;
  const rgb = parseColor(light.color);
  const modes = {
    off: [0],
    static: [1, ...rgb, 2],
    cycle: [3, 0, 0, 0, 0, 0, 19, 136, 100],
    breathe: [10, ...rgb, 19, 136, 0, 100],
  };
  const [effect, ...args] = modes[light.mode];
  const zones = light.zone === -1 ? [0, 1] : [light.zone];
  if (zones.some((z) => !effects[z]?.includes(effect))) throw Error('Unsupported effect');
  await request(idx, 128, 1, 1);
  for (const z of zones) {
    const params=[z,effects[z].indexOf(effect),...args];
    if(light.persist){while(params.length<13)params.push(0);params[12]=1;}
    await request(idx,48,...params);
  }
}
