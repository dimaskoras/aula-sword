import {useTruck} from '../../truckMode';
import {useLightSave} from '../../s75Save';
import {R75Plan} from './R75Plan';
import {markRkFields,saveFor} from '../../apply';
import { useGaming } from '../../overrides';
import {ChoiceRing} from '../Motion';
import { IndicatorGuide } from './IndicatorGuide';
import { useEffect, useMemo, useRef, useState } from 'react';
import { interpolate } from '@shared/colorInterp';
import { Paintbrush, Cable } from 'lucide-react';
import { modelById } from '@shared/models';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import { activeProfile, useStore, useT, useTn } from '../../store';
import { Card, ColorField, Segmented, Slider, Toggle, Select } from '../ui';
import { KeyboardView } from './KeyboardView';

import { useEffectPreview } from '../../effects';
import { LibraryGrid } from '../LibraryGrid';
import { MUSIC_DEFAULTS, animationSource } from '../../liveEngine';
import type { DeviceModel, KeyAnimation, MusicEffect } from '@shared/types';

// live frames only on aula04 keyboards with per-key LEDs
const liveCapable = (m: DeviceModel): boolean => m.id === 's75pro' && !!m.features.perkey;

const CAP = { BRIGHTNESS: 1, SPEED: 2, DIR_LR: 4, DIR_UD: 8, COLORFUL: 16, COLOR: 32 };

const matrixRu = [
  'Выключено','Один цвет','Буквы и модификаторы','Вертикальный градиент','Горизонтальный градиент','Дыхание',
  'Полоса насыщенности','Световая полоса','Цветовая вертушка','Световая вертушка','Цветовая спираль','Световая спираль',
  'Смена цветов','Волна вправо','Волна вниз','К центру','Двойная волна','Шеврон','Радужное колесо','Радужная спираль',
  'Двойной маяк','Радужный маяк','Вертушки','Цветение','Капли','Цветные капли','Цветное дыхание','Маятник',
  'Цветовая волна','Поток пикселей','Цифровой дождь','Отклик','Широкий отклик','Несколько откликов','Крест',
  'Кресты','Луч','Лучи','Всплеск','Всплески','Одноцветный всплеск','Одноцветные всплески','Звёзды',
  'Двухцветные звёзды','Мерцание звёзд','Течение'
];

const rkRu=[...matrixRu.slice(0,15),'Шеврон','К центру','Двойная волна',...matrixRu.slice(18,23),
  ...matrixRu.slice(24,29),'Пиксельный дождь','Поток пикселей','Фрактал','Карта нажатий','Цифровой дождь',
  'Простой отклик',...matrixRu.slice(31,42),'Отключить всё'];

type Rgb = [number, number, number];

/**
 * Playback delay for live readings. They arrive about every 160 ms with some jitter; drawing slightly
 * in the past lets every screen frame sit between two known readings, so the motion stays smooth.
 */
const LIVE_DELAY_MS = 240;

/**
 * Live LED colours for the screen, interpolated at display rate between the readings and scaled up.
 * At low brightness the keyboard reports dim values (a peak of ~47 at level 1) that look washed out
 * over the photo; the gain follows the brightest reading of the last few seconds, so breathing and
 * fading effects keep their shape.
 */
