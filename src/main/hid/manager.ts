import {Qk75Driver,isMatrixPort,receiverNamePattern} from './drivers/qk75Driver';
// Device manager: enumerates HID devices, attaches a driver per model, polls status, keeps a packet log.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import type { Device } from 'node-hid';
import { aulaKeyboard } from '@shared/aulaCatalog';
import { MODELS, resolveModel } from '@shared/models';
import type { DeviceModel, DeviceStatus, LogEntry } from '@shared/types';
import { listDevices } from './transport';
import type { Driver } from './drivers/types';
import { Aula04Driver } from './drivers/aula04Driver';
import { IncottDriver } from './drivers/incottDriver';
import { G5kbDriver } from './drivers/g5kbDriver';
import { SimDriver } from './drivers/simDriver';
import type { DriverEvent } from './drivers/types';

const SCAN_MS = 2000;
const STATUS_MS = 30000;
const LOG_MAX = 2000;

export class DeviceManager extends EventEmitter {
  private drivers = new Map<string, Driver>();
  private statuses = new Map<string, DeviceStatus>();
  private log: LogEntry[] = [];
  private scanning = false;
  /** Whether a window that shows live lighting is on screen; drivers poll faster while it is. */
  liveViewActive: () => boolean = () => true;
  watchPaused: () => boolean = () => false;
  private scanTimer: NodeJS.Timeout | null = null;
  private statusTimer: NodeJS.Timeout | null = null;
  private passive = new Map<string,DeviceStatus>();
  private lastSignature:string|null = null;
  private failedSignatures = new Map<string, { at: number; count: number }>();

