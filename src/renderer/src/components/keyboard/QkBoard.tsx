import {useId} from 'react';
import {RK_DIAL} from '@shared/models/r75';
import {QK_DIAL} from '@shared/models/qk75';
import {QkPhoto} from '../DevicePhoto';
import type {Props} from './KeyboardView';

export function QkBoard({modelId,keys,colors={},pressed,selected,onKey,onKnob,knobSelected}:Props){
  const gap=useId(),blur=useId();
  const caps=keys.filter(k=>k.code!==168);
  const rk=modelId==='r75';
  const [cx,cy,r]=rk?RK_DIAL:QK_DIAL;
  return <svg viewBox={rk?'66 27 615 266':'52 21 644 281'} className="w-full h-full select-none" aria-label={rk?'Royal Kludge R75':'CIDOO QK75'}>
    <defs>
      <filter id={blur}><feGaussianBlur stdDeviation="1.3"/></filter>
      <mask id={gap}>
        <rect width="748" height="320" fill="white"/>
        {caps.map(k=><rect key={k.code} x={k.x} y={k.y} width={k.w} height={k.h} rx={4} fill="black"/>)}
        <circle cx={cx} cy={cy} r={r} fill="black"/>
      </mask>
    </defs>
    <QkPhoto rk={rk}/>
    <g pointerEvents="none" style={{mixBlendMode:'screen'}} mask={'url(#'+gap+')'}>
      <g fill="none" strokeWidth={4.5} filter={'url(#'+blur+')'}>
        {caps.map(k=>colors[k.code]&&<rect key={k.code} x={k.x} y={k.y} width={k.w} height={k.h} rx={4}
          stroke={'rgb('+colors[k.code].join(',')+')'}/>)}
      </g>
    </g>
    {caps.map(k=>{
      const c=colors[k.code];
      const paint=onKey&&k.code!==175?()=>onKey(k.code,false,false):undefined;
      return <rect key={k.code} data-code={k.code} data-hint={selected?.has(k.code)} className="key" data-down={pressed?.has(k.code)}
        x={k.x} y={k.y} width={k.w} height={k.h} rx={4} fill={paint&&c?'rgb('+c+')':'transparent'} fillOpacity={0.65}
        role={paint?'button':undefined} tabIndex={paint?0:undefined} aria-label={paint?k.name:undefined}
        onClick={paint} onKeyDown={e=>{if(paint&&(e.key==='Enter'||e.key===' ')){e.preventDefault();paint()}}}
        stroke={c?'rgb('+c.join(',')+')':'transparent'} strokeWidth={1.2} strokeOpacity={c?0.34:1}>
        <title>{k.name}</title>
      </rect>;
    })}
    {onKnob&&<circle cx={cx} cy={cy} r={r} role="button" aria-label="Колёсико"
      aria-pressed={!!knobSelected} tabIndex={0} className="key qk-knob"
      onClick={onKnob} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onKnob()}}}/>}
  </svg>;
}