function useLiveColors(live: { colors: Record<number, Rgb>; at: number } | undefined): Record<number, Rgb> | undefined {
  const frames = useRef<{ t: number; colors: Record<number, Rgb>; peak: number }[]>([]);
  const [out, setOut] = useState<Record<number, Rgb> | undefined>(undefined);

  useEffect(() => {
    if (!live) return;
    const list = frames.current;
    if (list.length && list[list.length - 1].t >= live.at) return;
    if (list.length && live.at - list[list.length - 1].t > 2000) list.length = 0; // readings paused (window hidden)
    let peak = 0;
    for (const c of Object.values(live.colors)) peak = Math.max(peak, c[0], c[1], c[2]);
    list.push({ t: live.at, colors: live.colors, peak });
    if (list.length > 16) list.shift();
  }, [live]);

  const active = !!live;
  useEffect(() => {
    if (!active) { setOut(undefined); return; }
    let raf = 0;
    const tick = (): void => {
      const list = frames.current;
      if (list.length) {
        const rt = Date.now() - LIVE_DELAY_MS;
        let i = list.findIndex((f) => f.t > rt);
        if (i === -1) i = list.length; // past the newest reading: hold it
        const ia = Math.max(0, i - 1);
        const a = list[ia], b = list[Math.min(list.length - 1, i)], before = ia > 0 ? list[ia - 1] : undefined;
        const k = b.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (b.t - a.t))) : 1;
        const top = Math.max(...list.map((f) => f.peak));
        const gain = top > 0 ? Math.min(6, 255 / top) : 1;
        const next: Record<number, Rgb> = {};
        for (const key of Object.keys(b.colors)) {
          const code = Number(key);
          const cb = b.colors[code], ca = a.colors[code] ?? cb;
          const c = k >= 1 ? cb : interpolate(before?.colors[code], ca, cb, k);
          next[code] = [Math.min(255, Math.round(c[0] * gain)), Math.min(255, Math.round(c[1] * gain)), Math.min(255, Math.round(c[2] * gain))];
        }
        setOut(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return active ? out : undefined;
}

// Same frames liveEngine sends, for the keyboard picture.
function useAnimationPreview(modelId: string, anim: KeyAnimation | undefined): Record<number, Rgb> | undefined {
  const [colors, setColors] = useState<Record<number, Rgb> | undefined>(undefined);
  const key = anim?.enabled && anim.libraryId ? `${anim.libraryId}|${anim.mode}|${anim.speed}|${anim.brightness}` : '';
  useEffect(() => {
    setColors(undefined);
    if (!key || !anim) return;
    let stop = false; let timer = 0;
    void animationSource(modelId, anim).then((src) => {
      if (!src || stop) return;
      const tick = (): void => { setColors(src(performance.now())); timer = window.setTimeout(tick, 47); };
      tick();
    });
    return () => { stop = true; window.clearTimeout(timer); };
  }, [modelId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return colors;
}

export const LightingPanel = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const tn = useTn();
  const model = modelById(modelId)!;
  const profile = useStore((s) => activeProfile(s, modelId));
  const update = useStore((s) => s.updateProfile);
  const [paint, setPaint] = useState<[number, number, number]>([96, 205, 255]);
  const kb = profile?.keyboard;
  const modes = model.lightModes ?? [];
  const cur = useMemo(() => modes.find((m) => m.mode === kb?.lighting.mode), [modes, kb?.lighting.mode]);
  const qk=model.protocol==='qk75';
  const names=modelId==='r75'?rkRu:matrixRu;
  const qkStatus=saveFor(modelId)(s=>s.status);
  const simulated = useEffectPreview(kb?.lighting, model.layout ?? [], kb?.perKey,modelId==='r75'?'r75':qk);
  // Over USB the S75 Pro reports what its LEDs show right now; prefer that to the simulation.
  const device = useStore((s) => s.deviceFor(modelId));
  const deviceLight = useStore((s) => s.liveLight[modelId]);
  const liveColors = useLiveColors(device?.link === 'usb' ? deviceLight : undefined);
  const anim = useStore((s) => s.settings[modelId]?.keyAnimation);
  const [intensity,setIntensity]=useState(()=>{
    const saved=Number(localStorage.getItem('swordry-ambient')??45);
    return Number.isFinite(saved)?Math.min(100,Math.max(0,saved)):45;
  });
  const saving=useLightSave(s=>s.status);
  const ru = useStore(s=>s.prefs.language==='ru');
  const truckLive=useTruck(s=>liveCapable(model) && !!s.live);
  const playing=useGaming(s=>liveCapable(model) && !!s.source)||truckLive;
  const animPreview = useAnimationPreview(modelId, liveCapable(model) ? anim : undefined);
  if (!kb) return null;
  const perKey = kb.lighting.mode === USER_LIGHT_MODE;
  const caps = perKey ? (modelId === 'f75' ? 0 : CAP.BRIGHTNESS) : cur?.caps ?? 0;
  const animating = !!anim?.enabled && device?.link === 'usb' && liveCapable(model);
  const showLive = !!liveColors && device?.link === 'usb' && (!perKey || animating);

  const setL = (patch: Partial<typeof kb.lighting>): void => {if(modelId==="r75")markRkFields(patch);update(modelId, (p) => { if (p.keyboard) Object.assign(p.keyboard.lighting, patch); }, 'lighting');};

  const previewColors = playing && liveColors ? liveColors : animPreview ?? (showLive && saving!=='pending' && saving!=='writing' ? liveColors : simulated);
  const ambient=perKey?paint:kb.lighting.color;
  const rainbow=!perKey && kb.lighting.colorful && kb.lighting.mode!==0;

  return (
    <div className="lighting-workspace grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5" data-rainbow={rainbow && intensity>0 && kb.lighting.mode!==0}
      style={{'--ambient':'rgb('+ambient.join(' ')+')','--power':kb.lighting.mode===0?0:intensity/100} as React.CSSProperties}>
      <div className="flex flex-col gap-5">
        <Card className="ambient-board">
          {qk&&<div className="mb-4 text-sm">
            <p className="text-muted">{modelId==='r75'?(ru?'Эффекты RGB Matrix из профиля Royal Kludge.':'Royal Kludge RGB Matrix effects.'):ru?'45 эффектов · Цвет меняется для всего эффекта.':'45 effects · Color applies to the whole effect.'}</p>
            <p role="status" className="mt-1">{(ru?{
              idle:'Изменения автоматически записываются в клавиатуру по USB.',
              pending:'Сохраняем подсветку…',verified:'Записано по USB и проверено чтением.',
              error:modelId==='r75'?'R75 не подтвердила настройку. Проверьте режим USB и закройте другие программы управления.':'Не удалось подтвердить запись. Проверьте подключение.'
            }:{
              idle:'Changes save automatically to the keyboard via USB.',
              pending:'Saving lighting…',verified:'USB settings verified by readback.',
              error:'Write not confirmed. Check the connection.'
            })[qkStatus]}</p>
          </div>}
          {modelId==='s75pro' && <p role="status" className="text-xs text-muted mb-3">{(ru?{
            idle:'Изменения сохраняются в профиле и передаются на клавиатуру по USB.',
            pending:'Сохраняем изменения…',usb:'Сохранено в Swordry. Подключите USB для записи на клавиатуру.',
            override:'Сохранено в Swordry. Запишем после завершения временного эффекта.',
            writing:'Записываем на клавиатуру…',accepted:'Профиль сохранён. Клавиатура приняла команду.',
            failed:'Профиль сохранён. Запись по USB не подтверждена. Проверьте подключение и повторите изменение.',
            'local-error':'Не удалось сохранить профиль в Swordry.'
          }:{
            idle:'Changes are saved to the profile and sent to the keyboard via USB.',
            pending:'Saving…',usb:'Saved in Swordry. Connect USB to write to the keyboard.',
            override:'Saved in Swordry. Waiting for the temporary effect to end.',
            writing:'Writing to keyboard…',accepted:'Profile saved. Keyboard acknowledged the command.',
            failed:'Profile saved. USB write unconfirmed. Check the cable and repeat the edit.',
            'local-error':'Could not save your Swordry profile.'
          })[saving]}</p>}
          <KeyboardView modelId={modelId} brush={paint} setBrush={setPaint}
            keys={model.layout ?? []}
            colors={previewColors}
          />
          <div className="ambient-setting">
            <Slider label={ru?'Свечение интерфейса':'Interface glow'} min={0} max={100} step={5} value={intensity}
              format={v=>v?v+'%':ru?'Выкл.':'Off'} onChange={v=>{setIntensity(v);localStorage.setItem('swordry-ambient',String(v))}}/>
          </div>
        </Card>
        {modelId==='r75'&&<R75Plan ru={ru} profile={profile!.id}/>}
        {liveCapable(model) && <KeyAnimCard modelId={modelId} />}
      </div>
      <div className="flex flex-col gap-5">
        <Card title={t('effect')}>
          {animating && <p className="text-xs text-muted mb-3">{t('keyAnimActive')}</p>}
          <ChoiceRing label={t('effect')} className={'flex flex-wrap gap-1.5 '+(qk?'max-h-64 overflow-auto':'')}>
            {(qk?modes:[...modes, { mode: USER_LIGHT_MODE, name: t('perKey'), caps: 1 }]).map((m) => (
              <button
                key={m.mode}
                onClick={() => {
                  const state=useStore.getState();
                  const file=state.settings[modelId];
                  if(file.keyAnimation?.enabled) state.setKeyAnimation(modelId,{...file.keyAnimation,enabled:false});
                  if(file.music?.enabled) state.setMusic(modelId,{...file.music,enabled:false});
                  setL({mode:m.mode});
                }}
                className="glass-option rounded-full px-3 py-1.5 text-[13px] flex items-center gap-1.5 whitespace-nowrap"
                aria-pressed={kb.lighting.mode === m.mode}
              >
                {m.mode === USER_LIGHT_MODE ? <Paintbrush size={13} /> : null}
                {qk&&ru?names[m.mode]??tn(m.name):tn(m.name)}
              </button>
            ))}
          </ChoiceRing>
        </Card>
        <Card title={perKey ? t('perKey') : (qk&&ru?names[kb.lighting.mode]:tn(cur?.name ?? '')) || t('lighting')}>

          {!!(caps & CAP.COLOR) && (!kb.lighting.colorful || kb.lighting.mode===1) && <ColorField value={kb.lighting.color} onChange={(c) => setL({ color: c, colorful:false })} label={t('color')} />}
          {!!(caps & CAP.COLORFUL) && <Toggle on={kb.lighting.colorful} onChange={(v) => setL({ colorful: v })} label={t('colorful')} />}
          {!!(caps & CAP.BRIGHTNESS) && <Slider label={t('brightness')} showScale format={qk?v=>Math.round(v*100/(model.lightRange?.brightness??255))+'%':modelId==='s75pro'? v=>v*20+'%':undefined} min={0} max={model.lightRange?.brightness ?? 5} value={Math.min(kb.lighting.brightness,model.lightRange?.brightness??5)} onChange={(v) => setL({ brightness: v })} />}
          {!!(caps & CAP.SPEED) && <Slider label={t('speed')} min={0} max={model.lightRange?.speed ?? 5} value={kb.lighting.speed} onChange={(v) => setL({ speed: v })} />}
          {!!(caps & (CAP.DIR_LR | CAP.DIR_UD)) && (
            <div className="py-2 flex items-center justify-between">
              <span className="text-sm">{t('direction')}</span>
              <Segmented
                value={kb.lighting.direction}
                onChange={(v) => setL({ direction: v })}
                options={[
                  ...(caps & CAP.DIR_LR ? [{ value: 0, label: t('left') }, { value: 1, label: t('right') }] : []),
                  ...(caps & CAP.DIR_UD ? [{ value: 2, label: t('up') }, { value: 3, label: t('down') }] : []),
                ]}
              />
            </div>
          )}
        </Card>
        {model.features.bar && model.barModes && (
          <Card title={t('sideBar')}>
            <Select
              value={kb.barMode ?? model.barModes[0].mode}
              options={model.barModes.map((b) => ({ value: b.mode, label: tn(b.name) }))}
              onChange={(v) => update(modelId, (p) => { if (p.keyboard) p.keyboard.barMode = v; }, 'bar')}
            />
            {modelId==='s75pro' && <div className="text-xs text-muted mt-3">
              <dl className="grid grid-cols-[1fr_auto] gap-2">
                <dt>Цвет в однотонном режиме</dt><dd>Fn + / ?</dd>
                <dt>Яркость полосы</dt><dd>Fn + правый Alt</dd>
                <dt>Скорость</dt><dd>Fn + правый Ctrl</dd>
                <dt>Режим</dt><dd>Fn + правый Shift</dd>
              </dl>
              <p className="mt-3">Нажимайте сочетание на клавиатуре до нужного значения. Полоса поддерживает цвета прошивки. HEX доступен для клавиш.</p>
            </div>}
          </Card>
        )}
        {model.id === 's75pro' && <IndicatorGuide />}
        {!qk&&<MusicCard modelId={modelId} />}
      </div>
    </div>
  );
};

const SCHEME_LABELS = ['schemeTraffic', 'schemeRainbow', 'schemeRainbowRev', 'schemeGradient', 'schemeCycle', 'colWhite', 'colRed', 'colOrange', 'colYellow', 'colGreen', 'colBlue', 'schemeAmbient'] as const;
const BACKGROUND_LABELS = ['colWhite', 'colRed', 'colOrange', 'colYellow', 'colGreen', 'colCyan', 'colBlue', 'colPurple'] as const;
const pct = (v: number): string => `${v}%`;

const MusicCard = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const tn = useTn();
  const model = modelById(modelId)!;
  const music = useStore((s) => s.settings[modelId]?.music);
  const setMusic = useStore((s) => s.setMusic);
  const modes = (model.lightModes ?? []).filter((m) => m.mode !== 0);
  if (!modes.length) return null;
  const live = liveCapable(model);
  const cur: MusicEffect = { enabled: false, mode: (modes.find((m) => m.name === 'Pulsating') ?? modes[0]).mode, speed: 3, ...(live ? MUSIC_DEFAULTS : {}), ...music };
  const kind = live ? cur.kind ?? 'rhythm' : 'effect';
  const set = (patch: Partial<MusicEffect>): void => setMusic(modelId, { ...cur, ...patch });
  const caps = modes.find((m) => m.mode === cur.mode)?.caps ?? 0;
  const bg = cur.background ?? -1;
  const effectPicker = (label: string) => (
    <>
      <Select label={label} value={cur.mode} options={modes.map((m) => ({ value: m.mode, label: tn(m.name) }))} onChange={(v) => set({ mode: v })} />
      {!!(caps & CAP.SPEED) && <Slider label={t('speed')} min={0} max={model.lightRange?.speed ?? 5} value={cur.speed} onChange={(v) => set({ speed: v })} />}
    </>
  );
  return (
    <Card title={t('musicEffect')}>
      <Toggle label={t('musicEffect')} hint={t('musicEffectHint')} on={cur.enabled} onChange={(v) => set({ enabled: v })} />
      {cur.enabled && live && (
        <div className="py-2">
          <Segmented value={kind} onChange={(v) => set({ kind: v })} options={[{ value: 'rhythm', label: t('musicRhythm') }, { value: 'effect', label: t('musicKeyEffect') }]} />
        </div>
      )}
      {cur.enabled && kind === 'rhythm' && (
        <>
          <p className="text-xs text-muted py-1">{t('musicRhythmHint')}</p>
          <Select label={t('rhythmColors')} value={cur.scheme ?? 4} options={SCHEME_LABELS.map((k, i) => ({ value: i, label: t(k) }))} onChange={(v) => set({ scheme: v })} />
          <Slider label={t('amplitude')} min={10} max={100} step={5} value={cur.amplitude ?? 50} format={pct} onChange={(v) => set({ amplitude: v })} />
          <Select label={t('background')} value={bg} options={[{ value: -1, label: tn('Off') }, ...BACKGROUND_LABELS.map((k, i) => ({ value: i, label: t(k) }))]} onChange={(v) => set({ background: v })} />
          {bg >= 0 && <Slider label={t('backgroundBrightness')} min={5} max={100} step={5} value={cur.backgroundBrightness ?? 30} format={pct} onChange={(v) => set({ backgroundBrightness: v })} />}
          <div className="mt-2 pt-2" style={{ borderTop: '1px solid var(--color-line)' }}>{effectPicker(t('musicFallback'))}</div>
        </>
      )}
      {cur.enabled && kind === 'effect' && effectPicker(t('effect'))}
    </Card>
  );
};

const KeyAnimCard = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const anim = useStore((s) => s.settings[modelId]?.keyAnimation);
  const setAnim = useStore((s) => s.setKeyAnimation);
  const dev = useStore((s) => s.deviceFor(modelId));
  const cur: KeyAnimation = { enabled: false, libraryId: '', name: '', mode: 'cover', speed: 1, brightness: 100, ...anim };
  const set = (patch: Partial<KeyAnimation>): void => setAnim(modelId, { ...cur, ...patch });
  return (
    <Card title={t('keyAnim')}>
      <Toggle label={t('keyAnim')} hint={t('keyAnimHint')} on={cur.enabled && !!cur.libraryId} onChange={(v) => set({ enabled: v })} />
      {cur.enabled && dev && dev.link !== 'usb' && (
        <div className="flex items-center gap-2 text-sm py-2" style={{ color: 'var(--color-warn)' }}><Cable size={16} className="shrink-0" />{t('needsCable')}</div>
      )}
      {cur.enabled && (
        <>
          <div className="py-2 flex items-center justify-between gap-4">
            <span className="text-sm truncate">{cur.name}</span>
            <Segmented value={cur.mode} onChange={(v) => set({ mode: v })} options={[{ value: 'cover', label: t('cover') }, { value: 'fit', label: t('fit') }]} />
          </div>
          <Slider label={t('speed')} min={0.25} max={3} step={0.25} value={cur.speed} format={(v) => `${v}Г—`} onChange={(v) => set({ speed: v })} />
          <Slider label={t('brightness')} min={10} max={100} step={5} value={cur.brightness} format={pct} onChange={(v) => set({ brightness: v })} />
        </>
      )}
      {(cur.enabled || !cur.libraryId) && (
        <div className="mt-3">
          <LibraryGrid bare selectedId={cur.libraryId} onPick={(p) => set({ libraryId: p.item.id, name: p.item.name, enabled: true })} />
        </div>
      )}
    </Card>
  );
};
