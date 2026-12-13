import { useId, useRef, useState, type PointerEvent } from 'react';
import { Pipette } from 'lucide-react';

export type RGB = [number, number, number];
const DISPLAY_CHANNELS = ['R', 'G', 'B'] as const;
const PRESETS: RGB[] = [
  [255, 255, 255], [255, 90, 31], [255, 0, 0], [255, 160, 0], [255, 230, 0],
  [0, 255, 80], [0, 220, 255], [0, 90, 255], [160, 0, 255], [255, 0, 200],
];

const cssRgb = (rgb: RGB) => 'rgb(' + rgb.join(' ') + ')';
type EyeDropperConstructor = new () => { open: () => Promise<{ sRGBHex: string }> };
const EyeDropper = (globalThis as typeof globalThis & { EyeDropper?: EyeDropperConstructor }).EyeDropper;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function toHsv(rgb: RGB, fallbackHue: number) {
  const [r, g, b] = rgb.map(n => n / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let hue = fallbackHue;
  if (delta) {
    const sector = max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
    hue = (sector * 60 + 360) % 360;
  }
  return { hue, saturation: max ? delta / max : 0, brightness: max };
}

function toRgb(hue: number, saturation: number, brightness: number): RGB {
  const channel = (offset: number) => {
    const sector = (offset + hue / 60) % 6;
    return Math.round(255 * brightness * (1 - saturation * Math.max(0, Math.min(sector, 4 - sector, 1))));
  };
  return [channel(5), channel(3), channel(1)];
}

export function RgbPicker({ value, onChange, label = 'Цвет' }: { value: RGB; onChange: (rgb: RGB) => void; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [draft, setDraft] = useState<{ index: number; text: string }>();
  const [plane, setPlane] = useState<{hue: number; saturation: number; brightness: number; rgb: string}>();
  const hsv = plane?.rgb === value.join() ? plane : toHsv(value, plane?.hue ?? 0);
  const { hue, saturation, brightness } = hsv;
  const pick = (h: number, s: number, v: number) => {
    const rgb = toRgb(h, s, v);
    setPlane({ hue: h, saturation: s, brightness: v, rgb: rgb.join() });
    if (rgb.join() !== value.join()) onChange(rgb);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    pick(hue, clamp((event.clientX - bounds.left) / bounds.width), 1 - clamp((event.clientY - bounds.top) / bounds.height));
  };
  const sampleScreen = async () => {
    if (!EyeDropper) return;
    try {
      const { sRGBHex } = await new EyeDropper().open();
      if (dialog.current?.open) {
        const color = Number.parseInt(sRGBHex.slice(1), 16);
        onChange([(color >> 16) & 255, (color >> 8) & 255, color & 255]);
      }
    } catch { /* Escape cancels sampling. */ }
  };
  const changeChannel = (index: number, text: string) => {
    if (!/^\d{0,3}$/.test(text)) return;
    setDraft({index, text});
    if (text === '') return;
    const rgb: RGB = [...value];
    rgb[index] = Math.min(255, Number(text));
    if (rgb.join() !== value.join()) onChange(rgb);
  };
  return (
    <div className="rgb-field">
      <button type="button" className="btn btn-sm" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span className="rgb-sample" style={{ backgroundColor: cssRgb(value) }} />
        <span>{label} · RGB {value.join(', ')}</span><Pipette size={14} />
      </button>
      <div className="rgb-presets" aria-label="Готовые цвета">
        {PRESETS.map(rgb => <button key={rgb.join()} type="button" className="rgb-sample"
          style={{ backgroundColor: cssRgb(rgb) }} aria-pressed={rgb.join() === value.join()}
          aria-label={'RGB ' + rgb.join(', ')} title={'RGB ' + rgb.join(', ')} onClick={() => onChange(rgb)} />)}
      </div>
      <dialog ref={dialog} className="rgb-dialog" aria-labelledby={titleId} onClose={() => setDraft(undefined)}>
        <header><h2 id={titleId}>{label}</h2><div className="flex gap-2">
          {EyeDropper && <button className="btn btn-sm" type="button" onClick={() => void sampleScreen()}><Pipette size={14} />Пипетка</button>}
          <button className="btn btn-sm" type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
        </div></header>
        <div className="rgb-plane" style={{ backgroundColor: 'hsl(' + hue + ' 100% 50%)' }} aria-hidden="true"
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag(event);
          }}
          onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) drag(event); }}>
          <span style={{ left: saturation * 100 + '%', top: (1 - brightness) * 100 + '%', backgroundColor: cssRgb(value) }} />
        </div>
        <label className="rgb-hue">Оттенок
          <input type="range" min={0} max={359} value={Math.min(359, Math.round(hue))}
            onChange={event => pick(Number(event.target.value), saturation, brightness)} />
        </label>
        <div className="rgb-channels">
          {DISPLAY_CHANNELS.map((channel, index) => <label key={channel}>{channel}
            <input className="input" type="text" inputMode="numeric" maxLength={3}
              value={draft?.index === index ? draft.text : value[index]}
              onChange={event => changeChannel(index, event.target.value)}
              onBlur={() => setDraft(undefined)}
              onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
          </label>)}
          <span className="rgb-sample" style={{ backgroundColor: cssRgb(value) }} />
        </div>
      </dialog>
    </div>
  );
}
