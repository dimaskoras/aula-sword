import { useEffect, useRef, useState } from 'react';
import type { MouseProfile, GearAction } from '@shared/gear';
import { StepperField, PeripheralSegmented, StageCard, StickyApplyBar } from './PeripheralUI';
import { RefreshCw } from 'lucide-react';

export const keyNames: Record<number, string> = Object.fromEntries([
  ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890', (v, i) => [i + 4, v]),
  ...[
    'Enter',
    'Esc',
    'Backspace',
    'Tab',
    'Space',
    '-',
    '=',
    '[',
    ']',
    '\\',
    '#',
    ';',
    "'",
    '`',
    ',',
    '.',
    '/',
    'Caps Lock',
  ].map((v, i) => [i + 40, v]),
  ...Array.from({ length: 12 }, (_, i) => [58 + i, 'F' + (i + 1)]),
  ...['Insert', 'Home', 'Page Up', 'Delete', 'End', 'Page Down', '→', '←', '↓', '↑'].map((v, i) => [73 + i, v]),
]);
export function HeroProfile({
  p,
  baseline,
  set,
  tab,
  ru,
  act,
}: {
  p: MouseProfile | null;
  baseline: MouseProfile | null;
  set: (p: MouseProfile) => void;
  tab: string;
  ru: boolean;
  act: (a: GearAction) => Promise<void>;
}) {
  const t = (r: string, en: string) => (ru ? r : en);
  const [button, choose] = useState(3),
    [stage, select] = useState(0),
    [mods, modify] = useState(0),
    [key, pick] = useState(4);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const live = (a: GearAction) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void act(a), 300);
  };
  const read = (
    <button className="btn btn-sm" onClick={() => void act({ type: 'profile' })}>
      <RefreshCw size={14} />
      {t('Прочитать из мыши', 'Read from mouse')}
    </button>
  );
  if (!p) return read;
  const rates = [1, 2, 4, 8].filter((n) => p.mask & (1 << (n - 1)));
  const names = ru
    ? ['Левая', 'Правая', 'Колесо', 'Назад', 'Вперёд', 'DPI']
    : ['Left', 'Right', 'Wheel', 'Back', 'Forward', 'DPI'];
  const defaults = [0x80010001, 0x80010002, 0x80010004, 0x80010008, 0x80010010, 0x90050000];
  const actions: Record<number, string> = {
    2147483648: t('Отключить', 'Disabled'),
    [defaults[0]]: names[0],
    [defaults[1]]: names[1],
    [defaults[2]]: names[2],
    [defaults[3]]: names[3],
    [defaults[4]]: names[4],
    [0x90030000]: 'DPI +',
    [0x90040000]: 'DPI −',
    [0x90050000]: t('Цикл DPI', 'DPI cycle'),
    [0x90060000]: t('Основной DPI', 'Default DPI'),
    [0x90070000]: 'DPI Shift',
    [0x800300e2]: t('Без звука', 'Mute'),
    [0x800300e9]: t('Громче', 'Volume up'),
    [0x800300ea]: t('Тише', 'Volume down'),
    [0x800300cd]: t('Пуск / пауза', 'Play / pause'),
    [0x800300b5]: t('Следующий трек', 'Next track'),
    [0x800300b6]: t('Предыдущий трек', 'Previous track'),
  };
  const describe = (n: number) =>
    actions[n] ??
    (n >>> 16 === 0x8002
      ? [
          ...['Ctrl', 'Shift', 'Alt', 'Win'].filter((_, i) => n & (256 << i)),
          keyNames[n & 255] ?? String(n & 255),
        ].join(' + ')
      : '0x' + n.toString(16));
  const bind = (v: number) => set({ ...p, buttons: p.buttons.map((n, i) => (i === button ? v : n)) });
  const total = p.stages.filter(Boolean).length,
    active = Math.min(stage, total - 1);
  const range = { min: 100, max: 25600, step: 50 };
  const setStage = (index: number, value: number) =>
    set({ ...p, stages: p.stages.map((n, i) => (i === index ? value : n)) });
  const liveDpi = (value: number) => {
    set({ ...p, current: value });
    live({ type: 'dpi', value });
  };
  const add = () => {
    if (total >= 5) return;
    const next = [...p.stages];
    next[total] = Math.min(25600, Math.max(800, next[total - 1]));
    set({ ...p, stages: next });
    select(total);
  };
  const remove = (index: number) => {
    if (total <= 1) return;
    const next = p.stages.filter((_, i) => i !== index);
    next.push(0);
    set({ ...p, stages: next, main: Math.min(p.main, total - 2), shift: Math.min(p.shift, total - 2) });
    select(Math.min(active, total - 2));
  };
  const dirty = !!baseline && JSON.stringify(p) !== JSON.stringify(baseline);
  const save = () => {
    if (timer.current) clearTimeout(timer.current);
    void act({ type: 'profile', save: p });
  };
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    if (baseline) {
      set(baseline);
      void (async () => {
        await act({ type: 'dpi', value: baseline.current });
        await act({ type: 'rate', value: baseline.interval });
        await act({ type: 'profile' });
      })();
    }
  };
  const points = [100, 400, 800, 1600, 3200, 6400, 12800, 25600];
  const scale = (value: number) => Math.log(Math.max(range.min, value) / range.min) / Math.log(range.max / range.min);
  const shiftEnabled = p.buttons.includes(0x90070000);
  return (
    <div className="flex flex-col gap-5 min-w-0 pb-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h2">
          {tab === 'dpi' ? t('Чувствительность', 'Sensitivity') : t('Назначения кнопок', 'Button assignments')}
        </h2>
        {read}
      </header>
      {tab === 'dpi' ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="panel p-4 min-w-0">
              <p className="text-sm text-muted">DPI</p>
              <StepperField large label="DPI" value={p.current} {...range} onChange={liveDpi} />
            </div>
            <div className="panel p-4 flex flex-col gap-2 min-w-0">
              <p className="text-sm text-muted">{t('Частота опроса', 'Polling rate')}</p>
              <PeripheralSegmented
                label="Hz"
                value={p.interval}
                options={rates.map((n) => ({ value: n, label: 1000 / n + ' Hz' }))}
                onChange={(n) => {
                  set({ ...p, rate: n, interval: n });
                  live({ type: 'rate', value: n });
                }}
              />
            </div>
          </div>
          <div className="flex justify-between items-center">
            <h3 className="font-semibold">{t('Ступени DPI', 'DPI stages')}</h3>
            <div className="flex gap-2">
              <button className="btn btn-sm" disabled={total >= 5} onClick={add}>
                + DPI
              </button>
              <button className="btn btn-sm" disabled={total <= 1} onClick={() => remove(total - 1)}>
                − DPI
              </button>
            </div>
          </div>
          <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,160px),1fr))' }}>
            {p.stages.map((n, i) => (
              <StageCard
                key={i}
                number={i + 1}
                enabled={n > 0}
                active={active === i}
                onSelect={() => n && select(i)}
                onToggle={() => (n ? remove(i) : add())}
              >
                <StepperField label={'DPI ' + (i + 1)} value={n} {...range} onChange={(v) => setStage(i, v)} />
              </StageCard>
            ))}
          </div>
          <div className="panel p-4">
            <div className="flex justify-between">
              <span>
                {t('Ступень', 'Stage')} {active + 1}
              </span>
              <strong>{p.stages[active]} DPI</strong>
            </div>
            <input
              aria-label="DPI scale"
              type="range"
              min={0}
              max={1000}
              value={scale(p.stages[active]) * 1000}
              step="any"
              onChange={(e) =>
                setStage(
                  active,
                  Math.max(
                    100,
                    Math.min(25600, Math.round((100 * Math.pow(256, +e.target.value / 1000)) / 50) * 50),
                  ),
                )
              }
              className="w-full"
            />
            <div className="relative h-12 mx-[9px]">
              {points.slice(1).map((n, i) => (
                <button type="button" className="absolute text-xs text-muted tabular-nums hover:text-accent-2" key={n}
                  style={{ left: `${scale(n) * 100}%`, top: i % 2 ? 24 : 4, transform: 'translateX(-50%)' }}
                  onClick={() => setStage(active, n)}>{n}</button>
              ))}
            </div>
            <button
              className="btn btn-sm mt-4"
              onClick={() => {
                set({ ...p, main: active, current: p.stages[active] });
                live({ type: 'dpi', value: p.stages[active] });
              }}
            >
              {t('Сделать основной', 'Set default')}
            </button>
          </div>
          <div className="panel p-4">
            <h3 className="font-semibold">DPI Shift</h3>
            <p className="text-sm text-muted">
              {t('На время удержания назначенной кнопки', 'While holding the assigned button')}
            </p>
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm">{t('Включить на DPI-кнопке', 'Enable on DPI button')}</span>
              <button type="button" className="switch" role="switch" aria-label="DPI Shift" data-on={shiftEnabled} aria-checked={shiftEnabled}
                onClick={() => set({ ...p, buttons: p.buttons.map((n, i) => i === 5 && !shiftEnabled ? 0x90070000 : shiftEnabled && n === 0x90070000 ? defaults[i] : n) })} />
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-2">
              <select className="input" value={p.shift} onChange={(e) => set({ ...p, shift: +e.target.value })}>
                {p.stages.slice(0, total).map((_, i) => (
                  <option key={i} value={i}>
                    {t('Ступень', 'Stage')} {i + 1}
                  </option>
                ))}
              </select>
              <StepperField
                label="DPI Shift"
                value={p.stages[p.shift]}
                {...range}
                onChange={(v) => setStage(p.shift, v)}
              />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid md:grid-cols-[1fr_1fr] gap-5">
            <div className="panel p-4 relative h-60 w-full flex justify-center">
              <img
                src={new URL('../assets/gear/g403.png', import.meta.url).href}
                alt=""
                className="h-full object-contain"
              />
              {[
                [34, 16],
                [66, 16],
                [50, 32],
                [17, 45],
                [17, 65],
                [50, 57],
              ].map(([x, y], i) => (
                <button
                  key={i}
                  aria-label={names[i]}
                  className={'absolute btn btn-sm ' + (button === i ? 'btn-primary' : '')}
                  style={{ left: x + '%', top: y + '%', transform: 'translate(-50%,-50%)' }}
                  onClick={() => choose(i)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {names.map((n, i) => (
                <button
                  key={n}
                  className={'btn justify-between ' + (i === button ? 'btn-primary' : '')}
                  onClick={() => choose(i)}
                >
                  <span>
                    {i + 1} · {n}
                  </span>
                  <strong>{describe(p.buttons[i])}</strong>
                </button>
              ))}
            </div>
          </div>
          <label>
            {t('Действие', 'Action')} · {names[button]}{' '}
            <select className="input" value={p.buttons[button]} onChange={(e) => bind(+e.target.value)}>
              {!actions[p.buttons[button]] && (
                <option value={p.buttons[button]}>{describe(p.buttons[button])}</option>
              )}
              {Object.entries(actions).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-3 flex-wrap items-center">
            {['Ctrl', 'Shift', 'Alt', 'Win'].map((m, i) => (
              <label key={m}>
                <input type="checkbox" checked={!!(mods & (1 << i))} onChange={() => modify(mods ^ (1 << i))} />{' '}
                {m}
              </label>
            ))}
            <select className="input" aria-label="Key" value={key} onChange={(e) => pick(+e.target.value)}>
              {Object.entries(keyNames).map(([n, k]) => (
                <option key={n} value={n}>
                  {k}
                </option>
              ))}
            </select>
            <button className="btn" onClick={() => bind(0x80020000 + mods * 256 + key)}>
              {t('Назначить сочетание', 'Assign shortcut')}
            </button>
            <button
              className="btn"
              onClick={() => {
                if (window.confirm(t('Сбросить назначения мыши?', 'Reset mouse assignments?')))
                  set({ ...p, buttons: defaults });
              }}
            >
              {t('Заводские назначения', 'Factory assignments')}
            </button>
          </div>
        </>
      )}
      <StickyApplyBar
        dirty={dirty}
        save={save}
        cancel={cancel}
        ru={ru}
        disabled={!p.buttons.includes(0x80010001)}
      />
      <p className="text-sm text-muted">
        {t(
          'Ступени и назначения будут записаны в память при сохранении; DPI и частота меняются сразу.',
          'Stages and bindings are written when saved; DPI and polling apply immediately.',
        )}
      </p>
    </div>
  );
}
