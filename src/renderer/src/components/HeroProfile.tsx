import { useState } from 'react';
import type { MouseProfile, GearAction } from '@shared/gear';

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
  set,
  tab,
  ru,
  act,
}: {
  p: MouseProfile | null;
  set: (p: MouseProfile) => void;
  tab: string;
  ru: boolean;
  act: (a: GearAction) => Promise<void>;
}) {
  const t = (r: string, en: string) => (ru ? r : en);
  const [button, choose] = useState(3);
  const [mods, modify] = useState(0);
  const [key, pick] = useState(4);
  const read = (
    <button className="btn btn-sm" onClick={() => void act({ type: 'profile' })}>
      {t('Считать с мыши', 'Read from mouse')}
    </button>
  );
  if (!p) return <div>{read}</div>;
  const rates = [1, 2, 4, 8].filter((n) => p.mask & (1 << (n - 1)));
  const names = ru
    ? ['Левая', 'Правая', 'Колесо', 'Назад', 'Вперёд', 'DPI']
    : ['Left', 'Right', 'Wheel', 'Back', 'Forward', 'DPI'];
  const actions: Record<number, string> = {
    2147483648: t('Отключить', 'Disabled'),
    [0x80010001]: names[0],
    [0x80010002]: names[1],
    [0x80010004]: names[2],
    [0x80010008]: names[3],
    [0x80010010]: names[4],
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
  const total = p.stages.filter(Boolean).length;
  const save = (restore = false) => {
    if (
      window.confirm(
        restore
          ? t(
              'Вернуть предыдущую копию профиля G403 с этого ПК?',
              'Restore the previous G403 backup from this PC?',
            )
          : t(
              'Записать все изменения DPI и кнопок во встроенную память G403? Не отключайте мышь до завершения.',
              'Write all DPI and button changes to onboard memory? Keep the mouse connected.',
            ),
      )
    )
      void act(restore ? { type: 'profile', restore: true } : { type: 'profile', save: p });
  };
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="h2">
          {p.current} DPI · {1000 / p.interval} Hz
        </h2>
        {read}
      </header>
      {tab === 'dpi' ? (
        <>
          <label className="flex items-center gap-4">
            DPI
            <input
              className="flex-1"
              type="range"
              min={100}
              max={25600}
              step={50}
              value={p.current}
              onChange={(e) => set({ ...p, current: +e.target.value })}
            />
            <input
              aria-label="DPI"
              className="input w-28"
              type="number"
              min={100}
              max={25600}
              step={50}
              value={p.current}
              onChange={(e) => set({ ...p, current: +e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {[400, 800, 1200, 1600, 3200].map((n) => (
              <button key={n} className="btn btn-sm" onClick={() => set({ ...p, current: n })}>
                {n}
              </button>
            ))}
            <button className="btn btn-primary btn-sm" onClick={() => void act({ type: 'dpi', value: p.current })}>
              {t('Применить DPI', 'Apply DPI')}
            </button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <span>{t('Частота опроса', 'Polling rate')}</span>
            {rates.map((n) => (
              <button
                key={n}
                className={'btn btn-sm ' + (n === p.interval ? 'btn-primary' : '')}
                onClick={() => void act({ type: 'rate', value: n })}
              >
                {1000 / n} Hz
              </button>
            ))}
          </div>
          <h3 className="font-semibold">{t('Ступени во встроенной памяти', 'Onboard stages')}</h3>
          <div className="flex flex-wrap gap-3">
            {p.stages.map((n, i) => (
              <label key={i} className="flex flex-col gap-1 text-sm">
                DPI {i + 1}
                <input
                  type="number"
                  className="input w-28"
                  min={0}
                  step={50}
                  max={25600}
                  value={n}
                  onChange={(e) => set({ ...p, stages: p.stages.map((v, j) => (i === j ? +e.target.value : v)) })}
                />
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">
            {t(
              '100–25 600 с шагом 50. Нули в конце отключают лишние ступени.',
              '100–25,600 in steps of 50. Trailing zeros disable stages.',
            )}
          </p>
          <div className="flex flex-wrap gap-4">
            {(['main', 'shift', 'rate'] as const).map((field) => (
              <label key={field}>
                {field === 'main'
                  ? t('Основная', 'Default')
                  : field === 'shift'
                    ? 'DPI Shift'
                    : t('Частота', 'Rate')}{' '}
                <select
                  className="input"
                  value={p[field]}
                  onChange={(e) => set({ ...p, [field]: +e.target.value })}
                >
                  {field === 'rate'
                    ? rates.map((n) => (
                        <option key={n} value={n}>
                          {1000 / n} Hz
                        </option>
                      ))
                    : p.stages.slice(0, total).map((v, i) => (
                        <option key={i} value={i}>
                          {v}
                        </option>
                      ))}
                </select>
              </label>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-2 grid-cols-2 lg:grid-cols-3">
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
            <select
              className="input"
              aria-label={t('Клавиша', 'Key')}
              value={key}
              onChange={(e) => pick(+e.target.value)}
            >
              {Object.entries(keyNames).map(([n, k]) => (
                <option key={n} value={n}>
                  {k}
                </option>
              ))}
            </select>
            <button className="btn" onClick={() => bind(0x80020000 + mods * 256 + key)}>
              {t('Назначить сочетание', 'Assign shortcut')}
            </button>
          </div>
          {!p.buttons.includes(0x80010001) && (
            <p role="alert">
              {t('Оставьте хотя бы одну кнопку с левым кликом.', 'Keep at least one left click.')}
            </p>
          )}
        </>
      )}
      <footer className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={!p.buttons.includes(0x80010001)} onClick={() => save()}>
          {t('Записать профиль в мышь', 'Write mouse profile')}
        </button>
        <button className="btn" onClick={() => save(true)}>
          {t('Вернуть копию', 'Restore backup')}
        </button>
      </footer>
    </div>
  );
}
