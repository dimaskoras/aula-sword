import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight,GripVertical,ChevronDown,Check} from 'lucide-react';
import {motionAllowed} from './Motion';
const key='swordry-device-order';
export function reorder(ids:string[],from:string,to:string){
  const copy=ids.slice();
  const a=ids.indexOf(from),b=ids.indexOf(to);
  if(a>=0 && b>=0) copy.splice(b,0,...copy.splice(a,1));
  return copy;
}
function readOrder():string[]{
  try {
    const saved=JSON.parse(localStorage.getItem(key)??'[]');
    if(Array.isArray(saved)) return [...new Set(saved.filter(v=>typeof v==='string'))];
  }catch{ /* First launch */ }
  return [];
}
export function useDeck(available:string[],ru:boolean){
  const [order,setOrder]=useState(readOrder);
  const [arranging,arrange]=useState(false);
  const [opened,open]=useState('');
  const [over,setOver]=useState('');
  const drag=useRef('');
  const root=useRef<HTMLDivElement>(null);
  const ids=[...order.filter(x=>available.includes(x)),...available.filter(x=>!order.includes(x))];
  const positions=useRef(new Map<string,DOMRect>());
  function move(from:string,to:string){
    if(!ids.includes(from)||!ids.includes(to)||from===to)return;
    for(const node of root.current?.querySelectorAll<HTMLElement>('[data-tile]')??[]){
      positions.current.set(node.dataset.tile!,node.getBoundingClientRect());
    }
    const next=reorder(ids,from,to);
    let i=0;
    const merged=[...order,...ids.filter(id=>!order.includes(id))].map(id=>ids.includes(id)?next[i++]:id);
    setOrder(merged);
    localStorage.setItem(key,JSON.stringify(merged));
  }
  useLayoutEffect(()=>{
    for(const node of root.current?.querySelectorAll<HTMLElement>('[data-tile]')??[]){
      const prev=positions.current.get(node.dataset.tile!);
      if(!prev||!motionAllowed()||!node.animate)continue;
      const rect=node.getBoundingClientRect();
      node.animate([{transform:'translate('+(prev.left-rect.left)+'px,'+(prev.top-rect.top)+'px)'},{transform:'none'}],
        {duration:230,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    positions.current.clear();
  },[order]);
  const edit=ids.length>1&&<button className="btn btn-sm" aria-pressed={arranging}
    onClick={()=>{arrange(!arranging);open('')}}>{arranging?<Check size={15}/>:<GripVertical size={15}/>}
    {arranging?(ru?'Готово':'Done'):(ru?'Порядок устройств':'Arrange devices')}</button>;
  function tile(id:string,name:string,content:ReactNode){
    const i=ids.indexOf(id);
    return <div key={id} data-tile={id} className="device-tile" data-expanded={opened===id} data-target={over===id}
      draggable={arranging} onDragStart={e=>{
        if(!arranging){e.preventDefault();return}
        drag.current=id;e.dataTransfer.setData('text/plain',name);e.dataTransfer.effectAllowed='move';
      }} onDragOver={e=>{if(drag.current){e.preventDefault();setOver(id)}}}
      onDrop={e=>{if(drag.current){e.preventDefault();move(drag.current,id);setOver('');drag.current=''}}}
      onDragEnd={()=>{drag.current='';setOver('')}}>
      {arranging&&<div className="flex items-center justify-between mb-2">
        <button className="btn btn-icon" title={ru?'Раньше':'Earlier'} aria-label={(ru?'Раньше · ':'Earlier · ')+name} disabled={!i} onClick={()=>move(id,ids[i-1])}><ArrowLeft size={15}/></button>
        <GripVertical size={18}/>
        <button className="btn btn-icon" title={ru?'Позже':'Later'} aria-label={(ru?'Позже · ':'Later · ')+name} disabled={i===ids.length-1} onClick={()=>move(id,ids[i+1])}><ArrowRight size={15}/></button>
      </div>}
      <div inert={arranging}>{content}</div>
    </div>;
  }
  function toggle(id:string,name:string,photo:ReactNode){
    return <button className="device-photo" aria-expanded={opened===id} aria-label={(ru?'Быстрые настройки · ':'Quick settings · ')+name}
      onClick={()=>open(opened===id?'':id)}>{photo}<ChevronDown className="expander" size={17}/></button>;
  }
  return {root,ids,edit,tile,toggle,opened,arranging,custom:order.length>0};
}
export function QuickSettings({open,children}:{open:boolean;children:ReactNode}){
  return <div className="quick-settings" inert={!open} data-open={open}><div>{children}</div></div>;
}
