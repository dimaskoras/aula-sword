import { useEffect, useState } from 'react';
import type { AulaLink } from '@shared/ipc';
import { useStore } from '../store';
import { Dropdown } from './ui';

export function AulaBinding({ pendingOnly = false, onPending }: { pendingOnly?: boolean; onPending?: (pending: boolean) => void }) {
  const [links, setLinks] = useState<AulaLink[]>([]);
  const prefs = useStore(s => s.prefs);
  const setPrefs = useStore(s => s.setPrefs);
  const ru = prefs.language === 'ru';
  const bindings = prefs.aulaBindings ?? {};
  useEffect(() => {
    let active = true;
    const update = async () => {
      const current = await window.sword.aulaLinks();
      if (active) setLinks(current);
    };
    void update();
    const timer = setInterval(update, 2500);
    return () => { active = false; clearInterval(timer); };
  }, []);
  useEffect(() => {
    onPending?.(links.some(link => !link.detected && !prefs.aulaBindings?.[link.key]));
  }, [links, prefs.aulaBindings, onPending]);
  return <>{links.map((link, index) => {
    const chosen = bindings[link.key];
    if (pendingOnly && (chosen || link.detected)) return null;
    const label = link.wireless ? '2.4 GHz' : 'USB';
    return <div key={link.key} className="flex items-center justify-between flex-wrap gap-3 py-2">
      <div className="flex flex-col gap-1 min-w-0 flex-1">
        <span className="text-sm">{ru ? 'Модель клавиатуры AULA' : 'AULA keyboard model'} · {label}{links.length > 1 ? ' #' + (index + 1) : ''}</span>
        <span className="text-xs text-muted break-words">{link.product || label} · {link.detected ? (ru ? 'Измените выбор только при ошибке определения.' : 'Change only if detected incorrectly.') : ru ? 'Устройство не передало модель. Выберите её по наклейке на клавиатуре.' : 'Model not reported. Select the model printed on the keyboard.'}</span>
      </div>
      <Dropdown value={chosen || 'auto'} options={[
        { value: 'auto', label: ru ? 'Автоматически' : 'Automatic' },
        { value: 'f75max', label: 'F75 Max' },
        { value: 's75pro', label: 'S75 Pro' },
        { value: 'l99', label: 'L99' },
      ]} onChange={value => {
        const next = { ...bindings };
        if (value === 'auto') delete next[link.key];
        else next[link.key] = value;
        void setPrefs({ aulaBindings: next });
      }} />
    </div>;
  })}</>;
}
