import { GlassRail } from './Glass';
import { Toggle } from './ui';
import { Support } from './HardwarePanel';
import { nativeCapabilities } from '@shared/capabilities';
import { useEffect, useState, type ReactElement } from 'react';
import { Keyboard, Lightbulb, ListVideo, Monitor, MousePointer2, PlugZap, Settings2, Gauge, LayoutDashboard, Wrench } from 'lucide-react';
import { modelById } from '@shared/models';
import { useStore, useT } from '../store';
import {ProfileRules} from './ProfileRules';
import { ProfileBar } from './ProfileBar';
import { Overview } from './Overview';
import { LightingPanel } from './keyboard/LightingPanel';
import {QkKeys} from './keyboard/QkKeys';
import { KeysPanel } from './keyboard/KeysPanel';
import { MacrosPanel } from './MacrosPanel';
import { ScreenPanel } from './keyboard/ScreenPanel';
import { KbSettingsPanel } from './keyboard/KbSettingsPanel';
import { DpiPanel } from './mouse/DpiPanel';
import { ButtonsPanel } from './mouse/ButtonsPanel';
import { PerformancePanel } from './mouse/PerformancePanel';
import { DeviceSettingsPanel } from './DeviceSettingsPanel';

type Tab = 'overview' | 'lighting' | 'keys' | 'macros' | 'screen' | 'settings' | 'dpi' | 'buttons' | 'performance' | 'device';

