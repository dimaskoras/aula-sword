import {ScControls,ScPhoto} from './ScControls';
import {Equalizer} from './Equalizer';
import {ProfileRules,useGearRule} from './ProfileRules';
import { GlassRail } from './Glass';
import { HardwarePanel, Support } from './HardwarePanel';
import type { HardwareInfo } from '@shared/hardware';
import { capabilities } from '@shared/capabilities';
import { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Mouse,
  LayoutDashboard,
  Gauge,
  Lightbulb,
  MousePointer2,
  SlidersHorizontal,
  Keyboard,
  Volume2,
  ListVideo, Wrench, Copy, Download, Pencil, Plus, Trash2, Upload, RotateCcw, AlertTriangle,
} from 'lucide-react';
import { bands, hasLights, nativeEq, type Gear, type GearAction } from '@shared/gear';
import { useStore } from '../store';

import { HeadsetButtons, SessionMixer, photos } from './GearControls';
export { GearLink } from './GearControls';
import { HeroProfile } from './HeroProfile';
import { YjxSettings } from './YjxSettings';
import type { YjxMouseConfig } from '@shared/yjx';
import {
  PeripheralColorPicker,
  PeripheralSegmented,
  StickyApplyBar,
} from './PeripheralUI';
import { ExtraSettings } from './ExtraSettings';
import { Card, Dropdown } from './ui';
import type { MouseProfile, MixRow } from '@shared/gear';
export function useGear() {
  const [list, set] = useState<Gear[]>([]);
  useEffect(() => {
    let alive=true, loading:Promise<void>|undefined;
    let known:Set<string>|undefined;
    const run = async () => {
      try {
        const rows = await window.sword.scanGear();
        if(alive && known) for(const d of rows) {
          if(known.has(d.id)||d.ambiguous||d.link==='Windows audio') continue;
          const state=useStore.getState();
          const photo=['png','jpg','webp'].map(ext=>photos['../assets/gear/'+d.photo+'.'+ext]).find(Boolean);
          state.toast(d.name+' · '+(state.prefs.language==='ru'?'Обнаружено':'Detected'),'info',{photo});
        }
        known=new Set(rows.map(d=>d.id));
        for(const d of rows) {
          if(!d.legacyId || rows.filter(x=>x.legacyId===d.legacyId).length!==1) continue;
          const old='gear-v1-'+d.legacyId+'-', fresh='gear-v1-'+d.id+'-';
          if(localStorage.getItem(old+'migrated')) continue;
          for(const key of Object.keys(localStorage)) {
            const suffix=key.slice(old.length);
            if(key.startsWith(old) && /^(profiles|nickname|[0-9]+)$/.test(suffix) && !localStorage.getItem(fresh+suffix))
              localStorage.setItem(fresh+suffix,localStorage.getItem(key)!);
          }
          localStorage.setItem(old+'migrated','1');
        }
        if (alive)
          set((prev) =>
            rows.map((d) => {
              const old = prev.find((x) => x.id === d.id);
              d = { ...d, nickname: localStorage.getItem('gear-v1-' + d.id + '-nickname') || undefined };
              return old?.measured && d.driver !== 'bt'
                ? { ...d, battery: old.battery, measured: old.measured }
                : d;
            }),
          );
      } finally { loading=undefined; }
    };
    const scan = (event?:Event) => {
      const job=loading??=run();
      if(event instanceof CustomEvent && Array.isArray(event.detail)) event.detail.push(job);
      else void job.catch(()=>{});
    };
    const onBattery = (event: Event) => {
      const { id, battery, measured } = (event as CustomEvent<Gear>).detail;
      set((prev) => prev.map((d) => (d.id === id ? { ...d, battery, measured } : d)));
    };
    window.addEventListener('gear:rescan', scan);
    window.addEventListener('gear:level', onBattery);
    void scan();
    const timer = setInterval(scan, 5000);
    return () => {
      alive = false;
      window.removeEventListener('gear:rescan', scan);
      window.removeEventListener('gear:level', onBattery);
      clearInterval(timer);
    };
  }, []);
  return list;
}

