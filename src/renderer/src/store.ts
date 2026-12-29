import { create } from 'zustand';
import type { BatteryPacks, DeviceSettingsFile, DeviceStatus, KeyAnimation, LogEntry, Macro, MusicEffect, Profile } from '@shared/types';
import type { AppPrefs, BluetoothState } from '@shared/ipc';
import { DEFAULT_PREFS } from '@shared/ipc';
import { MODELS, modelById } from '@shared/models';
import { newProfile } from '@shared/defaults';
import { DICT, NAMES, detectLang, type Lang, type TKey } from './i18n';
import {queueLight} from './s75Save';
import { schedule, type Section } from './apply';
import { applyTheme, initTheme } from './theme';

export interface Toast { modelId?:string; photo?:string; id: number; text: string; kind: 'ok' | 'error' | 'info' }

interface State {
  auto:Record<string,{base:string;previous?:string}>;
  devices: DeviceStatus[];
  selectedModel: string;
  settings: Record<string, DeviceSettingsFile>;
  prefs: AppPrefs;
  log: LogEntry[];
  toasts: Toast[];
  busy: Record<string, boolean>;
  dirty: Record<string, boolean>;
  /** Latest live LED colours per keyboard model, with the time they arrived. */
  liveLight: Record<string, { colors: Record<number, [number, number, number]>; at: number }>;
  /** Bluetooth links from Windows, per model. */
  bluetooth: BluetoothState;
  selectedGear?: string;
  page: 'home' | 'device' | 'settings' | 'gear';
  ready: boolean;
  /** Model currently going through the first-connection setup, if any. */
  setupModel: string | null;
  finishSetup(modelId: string): void;
  setNickname(modelId: string, nickname: string): void;
  setDisplayBlackout(modelId: string, on: boolean): void;
  setMusic(modelId: string, music: MusicEffect): void;
  setKeyAnimation(modelId: string, a: KeyAnimation): void;
  setBatteryPacks(modelId: string, p: BatteryPacks): void;
  displayName(modelId: string): string;
  init(): Promise<void>;
  select(modelId: string): void;
  setPage(p: 'home' | 'device' | 'settings' | 'gear'): void;
  t(key: TKey): string;
  /** Translates a device-level name (effect, action, option). */
  tn(name: string): string;
  setVariant(modelId: string, variant: string): void;
  forgetDevice(modelId: string): void;
  setPrefs(p: Partial<AppPrefs>): Promise<void>;
  ensureSettings(modelId: string): Promise<DeviceSettingsFile>;
  updateProfile(modelId: string, fn: (p: Profile) => void, section?: Section | null): void;
  setMacros(modelId: string, macros: Macro[]): void;
  addProfile(modelId: string, name: string): void;
  removeProfile(modelId: string, id: string): void;
  renameProfile(modelId: string, id: string, name: string): void;
  duplicateProfile(modelId: string, id: string): void;
  setActiveProfile(modelId: string, id: string): void;
  replaceSettings(modelId: string, data: DeviceSettingsFile): void;
  save(modelId: string): Promise<void>;
  toast(text: string, kind?: Toast['kind'], device?:Pick<Toast,'modelId'|'photo'>): void;
  setBusy(key: string, v: boolean): void;
  deviceFor(modelId: string): DeviceStatus | undefined;
  call<T = unknown>(modelId: string, method: string, ...args: unknown[]): Promise<T>;
  clearLog(): Promise<void>;
}

let toastId = 0;
const saveTimers: Record<string, ReturnType<typeof setTimeout>> = {};

