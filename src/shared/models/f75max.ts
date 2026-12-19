import type { DeviceModel, KeyDef } from '../types';
import { F75_KEYS } from './f75.layout';
import { S75PRO } from './s75pro';

// F75 Max matrix slots by USB usage. The 75% key geometry is shared with F75,
// but the right modifiers, navigation column and matrix addresses differ.
// https://github.com/VitalyArt/Aula-F75-Max-Driver/tree/main/Sources/AulaCore
const matrix = new Map<number, number>();
function row(first: number, codes: number[]): void {
  codes.forEach((code, offset) => matrix.set(code, first + offset));
}
row(1, [0x29, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45]);
row(19, [0x35, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x2d, 0x2e]);
row(37, [0x2b, 0x14, 0x1a, 0x08, 0x15, 0x17, 0x1c, 0x18, 0x0c, 0x12, 0x13, 0x2f, 0x30]);
row(55, [0x39, 0x04, 0x16, 0x07, 0x09, 0x0a, 0x0b, 0x0d, 0x0e, 0x0f, 0x33, 0x34, 0x31]);
row(73, [0xe1, 0x1d, 0x1b, 0x06, 0x19, 0x05, 0x11, 0x10, 0x36, 0x37, 0x38, 0xe5, 0x28]);
row(91, [0xe0, 0xe3, 0xe2, 0x2c, 0xe6, 0xf0]);
row(99, [0x50, 0x51, 0x52, 0x4f, 0x2a]);
row(118, [0x4b, 0x4c, 0x4d, 0x4e]);

const layout: KeyDef[] = F75_KEYS.map(({ code, name, x, y, w, h }) => {
  if (code === 0xf0) { code = 0xe6; name = 'RAlt'; }
  else if (code === 0xe4) { code = 0xf0; name = 'FN'; }
  const idx = matrix.get(code)!;
  return { code, name, x, y, w, h, idx, light: idx };
}).sort((a, b) => a.y - b.y || a.x - b.x);

export const F75MAX: DeviceModel = {
  id: 'f75max', name: 'F75 Max', brand: 'AULA', kind: 'keyboard', protocol: 'aula04',
  productMatch: 'F[\\s_-]*75[\\s_-]*MAX(?![A-Z0-9])',
  bluetoothName: 'F[\\s_-]*75[\\s_-]*MAX(?![A-Z0-9])',
  usb: [
    { vendorId: 0x0c45, productId: 0x800a, role: 'usb', iface: 3, usagePage: 0xff13 },
    { vendorId: 0x05ac, productId: 0x024f, role: 'dongle', iface: 3, usagePage: 0xff59 },
  ],
  image: 'f75max', layout, verified: false,
  tagline: '75% keyboard with a 128×128 display',
  specs: [
    { label: 'Layout', value: '75% · 80 keys' },
    { label: 'Connectivity', value: 'USB-C · 2.4 GHz · Bluetooth' },
    { label: 'Screen', value: '128×128' },
  ],
  features: { lighting: true, perkey: true, keymap: true, fnLayer: true, macros: true,
    settings: true, battery: true, screen: true, clock: true },
  lightRange: S75PRO.lightRange, lightModes: S75PRO.lightModes, settings: S75PRO.settings,
  screen: { width: 128, height: 128, headLength: 256, maxFrames: 255, chunk: 4096 },
};