export function GearPanel({ d }: { d: Gear }) {
  const ru = useStore((s) => s.prefs.language === 'ru');
  const t = (r: string, en: string) => (ru ? r : en);
  const [tab, go] = useState('overview');
  const [yjx, setYjx] = useState<YjxMouseConfig | null>(null);
  const [savedMouse, setSavedMouse] = useState<MouseProfile | null>(null);
  const [mouse, setMouse] = useState<MouseProfile | null>(null);
  const [apoFile, setApoFile] = useState('');
  const [mix, setMix] = useState<MixRow[] | null>(null);
  const [gain, setGain] = useState<number | null>(null);
  const [preset, choose] = useState(0);
  const storage = 'gear-v1-' + d.id + '-';
  const [profiles, setProfiles] = useState<{id: number; name: string}[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem(storage + 'profiles') ?? 'null'); if (Array.isArray(saved) && saved.length) return saved; } catch { /* use initial profiles */ }
    return [t('Основной', 'Default'), t('Игры', 'Gaming'), t('Музыка', 'Music')].map((name, id) => ({ id, name }));
  });
  const [renaming, setRenaming] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [nickname, setNickname] = useState(() => localStorage.getItem(storage + 'nickname') ?? '');
  const [soundTab, setSoundTab] = useState('sound');
  const [rkTab, setRkTab] = useState('effects');
  const kind = d.kind ?? (d.driver === 'rk84' ? 'keyboard' : ['g403', 'aj', 'yjx'].includes(d.driver) ? 'mouse' : 'headset');
  const [busy, lock] = useState(false);
  const [measuring,measure]=useState(false);
  const [msg, note] = useState('');
  const [battery, level] = useState<number | null>(d.battery ?? null);
  const [time, stamp] = useState(d.measured ?? '');
  const [color, tint] = useState('#28a8ff');
  const [zone, select] = useState(-1);
  const [lightMode, setLightMode] = useState<'static' | 'cycle' | 'breathe' | 'off'>('static');
  const [localDirty, setLocalDirty] = useState(false);
  const lightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (lightTimer.current) clearTimeout(lightTimer.current);
    },
    [],
  );
  const [gains, adjust] = useState(() => bands.map(() => 0));
  const [sidetone, voice] = useState(32);
  const [volume, vol] = useState<number | null>(null);
  const [mute, mic] = useState<number | null>(null);
  const [confirmed, confirmModel] = useState(false);
  const photo = photos['../assets/gear/' + d.photo + '.png'] ?? photos['../assets/gear/' + d.photo + '.jpg'] ?? photos['../assets/gear/' + d.photo + '.webp'];
  const audio = ['g435', 'hc', 'bt'].includes(d.driver) || d.kind === 'headset';
  const [sc,setSc]=useState<import('@shared/sc590').ScSettings>();
  const isSc=d.photo==='sc590';
  const scPort=d.capabilities?.includes('sc590');
  const generic = d.driver === 'generic';
  const [rgbDevice, setRgbDevice] = useState('');
  const [sdk,setSdk]=useState<{id:string;modes:string[]}>();
  const direct = generic && rgbDevice === d.id;
  const [hardware,setHardware]=useState<HardwareInfo>();
  const caps=capabilities(d,hardware,direct);
  const canExperiment=!!d.protocol || d.driver==='aj';
  useEffect(()=>()=>{if(canExperiment) void window.sword.controlGear(d.id,{type:'experimental',enabled:false}).catch(()=>{});},[d.id,canExperiment]);
  const io=d.brand==='IO by Red Square';
  const batterySupported = scPort || d.capabilities?.includes('ioBattery') ||
    d.driver === 'g435' ||
    d.driver === 'yjx' ||
    (d.driver === 'hc' && (!d.capabilities || d.capabilities.includes('battery_status')));
  const hasBattery = batterySupported || audio || d.driver === 'yjx' || d.battery != null;
  const pct = d.driver === 'bt'||(io&&d.link==='Bluetooth') ? d.battery : battery;
  const act = async (a: GearAction) => {
    if (busy) return;
    if (
      a.type === 'battery' &&
      d.driver === 'g435' &&
      d.pid === 0x0acb &&
      !window.confirm(
        t(
          'Во время опроса G435 приёмник кратковременно переключает режим. Возможна пауза в звуке. Если связь не восстановится, переподключите приёмник. Проверить заряд?',
          'The receiver briefly switches modes and may interrupt audio. If it stops responding, reconnect it. Check the battery?',
        ),
      )
    )
      return;
    lock(true);
    measure(a.type==='ioInput');
    note('');
    try {
      const result = await window.sword.controlGear(d.id, a);
      if(a.type==='sc590'&&result&&typeof result==='object'&&'sc590' in result){
        setSc(result);
        level(result.battery);
        note(a.op==='read'?t('Считано с мыши','Read from mouse'):t('Проверено чтением с мыши','Verified by readback'));
      }else if(a.type==='ioInput' && typeof result==='string'){
        const [hz,mask]=result.split(',').map(Number);
        const names=ru?['ЛКМ','ПКМ','Средняя','Назад','Вперёд','Прокрутка']:['Left','Right','Middle','Back','Forward','Scroll'];
        const keys=names.filter((_,i)=>mask&(1<<(2*i)));
        note(hz||keys.length?[t('Пик событий','Peak input rate')+' '+hz+t(' Гц',' Hz'),...keys].join(' · ')
          :t('Нет событий от этой мыши. Повторите тест, двигая мышью.','No input from this mouse. Move it during the test.'));
      } else if (a.type==='hardware' && result && typeof result==='object' && 'protocol' in result) {
        setHardware(result);
        if(result.battery!=null) level(result.battery);
        note(a.command.op==='paint'?t('Цвета отправлены без обратного чтения','Colors sent without read-back'):a.command.op==='inspect'?t('Данные считаны','Data read'):t('Изменение подтверждено чтением','Change confirmed by read-back'));
      } else if(a.type==='experimental') confirmModel(a.enabled);
      else if (a.type === 'openRgb' && result && typeof result==='object' && 'modes' in result) {
        setSdk({id:d.id,modes:result.modes});
        setRgbDevice(result.direct?d.id:'');
        if(!a.mode && result.direct) go('lighting');
        else note('OpenRGB · '+(a.mode??t('Подключено','Connected')));
      } else if (a.type === 'yjx' && result && typeof result === 'object' && 'dpiIndex' in result) {
        setYjx(result);
        if (a.config) note(t('Записано и проверено чтением', 'Written and verified'));
      } else if (a.type === 'profile' && result && typeof result === 'object' && 'stages' in result) {
        setSavedMouse(result);
        const draft = readDraft(preset).mouse;
        setMouse(a.save || a.restore || !draft ? result : { ...draft, crc: result.crc, mask: result.mask });
        if (a.save)
          localStorage.setItem(storage + preset, JSON.stringify({ ...readDraft(preset), mouse: result }));
        if (a.save || a.restore) note(t('Профиль записан и проверен чтением.', 'Profile written and verified.'));
      } else if (a.type === 'mix' && Array.isArray(result)) setMix(result);
      else if (a.type === 'micLevel' && typeof result === 'number') setGain(result);
      else if ((a.type === 'dpi' || a.type === 'rate') && typeof result === 'number') {
        setMouse((prev) => (prev ? { ...prev, [a.type === 'dpi' ? 'current' : 'interval']: result } : prev));
        note(t('Проверено чтением с мыши', 'Verified on mouse'));
      } else if (a.type === 'battery' && typeof result === 'number') {
        level(result);
        const measured = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        stamp(measured);
        window.dispatchEvent(new CustomEvent('gear:level', { detail: { id: d.id, battery: result, measured } }));
      } else if (a.type === 'volume' && typeof result === 'number') vol(result);
      else if (a.type === 'mute' && typeof result === 'number') mic(result);
      else if (a.type === 'apo' && typeof result === 'string') {
        setApoFile(result);
        note(
          t(
            'Файл EQ обновлён. Equalizer APO применит изменения, если файл подключён.',
            'EQ file updated. Equalizer APO applies it if included.',
          ),
        );
      } else if (a.type === 'diagnostic' && result) {
        note(t('Диагностика сохранена', 'Diagnostic saved'));
      } else if (a.type === 'rgb' && a.persist) {
        localStorage.setItem(
          storage + preset,
          JSON.stringify({ ...readDraft(preset), color: a.color, zone: a.zone, lightMode: a.mode }),
        );
        setLocalDirty(false);
        note(t('Подсветка записана', 'Lighting saved'));
      } else if (a.type === 'export') {
        if (result)
          note(
            t('Профиль сохранён. Подключите файл в Equalizer APO.', 'Profile saved. Include it in Equalizer APO.'),
          );
      } else if (a.type !== 'sound' && a.type !== 'mic') note(t('Команда отправлена', 'Command sent'));
    } catch (error) {
      if(a.type==='hardware') {
        setHardware(undefined);
        note(t('Нет подтверждения от устройства. Проверьте подключение и резервную копию перед повтором.', 'Device did not confirm. Check the connection and backup before retrying.'));
        return;
      }
      if (a.type === 'openRgb' || (generic && a.type === 'rgb')) {
        setRgbDevice(''); setSdk(undefined);
        go('overview');
        note(t('Запустите локальный SDK-сервер OpenRGB. Нужен один контроллер этой модели с режимом Direct.', 'Start the OpenRGB SDK server. One matching controller with Direct mode is required.'));
        return;
      }
      if (a.type === 'profile' || a.type === 'dpi' || a.type === 'rate') {
        note(
          /DPI|Stage|Button|Value|Invalid setting/.test(String(error))
            ? t('Проверьте ступени DPI, частоту и назначения.', 'Check stages, rate and bindings.')
            : t(
                'Не удалось подтвердить параметры. Закройте G HUB и считайте профиль заново. Для записи нужен режим встроенной памяти.',
                'Settings unverified. Close G HUB and read the profile again. Writing requires onboard mode.',
              ),
        );
        return;
      }
      if (a.type === 'battery') {
        level(null);
        window.dispatchEvent(new CustomEvent('gear:level', { detail: { id: d.id, battery: null, measured: '' } }));
        stamp('');
      }
      note(
        a.type === 'volume' || a.type === 'mute' || a.type === 'mix' || a.type === 'micLevel'
          ? t(
              'Нужен один активный аудиовыход или микрофон выбранной гарнитуры. Проверьте устройства Windows.',
              'Check for a single active matching output or microphone in Windows.',
            )
          : t(
              'Нет ответа. Проверьте подключение и закройте другие программы управления.',
              'No response. Check the connection and close other device utilities.',
            ),
      );
    } finally {
      lock(false);
    }
  };
  const button = (label: string, a: GearAction, primary = false) => (
    <button
      type="button"
      className={'btn btn-sm ' + (primary ? 'btn-primary' : '')}
      disabled={busy}
      onClick={() => void act(a)}
    >
      {label}
    </button>
  );
  const queueLight = (mode: 'static' | 'cycle' | 'breathe' | 'off', nextColor: string, nextZone: number) => {
    if (!direct) setLocalDirty(true);
    if (!direct && d.driver !== 'g403' && !confirmed) return;
    if (lightTimer.current) clearTimeout(lightTimer.current);
    lightTimer.current = setTimeout(() => void act({ type: 'rgb', mode, color: nextColor, zone: nextZone }), 250);
  };
  const lightingSupported = direct || ['g403', 'aj', 'rk84'].includes(d.driver) || (d.driver === 'hc' && (hasLights(d.pid) || d.capabilities?.includes('lights')));
  const reason = t('Для этой модели нет подтверждённого протокола', 'No verified protocol for this model');
  const tabs = [
    ['overview', t('Обзор','Overview'), LayoutDashboard, true, true],
    ['hardware', d.protocol==='hidpp'?'HID++':d.protocol==='via'?'VIA':d.protocol==='hero68'?'HERO RGB':'G5KB', SlidersHorizontal, !!d.protocol, true],
    ['dpi', 'DPI', Gauge, kind === 'mouse' && (!generic || !d.protocol), !!caps.dpi],
    ['buttons', t('Кнопки','Buttons'), MousePointer2, kind === 'mouse' && (!generic || !d.protocol), !!caps.buttons],
    ['sound', t('Звук','Sound'), Volume2, kind === 'headset', !!caps.sound],
    ['lighting', t('Подсветка','Lighting'), Lightbulb, true, lightingSupported],
    ['keys', t('Клавиши','Keys'), Keyboard, kind === 'keyboard' && d.protocol!=='via', !!caps.keys],
    ['macros', t('Макросы','Macros'), ListVideo, kind !== 'headset', false],
    ['config', t('Конфигурация','Configuration'), SlidersHorizontal, true, true],
    ['device', t('Устройство','Device'), Wrench, true, true],
  ] as const;
  const navigate = (id: string) => {
    if(id==='dpi'&&scPort)void act({type:'sc590',op:'read'});
    go(id); note('');
    if(id==='hardware' && !hardware) void act({type:'hardware',command:{op:'inspect'}});
    if (d.driver === 'g403' && !mouse && ['dpi','buttons'].includes(id)) void act({ type:'profile' });
    if (['dpi','config'].includes(id) && d.driver === 'yjx' && !yjx) void act({type:'yjx'});
    if (id === 'sound' && audio) void act({type:'volume',value:-1});
  };
  const navigateSound = (id: string) => {
    setSoundTab(id);
    if (id === 'mixer') void act({type:'mix',pid:0,value:-1});
    if (id === 'mic') void act({type:'micLevel',value:-1});
    if (id === 'sound' && audio) void act({type:'volume',value:-1});
  };
  useEffect(() => { load(profiles[0].id); }, [d.id]);
  const savedFields = { gains, color, zone, lightMode, ...(mouse ? { mouse } : {}) };
  const readDraft = (i: number) => {
    try {
      return JSON.parse(localStorage.getItem(storage + i) || '{}') ?? {};
    } catch {
      return {};
    }
  };
  const cancelDraft = () => {
    if (lightTimer.current) clearTimeout(lightTimer.current);
    const saved = readDraft(preset);
    if (tab === 'lighting' && !generic) {
      if (saved.color && saved.lightMode)
        void act({ type: 'rgb', mode: saved.lightMode, color: saved.color, zone: saved.zone ?? -1 });
      else if (d.driver !== 'aj') void act({ type: 'rgb', mode: 'device', color, zone });
      else
        note(
          t(
            'Исходный цвет не считывается. Изменения устройства нельзя отменить автоматически.',
            'Original color unavailable; device changes cannot be reverted automatically.',
          ),
        );
    }
    load(preset);
  };
  const saveDraft = () => {
    if (lightTimer.current) clearTimeout(lightTimer.current);
    localStorage.setItem(storage + preset, JSON.stringify({ ...readDraft(preset), ...savedFields }));
    setLocalDirty(false);
    note(t('Профиль сохранён на ПК', 'Profile saved locally'));
  };
  const load = (i: number) => {
    choose(i);
    const saved = readDraft(i);
    setLocalDirty(false);
    adjust(
      saved.gains ?? ([bands.map(() => 0), [0, 0, -1, -1, 0, 1, 3, 2, 1, 0], [1, 2, 2, 0, -1, 0, 1, 1, 2, 0]][i] ?? bands.map(() => 0)),
    );
    tint(saved.color ?? (['#28a8ff', '#ff6933', '#7b66ff'][i] ?? '#28a8ff'));
    select(saved.zone ?? -1);
    setLightMode(saved.lightMode ?? 'static');
    if (savedMouse) setMouse(saved.mouse ? { ...saved.mouse, crc: savedMouse.crc, mask: savedMouse.mask } : savedMouse);
  };
  useGearRule(d.id,profiles,preset,busy||localDirty,load);
  const updateProfiles = (next: typeof profiles) => { setProfiles(next); localStorage.setItem(storage + 'profiles', JSON.stringify(next)); };
  const addProfile = (name: string, draft: object = {}) => {
    const id = Date.now(); localStorage.setItem(storage + id, JSON.stringify(draft)); updateProfiles([...profiles,{id,name}]); load(id);
  };
  const activeProfile = profiles.find((p) => p.id === preset) ?? profiles[0];
  const importProfile = async () => {
    const imported = await window.sword.importJson(); if (!imported) return;
    const data = imported.data as unknown as {device?: string; name?: string; draft?: typeof savedFields};
    const draft = data.draft;
    if (data.device !== d.name || !draft || !Array.isArray(draft.gains) || draft.gains.length !== bands.length || !draft.gains.every(v => Number.isInteger(v) && Math.abs(v)<=6) || !/^#[0-9a-f]{6}$/i.test(draft.color) || ![-1,0,1].includes(draft.zone) || !['off','static','cycle','breathe'].includes(draft.lightMode)) { note(t('Несовместимый профиль','Incompatible profile')); return; }
    if (draft.mouse && (!Array.isArray(draft.mouse.stages) || draft.mouse.stages.length !== 5 ||
      !draft.mouse.stages.every(v => Number.isInteger(v) && (v === 0 || (v >= 100 && v <= 25600 && v % 50 === 0))) ||
      !Array.isArray(draft.mouse.buttons) || draft.mouse.buttons.length !== 6 || !draft.mouse.buttons.every(v => Number.isInteger(v) && v >= 0 && v <= 0xffffffff) ||
      ![draft.mouse.main, draft.mouse.shift].every(v => Number.isInteger(v) && v >= 0 && v < draft.mouse!.stages.filter(Boolean).length) ||
      ![1, 2, 4, 8].includes(draft.mouse.rate) || ![1, 2, 4, 8].includes(draft.mouse.interval) ||
      !Number.isInteger(draft.mouse.current) || draft.mouse.current < 100 || draft.mouse.current > 25600)) {
      note(t('Несовместимый профиль мыши', 'Incompatible mouse profile')); return;
    }
    addProfile(data.name || t('Импорт','Import'), draft);
  };
  return (
    <div className="peripheral-view p-5 flex flex-col gap-4 fade-in min-w-0 pb-8">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="label">{t('Профиль','Profile')}</span>
        {renaming ? <input autoFocus className="input w-48" value={profileName} onChange={e => setProfileName(e.target.value)} onBlur={() => {
          const name = profileName.trim();
          if (name) updateProfiles(profiles.map(p => p.id === preset ? {...p, name} : p));
          setRenaming(false);
        }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(false); }} /> : <Dropdown value={preset} options={profiles.map(p => ({value:p.id,label:p.name}))} onChange={load} minWidth={200}/>}
        <button className="btn btn-ghost btn-icon" title={t('Переименовать','Rename')} onClick={() => {setProfileName(activeProfile.name); setRenaming(true);}}><Pencil size={15}/></button>
        <button className="btn btn-ghost btn-icon" title={t('Добавить','Add')} onClick={() => addProfile(t('Профиль','Profile')+' '+(profiles.length+1))}><Plus size={15}/></button>
        <button className="btn btn-ghost btn-icon" title={t('Копия','Duplicate')} onClick={() => addProfile(activeProfile.name+t(' — копия',' — copy'),{...readDraft(preset),...savedFields})}><Copy size={15}/></button>
        <button className="btn btn-ghost btn-icon" title={t('Удалить','Delete')} disabled={profiles.length<=1} onClick={() => {if(!window.confirm(t('Удалить профиль?','Delete profile?')))return;const next=profiles.filter(p=>p.id!==preset);localStorage.removeItem(storage+preset);updateProfiles(next);load(next[0].id);}}><Trash2 size={15}/></button>
        <span className="w-px h-5 mx-1" style={{background:'var(--color-line)'}}/>
        <button className="btn btn-ghost btn-sm" onClick={()=>void window.sword.exportJson(`${d.name}-${activeProfile.name}`,{device:d.name,name:activeProfile.name,draft:savedFields})}><Download size={14}/>{t('Экспорт','Export')}</button>
        <button className="btn btn-ghost btn-sm" onClick={()=>void importProfile()}><Upload size={14}/>{t('Импорт','Import')}</button>
      </div>
      {canExperiment && <label className="flex items-center gap-3 text-sm">
        <button className="switch" type="button" role="switch" aria-checked={confirmed} data-on={confirmed} disabled={busy}
          onClick={()=>void act({type:'experimental',enabled:!confirmed})}/>
        {t('Экспериментальная запись до закрытия страницы','Experimental writes until leaving this page')}
      </label>}
      {['rk84','aj'].includes(d.driver) && tab!=='overview' && <p className="text-sm text-muted">{t('Запись настроек отключена. Устройство не отдаёт данные для резервной копии.','Settings writes disabled. No readable backup.')}</p>}
      <GlassRail nav>
        {tabs.map(
          ([id, label, Icon, show, supported]) =>
            show && (
              <button
                key={id}
                disabled={busy || !supported}
                title={supported ? undefined : reason}
                className={"tab " + (supported ? "" : "opacity-50")}
                aria-pressed={id === tab}
                onClick={() => navigate(id)}
              >
                <Icon size={16} />
                {label}
              </button>
            ),
        )}
      </GlassRail>
      <article key={tab} className="motion-pane flex flex-col gap-4 min-w-0 mb-4">
        {tab==='overview' && <ProfileRules device={d.id} profiles={profiles} active={preset}/>}
        {tab==='overview' && <Support caps={caps} ru={ru}/>}
        {tab === 'overview' && (
          <div className="gear-overview-grid grid grid-cols-1 gap-5">
            <Card title={nickname || d.name} className="min-w-0 flex flex-col">
              <div className="flex-1 flex items-center justify-center min-h-52">
                {isSc?<ScPhoto angle className="w-full h-56"/>:photo ? <img src={photo} alt={d.name} draggable={false} className="w-full max-w-96 h-56 object-contain" /> :
                  kind === 'mouse' ? <Mouse size={64} className="text-muted" /> :
                  kind === 'keyboard' ? <Keyboard size={64} className="text-muted" /> : <Headphones size={64} className="text-muted" />}
              </div>
            </Card>
            <Card title={t('Информация об устройстве', 'Device information')} className="min-w-0">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <dt className="text-muted">{t('Подключение', 'Connection')}</dt>
                <dd><span className="chip chip-ok">{d.link}</span></dd>
                {d.vid !== undefined && <>
                  <dt className="text-muted">VID / PID</dt>
                  <dd className="tabular-nums">{d.vid.toString(16).padStart(4, '0').toUpperCase()} / {d.pid.toString(16).padStart(4, '0').toUpperCase()}</dd>
                </>}
                {hasBattery && <>
                  <dt className="text-muted">{t('Заряд', 'Battery')}</dt>
                  <dd className="tabular-nums" aria-live="polite">{pct != null ? (d.driver === 'g435' ? '≈ ' : '') + pct + '% ' + time : d.driver === 'bt' ? t('Windows не сообщает заряд', 'Battery unavailable in Windows') : t('Заряд не проверен', 'Battery not checked')}</dd>
                </>}
                {mouse && <>
                  <dt className="text-muted">DPI</dt><dd className="tabular-nums">{mouse.current}</dd>
                  <dt className="text-muted">{t('Частота опроса', 'Polling rate')}</dt><dd className="tabular-nums">{1000 / mouse.interval} Hz</dd>
                  <dt className="text-muted">{t('Ступени DPI', 'DPI stages')}</dt><dd className="tabular-nums break-words">{mouse.stages.filter(Boolean).join(' / ')}</dd>
                </>}
              </dl>
              <div className="flex flex-wrap gap-2 mt-4">
                {generic && !isSc && !d.ambiguous && button(t('Запустить или подключить OpenRGB', 'Start or connect OpenRGB'), { type: 'openRgb' })}
                {generic && sdk?.id===d.id && sdk.modes.length>0 && <label className="flex items-center gap-2">OpenRGB
                  <select value="" disabled={busy} onChange={e=>void act({type:'openRgb',mode:e.target.value})}>
                    <option value="" disabled>{t('Выбрать эффект','Select effect')}</option>
                    {sdk.modes.map(mode=><option key={mode}>{mode}</option>)}
                  </select>
                </label>}
                {d.capabilities?.includes('ioInput') && button(t('Проверить ввод · 5 с','Test input · 5 s'),{type:'ioInput'})}
                {d.capabilities?.includes('supportPage') && button(io?t('Открыть IO Web','Open IO Web'):t('Страница модели', 'Product page'), { type: 'supportPage' })}
                {d.brand === 'AULA' && d.kind === 'keyboard' && generic && (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-sm text-muted">{t('Драйверы и инструкции для этой модели ищите на странице AULA.', 'Use AULA software to configure this model.')}</p>
                    {button(t('Драйверы и инструкции AULA', 'AULA drivers and manuals'), { type: 'aulaSupport' })}
                  </div>
                )}
                {button(t('Настройки Windows', 'Windows settings'), { type: 'windows' })}
                {batterySupported && button(t('Проверить заряд', 'Check battery'), { type: 'battery' }, true)}
                {d.driver === 'g403' && button(t('Считать профиль мыши', 'Read mouse profile'), { type: 'profile' })}
              </div>
              {d.driver === 'g435' && <p className="text-xs text-muted mt-3">{t('Оценка по напряжению. При проверке звук и микрофон могут прерваться на секунду.', 'Estimated from voltage. Checking can briefly interrupt playback and microphone audio.')}</p>}
              {d.ambiguous && <p className="text-sm text-muted mt-3">{t('Модель не определена. Идентификатор общий. Доступны настройки Windows и диагностика. Подключите устройство по кабелю для определения модели.','Shared ID. Model unknown. Only Windows settings and diagnostics are available. Connect by cable to identify.')}</p>}
              {io&&<p className="text-sm text-muted mt-3">{t('Настройки DPI и кнопок для совместимых моделей доступны в IO Web.','Compatible models offer DPI and button settings in IO Web.')}</p>}
              {isSc&&!scPort&&<p>{t('Доступно обнаружение. Для настройки нужен совместимый USB или приёмник 2,4 ГГц B6A4.','Detection only. Settings require compatible USB or B6A4 receiver.')}</p>}
              {((generic && !isSc && !io && !d.ambiguous && !d.protocol) || d.driver === 'yjx') && <p className="text-sm text-muted mt-3">{generic ? t('Прямое управление памятью устройства недоступно. Для выбора цвета нужен локальный сервер OpenRGB и режим Direct.', 'Onboard memory unavailable. Color selection requires the local OpenRGB server and Direct mode.') : t('Протокол YJX поддерживает чтение и запись параметров DPI, сна и прокрутки.', 'YJX supports reading and writing DPI, sleep and scroll settings.')}</p>}
              {['aj', 'rk84'].includes(d.driver) && <p className="text-sm text-muted mt-3">{t('Настройки редактора локальные. Запись в память отключена, поскольку исходные данные нельзя считать и восстановить.', 'Local editor only. Memory writes disabled because the original data cannot be read and restored.')}</p>}
            </Card>
          </div>
        )}
        {tab !== 'overview' && (
          <fieldset
            disabled={busy}
            className="flex flex-col gap-4 min-w-0"
          >
            {tab==='hardware' && <HardwarePanel info={hardware} enabled={confirmed} ru={ru} send={command=>void act({type:'hardware',command,experimental:confirmed})}/>}
            {tab === 'sound' && <PeripheralSegmented label={t('Звук','Sound')} value={soundTab} onChange={navigateSound} options={[{value:'sound',label:t('Звук и sidetone','Sound and sidetone')},{value:'eq',label:t('Эквалайзер','Equalizer')},...(audio?[{value:'mic',label:t('Микрофон','Microphone')},{value:'mixer',label:t('Микшер','Mixer')}]:[])]}/>}
            {tab === 'sound' && (d.driver !== 'hc' || (d.capabilities && !d.capabilities.includes('sidetone'))) && <button className="btn btn-sm self-start" disabled title={reason}>Sidetone</button>}
            {tab === 'sound' && d.photo !== 'g435' && button(t('Микрофон Windows','Windows microphone'),{type:'mic'})}
            {tab === 'config' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <Card title={t('Подключение','Connection')}><p className="text-sm text-muted mb-3">{d.link}</p>{button(t('Настройки Windows','Windows settings'),{type:'windows'})}</Card>
              <Card title={t('Профиль','Profile')}><p className="text-sm text-muted mb-3">{activeProfile.name}</p><button className="btn" onClick={saveDraft}>{t('Сохранить профиль на ПК','Save profile locally')}</button></Card>
            </div>}
            {tab === 'device' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <Card title={t('Имя устройства','Device name')}><input className="input w-full" aria-label={t('Имя устройства','Device name')} value={nickname} placeholder={d.name} maxLength={24} onChange={e=>{setNickname(e.target.value);localStorage.setItem(storage+'nickname',e.target.value);window.dispatchEvent(new Event('gear:rescan'));}}/></Card>
              <Card title={t('Сброс настроек','Reset settings')}><p className="text-sm text-muted mb-3">{t('Сброс локального профиля.','Reset local profile.')}</p><button className="btn" onClick={()=>{if(window.confirm(t('Сбросить профиль?','Reset profile?'))){localStorage.removeItem(storage+preset);load(preset);}}}><RotateCcw size={14}/>{t('Сбросить','Reset')}</button></Card>
              <Card title={t('Сброс к заводским','Factory reset')}><p className="text-sm text-muted mb-3">{reason}</p><button className="btn" disabled><AlertTriangle size={14}/>{t('Сброс к заводским','Factory reset')}</button></Card>
              <Card title={t('Удалить устройство','Remove device')}><p className="text-sm text-muted mb-3">{t('Отключите устройство, чтобы убрать его из списка.','Disconnect the device to remove it from the list.')}</p><button className="btn" disabled><Trash2 size={14}/>{t('Удалить устройство','Remove device')}</button></Card>
            </div>}
            {tab==='dpi'&&scPort&&<ScControls key={d.id} value={sc} busy={busy} confirm={!!d.capabilities?.includes('scConfirm')} act={act} ru={ru}/>}
            {d.driver === 'yjx' && ['dpi','config'].includes(tab) && <YjxSettings value={yjx} set={setYjx} act={act} ru={ru} />}
            {d.driver === 'g403' && ['buttons', 'dpi'].includes(tab) && (
              <HeroProfile p={mouse} baseline={savedMouse} set={setMouse} tab={tab} act={act} ru={ru} />
            )}
            {d.photo === 'g435' && tab === 'config' && <Card title={t('Кнопки гарнитуры','Headset buttons')}><HeadsetButtons ru={ru}/></Card>}
            {tab === 'sound' && soundTab === 'mixer' && <SessionMixer rows={mix} act={act} ru={ru} />}
            {tab === 'sound' && soundTab === 'mic' && (
              <div className="flex items-center gap-4 flex-wrap">
                {gain === null ? (
                  button(t('Считать уровень', 'Read input level'), { type: 'micLevel', value: -1 })
                ) : (
                  <>
                    <label>
                      {t('Уровень микрофона', 'Input level')}{' '}
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={gain}
                        onChange={(e) => setGain(+e.target.value)}
                      />{' '}
                      {gain}%
                    </label>
                    {button(t('Применить', 'Apply'), { type: 'micLevel', value: gain }, true)}
                  </>
                )}
                {button(
                  mute === null
                    ? t('Проверить микрофон', 'Read mute')
                    : mute
                      ? t('Включить микрофон', 'Unmute')
                      : t('Выключить микрофон', 'Mute'),
                  { type: 'mute', value: mute === null ? -1 : 1 - mute },
                )}
                <p className="text-sm text-muted">
                  {t(
                    'Управление входом Windows. Физическая кнопка наушников работает независимо.',
                    'Controls the Windows input. Hardware mute works independently.',
                  )}
                </p>
              </div>
            )}
            {(d.driver === 'rk84' || d.driver === 'aj') && ['keys','buttons','dpi'].includes(tab) && (
              <Card>
                <ExtraSettings d={d} tab={tab} act={act} ru={ru} />
              </Card>
            )}
            {tab === 'lighting' && <div className="gear-lighting-grid grid grid-cols-1 gap-5">
              <Card title={t('Подсветка устройства','Device lighting')} className="flex flex-col min-w-0">
                <div className="flex-1 flex items-center justify-center min-h-52 p-2">{isSc?<ScPhoto className="h-64 w-full"/>:photo?<img src={photo} alt={d.name} className="max-h-64 w-full object-contain"/>:kind==="mouse"?<Mouse size={84} className="text-muted"/>:kind==="headset"?<Headphones size={84} className="text-muted"/>:<Keyboard size={84} className="text-muted"/>}</div>
                {d.driver==='rk84'?<PeripheralSegmented label={t('Режим','Mode')} value={rkTab} onChange={setRkTab} options={[{value:'effects',label:t('Эффекты','Effects')},{value:'perkey',label:t('Цвета клавиш','Key colors')}]}/>:d.driver!=='hc'&&<div className="flex flex-wrap gap-2 mt-4">
                  {(['static','cycle','breathe','off'] as const).map(m=>{const supported=d.driver==='g403'||m==='static'||m==='off';return <button className={'gear-effect-chip chip '+(lightMode===m?'chip-accent':'')} key={m} disabled={!supported} title={supported?undefined:reason} aria-pressed={lightMode===m} onClick={()=>{setLightMode(m);queueLight(m,color,zone);}}>{m==='static'?t('Статика','Static'):m==='cycle'?t('Цикл','Cycle'):m==='breathe'?t('Дыхание','Breathe'):t('Выкл','Off')}</button>;})}
                </div>}
              </Card>
              <Card title={t('Настройки эффекта','Effect settings')} className="min-w-0"><div className="flex flex-col gap-4 min-w-0">
                {d.driver==='rk84'?<ExtraSettings d={d} tab={rkTab} act={act} ru={ru}/>:d.driver==='hc'?<div className="flex flex-wrap gap-2">{button(t('Включить RGB','RGB on'),{type:'lights',value:1})}{button(t('Выключить RGB','RGB off'),{type:'lights',value:0})}</div>:<>
                  {direct && <p className="text-sm text-muted">OpenRGB · Direct</p>}

                  {d.driver==='g403'&&<PeripheralSegmented label={t('Зона','Zone')} value={zone} options={[{value:-1,label:t('Все зоны','All zones')},{value:0,label:t('Колесо','Wheel')},{value:1,label:t('Логотип','Logo')}]} onChange={v=>{select(v);queueLight(lightMode,color,v);}}/>}
                  <PeripheralColorPicker label={t('Цвет','Color')} value={color} onChange={v=>{tint(v);queueLight(lightMode==='off'?'static':lightMode,v,zone);}}/>
                  <label className="text-sm text-muted opacity-60" title={reason}>{t('Яркость','Brightness')}<input type="range" disabled aria-label={t('Яркость','Brightness')}/></label>
                  <label className="text-sm text-muted opacity-60" title={reason}>{t('Скорость','Speed')}<input type="range" disabled aria-label={t('Скорость','Speed')}/></label>
                  <p className="text-xs text-muted">{t('Настройка яркости и скорости недоступна для этой модели.','Brightness and speed controls are unavailable for this model.')}</p>{d.driver==='g403'&&button(t('Вернуть управление устройству','Use device lighting'),{type:'rgb',mode:'device',color,zone})}
                </>}
              </div></Card>
            </div>}
            {tab === 'sound' && soundTab === 'sound' && (
              <>
                <div className="flex flex-wrap gap-2 items-center">
                  {audio && (
                    <>
                      {volume === null ? (
                        button(t('Узнать громкость', 'Read volume'), { type: 'volume', value: -1 })
                      ) : (
                        <>
                          <label>
                            {t('Громкость', 'Volume')} {volume}%{' '}
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={volume}
                              onChange={(e) => vol(+e.target.value)}
                            />
                          </label>
                          {button(t('Применить', 'Apply'), { type: 'volume', value: volume })}
                        </>
                      )}
                      {button(
                        mute === null
                          ? t('Проверить микрофон', 'Check microphone')
                          : mute
                            ? t('Включить микрофон', 'Unmute mic')
                            : t('Выключить микрофон', 'Mute mic'),
                        { type: 'mute', value: mute === null ? -1 : 1 - mute },
                      )}
                    </>
                  )}
                  {button(t('Звук Windows', 'Windows sound'), { type: 'sound' })}
                  {d.driver === 'hc' && (hasLights(d.pid) || d.capabilities?.includes('lights')) && (
                    <>
                      {button(t('Включить RGB', 'RGB on'), { type: 'lights', value: 1 })}
                      {button(t('Выключить RGB', 'RGB off'), { type: 'lights', value: 0 })}
                    </>
                  )}
                </div>
                {d.driver === 'hc' && (!d.capabilities || d.capabilities.includes('sidetone')) && (
                  <div className="flex items-center gap-3 flex-wrap">
                    <label>
                      {t('Слышимость своего голоса', 'Sidetone')} · {sidetone}{' '}
                      <input
                        type="range"
                        min="0"
                        max="128"
                        value={sidetone}
                        onChange={(e) => voice(+e.target.value)}
                      />
                    </label>
                    {button(t('Применить', 'Apply'), { type: 'sidetone', value: sidetone })}
                  </div>
                )}
                {audio && (
                  <p className="text-muted text-sm">
                    {t(
                      'Общий выход гарнитуры в Windows. Чтобы изменить только громкость игры или чата, откройте «Микшер».',
                      'Windows output volume. Use Mixer to adjust game and chat levels separately.',
                    )}
                  </p>
                )}
              </>
            )}
            {tab==='sound' && soundTab==='eq' && <Equalizer ru={ru} device={d.id} initial={gains} onGains={next=>{adjust(next);setLocalDirty(true)}}/>}
            {tab === 'sound' && soundTab === 'eq' && (
              <section>
                <h2 className="h2 mb-4">
                  {t('Эквалайзер', 'Equalizer')} · {(d.driver === 'hc' && nativeEq(d.pid)) ? 'Logitech' : 'Equalizer APO'}
                </h2>
                {!(d.driver === 'hc' && nativeEq(d.pid)) && (
                  <p className="text-sm text-muted mt-2">
                    {t(
                      'Для системного эквалайзера нужен Equalizer APO. Выберите гарнитуру в Configurator и подключите сохранённый файл через Include в Configuration Editor.',
                      'System-wide processing requires Equalizer APO. Select the headset in Configurator and include the saved file in Configuration Editor.',
                    )}
                  </p>
                )}
                <div className="flex gap-2 flex-wrap">
                  {(d.driver === 'hc' && nativeEq(d.pid)) &&
                    button(t('Применить на гарнитуре', 'Apply to headset'), { type: 'eq', gains }, true)}
                  {!(d.driver === 'hc' && nativeEq(d.pid)) &&
                    button(t('Обновить профиль APO', 'Update APO profile'), { type: 'apo', gains }, true)}
                  {button(t('Сохранить для Equalizer APO', 'Export for Equalizer APO'), { type: 'export', gains })}
                  <button type="button" className="btn btn-sm" onClick={() => adjust(bands.map(() => 0))}>
                    {t('Сбросить ползунки', 'Reset sliders')}
                  </button>
                </div>
                {apoFile && (
                  <label className="block mt-4 text-sm">
                    {t('Путь к файлу для Include (подключить один раз)', 'File path for Include (one-time setup)')}
                    <input
                      className="input w-full mt-2"
                      value={apoFile}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                )}
              </section>
            )}
          </fieldset>
        )}
        {((tab === 'lighting' && ['g403', 'aj'].includes(d.driver)) || (tab === 'sound' && soundTab === 'eq')) && (
          <StickyApplyBar
            device={false}
            dirty={localDirty}
            ru={ru}
            save={saveDraft}
            cancel={cancelDraft}
          />
        )}
        <div role="status" className="text-sm mt-2">
          {busy ? <span className="working">{measuring?t('Двигайте мышью, нажимайте кнопки и крутите колесо.','Move the mouse, click buttons and scroll.'):t('Выполняется…', 'Working…')}</span> : msg}
        </div>
      </article>
    </div>
  );
}
