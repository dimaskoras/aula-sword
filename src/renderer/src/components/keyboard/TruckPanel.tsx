import {useEffect,useState} from 'react';
import {Truck,ChevronDown} from 'lucide-react';
import {S75PRO_KEYS} from '@shared/models/s75pro.layout';
import {channels,meters,preset,presets,truckColors,type Options,type TruckState,type Effect} from '@shared/truck';
import {truckCommand,truckSource,useTruck} from '../../truckMode';
import {Card,ColorField,Select,Slider,Toggle} from '../ui';
import {FlatBoard} from './KeyboardView';
import {GameLighting} from './GameLighting';

const zero=Object.fromEntries(channels.map(k=>[k,0])) as TruckState;
const demos=['road','start','stop','impact','fill','attach','delivery','fine'] as const;
function Preview({ru}:{ru:boolean}){
  const {options,info,live}=useTruck();
  const [demo,select]=useState<typeof demos[number]>('road');
  const [now,tick]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>tick(performance.now()),90);
    return ()=>clearInterval(timer);
  },[]);
  const flash=Number(now%1000<500);
  const scene={...zero,engine_enabled:1,game_time:720,engine_rpm:1250+900*Math.sin(now/900),
    fuel:420,fuel_capacity:600,light_low_beam:1,light_lblinker:flash,light_rblinker:flash,
    input_brake:Number(now%5000>3500),speed:23,navigation_speed_limit:25};
  const colors=live?truckSource():truckColors(scene,info.keys,options,now,
    demo==='road'?undefined:{kind:demo as Effect,at:now-now%(170000/options.speed)});
  return <div className="min-w-0">
    {!live&&<Select label={ru?'Пример на экране':'On-screen example'} value={demo} onChange={select}
      options={demos.map((value,i)=>({value,label:ru?['Движение','Зажигание','Остановка','Удар','Заправка','Сцепка','Доставка','Штраф'][i]:value}))}/>}
    <FlatBoard modelId="s75pro" colors={colors} keys={S75PRO_KEYS}/>
    <div className="text-xs text-muted">{live?
      [Math.round(Math.abs(live.speed)*3.6)+(ru?' км/ч':' km/h'),Math.round(live.engine_rpm)+' RPM',
        Math.round(live.fuel)+(ru?' л':' L'),Math.round(live.water_temperature)+' °C',
        Math.round(live.brake_air_pressure)+' psi'].join('   ·   '):
      ru?'Пример не передаётся на клавиатуру.':'Examples stay on screen.'}</div>
  </div>;
}
export function TruckPanel({ru,usb}:{ru:boolean;usb:boolean}){
  const {options:o,enabled,info,busy,error,live}=useTruck();
  const [open,expand]=useState(false);
  const tr=(a:string,b:string)=>ru?a:b;
  const set=(change:Partial<Options>)=>useTruck.setState({options:{...o,...change,name:'Custom'}});
  const names={
    absent:tr('Выберите папку Euro Truck Simulator 2','Select the Euro Truck Simulator 2 folder'),
    missing:tr('Плагин не установлен','Plugin not installed'),installed:tr('Плагин установлен','Plugin installed'),
    outdated:tr('Доступно обновление плагина','Plugin update available'),
    conflict:tr('Обнаружен сторонний файл. Замена отменена.','Unknown file found. Replacement cancelled.'),
    locked:tr('Закройте ETS2 и проверьте доступ к папке','Close ETS2 and check folder permissions')
  };
  const labels=ru?['Обороты','Топливо','Давление воздуха','Температура','Износ','Выкл.']:['RPM','Fuel','Air pressure','Temperature','Wear','Off'];
  const scales=meters.map((value,i)=>({value,label:labels[i]}));
  const groups=['signals','arrows','lights','controls','dashboard','warnings','atmosphere','auto'] as const;
  const label=error==='port'?tr('Порт 38475 недоступен','Port 38475 unavailable'):error==='folder'?tr('Выберите папку с игрой','Select the game folder'):
    busy?tr('Подключение…','Connecting…'):live?live.paused?tr('Пауза','Paused'):tr('Телеметрия активна','Receiving telemetry'):
    enabled&&info.plugin==='installed'?tr('Ожидание телеметрии','Waiting for telemetry'):names[info.plugin];
  return <div className="xl:col-span-2 min-w-0 grid gap-3">
    <Card>
      <div className="flex items-center gap-3">
        <Truck size={22} aria-hidden="true"/>
        <div className="flex-1">
          <Toggle label="Game Mode" hint={'Euro Truck Simulator 2 · '+label}
            on={enabled} onChange={v=>void truckCommand(v?'enable':'disable')}/>
        </div>
        <button className="btn btn-sm" aria-expanded={open} onClick={()=>expand(!open)}>
          {tr('Настроить','Settings')}<ChevronDown size={16} style={{transform:open?'rotate(180deg)':'none'}}/>
        </button>
      </div>
      {enabled&&!usb&&<p className="text-sm text-muted">{tr('Для передачи цветов подключите S75 Pro по USB.','Connect S75 Pro via USB to send colors.')}</p>}
      {(open||enabled&&info.plugin!=='installed')&&<div className="flex items-center flex-wrap gap-2 mt-3">
        <span className="text-xs text-muted flex-1 min-w-40">{names[info.plugin]}</span>
        {info.plugin!=='absent'&&info.plugin!=='conflict'&&info.plugin!=='installed'&&
          <button disabled={busy} className="btn btn-sm" onClick={()=>void truckCommand('install')}>{tr('Установить плагин','Install plugin')}</button>}
        <button disabled={busy} className="btn btn-ghost btn-sm" onClick={()=>void truckCommand('choose')}>{tr('Папка ETS2','ETS2 folder')}</button>
        {(info.plugin==='installed'||info.plugin==='outdated')&&<button disabled={busy} className="btn btn-ghost btn-sm" onClick={()=>{
          if(confirm(tr('Удалить плагин Swordry из ETS2?','Remove Swordry plugin from ETS2?')))void truckCommand('remove');
        }}>{tr('Удалить плагин','Remove plugin')}</button>}
      </div>}
      {open&&<div className="grid gap-5 mt-4 lg:grid-cols-2">
        <div className="min-w-0">
          <Select label={tr('Режим','Preset')} value={o.name} options={presets.map(value=>({value,label:value}))}
            onChange={v=>useTruck.setState({options:v==='Custom'?{...o,name:v}:preset(v)})}/>
          <Preview ru={ru}/>
          <p className="text-xs text-muted mt-3">{info.mapped?tr('Назначения из профиля ETS2','Bindings from ETS2'):tr('Стандартные назначения','Default bindings')}
            {' · '}{['lblinker','rblinker','flasher4way'].map((a,i)=>['←','→','⚠'][i]+' '+(info.keys[a as keyof typeof info.keys].map(id=>id===47?'[':id===48?']':S75PRO_KEYS.find(k=>k.code===id)?.name).join('/')||'–')).join('   ')}</p>
          <div className="mt-4">
            {groups.map((k,i)=><Toggle key={k} on={o[k]} onChange={v=>set({[k]:v})} label={ru?
              ['Поворотники и аварийка','Дублировать на стрелках','Свет и маячки','Управление и тормоза','Приборная панель','Предупреждения','Атмосферные эффекты','Автоматическая яркость'][i]:
              ['Turn signals and hazards','Mirror on arrows','Lights and beacons','Controls and brakes','Dashboard','Warnings','Ambient effects','Automatic brightness'][i]}/>)}
          </div>
        </div>
        <div className="min-w-0">
          {(['brightness','night','speed'] as const).map((k,i)=>k==='night'&&!o.auto?null:
            <Slider key={k} label={ru?['Яркость','Яркость ночью','Скорость эффектов'][i]:['Brightness','Night brightness','Effect speed'][i]}
              value={o[k]} min={i===2?25:0} max={i===2?200:100} step={5} format={n=>n+'%'} onChange={v=>set({[k]:v})}/>)}
          {o.dashboard&&<>
            <Select label="F1 – F12" options={scales} value={o.top} onChange={top=>set({top})}/>
            <Select label="1 – 0" options={scales} value={o.digits} onChange={digits=>set({digits})}/>
          </>}
          <div className="mt-3 grid gap-2">
            {(Object.keys(o.colors) as (keyof Options['colors'])[]).map((k,i)=>
              <ColorField key={k} value={o.colors[k]} label={ru?['Фон','Поворотники','Тормоза','Дальний свет','Двигатель','Задний ход','Круиз-контроль'][i]:k}
                onChange={c=>set({colors:{...o.colors,[k]:c}})}/>)}
          </div>
        </div>
      </div>}
    </Card>
    <details><summary className="cursor-pointer text-xs text-muted">{tr('Другие интеграции · Chroma и CS2','Other integrations · Chroma and CS2')}</summary>
      <GameLighting ru={ru} usb={usb}/></details>
  </div>;
}
