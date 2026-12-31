import {createClient} from '@shared/client';
import {useStore} from './store';

type Handler=(e:unknown,...args:unknown[])=>void;
type Packet={id:number;token:string;error?:string;result:unknown;channel:string;args:unknown[]};
const host=window as unknown as {
  __TAURI_INTERNALS__?:{invoke:(cmd:string,args?:unknown)=>Promise<unknown>};
  __swordryDeliver?:(p:Packet)=>void;
  __swordryIdle?:()=>void;
  __swordrySettings?:()=>void;
  sword:ReturnType<typeof createClient>;
};
const tauri=host.__TAURI_INTERNALS__;
if(tauri){
  const token=crypto.randomUUID();
  let seq=0;
  const pending=new Map<number,{resolve:(r:unknown)=>void;reject:(e:Error)=>void}>();
  const listeners=new Map<string,Set<Handler>>();
  const post=(channel:string,args:unknown[],id=0)=>{
    const payload=JSON.parse(JSON.stringify({token,id,channel,args},(_,v)=>v instanceof Uint8Array?{$bytes:Array.from(v)}:v));
    return tauri.invoke('dispatch',{payload});
  };
  host.__swordryDeliver=p=>{
    if(p.id){
      if(p.token!==token)return;
      const task=pending.get(p.id);
      pending.delete(p.id);
      if(p.error)task?.reject(new Error(p.error));else task?.resolve(p.result);
    }else listeners.get(p.channel)?.forEach(f=>f(null,...p.args));
  };
  const bridge={
    on(channel:string,h:Handler){
      const set=listeners.get(channel)??new Set();
      set.add(h);listeners.set(channel,set);
      if(channel==='display:power')void tauri.invoke('display_off').then(off=>{if(off&&set.has(h))h(null,'off')});
      if(channel==='osd:show')void tauri.invoke('osd_ready');
      return this;
    },
    off(channel:string,h:Handler){listeners.get(channel)?.delete(h);return this},
    send(channel:string,...args:unknown[]){void post(channel,args)},
    invoke(channel:string,...args:unknown[]){
      return new Promise((resolve,reject)=>{
        const id=++seq;
        pending.set(id,{resolve,reject});
        post(channel,args,id).catch(e=>{pending.delete(id);reject(e)});
      });
    }
  };
  host.sword=createClient(bridge as unknown as Parameters<typeof createClient>[0]);
  if(!location.hash){
    const openSettings=()=>{
      if(!useStore.getState().ready)return;
      void tauri.invoke('take_settings').then(open=>{
        if(open)useStore.getState().setPage('settings');
      });
    };
    host.__swordrySettings=openSettings;
    useStore.subscribe((s,old)=>{if(s.ready&&!old.ready)queueMicrotask(openSettings)});
    host.__swordryIdle=()=>{
      const s=useStore.getState();
      if(!s.ready||pending.size||Object.values(s.busy).some(Boolean))return;
      const keep=Object.values(s.settings).some(f=>f?.music?.enabled||f?.keyAnimation?.enabled)
        ||localStorage.getItem('swordry-game-sync')==='1'
        ||JSON.parse(localStorage.getItem('truck-sync-1')||'null')?.enabled
        ||JSON.parse(localStorage.getItem('swordry-profile-rules-v1')||'[]').length;
      if(!keep)void tauri.invoke('unload');
    };
    document.addEventListener('mousedown',e=>{
      const el=e.target as Element;
      if(e.button===0&&el.closest('.drag')&&!el.closest('.no-drag,button,input,select,textarea,a'))
        void tauri.invoke('drag',{double:e.detail===2});
    });
  }
}
