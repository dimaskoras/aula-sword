// Transport + sequencing for the SinoWealth BYCOMBO4 keyboard protocol (AULA F75 family). USB only.
import type { Device } from 'node-hid';
import type { DeviceModel, DeviceStatus, KeyAction, KeyDef, LightingState, Link, Macro } from '@shared/types';
import * as P from '@shared/protocols/g5kb';
import { hardwareTransaction, type HardwareBlock } from '../transaction';
import { HidPort, hex, pathIface, sleep } from '../transport';
import type { Driver, DriverContext } from './types';

type Effects = { mode: number; hw: number }[];

export class G5kbDriver implements Driver {
  readonly key: string;
  readonly link: Link = 'usb';
  private writesBlocked = false;
  private readonly edits = new Map<number, Map<number, { before: Uint8Array; after: Uint8Array }>>();
  private password = '';

  private constructor(readonly model: DeviceModel, private port: HidPort, private ctx: DriverContext) {
    this.key = `${model.id}:usb`;
  }

  get productName(): string { return this.port.info.product ?? this.model.name; }
  get paths(): string[] { return [this.port.path]; }
  private get effects(): Effects { return (this.model.lightModes ?? []) as unknown as Effects; }
  private get keys(): (KeyDef & { def: number[] })[] { return (this.model.layout ?? []) as (KeyDef & { def: number[] })[]; }

  static async attach(model: DeviceModel, devices: Device[], ctx: DriverContext): Promise<G5kbDriver | null> {
    const cands = devices
      .filter((d) => pathIface(d) === 1 && model.usb.some((u) =>
        u.vendorId === d.vendorId && u.productId === d.productId && u.usagePage === d.usagePage));
    for (const d of cands) {
      let port: HidPort | null = null;
      try {
        port = await HidPort.open(d);
        const drv = new G5kbDriver(model, port, ctx);
        const pw = await drv.read(P.CMD.INFO, 1, 6).catch(() => null);
        // BYCOMBO4 shares 258A:010C across multiple keyboards.
        if (!pw || pw[0] !== 3 || pw.slice(1, 5).some(byte => byte !== 0) || ![0xcd, 0xe1].includes(pw[5])) {
          await port.close();
          continue;
        }
        drv.password = hex(pw);
        ctx.log('i', `${model.name} attached over USB (id ${drv.password})`);
        return drv;
      } catch { await port?.close(); }
    }
    return null;
  }

  async status(): Promise<DeviceStatus> {
    return { key: this.key, modelId: this.model.id, link: 'usb', productName: this.productName, battery: null, charging: false, firmware: this.password };
  }

  async call(method: string, args: unknown[]): Promise<unknown> {
    const fn = (this as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method];
    if (typeof fn !== 'function' || ![
      'status', 'readBanks', 'setLighting', 'readLighting', 'readSettings', 'setSettings', 'setUserLight',
      'setMacros', 'setKeymap', 'resetBindings', 'resetKeyboard', 'factoryReset',
    ].includes(method)) throw new Error(`Unknown method ${method}`);
    return fn.apply(this, args);
  }

  async close(): Promise<void> { await this.port.close(); }

  // ---- transport ----
  private block(cmd: number, sub: number, before: Uint8Array, after: Uint8Array): HardwareBlock {
    return {
      before, after,
      read: cmd === P.CMD.MATRIX ? () => this.matrix(sub) : () => this.read(cmd, sub, before.length),
      write: async (data) => {
        for (const packet of P.writePackets(cmd, sub, data)) {
          await this.port.sendFeatureRaw(packet);
          await sleep(400); // firmware settles before accepting the next request
        }
      },
    };
  }

