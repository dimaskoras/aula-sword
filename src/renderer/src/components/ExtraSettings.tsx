import { useState } from 'react';
import { FN_VK, keysFor, rkLabel, targets } from '@shared/rk';
import type { Gear, GearAction } from '@shared/gear';
import { keyNames } from './HeroProfile';

export function ExtraSettings({
  d,
  tab,
  act,
  ru,
}: {
  d: Gear;
  tab: string;
  act: (a: GearAction) => Promise<void>;
  ru: boolean;
}) {
  const [keyColors, paint] = useState<Record<number, string>>({});
  const t = (r: string, en: string) => (ru ? r : en);
  const [chosen, key] = useState(3),
    [usage, use] = useState(4),
    [mods, setMods] = useState(0);
  const [slot, profile] = useState(0),
    [stages, edit] = useState([400, 800, 1600, 3200]),
    [active, set] = useState(1);
  const [map, assign] = useState<Record<number, number>>({});
  const [effect, mode] = useState(17),
    [speed, pace] = useState(3),
    [brightness, bright] = useState(4),
    [sleep, delay] = useState(5),
    [color, tint] = useState('#28a8ff');
  const send = (a: GearAction) => {
    if (
      window.confirm(
        t(
          'Экспериментальная запись. Проверьте модель и профиль. Исходные настройки нельзя считать автоматически. Продолжить?',
          'Experimental write. Check model and profile. Original settings cannot be read automatically. Continue?',
        ),
      )
    )
      void act(a);
  };
  if (d.driver === 'rk84') {
    const rows = keysFor(d.pid);
    const w = Math.max(...rows.map((k) => k[2])),
      h = Math.max(...rows.map((k) => k[3]));
    const current = rows.find((k) => k[5] === chosen) ?? rows[0];
    return (
      <section className="flex flex-col gap-4" hidden={!['keys', 'effects', 'perkey'].includes(tab)}>
        {tab === 'keys' || tab === 'perkey' ? (
          <>
            <h2 className="h2">
              {tab === 'keys' ? t('Основной слой', 'Base layer') : t('Цвет каждой клавиши', 'Color per key')} ·{' '}
              {rows.length}
            </h2>
            <div className="overflow-x-auto">
              <div className="relative min-w-[640px]" style={{ aspectRatio: w + '/' + h }}>
                {rows.map(([x, y, r, b, vk, i]) => (
                  <button
                    key={i}
                    title={rkLabel(vk)}
                    disabled={tab === 'keys' && vk === FN_VK}
                    onClick={() => key(i)}
                    className="absolute rounded-md overflow-hidden text-xs"
                    style={{
                      left: (x / w) * 100 + '%',
                      top: (y / h) * 100 + '%',
                      width: ((r - x) / w) * 100 + '%',
                      height: ((b - y) / h) * 100 + '%',
                      background:
                        tab === 'perkey'
                          ? (keyColors[i] ?? 'var(--color-panel-2)')
                          : chosen === i
                            ? 'var(--color-accent)'
                            : 'var(--color-panel-2)',
                      outline: tab === 'perkey' && chosen === i ? '2px solid var(--color-accent)' : undefined,
                      color: chosen === i ? '#10212b' : map[i] ? 'var(--color-accent-2)' : undefined,
                    }}
                  >
                    {rkLabel(map[i] ?? vk)}
                  </button>
                ))}
              </div>
            </div>
            {tab === 'perkey' ? (
              <>
                <div className="flex flex-wrap gap-3 items-center">
                  <label>
                    {rkLabel(current[4])}{' '}
                    <input type="color" value={color} onChange={(e) => tint(e.target.value)} />
                  </label>
                  <button className="btn" onClick={() => paint({ ...keyColors, [current[5]]: color })}>
                    {t('Окрасить клавишу', 'Paint key')}
                  </button>
                  <button
                    className="btn"
                    onClick={() => paint(Object.fromEntries(rows.map((k) => [k[5], color])))}
                  >
                    {t('Все клавиши', 'Fill all')}
                  </button>
                  <button className="btn" onClick={() => paint({})}>
                    {t('Очистить цвета', 'Clear colors')}
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => send({ type: 'rkColors', colors: keyColors, speed, brightness, sleep })}
                  >
                    {t('Записать подсветку', 'Write lighting')}
                  </button>
                </div>
                <p className="text-sm text-muted">
                  {t('Клавиши без цвета будут выключены.', 'Keys without a color will be off.')}
                </p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-3 items-center">
                  <label>
                    {rkLabel(current[4])} →{' '}
                    <select
                      className="input"
                      value={map[current[5]] ?? current[4]}
                      onChange={(e) => assign({ ...map, [current[5]]: +e.target.value })}
                    >
                      {targets.map((v) => (
                        <option key={v} value={v}>
                          {rkLabel(v)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="btn" onClick={() => assign({})}>
                    {t('Заводская раскладка', 'Factory layout')}
                  </button>
                  <button className="btn btn-primary" onClick={() => send({ type: 'rkKeys', keys: map })}>
                    {t('Записать весь слой', 'Write entire layer')}
                  </button>
                </div>
                <p className="text-sm text-muted">
                  {t(
                    'Исходная схема заводская. Запись заменяет весь основной слой. Fn защищена.',
                    'Starts from factory defaults. Writing replaces the whole base layer. Fn is protected.',
                  )}
                </p>
              </>
            )}
          </>
        ) : (
          <>
            <label>
              {t('Эффект', 'Effect')}{' '}
              <select className="input" value={effect} onChange={(e) => mode(+e.target.value)}>
                {[
                  'Neon stream',
                  'Ripple',
                  'Windmill',
                  'Sine',
                  'Rainbow',
                  'Stars',
                  'Layer',
                  'Rich',
                  'Marquee',
                  'Storm',
                  'Serpentine',
                  'Snake',
                  'Diagonal',
                  '',
                  'Ambilight',
                  'Streamer',
                  'Static',
                  'Breathing',
                  'Neon',
                  'Shadow',
                  'Flash',
                ].map(
                  (v, i) =>
                    v && (
                      <option key={i} value={i + 1}>
                        {v}
                      </option>
                    ),
                )}
              </select>
            </label>
            <label>
              {t('Цвет', 'Color')} <input type="color" value={color} onChange={(e) => tint(e.target.value)} />
            </label>
            <label>
              {t('Скорость', 'Speed')}{' '}
              <input type="range" min={1} max={5} value={speed} onChange={(e) => pace(+e.target.value)} /> {speed}
            </label>
            <label>
              {t('Яркость', 'Brightness')}{' '}
              <input type="range" min={1} max={5} value={brightness} onChange={(e) => bright(+e.target.value)} />{' '}
              {brightness}
            </label>
            <label>
              {t('Сон, мин', 'Sleep, min')}{' '}
              <select className="input w-24" value={sleep} onChange={(e) => delay(+e.target.value)}>
                {[5, 10, 20, 30, t('Никогда', 'Never')].map((n, i) => (
                  <option key={i} value={i + 1}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn btn-primary self-start"
              onClick={() => send({ type: 'rkEffect', effect, speed, brightness, sleep, color })}
            >
              {t('Применить эффект', 'Apply effect')}
            </button>
          </>
        )}
      </section>
    );
  }
  return (
    <div hidden={!['buttons', 'dpi'].includes(tab)} className="flex flex-col gap-4">
      <label>
        {t('Профиль мыши', 'Mouse profile')}{' '}
        <select className="input" value={slot} onChange={(e) => profile(+e.target.value)}>
          {[0, 1, 2].map((n) => (
            <option key={n} value={n}>
              {n + 1}
            </option>
          ))}
        </select>
      </label>
      {tab === 'buttons' ? (
        <>
          <label>
            {t('Номер кнопки в матрице', 'Matrix button number')}{' '}
            <select className="input" value={chosen} onChange={(e) => key(+e.target.value)}>
              {[2, 3, 4, 5].map((i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-3">
            {['Ctrl', 'Shift', 'Alt', 'Win'].map((k, i) => (
              <label key={k}>
                <input type="checkbox" checked={!!(mods & (1 << i))} onChange={() => setMods(mods ^ (1 << i))} />{' '}
                {k}
              </label>
            ))}
            <select className="input" aria-label="Key" value={usage} onChange={(e) => use(+e.target.value)}>
              {Object.entries(keyNames).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <p className="text-muted">
            {t(
              'Номера кнопок зависят от ревизии. Первые две позиции защищены.',
              'Button numbers vary by revision. The first two positions are protected.',
            )}
          </p>
          <button
            className="btn btn-primary self-start"
            onClick={() => send({ type: 'ajKey', key: chosen, usage, slot, mods })}
          >
            {t('Записать назначение', 'Write binding')}
          </button>
        </>
      ) : (
        <>
          <p>
            {t(
              'Отметьте активную ступень. Запись заменяет всю таблицу DPI и цвета индикаторов.',
              'Select the active stage. Writing replaces all DPI stages and indicator colors.',
            )}
          </p>
          <div className="flex gap-4 flex-wrap">
            {stages.map((v, i) => (
              <label key={i}>
                <input type="radio" name="active" checked={i === active} onChange={() => set(i)} /> DPI {i + 1}
                <input
                  type="number"
                  min={100}
                  max={16000}
                  step={50}
                  className="input block w-28"
                  value={v}
                  onChange={(e) => edit(stages.map((n, j) => (i === j ? +e.target.value : n)))}
                />
              </label>
            ))}
          </div>
          <div className="flex gap-3">
            <button className="btn" disabled={stages.length >= 7} onClick={() => edit([...stages, 6400])}>
              + DPI
            </button>
            <button
              className="btn"
              disabled={stages.length <= 1}
              onClick={() => {
                edit(stages.slice(0, -1));
                set(Math.min(active, stages.length - 2));
              }}
            >
              − DPI
            </button>
            <button className="btn btn-primary" onClick={() => send({ type: 'ajDpi', active, slot, stages })}>
              {t('Записать таблицу', 'Write stages')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
