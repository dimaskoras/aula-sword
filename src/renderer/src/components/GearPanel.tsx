import { useEffect, useState } from 'react';
import {
  Headphones,
  LayoutDashboard,
  Gauge,
  Lightbulb,
  MousePointer2,
  SlidersHorizontal,
  Keyboard,
  Volume2,
  AudioLines,
  Mic,
} from 'lucide-react';
import { bands, hasLights, nativeEq, type Gear, type GearAction } from '@shared/gear';
import { useStore } from '../store';

import { HeadsetButtons, SessionMixer, photos } from './GearControls';
export { GearLink } from './GearControls';
import { HeroProfile } from './HeroProfile';
import { ExtraSettings } from './ExtraSettings';
import type { MouseProfile, MixRow } from '@shared/gear';
export function useGear() {
  const [list, set] = useState<Gear[]>([]);
  useEffect(() => {
    let alive = true,
      loading = false;
    const scan = async () => {
      if (loading) return;
      loading = true;
      try {
        const rows = await window.aula.scanGear();
        if (alive)
          set((prev) =>
            rows.map((d) => {
              const old = prev.find((x) => x.id === d.id);
              return old?.measured && d.driver !== 'bt'
                ? { ...d, battery: old.battery, measured: old.measured }
                : d;
            }),
          );
      } catch {
        if (alive) set([]);
      } finally {
        loading = false;
      }
    };
    const onBattery = (event: Event) => {
      const { id, battery, measured } = (event as CustomEvent<Gear>).detail;
      set((prev) => prev.map((d) => (d.id === id ? { ...d, battery, measured } : d)));
    };
    window.addEventListener('gear:level', onBattery);
    void scan();
    const timer = setInterval(scan, 5000);
    return () => {
      alive = false;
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
  const [mouse, setMouse] = useState<MouseProfile | null>(null);
  const [apoFile, setApoFile] = useState('');
  const [mix, setMix] = useState<MixRow[] | null>(null);
  const [gain, setGain] = useState<number | null>(null);
  const [preset, choose] = useState(0);
  const profiles = [t('Основной', 'Default'), t('Игры', 'Gaming'), t('Музыка', 'Music')];
  const storage = 'gear-v1-' + d.id + '-';
  const [busy, lock] = useState(false);
  const [msg, note] = useState('');
  const [battery, level] = useState<number | null>(d.battery ?? null);
  const [time, stamp] = useState(d.measured ?? '');
  const [color, tint] = useState('#28a8ff');
  const [zone, select] = useState(-1);
  const [gains, adjust] = useState(() => bands.map(() => 0));
  const [sidetone, voice] = useState(32);
  const [volume, vol] = useState<number | null>(null);
  const [mute, mic] = useState<number | null>(null);
  const [confirmed, confirmModel] = useState(false);
  const photo = photos['../assets/gear/' + d.photo + '.png'] ?? photos['../assets/gear/' + d.photo + '.jpg'];
  const audio = ['g435', 'hc', 'bt'].includes(d.driver);
  const pct = d.driver === 'bt' ? d.battery : battery;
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
    note('');
    try {
      const result = await window.aula.controlGear(d.id, a);
      if (a.type === 'profile' && result && typeof result === 'object' && !Array.isArray(result)) {
        setMouse(result);
        if (a.save || a.restore) note(t('Профиль записан и проверен чтением.', 'Profile written and verified.'));
      } else if (a.type === 'mix' && Array.isArray(result)) setMix(result);
      else if (a.type === 'micLevel' && typeof result === 'number') setGain(result);
      else if ((a.type === 'dpi' || a.type === 'rate') && typeof result === 'number') {
        if (mouse) setMouse({ ...mouse, [a.type === 'dpi' ? 'current' : 'interval']: result });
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
      } else if (a.type === 'export') {
        if (result)
          note(
            t('Профиль сохранён. Подключите файл в Equalizer APO.', 'Profile saved. Include it in Equalizer APO.'),
          );
      } else if (a.type !== 'sound' && a.type !== 'mic') note(t('Команда отправлена', 'Command sent'));
    } catch (error) {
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
              'Нужен один активный аудиовыход или микрофон G435. Проверьте устройства Windows.',
              'Check for a single active G435 output or microphone in Windows.',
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
  const light = (label: string, mode: Extract<GearAction, { type: 'rgb' }>['mode']) =>
    button(label, { type: 'rgb', mode, color, zone }, mode === 'static');
  const tabs = [
    ['overview', t('Обзор', 'Overview'), LayoutDashboard, true],
    ['sound', t('Звук', 'Sound'), Volume2, audio],
    ['mixer', t('Микшер', 'Mixer'), SlidersHorizontal, d.photo === 'g435'],
    ['mic', t('Микрофон', 'Microphone'), Mic, d.photo === 'g435'],
    ['eq', t('Эквалайзер', 'Equalizer'), AudioLines, audio],
    ['dpi', 'DPI', Gauge, d.driver === 'g403' || d.driver === 'aj'],
    [
      'buttons',
      t('Кнопки', 'Buttons'),
      MousePointer2,
      d.driver === 'g403' || d.driver === 'aj' || d.photo === 'g435',
    ],
    ['keys', t('Клавиши', 'Keys'), Keyboard, d.driver === 'rk84'],
    ['lighting', t('Подсветка', 'Lighting'), Lightbulb, !audio && (d.driver !== 'rk84' || d.pid === 0xc8)],
    ['effects', t('Эффекты', 'Effects'), Lightbulb, d.driver === 'rk84'],
    ['perkey', t('Цвета клавиш', 'Key colors'), Lightbulb, d.driver === 'rk84'],
  ] as const;
  const navigate = (id: string) => {
    go(id);
    note('');
    if (d.driver === 'g403' && !mouse && (id === 'dpi' || id === 'buttons')) void act({ type: 'profile' });
    if (id === 'mixer') void act({ type: 'mix', pid: 0, value: -1 });
    if (id === 'sound' && d.photo === 'g435') void act({ type: 'volume', value: -1 });
    if (id === 'mic') void act({ type: 'micLevel', value: -1 });
  };
  useEffect(() => {
    load(0);
  }, [d.id]);
  const savedFields = audio ? { gains } : { color, zone };
  const load = (i: number) => {
    choose(i);
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(storage + i) || '{}') ?? {};
    } catch {
      saved = {};
    }
    adjust(
      saved.gains ?? [bands.map(() => 0), [0, 0, -1, -1, 0, 1, 3, 2, 1, 0], [1, 2, 2, 0, -1, 0, 1, 1, 2, 0]][i],
    );
    tint(saved.color ?? ['#28a8ff', '#ff6933', '#7b66ff'][i]);
    select(saved.zone ?? -1);
  };
  return (
    <div className="p-5 flex flex-col gap-4 fade-in">
      <div className="flex items-center flex-wrap gap-3">
        <h1 className="h2 mr-auto">{d.name}</h1>
        {(tab === 'eq' || tab === 'lighting') && (
          <>
            <select
              className="input"
              aria-label={t('Профиль', 'Profile')}
              value={preset}
              onChange={(e) => load(+e.target.value)}
            >
              {profiles.map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
            <button
              className="btn btn-sm"
              onClick={() => {
                localStorage.setItem(storage + preset, JSON.stringify(savedFields));
                note(t('Сохранено на этом ПК', 'Saved locally'));
              }}
            >
              {audio ? t('Сохранить EQ', 'Save EQ') : t('Сохранить цвет', 'Save color')}
            </button>
          </>
        )}
      </div>
      <nav className="flex items-center flex-wrap" style={{ borderBottom: '1px solid var(--color-line)' }}>
        {tabs.map(
          ([id, label, Icon, show]) =>
            show && (
              <button
                key={id}
                disabled={busy}
                className="tab"
                data-active={id === tab}
                aria-pressed={id === tab}
                onClick={() => navigate(id)}
              >
                <Icon size={16} />
                {label}
              </button>
            ),
        )}
      </nav>
      <article className="panel p-5 mb-4">
        <div className="flex items-center gap-5 flex-wrap">
          {photo ? (
            <img
              src={photo}
              alt=""
              draggable={false}
              className={tab === 'overview' ? 'w-2/5 h-56 object-contain' : 'w-20 h-16 object-contain'}
            />
          ) : (
            <Headphones size={56} />
          )}
          <div className="flex-1 min-w-40">
            <h3 className="text-lg font-semibold">{d.name}</h3>
            <div className="text-sm text-muted">
              {d.link}
              {d.driver === 'g435' ? ' · ' + d.pid.toString(16).padStart(4, '0').toUpperCase() : ''}
            </div>
            {audio && (
              <div className="mt-1 tabular-nums" aria-live="polite">
                {pct != null
                  ? (d.driver === 'g435' ? '≈ ' : '') + pct + '% ' + time
                  : d.driver === 'bt'
                    ? t('Windows не сообщает заряд', 'Battery unavailable in Windows')
                    : t('Заряд не проверен', 'Battery not checked')}
              </div>
            )}
          </div>
          {audio && d.driver !== 'bt' && button(t('Проверить заряд', 'Check battery'), { type: 'battery' }, true)}
        </div>
        {d.driver === 'g435' && tab === 'overview' && (
          <p className="text-sm text-muted mt-2">
            {t(
              'Оценка по напряжению. При проверке звук и микрофон могут прерваться на секунду.',
              'Estimated from voltage. Checking can briefly interrupt playback and microphone audio.',
            )}
          </p>
        )}
        {tab === 'overview' && d.driver === 'g403' && (
          <div className="flex items-center flex-wrap gap-3 mt-4">
            {button(t('Считать профиль мыши', 'Read mouse profile'), { type: 'profile' })}
            {mouse && (
              <span className="tabular-nums">
                {mouse.current} DPI · {1000 / mouse.interval} Hz · {mouse.stages.filter(Boolean).join(' / ')} DPI
              </span>
            )}
          </div>
        )}
        {tab === 'overview' && ['aj', 'rk84'].includes(d.driver) && (
          <p className="text-sm text-muted">
            {t(
              'Экспериментальная поддержка. Параметры на вкладках — начальные значения редактора. Программа не считывает их из памяти устройства.',
              'Experimental. The editor starts with defaults, not values read from the device.',
            )}
          </p>
        )}
        {tab !== 'overview' && (
          <fieldset
            disabled={busy}
            className="mt-4 pt-4 flex flex-col gap-4 min-w-0"
            style={{ borderTop: '1px solid var(--color-line)' }}
          >
            {d.driver === 'g403' && ['buttons', 'dpi'].includes(tab) && (
              <HeroProfile p={mouse} set={setMouse} tab={tab} act={act} ru={ru} />
            )}
            {d.photo === 'g435' && tab === 'buttons' && <HeadsetButtons ru={ru} />}
            {tab === 'mixer' && <SessionMixer rows={mix} act={act} ru={ru} />}
            {tab === 'mic' && (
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
            {(d.driver === 'rk84' || d.driver === 'aj') && (
              <div hidden={tab === 'lighting'}>
                <ExtraSettings d={d} tab={tab} act={act} ru={ru} />
              </div>
            )}
            {tab === 'lighting' && (
              <>
                {d.driver !== 'g403' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={confirmed} onChange={(e) => confirmModel(e.target.checked)} />
                    {t(
                      'Модель совпадает. Включить экспериментальное управление RGB',
                      'Model matches. Enable experimental RGB control',
                    )}
                  </label>
                )}
                <fieldset
                  disabled={d.driver !== 'g403' && !confirmed}
                  className="flex items-center flex-wrap gap-3 disabled:opacity-50"
                >
                  {d.driver === 'g403' && (
                    <select
                      className="input"
                      aria-label={t('Зона', 'Zone')}
                      value={zone}
                      onChange={(e) => select(Number(e.target.value))}
                    >
                      <option value="-1">{t('Обе зоны', 'Both zones')}</option>
                      <option value="0">{t('Колесо', 'Wheel')}</option>
                      <option value="1">{t('Логотип', 'Logo')}</option>
                    </select>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    {t('Цвет', 'Color')}
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => tint(e.target.value)}
                      className="w-12 h-9 cursor-pointer"
                    />
                  </label>
                  {light(t('Применить', 'Apply'), 'static')}
                  {d.driver === 'g403' && (
                    <>
                      {light(t('Цикл', 'Cycle'), 'cycle')}
                      {light(t('Дыхание', 'Breathe'), 'breathe')}
                    </>
                  )}
                  {light(t('Выключить', 'Off'), 'off')}
                  {d.driver !== 'aj' && light(t('Вернуть управление устройству', 'Use device lighting'), 'device')}
                </fieldset>
              </>
            )}
            {tab === 'sound' && (
              <>
                <div className="flex flex-wrap gap-2 items-center">
                  {d.photo === 'g435' && (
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
                  {hasLights(d.pid) && (
                    <>
                      {button(t('Включить RGB', 'RGB on'), { type: 'lights', value: 1 })}
                      {button(t('Выключить RGB', 'RGB off'), { type: 'lights', value: 0 })}
                    </>
                  )}
                </div>
                {d.driver === 'hc' && (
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
                {d.photo === 'g435' && (
                  <p className="text-muted text-sm">
                    {t(
                      'Общий выход G435 в Windows. Чтобы изменить только громкость игры или чата, откройте «Микшер».',
                      'Windows output volume. Use Mixer to adjust game and chat levels separately.',
                    )}
                  </p>
                )}
              </>
            )}
            {tab === 'eq' && (
              <section>
                <h2 className="h2 mb-4">
                  {t('Эквалайзер', 'Equalizer')} · {nativeEq(d.pid) ? 'Logitech' : 'Equalizer APO'}
                </h2>
                {!nativeEq(d.pid) && (
                  <p className="text-sm text-muted mt-2">
                    {t(
                      'Для обработки звука нужен Equalizer APO. Выберите гарнитуру в Configurator и подключите сохранённый файл через Include в Configuration Editor.',
                      'Requires Equalizer APO. Select the headset in Configurator and include the saved file in Configuration Editor.',
                    )}
                  </p>
                )}
                <div className="grid gap-3 grid-cols-2 lg:grid-cols-5 my-4">
                  {bands.map((hz, i) => (
                    <label key={hz} className="text-sm tabular-nums">
                      {hz >= 1000 ? hz / 1000 + 'k' : hz} Hz · {gains[i]} dB
                      <input
                        className="block w-full mt-2"
                        type="range"
                        min="-6"
                        max="6"
                        value={gains[i]}
                        onChange={(e) => adjust(gains.map((v, j) => (j === i ? +e.target.value : v)))}
                      />
                    </label>
                  ))}
                </div>
                <div className="flex gap-2 flex-wrap">
                  {nativeEq(d.pid) &&
                    button(t('Применить на гарнитуре', 'Apply to headset'), { type: 'eq', gains }, true)}
                  {!nativeEq(d.pid) &&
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
        <div role="status" className="text-sm mt-2">
          {busy ? t('Выполняется…', 'Working…') : msg}
        </div>
      </article>
    </div>
  );
}