  start(): void {
    for (const id of (process.env.AULA_SIM ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
      const model = MODELS.find((m) => m.id === id);
      if (!model || this.drivers.has(`${id}:sim`)) continue;
      const drv = new SimDriver(model, { log: (dir, text) => this.addLog(dir, text, model.id), onStatus: () => void this.refresh(`${id}:sim`) });
      this.drivers.set(drv.key, drv);
      this.statuses.set(drv.key, { key: drv.key, modelId: model.id, link: 'usb', productName: drv.productName, battery: null, charging: false });
      void this.refresh(drv.key);
    }
    this.emitDevices();
    if (process.env.AULA_SIM_ONLY) return; // screenshots / demos: simulated devices only
    void this.scan(true);
    this.scanTimer = setInterval(() => void this.scan(false), SCAN_MS);
    this.statusTimer = setInterval(() => void this.refreshAll(), STATUS_MS);
  }

  async stop(): Promise<void> {
    if (this.scanTimer) clearInterval(this.scanTimer);
    if (this.statusTimer) clearInterval(this.statusTimer);
    await Promise.all([...this.drivers.values()].map((d) => d.close()));
    this.drivers.clear();
    this.passive.clear();
    this.statuses.clear();
  }

  private logPath: string | null = null;
  private appendFile(e: LogEntry): void {
    try {
      if (!this.logPath) {
        const dir = join(app.getPath('userData'), 'logs');
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        this.logPath = join(dir, `hid-${new Date().toISOString().slice(0, 10)}.log`);
      }
      appendFileSync(this.logPath, `${new Date(e.t).toISOString()} ${e.device ?? '-'} ${e.dir} ${e.text}\n`);
    } catch { /* logging must never break the app */ }
  }

  getStatuses(): DeviceStatus[] { return [...this.statuses.values(),...this.passive.values()]; }
  getLog(): LogEntry[] { return this.log; }
  clearLog(): void { this.log = []; }

  addLog(dir: LogEntry['dir'], text: string, device?: string): void {
    const e: LogEntry = { t: Date.now(), dir, text, device };
    if (process.env.AULA_DEBUG) console.log(`[hid] ${device ?? ''} ${dir} ${text}`);
    this.appendFile(e);
    this.log.push(e);
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    this.emit('log', e);
  }

  confirmScreen: (name: string) => Promise<boolean> = async () => false;
  private pendingScreens = new Set<Driver>();
  private unlocked = new WeakSet<Driver>();
  async call(key: string, method: string, args: unknown[]): Promise<unknown> {
    const d = this.drivers.get(key);
    if (!d) throw new Error('Device not connected');
    if(method==='allowExperimental'){
      if(args[0]===true) this.unlocked.add(d); else this.unlocked.delete(d);
      return;
    }
    if(method.startsWith('qk')&&d.model.protocol!=='qk75')throw Error('QK75 only');
    const allowed=new Set(['qkReadKey','qkKey','status','readBanks','readLighting','readSettings','readAll','inspectScreen','noteLightMode',
      'syncTime','saveS75Light','setLiveLight','setBarRgb','setIndicatorRgb','setBarLight','setUserLight','setSettings','setKeymap',
      'setMacros','setLighting','resetBindings','uploadScreen','setPolling','setDpiStages','setDpiStage',
      'setDpiCycle','setLiftOff','setToggle','setPerformance','setDebounce','setSleep','setFireKey',
      'setReceiverLed','setButton','setButtons','uploadMacro','applyProfile']);
    if((method === 'setLiveLight'||method==='saveS75Light') && (d.model.id !== 's75pro' || d.link !== 'usb')) throw Error('NOT_SUPPORTED: S75 Pro USB only');
    if(!allowed.has(method)) throw Error('Unsupported device method');
    if(d.model.protocol==='aula04' && ['setKeymap','setMacros','resetBindings','setSettings','setUserLight','setLighting','setBarLight'].includes(method))
      throw Error('Запись недоступна без чтения исходного блока памяти / Cannot back up device memory');
    if(d.model.protocol==='incott' && ['uploadMacro','applyProfile','setReceiverLed'].includes(method))
      throw Error('Cannot back up the complete mouse profile');
    const qkSetting = d.model.protocol==='qk75' && d.link==='usb' && (method==='setLighting'||method==='qkKey');
    if(!d.model.verified && !qkSetting && !['qkReadKey','status','readBanks','readLighting','readSettings','readAll','inspectScreen','noteLightMode'].includes(method)
      && !this.unlocked.has(d)) throw Error('Experimental control disabled');
    try {
      if (method === 'uploadScreen') {
        const { id, screen, features } = d.model;
        const [frames, slot, source] = args;
        if (source !== 'manual' || !['s75pro', 'f75max'].includes(id) || d.link !== 'usb' ||
            !features.screen || !screen || slot !== 1) throw Error('Unsupported screen upload');
        if (!Array.isArray(frames) || !frames.length || frames.length > screen.maxFrames ||
            !Array.from(frames).every(f => f?.pixels instanceof Uint8Array &&
              f.pixels.length === screen.width * screen.height * 2 &&
              Number.isFinite(f.delayMs) && f.delayMs >= 30 && f.delayMs <= 500))
          throw Error('Invalid screen frames');
        if (this.pendingScreens.has(d)) throw Error('Screen upload already running');
        this.pendingScreens.add(d);
        try {
          if (!await this.confirmScreen(d.model.name)) return false;
          if (this.drivers.get(key) !== d || (!d.model.verified && !this.unlocked.has(d)))
            throw Error('Device changed');
          await d.call(method, [frames, slot]);
          return true;
        } finally { this.pendingScreens.delete(d); }
      }
      return await d.call(method, args);
    } catch (e) {
      this.addLog('!', `${method}: ${(e as Error).message}`, key);
      throw e;
    }
  }

  async rescan(): Promise<void> { this.lastSignature = ''; this.failedSignatures.clear(); await this.scan(true); }

  bindings: () => Record<string, string> = () => ({});
  readonly unresolved = new Map<string, boolean>();
  private groups(devices: Device[]): Map<string, { model: DeviceModel; devices: Device[] }> {
    // Identify each command collection before assigning sibling HID interfaces.
    // The receiver's USB identity alone cannot tell which keyboard is paired.
    const commands = devices.filter(d => d.path && (
      (d.vendorId === 0x05ac && d.productId === 0x024f && d.usagePage === 0xff59) ||
      (d.vendorId === 0x0c45 && d.productId === 0x800a && d.usagePage === 0xff13)
    ));
    const links = commands.map(d => {
      const product = d.product ?? '';
      const candidates = MODELS.filter(m => m.protocol === 'aula04');
      const sameIds = (other: Device) => other.vendorId === d.vendorId && other.productId === d.productId;
      const interfaces = commands.filter(sameIds).length === 1 ? devices.filter(sameIds) : [d];
      const names = new Set(interfaces.map(other => resolveModel(candidates, other.product ?? '', () => undefined)?.id).filter(Boolean));
      const detected = names.size === 1 ? [...names][0] : undefined;
      const key = createHash('sha256').update([d.path, d.serialNumber, product, detected].join('|')).digest('hex');
      return { key, product, wireless: d.vendorId === 0x05ac, detected };
    });
    this.unresolved.clear();
    const bindings = this.bindings();
    const out = new Map<string, { model: DeviceModel; devices: Device[] }>();
    for (const d of devices) {
      const candidates = MODELS.filter((model) => model.usb.some((u) => u.vendorId === d.vendorId && u.productId === d.productId));
      if(!candidates.length && d.usagePage===1 && d.usage===6){
        const name=(d.product??'').replace(/\b(?:wireless|dongle|receiver|2[.,]4\s*gh?z?|usb|keyboard)\b/gi,' ').trim();
        const named=MODELS.find(m=>m.protocol==='qk75' && new RegExp(m.bluetoothName!,'i').test(name));
        if(named)candidates.push(named);
        else if((d.vendorId===0x342d && [0xe483,0xe485].includes(d.productId)) ||
          (d.vendorId===0x258a && d.productId===0x015e))
          candidates.push(MODELS.find(m=>m.id==='r75')!);
      }
      if (!candidates.length) continue;
      const keyboard = aulaKeyboard(d.product, d.manufacturer);
      if (keyboard && !(keyboard.photo === 'aula-f75max' && candidates.some(m => m.id === 'f75max'))) continue;
      let model = resolveModel(candidates, d.product ?? '', () => undefined);
      if (candidates.length > 1) {
        const siblings = commands.filter(x => x.vendorId === d.vendorId && x.productId === d.productId);
        const command = siblings.includes(d) ? d : siblings.length === 1 ? siblings[0] : undefined;
        if (command) {
          const link = links[commands.indexOf(command)];
          if (link.detected) {
            model = candidates.find(m => m.id === link.detected);
          } else if (link.wireless) {
            if (d !== command || /[a-z][ _-]*[0-9]{2}/i.test(link.product)) continue;
            model = candidates.find(m => m.id === bindings[link.key]);
          } else if (!model) {
            model = candidates.find(m => m.id === bindings[link.key]);
          }
          if (!model && d===command) this.unresolved.set(link.key,link.wireless);
        } else if (siblings.length > 1 && !model) continue;
      }
      if (!model) continue;
      const g = out.get(model.id) ?? { model, devices: [] };
      g.devices.push(d);
      out.set(model.id, g);
    }
    return out;
  }

  private async scan(force: boolean): Promise<void> {
    if (this.scanning) return;
    this.scanning = true;
    try {
      const devices = listDevices().filter(d => !/virtual|lghubdevice|root#|hid_device_system_vhf/i.test((d.path ?? '') + ' ' + (d.product ?? '')));
      const signature = devices.map((d) => [d.path,d.product,d.serialNumber,d.vendorId,d.productId,d.usagePage,d.usage].join(':')).sort().join('|');
      if (!force && signature === this.lastSignature) return;
      this.lastSignature = signature;
      const groups = this.groups(devices);
      for(const id of this.passive.keys())if(!groups.has(id)){
        this.passive.delete(id);
        this.emitDevices();
      }

      // Detach drivers whose ports vanished. check the driver's own paths, cable -> dongle keeps the
      // model in the list but the usb path is gone
      for (const [key, drv] of [...this.drivers]) {
        if (key.endsWith(':sim')) continue; // simulated devices have no USB port
        const g = groups.get(drv.model.id);
        const own = drv.paths ?? [];
        const stillThere = own.length ? own.every((p) => g?.devices.some((x) => x.path === p)) : !!g;
        if (!stillThere || (drv.model.protocol==='qk75' && g?.devices.filter(isMatrixPort).length!==1)) {
          await drv.close();
          this.drivers.delete(key);
          this.statuses.delete(key);
          this.addLog('i', `${drv.model.name} disconnected`);
          this.emitDevices();
        }
      }

      // Attach drivers for new groups (one driver per model; USB preferred over the dongle).
      let retryLater = false;
      for (const [modelId, g] of groups) {
        const existing = [...this.drivers.values()].find((d) => d.model.id === modelId);
        const gsig = modelId + ':' + g.devices.map((d) => d.path).sort().join('|');
        if (existing) {
          // Re-attach when a USB link appears while we are on the dongle.
          const hasUsb = g.devices.some((d) => g.model.usb.some((u) => u.role === 'usb' && u.vendorId === d.vendorId && u.productId === d.productId));
          if (!(existing.link === '2.4g' && hasUsb)) continue;
          await existing.close();
          this.drivers.delete(existing.key);
          this.statuses.delete(existing.key);
        }
        const lastFail = this.failedSignatures.get(gsig);
        const wait = lastFail ? Math.min(15000, 3000 * 2 ** (lastFail.count - 1)) : 0;
        if (!force && lastFail && Date.now() - lastFail.at < wait) { retryLater = true; continue; }
        // retry after 3, 6, 12, then every 15 s (a keyboard moved to the dongle needs a moment to pair)
        const drv = await this.attach(g.model, g.devices, lastFail !== undefined).catch(error=>{
          if(!lastFail)this.addLog('!',String(error),modelId);
          return null;
        });
        if(g.model.protocol==='qk75'){
          if(drv)this.passive.delete(modelId);
          else{
            const ports=g.devices.filter(isMatrixPort);
            const radio=!ports.length && g.devices.some(d=>receiverNamePattern.test(d.product??''));
            const note=radio?'receiver':ports.length>1?'multiple':ports.length?'via-busy':'no-via';
            if(this.passive.get(modelId)?.note!==note){
              this.passive.set(modelId,{key:modelId+':passive',modelId,link:radio?'2.4g':'usb',
                productName:g.model.brand+' '+g.model.name,note,battery:null,charging:false});
              this.emitDevices();
            }
            if(ports.length!==1)continue;
          }
        }
        if (!drv) { this.failedSignatures.set(gsig, { at: Date.now(), count: (lastFail?.count ?? 0) + 1 }); retryLater = true; continue; }
        this.failedSignatures.delete(gsig);
        this.drivers.set(drv.key, drv);
        this.statuses.set(drv.key, { key: drv.key, modelId: drv.model.id, link: drv.link, productName: drv.productName, battery: null, charging: false });
        this.emitDevices();
        this.emit('attached', drv.key);
        void this.refresh(drv.key);
      }
      if (retryLater) this.lastSignature = null; // force a rescan
    } catch (e) {
      this.addLog('!', `scan failed: ${(e as Error).message}`);
    } finally {
      this.scanning = false;
    }
  }

  private async attach(model: DeviceModel, devices: Device[], quiet = false): Promise<Driver | null> {
    let attaching = true;
    const ctx = {
      log: (dir: LogEntry['dir'], text: string) => { if (!(quiet && attaching && dir === '!')) this.addLog(dir, text, model.id); },
      onStatus: () => void this.refresh(`${model.id}:usb`, `${model.id}:2.4g`),
      onEvent: (e: DriverEvent) => this.emit('hw-event', { ...e, modelId: model.id }),
      onLiveLight: (colors: Record<number, [number, number, number]>) => this.emit('live-light', { modelId: model.id, colors, t: Date.now() }),
      liveViewActive: () => this.liveViewActive(),
      watchPaused: () => this.watchPaused(),
      onProgress: (task: 'screen', done: number, total: number) => this.emit('progress', { modelId: model.id, task, done, total }),
    };
    try {
      switch (model.protocol) {
        case 'aula04': return await Aula04Driver.attach(model, devices, ctx);
        case 'incott': return await IncottDriver.attach(model, devices, ctx);
        case 'qk75': return await Qk75Driver.attach(devices);
        case 'g5kb': return await G5kbDriver.attach(model, devices, ctx);
        default: return null;
      }
    } finally {
      attaching = false;
    }
  }

  async refresh(...keys: string[]): Promise<void> {
    for (const key of keys) {
      const d = this.drivers.get(key);
      if (!d) continue;
      try {
        const s = await d.status();
        // unplugged while reading
        if (this.drivers.get(key) !== d) continue;
        this.statuses.set(key, s);
        this.emitDevices();
      } catch (e) {
        if (this.drivers.get(key) === d) this.addLog('!', `status: ${(e as Error).message}`, key);
      }
    }
  }

  private async refreshAll(): Promise<void> { await this.refresh(...this.drivers.keys()); }

  private emitDevices(): void { this.emit('devices', this.getStatuses()); }
}
