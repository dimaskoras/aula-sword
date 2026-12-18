import { app, dialog, shell } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import HID, { type Device } from 'node-hid';
import { bands, hasLights, headsets, nativeEq, type Gear, type GearAction } from '../shared/gear';
import { HidPort } from './hid/transport';
import { ajFrame, g403, parseColor, rkFrames } from './hid/gearLighting';

const exec = promisify(execFile);
const toolsDir = () =>
  join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'peripherals');
const run = async (file: string, args: string[]) =>
  (await exec(file, args, { windowsHide: true, timeout: 20000 })).stdout;
const photo = (name: string) => (name.startsWith('G PRO') ? 'pro' + name.replace(/\D/g, '') : name.toLowerCase());
type Found = Gear & { device: Device };

export function identify(d: Device): Found | undefined {
  const { vendorId: v, productId: pid, usagePage: p, usage: u } = d;
  const make = (name: string, driver: Gear['driver'], image: string, link: Gear['link'] = 'USB'): Found => ({
    id: [v, pid].join('-'),
    name,
    photo: image,
    driver,
    link,
    pid,
    device: d,
  });
  if (v === 0x046d) {
    if (pid === 0xc08f && p === 0xff00 && u === 2) return make('Logitech G403 HERO', 'g403', 'g403');
    const name = headsets[pid];
    if (name === 'G435') {
      if (p === (pid === 0x0acb ? 0xffc0 : 0xff00)) return make('Logitech G435', 'g435', 'g435', 'LIGHTSPEED');
    } else if (name) return make('Logitech ' + name, 'hc', photo(name), 'USB');
  }
  if (
    v === 0x258a &&
    pid === 0xc8 &&
    p === 0xff00 &&
    u === 1 &&
    /col05/i.test(d.path ?? '') &&
    /RK /i.test(d.product ?? '')
  )
    return make('Royal Kludge RK84N', 'rk84', 'rk84');
  if (p !== 0xffff || u !== 2) return;
  if (
    v === 0x3151 &&
    [0x5007, 0x4026, 0x4027, 0x5008].includes(pid) &&
    !/AJ179/i.test(d.product ?? '') &&
    (pid !== 0x5008 || /AJ159/i.test(d.product ?? ''))
  )
    return make('AJAZZ AJ159 APEX', 'aj', 'aj159', pid === 0x5008 ? 'USB' : '2.4 GHz');
  if (v === 0x3554 && [0xf500, 0xf501].includes(pid) && /AJAZZ|AJ199/i.test(d.product ?? ''))
    return make('AJAZZ AJ199', 'aj', 'aj199', pid === 0xf500 ? 'USB' : '2.4 GHz');
  if (v === 0x248a && [0x5c2e, 0x5d2e, 0x5e2e, 0x5c2f].includes(pid) && /AJAZZ|AJ1[357]9/i.test(d.product ?? ''))
    return make('AJAZZ AJ139 / AJ159 / AJ179', 'aj', 'aj159', pid === 0x5c2f ? '2.4 GHz' : 'USB');
}

