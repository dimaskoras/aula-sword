import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { modelById } from '@shared/models';
import layout from '@shared/models/s75pro.layout.json';
import { hidFromDomCode } from '@shared/keycodes';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import type { KeyAction } from '@shared/types';
import { activeProfile, useStore, useT } from '../../store';
import { useEffectPreview } from '../../effects';
import { ActionPicker } from '../ActionPicker';
import { ColorField } from '../ui';
import { FlatBoard, type Props, type RGB } from './KeyboardView';
import { useDisplay } from './useDisplay';
import { imageFor } from '../../assets';
import { groups } from './groups';

const Model = lazy(() => import('./Model'));
export function Studio({ modelId, keys, layer, colors, selected, brush, setBrush, onKey, onKnob, knobSelected }: Props) {
  const [three, setThree] = useState(false);
  const [failed, setFailed] = useState(false);
  const [folded,fold]=useState(false);
  const ru=useStore(s=>s.prefs.language==='ru');
  const [selection, select] = useState(selected ?? new Set<number>());
  const [pressed, press] = useState(new Set<number>());
  const lighting = !!setBrush && modelById(modelId)!.features.perkey;
  const [camera, aim] = useState({ pose: 1 });
  const first = useRef<number | null>(null);
  const t = useT();
  const model = modelById(modelId)!;
  const photo = model.topImage
    ? { src: imageFor(model.topImage.id), width: model.topImage.width, height: model.topImage.height }
    : undefined;
  const parts = modelId === 's75pro' ? layout : undefined;
  const screen = useDisplay(modelId, three ? model.screen : undefined);
  const profile = useStore((s) => activeProfile(s, modelId))!;
  const macros = useStore((s) => s.settings[modelId].macros);
  const update = useStore((s) => s.updateProfile);
  const kb = profile.keyboard!;
  const mapName = layer === 'fn' ? 'fnKeymap' : 'keymap';
  const map = kb[mapName];
  const effect = useEffectPreview(layer || !colors ? kb.lighting : undefined, keys, kb.perKey, modelId==='r75'?'r75':model.protocol==='qk75');
  const leds = kb.lighting.mode === USER_LIGHT_MODE ? kb.perKey : layer || !colors ? effect : colors;
  const paint = brush ?? [96, 205, 255];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;
      const code = hidFromDomCode(e.code);
      if (e.key === 'Escape' && e.type === 'keydown') {
        e.preventDefault();
        e.stopImmediatePropagation();

        select(new Set());
        setThree(false);
        return;
      }
      if (!code || e.repeat) return;
      if(/^F(?:[1-9]|1[0-2])$/.test(e.code) && !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))){
        // Keep Chromium F-key navigation from taking focus away from the board.
        e.preventDefault();
      }
      press((prev) => {
        const next = new Set(prev);
        if (e.type === 'keydown') next.add(code);
        else next.delete(code);
        return next;
      });
    };
    const clear = () => press(new Set());
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', clear);
    };
  }, []);
  const assign = (action: KeyAction) =>
    update(
      modelId,
      (p) => {
        const target = p.keyboard![mapName];
        for (const code of selection) {
          if (action.type === 'default') delete target[code];
          else target[code] = action;
        }
      },
      mapName,
    );
  const color = (codes: Iterable<number>, rgb: RGB | null) => {
    const targets = [...codes];
    if (!lighting || !targets.length) return;
    if (rgb) {
      const state = useStore.getState();
      const settings = state.settings[modelId];
      if (settings.keyAnimation?.enabled) state.setKeyAnimation(modelId, { ...settings.keyAnimation, enabled: false });
      if (settings.music?.enabled) state.setMusic(modelId, { ...settings.music, enabled: false });
    }
    update(
      modelId,
      (p) => {
        const board = p.keyboard!;
        if (rgb) board.lighting.mode = USER_LIGHT_MODE;
        for (const code of targets) {
          if (rgb) board.perKey[code] = rgb;
          else delete board.perKey[code];
        }
      },
      'perKey',
    );
  };
  const hit = (code: number, drag: boolean, add: boolean) => {
    if (!drag) {
      first.current = code;
      if (layer && !add) onKey?.(code, false, false);
      select((prev) => new Set(add ? [...prev, code] : [code]));
    } else if (lighting) {
      color(first.current === null ? [code] : [first.current, code], paint);
      first.current = null;
      select((prev) => new Set([...prev, code]));
    }
  };
  const single = selection.size === 1 ? [...selection][0] : undefined;
  const actions = [...selection].map((code) => map[code]);
  const common = actions.every((a) => JSON.stringify(a) === JSON.stringify(actions[0])) ? actions[0] : undefined;
  const selectKnob = onKnob ? () => { select(new Set()); onKnob(); } : undefined;
  const board = { onKnob: selectKnob, knobSelected, barMode: kb.barMode, photo, modelId, keys, colors: leds, pressed, selected: model.protocol==='qk75'?selected:selection, onKey: layer || lighting ? hit : undefined };
  return (
    <section className="studio" aria-label="Редактор клавиатуры">
      <div className="flex flex-wrap items-center gap-2">
        {(layer || colors) && <strong className="mr-3">{model.name}</strong>}
        <button className="btn btn-sm" aria-pressed={!three} onClick={() => setThree(false)}>
          2D
        </button>
        <button className="btn btn-sm" aria-pressed={three} disabled={failed} onClick={() => setThree(true)}>
          3D
        </button>
        {(layer||lighting)&&<button className="btn btn-sm" aria-expanded={!folded} onClick={()=>fold(!folded)}>
          {ru?'Инструменты':'Tools'} <span className="fold-arrow" aria-hidden="true">{folded?'▾':'▴'}</span>
        </button>}
        {failed && <span>WebGL недоступен</span>}
        {three && (
          <>
            {['Сверху', 'Под углом', 'Сбоку'].map((name, pose) => (
              <button className="btn btn-sm" key={name} onClick={() => aim({ pose })}>
                {name}
              </button>
            ))}
            <button className="btn btn-sm" title="Сброс камеры" onClick={() => aim({ pose: 1 })}>
              <RotateCcw size={14} />
            </button>
          </>
        )}
      </div>
      <div className="studio-view">
        {three ? (
          <Suspense fallback="Загрузка 3D…">
            <Model
              {...board}
              camera={camera}
              parts={parts}
              screen={screen}
              fallback={() => {
                setThree(false);
                setFailed(true);
              }}
            />
          </Suspense>
        ) : (
          <FlatBoard {...board} expanded />
        )}
      </div>
      {(layer || lighting) && <div className="tool-drawer" data-folded={folded} inert={folded}><div><div className="flex gap-2 items-center flex-wrap">
        {Object.entries(groups).map(([name, filter]) => (
          <button
            key={name}
            className="btn btn-sm"
            onClick={() => select(new Set(keys.map((k) => k.code).filter(filter)))}
          >
            {name}
          </button>
        ))}
        <span className="text-muted text-xs">
          Ctrl + клик добавляет{lighting && ' · Протягивание красит'}{three && ' · ПКМ вращает · Колесо меняет масштаб'}
        </span>
      </div>
      <section className="studio-tools mt-3">
        {lighting && <div>
          <div className="flex gap-2 items-center flex-wrap">
            <strong>{single === undefined ? 'Выбрано ' + selection.size : keys.find(k => k.code === single)?.name}</strong>
            <button className="btn btn-sm" disabled={!selection.size} onClick={() => color(selection, null)}>
              Стереть цвет
            </button>
          </div>
          <ColorField label="Цвет клавиш" value={paint} onChange={rgb => {
            setBrush?.(rgb);
            color(selection, rgb);
          }} />
          <span className="text-muted text-xs">{selection.size ? 'Цвет применяется сразу.' : 'Выберите клавиши или протяните по ним кистью.'}</span>
        </div>}
        {(layer && selection.size > 1) && (
          <div>
            <div className="mb-2">Назначение · {layer === 'fn' ? t('fnLayer') : t('baseLayer')}</div>
            {selection.size ? (
              <ActionPicker
                key={[...selection].join()}
                value={common}
                onChange={(a) => {
                  if (a.type !== 'macro' || macros.length) assign(a);
                }}
                macros={macros}
                kinds={['default', 'key', 'shortcut', 'mouse', 'media', 'macro', 'disable']}
              />
            ) : (
              <span className="text-muted">Выберите клавиши на модели или группу.</span>
            )}
          </div>
        )}
      </section></div></div>}
    </section>
  );
}
