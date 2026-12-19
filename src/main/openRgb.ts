import { Client, type Device } from 'openrgb-sdk/dist/index.js';
import type { Gear } from '../shared/gear';
import { parseColor } from './hid/gearLighting';

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Only use the loopback SDK on explicit request. Re-resolve the controller on
// every write because the server can reorder devices after a hotplug.
export async function openRgb(d: Gear, color?: string) {
  const client = new Client('Swordry', 6742, '127.0.0.1');
  let ended = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error('OpenRGB timeout')), 3500);
    client.on('error', reject);
  });
  async function send() {
    await client.connect(900);
    const controllers: Device[] = await client.getAllControllerData();
    const type = d.kind === 'keyboard' ? 5 : d.kind === 'mouse' ? 6 : 8;
    const matches = controllers.filter(c => {
      if (c.type !== type) return false;
      const pair = /vid_([0-9a-f]{4}).*pid_([0-9a-f]{4})/i.exec(c.location);
      if (pair && d.vid && d.pid) return parseInt(pair[1], 16) === d.vid && parseInt(pair[2], 16) === d.pid;
      return [c.name, (c.vendor ?? '') + c.name].some(n => key(n) === key(d.name));
    });
    const target = matches[0];
    if (ended || matches.length !== 1 || !target.colors.length ||
        !target.modes.some(m => /^direct$/i.test(m.name))) throw Error('OpenRGB Direct unavailable');
    if (color) {
      const [red, green, blue] = parseColor(color);
      client.setCustomMode(target.deviceId);
      client.updateLeds(target.deviceId, target.colors.map(() => ({ red, green, blue })));
    }
    return true;
  }
  try {
    return await Promise.race([send(), deadline]);
  } finally {
    ended = true;
    clearTimeout(timer);
    client.disconnect();
  }
}
