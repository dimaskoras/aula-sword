import {create} from 'zustand';
import {defaults,preset,transition,truckColors,type Effect,type TruckInfo,type TruckCommand,type TruckState,type Options} from '@shared/truck';

type Mode={
  enabled:boolean; options:Options; info:TruckInfo; busy:boolean;
  error:'port'|'folder'|null; live:TruckState|null
};
const configKey='truck-sync-1';
function prefs(){
  try{
    const saved=JSON.parse(localStorage.getItem(configKey)??'null');
    if(saved?.options?.colors)return {enabled:saved.enabled===true,options:saved.options as Options};
  }catch{/* damaged preferences */}
  return {enabled:false,options:preset('Realistic')};
}
export const useTruck=create<Mode>(()=>({...prefs(),busy:false,error:null,live:null,
  info:{plugin:'absent',keys:defaults,mapped:false}}));
useTruck.subscribe(({enabled,options},prev)=>{
  if(prev.enabled!==enabled||prev.options!==options)localStorage.setItem(configKey,JSON.stringify({enabled,options}));
});
let state:TruckState|undefined;
let effect:{kind:Effect;at:number}|undefined;
let expiry:number|undefined,lastUpdate=0;
function reset(){
  clearTimeout(expiry);
  state=undefined;effect=undefined;
  useTruck.setState({live:null});
}
export function truckSource(){
  const {info,options}=useTruck.getState();
  return state?truckColors(state,info.keys,options,performance.now(),effect):{};
}
export async function truckCommand(action:TruckCommand){
  if(useTruck.getState().busy||!window.sword.truck)return;
  useTruck.setState({busy:true,error:null});
  try{
    if(action==='disable'||action==='remove'){
      reset();
      useTruck.setState({enabled:false});
      if(action==='remove')await window.sword.truck('disable');
    }
    const info=await window.sword.truck(action);
    useTruck.setState({info,...(action==='enable'?{enabled:true}:{})});
  }catch{
    useTruck.setState(action==='enable'?{enabled:false,error:'port'}:{error:'folder'});
  }finally{useTruck.setState({busy:false})}
}
export function registerTruckMode(sync:()=>void){
  if(!window.sword.onTruck)return;
  useTruck.subscribe((s,p)=>{if(!!s.live!==!!p.live)sync()});
  window.sword.onTruck(next=>{
    if(!next){reset();useTruck.setState({error:'port',enabled:false});return}
    if(!useTruck.getState().enabled)return;
    if(next.paused<0){reset();return}
    if(!state)void truckCommand('status');
    clearTimeout(expiry);
    expiry=window.setTimeout(reset,2500);
    const now=performance.now();
    const kind=transition(state,next);
    if(kind)effect={kind,at:now};
    if(!state||next.paused!==state.paused||now-lastUpdate>300){
      lastUpdate=now;useTruck.setState({live:next});
    }
    state=next;
  });
  void truckCommand(useTruck.getState().enabled?'enable':'status');
}
