// Keeps the device in sync with the active profile: changes are pushed as they happen,
// and readable values are pulled from the device when it connects.
import {create} from 'zustand';
import { modelById } from '@shared/models';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import type { LightingState, MouseProfile, Profile } from '@shared/types';
import { activeProfile, useStore } from './store';
import { isBarOverridden, isOverridden } from './overrides';

export type Section = 'lighting' | 'perKey' | 'bar' | 'settings' | 'keymap' | 'fnKeymap' | 'macros' | 'dpi' | 'buttons' | 'perf' | 'all';

export const useQkSave=create<{status:'idle'|'pending'|'verified'|'error'}>(()=>({status:'idle'}));
const useRkSave=create<ReturnType<typeof useQkSave.getState>>(()=>({status:'idle'}));
export const saveFor=(id:string)=>id==='r75'?useRkSave:useQkSave;
const rkFields=new Set<string>();
export function markRkFields(patch:Partial<LightingState>){
  for(const key of Object.keys(patch))rkFields.add(key);
}
const revisions:Record<string,number>={qk75:0,r75:0};
const timers: Record<string, ReturnType<typeof setTimeout>> = {};
const pending: Record<string, Set<Section>> = {};

const scheduledWrites = new Set<string>();
const bindingResets = new Set<string>();
const liveTimers = new Set<string>();

/** Coalesce rapid inputs and keep at most one scheduled write in flight per device. */
export function schedule(modelId: string, section: Section): void {
  if(modelById(modelId)?.protocol==='qk75'&&(section==='lighting'||section==='all')){
    revisions[modelId]++;
    saveFor(modelId).setState({status:'pending'});
  }
  (pending[modelId] ??= new Set()).add(section);
  armWrite(modelId);
}

export const canSwitchProfile=(id:string)=>!pending[id]?.size && !scheduledWrites.has(id) && !bindingResets.has(id);

function armWrite(modelId: string): void {
  const sections = pending[modelId];

  if (!sections?.size || scheduledWrites.has(modelId) || bindingResets.has(modelId)) return;
  const live = sections.has('lighting') || sections.has('perKey');
  if (modelById(modelId)?.protocol==='qk75'){clearTimeout(timers[modelId]);delete timers[modelId]}
  if (timers[modelId] && !live) return;
  if (timers[modelId] && live && liveTimers.has(modelId)) return;
  clearTimeout(timers[modelId]);
  if (live) liveTimers.add(modelId);
  timers[modelId] = setTimeout(() => {
    delete timers[modelId];
    liveTimers.delete(modelId);
    pending[modelId] = new Set();
    scheduledWrites.add(modelId);
    void push(modelId, sections).finally(() => {
      scheduledWrites.delete(modelId);
      armWrite(modelId);
    });
  }, modelById(modelId)?.protocol==='qk75'?420:live ? 65 : 350);
}

