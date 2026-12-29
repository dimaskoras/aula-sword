import {useState} from 'react';
import {scLimits,type ScSettings,type ScAction} from '@shared/sc590';
import photo from '../assets/gear/sc590.jpg';

export function ScPhoto({className,angle=false}:{className:string;angle?:boolean}){
  return <svg className={className} viewBox={angle?'512 0 512 512':'0 1536 512 512'} aria-label="AULA SC590 Pro" role="img">
    <svg x={angle?512:0} y={angle?0:1536} width="512" height="512" overflow="hidden">
      <image href={photo} x={angle?-512:0} y={angle?0:-1536} width="2048" height="2048"/>
    </svg>
  </svg>
}
export function ScControls({value,busy,confirm,act,ru}:{value?:ScSettings;busy:boolean;confirm:boolean;act:(a:ScAction)=>void;ru:boolean}){
  const [yes,set]=useState(false);
  const t=(r:string,en:string)=>ru?r:en;
  const blocked=busy||confirm&&!yes;
  return <section className="panel p-4 grid gap-3" aria-busy={busy}>
    <div className="flex items-center justify-between"><strong>{value?.battery!=null? t('Заряд ','Battery ')+value.battery+'%':'SC590 Pro'}</strong>
    <button className="btn" disabled={busy} onClick={()=>act({type:'sc590',op:'read'})}>{busy?t('Обмен…','Reading…'):t('Считать с мыши','Read mouse')}</button></div>
    {confirm&&<label><input type="checkbox" checked={yes} onChange={e=>set(e.target.checked)}/> {t('Модель не указана в USB. Подтверждаю, что это SC590 Pro','USB model missing. I confirm this is an SC590 Pro')}</label>}
    {value && (value.sensor!==8||!value.values.length ? <p>{t('Не удалось подтвердить таблицу DPI этой ревизии. Запись отключена.','DPI table unrecognized. Writes disabled.')}</p> :
    <fieldset disabled={blocked} className="grid gap-3">
      <legend className="mb-2">DPI</legend>
      {value.values.map((dpi,index)=>{
        const {step,max}=scLimits(index);
        return <form key={index+'-'+dpi} className="flex items-center gap-2" onSubmit={e=>{e.preventDefault();act({type:'sc590',confirmed:yes,op:'edit',index,dpi:Number(new FormData(e.currentTarget).get('dpi'))})}}>
          <button type="button" className="btn flex-1" aria-pressed={index===value.active} disabled={index===value.active} onClick={()=>act({type:'sc590',confirmed:yes,op:'activate',index})}>{index===value.active?'✓ ':''}DPI {index+1}</button>
          <input className="bg-transparent border rounded px-2 py-1 w-24" aria-label={'DPI '+(index+1)} name="dpi" type="number" step={step} min={step} max={max} required defaultValue={dpi}/>
          <button className="btn">{t('Записать','Write')}</button>
        </form>
      })}
      {value.polling!=null&&<div className="flex gap-2 items-center flex-wrap">{t('Частота опроса, Гц','Polling, Hz')}
        {[125,250,500,1000].map(hz=><button key={hz} className="btn" aria-pressed={hz===value.polling} disabled={hz===value.polling} onClick={()=>act({type:'sc590',confirmed:yes,op:'rate',hz})}>{hz===value.polling?'✓ ':''}{hz}</button>)}
      </div>}
    </fieldset>)}
  </section>
}
