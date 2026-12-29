import { app, dialog, shell } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import HID, { type Device } from 'node-hid';
import { bands, hasLights, headsets, nativeEq, type Gear, type GearAction } from '../shared/gear';
import { family, inspect, matrixFor, receivers } from './hid/registry';
import { receiverName } from './hid/hidpp';
import { openRgb } from './openRgb';
import { ambiguousProduct, catalogGear, matchPeripheral, supportPage } from './peripheralCatalog';
import { aulaKeyboard } from '../shared/aulaCatalog';
import catalog from '../shared/deviceCatalog.json';
import { R75 } from '../shared/models/r75';
import { modelForIds } from '../shared/models';
import {Sc590,scPort} from './hid/sc590';
import {scName,scProduct} from '../shared/sc590';
import {ioBrand,ioMouse,ioBattery,ioBatteryPort} from './hid/ioMouse';
import { yjx } from './hid/yjx';
import { rkModels } from '../shared/rk';
import { createHash } from 'node:crypto';
import { hero } from './hid/hero';
import { HidPort } from './hid/transport';
import { ajFrame, g403, parseColor, rkFrames } from './hid/gearLighting';

const exec = promisify(execFile);
const toolsDir = () =>
  join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), 'peripherals');
const run = async (file: string, args: string[]) =>
  (await exec(file, args, { windowsHide: true, timeout: 20000 })).stdout;