async function push(modelId: string, sections: Set<Section>): Promise<void> {
  const s = useStore.getState();
  const model = modelById(modelId);
  const file = s.settings[modelId];
  const p = file?.profiles.find((x) => x.id === file.activeProfile);
  if (!model || !p || !s.deviceFor(modelId) || s.deviceFor(modelId)?.key.endsWith(':passive')) return;
  const all = sections.has('all');
  const has = (x: Section): boolean => all || sections.has(x);
  s.setBusy(`${modelId}:sync`, true);
  try {
    if (model.kind === 'keyboard' && p.keyboard) {
      const k = p.keyboard;
      if(model.protocol==='qk75'){
        if(has('lighting')){
          const rev=revisions[modelId];
          try{
            if(modelId==='r75'){
              const fields=[...rkFields];
              rkFields.clear();
              await s.call(modelId,'setLighting',k.lighting,all||!fields.length?undefined:fields);
            }else await s.call(modelId,'setLighting',k.lighting);
            if(rev===revisions[modelId])saveFor(modelId).setState({status:'verified'});
          }catch{
            if(rev===revisions[modelId])saveFor(modelId).setState({status:'error'});
          }finally{
            if(modelId==='r75'&&rev===revisions[modelId]){
              const actual=await s.call<LightingState>(modelId,'readLighting').catch(()=>null);
              if(actual&&rev===revisions[modelId]&&activeProfile(useStore.getState(),modelId)?.id===p.id)
                s.updateProfile(modelId,profile=>{if(profile.keyboard)profile.keyboard.lighting=actual},null);
            }
          }
        }
        return;
      }
      if (model.protocol === 'aula04') return; // S75 USB lighting has its own explicit edit queue.
      if (has('macros')) await s.call(modelId, 'setMacros', file?.macros ?? []);
      if (has('keymap')) await s.call(modelId, 'setKeymap', 'base', k.keymap);
      if (has('fnKeymap') && model.features.fnLayer) await s.call(modelId, 'setKeymap', 'fn', k.fnKeymap);
      if (has('settings')) await s.call(modelId, 'setSettings', k.settings);
      // skip while blackout/music/gif is on, overrides.ts writes it back after
      const lit = !isOverridden(modelId);
      if (lit && (has('lighting') || has('perKey'))) {
        if (k.lighting.mode === USER_LIGHT_MODE) await s.call(modelId, 'setUserLight', k.perKey, k.lighting.brightness);
        else {
          // The S75 receiver acknowledges Off without blanking the keys. Keep the saved mode intact.
          const blackout = modelId === 's75pro' && s.deviceFor(modelId)?.link === '2.4g' && k.lighting.mode === 0;
          await s.call(modelId, 'setLighting', blackout ? { ...k.lighting, mode: 1, colorful: false, color: [0,0,0], brightness: 0 } : k.lighting);
        }
      }
      if (!isBarOverridden(modelId) && has('bar') && model.features.bar && k.barMode !== undefined) await s.call(modelId, 'setBarLight', k.barMode);
      if (all && modelId !== 'l99' && model.features.clock) await s.call(modelId, 'syncTime', 1).catch(() => undefined);
    }
    if (model.kind === 'mouse' && p.mouse) {
      const m = p.mouse;
      const macros = file?.macros ?? [];
      if (model.protocol!=='incott' && (has('macros') || has('buttons'))) {
        for (const [, a] of Object.entries(m.buttons)) if (a.type === 'macro' && macros[a.index]) await s.call(modelId, 'uploadMacro', a.index, macros[a.index].steps, a.mode, a.loops ?? 1);
      }
      if (has('buttons')) await s.call(modelId, 'setButtons', m.buttons);
      if (has('dpi')) {
        await s.call(modelId, 'setDpiStages', m.dpiStages);
        await s.call(modelId, 'setDpiCycle', Math.max(1, Math.min(6, m.dpiCount)), Math.min(m.dpiActive, m.dpiCount - 1), m.dpiLed, m.dpiExtra);
      }
      if (has('perf')) {
        await s.call(modelId, 'setPolling', m.polling);
        await s.call(modelId, 'setLiftOff', m.liftOff);
        await s.call(modelId, 'setToggle', 'motionSync', m.motionSync);
        await s.call(modelId, 'setToggle', 'angleSnap', m.angleSnap);
        await s.call(modelId, 'setToggle', 'ripple', m.ripple);
        await s.call(modelId, 'setPerformance', m.performance);
        await s.call(modelId, 'setDebounce', m.debounce);
        await s.call(modelId, 'setSleep', m.sleep);
        await s.call(modelId, 'setFireKey', m.fireKey.times, m.fireKey.intervalMs);
        // Receiver LED has no readable baseline.
      }
    }
  } catch {
    /* already toasted by call() */
  } finally {
    s.setBusy(`${modelId}:sync`, false);
  }
}

