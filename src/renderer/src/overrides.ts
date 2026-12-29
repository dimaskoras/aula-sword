// lighting that temporarily replaces the profile's (the profile itself isn't touched).
// priority: monitor off > game > music > gif on the keys. profile writes + knob tracking wait meanwhile
// (apply.ts, bridges.ts)
import {registerLighting,resumeLighting} from './s75Save';
import {create} from 'zustand';
import type {GameStatus,SourceName} from '@shared/gameLights';
import type {Frame} from '@shared/liveLighting';
import { modelById } from '@shared/models';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import { acquireAudio, releaseAudio } from './audio';
import { animationSource, rhythmSource, startLive, stopLive } from './liveEngine';
import { activeProfile, useStore } from './store';

import {registerTruckMode,truckSource,useTruck} from './truckMode';
type Look = 'truck' | 'game' | 'dark' | 'rhythm' | 'effect' | 'animation' | 'base';
const LIVE: Look[] = ['truck','game','rhythm', 'animation'];

const MUSIC_STOP_DELAY_MS = 3000; // players pause briefly between tracks

let displayOff = false;
let mediaPlaying = false;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
const shown = new Map<string, Exclude<Look, 'base'>>();
let queue: Promise<void> = Promise.resolve();
const serial = (job: () => Promise<void>): void => { queue = queue.then(job).catch(() => undefined); };

export const isOverridden = (modelId: string): boolean => shown.has(modelId);
// only the blackout touches the side bar
export const isBarOverridden = (modelId: string): boolean => shown.get(modelId) === 'dark';

function wanted(modelId: string): Look {
  const s = useStore.getState();
  const model = modelById(modelId);
  const file = s.settings[modelId];
  if (!model?.features.lighting || !file) return 'base';
  if (model.protocol === 'aula04' && (modelId !== 's75pro' || s.deviceFor(modelId)?.link !== 'usb')) return 'base';
  if (displayOff && model.features.displayBlackout && file.displayBlackout !== false) return 'dark';
  const usb = s.deviceFor(modelId)?.link === 'usb' && model.protocol === 'aula04';
  if (modelId==='s75pro' && usb && useTruck.getState().live) return 'truck';
  if (modelId==='s75pro' && usb && gameColors) return 'game';
  if (mediaPlaying && file.music?.enabled) return (file.music.kind ?? 'rhythm') === 'rhythm' && usb ? 'rhythm' : 'effect';
  if (file.keyAnimation?.enabled && file.keyAnimation.libraryId && usb) return 'animation';
  return 'base';
}

async function show(modelId: string, look: Look, force = false): Promise<void> {
  const s = useStore.getState();
  const model = modelById(modelId);
  const k = activeProfile(s, modelId)?.keyboard;
  const was: Look = shown.get(modelId) ?? 'base';
  if (!model || !k) { await leaveLive(modelId, was); shown.delete(modelId); return; }
  if (was === look && !force) return;
  if (!s.deviceFor(modelId)) {
    await leaveLive(modelId,was);
    shown.delete(modelId);
    return;
  }
  await leaveLive(modelId, was);
  if (look !== 'base') shown.set(modelId, look);
  const file = s.settings[modelId];
  try {
    if (model.protocol === 'aula04' && look === 'dark') {
      await s.call(modelId, 'setLiveLight', {});
      return;
    }
    if (look === 'dark') {
      // S75 Pro: brightness 0 turns the strip back on and mode 0 is ignored, so the bar goes first and
      // then an all-black per-key layout at brightness 1.
      const barOff = model.barModes?.find((b) => b.name === 'Off')?.mode;
      if (model.features.bar && barOff !== undefined) await s.call(modelId, 'setBarLight', barOff);
      if (model.features.perkey) await s.call(modelId, 'setUserLight', {}, 1);
      else await s.call(modelId, 'setLighting', { ...k.lighting, brightness: 0 });
      return;
    }
    // bar first, see above
    if (model.protocol !== 'aula04' && was === 'dark' && model.features.bar && k.barMode !== undefined) await s.call(modelId, 'setBarLight', k.barMode);
    if (look==='truck'){
      startLive(modelId,truckSource);
      return;
    }
    if (look === 'game' && gameColors) {
      const initial=gameColors;
      startLive(modelId,()=>gameColors??initial);
      return;
    }
    if (look === 'rhythm' && file?.music) {
      if (!(await acquireAudio())) s.toast(s.t('audioUnavailable'), 'error');
      startLive(modelId, rhythmSource(modelId, file.music));
      return;
    }
    if (look === 'animation' && file?.keyAnimation) {
      const source = await animationSource(modelId, file.keyAnimation);
      if (source) { startLive(modelId, source); return; }
      shown.delete(modelId); // deleted from the library
      look = 'base';
    }
    if (model.protocol === 'aula04') {
      if (look === 'base') {shown.delete(modelId);if(modelId==='s75pro')resumeLighting()}
      if (modelId === 's75pro' && s.deviceFor(modelId)?.link === 'usb') {
        const frame=Object.fromEntries((model.layout??[]).map(key=>{
          const color=k.lighting.mode===USER_LIGHT_MODE?k.perKey[key.code]??[0,0,0]:k.lighting.color;
          return [key.code,color.map(v=>k.lighting.mode===0?0:Math.round(v*k.lighting.brightness/5))];
        }));
        await s.call(modelId, 'setLiveLight', frame);
      }
      return;
    }
    if (look === 'effect' && file?.music) await s.call(modelId, 'setLighting', { ...k.lighting, mode: file.music.mode, speed: file.music.speed });
    else if (k.lighting.mode === USER_LIGHT_MODE) await s.call(modelId, 'setUserLight', k.perKey, k.lighting.brightness);
    else await s.call(modelId, 'setLighting', k.lighting);
    if (look === 'base') shown.delete(modelId);
  } catch {
    // call() already showed a toast, the next change or reconnect tries again
  }
}