  private async commit(label: string, pages: HardwareBlock[]): Promise<void> {
    if (this.password !== '03 00 00 00 00 cd') throw Error('NOT_SUPPORTED: unconfirmed F75 revision');
    if (this.writesBlocked) throw Error('UNKNOWN: reconnect and inspect the hardware backup before writing again');
    try {
      await hardwareTransaction('f75-' + label, pages);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('UNKNOWN:')) this.writesBlocked = true;
      throw error;
    }
  }

  private async read(cmd: number, sub: number, size: number): Promise<Uint8Array> {
    const request = P.header(cmd | P.READ, sub, 1, 0, size);
    await this.port.sendFeatureRaw(request);
    await sleep(20);
    const reply = await this.port.getFeature(P.REPORT_ID, P.REPORT_SIZE);
    if ((reply.length !== 8 + size && reply.length !== P.REPORT_SIZE)
      || !reply.subarray(0, 8).equals(Buffer.from(request.subarray(0, 8)))) {
      throw Error('Unexpected F75 feature response');
    }
    return Uint8Array.from(reply.subarray(8, 8 + size));
  }

  private async ledPage(): Promise<Uint8Array> {
    const page = await this.read(P.CMD.LED, 0, P.LED_SIZE);
    if (!P.checkSignature(page, 0x7e)) throw new Error('Unexpected lighting page from keyboard (signature mismatch)');
    return page;
  }

  // ---- public API ----
  setLighting(l: LightingState): Promise<void> {
    return this.port.exclusive(async () => {
      const before = await this.ledPage();
      const { page, slot } = P.patchLed(before, this.effects, l);
      const pages = [];
      const caps = this.model.lightModes?.[slot]?.caps ?? 0;
      if (caps & 0x20 && !l.colorful) {
        const tab = await this.read(P.CMD.RGB_TAB, 0, P.RGB_TAB_SIZE);
        if (!P.checkSignature(tab, 0x1fa)) throw new Error('Unexpected colour table from keyboard (signature mismatch)');
        pages.push(this.block(P.CMD.RGB_TAB, 0, tab, P.patchRgbTab(tab, slot, l.color)));
      }
      pages.push(this.block(P.CMD.LED, 0, before, page));
      await this.commit(pages.length === 2 ? 'palette-config' : 'lighting-config', pages);
    });
  }

  readLighting(): Promise<Partial<LightingState> | null> {
    return this.port.exclusive(async () => {
      const page = await this.ledPage();
      const tab = await this.read(P.CMD.RGB_TAB, 0, P.RGB_TAB_SIZE).catch(() => null);
      return P.decodeLed(page, tab, this.effects);
    });
  }

  readBanks() {
    return this.port.exclusive(async () => {
      const base = await this.matrix(0), fn = await this.matrix(1);
      const colors = await this.read(P.CMD.COLOR_GROUP, 0, P.PER_KEY_SIZE);
      return this.keys.filter(k => k.idx >= 0 && k.idx < 126).map(({code,idx}) => ({
        code, base: hex(base.slice(idx*4, idx*4+4)), fn: hex(fn.slice(idx*4,idx*4+4)),
        color: [colors[idx], colors[idx+126], colors[idx+252]],
      }));
    });
  }

  readSettings(): Promise<Record<string, number>> {
    return this.port.exclusive(async () => {
      const page = await this.ledPage();
      return { debounce: page[3], sleep: page[0x18] };
    });
  }

  setSettings(s: Record<string, number>): Promise<void> {
    return this.port.exclusive(async () => {
      const before = await this.ledPage();
      const page = Uint8Array.from(before);
      if ((s.debounce != null && ![1,2,3,4].includes(s.debounce)) ||
          (s.sleep != null && ![0,2,3,4,6,8,10,20,30,40].includes(s.sleep))) throw Error('Unsupported F75 settings');
      if (s.debounce != null) page[3] = s.debounce;
      if (s.sleep != null) page[0x18] = s.sleep;
      await this.commit('settings', [this.block(P.CMD.LED, 0, before, page)]);
    });
  }

  setUserLight(colors: Record<number, [number, number, number]>, _brightness?: number): Promise<void> {
    return this.port.exclusive(async () => {
      await this.matrix(0); // confirm the ANSI layout before using its LED indices
      const palette = await this.read(P.CMD.COLOR_GROUP, 0, P.PER_KEY_SIZE);
      const config = await this.ledPage();
      const next = P.patchPerKey(palette, this.keys, colors);
      const active = Uint8Array.from(config);
      // Effect 32 displays the stored custom table on the wired F75.
      active[10] = 32;
      await this.commit('per-key', [
        this.block(P.CMD.COLOR_GROUP, 0, palette, next),
        this.block(P.CMD.LED, 0, config, active),
      ]);
    });
  }

  // Profile macros are local until the capacity and complete wired pool read are established.
  async setMacros(_macros: Macro[]): Promise<'local-only'> { return 'local-only'; }

  private async matrix(layer: number): Promise<Uint8Array> {
    if (this.password !== '03 00 00 00 00 cd') throw Error('NOT_SUPPORTED: F75 ANSI identity required');
    const page = await this.read(P.CMD.MATRIX, layer, P.CHUNK);
    if (!P.checkSignature(page, 510) || (layer === 0 && (
      !Buffer.from(page.subarray(53 * 4, 54 * 4)).equals(Buffer.of(13, 0, 0, 0))
      || !Buffer.from(page.subarray(59 * 4, 60 * 4)).equals(Buffer.of(0, 16, 0, 0))
    ))) throw Error('F75 ANSI matrix signature or control records do not match');
    return page;
  }

  setKeymap(layer: 'base' | 'fn', actions: Record<number, KeyAction>): Promise<void> {
    return this.port.exclusive(async () => {
      if (layer !== 'base' && layer !== 'fn') throw Error('Invalid keymap layer');
      const index = layer === 'fn' ? 1 : 0;
      if (index === 1) await this.matrix(0);
      const before = await this.matrix(index);
      const after = Uint8Array.from(before);
      const previous = this.edits.get(index) ?? new Map();
      const next = new Map(previous);
      for (const key of this.keys) {
        const action = actions[key.code];
        const edit = previous.get(key.idx);
        if ((!action || action.type === 'default') && !edit) continue;
        const at = key.idx * 4;
        const current = before.slice(at, at + 4);
        if (edit && !Buffer.from(current).equals(edit.after)) throw Error('F75 binding changed outside Swordry');
        const original = edit?.before ?? current;
        if (!action || action.type === 'default') {
          after.set(original, at);
          next.delete(key.idx);
        } else {
          const encoded = P.encodeF75Binding(key, action);
          after.set(encoded, at);
          if (Buffer.from(encoded).equals(original)) next.delete(key.idx);
          else next.set(key.idx, { before: original, after: encoded });
        }
      }
      await this.commit(layer, [this.block(P.CMD.MATRIX, index, before, after)]);
      this.edits.set(index, next);
    });
  }

  resetBindings(): Promise<'verified'> {
    return this.port.exclusive<'verified'>(async () => {
      const pages: HardwareBlock[] = [];
      await this.matrix(0);
      for (const [layer, edits] of [...this.edits].sort(([a], [b]) => a - b)) {
        if (!edits.size) continue;
        const before = await this.matrix(layer);
        const after = Uint8Array.from(before);
        for (const [index, edit] of edits) {
          const at = index * 4;
          if (!Buffer.from(before.subarray(at, at + 4)).equals(edit.after)) {
            throw Error('F75 binding changed outside Swordry');
          }
          after.set(edit.before, at);
        }
        pages.push(this.block(P.CMD.MATRIX, layer, before, after));
      }
      if (!pages.length) throw Error('NOT_SUPPORTED: no bindings changed during this connection');
      const label = pages.length === 2 ? 'base-fn-restore' : this.edits.get(0)?.size ? 'base-restore' : 'fn-restore';
      await this.commit(label, pages);
      this.edits.clear();
      return 'verified';
    });
  }

  async resetKeyboard(): Promise<void> { throw Error('NOT_SUPPORTED: no complete F75 factory snapshot'); }
  factoryReset(): Promise<void> { return this.resetKeyboard(); }
}
