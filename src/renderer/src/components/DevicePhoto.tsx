import {useId,type ComponentProps} from 'react';
import {RK_FRAME} from '@shared/models/r75';
import {QK_FRAME} from '@shared/models/qk75';
import {imageFor} from '../assets';

// Use the same silhouette and source coordinates in the catalogue and in Studio.
export function QkPhoto({rk=false}:{rk?:boolean}){
  const id=useId();
  return <>
    <defs><clipPath id={id}><rect {...(rk?RK_FRAME:QK_FRAME)}/></clipPath></defs>
    <image href={imageFor(rk?'r75':'qk75')} preserveAspectRatio="none" width={748} height={320} clipPath={'url(#'+id+')'} />
  </>;
}

export function DevicePhoto(props:ComponentProps<'img'>){
  const rk=props.src===imageFor('r75');
  if(!rk&&props.src!==imageFor('qk75'))return <img {...props}/>;
  return <svg viewBox={rk?'68 29 611 262':'54 23 640 277'} className={'qk-photo '+(props.className??'')}
    role={props.alt?'img':undefined} aria-label={props.alt||undefined} aria-hidden={!props.alt}>
    <QkPhoto rk={rk}/>
  </svg>;
}