async function leaveLive(modelId: string, was: Look): Promise<void> {
  if (!LIVE.includes(was)) return;
  await stopLive(modelId);
  if (was === 'rhythm') releaseAudio();
  useStore.setState((st) => { const liveLight = { ...st.liveLight }; delete liveLight[modelId]; return { liveLight }; });
}

function syncAll(): void {
  serial(async () => {
    const ids = new Set([...useStore.getState().devices.map((d) => d.modelId), ...shown.keys()]);
    for (const id of ids) await show(id, wanted(id));
  });
}

const musicWanted = (): boolean => Object.values(useStore.getState().settings).some((f) => f?.music?.enabled);

interface Gaming {
  enabled:boolean;
  source:SourceName|null;
  status:GameStatus;
}
const storageKey='swordry-game-sync';
export const useGaming=create<Gaming>(()=>({
  enabled:localStorage.getItem(storageKey)==='1',
  source:null,status:{chroma:'off',cs2:'off',configured:false}
}));
export function toggleGaming(enabled:boolean){
  localStorage.setItem(storageKey,enabled?'1':'0');
  useGaming.setState({enabled});
}
let gameColors:Frame|undefined;
function registerGames(){
  if(!window.sword.watchGames)return;
  let watching:boolean|undefined;
  let generation=0;
  const pending=new Map<SourceName,Frame>();
  const timers=new Map<SourceName,ReturnType<typeof setTimeout>>();
  const refresh=()=>{
    const source=pending.has('chroma')?'chroma':pending.has('cs2')?'cs2':null;
    gameColors=source?pending.get(source):undefined;
    if(source!==useGaming.getState().source){
      useGaming.setState({source});
      syncAll();
    }
  };
  window.sword.onGameFrame(({game,colors})=>{
    if(!watching)return;
    clearTimeout(timers.get(game));
    if(colors){
      pending.set(game,colors);
      timers.set(game,setTimeout(()=>{pending.delete(game);refresh()},3500));
    } else pending.delete(game);
    refresh();
  });
  window.sword.onGameStatus(status=>useGaming.setState({status}));
  const reconcile=()=>{
    const next=useGaming.getState().enabled && useStore.getState().deviceFor('s75pro')?.link==='usb';
    if(watching===next)return;
    watching=next;
    const id=++generation;
    if(!next){
      pending.clear();timers.forEach(t=>clearTimeout(t));timers.clear();refresh();
    }
    void window.sword.watchGames(next).then(status=>{
      if(generation===id)useGaming.setState({status});
    }).catch(()=>{
      if(generation===id)useGaming.setState(s=>({status:{...s.status,chroma:'fault'}}));
    });
  };
  useGaming.subscribe((s,p)=>{if(s.enabled!==p.enabled)reconcile()});
  useStore.subscribe((s,p)=>{if(s.devices!==p.devices)reconcile()});
  reconcile();
}

export function registerOverrides(): void {
  registerLighting();
  registerGames();
  registerTruckMode(syncAll);
  window.sword.onDisplayPower((state) => {
    if (displayOff === (state === 'off')) return;
    displayOff = state === 'off';
    syncAll();
  });

  window.sword.onMediaPlayback((state) => {
    clearTimeout(stopTimer);
    if (state === 'playing') {
      if (!mediaPlaying) { mediaPlaying = true; syncAll(); }
    } else if (mediaPlaying) {
      stopTimer = setTimeout(() => { mediaPlaying = false; syncAll(); }, MUSIC_STOP_DELAY_MS);
    }
  });

  let watching = musicWanted();
  if (watching) window.sword.setMediaWatch(true);
  syncAll();

  useStore.subscribe((s, prev) => {
    // media watcher only while some keyboard has music on
    const want = musicWanted();
    if (want !== watching) {
      watching = want;
      window.sword.setMediaWatch(want);
      if (!want) { clearTimeout(stopTimer); mediaPlaying = false; }
    }
    for (const id of Object.keys(s.settings)) {
      const a = s.settings[id], b = prev.settings[id];
      if (a === b || (a && b && a?.music === b?.music && a?.keyAnimation === b?.keyAnimation && a?.displayBlackout === b?.displayBlackout)) continue;
      const look = wanted(id);
      const edited = (look === 'rhythm' || look === 'effect') ? a?.music !== b?.music : look === 'animation' ? a?.keyAnimation !== b?.keyAnimation : false;
      serial(() => show(id, look, edited));
    }
    // reconnected (or switched between cable and receiver)
    if (s.devices !== prev.devices) {
      for (const d of s.devices) {
        if (prev.devices.some((p) => p.key === d.key)) continue;
        if (shown.has(d.modelId) || wanted(d.modelId) !== 'base') serial(() => show(d.modelId, wanted(d.modelId), true));
      }
    }
  });
}

export const useQkSession=create<{enabled:boolean}>(()=>({enabled:false}));
