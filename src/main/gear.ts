import { app, dialog, shell } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import HID, { type Device } from 'node-hid';
import { bands, hasLights, headsets, nativeEq, type Gear, type GearAction } from '../shared/gear';
import catalog from '../shared/deviceCatalog.json';
import { modelForIds } from '../shared/models';
import { yjx } from './hid/yjx';
import { rkModels } from '../shared/rk';
import { rkPackets, ajSetting } from './hid/extraGear';
import { hero } from './hid/hero';
import { HidPort } from './hid/transport';
import { ajFrame, g403, parseColor, rkFrames } from './hid/gearLighting';

const exec = promisify(execFile);
const toolsDir = () =>
  join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'peripherals');
const run = async (file: string, args: string[]) =>
  (await exec(file, args, { windowsHide: true, timeout: 20000 })).stdout;
const photo = (name: string) => (name.startsWith('G PRO') ? 'pro' + name.replace(/\D/g, '') : name.toLowerCase());
type Found = Gear & { device: Device };
type CatalogEntry = (typeof catalog.models)[number];
let additionalModels: CatalogEntry[] = [];
async function loadAdditionalModels() {
  try {
    const rows = JSON.parse(await readFile(join(app.getPath('userData'), 'devices.json'), 'utf8'));
    if (!Array.isArray(rows)) throw Error('catalog');
    additionalModels = rows.filter(
      (m) =>
        Number.isInteger(m.vid) &&
        m.vid > 0 &&
        m.vid <= 65535 &&
        Number.isInteger(m.pid) &&
        m.pid >= 0 &&
        m.pid <= 65535 &&
        typeof m.name === 'string' &&
        ['generic', 'hc', 'g435', 'g403', 'yjx'].includes(m.driver) &&
        ['keyboard', 'mouse', 'headset', 'other'].includes(m.kind) &&
        (!m.capabilities || Array.isArray(m.capabilities)),
    );
  } catch {
    additionalModels = [];
  }
}

export function identify(d: Device): Found | undefined {
  const { vendorId: v, productId: pid, usagePage: p, usage: u } = d;
  const make = (name: string, driver: Gear['driver'], image: string, link: Gear['link'] = 'USB'): Found => ({
    id: [v, pid].join('-'),
    name,
    photo: image,
    driver,
    link,
    pid,
    vid: v,
    kind:
      driver === 'rk84'
        ? 'keyboard'
        : ['g403', 'aj', 'yjx'].includes(driver)
          ? 'mouse'
          : ['g435', 'hc', 'bt'].includes(driver)
            ? 'headset'
            : 'other',
    device: d,
  });
  if (modelForIds(v, pid)) return;
  const entry = [...catalog.models, ...additionalModels].find((m) => m.vid === v && m.pid === pid);
  if (entry?.driver === 'yjx' && p === 0xff01)
    return make(entry.name, 'yjx', 'aj139', v === 0xa8a5 ? '2.4 GHz' : 'USB');
  if (entry?.driver === 'g435') return make(entry.name, 'g435', entry.photo ?? 'g435', 'LIGHTSPEED');
  if (entry?.driver === 'g403')
    return p === entry.usagePage && u === entry.usage
      ? make(entry.name, 'g403', entry.photo ?? 'g403')
      : undefined;
  if (entry?.driver === 'generic')
    return { ...make(entry.name, 'generic', entry.photo ?? ''), kind: entry.kind as Gear['kind'] };
  if (entry?.driver === 'hc') return { ...make(entry.name, 'hc', '', 'USB'), capabilities: entry.capabilities };
  if (v === 0x046d) {
    if (pid === 0xc08f) return p === 0xff00 && u === 2 ? make('Logitech G403 HERO', 'g403', 'g403') : undefined;
    const name = headsets[pid];
    if (name === 'G435') {
      return make('Logitech G435', 'g435', 'g435', 'LIGHTSPEED');
    } else if (name) return make('Logitech ' + name, 'hc', photo(name), 'USB');
  }
  if (
    v === 0x258a &&
    rkModels[pid] &&
    (p === 0xff00 || (p === 1 && u === 128)) &&
    /RK |Royal Kludge|RK[0-9]/i.test(d.product ?? '')
  )
    return make('Royal Kludge ' + rkModels[pid], 'rk84', rkModels[pid].toLowerCase().replace(/n$/, ''));
  if (p !== 0xffff || u !== 2) return genericDevice(d);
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
  return genericDevice(d);
}