async function usb() {
  const list = new Map<string, Found>();
  const ambiguous = new Set<string>();
  for (const d of await HID.devicesAsync()) {
    const found = identify(d);
    if (!found || !d.path) continue;
    if (list.has(found.id) && found.driver !== 'hc') ambiguous.add(found.id);
    list.set(found.id, found);
  }
  for (const id of ambiguous) list.delete(id);
  return list;
}
let bluetooth: Gear[] = [];
let nextBT = 0;
export async function scanGear(): Promise<Gear[]> {
  if (process.env.AULA_SIM_ONLY)
    return process.env.AULA_GEAR_PREVIEW
      ? [
          {
            id: 'demo-mouse',
            name: 'Logitech G403 HERO',
            driver: 'g403',
            pid: 0xc08f,
            link: 'USB',
            photo: 'g403',
          },
          {
            id: 'demo-headset',
            name: 'Logitech G435',
            driver: 'g435',
            pid: 0x0acb,
            link: 'LIGHTSPEED',
            photo: 'g435',
          },
        ]
      : [];
  const devices = [...(await usb()).values()].map(({ device, ...gear }) => gear);
  if (process.platform === 'win32' && Date.now() >= nextBT) {
    nextBT = Date.now() + 30000;
    try {
      void run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        join(toolsDir(), 'bluetooth.ps1'),
      ])
        .then((raw) => {
          const rows: { name: string; battery: number | null }[] = JSON.parse(raw);
          bluetooth = rows.map(({ name, battery }, i) => ({
            id: 'bt-' + name + i,
            name: 'Logitech ' + name,
            photo: photo(name),
            link: 'Bluetooth',
            driver: 'bt',
            pid: 0,
            battery,
          }));
        })
        .catch(() => {
          bluetooth = [];
        });
    } catch {
      bluetooth = [];
    }
  }
  return [...devices, ...bluetooth];
}
export function batteryValue(raw: string, g435 = false) {
  const m = g435
    ? raw.match(/^\s*(\d{1,3})%\s+\(\d+ mV\)/)
    : raw.match(/^DEVICE_0_BATTERY_LEVEL=["']?(\d{1,3})["']?\s*$/m);
  if (!m || +m[1] > 100 || /BATTERY_STATUS=.*(UNAVAILABLE|OFFLINE|DISCONNECTED)/i.test(raw))
    throw Error('Unavailable');
  return +m[1];
}
export function curve(gains: number[]) {
  if (
    !Array.isArray(gains) ||
    gains.length !== 10 ||
    !bands.every((_, i) => Number.isInteger(gains[i]) && Math.abs(gains[i]) <= 6)
  )
    throw Error('EQ');
  return (
    'Preamp: ' +
    -Math.max(0, ...gains) +
    ' dB\r\nGraphicEQ: ' +
    bands.map((hz, i) => hz + ' ' + gains[i]).join('; ') +
    '\r\n'
  );
}
let rkTimer: NodeJS.Timeout | undefined;
let rkPort: HidPort | undefined;
export async function stopRK() {
  clearInterval(rkTimer);
  const old = rkPort;
  rkPort = undefined;
  await old?.close();
}
async function lighting(found: Found, a: Extract<GearAction, { type: 'rgb' }>) {
  const rgb = parseColor(a.color);
  if (found.driver === 'rk84') {
    await stopRK();
    if (a.mode === 'device') return;
  }
  const port = await HidPort.open(found.device);
  try {
    if (found.driver === 'g403') {
      await g403(port, a);
      return;
    }
    if (!['off', 'static'].includes(a.mode)) throw Error('Mode');
    const color = a.mode === 'off' ? [0, 0, 0] : rgb;
    if (found.driver === 'aj') await port.write(5, ajFrame(color).subarray(1));
    else if (found.driver === 'rk84') {
      const frames = rkFrames(color);
      const send = async () => {
        for (const f of frames) await port.sendFeatureRaw(f);
      };
      await send();
      rkPort = port;
      let active = false;
      rkTimer = setInterval(() => {
        if (active) return;
        active = true;
        void send()
          .catch(() => {
            if (rkPort === port) void stopRK();
          })
          .finally(() => {
            active = false;
          });
      }, 950);
    } else throw Error('Unsupported');
  } finally {
    if (port !== rkPort) await port.close();
  }
}

let busy = false;
export async function controlGear(id: string, a: GearAction) {
  if (process.env.AULA_SIM_ONLY) throw Error('Preview');
  if (busy) throw Error('Busy');
  busy = true;
  try {
    const devices = await usb();
    const found = devices.get(id);
    const d = found ?? bluetooth.find((item) => item.id === id);
    if (!d) throw Error('Disconnected');
    if (a.type === 'rgb' && found && ['g403', 'rk84', 'aj'].includes(d.driver)) return await lighting(found, a);
    if (!['hc', 'g435', 'bt'].includes(d.driver)) throw Error('Unsupported');
    if (d.photo === 'g435' && (a.type === 'volume' || a.type === 'mute')) {
      if (!Number.isInteger(a.value) || a.value < -1 || a.value > (a.type === 'mute' ? 1 : 100))
        throw Error('Value');
      const raw = await run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        join(toolsDir(), 'audio.ps1'),
        a.type === 'mute' ? 'Capture' : 'Render',
        String(a.value),
      ]);
      if (!/^\d+$/.test(raw.trim())) throw Error('Audio');
      return Number(raw);
    }
    if (a.type === 'sound' || a.type === 'mic') {
      await shell.openExternal(
        a.type === 'mic' ? 'ms-settings:sound-defaultinputproperties' : 'ms-settings:sound',
      );
      return;
    }
    if (a.type === 'export') {
      const contents = curve(a.gains);
      const result = await dialog.showSaveDialog({
        defaultPath: 'Aula-Sword-' + d.photo + '.txt',
        filters: [{ name: 'Equalizer APO', extensions: ['txt'] }],
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(result.filePath, contents);
      return true;
    }
    if (d.driver === 'g435' && a.type === 'battery') {
      if ([...devices.values()].filter((x) => x.driver === 'g435').length !== 1) throw Error('Multiple dongles');
      return batteryValue(await run(join(toolsDir(), 'g435-tray.exe'), ['--once']), true);
    }
    if (d.driver === 'hc') {
      const hc = (...args: string[]) =>
        run(join(toolsDir(), 'hc.exe'), ['-d', '046d:' + d.pid.toString(16).padStart(4, '0'), ...args]);
      if (a.type === 'battery') return batteryValue(await hc('-b', '-o', 'env'));
      if (a.type === 'eq' && nativeEq(d.pid)) {
        curve(a.gains);
        await hc('-e', a.gains.join(','));
        return;
      }
      if (a.type === 'lights' && hasLights(d.pid) && [0, 1].includes(a.value)) {
        await hc('-l', String(a.value));
        return;
      }
      if (a.type === 'sidetone' && Number.isInteger(a.value) && a.value >= 0 && a.value <= 128) {
        await hc('-s', String(a.value));
        return;
      }
    }
    throw Error('Unsupported');
  } finally {
    busy = false;
  }
}