export const useStore = create<State>((set, get) => ({
  devices: [],
  selectedModel: MODELS[0].id,
  settings: {},
  auto: {},
  prefs: DEFAULT_PREFS,
  log: [],
  toasts: [],
  busy: {},
  dirty: {},
  liveLight: {},
  bluetooth: {},
  page: 'home',
  ready: false,
  setupModel: null,

  async init() {
    const [devices, prefs, log] = await Promise.all([window.sword.getDevices(), window.sword.loadPrefs(), window.sword.getLog()]);
    const lang: Lang = prefs.language && DICT[prefs.language] ? prefs.language : detectLang(navigator.language);
    set({ devices, prefs: { ...prefs, language: lang }, log: log.slice(-500), ready: true });
    await initTheme();
    applyTheme(prefs);
    if (devices.length) set({ selectedModel: devices[0].modelId });
    if(devices.length && prefs.onboarded && prefs.knownDevices.includes(get().selectedModel)) set({page:'device'});
    for (const m of MODELS) void get().ensureSettings(m.id);
    // A model never seen before goes through the setup walkthrough; it joins the known list when that finishes.
    const remember = (list: DeviceStatus[]): void => {
      const known = get().prefs.knownDevices ?? [];
      const fresh = list.filter(x=>!x.key.endsWith(':passive')).map((x) => x.modelId).find((id) => !known.includes(id));
      if (fresh && !get().setupModel && get().prefs.onboarded) set({ setupModel: fresh });
    };
    remember(devices);
    void window.sword.getBluetooth().then((bluetooth) => set({ bluetooth }));
    window.sword.onBluetooth((bluetooth) => set({ bluetooth }));
    window.sword.onDevices((d) => {
      const prev = get().devices;
      const state = get();
      const lost = prev.some(x => x.modelId === state.selectedModel) && !d.some(x => x.modelId === state.selectedModel);
      set({ devices: d, ...(lost && state.page === 'device' ? { page: 'home' as const } : {}),
        ...(state.setupModel && !d.some(x => x.modelId === state.setupModel && !x.key.endsWith(':passive')) ? { setupModel: null } : {}) });
      remember(d);
      const fresh = d.filter((x) => !prev.some((p) => p.key === x.key));
      if (fresh.length) {
        set({ selectedModel: fresh[0].modelId });
        const name = modelById(fresh[0].modelId)?.name ?? fresh[0].productName;
        if(fresh[0].key.endsWith(':passive'))get().toast(name+' · '+(get().prefs.language==='ru'?'Обнаружено, настройка недоступна':'Detected, configuration unavailable'),'info',{modelId:fresh[0].modelId});
        else get().toast(`${name} · ${get().t('connected')}`, 'ok',{modelId:fresh[0].modelId});
      }
    });
    window.sword.onLog((e) => set((s) => ({ log: [...s.log.slice(-999), e] })));
  },

  select: (modelId) => set({ selectedModel: modelId, page: 'device' }),
  setPage: (page) => set({ page }),
  t: (key) => (DICT[get().prefs.language] ?? DICT.en)[key] ?? DICT.en[key] ?? key,
  tn: (name) => NAMES[get().prefs.language]?.[name] ?? name,
  finishSetup(modelId) {
    const known = get().prefs.knownDevices ?? [];
    if (!known.includes(modelId)) void get().setPrefs({ knownDevices: [...known, modelId] }).then(() => get().save(modelId));
    set({ setupModel: null, selectedModel: modelId, page: 'device' });
    // Any other new device waiting?
    const next = get().devices.filter(d=>!d.key.endsWith(':passive')).map((d) => d.modelId).find((id) => id !== modelId && !known.includes(id));
    if (next) setTimeout(() => set({ setupModel: next }), 400);
  },
  setNickname(modelId, nickname) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], nickname } } }));
    scheduleSave(modelId, get);
  },
  setDisplayBlackout(modelId, on) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], displayBlackout: on } } }));
    scheduleSave(modelId, get);
  },
  setMusic(modelId, music) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], music } } }));
    scheduleSave(modelId, get);
  },
  setKeyAnimation(modelId, keyAnimation) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], keyAnimation } } }));
    scheduleSave(modelId, get);
  },
  setBatteryPacks(modelId, batteries) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], batteries } } }));
    scheduleSave(modelId, get);
  },
  displayName: (modelId) => get().settings[modelId]?.nickname || (modelById(modelId)?.name ?? modelId),
  forgetDevice(modelId) {
    void get().setPrefs({ knownDevices: (get().prefs.knownDevices ?? []).filter((id) => id !== modelId) });
    set((s) => { const settings = { ...s.settings }; delete settings[modelId]; return { settings, page: 'home' }; });
    void window.sword.saveSettings(modelId, { profiles: [], activeProfile: '', macros: [] });
    void window.sword.batteryClear(modelId);
  },
  setVariant(modelId, variant) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], variant } } }));
    scheduleSave(modelId, get);
  },

  async setPrefs(p) {
    const prefs = { ...get().prefs, ...p };
    set({ prefs });
    applyTheme(prefs);
    await window.sword.savePrefs(prefs);
  },

  async ensureSettings(modelId) {
    const cur = get().settings[modelId];
    if (cur) return cur;
    const model = modelById(modelId)!;
    let data = await window.sword.loadSettings(modelId);
    if (!data.profiles?.length) {
      const p = newProfile(model, 'Default');
      data = { profiles: [p], activeProfile: p.id, macros: data.macros ?? [] };
    }
    if (!data.profiles.some((p) => p.id === data.activeProfile)) data.activeProfile = data.profiles[0].id;
    set((s) => ({ settings: { ...s.settings, [modelId]: data } }));
    return data;
  },

  updateProfile(modelId, fn, section = 'all') {
    set((s) => {
      const file = s.settings[modelId];
      if (!file) return {};
      const profiles = file.profiles.map((p) => {
        if (p.id !== file.activeProfile) return p;
        const copy = structuredClone(p);
        fn(copy);
        return copy;
      });
      return { settings: { ...s.settings, [modelId]: { ...file, profiles } } };
    });
    if(modelId==='s75pro' && (section==='lighting'||section==='perKey'||section==='bar')){
      queueLight(section==='bar');
      return;
    }
    scheduleSave(modelId, get);
    if (section) schedule(modelId, section);
  },

  setMacros(modelId, macros) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], macros } } }));
    scheduleSave(modelId, get);
    schedule(modelId, 'macros');
  },

  addProfile(modelId, name) {
    const model = modelById(modelId)!;
    const p = newProfile(model, name);
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], profiles: [...s.settings[modelId].profiles, p], activeProfile: p.id } } }));
    scheduleSave(modelId, get);
  },

  removeProfile(modelId, id) {
    set((s) => {
      const file = s.settings[modelId];
      if (file.profiles.length <= 1) return {};
      const profiles = file.profiles.filter((p) => p.id !== id);
      return { settings: { ...s.settings, [modelId]: { ...file, profiles, activeProfile: file.activeProfile === id ? profiles[0].id : file.activeProfile } } };
    });
    scheduleSave(modelId, get);
  },

  renameProfile(modelId, id, name) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], profiles: s.settings[modelId].profiles.map((p) => (p.id === id ? { ...p, name } : p)) } } }));
    scheduleSave(modelId, get);
  },

  duplicateProfile(modelId, id) {
    set((s) => {
      const file = s.settings[modelId];
      const src = file.profiles.find((p) => p.id === id);
      if (!src) return {};
      const copy: Profile = { ...structuredClone(src), id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: `${src.name} (copy)` };
      return { settings: { ...s.settings, [modelId]: { ...file, profiles: [...file.profiles, copy], activeProfile: copy.id } } };
    });
    scheduleSave(modelId, get);
  },

  setActiveProfile(modelId, id) {
    set((s) => ({ settings: { ...s.settings, [modelId]: { ...s.settings[modelId], activeProfile: id } } }));
    scheduleSave(modelId, get);
    schedule(modelId, 'all');
  },

  replaceSettings(modelId, data) {
    set((s) => ({ settings: { ...s.settings, [modelId]: data } }));
    scheduleSave(modelId, get);
    schedule(modelId, 'all');
  },

  async save(modelId) {
    const data = get().settings[modelId];
    const auto=get().auto[modelId];
    if (data) await window.sword.saveSettings(modelId, auto && data.activeProfile===auto.previous && data.profiles.some(p=>p.id===auto.base)
      ? {...data,activeProfile:auto.base} : data);
  },

  toast(text, kind = 'info',device) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.filter(t=>t.text!==text || t.kind!==kind).slice(-2), { id, text, kind, ...device }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 6000 : 3000);
  },

  setBusy: (key, v) => set((s) => ({ busy: { ...s.busy, [key]: v } })),
  deviceFor: (modelId) => get().devices.find((d) => d.modelId === modelId),

  async call<T>(modelId: string, method: string, ...args: unknown[]): Promise<T> {
    const dev = get().deviceFor(modelId);
    if (!dev) throw new Error(get().t('disconnected'));
    const key = `${modelId}:${method}`;
    get().setBusy(key, true);
    try {
      return (await window.sword.call(dev.key, method, ...args)) as T;
    } catch (e) {
      const message=String(e);
      get().toast(message.includes('UNKNOWN:') ? (get().prefs.language==='ru'?'Не удалось подтвердить восстановление. Проверьте устройство и резервную копию.':'Recovery unconfirmed. Check the device and backup.') : friendlyError(get().t, message), 'error');
      throw e;
    } finally {
      get().setBusy(key, false);
    }
  },

  async clearLog() { await window.sword.clearLog(); set({ log: [] }); },
}));

function friendlyError(t: (k: TKey) => string, msg: string): string {
  if (/not connected|closed|HID/i.test(msg)) return t('errDisconnected');
  if (/asleep|no reply/i.test(msg)) return t('asleep');
  if (/USB/i.test(msg)) return t('errUsbOnly');
  return t('errGeneric');
}

function scheduleSave(modelId: string, get: () => State): void {
  // Nothing is written for a device until its setup walkthrough has finished (or been skipped).
  if (!(get().prefs.knownDevices ?? []).includes(modelId)) return;
  clearTimeout(saveTimers[modelId]);
  saveTimers[modelId] = setTimeout(() => void get().save(modelId), 400);
}

export const useT = (): ((k: TKey) => string) => useStore((s) => s.t);
export const useTn = (): ((n: string) => string) => useStore((s) => s.tn);

export const activeProfile = (s: State, modelId: string): Profile | undefined => {
  const f = s.settings[modelId];
  return f?.profiles.find((p) => p.id === f.activeProfile);
};