function genericDevice(d: Device): Found | undefined {
  const { vendorId: vid, productId: pid, usagePage: p, usage: u } = d;
  const name = d.product?.trim() || '';
  const display = [d.manufacturer, name].filter(Boolean).join(' ');
  const brand =
    catalog.brands.find((b) => display.toLowerCase().includes(b.toLowerCase())) ??
    (catalog.vendorNames as Record<string, string>)[vid];
  const kind = /headset|headphone|arctis|cloud wireless|earbuds/i.test(name)
    ? 'headset'
    : /keyboard/i.test(name)
      ? 'keyboard'
      : /mouse/i.test(name)
        ? 'mouse'
        : p === 1 && u === 2
          ? 'mouse'
          : p === 1 && u === 6
            ? 'keyboard'
            : undefined;
  if (!kind && !brand) return;
  if (!kind) return; // Avoid unrelated branded docks and monitors.
  const label = brand && name && !name.toLowerCase().includes(brand.toLowerCase()) ? brand + ' ' + name : name;
  return {
    id: [vid, pid].join('-'),
    vid,
    pid,
    driver: 'generic',
    kind,
    brand,
    name: brand ? label || brand : 'Unknown device' + (name ? ' · ' + name : ''),
    photo: '',
    link: 'USB',
    device: d,
  };
}

let checkedRK = { key: '', paths: new Set<string>() };
async function rkInterfaces(devices: Device[]) {
  const paths = devices
    .filter((d) => d.path && identify(d)?.driver === 'rk84')
    .map((d) => d.path!)
    .sort();
  const key = JSON.stringify(paths);
  if (!paths.length) {
    checkedRK = { key: '', paths: new Set() };
    return checkedRK.paths;
  }
  if (checkedRK.key === key) return checkedRK.paths;
  const supported = new Set<string>();
  try {
    const result = await run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(toolsDir(), 'rk-channel.ps1'),
      Buffer.from(key).toString('base64'),
    ]);
    for (const i of JSON.parse(result)) if (paths[i]) supported.add(paths[i]);
  } catch {
    /* Only the documented RK84N fallback below is usable without a descriptor. */
  }
  for (const path of paths)
    if (/pid_00c8.*col05/i.test(path) && ![...supported].some((s) => /pid_00c8/i.test(s))) supported.add(path);
  checkedRK = { key, paths: supported };
  return supported;
}

