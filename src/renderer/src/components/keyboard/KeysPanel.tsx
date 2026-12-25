import { resetAllBindings } from '../../apply';
import { KnobPanel } from './KnobPanel';
import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { modelById } from '@shared/models';
import type { KeyAction } from '@shared/types';
import { activeProfile, useStore, useT } from '../../store';
import { Card, Segmented } from '../ui';
import { KeyboardView } from './KeyboardView';
import { ActionPicker, describeAction } from '../ActionPicker';

export const KeysPanel = ({ modelId }: { modelId: string }) => {
  const t = useT();
  const ru=useStore(s=>s.prefs.language==='ru');
  const resetting=useStore(s=>s.busy[modelId+':resetBindings']);
  const online=useStore(s=>!!s.deviceFor(modelId));
  const isF75 = modelId === 'f75';
  const [banks, setBanks] = useState<{code:number;base:string;fn:string;color:number[]}[]>([]);
  const [reading, setReading] = useState(false);
  const readBanks = async () => {
    setReading(true);
    try { setBanks(await useStore.getState().call<typeof banks>(modelId, 'readBanks')); }
    catch { setBanks([]); } finally { setReading(false); }
  };
  const reset=async()=>{
    if (!isF75) return;
    const prompt = isF75
      ? (ru ? 'Восстановить назначения клавиш, изменённые Swordry с момента подключения?' : 'Restore bindings changed by Swordry since this keyboard was connected?')
      : (ru ? 'Сбросить назначения всех клавиш, Fn, макросов и колёсика во всех профилях этой клавиатуры и записать заводские назначения в память?' : 'Reset all key, Fn, macro and knob bindings in every profile and write factory assignments to the keyboard?');
    if(!window.confirm(prompt))return;
    try{
       const result=await resetAllBindings(modelId);
       useStore.getState().toast(result==='verified'?(ru?'Бинды сброшены и проверены чтением':'Bindings reset and verified'):(ru?'Сброс записан. Чтение раскладки этой прошивкой не поддерживается. Проверьте клавиши.':'Reset sent. This firmware cannot read keymaps; test the keys.'),'ok');
    }catch{useStore.getState().toast(ru?'Не удалось подтвердить сброс':'Reset could not be confirmed','error');}
  };
  useEffect(()=>{
    const onShortcut=(e:KeyboardEvent)=>{
      if(e.code==='F9'&&e.ctrlKey&&e.shiftKey&&!e.altKey&&!e.repeat&&online&&!resetting&&!(e.target instanceof Element&&e.target.closest('input,textarea,select'))){
        e.preventDefault();void reset();
      }
    };
    window.addEventListener('keydown',onShortcut,true);
    return ()=>window.removeEventListener('keydown',onShortcut,true);
  },[modelId,isF75,online,resetting,ru]);
  const model = modelById(modelId)!;
  const profile = useStore((s) => activeProfile(s, modelId));
  const macros = useStore((s) => s.settings[modelId]?.macros ?? []);
  const update = useStore((s) => s.updateProfile);
  const [layer, setLayer] = useState<'base' | 'fn'>('base');
  const [sel, setSel] = useState<number | null>(null);
  const [knobSelected, showKnob] = useState(false);
  const openKnob = modelId === 's75pro' && layer === 'base' ? () => { setSel(null); showKnob(true); } : undefined;
  const kb = profile?.keyboard;
  if (!kb) return null;
  const map = layer === 'fn' ? kb.fnKeymap : kb.keymap;
  const keyDef = model.layout?.find((k) => k.code === sel);

  const labels = Object.fromEntries(Object.entries(map).map(([code, a]) => [code, shortLabel(a as KeyAction)]));
  const colors = Object.fromEntries(Object.keys(map).filter((c) => (map as Record<string, KeyAction>)[c].type !== 'default').map((c) => [c, [96, 205, 255] as [number, number, number]]));

  const setAction = (a: KeyAction): void => {
    if (sel === null || resetting) return;
    update(modelId, (p) => {
      if (!p.keyboard) return;
      const m = layer === 'fn' ? p.keyboard.fnKeymap : p.keyboard.keymap;
      if (a.type === 'default') delete m[sel]; else m[sel] = a;
    }, layer === 'fn' ? 'fnKeymap' : 'keymap');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-5">
      <Card
        title={layer === 'fn' ? t('fnLayer') : t('baseLayer')}
        right={
          <div className="flex items-center gap-2">
            {model.features.fnLayer && <Segmented value={layer} onChange={(v) => { setLayer(v); setSel(null); showKnob(false); }} options={[{ value: 'base', label: t('baseLayer') }, { value: 'fn', label: t('fnLayer') }]} />}
            <button disabled={resetting} className="btn btn-sm" onClick={() => update(modelId, (p) => { if (p.keyboard) { if (layer === 'fn') p.keyboard.fnKeymap = {}; else p.keyboard.keymap = {}; } }, layer === 'fn' ? 'fnKeymap' : 'keymap')}><RotateCcw size={14} />{t('reset')}</button>
          </div>
        }
      >
        {isF75 && <div className="flex items-center flex-wrap gap-2 mb-3">
          <button className="btn btn-sm" disabled={reading || !online} onClick={readBanks}>{reading ? '…' : (ru?'Считать слои и RGB':'Read layers and RGB')}</button>
          {banks.length > 0 && <span className="text-sm">{ru?'Снимок USB':'USB snapshot'} · {banks.length}</span>}
          {banks.filter(row => row.code === sel).map(row => <code key={row.code}>{layer} · {row[layer]} · RGB {row.color.join(', ')}</code>)}
        </div>}
        <KeyboardView key={layer} modelId={modelId} layer={layer} keys={model.layout ?? []} colors={colors} labels={labels} selected={sel !== null ? new Set([sel]) : undefined} onKey={(c) => { showKnob(false); setSel(c); }} onKnob={openKnob} knobSelected={knobSelected} />
        <div className="flex items-center gap-3 mt-3">
          {openKnob && <button className="btn btn-sm" aria-pressed={knobSelected} onClick={openKnob}>Колёсико</button>}
          <button type="button" className="btn btn-sm" title="Ctrl+Shift+F9" disabled={!isF75||!online||resetting} onClick={()=>void reset()}><RotateCcw size={14}/>{isF75 ? (ru ? 'Восстановить назначения' : 'Restore bindings') : (ru?'Сбросить все бинды':'Reset all bindings')}</button>
          <span className="text-xs text-muted">{t('pickKeys')}</span>
        </div>
      </Card>
      {knobSelected ? <KnobPanel macros={macros}/> : <Card title={keyDef ? `${keyDef.name} → ${describeAction(map[keyDef.code], macros, t as never)}` : t('assign')}>
        {keyDef ? (
          <ActionPicker key={`${layer}:${keyDef.code}`} value={map[keyDef.code]} onChange={setAction} macros={macros} kinds={['default', 'key', 'shortcut', 'mouse', 'media', 'macro', 'disable']} />
        ) : (
          <div className="text-sm text-muted">{t('pickKeys')}</div>
        )}
      </Card>}
    </div>
  );
};

function shortLabel(a: KeyAction): string {
  switch (a.type) {
    case 'disable': return '✕';
    case 'key': return '⌨';
    case 'mouse': return '🖱';
    case 'media': return '♪';
    case 'macro': return `M${a.index + 1}`;
    default: return '';
  }
}
