import layout from '@shared/hero68.json';
import { useState } from 'react';
import { hidName } from '@shared/keycodes';
import type { HardwareCommand, HardwareInfo } from '@shared/hardware';
import type { Capabilities, Capability } from '@shared/capabilities';
import { Card } from './ui';

const names:Record<Capability,string> = {dpi:'DPI',buttons:'Кнопки',rgb:'Подсветка',perKeyRgb:'Цвет клавиш',macros:'Макросы',battery:'Заряд',pollRate:'Частота',screen:'Экран',eq:'Эквалайзер',profiles:'Профили ПК',onboardMemory:'Память',keys:'Клавиши',sound:'Звук',sidetone:'Слышимость голоса',layers:'Слои'};
export function Support({caps,ru}:{caps:Capabilities;ru:boolean}) {
  return <details className="text-sm text-muted min-w-0">
    <summary className="cursor-pointer py-2">{ru?'Поддержка функций':'Feature support'}</summary>
    <p className="my-1 text-xs">{ru?'Статус относится к доступной операции, включая чтение и локальное редактирование.':'Status applies to available operations, including reads and local editing.'}</p>
    <dl className="grid gap-x-6 gap-y-1 py-2" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))'}}>
      {Object.entries(caps).map(([name,value])=><div key={name} className="flex items-center justify-between gap-2">
        <dt>{ru?names[name as Capability]:name}</dt><dd className="text-xs">{value}</dd>
      </div>)}
    </dl>
  </details>;
}

