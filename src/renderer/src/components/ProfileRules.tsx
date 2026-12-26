import {useEffect,useRef,useState} from 'react';
import {create} from 'zustand';
import {validExe,winner,switchProfile,type Rule} from '@shared/profileRules';
import {useStore} from '../store';
import {canSwitchProfile} from '../apply';

const key='swordry-profile-rules-v1';
function read():Rule[] {
  try {
    const rows=JSON.parse(localStorage.getItem(key)??'[]');
    return rows.filter((r:Rule)=>validExe(r?.exe)&&typeof r.device==='string'&&typeof r.profile==='string').slice(0,128);
  } catch {return []}
}
const rulesState=create<{rules:Rule[];running:string[];error:boolean}>(()=>({rules:read(),running:[],error:false}));
function save(rules:Rule[]){
  localStorage.setItem(key,JSON.stringify(rules));
  rulesState.setState({rules});
}

export function useApplicationProfiles(){
  const rules=rulesState(s=>s.rules);
  useEffect(()=>{
    let stopped=false,timer:ReturnType<typeof setTimeout>;
    async function poll(){
      try {
        const running:string[]=rules.length?await window.sword.runningApps([...new Set(rules.map(r=>r.exe))]):[];
        if(stopped) return;
        rulesState.setState({running,error:false});
        const s=useStore.getState();
        const settings={...s.settings},auto={...s.auto};
        let changed=false,waiting=false;
        for(const [id,file] of Object.entries(settings)){
          if(!auto[id]&&!rules.some(r=>r.device===id)) continue;
          if(!canSwitchProfile(id)){waiting=true;continue}
          const ids=file.profiles.map(p=>p.id);
          const next=winner(rules,running,id,ids);
          const old=auto[id];
          const state=switchProfile(old && ids.includes(old.base)?old.base:file.activeProfile,file.activeProfile,old?.previous,next);
          if(next) auto[id]=state;
          else delete auto[id];
          if(file.activeProfile!==state.current || old?.previous!==next || old?.base!==state.base && next){
            changed=true;
            settings[id]={...file,activeProfile:state.current};
          }
        }
        if(changed) useStore.setState({settings,auto});
        if(!rules.length&&!waiting) return;
      } catch { if(!stopped) rulesState.setState({error:true}); }
      if(!stopped) timer=setTimeout(poll,4000);
    }
    void poll();
    return ()=>{stopped=true;clearTimeout(timer)};
  },[rules]);
}

export function useGearRule(device:string,profiles:{id:number}[],preset:number,blocked:boolean,load:(id:number)=>void){
  const {rules,running}=rulesState();
  const next=winner(rules,running,device,profiles.map(p=>String(p.id)));
  const last=useRef<{base:string;previous?:string}>({base:String(preset)});
  useEffect(()=>{
    if(blocked) return;
    const fallback=profiles.some(p=>String(p.id)===last.current.base)?last.current.base:String(profiles[0].id);
    const state=switchProfile(fallback,String(preset),last.current.previous,next);
    last.current=state;
    if(+state.current!==preset) load(+state.current);
  },[next,blocked,profiles,preset]);
}

export function ProfileRules({device,profiles,active}:{device:string;profiles:{id:string|number;name:string}[];active:string|number}){
  const ru=useStore(s=>s.prefs.language==='ru');
  const {rules,running,error}=rulesState();
  const own=rules.filter(r=>r.device===device);
  const [picked,pick]=useState('');
  const profile=profiles.some(p=>String(p.id)===picked)?picked:String(active);
  const [failed,fail]=useState(false);
  const update=(rows:Rule[])=>save([...rules.filter(r=>r.device!==device),...rows]);
  return <details className="panel px-4 py-3 text-sm">
    <summary className="cursor-pointer">{ru?'Профили приложений':'Application profiles'} · {own.length}</summary>
    <p className="my-3 text-muted">{ru?'Первое запущенное приложение в списке выбирает профиль на ПК. После закрытия вернётся предыдущий профиль. Автозаписи в устройство нет.':'The first running app wins. The previous PC profile returns on exit. No automatic device writes.'}</p>
    <div className="flex items-center flex-wrap gap-2">
      <select className="input" aria-label={ru?'Профиль':'Profile'} value={profile} onChange={e=>pick(e.target.value)}>
        {profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className="btn btn-sm" disabled={rules.length>=128} onClick={async()=>{
        try {
          const exe=await window.sword.chooseApp();
          if(exe) update([...own.filter(r=>r.exe.toLowerCase()!==exe.toLowerCase()),{exe,device,profile}]);
          fail(false);
        } catch {fail(true)}
      }}>{ru?'Выбрать приложение':'Choose app'}</button>
    </div>
    {(error||failed)&&<p role="alert">{ru?'Проверить приложения не удалось':'Could not check apps'}</p>}
    {own.map((r,i)=><div key={r.exe} className="flex gap-2 items-center mt-2">
      <span className="truncate flex-1" title={r.exe}>{i+1}. {r.exe.split('\\').pop()} → {profiles.find(p=>String(p.id)===r.profile)?.name??(ru?'Профиль удалён':'Missing profile')} {running.includes(r.exe)?'●':''}</span>
      <button className="btn btn-sm" disabled={!i} aria-label={ru?'Выше':'Move up'} onClick={()=>{const rows=own.slice();[rows[i-1],rows[i]]=[rows[i],rows[i-1]];update(rows)}}>↑</button>
      <button className="btn btn-sm" onClick={()=>update(own.filter(x=>x!==r))}>{ru?'Удалить':'Remove'}</button>
    </div>)}
  </details>;
}