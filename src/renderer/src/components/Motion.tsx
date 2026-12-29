import {DevicePhoto} from './DevicePhoto';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Check, CircleAlert, Info, RefreshCw} from 'lucide-react';
import {create} from 'zustand';
import {useStore,useT,type Toast} from '../store';
import {imageFor} from '../assets';
import {modelById} from '@shared/models';

export const motionAllowed=()=>window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)').matches;

// An independent ring can travel across wrapped rows without moving the hit targets.
export function ChoiceRing({children,className,label}:{children:ReactNode;className:string;label:string}){
  const root=useRef<HTMLDivElement>(null);
  const marker=useRef<HTMLSpanElement>(null);
  const place=()=>{
      const box=root.current!,ring=marker.current!;
      const active=box.querySelector<HTMLElement>(':scope > [aria-pressed=true]');
      ring.hidden=!active;
      if(!active)return;
      Object.assign(ring.style,{width:active.offsetWidth+'px',height:active.offsetHeight+'px',
        transform:'translate('+active.offsetLeft+'px,'+active.offsetTop+'px)'});
    };
  useLayoutEffect(place);
  useLayoutEffect(()=>{
    const box=root.current!;
    if(typeof ResizeObserver==='undefined') return;
    const watch=new ResizeObserver(place);
    watch.observe(box);
    return ()=>watch.disconnect();
  },[]);
  return <div ref={root} role="group" aria-label={label} className={'choice-ring '+className}>
    <span ref={marker} className="choice-marker" aria-hidden="true"/>{children}
  </div>;
}

export const useScan=create<{busy:boolean}>(()=>({busy:false}));
export function ScanButton({small=false}:{small?:boolean}){
  const busy=useScan(s=>s.busy);
  const t=useT();
  const ru=useStore(s=>s.prefs.language==='ru');
  const label=busy?(ru?'Поиск устройств…':'Searching…'):t('rescan');
  async function scan(){
    if(useScan.getState().busy) return;
    useScan.setState({busy:true});
    try{
      const jobs:Promise<void>[]=[window.sword.rescan()];
      window.dispatchEvent(new CustomEvent('gear:rescan',{detail:jobs}));
      const result=await Promise.allSettled(jobs);
      if(result.some(r=>r.status==='rejected')) throw Error('scan');
    }catch{useStore.getState().toast(ru?'Не удалось завершить поиск':'Scan failed','error')}
    finally{useScan.setState({busy:false})}
  }
  return <button aria-busy={busy} className={'btn btn-icon scan-button'+(small?' btn-ghost':'')} disabled={busy}
    title={label} aria-label={label} onClick={()=>void scan()}><RefreshCw size={small?16:17}/></button>;
}

function Notice({item}:{item:Toast}){
  const [leaving,leave]=useState(false);
  useEffect(()=>{
    const timer=setTimeout(()=>leave(true),item.kind==='error'?5800:2800);
    return ()=>clearTimeout(timer);
  },[item.kind]);
  const Icon=item.kind==='ok'?Check:item.kind==='error'?CircleAlert:Info;
  const model=item.modelId?modelById(item.modelId):undefined;
  const photo=model?imageFor(model.image):item.photo;
  return <div className="toast notice flex items-center gap-3" data-leaving={leaving} data-kind={item.kind}>
    {photo?<span className="connection-photo"><DevicePhoto alt="" src={photo}/>{model&&<Check size={15}/>}</span>:<Icon size={18}/>}
    <span className="min-w-0 break-words">{item.text}</span>
  </div>;
}
export function Notices({items}:{items:Toast[]}){
  return <div aria-live="polite" className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
    {items.map(item=><Notice key={item.id} item={item}/>)}
  </div>;
}
