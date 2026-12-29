import {useEffect,useState} from 'react';
import {Mouse,RotateCcw,RotateCw} from 'lucide-react';
import {modelById} from '@shared/models';
import {wheelAction} from '@shared/qk75';
import type {KeyAction} from '@shared/types';
import {MEDIA_ACTIONS} from '@shared/keycodes';
import {KNOB_LABELS} from '@shared/knob';
import {useStore,useT,activeProfile} from '../../store';
import {QkGuide} from './QkGuide';
import {Card,Segmented} from '../ui';
import {KeyboardView} from './KeyboardView';
import {ActionPicker,describeAction} from '../ActionPicker';

const choices=[
  {id:'press',code:168,icon:Mouse,en:'Press',usage:226},
  {id:'left',code:-2,icon:RotateCcw,en:'Turn left',usage:234},
  {id:'right',code:-1,icon:RotateCw,en:'Turn right',usage:233}
] as const;
const media=MEDIA_ACTIONS.filter(m=>[226,233,234,181,182,183,205].includes(m.usage));

export function QkKeys({ru,modelId='qk75'}:{ru:boolean;modelId?:string}){
  const model=modelById(modelId)!;
  const rk=modelId==='r75';
  const [layer,setLayer]=useState(0);
  const [hint,highlight]=useState<number>();
  const online=useStore(s=>s.deviceFor(modelId)?.link==='usb'&&!s.deviceFor(modelId)?.key.endsWith(':passive'));
  const [open,show]=useState(false);
  return <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5">
    <Card title={model.brand+' '+model.name}>
      {!rk&&<Segmented value={layer} onChange={setLayer} options={[{value:0,label:'Windows'},{value:2,label:'Windows · Fn'}]}/>}
      <div className="my-4">
        <KeyboardView modelId={modelId} keys={model.layout!} selected={hint?new Set([175,hint]):undefined} knobSelected={open} onKnob={online?()=>show(true):undefined}/>
      </div>
      <button className="btn btn-sm" disabled={!online} aria-pressed={open} onClick={()=>show(true)}>{ru?'Колёсико':'Wheel'}</button>
    </Card>
    <div className="min-w-0">
    {open&&online?<Wheel modelId={modelId} key={layer} layer={layer} ru={ru}/>:<Card title={ru?'Назначения':'Bindings'}>
      <p className="text-sm text-muted">{!online?(ru?'Для настройки колёсика подключите клавиатуру по USB.':'Connect via USB to set up the wheel.'):ru?'Нажмите на колёсико в правом верхнем углу клавиатуры, чтобы изменить нажатие или повороты.':'Click the wheel at the top right of the keyboard to change its actions.'}</p>
    </Card>}
    {!rk&&<QkGuide ru={ru} highlight={highlight}/>}
    </div>
  </div>
}

function Wheel({layer,ru,modelId}:{layer:number;ru:boolean;modelId:string}){
  const t=useT();
  const [code,select]=useState(168);
  const [busy,setBusy]=useState(false);
  const [values,setValues]=useState<Record<number,number>>({});
  const [unavailable,fail]=useState<number[]>([]);
  const [draft,setDraft]=useState<KeyAction>();
  const profile=useStore(s=>activeProfile(s,modelId));
  const saved=profile?.keyboard?.qkLayers?.[layer]?.[code];
  useEffect(()=>{
    let valid=true;
    for(const choice of choices){
      const c=choice.code;
      void useStore.getState().call<number>(modelId,'qkReadKey',layer,c)
        .then(v=>{if(valid)setValues(old=>({...old,[c]:v}))}).catch(()=>{if(valid)fail(old=>[...old,c])});
    }
    return ()=>{valid=false};
  },[layer,modelId]);
  async function save(){
    if(!draft||busy)return;
    const s=useStore.getState();
    setBusy(true);
    try{
      const value=await s.call<number>(modelId,'qkKey',layer,code,draft);
      setValues(old=>({...old,[code]:value}));
      setDraft(undefined);
      if(activeProfile(useStore.getState(),modelId)?.id===profile?.id)
        s.updateProfile(modelId,p=>{
          const layers=p.keyboard!.qkLayers??={};
          (layers[layer]??={})[code]=draft;
        },null);
      s.toast(ru?'Назначение записано и проверено':'Assignment saved and verified','ok');
    }catch{/* store reports device errors */}finally{setBusy(false)}
  }
  return <Card title={ru?'Колёсико':'Wheel'}>
    <div className="flex flex-col gap-1 mb-4">
      {choices.map(({id,code:c,icon:Icon,en})=>{
        const value=values[c],action=wheelAction(value);
        return <button key={c} className="btn justify-start" disabled={busy} aria-pressed={code===c} onClick={()=>{select(c);setDraft(undefined)}}>
          <Icon size={16} aria-hidden="true"/>
          <span className="flex-1 text-left">{ru?KNOB_LABELS[id]:en}</span>
          <span className="text-xs text-muted">{action?describeAction(action,[],t as never):unavailable.includes(c)?(ru?'Нет ответа':'Unavailable'):value===undefined?'…':'0x'+value.toString(16)}</span>
        </button>
      })}
    </div>
    <ActionPicker key={[code,values[code]].join('/')} value={draft??wheelAction(values[code])} onChange={setDraft}
      kinds={['media','key','shortcut','disable']} mediaActions={media} macros={[]} showIcons/>
    <div className="mt-4 flex flex-wrap gap-2">
      <button className="chip" onClick={()=>setDraft({type:'media',usage:choices.find(c=>c.code===code)!.usage})}>{ru?'Управление звуком':'Volume control'}</button>
      {saved&&<button className="chip" onClick={()=>setDraft(saved)}>{ru?'Из профиля':'From profile'}</button>}
    </div>
    {draft&&<p className="mt-3 text-sm">{ru?'Новое действие — ':'New action — '}{describeAction(draft,[],t as never)}</p>}
    <button className="btn btn-primary mt-4" disabled={values[code]===undefined||!draft||busy} onClick={save}>{ru?'Записать назначение':'Write assignment'}</button>
  </Card>
}