export const DevicePage = () => {
  const t = useT();
  const ru=useStore(s=>s.prefs.language==='ru');
  const modelId = useStore((s) => s.selectedModel);
  const settings = useStore((s) => s.settings[modelId]);
  const ensure = useStore((s) => s.ensureSettings);
  const [sel, setSel] = useState<{ model: string; tab: Tab }>({ model: modelId, tab: 'overview' });
  const setTab = (next: Tab): void => setSel({ model: modelId, tab: next });
  useEffect(() => {
    const h = (e: Event): void => setSel({ model: useStore.getState().selectedModel, tab: (e as CustomEvent<Tab>).detail });
    window.addEventListener('aula:tab', h);
    return () => window.removeEventListener('aula:tab', h);
  }, []);
  const model = modelById(modelId)!;
  const key=useStore(s=>s.devices.find(d=>d.modelId===modelId)?.key);
  const [unlocked,unlock]=useState<string>();
  useEffect(()=>{
    unlock(undefined);
    if(!key || model.verified || model.protocol==='qk75')return;
    return ()=>{void window.sword.call(key,'allowExperimental',false).catch(()=>{})};
  },[key,model]);

  useEffect(() => { void ensure(modelId); }, [modelId, ensure]);

  const tabs: { id: Tab; label: string; icon: ReactElement; show: boolean }[] = [
    { id: 'overview', label: t('overview'), icon: <LayoutDashboard size={16} />, show: true },
    { id: 'lighting', label: t('lighting'), icon: <Lightbulb size={16} />, show: !!model.features.lighting },
    { id: 'keys', label: t('keys'), icon: <Keyboard size={16} />, show: !!model.features.keymap },
    { id: 'dpi', label: t('dpi'), icon: <Gauge size={16} />, show: !!model.features.dpi },
    { id: 'buttons', label: t('buttons'), icon: <MousePointer2 size={16} />, show: !!model.features.buttons },
    { id: 'performance', label: t('performance'), icon: <Settings2 size={16} />, show: model.kind === 'mouse' },
    { id: 'macros', label: t('macros'), icon: <ListVideo size={16} />, show: !!model.features.macros },
    { id: 'screen', label: t('screen'), icon: <Monitor size={16} />, show: !!model.features.screen },
    { id: 'settings', label: t('kbConfig'), icon: <Settings2 size={16} />, show: model.kind === 'keyboard' && !!model.features.settings },
    { id: 'device', label: t('deviceTab'), icon: <Wrench size={16} />, show: true },
  ];
  const tab: Tab = sel.model === modelId && tabs.some((x) => x.id === sel.tab && x.show) ? sel.tab : 'overview';

  const device=useStore(s=>s.deviceFor(modelId));
  const online=device && !device.key.endsWith(':passive');
  const help=device?.note==='receiver'
    ? (ru?'Обнаружен приёмник. Для настройки подключите клавиатуру кабелем USB.':'Receiver detected. Use a USB cable for configuration.')
    :device?.note==='multiple'
    ? (ru?'Подключите одну клавиатуру этой модели.':'Connect one keyboard of this model at a time.')
    :device?.note==='via-busy'
    ? (ru?'Нет ответа VIA. Закройте другие программы настройки. Swordry повторит подключение.':'VIA is unavailable. Close other configurators. Swordry will retry.')
    :device?.note==='no-via'
    ? (ru?'Клавиатура обнаружена без интерфейса VIA. Настройка этой ревизии недоступна.':'Keyboard detected without a VIA interface. This revision cannot be configured.')
    :t('connectToConfigure');
  if (!settings) return null;
  if (!online) {
    return (
      <div className="p-5 flex flex-col gap-4 fade-in" key={modelId}>
        <div className="chip chip-warn self-start"><PlugZap size={13} />{help}</div>
        <GlassRail nav>
          <button className="tab" aria-pressed={tab !== 'device' && !(model.protocol==='qk75'&&tab==='keys')} onClick={() => setTab('overview')}><LayoutDashboard size={16} />{t('overview')}</button>
          {model.protocol==='qk75'&&<button className="tab" aria-pressed={tab==='keys'} onClick={()=>setTab('keys')}><Keyboard size={16}/>{t('keys')}</button>}
          <button className="tab" aria-pressed={tab === 'device'} onClick={() => setTab('device')}><Wrench size={16} />{t('deviceTab')}</button>
        </GlassRail>
        {model.protocol==='qk75'&&tab==='keys'?<QkKeys key={modelId} ru={ru} modelId={modelId}/>:tab === 'device' ? <DeviceSettingsPanel modelId={modelId} /> : <Overview modelId={modelId} />}
      </div>
    );
  }

  return (
    <div className="p-5 flex flex-col gap-4 fade-in" key={modelId}>
      <ProfileBar modelId={modelId} />
      {tab==='overview' && settings && <ProfileRules device={modelId} profiles={settings.profiles} active={settings.activeProfile}/>}
      {!model.verified && model.protocol!=='qk75' && key && <Toggle on={unlocked===key}
        label={ru?'Экспериментальная запись до закрытия страницы':'Experimental writes until leaving this page'}
        onChange={enabled=>void window.sword.call(key,'allowExperimental',enabled)
          .then(()=>{unlock(enabled?key:undefined);}).catch(()=>unlock(undefined))}/>}
      {model.protocol==='aula04' && !(modelId==='s75pro' && ['settings','lighting'].includes(tab)) && ['keys','macros','settings','lighting'].includes(tab) &&
        <p className="text-sm text-muted">{ru?'Редактор работает на ПК. Раскладку, макросы, настройки и пресеты RGB нельзя восстановить из памяти устройства. Запись отключена.':'Layouts, macros, custom colors and settings are local only. Device writes require a readable backup.'}</p>}
      {modelId==='f75' && <p className="text-xs text-muted">{ru?'F75 ANSI · USB CD. Запись только после чтения и резервной копии. Макросы остаются на ПК. Для E1 доступно только чтение.':'F75 ANSI · USB CD. Backup required. Macros stay on PC. E1 is read-only.'}</p>}
      {modelId==='sc900' && <p className="text-xs text-muted">{ru?'Профиль и макросы хранятся на ПК. Параметры мыши проверяются чтением. Светодиод приёмника не возвращает исходное состояние.':'Profiles and macros stay local. Mouse settings require read-back. Receiver LED has no baseline.'}</p>}
      {tab==='overview' && <Support caps={nativeCapabilities(model)} ru={ru}/>}
      <GlassRail nav>
        {tabs.filter((x) => x.show).map((x) => (
          <button key={x.id} className="tab" aria-pressed={tab === x.id} onClick={() => setTab(x.id)}>{x.icon}{x.label}</button>
        ))}
      </GlassRail>
      <div key={tab} className="motion-pane">
        {tab === 'overview' && <Overview modelId={modelId} />}
        {tab === 'lighting' && <LightingPanel modelId={modelId} />}
        {tab === 'keys' && (model.protocol==='qk75'?<QkKeys key={modelId} ru={ru} modelId={modelId}/>:<KeysPanel modelId={modelId} />)}
        {tab === 'macros' && <MacrosPanel modelId={modelId} />}
        {tab === 'screen' && <ScreenPanel key={modelId} modelId={modelId} enabled={model.verified || (!!key && unlocked === key)} />}
        {tab === 'settings' && <KbSettingsPanel modelId={modelId} />}
        {tab === 'dpi' && <DpiPanel modelId={modelId} />}
        {tab === 'buttons' && <ButtonsPanel modelId={modelId} />}
        {tab === 'performance' && <PerformancePanel modelId={modelId} />}
        {tab === 'device' && <DeviceSettingsPanel modelId={modelId} />}
      </div>
    </div>
  );
};
