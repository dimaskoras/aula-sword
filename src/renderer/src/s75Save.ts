import {create} from 'zustand';
import {USER_LIGHT_MODE} from '@shared/protocols/aula04';
import type {SavedLight} from '@shared/s75Lighting';
import {activeProfile,useStore} from './store';
import {isOverridden} from './overrides';

type Status='idle'|'pending'|'usb'|'override'|'writing'|'accepted'|'failed'|'local-error';
export const useLightSave=create<{status:Status}>(()=>({status:'idle'}));
const status=(status:Status)=>useLightSave.setState({status});
const key='s75pro';
const entries=['keys','strip'] as const;
let timer:number|undefined;
let writing=false;
let generation=0;
function request(kind:typeof entries[number]):SavedLight|undefined{
  const k=activeProfile(useStore.getState(),key)?.keyboard;
  if(!k)return;
  if(kind==='strip')return k.barMode===undefined?undefined:{bar:k.barMode};
  return {lighting:k.lighting,perKey:k.lighting.mode===USER_LIGHT_MODE?k.perKey:{}};
}
function storage(kind:string){
  return 'swordry-usb-light:'+activeProfile(useStore.getState(),key)?.id+':'+kind;
}

// Save on every explicit edit. Queue only the final value for device flash.
// Delayed writes survive a renderer restart, but failed/uncertain writes are never replayed.
export function queueLight(strip:boolean){
  const kind=strip?'strip':'keys';
  const next=request(kind);
  if(!next)return;
  const id=++generation;
  const name=storage(kind);
  clearTimeout(timer);
  status('pending');
  localStorage.setItem(name,JSON.stringify(next));
  void useStore.getState().save(key).then(()=>{
    if(id===generation)resumeLighting();
  },()=>{
    if(id===generation){clearTimeout(timer);status('local-error')}
  });
}

export function resumeLighting(){
  clearTimeout(timer);
  timer=window.setTimeout(()=>void drain(),550);
}
async function drain(){
  if(writing)return;
  const store=useStore.getState();
  for(const kind of entries){
    const name=storage(kind);
    const raw=localStorage.getItem(name);
    if(!raw)continue;
    const next=request(kind);
    if(!next||JSON.stringify(next)!==raw)continue;
    if(store.deviceFor(key)?.link!=='usb'){status('usb');return}
    if(isOverridden(key)){status('override');return}
    writing=true;
    const id=generation;
    status('writing');
    localStorage.removeItem(name);
    try{
      await store.call(key,'saveS75Light',next);
      if(id===generation)status('accepted');
    }catch{
      if(id===generation)status('failed');
      return;
    }finally{
      writing=false;
      if(id!==generation)resumeLighting();
    }
    if(id!==generation)return;
  }
}
export function registerLighting(){
  resumeLighting();
  useStore.subscribe((s,p)=>{
    if(s.devices!==p.devices||s.settings[key]?.activeProfile!==p.settings[key]?.activeProfile)resumeLighting();
  });
}
