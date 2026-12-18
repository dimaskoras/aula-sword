import { useEffect, useState } from 'react';
import { Headphones, ChevronDown } from 'lucide-react';
import { bands, hasLights, nativeEq, type Gear, type GearAction } from '@shared/gear';
import { useStore } from '../store';

const photos = import.meta.glob('../assets/gear/*', { eager: true, import: 'default' }) as Record<string, string>;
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
        if (alive) set(rows);
      } catch {
        if (alive) set([]);
      } finally {
        loading = false;
      }
    };
    void scan();
    const timer = setInterval(scan, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return list;
}

export function GearPanel({ d }: { d: Gear }) {
  const ru = useStore((s) => s.prefs.language === 'ru');
  const t = (r: string, en: string) => (ru ? r : en);
  const [open, toggle] = useState(false);
  const [busy, lock] = useState(false);
  const [msg, note] = useState('');
  const [battery, level] = useState<number | null>(null);
  const [time, stamp] = useState('');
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
      if (a.type === 'battery' && typeof result === 'number') {
        level(result);
        stamp(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } else if (a.type === 'volume' && typeof result === 'number') vol(result);
      else if (a.type === 'mute' && typeof result === 'number') mic(result);
      else if (a.type === 'export') {
        if (result)
          note(
            t('Профиль сохранён. Подключите файл в Equalizer APO.', 'Profile saved. Include it in Equalizer APO.'),
          );
      } else if (a.type !== 'sound' && a.type !== 'mic') note(t('Команда отправлена', 'Command sent'));
    } catch {
      if (a.type === 'battery') {
        level(null);
        stamp('');
      }
      note(
        a.type === 'volume' || a.type === 'mute'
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
  return (
    <article className="panel p-5 mb-4">
      <div className="flex items-center gap-5 flex-wrap">
        {photo ? (
          <img src={photo} alt="" draggable={false} className="w-28 h-24 object-contain" />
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
        <button
          className="btn btn-sm"
          aria-label={t('Настройки', 'Settings') + ' ' + d.name + ' ' + d.link}
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {t('Настройки', 'Settings')}
          <ChevronDown size={16} className={open ? 'rotate-180' : ''} />
        </button>
      </div>
      {d.driver === 'g435' && (
        <p className="text-sm text-muted mt-2">
          {t(
            'Оценка по напряжению. При проверке звук и микрофон могут прерваться на секунду.',
            'Estimated from voltage. Checking can briefly interrupt playback and microphone audio.',
          )}
        </p>
      )}
      {open && (
        <fieldset
          disabled={busy}
          className="mt-4 pt-4 flex flex-col gap-4 min-w-0"
          style={{ borderTop: '1px solid var(--color-line)' }}
        >
          {!audio ? (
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
          ) : (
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
              <details>
                <summary className="cursor-pointer font-semibold">
                  {t('Эквалайзер', 'Equalizer')} · {nativeEq(d.pid) ? 'Logitech' : 'Equalizer APO'}
                </summary>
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
                  {button(t('Сохранить для Equalizer APO', 'Export for Equalizer APO'), { type: 'export', gains })}
                  <button type="button" className="btn btn-sm" onClick={() => adjust(bands.map(() => 0))}>
                    {t('Сбросить ползунки', 'Reset sliders')}
                  </button>
                </div>
              </details>
            </>
          )}
        </fieldset>
      )}
      <div role="status" className="text-sm mt-2">
        {busy ? t('Выполняется…', 'Working…') : msg}
      </div>
    </article>
  );
}