export async function resetAllBindings(modelId: string): Promise<'verified'|'ack-only'> {
  if(bindingResets.has(modelId)) throw Error('Reset in progress');
  bindingResets.add(modelId);
  clearTimeout(timers[modelId]);
  delete timers[modelId];
  liveTimers.delete(modelId);
  const state=useStore.getState();
  state.setBusy(modelId+':resetBindings',true);
  try {
    while(scheduledWrites.has(modelId))await new Promise(r=>setTimeout(r,20));
    const file=useStore.getState().settings[modelId];
    if(!file||!state.deviceFor(modelId))throw Error('Disconnected');
    const result=await state.call<'verified'|'ack-only'>(modelId,'resetBindings');
    if(result!=='verified'&&result!=='ack-only')throw Error('Unknown reset result');
    for(const section of ['keymap','fnKeymap','macros'] as const)pending[modelId]?.delete(section);
    if (modelId === 'f75') return result;
    // Clear stored macros and assignments in every profile so an old profile cannot restore a binding.
    const profiles=file.profiles.map(p=>p.keyboard?{...p,keyboard:{...p.keyboard,keymap:{},fnKeymap:{}}}:p);
    useStore.setState(s=>({settings:{...s.settings,[modelId]:{...file,profiles,macros:[]}}}));
    await state.save(modelId);
    if(modelId==='s75pro')await state.setPrefs({knob:{}});
    return result;
  }finally{
    state.setBusy(modelId+':resetBindings',false);
    bindingResets.delete(modelId);
    armWrite(modelId);
  }
}

/** Runs any pending push for the device right away and resolves once it has been written. */
export async function flush(modelId: string): Promise<void> {
  clearTimeout(timers[modelId]);
  const sections = pending[modelId];
  if (!sections || !sections.size) return;
  pending[modelId] = new Set();
  await push(modelId, sections);
}

/** Pushes the whole active profile (used when the user switches profiles). */
export const applyProfile = (modelId: string): Promise<void> => push(modelId, new Set<Section>(['all']));

/** Reads whatever the device can report and merges it into the active profile without writing anything. */
export async function pullFromDevice(modelId: string): Promise<boolean> {
  const s = useStore.getState();
  const model = modelById(modelId);
  if (!model || !s.deviceFor(modelId) || s.deviceFor(modelId)?.key.endsWith(':passive')) return false;
  s.setBusy(`${modelId}:pull`, true);
  try {
    if (model.kind === 'mouse') {
      const live = await s.call<Partial<MouseProfile>>(modelId, 'readAll');
      const got = live && Object.keys(live).length > 0;
      if (got) s.updateProfile(modelId, (p: Profile) => { if (p.mouse) Object.assign(p.mouse, live); }, null);
      return !!got;
    }
    if(model.protocol==='qk75'){
      if(scheduledWrites.has(modelId)||pending[modelId]?.size)return false;
      const rev=revisions[modelId];
      const light=await s.call<LightingState>(modelId,'readLighting');
      if(rev!==revisions[modelId])return false;
      saveFor(modelId).setState({status:'idle'});
      s.updateProfile(modelId,p=>{if(p.keyboard)p.keyboard.lighting=light},null);
      return true;
    }
    if (model.protocol === 'g5kb') {
      const light = await s.call<Partial<LightingState> | null>(modelId, 'readLighting').catch(() => null);
      const st = await s.call<Record<string, number>>(modelId, 'readSettings').catch(() => null);
      if (light || st) s.updateProfile(modelId, (p) => { if (!p.keyboard) return; if (light) Object.assign(p.keyboard.lighting, light); if (st) Object.assign(p.keyboard.settings, st); }, null);
      return !!(light || st);
    }
    // AULA "04" keyboards (S75 Pro) have no read-back for their settings: the only lighting read returns
    // the colours the LEDs show at this moment (used for the live view), not the saved per-key layout.
    // Tell the driver which effect the profile has, so it can follow changes made with the knob.
    if (model.protocol === 'aula04') {
      const mode = activeProfile(s, modelId)?.keyboard?.lighting.mode;
      if (mode !== undefined) await s.call(modelId, 'noteLightMode', mode).catch(() => undefined);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    s.setBusy(`${modelId}:pull`, false);
  }
}
