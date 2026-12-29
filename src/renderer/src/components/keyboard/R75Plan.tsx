import {useState} from 'react';
import {R75} from '@shared/models/r75';
import {QkBoard} from './QkBoard';

type Plan=Record<number,number>;
const palette:[number,number,number][]=[[0,0,0],[255,46,46],[42,210,90],[48,109,255],[255,215,40],[173,59,255],[20,220,224],[255,255,255]];
const keys=R75.layout!.filter(k=>k.code!==168&&k.code!==175);

function Editor({storage,ru,slot}:{storage:string;ru:boolean;slot:number}){
  const [ink,pick]=useState(1);
  const [lost,warn]=useState(false);
  const [plan,set]=useState<Plan>(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(storage)??'{}');
      return Object.fromEntries(keys.filter(k=>Number.isInteger(data[k.code])&&palette[data[k.code]]).map(k=>[k.code,data[k.code]]));
    }catch{return {}}
  });
  const t=(r:string,en:string)=>ru?r:en;
  const labels=ru?['Стереть','Красный','Зелёный','Синий','Жёлтый','Фиолетовый','Голубой','Белый']:['Erase','Red','Green','Blue','Yellow','Purple','Cyan','White'];
  const colors=Object.fromEntries(keys.filter(k=>plan[k.code]).map(k=>[k.code,palette[plan[k.code]]]));
  const paint=(code:number)=>{
    const next={...plan,[code]:ink};
    set(next);
    try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
  };
  return <div className="grid gap-3 mt-4 text-sm">
    <p>{t('Выберите цвет и отметьте клавиши. Схема хранится на этом ПК. Для переноса на R75 нужны нажатия вручную.','Choose a color and paint keys. The plan stays on this PC. Transfer it using physical key presses.')}</p>
    <div className="flex flex-wrap gap-2 items-center">{palette.map((rgb,i)=>
      <button key={i} className="rounded-full h-7 w-7 border" style={{background:i?'rgb('+rgb+')':undefined,outline:ink===i?'2px solid currentColor':undefined,outlineOffset:2}}
        title={labels[i]} aria-label={labels[i]} aria-pressed={ink===i} onClick={()=>pick(i)}>{!i?'×':''}</button>)}
      <span>{labels[ink]}</span></div>
    <QkBoard modelId="r75" keys={R75.layout!} colors={colors} onKey={paint}/>
    {lost&&<p role="alert">{t('Не удалось сохранить схему на ПК','Could not save plan on PC')}</p>}
    <strong>{t('Перенос на R75 Pro с функцией записи RGB','Transfer to R75 Pro with RGB recording')}</strong>
    <p>1. Fn + {slot} → Fn + Backspace. {t('Выберите свободный слот. Начало записи гасит клавиши. Если индикатор не мигает, остановитесь — эта прошивка может не поддерживать запись.','Use a free slot. Recording clears the lights. Stop if the indicator does not blink. Firmware support varies.')}</p>
    <p>2. {t('Нажмите каждую указанную клавишу столько раз, сколько показано рядом с цветом.','Press each listed key the indicated number of times.')}</p>
    {palette.map((rgb,i)=>{
      const group=keys.filter(k=>plan[k.code]===i);
      return i>0&&group.length>0?<p key={i}><span style={{color:'rgb('+rgb+')'}}>●</span> {labels[i]} ×{i} — {group.map(k=>k.name).join(', ')}</p>:null;
    })}
    <p>3. Fn + Backspace — {t('записать в память клавиатуры с заменой схемы в слоте','overwrite keyboard slot')} {slot}.</p>
  </div>
}
export function R75Plan({profile,ru}:{profile:string;ru:boolean}){
  const [slot,choose]=useState(1);
  return <details className="panel p-4">
    <summary className="cursor-pointer font-medium">{ru?'По клавишам · ручная запись через Fn':'Per key · manual recording via Fn'}</summary>
    <div className="flex gap-2 mt-3">{[1,2,3].map(n=><button className="btn" aria-pressed={slot===n} key={n} onClick={()=>choose(n)}>{slot===n?'✓ ':''}Fn + {n}</button>)}</div>
    <Editor key={profile+':'+slot} storage={'r75:rgb:'+profile+':'+slot} ru={ru} slot={slot}/>
  </details>
}
