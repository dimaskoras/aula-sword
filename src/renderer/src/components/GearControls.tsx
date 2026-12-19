import { useState } from 'react';
import { useStore } from '../store';
import type { Gear, GearAction, MixRow } from '@shared/gear';
import { ChevronRight, Headphones, Keyboard, Mouse } from 'lucide-react';

export const photos = import.meta.glob('../assets/gear/*', { eager: true, import: 'default' }) as Record<
  string,
  string
>;
export function GearLink({ d, small = false }: { d: Gear; small?: boolean }) {
  const active = useStore((s) => s.page === 'gear' && s.selectedGear === d.id);
  const ru = useStore((s) => s.prefs.language === 'ru');
  const src = photos['../assets/gear/' + d.photo + '.png'] ?? photos['../assets/gear/' + d.photo + '.jpg'] ?? photos['../assets/gear/' + d.photo + '.webp'];
  const Icon = d.kind==='keyboard'||d.driver==='rk84' ? Keyboard : d.kind==='mouse'||['aj','g403','yjx'].includes(d.driver)? Mouse : Headphones;
  return (
    <button
      type="button"
      className={
        'flex items-center text-left w-full ' + (small ? 'gap-3 p-2.5 rounded-2xl' : 'panel p-5 gap-5 mb-4')
      }
      aria-current={active ? 'page' : undefined}
      style={
        small && active
          ? { background: 'var(--color-panel-2)', boxShadow: 'inset 0 0 0 1px var(--color-line-2)' }
          : undefined
      }
      onClick={() => useStore.setState({ page: 'gear', selectedGear: d.id })}
    >
      {src ? (
        <img
          alt=""
          src={src}
          className={'object-contain shrink-0 ' + (small ? 'w-12 h-12' : 'w-32 h-24')}
          draggable={false}
        />
      ) : (
        <Icon size={42} />
      )}
      <span className="flex-1 min-w-0">
        <span className="block text-xs text-muted">{d.name.split(' ')[0]}</span>
        <span className={'block font-semibold truncate ' + (small ? '' : 'text-lg')}>
          {d.nickname || d.name.slice(d.name.indexOf(' ') + 1)}
        </span>
        <span className="block text-xs mt-1" style={{ color: 'var(--color-ok)' }}>
          {d.link}
          {d.battery != null
            ? ' · ' +
              (d.driver === 'g435' ? '≈ ' : '') +
              d.battery +
              '%' +
              (d.measured && !small ? ' · ' + d.measured : '')
            : ''}
        </span>
      </span>
      {!small && (
        <span className="btn btn-sm">
          {ru ? 'Настройки' : 'Settings'}
          <ChevronRight size={14} />
        </span>
      )}
    </button>
  );
}

export function HeadsetButtons({ ru }: { ru: boolean }) {
  const rows = ru
    ? [
        [
          'Питание',
          'Нажать один раз для проверки заряда. Зелёный — выше 30%, красный — 15–30%, мигание — ниже 15%.',
        ],
        [
          'Микрофон',
          'Короткое нажатие отключает или включает микрофон на гарнитуре. Windows не считывает это состояние.',
        ],
        ['Микрофон × 2', 'Включить или выключить звук своего голоса в наушниках.'],
        [
          'Микрофон и + / −',
          'Короткое нажатие меняет громкость своего голоса. Удержание 3 секунды меняет предел громкости на 100 / 85 дБ.',
        ],
        ['Микрофон · 3 секунды', 'Сменить режим. Голубой индикатор означает LIGHTSPEED, синий — Bluetooth.'],
        ['+ / −', 'Изменить громкость выхода Windows. Для отдельных программ откройте «Микшер».'],
      ]
    : [
        ['Power', 'Press once to check the battery. Green above 30%, red at 15–30%, flashing red below 15%.'],
        ['Mute', 'Toggle hardware microphone mute. Windows does not report this state.'],
        ['Mute × 2', 'Toggle sidetone.'],
        ['Mute and + / −', 'Tap to adjust sidetone. Hold 3 seconds to set the 100 / 85 dB limit.'],
        ['Mute · 3 seconds', 'Switch between LIGHTSPEED (cyan) and Bluetooth (blue).'],
        ['+ / −', 'Adjust the Windows endpoint. Use Mixer for individual apps.'],
      ];
  return (
    <section>
      <h2 className="h2">{ru ? 'Кнопки G435' : 'G435 buttons'}</h2>
      <p className="text-muted text-sm mt-2">
        {ru
          ? 'Комбинации заданы прошивкой. Переназначение недоступно.'
          : 'Firmware shortcuts cannot be reassigned.'}
      </p>
      <dl>
        {rows.map(([key, text]) => (
          <div
            key={key}
            className="grid gap-4 py-4"
            style={{ gridTemplateColumns: 'minmax(140px, 30%) 1fr', borderBottom: '1px solid var(--color-line)' }}
          >
            <dt className="font-semibold">{key}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function SessionMixer({
  rows,
  act,
  ru,
}: {
  rows: MixRow[] | null;
  act: (a: GearAction) => Promise<void>;
  ru: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="h2">{ru ? 'Программы на выходе G435' : 'Apps playing through G435'}</h2>
      <p className="text-muted">
        {ru
          ? 'Здесь можно сделать игру тише, не меняя громкость Windows или голосового чата. Кнопки гарнитуры по-прежнему меняют общий уровень выхода.'
          : 'Change game and chat levels separately. The headset buttons still change the Windows output volume.'}
      </p>
      <button className="btn self-start" onClick={() => void act({ type: 'mix', pid: 0, value: -1 })}>
        {ru ? 'Обновить список' : 'Refresh apps'}
      </button>
      {rows?.length === 0 && (
        <p>{ru ? 'Запустите воспроизведение через G435.' : 'Start playback through G435.'}</p>
      )}
      {rows?.map((row) => (
        <MixSlider key={row.pid + '-' + row.level} row={row} act={act} ru={ru} />
      ))}
    </div>
  );
}
function MixSlider({ row, act, ru }: { row: MixRow; act: (a: GearAction) => Promise<void>; ru: boolean }) {
  const [value, set] = useState(row.level);
  return (
    <div className="flex items-center gap-4">
      <label className="flex flex-1 items-center gap-4">
        <span className="w-36 truncate">{row.name}</span>
        <input
          className="flex-1"
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(e) => set(+e.target.value)}
        />
        <output className="tabular-nums w-12">{value}%</output>
      </label>
      <button className="btn btn-sm" onClick={() => void act({ type: 'mix', pid: row.pid, value })}>
        {ru ? 'Применить' : 'Apply'}
      </button>
    </div>
  );
}
