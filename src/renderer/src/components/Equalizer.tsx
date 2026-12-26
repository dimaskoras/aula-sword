import {useEffect,useRef,useState} from 'react';
import {bands} from '@shared/gear';
import {audioGraph,presets,validGains} from '../equalizer';
import {Card,Toggle} from './ui';

export function Equalizer({ru,device='windows',initial,onGains}:{ru:boolean;device?:string;initial?:number[];onGains?:(next:number[])=>void}){
  const t=(a:string,b:string)=>ru?a:b;
  const key='swordry-eq-'+device;
  const [values,set]=useState(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key)??'null');
      if(validGains(data?.gains)) return {enabled:data.enabled===true,gains:data.gains as number[]};
    }catch{ /* Ignore corrupted local settings. */ }
    return {enabled:false,gains:presets[0]};
  });
  const {enabled}=values;
  const gains=initial&&validGains(initial)?initial:values.gains;
  const [file,select]=useState<File>();
  const [error,fail]=useState(false);
  const picker=useRef<HTMLInputElement>(null);
  const player=useRef<HTMLAudioElement>(null);
  const graph=useRef<ReturnType<typeof audioGraph>|null>(null);
  const context=useRef<AudioContext|null>(null);
  useEffect(()=>{
    localStorage.setItem(key,JSON.stringify(values));
    graph.current?.(gains,enabled);
  },[values,key,gains]);
  useEffect(()=>{
    if(!file || !player.current) return;
    const url=URL.createObjectURL(file);
    const audio=player.current;
    audio.src=url;
    return ()=>{audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url)};
  },[file]);
  useEffect(()=>()=>{void context.current?.close();context.current=null;graph.current=null},[]);
  const change=(next:number[])=>{onGains?.(next);set({enabled,gains:next})};
  return <Card title={t('Звук проигрывателя','Player audio')} className="min-w-0">
    <Toggle on={enabled} onChange={v=>set({gains,enabled:v})} label={t('Эквалайзер Swordry','Swordry equalizer')}/>
    <p className="text-sm text-muted my-3">{t('Только для файлов в Swordry. Вывод через устройство Windows по умолчанию. Звук игр, микрофон и системный микшер не меняются.','Local files in Swordry only. Uses the Windows default output. Games, microphone and system mixer are unaffected.')}</p>
    <div className="flex flex-wrap gap-2">
      {presets.map((p,i)=><button className="btn btn-sm" key={i} aria-pressed={p.every((v,j)=>gains[j]===v)} onClick={()=>change(p)}>{(ru?['Ровный','Бас','Речь','Игры']:['Flat','Bass','Voice','Games'])[i]}</button>)}

    </div>
    <div className="eq-bands my-4">{bands.map((hz,i)=><label key={hz} className="text-xs tabular-nums">
      <span>{hz>=1000?hz/1000+'k':hz} Hz</span>
      <input type="range" min={-6} max={6} value={gains[i]} onChange={e=>change(gains.map((v,j)=>j===i?+e.target.value:v))}/>
      <span>{gains[i]} dB</span>
    </label>)}</div>
    <div className="flex flex-wrap gap-3 items-center">
      <button className="btn btn-sm" onClick={()=>picker.current?.click()}>{t('Открыть аудио','Open audio')}</button>
      <input ref={picker} hidden type="file" accept="audio/*" onChange={e=>{
        const next=e.target.files?.[0];
        if(!next||!player.current) return;
        try{
          if(!context.current){
            context.current=new AudioContext();
            graph.current=audioGraph(context.current,player.current);
            graph.current(gains,enabled);
          }
          fail(false);select(next);
        } catch {fail(true)}
        e.target.value='';
      }}/>
      <audio className="min-w-0 flex-1" ref={player} controls preload="metadata" onPlay={()=>void context.current?.resume().catch(()=>fail(true))} onError={()=>fail(true)}/>
    </div>
    {file&&<p className="mt-2 text-sm truncate">{file.name}</p>}
    {error&&<p role="alert">{t('Не удалось воспроизвести файл. Попробуйте WAV или MP3.','Playback failed. Try WAV or MP3.')}</p>}
  </Card>;
}