async function usb() {
  const list = new Map<string, Found>();
  const ambiguous = new Set<string>();
  const devices = await HID.devicesAsync();
  const channels = await rkInterfaces(devices);
  for (const d of devices) {
    const found = identify(d);
    if (!found || !d.path || (found.driver === 'rk84' && !channels.has(d.path))) continue;
    const previous = list.get(found.id);
    if (previous) {
      if (found.driver === 'generic' && previous.driver !== 'generic') continue;
      if (found.driver !== 'generic' && previous.driver === 'generic') {
        list.set(found.id, found);
        continue;
      }
      if (['hc', 'g435', 'generic'].includes(found.driver)) {
        if (found.driver === 'generic' && previous.kind === 'mouse' && found.kind === 'keyboard') continue;
      } else ambiguous.add(found.id);
    }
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
  await loadAdditionalModels();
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
          const rows: { name: string; battery: number | null; link: Gear['link'] }[] = JSON.parse(raw);
          bluetooth = rows.map(({ name, battery, link }, i) => {
            const logitech = /^Logitech G/i.test(name);
            const kind = /mouse/i.test(name)
              ? 'mouse'
              : /keyboard/i.test(name)
                ? 'keyboard'
                : logitech || /headset|headphone|arctis|buds/i.test(name)
                  ? 'headset'
                  : 'other';
            return {
              id: 'bt-' + name + i,
              name,
              photo: logitech ? photo(name.replace(/^Logitech /i, '')) : '',
              link,
              driver: logitech ? 'bt' : 'generic',
              kind,
              pid: 0,
              battery,
            };
          });
        })
        .catch(() => {
          bluetooth = [];
        });
    } catch {
      bluetooth = [];
    }
  }
  return [
    ...devices,
    ...bluetooth.filter(
      (d) => !(d.photo === 'g435' && d.link === 'Windows audio' && devices.some((x) => x.driver === 'g435')),
    ),
  ];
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
    if (found && d.driver === 'g403' && (a.type === 'profile' || a.type === 'dpi' || a.type === 'rate')) {
      const port = await HidPort.open(found.device);
      try {
        return await hero(port, a, join(app.getPath('userData'), 'backups', 'G403'));
      } finally {
        await port.close();
      }
    }
    if (found && d.driver === 'rk84' && (a.type === 'rkKeys' || a.type === 'rkEffect' || a.type === 'rkColors')) {
      const frames = rkPackets(d.pid, a);
      await stopRK();
      const p = await HidPort.open(found.device);
      try {
        for (const frame of frames) await p.sendFeatureRaw(frame);
      } finally {
        await p.close();
      }
      return;
    }
    if (found && d.driver === 'aj' && (a.type === 'ajKey' || a.type === 'ajDpi')) {
      const frame = ajSetting(a);
      const p = await HidPort.open(found.device);
      try {
        await p.write(5, frame.subarray(1));
      } finally {
        await p.close();
      }
      return;
    }
    if (a.type === 'rgb' && d.driver === 'rk84' && d.pid !== 0xc8) throw Error('Use RK effects');
    if (a.type === 'diagnostic') {
      const interfaces = (await HID.devicesAsync())
        .filter((x) => x.vendorId === d.vid && x.productId === d.pid)
        .map(({ vendorId, productId, manufacturer, product, usagePage, usage, interface: iface, release }) => ({
          vendorId,
          productId,
          manufacturer,
          product,
          usagePage,
          usage,
          interface: iface,
          release,
        }));
      const result = await dialog.showSaveDialog({
        defaultPath: 'Sword-device-' + d.id.replace(/[^a-z0-9-]/gi, '') + '.json',
      });
      if (result.canceled || !result.filePath) return false;
      await writeFile(
        result.filePath,
        JSON.stringify({ name: d.name, vid: d.vid, pid: d.pid, link: d.link, interfaces }, null, 2),
      );
      return true;
    }
    if (a.type === 'windows') {
      await shell.openExternal(
        d.kind === 'mouse'
          ? 'ms-settings:mousetouchpad'
          : d.kind === 'keyboard'
            ? 'ms-settings:typing'
            : 'ms-settings:sound',
      );
      return;
    }
    if (found && d.driver === 'yjx' && (a.type === 'yjx' || a.type === 'battery')) {
      const port = await HidPort.open(found.device);
      try {
        return await yjx(port, a);
      } finally {
        await port.close();
      }
    }
    if (a.type === 'rgb' && found && ['g403', 'rk84', 'aj'].includes(d.driver)) return await lighting(found, a);
    if (!['hc', 'g435', 'bt'].includes(d.driver) && d.kind !== 'headset') throw Error('Unsupported');
    if (
      d.photo === 'g435' &&
      (a.type === 'volume' || a.type === 'mute' || a.type === 'micLevel' || a.type === 'mix')
    ) {
      if (!Number.isInteger(a.value) || a.value < -1 || a.value > (a.type === 'mute' ? 1 : 100))
        throw Error('Value');
      if (a.type === 'mix' && (!Number.isSafeInteger(a.pid) || a.pid < 0 || a.pid > 2147483647))
        throw Error('PID');
      const raw = await run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        join(toolsDir(), 'audio.ps1'),
        a.type === 'mute' || a.type === 'micLevel' ? 'Capture' : 'Render',
        String(a.value),
        String(a.type === 'mix' ? a.pid : -1),
        String(a.type === 'micLevel' ? 1 : 0),
      ]);
      if (a.type === 'mix') return JSON.parse(raw) as import('../shared/gear').MixRow[];
      if (!/^\d+$/.test(raw.trim())) throw Error('Audio');
      return Number(raw);
    }
    if (a.type === 'sound' || a.type === 'mic') {
      await shell.openExternal(
        a.type === 'mic' ? 'ms-settings:sound-defaultinputproperties' : 'ms-settings:sound',
      );
      return;
    }
    if (a.type === 'apo') {
      const curveText = curve(a.gains);
      const dir = join(app.getPath('userData'), 'equalizers');
      await mkdir(dir, { recursive: true });
      const file = join(dir, d.photo + '.txt');
      await writeFile(file, curveText, 'utf8');
      return file;
    }
    if (a.type === 'export') {
      const contents = curve(a.gains);
      const result = await dialog.showSaveDialog({
        defaultPath: 'Sword-' + d.photo + '.txt',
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
        run(join(toolsDir(), 'hc.exe'), [
          '-d',
          (d.vid ?? 0x046d).toString(16).padStart(4, '0') + ':' + d.pid.toString(16).padStart(4, '0'),
          ...args,
        ]);
      if (a.type === 'battery') return batteryValue(await hc('-b', '-o', 'env'));
      if (a.type === 'eq' && nativeEq(d.pid)) {
        curve(a.gains);
        await hc('-e', a.gains.join(','));
        return;
      }
      if (
        a.type === 'lights' &&
        (hasLights(d.pid) || d.capabilities?.includes('lights')) &&
        [0, 1].includes(a.value)
      ) {
        await hc('-l', String(a.value));
        return;
      }
      if (
        a.type === 'sidetone' &&
        (!d.capabilities || d.capabilities.includes('sidetone')) &&
        Number.isInteger(a.value) &&
        a.value >= 0 &&
        a.value <= 128
      ) {
        await hc('-s', String(a.value));
        return;
      }
    }
    throw Error('Unsupported');
  } finally {
    busy = false;
  }
}