const photo = (name: string) => (name.startsWith('G PRO') ? 'pro' + name.replace(/\D/g, '') : name.toLowerCase());
type Found = Gear & { device: Device; inputPath?: string };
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
        m.driver === 'generic' &&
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
  if(scPort(d)||scProduct.test(d.product??'')){
    if(/virtual|bthle|bthenum|root#/i.test(d.path??''))return;
    const radio=d.productId===0x4001||/receiver|dongle|2\.4g/i.test(d.product??'');
    return {...make(scName,'generic','sc590',radio?'2.4 GHz':'USB'),kind:'mouse',brand:'AULA',
      capabilities:scPort(d)?['sc590','supportPage',...(scProduct.test(d.product??'')?[]:['scConfirm'])]:['supportPage']};
  }
  const io=ioMouse(d);
  if(io&&!/virtual|root#|hidi2c/i.test(d.path??'')){
    const {compx:_,...info}=io;
    return {...make(io.name,'generic','',io.link),...info};
  }
  if (/\b(?:virtual|unified|unifying|composite|i2c|touchpad|receiver|dongle)\b/i.test(d.product ?? '') || /(?:hidi2c|virtual|root#)/i.test(d.path ?? '')) return;
  // G HUB emulates a G813 without USB descriptors. Keep real composite
  // keyboards and reject this standalone virtual collection even if PnP fails.
  if (v === 0x046d && pid === 0xc232 && !d.product && !d.manufacturer &&
      !d.serialNumber && d.interface === -1 && !/&mi_[0-9a-f]{2}/i.test(d.path ?? '')) return;
  const keyboard = aulaKeyboard(d.product, d.manufacturer);
  if (keyboard && p === 1 && u === 6 && !(keyboard.photo === 'aula-f75max' && modelForIds(v, pid)?.protocol === 'aula04')) {
    const item = make(keyboard.name, 'generic', keyboard.photo);
    return { ...item, id: item.id + '-' + keyboard.photo, brand: 'AULA', kind: 'keyboard' };
  }
  if (modelForIds(v, pid) || (p===1 && u===6 && (new RegExp(R75.bluetoothName!,'i').test(d.product??'') ||
    v===0x342d&&[0xe483,0xe485].includes(pid)||v===0x258a&&pid===0x015e))) return;
  const known = catalog.models.filter(m => m.vid===v && m.pid===pid);
  const rows = known.length ? known : additionalModels.filter(m => m.vid===v && m.pid===pid);
  const entry = rows.length===1 ? rows[0] : rows.find(m=>m.name.toLowerCase()===d.product?.trim().toLowerCase());
  if (!entry && (rows.length>1 || ambiguousProduct(v,pid)) && p===1 && (u===2||u===6)
      && !matchPeripheral(d.product??'',d.manufacturer,v,pid)) {
    return {...make('HID '+v.toString(16)+':'+pid.toString(16),'generic',''), ambiguous:true, kind:u===6?'keyboard':'mouse'};
  }
  if (entry?.driver === 'yjx')
    return p === entry.usagePage ? make(entry.name, 'yjx', 'aj139', v === 0xa8a5 ? '2.4 GHz' : 'USB') : undefined;
  if (entry?.driver === 'g435') return make(entry.name, 'g435', entry.photo ?? 'g435', 'LIGHTSPEED');
  if (entry?.driver === 'g403')
    return p === entry.usagePage && u === entry.usage
      ? make(entry.name, 'g403', entry.photo ?? 'g403')
      : undefined;
  if (entry?.driver === 'generic') {
    if (p !== 1 || (entry.kind === 'mouse' ? u !== 2 : entry.kind === 'keyboard' ? u !== 6 : entry.kind !== 'headset')) return;
    return { ...make(entry.name, 'generic', entry.photo ?? ''), kind: entry.kind as Gear['kind'] };
  }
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
  const model = matchPeripheral(d.product ?? '', d.manufacturer, v, pid);
  if (model && !(v === 0x258a && rkModels[pid]) &&
      ((p === 1 && ((model.kind === 'keyboard' && u === 6) || (model.kind === 'mouse' && u === 2))) ||
        (model.kind === 'headset' && p !== 1))) {
    const item = make(model.name, 'generic', model.photo ?? '');
    return { ...item, ...catalogGear(model), id: item.id + '-' + model.name.replace(/[^a-z0-9]/gi, '') };
  }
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
  return undefined;
}

// Windows HID collection paths share the physical parent instance, even when MI/COL differ.
const fingerprint=(key:string)=>createHash('sha256').update(key.toLowerCase()).digest('hex').slice(0,24);
export function physicalKey(d: Device): string {
  const serial = d.serialNumber?.trim();
  if (serial && !/^0+$/.test(serial)) return `${d.vendorId}:${d.productId}:${serial}`;
  const path = d.path?.toLowerCase().split('#') ?? [];
  const instance = path[2]?.replace(/&[0-9a-f]{4}$/i, '');
  return `${d.vendorId}:${d.productId}:${instance ?? d.path ?? ''}`;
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

let containerCache = { signature: '', list: new Map<string, string>() };
async function physicalContainers(devices: Device[]): Promise<Map<string, string>> {
  const paths = devices.flatMap((d) => d.path ? [d.path] : []).sort();
  const signature = JSON.stringify(paths);
  if (process.platform !== 'win32' || !paths.length) return new Map();
  if (signature === containerCache.signature) return containerCache.list;
  const query = `
    $paths = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(signature).toString('base64')}')) | ConvertFrom-Json
    $rows = foreach ($path in $paths) {
      $parts = $path.Split('#'); if ($parts.Length -lt 3) { continue }
      $id = 'HID\\' + $parts[1] + '\\' + $parts[2]
      $props = Get-PnpDeviceProperty -InstanceId $id -KeyName DEVPKEY_Device_Parent,DEVPKEY_Device_ContainerId -ErrorAction SilentlyContinue
      $parent = ($props | Where-Object KeyName -eq 'DEVPKEY_Device_Parent').Data
      if ($parent -match '^(LGHUBDEVICE|ROOT|VHF|SWD)\\\\') {
        [PSCustomObject]@{ path=$path; container='virtual:lghub' }
        continue
      }
      $container = ($props | Where-Object KeyName -eq 'DEVPKEY_Device_ContainerId').Data
      if ($container -and $container -ne [Guid]::Empty) { [PSCustomObject]@{ path=$path; container=[string]$container } }
    }
    ConvertTo-Json -InputObject @($rows) -Compress
  `;
  const list = new Map<string, string>();
  try {
    const result = await run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
      '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(query, 'utf16le').toString('base64'),
    ]);
    for (const row of JSON.parse(result) as { path: string; container: string }[]) list.set(row.path, row.container);
  } catch { return list; }
  containerCache = { signature, list };
  return list;
}

const grants = new Set<string>();
let lane = Promise.resolve();
function serialized<T>(fn:()=>Promise<T>) {
  const work = lane.then(fn);
  lane = work.then(()=>undefined,()=>undefined);
  return work;
}
async function usb(requested?:string) {
  const groups = new Map<string, Found>();
  const mousePaths = new Map<string,string[]>();
  const devices = await HID.devicesAsync();
  const candidates = devices.filter(d => d.path && !/virtual|lghubdevice|root#|hid_device_system_vhf/i.test(d.path)
    && !/virtual|unifying|unified/i.test(d.product ?? '') && (identify(d) || family(d)));
  const [channels, containers] = await Promise.all([rkInterfaces(candidates), physicalContainers(candidates)]);
  for (const d of candidates) {
    let found = identify(d);
    if (!found && family(d)==='via') {
      const row = matrixFor(d);
      found = { id:d.vendorId+'-'+d.productId, vid:d.vendorId, pid:d.productId, device:d,
        name:row.name, kind:'keyboard', driver:'generic', link:'USB', photo:'',protocol:'via' };
    }
    if (!found || !d.path || (found.driver === 'rk84' && !channels.has(d.path))) continue;
    const key = containers.get(d.path) ?? physicalKey(d);
    if (key === 'virtual:lghub') continue;
    if(found.brand===ioBrand && d.usagePage===1 && d.usage===2)
      mousePaths.set(key,[...(mousePaths.get(key)??[]),d.path]);
    const previous = groups.get(key);
    if (!previous || scPort(d) || (found.brand===ioBrand && ioBatteryPort(d)) || (previous.driver === 'generic' && found.driver !== 'generic')) groups.set(key, found);
  }
  // A command endpoint must belong to the same physical container and product.
  const list = new Map<string, Found>();
  const probed = new Set<string>();
  for (const d of candidates) {
    const protocol = family(d);
    if (!d.path || !protocol) continue;
    const key = containers.get(d.path) ?? physicalKey(d);
    if (key === 'virtual:lghub') continue;
    if (protocol==='hidpp' && receivers.has(d.productId)) {
      groups.delete(key);
      if (probed.has(key)) continue;
      probed.add(key);
      if(requested && !requested.startsWith('lightspeed-'+d.productId+'-')) continue;
      const port=await HidPort.open(d).catch(()=>null);
      if (!port) continue;
      try {
        for (const slot of [1,2]) {
          if(requested && !requested.startsWith('lightspeed-'+d.productId+'-'+slot+'-')) continue;
          const identity=await receiverName(port,slot).catch(()=>undefined);
          if (!identity) continue;
          const base='lightspeed-'+d.productId+'-'+slot+'-'+identity.name.replace(/[^a-z0-9]/gi,'');
          const id=base+'-'+fingerprint(key);
          const model=matchPeripheral(identity.name);
          list.set(id,{...identity,id,capabilities:['supportPage'],device:d,link:'LIGHTSPEED',photo:model?.photo??'',brand:'Logitech',
            vid:d.vendorId,pid:d.productId,driver:'generic',protocol,slot});
        }
      } finally {await port.close();}
      continue;
    }
    const candidate=groups.get(key);
    if (!candidate || candidate.photo==='sc590' || candidate.brand===ioBrand || candidate.ambiguous || candidate.vid!==d.vendorId || candidate.pid!==d.productId) continue;
    if (candidate.driver!=='generic' && candidate.driver!=='g403') continue;
    if (protocol==='g5' && !candidate.photo.startsWith('aula-')) continue;
    candidate.protocol=protocol;
    candidate.device=d;
  }
  for (const [key, found] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const inputs=mousePaths.get(key);
    if(found.brand===ioBrand && inputs?.length===1){
      found.inputPath=inputs[0];
      found.capabilities=[...(found.capabilities??[]),'ioInput'];
    }
    if(found.brand===ioBrand && ioBatteryPort(found.device))
      found.capabilities=[...(found.capabilities??[]),'ioBattery'];
    found.physicalId=fingerprint(key);
    found.legacyId=found.id;
    found.id += '-' + found.physicalId;
    if (found.driver!=='hc' && supportPage(found.name)) found.capabilities=[...new Set([...(found.capabilities??[]),'supportPage'])];
    list.set(found.id, found);
  }
  return list;
}

export function mergeDevices(devices: Gear[], extras: Gear[]) {
  const result = [...devices];
  for (const next of [...extras].sort((a,b)=>Number(a.link==='Windows audio')-Number(b.link==='Windows audio'))) {
    const match = result.find(d=>next.physicalId && d.physicalId===next.physicalId ||
      (!next.physicalId || !d.physicalId) && d.name.toLowerCase()===next.name.toLowerCase());
    if (!match) result.push(next);
    else if (match.battery==null && next.battery!=null) match.battery=next.battery;
  }
  return result;
}
let bluetooth: Gear[] = [];
export async function scanGear(unresolved = new Map<string,boolean>()): Promise<Gear[]> {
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
  const devices = [...(await serialized(usb)).values()].map(({ device, inputPath, ...gear }) => gear);
  for(const id of grants) if(!devices.some(d=>d.id===id)) grants.delete(id);
  if (process.platform === 'win32') {
    try {
      await run(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        join(toolsDir(), 'bluetooth.ps1'),
      ])
        .then((raw) => {
          const rows: { name: string; container?:string; battery: number | null; link: Gear['link'] }[] = JSON.parse(raw);
          const known = [...catalog.models, ...additionalModels];
          bluetooth = rows.flatMap(({ name, battery, link,container }): Gear[] => {
            const physicalId=container?fingerprint(container):undefined;
            const id='bt-'+(physicalId??fingerprint(name));
            if(link==='Bluetooth' && new RegExp(R75.bluetoothName!,'i').test(name))return [];
            if(link==='Bluetooth'&&scProduct.test(name))return [{id,physicalId,name:scName,photo:'sc590',driver:'generic',kind:'mouse',brand:'AULA',link,pid:0,battery,capabilities:['supportPage']}];
            const io=ioMouse({vendorId:0,productId:0,product:name},true);
            if(io && link==='Bluetooth')return [{id,physicalId,name:io.name,brand:io.brand,photo:'',link,
              kind:'mouse',driver:'generic',pid:0,capabilities:io.capabilities,battery:battery!=null&&Number.isInteger(battery)&&battery>=0&&battery<=100?battery:null}];
            const keyboard = aulaKeyboard(name);
            if (keyboard?.photo === 'aula-f75max' && link === 'Bluetooth') return [];
            if (keyboard && link === 'Bluetooth') return [{
              id,physicalId, name: keyboard.name, brand: 'AULA', photo: keyboard.photo,
              link, driver: 'generic', kind: 'keyboard', pid: 0, battery,
            }];
            const entry = known.find((m) => m.name.toLowerCase() === name.toLowerCase());
            const headset = Object.entries(headsets).find(([, model]) => `Logitech ${model}`.toLowerCase() === name.toLowerCase());
            if (!entry && !headset) {
              const model = matchPeripheral(name);
              if (!model || (link !== 'Bluetooth' && model.kind !== 'headset')) return [];
              return [{ ...catalogGear(model), id,physicalId, pid: 0, driver: 'generic', link, battery }];
            }
            const kind = entry?.kind ?? 'headset';
            if(link==='Windows audio' && kind!=='headset') return [];
            if (kind !== 'mouse' && kind !== 'keyboard' && kind !== 'headset') return [];
            return [{ id,physicalId, name, photo: entry?.photo ?? (headset ? photo(headset[1]) : ''),
              link, driver: kind === 'headset' ? 'bt' : 'generic', kind, pid: entry?.pid ?? Number(headset?.[0]), battery }];
          });
        })
        .catch(() => {
          bluetooth = [];
        });
    } catch {
      bluetooth = [];
    }
  }
  bluetooth=bluetooth.filter(d=>!d.ambiguous);
  for(const [key,wireless] of unresolved) bluetooth.push({
    id:'hid-'+key,name:wireless?'HID 05AC:024F':'HID 0C45:800A',driver:'generic',photo:'',
    kind:'keyboard',ambiguous:true,link:wireless?'2.4 GHz':'USB',vid:wireless?0x05ac:0xc45,pid:wireless?0x24f:0x800a
  });
  return mergeDevices(devices,bluetooth);
}
export async function exportUnknownDevices(): Promise<boolean> {
  await loadAdditionalModels();
  const interfaces = (await HID.devicesAsync()).filter((d) => !modelForIds(d.vendorId, d.productId) && ![...catalog.models, ...additionalModels].some((m) => m.vid === d.vendorId && m.pid === d.productId) && !identify(d))
    .map(({ vendorId, productId, manufacturer, product, usagePage, usage, interface: iface, release }) => ({
      vendorId, productId, manufacturer, product, usagePage, usage, interface: iface, release,
    }));
  const result = await dialog.showSaveDialog({ defaultPath: 'Swordry-unknown-devices.json' });
  if (result.canceled || !result.filePath) return false;
  await writeFile(result.filePath, JSON.stringify({ interfaces }, null, 2));
  return true;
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

export async function controlGear(id: string, a: GearAction) {
  if (process.env.AULA_SIM_ONLY) throw Error('Preview');
  if(a.type==='ioInput'){
    const found=(await serialized(()=>usb(id))).get(id);
    if(found?.brand!==ioBrand || !found.inputPath)throw Error('No matching IO mouse');
    const result=await run(join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(toolsDir(),'io-input.ps1'),
       Buffer.from(found.inputPath).toString('base64')]);
    if(!/^\d{1,6},\d{1,4}$/.test(result.trim()))throw Error('Invalid IO test result');
    return result.trim();
  }
  return serialized(async () => {
    if(a.type==='experimental' && !a.enabled) {grants.delete(id);return}
    const devices = await usb(id);
    const found = devices.get(id);
    const d = found ?? bluetooth.find((item) => item.id === id);
    if (!d) throw Error('Disconnected');
    if(found?.photo==='sc590' && !found.ambiguous && scPort(found.device) && (a.type==='sc590'||a.type==='battery')){
      if(a.type==='sc590'&&a.op!=='read'&&!scProduct.test(found.device.product??'')&&a.confirmed!==true)throw Error('Confirm SC590 model');
      const port=await HidPort.open(found.device);
      try{
        const mouse=new Sc590(port,found.link==='2.4 GHz');
        return a.type==='battery'?await mouse.battery():await mouse.run(a);
      }finally{await port.close()}
    }
    if(found && d.brand===ioBrand && a.type==='battery' && ioBatteryPort(found.device)){
      const port=await HidPort.open(found.device);
      try{return await ioBattery(port,found.link==='2.4 GHz')}finally{await port.close()}
    }
    if (a.type==='experimental') {
      if (a.enabled===true) grants.add(id); else grants.delete(id);
      return;
    }
    if (d.ambiguous && a.type!=='windows' && a.type!=='diagnostic') throw Error('Unknown HID model');
    const unsafe = (a.type==='hardware' && a.command.op!=='inspect') ||
      (d.driver==='aj' || d.driver==='rk84') && ['ajKey','ajDpi','rkKeys','rkEffect','rkColors','rgb'].includes(a.type);
    if (unsafe && !grants.has(id)) throw Error('Experimental control disabled');
    if (a.type==='hardware' && found) return inspect(found.device,d,a.command);
    if (a.type==='rgb' && a.persist) throw Error('Persistent LED writes cannot be verified');
    if (found && d.driver === 'g403' && (a.type === 'profile' || a.type === 'dpi' || a.type === 'rate')) {
      const port = await HidPort.open(found.device);
      try {
        return await hero(port, a, join(app.getPath('userData'), 'backups', 'G403'));
      } finally {
        await port.close();
      }
    }
    if (['rkKeys','rkEffect','rkColors','ajKey','ajDpi'].includes(a.type))
      throw Error('No readable backup for this memory bank');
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
        defaultPath: 'Swordry-device-' + d.id.replace(/[^a-z0-9-]/gi, '') + '.json',
      });
      if (result.canceled || !result.filePath) return false;
      const response = found && d.protocol ? await inspect(found.device,d,{op:'inspect'})
        .then(({codes,...safe})=>safe).catch(()=>({status:'unavailable'})) : undefined;
      await writeFile(
        result.filePath,
        JSON.stringify({ name: d.name, vid: d.vid, pid: d.pid, link: d.link, interfaces, response }, null, 2),
      );
      return true;
    }
    if (a.type === 'openRgb' || (a.type === 'rgb' && d.driver === 'generic')) {
      if (d.ambiguous || d.driver !== 'generic' || (a.type === 'rgb' && !['static', 'off'].includes(a.mode))) throw Error('Unsupported');
      if (found && [...devices.values()].filter(x => x.vid === d.vid && x.pid === d.pid).length !== 1) throw Error('Ambiguous device');
      return openRgb(d, a.type === 'rgb' ? (a.mode === 'off' ? '#000000' : a.color) : undefined,a.type==='openRgb'?a.mode:undefined);
    }
    if (a.type === 'supportPage') {
      const url = supportPage(d.name);
      if (!url || !url.startsWith('https://')) throw Error('Unknown product');
      return shell.openExternal(url);
    }
    if (a.type === 'aulaSupport') {
      const row = aulaKeyboard(d.name);
      if (!row || row.photo !== d.photo) throw Error('Unsupported');
      return shell.openExternal(row.url);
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
      (d.photo === 'g435' || d.kind === 'headset' || d.driver === 'hc' || d.driver === 'bt') &&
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
        Buffer.from(d.photo === 'g435' ? 'G435' : d.name, 'utf8').toString('base64'),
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
      const file = join(dir, (d.photo || d.id.replace(/[^a-z0-9_-]/gi, '_')) + '.txt');
      await writeFile(file, curveText, 'utf8');
      return file;
    }
    if (a.type === 'export') {
      const contents = curve(a.gains);
      const result = await dialog.showSaveDialog({
        defaultPath: 'Swordry-' + d.photo + '.txt',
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
      if ([...devices.values()].filter(x => x.vid===d.vid && x.pid===d.pid).length!==1) throw Error('Multiple headsets');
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
  }).catch(error=>{
    if(String(error).includes('UNKNOWN')) grants.delete(id);
    throw error;
  });
}
