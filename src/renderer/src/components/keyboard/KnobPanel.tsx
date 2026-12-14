import { useState } from 'react';
import { Mouse, RotateCcw, RotateCw } from 'lucide-react';
import { KNOB_LABELS, type KnobGesture } from '@shared/knob';
import type { KeyAction, Macro } from '@shared/types';
import { useStore, useT } from '../../store';
import { ActionPicker, describeAction } from '../ActionPicker';
import { Card } from '../ui';

const choices = [
  { id: 'press', icon: Mouse, stock: 'Выключение звука' },
  { id: 'left', icon: RotateCcw, stock: 'Тише' },
  { id: 'right', icon: RotateCw, stock: 'Громче' },
] as const;

export function KnobPanel({macros}: {macros: Macro[]}) {
  const [gesture, setGesture] = useState<KnobGesture>('press');
  const bindings = useStore(s => s.prefs.knob);
  const save = useStore(s => s.setPrefs);
  const t = useT();
  const update = (action: KeyAction) => {
    if (action.type === 'macro' && !macros.length) return;
    const updated = {...useStore.getState().prefs.knob};
    if (action.type === 'default') delete updated[gesture];
    else updated[gesture] = action;
    void save({knob: updated});
  };

  return <Card title="Колёсико">
    <div className="flex flex-col gap-1 mb-4">
      {choices.map(({id, icon: Icon, stock}) => <button key={id} type="button" className="btn justify-start"
        aria-pressed={gesture === id} onClick={() => setGesture(id)}>
        <Icon size={16} aria-hidden="true"/>
        <span className="flex-1 text-left">{KNOB_LABELS[id]}</span>
        <span className="text-xs text-muted">
          {bindings?.[id]?.type && bindings[id].type !== 'default' ? describeAction(bindings[id], macros, t as never) : stock}
        </span>
      </button>)}
    </div>
    <ActionPicker key={gesture} value={bindings?.[gesture]} onChange={update} macros={macros}
      kinds={['default','media','key','shortcut','mouse','macro','disable']}
      macroModes={['Play once','Repeat N times']} showIcons />
    <p className="text-xs text-muted mt-4">
      Назначения действуют по USB и 2,4 ГГц, пока Aula Sword работает, в том числе в трее. Отключи те же привязки в Media AHK.
    </p>
  </Card>;
}
