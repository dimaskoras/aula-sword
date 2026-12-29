import {useId,type ComponentProps} from 'react';
import {QK_FRAME} from '@shared/models/qk75';
import {imageFor} from '../assets';

// Use the same silhouette and source coordinates in the catalogue and in Studio.
export function QkPhoto(){
  const id=useId();
  return <>
    <defs><clipPath id={id}><rect {...QK_FRAME}/></clipPath></defs>
    <image href={imageFor('qk75')} width={748} height={320} clipPath={'url(#'+id+')'} />
  </>;
}

export function DevicePhoto(props:ComponentProps<'img'>){
  if(props.src!==imageFor('qk75'))return <img {...props}/>;
  return <svg viewBox="54 23 640 277" className={'qk-photo '+(props.className??'')}
    role={props.alt?'img':undefined} aria-label={props.alt||undefined} aria-hidden={!props.alt}>
    <QkPhoto/>
  </svg>;
}