export function HardwarePanel({info,send,enabled,ru}:{info?:HardwareInfo;send:(cmd:HardwareCommand)=>void;enabled:boolean;ru:boolean}) {
  const [paint,color]=useState('#38bdf8');
  const [colors,setColors]=useState(()=>layout.map(()=>'#38bdf8'));
  const [selected,select]=useState(0);
  const [key,setKey]=useState(4);
  const [light,setLight]=useState<{effect:number;brightness:number;speed:number}>();
  const t=(a:string,b:string)=>ru?a:b;
  const v=light??{effect:info?.effect??0,brightness:info?.brightness??0,speed:info?.speed??0};
  const cols=info?.cols??1;
  const previous=info?.codes?.[selected]??0;
  return <div className="grid gap-4 min-w-0">
    {info?.protocol==='hero68' && <Card title={t('Цвет клавиш · до 23 цветов','Key lighting · up to 23 colors')}>
      <div className="flex gap-3 flex-wrap items-center">
        <input type="color" aria-label={t('Цвет','Color')} value={paint} onChange={e=>color(e.target.value)}/>
        <button className="btn btn-sm" onClick={()=>setColors(layout.map(()=>paint))}>{t('Все клавиши','All keys')}</button>
        <button className="btn btn-sm" disabled={!enabled||new Set(colors).size>23} onClick={()=>send({op:'paint',colors})}>{t('Передать цвета','Send colors')}</button>
      </div>
      <div className="overflow-x-auto mt-4">{[...new Set(layout.map(k=>k.row))].map(row=>
        <div key={row} className="flex gap-1 mb-1 min-w-[560px]">{layout.map((k,i)=>k.row===row &&
          <button className="keycap btn btn-sm min-w-0 px-1" key={k.id} style={{flex:k.width,borderBottom:'4px solid '+colors[i]}}
            onClick={()=>setColors(colors.map((c,n)=>n===i?paint:c))}>{hidName(k.usage)||k.id}</button>)}</div>)}</div>
    </Card>}
    <Card title={t('Возможности устройства','Device features')}>
      <div className="flex flex-wrap gap-3 items-center">
        <button className="btn btn-sm" onClick={()=>{setLight(undefined);send({op:'inspect',layer:info?.layer});}}>{t('Считать из устройства','Read device')}</button>
        {info?.slot!==undefined && info.slot!==255 && <span>LIGHTSPEED · {info.slot}</span>}
        {info?.battery!=null && <span>{t('Заряд','Battery')} · {info.battery}%</span>}
        {info?.profileCount!=null && <span>{t('Профили','Profiles')} · {info.profileCount}</span>}
        {info?.profileMode && <span>{info.profileMode==='host'?t('Программный режим','Host mode'):t('Память устройства','Onboard mode')} {info.currentProfile && '· '+info.currentProfile}</span>}
        {info?.profileStages && <span>DPI · {info.profileStages.join(' / ')}</span>}
        {info?.macroSlots && <span>{t('Макросы','Macros')} · {info.macroSlots} / {info.macroBytes} B</span>}
        {info?.zones!=null && <span>RGB · {info.zones}</span>}
      </div>
      {info?.protocol==='hidpp' && <p className="text-sm text-muted mt-3">{t('HID++ показывает доступные функции. Для записи макросов и выбора встроенного профиля нужен G HUB. Управление RGB доступно отдельно для совместимых моделей.','Use G HUB for macros and onboard profile selection. RGB control is separate on supported models.')}</p>}
      {info?.macroSlots && <p className="text-sm text-muted mt-3">{t('Доступен размер памяти. Запись макросов требует проверки формата и восстановления буфера.','Capacity only. Macro writes require buffer format and recovery support.')}</p>}
      {info && <p className="mt-3 text-xs text-muted break-words">{info.features.join(' · ')}</p>}
      <p className="mt-3 text-sm text-muted">{t('Чтение по протоколу. Запись экспериментальная. Для неё включите переключатель над вкладками.','Protocol-based reads. Enable experimental writes above the tabs to edit.')}</p>
    </Card>
    {info && <fieldset disabled={!enabled} className="grid gap-4 min-w-0">
      {!!info.choices?.length && <label>DPI · {info.dpi} <select className="input" value={info.dpi} onChange={e=>send({op:'dpi',value:+e.target.value})}>{info.choices.map(n=><option key={n}>{n}</option>)}</select></label>}
      {!!info.intervals?.length && <label>{t('Частота опроса','Polling rate')} <select className="input" value={info.rate} onChange={e=>send({op:'rate',value:+e.target.value})}>{info.intervals.map(n=><option key={n} value={n}>{Math.round(1000/n)} Hz</option>)}</select></label>}
      {info.controls?.map(c=><label key={c.cid}>CID {c.cid} → <select className="input" value={c.current} onChange={e=>send({op:'remap',cid:c.cid,target:+e.target.value})}>{c.targets.map(n=><option key={n} value={n}>CID {n}</option>)}</select></label>)}
      {info.effects && <Card title={t('Эффект подсветки','Lighting effect')}>
        <div className="flex gap-2 flex-wrap">{info.effects.map(effect=><button key={effect} className={'chip '+(effect===v.effect?'chip-accent':'')} onClick={()=>setLight({...v,effect})}>{effect||t('Выкл','Off')}</button>)}</div>
        {(['brightness','speed'] as const).map(k=><label className="block my-3" key={k}>{k==='speed'?t('Скорость','Speed'):t('Яркость','Brightness')} · {v[k]}<input type="range" min={0} max={4} value={v[k]} onChange={e=>setLight({...v,[k]:+e.target.value})}/></label>)}
        <button className="btn btn-primary" onClick={()=>send({op:'light',...v})}>{t('Применить','Apply')}</button>
      </Card>}
    </fieldset>}
    {info?.codes && <Card title={t('Матрица клавиш','Key matrix')}>
      <div className="flex flex-wrap gap-2 mb-3">{Array.from({length:info.layers??1},(_,layer)=><button key={layer} className={'chip '+(layer===info.layer?'chip-accent':'')} onClick={()=>{select(0);send({op:'inspect',layer});}}>{t('Слой','Layer')} {layer}</button>)}</div>
      <div className="overflow-x-auto"><div className="grid gap-1" style={{gridTemplateColumns:'repeat('+cols+', minmax(52px,1fr))'}}>
        {info.codes.map((code,i)=><button key={i} title={Math.floor(i/cols)+','+i%cols} className={'keycap btn btn-sm '+(selected===i?'btn-primary':'')} disabled={code<4||code>101} onClick={()=>select(i)}>{hidName(code)}</button>)}
      </div></div>
      <div className="flex flex-wrap gap-2 mt-4 items-center">{hidName(previous)} →
        <select className="input" value={key} onChange={e=>setKey(+e.target.value)}>{Array.from({length:98},(_,i)=><option key={i} value={4+i}>{hidName(4+i)}</option>)}</select>
        <button className="btn" disabled={!enabled||previous<4||previous>101||previous===key} onClick={()=>send({op:'key',layer:info.layer??0,row:Math.floor(selected/cols),col:selected%cols,previous,code:key})}>{t('Назначить','Assign')}</button>
      </div>
    </Card>}
  </div>;
}
