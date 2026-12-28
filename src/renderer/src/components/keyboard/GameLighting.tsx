import {Gamepad2} from 'lucide-react';
import {useState} from 'react';
import {toggleGaming,useGaming} from '../../overrides';
import {useStore} from '../../store';
import {Card,Toggle} from '../ui';

export function GameLighting({usb,ru}:{usb:boolean;ru:boolean}){
  const {enabled,status,source}=useGaming();
  const [busy,setBusy]=useState(false);
  const tr=(a:string,b:string)=>ru?a:b;
  async function setup(){
    setBusy(true);
    try{
      if(await window.sword.configureCS())
        useStore.getState().toast(tr('Запустите CS2 заново','Restart CS2'),'ok');
    }catch{
      useStore.getState().toast(tr('Выберите папку game/csgo/cfg с правом записи. Существующие файлы сохраняются.','Choose a writable game/csgo/cfg folder. Existing files are preserved.'),'error');
    }finally{setBusy(false)}
  }
  const missing=status.chroma==='missing';
  const problem=status.chroma==='fault';
  const live=source==='chroma';
  return <Card>
    <div className="flex items-center gap-3">
      <Gamepad2 size={21} className="shrink-0" aria-hidden="true"/>
      <div className="flex-1">
        <Toggle on={enabled} onChange={toggleGaming}
          label={tr('Игровая подсветка','Game lighting')}
          hint={usb?tr('В играх с Chroma цвета клавиш задаёт сама игра.','Chroma games control individual key colors.'):
            tr('Подключите S75 Pro кабелем USB.','Connect your S75 Pro via USB.')}/>
      </div>
    </div>
    {enabled && usb && <div className="mt-3 grid gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-44">
          <div className="text-sm">ETS2 · ATS · Razer Chroma</div>
          <div role="status" className="text-muted mt-1">{live?tr('Получаем цвета клавиш','Receiving key colors'):
            missing?tr('Нужен Razer Chroma SDK Core. После установки перезапустите игру и включите игровую подсветку заново.','Install Razer Chroma SDK Core, restart the game and toggle this switch off and on.'):
            problem?tr('Источник Chroma недоступен. Проверьте службу SDK и включите режим заново.','Chroma unavailable. Check the SDK service and toggle again.'):
            status.chroma==='ready'?tr('Ожидание цветов от игры','Waiting for game colors'):tr('Подключение…','Connecting…')}</div>
        </div>
        {missing && <button className="btn btn-sm" onClick={()=>void window.sword.downloadCore().catch(()=>
          useStore.getState().toast(tr('Не удалось открыть ссылку Razer','Failed to open Razer link'),'error'))}>
          {tr('Скачать SDK с сайта Razer','Download SDK from Razer')}</button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-44">
          <div className="text-sm">Counter-Strike 2</div>
          <div className="text-muted mt-1" role="status">{source==='cs2'?tr('Получаем события матча','Receiving match events'):
            status.cs2==='busy'?tr('Локальный порт 38476 занят','Local port 38476 in use'):
            status.configured?tr('Ожидание матча · здоровье на F1–F10, патроны на 1–0','Waiting for match · F1–F10 health, 1–0 ammo'):
            tr('Создайте файл для событий матча в game/csgo/cfg и перезапустите игру.','Create a match event file in game/csgo/cfg and restart the game.')}</div>
        </div>
        <button className="btn btn-sm" disabled={busy} onClick={()=>void setup()}>{status.configured?tr('Выбрать папку','Select folder'):tr('Создать CFG','Create CFG')}</button>
      </div>
    </div>}
  </Card>;
}
