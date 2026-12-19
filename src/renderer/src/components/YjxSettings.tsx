import type { YjxMouseConfig } from '@shared/yjx';
import { POLLING_RATES, SLEEP_MINUTES } from '@shared/yjx';
import type { GearAction } from '@shared/gear';

export function YjxSettings({
  value,
  set,
  act,
  ru,
}: {
  value: YjxMouseConfig | null;
  set: (v: YjxMouseConfig) => void;
  act: (v: GearAction) => Promise<void>;
  ru: boolean;
}) {
  const t = (r: string, en: string) => (ru ? r : en);
  const read = (
    <button className="btn" onClick={() => void act({ type: 'yjx' })}>
      {t('Считать из мыши', 'Read from mouse')}
    </button>
  );
  if (!value) return read;
  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap gap-3 justify-between items-center">
        <h2 className="h2">
          {value.dpi[value.dpiIndex]} DPI · {value.pollingRate} Hz
        </h2>
        {read}
      </header>
      <label>
        {t('Частота опроса', 'Polling rate')}{' '}
        <select
          className="input"
          value={value.pollingRate}
          onChange={(e) => set({ ...value, pollingRate: +e.target.value })}
        >
          {POLLING_RATES.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        {value.dpi.map((n, i) => (
          <label key={i}>
            <input
              type="radio"
              name="yjx-stage"
              disabled={i >= value.dpiCount}
              checked={value.dpiIndex === i}
              onChange={() => set({ ...value, dpiIndex: i })}
            />{' '}
            DPI {i + 1}
            <input
              className="input block w-28"
              type="number"
              min={50}
              max={30000}
              step={50}
              value={n}
              onChange={(e) => set({ ...value, dpi: value.dpi.map((v, j) => (i === j ? +e.target.value : v)) })}
            />
          </label>
        ))}
      </div>
      <label>
        {t('Количество ступеней', 'Stage count')}{' '}
        <select
          className="input"
          value={value.dpiCount}
          onChange={(e) =>
            set({ ...value, dpiCount: +e.target.value, dpiIndex: Math.min(value.dpiIndex, +e.target.value - 1) })
          }
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Задержка переключателя, мс', 'Debounce, ms')}{' '}
        <input
          type="range"
          min={1}
          max={20}
          value={value.debounceMs}
          onChange={(e) => set({ ...value, debounceMs: +e.target.value })}
        />{' '}
        {value.debounceMs}
      </label>
      <label>
        {t('Сон, мин', 'Sleep, min')}{' '}
        <select
          className="input"
          value={value.sleepMinutes}
          onChange={(e) => set({ ...value, sleepMinutes: +e.target.value })}
        >
          {SLEEP_MINUTES.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.wakeOnClick}
          onChange={(e) => set({ ...value, wakeOnClick: e.target.checked })}
        />{' '}
        {t('Пробуждать нажатием', 'Wake on click')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.scrollInverted}
          onChange={(e) => set({ ...value, scrollInverted: e.target.checked })}
        />{' '}
        {t('Обратная прокрутка', 'Invert scroll')}
      </label>
      <button className="btn btn-primary self-start" onClick={() => void act({ type: 'yjx', config: value })}>
        {t('Записать и проверить', 'Write and verify')}
      </button>
      <p className="text-sm text-muted">
        {t(
          'У мыши отдельные параметры USB и 2,4 ГГц. Изменения относятся к текущему подключению.',
          'USB and 2.4 GHz have separate settings. Changes apply to the current connection.',
        )}
      </p>
    </section>
  );
}
