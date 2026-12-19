import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronUp, ChevronDown, Minus, Plus } from 'lucide-react';

export function StepperField({
  value,
  min,
  max,
  step,
  onChange,
  label,
  large = false,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  large?: boolean;
}) {
  const ref = useRef(value),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    ref.current = value;
    setDraft(String(value));
  }, [value]);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const normalize = (n: number) => Math.min(max, Math.max(min, min + Math.round((n - min) / step) * step));
  const change = (n: number) => {
    const v = normalize(n);
    ref.current = v;
    setDraft(String(v));
    onChange(v);
  };
  const repeat = (delta: number, fast: boolean) => {
    stop();
    const f = () => change(ref.current + delta * step * (fast ? 10 : 1));
    f();
    const tick = () => {
      f();
      timer.current = setTimeout(tick, 85);
    };
    timer.current = setTimeout(tick, 400);
  };
  const arrow = (direction: number, small = false) => (
    <button
      type="button"
      className={'btn ' + (small ? 'btn-sm' : 'btn-icon')}
      aria-label={label + (direction > 0 ? ' +' : ' −')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        repeat(direction, e.shiftKey);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onClick={(e) => {
        if (e.detail === 0) change(ref.current + direction * step * (e.shiftKey ? 10 : 1));
      }}
    >
      {small ? (
        direction > 0 ? (
          <ChevronUp size={13} />
        ) : (
          <ChevronDown size={13} />
        )
      ) : direction > 0 ? (
        <Plus size={16} />
      ) : (
        <Minus size={16} />
      )}
    </button>
  );
  return (
    <div className="flex items-center gap-2 min-w-0">
      {large && arrow(-1)}
      <input
        aria-label={label}
        inputMode="numeric"
        className={'input text-center tabular-nums min-w-0 ' + (large ? 'text-4xl font-semibold w-40' : 'w-20')}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const n = Number(draft);
          if (draft.trim() && Number.isFinite(n)) change(n);
          else setDraft(String(value));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            change(ref.current + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1));
          }
        }}
      />
      {large && arrow(1)}
      <div className="flex flex-col gap-0.5">
        {arrow(1, true)}
        {arrow(-1, true)}
      </div>
    </div>
  );
}
export function PeripheralSegmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          type="button"
          className={'btn btn-sm ' + (o.value === value ? 'btn-primary' : '')}
          key={o.value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function StageCard({
  number,
  active,
  enabled,
  onSelect,
  onToggle,
  children,
}: {
  number: number;
  active: boolean;
  enabled: boolean;
  onSelect: () => void;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="panel p-3 flex flex-col gap-2"
      style={active ? { borderColor: 'var(--color-accent)' } : undefined}
    >
      <div className="flex items-center justify-between">
        <button type="button" className="btn btn-ghost btn-sm" aria-pressed={active} onClick={onSelect}>
          {number}
          {active ? ' ●' : ''}
        </button>
        <input type="checkbox" aria-label={'DPI ' + number} checked={enabled} onChange={onToggle} />
      </div>
      {enabled ? children : <span className="text-sm text-muted">—</span>}
    </div>
  );
}
export function EffectCard({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={
        'panel flex flex-col items-center justify-center gap-2 p-4 ' +
        (active ? 'ring-1 ring-[var(--color-accent)]' : '')
      }
      onClick={onClick}
    >
      {icon}
      <span className="text-sm">{label}</span>
    </button>
  );
}
export function PeripheralColorPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3 items-center">
        <label className="flex gap-2 items-center">
          {label}
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        </label>
        <input
          aria-label="HEX"
          className="input w-28"
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value);
          }}
          onBlur={() => setHex(value)}
        />
      </div>
      <div className="flex gap-2 flex-wrap">
        {['#28a8ff', '#ffffff', '#ff384a', '#3adc75', '#a074ff', '#ffbf47', '#00e6d3'].map((v) => (
          <button
            key={v}
            title={v}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className="rounded-full w-7 h-7"
            style={{
              background: v,
              outline: value === v ? '2px solid var(--color-accent)' : undefined,
              outlineOffset: 2,
            }}
          />
        ))}
      </div>
    </div>
  );
}
export function StickyApplyBar({
  dirty,
  save,
  cancel,
  ru,
  device = true,
  disabled = false,
}: {
  dirty: boolean;
  save: () => void;
  cancel: () => void;
  ru: boolean;
  device?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="sticky bottom-2 z-10 panel p-3 flex flex-wrap items-center gap-3 shadow-lg">
      <span className="text-sm mr-auto" style={{ color: dirty ? 'var(--color-muted)' : 'var(--color-ok)' }}>
        {dirty ? (ru ? 'Не сохранено' : 'Unsaved') : ru ? 'Сохранено' : 'Saved'}
      </span>
      <button type="button" className="btn btn-sm" disabled={!dirty || disabled} onClick={cancel}>
        {ru ? 'Отменить изменения' : 'Discard changes'}
      </button>
      <button type="button" className="btn btn-primary btn-sm" disabled={!dirty || disabled} onClick={save}>
        {device
          ? ru
            ? 'Сохранить в память устройства'
            : 'Save onboard'
          : ru
            ? 'Сохранить профиль'
            : 'Save profile'}
      </button>
    </div>
  );
}
export function DeviceHeader({
  title,
  photo,
  profile,
  profiles,
  select,
  children,
}: {
  title: string;
  photo?: string;
  profile: number;
  profiles: string[];
  select: (i: number) => void;
  children?: ReactNode;
}) {
  return (
    <header className="flex items-center gap-3 flex-wrap">
      {photo && <img src={photo} alt="" className="w-12 h-12 object-contain" />}
      <h1 className="text-xl font-semibold mr-auto">{title}</h1>
      <select aria-label="Profile" className="input" value={profile} onChange={(e) => select(+e.target.value)}>
        {profiles.map((p, i) => (
          <option key={i} value={i}>
            {p}
          </option>
        ))}
      </select>
      {children}
    </header>
  );
}
