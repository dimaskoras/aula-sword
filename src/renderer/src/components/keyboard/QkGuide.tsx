import {ChevronDown} from 'lucide-react';

type Entry=[number,string,string,string];
type Group=[string,string,Entry[]];
const groups:Group[]=[
  ['Заряд и подключение','Battery and connections',[
    [40,'Enter','Проверить заряд. Клавиши от 1 до 0 показывают от 10 до 100%.','Check battery. Keys 1 through 0 show 10 to 100%.'],
    [4,'A','Включить режим Windows','Use Windows mode'],
    [20,'Q','Bluetooth 1','Bluetooth 1'],
    [26,'W','Bluetooth 2','Bluetooth 2'],
    [8,'E','Bluetooth 3','Bluetooth 3'],
    [21,'R','Сопряжение с приёмником 2,4 ГГц. Удерживайте до быстрого мигания R, затем вставьте приёмник.','Pair 2.4 GHz. Hold until R flashes quickly, then insert the receiver.']
  ]],
  ['Подсветка','Lighting',[
    [42,'Backspace','Включить или выключить RGB','Toggle RGB'],
    [49,'\\','Следующий эффект','Next effect'],
    [82,'↑','Ярче','Brighter'],[81,'↓','Темнее','Dimmer'],
    [80,'←','Медленнее','Slower'],[79,'→','Быстрее','Faster'],
    [47,'[','Предыдущий оттенок','Previous hue'],[48,']','Следующий оттенок','Next hue'],
    [51,';','Меньше насыщенности','Less saturation'],[52,"'",'Больше насыщенности','More saturation']
  ]],
  ['Музыка и громкость','Media and volume',[
    [62,'F5','Медиаплеер','Media player'],[63,'F6','Остановить','Stop'],
    [64,'F7','Предыдущий трек','Previous track'],[65,'F8','Воспроизведение или пауза','Play or pause'],
    [66,'F9','Следующий трек','Next track'],[67,'F10','Выключить или вернуть звук','Mute or unmute'],
    [68,'F11','Тише','Volume down'],[69,'F12','Громче','Volume up']
  ]],
  ['Windows','Windows',[
    [58,'F1','Этот компьютер','This PC'],[59,'F2','Проводник','File Explorer'],
    [60,'F3','Калькулятор','Calculator'],[61,'F4','Почта','Mail'],
    [76,'Delete','Insert','Insert'],[12,'I','Снимок экрана','Print Screen'],
    [18,'O','Scroll Lock','Scroll Lock'],[19,'P','Pause','Pause']
  ]]
];

export function QkGuide({ru,highlight}:{ru:boolean;highlight:(code?:number)=>void}){
  return <details className="qk-guide" onToggle={e=>{if(!e.currentTarget.open)highlight()}}>
    <summary>{ru?'Горячие клавиши и подсказки':'Shortcuts and tips'}<ChevronDown size={16}/></summary>
    <p className="text-xs text-muted mb-3">{ru?
      'Заводские сочетания Windows. Наведите курсор или перейдите к строке клавишей Tab, чтобы найти кнопки на модели.':
      'Default Windows shortcuts. Hover or tab through the list to locate the keys on the model.'}</p>
    {groups.map(([title,en,items],i)=><details key={en} name="qk-shortcuts" onToggle={e=>{if(!e.currentTarget.open)highlight()}}>
      <summary>{ru?title:en}<ChevronDown size={14}/></summary>
      {i===0&&<p className="text-xs text-muted mb-2">{ru?
        'В режиме Bluetooth нажмите сочетание для переключения канала или удерживайте 3–5 секунд для сопряжения.':
        'In Bluetooth mode tap to switch channels or hold for 3–5 seconds to pair.'}</p>}
      {items.map(([code,key,text,english])=><div key={code} className="qk-combo" tabIndex={0}
        onMouseEnter={()=>highlight(code)} onMouseLeave={()=>highlight()}
        onFocus={()=>highlight(code)} onBlur={()=>highlight()}>
        <span><kbd>Fn</kbd> + <kbd>{key}</kbd></span><span>{ru?text:english}</span>
      </div>)}
    </details>)}
    <details>
      <summary>Swordry<ChevronDown size={14}/></summary>
      <p className="text-sm mb-3">{ru?
        'Для настройки подключите кабель и поставьте переключатель в среднее положение. В «Подсветке» изменения записываются автоматически. Для колёсика выберите слой, действие и нажмите «Записать назначение».':
        'Connect the cable and set the switch to the centre. Lighting saves automatically. For the wheel choose a layer and action, then click Write assignment.'}</p>
      <p className="text-sm mb-3">{ru?
        'В 3D вращайте модель правой кнопкой мыши, меняйте масштаб прокруткой. Клавиша Esc возвращает вид сверху в 2D.':
        'In 3D, right-drag to rotate and scroll to zoom. Esc returns to 2D.'}</p>
    </details>
  </details>
}
