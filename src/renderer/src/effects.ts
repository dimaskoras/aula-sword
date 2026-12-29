// Animated preview of the keyboard lighting effects, modelled on the Sonix firmware the S75 Pro runs
// (the same 19 effects the vendor driver lists). Reactive effects respond to real key presses while the
// app has focus and to synthetic presses when idle, as the vendor preview does.
import { useEffect, useRef, useState } from 'react';
import type { KeyDef, LightingState } from '@shared/types';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import { hidFromDomCode } from '@shared/keycodes';

type RGB = [number, number, number];

const hsv = (h: number, s = 1, v = 1): RGB => {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
};
const scale = (c: RGB, k: number): RGB => { k = Math.max(0, Math.min(1, k)); return [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]; };
const hash = (n: number): number => { let x = (n * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995) >>> 0; x ^= x >>> 15; return (x >>> 0) / 4294967296; };

/** Seconds per cycle for speed levels 0..5 (level 5 = fastest), tuned against the keyboard. */
const PERIOD = [5.0, 4.0, 3.0, 2.2, 1.5, 1.0];

interface Press { x: number; y: number; t: number; key: number }
interface Bounds { minX: number; minY: number; w: number; h: number }

let presses: Press[] = [];
let lastReal = 0;

/** Called by the panel for real keystrokes; the simulator also injects idle presses. */
export function notifyPress(key: KeyDef, b: Bounds, now: number, real = true): void {
  presses.push({ x: (key.x + key.w / 2 - b.minX) / b.w, y: (key.y + key.h / 2 - b.minY) / b.h, t: now, key: key.code });
  if (real) lastReal = now;
  if (presses.length > 24) presses.shift();
}

export function keyColor(l: LightingState, k: KeyDef, b: Bounds, t: number, idx: number): RGB | null {
  const period = PERIOD[Math.max(0, Math.min(5, l.speed ?? 3))];
  const ph = (t / period) % 1;                    // 0..1 phase of the current cycle
  const bright = Math.max(0, Math.min(1, (l.brightness ?? 5) / 5));
  const base: RGB = l.color;
  const x = (k.x + k.w / 2 - b.minX) / b.w;
  const y = (k.y + k.h / 2 - b.minY) / b.h;
  const aspect = b.h / b.w;
  const dirSign = l.direction === 1 || l.direction === 3 ? -1 : 1;
  const vertical = l.direction === 2 || l.direction === 3;
  const pos = vertical ? y : x;
  const colorAt = (phase: number): RGB => (l.colorful ? hsv(phase) : base);
  const recent = presses.filter((p) => t - p.t < 2.5);
  let c: RGB | null;
  switch (l.mode) {
    case 0: return null;
    case 1: c = colorAt(0); break;                                                              // Static
    case 2: {                                                                                    // Single On: pressed key lights, fades out
      let v = 0; for (const p of recent) if (p.key === k.code) v = Math.max(v, 1 - (t - p.t) / (period * 0.4));
      c = v > 0 ? scale(colorAt(l.colorful ? hash(k.code) : 0), v) : null; break;
    }
    case 3: {                                                                                    // Single Off: all on, pressed key goes dark then returns
      let v = 1; for (const p of recent) if (p.key === k.code) v = Math.min(v, (t - p.t) / (period * 0.4));
      c = scale(colorAt(l.colorful ? x : 0), v); break;
    }
    case 4: {                                                                                    // Glittering: sparse random twinkles
      const seed = Math.floor(t / (period * 0.25)) * 131 + idx;
      const on = hash(seed) < 0.12; const age = (t / (period * 0.25)) % 1;
      c = on ? scale(colorAt(hash(seed + 1)), 1 - Math.abs(age - 0.5) * 2) : null; break;
    }
    case 5: {                                                                                    // Fluttering: every key pulses with its own rhythm
      const v = 0.5 + 0.5 * Math.sin(t / period * 6.28 + hash(idx) * 6.28);
      c = scale(colorAt(l.colorful ? hash(idx + 11) : 0), 0.15 + 0.85 * v); break;
    }
    case 6: c = hsv(x * 0.9); break;                                                             // Colourful: static rainbow across the board
    case 7: { const v = 0.5 - 0.5 * Math.cos(ph * 6.28); c = scale(colorAt(Math.floor(t / period) * 0.13), 0.04 + 0.96 * v); break; } // Breath
    case 8: c = hsv(ph); break;                                                                  // Spectrum: whole board cycles hue
    case 9: { const d = Math.hypot(x - 0.5, (y - 0.5) * aspect) / 0.56; const v = 0.5 + 0.5 * Math.cos((d - ph) * 6.28); c = scale(colorAt(l.colorful ? d - ph : 0), 0.1 + 0.9 * v); break; } // Outward rings
    case 10: { const v = 0.5 + 0.5 * Math.cos((pos - dirSign * ph) * 6.28); c = scale(colorAt(l.colorful ? pos - dirSign * ph : 0), 0.1 + 0.9 * v); break; } // Scrolling band
    case 11: { const d = x + y * aspect; const v = 0.5 + 0.5 * Math.cos((d - dirSign * ph) * 6.28); c = scale(colorAt(l.colorful ? d - dirSign * ph : 0), 0.1 + 0.9 * v); break; } // Rolling diagonal
    case 12: { const a = Math.atan2((y - 0.5) * aspect, x - 0.5) / 6.283 + 0.5; const v = Math.max(0, Math.cos(((a - dirSign * ph) % 1) * 6.28)); c = scale(colorAt(l.colorful ? a : 0), 0.08 + 0.92 * v); break; } // Rotating beam
    case 13: {                                                                                   // Explode: ring bursts from pressed keys
      let v = 0;
      for (const p of recent) { const age = (t - p.t) / (period * 0.6); if (age > 1) continue; const d = Math.hypot(x - p.x, (y - p.y) * aspect); v = Math.max(v, Math.max(0, 1 - Math.abs(d - age * 0.9) * 7) * (1 - age)); }
      c = v > 0 ? scale(colorAt(l.colorful ? x : 0), v) : null; break;
    }
    case 14: {                                                                                   // Launch: the pressed key's column shoots up and down
      let v = 0;
      for (const p of recent) { const age = (t - p.t) / (period * 0.5); if (age > 1 || Math.abs(x - p.x) > 0.035) continue; const dy = Math.abs(y - p.y); v = Math.max(v, Math.max(0, 1 - Math.abs(dy - age) * 5) * (1 - age)); }
      c = v > 0 ? scale(colorAt(l.colorful ? hash(idx) : 0), v) : null; break;
    }
    case 15: {                                                                                   // Ripples: expanding rings from pressed keys
      let v = 0.05;
      for (const p of recent) { const age = (t - p.t) / (period * 0.8); if (age > 1) continue; const d = Math.hypot(x - p.x, (y - p.y) * aspect); v += Math.max(0, 1 - Math.abs(d - age * 1.1) * 8) * (1 - age); }
      c = scale(colorAt(l.colorful ? x : 0), Math.min(1, v)); break;
    }
    case 16: c = hsv(pos * 1.4 - dirSign * ph); break;                                           // Flowing: rainbow drifting across
    case 17: { const v = 0.5 + 0.5 * Math.sin(t / period * 6.28 * 1.5 + hash(idx) * 6.28); c = scale(colorAt(l.colorful ? hash(idx + 5) : 0), 0.08 + 0.92 * v * v); break; } // Pulsating
    case 18: { const d = (x - y * 0.45 + 0.45) / 1.45; const v = 0.5 + 0.5 * Math.cos((d - dirSign * ph) * 6.28); c = scale(colorAt(l.colorful ? d - dirSign * ph : 0), 0.1 + 0.9 * v); break; } // Tilt
    case 19: { const p = 0.5 - 0.5 * Math.cos(ph * 6.28); const v = Math.max(0, 1 - Math.abs(pos - p) * 6); c = scale(colorAt(l.colorful ? p : 0), 0.06 + 0.94 * v); break; } // Shuttle
    default: c = colorAt(0);
  }
  return c ? scale(c, bright) : null;
}

const REACTIVE = new Set([2, 3, 13, 14, 15]);

export const boundsOf = (keys: KeyDef[]): Bounds => {
  const minX = Math.min(...keys.map((k) => k.x)), minY = Math.min(...keys.map((k) => k.y));
  return { minX, minY, w: Math.max(...keys.map((k) => k.x + k.w)) - minX, h: Math.max(...keys.map((k) => k.y + k.h)) - minY };
};

/** Live colour map for the on-screen keyboard. */
// Approximation for the editor. The firmware runs its own RGB Matrix effects.
export function matrixColor(l:LightingState,k:KeyDef,b:Bounds,t:number,i:number):RGB|null{
  const m=l.mode;
  if(!m||k.light<0)return null;
  const x=(k.x+k.w/2-b.minX)/b.w,y=(k.y+k.h/2-b.minY)/b.h;
  const r=Math.hypot(x-.5,y-.5),a=Math.atan2(y-.5,x-.5)/(2*Math.PI);
  const phase=t*(.1+l.speed/255);
  const wave=(p:number)=>.5+.5*Math.cos(p*Math.PI*2);
  let c=l.color,v=1;
  if(m===2)v=k.code>=4&&k.code<=39?1:.35;
  else if(m===3||m===4)v=.15+.85*(m===3?y:x);
  else if(m===5)v=wave(phase);
  else if(m>=6&&m<=11){
    const f=wave((m<8?x:m<10?a*2:r+a)-phase);
    if(m%2)v=f;else c=c.map(n=>Math.round(n+(255-n)*f)) as RGB;
  }else if(m>=12&&m<=23){
    const p=[0,x,y,r,2*r,y+Math.abs(x-.5),a,r+a,a*2,a,a*3,r-a][m-12];
    c=hsv(p-phase);if(m===20||m===21)v=wave(p-phase);
  }else if(m>=24&&m<=30){
    const f=hash(i+Math.floor(phase*3));
    c=hsv(m===30?.34:m===28?x+phase:m===27?wave(phase):m===26?phase:f);
    if(m===30)v=wave(y-phase+hash(Math.floor(x*16)))**5;
    else if(m===29||m<26)v=f**3;
    else if(m===26)v=wave(phase);
  }else if(m>=31&&m<=41){
    v=0;
    for(const p of presses.slice([33,35,37,39,41].includes(m)?0:-1)){
      const age=t-p.t,dx=Math.abs(x-p.x),dy=Math.abs(y-p.y);
      const d=Math.hypot(dx,dy*.5);
      const power=m===31?Number(k.code===p.key):m<=33?1-d*4:m<=35?1-Math.min(dx,dy)*20:
        1-Math.abs(d-age*.65)*12;
      if(power*(1-age)>v&&age<1){
        v=power*(1-age);
        if(m===38||m===39)c=hsv(d+phase);
      }
    }
  }else if(m>=42){
    v=wave((m===45?x*2+y:hash(i))+phase)**(m===45?1:6);
    if(m===43&&i%2)c=hsv(phase);
    if(m===44&&i%2)c=[255,255,255];
  }
  return scale(c,v*l.brightness/200);
}

// Approximate the RK menu in the visualiser only. Hardware always gets the original mode ID.
const rkPreview=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,17,15,16,18,19,20,21,22,24,25,26,27,28,30,29,23,33,30,31,31,32,33,34,35,36,37,38,39,40,41,0];
export function useEffectPreview(l: LightingState | undefined, keys: KeyDef[], perKey: Record<number, RGB> | undefined,qk:boolean|'r75'=false): Record<number, RGB> {
  const [colors, setColors] = useState<Record<number, RGB>>({});
  const raf = useRef(0);
  useEffect(() => {
    if (!l || !keys.length) return;
    if (l.mode === USER_LIGHT_MODE) { setColors(perKey ?? {}); return; }
    const b = boundsOf(keys);
    const preview=qk==='r75'?{...l,brightness:l.brightness*200/255,mode:rkPreview[l.mode]??0}:l;
    const reactive=qk?preview.mode>=31&&preview.mode<=41:REACTIVE.has(l.mode);
    const animated = qk?preview.mode>=5:![0, 1, 6].includes(l.mode);
    const start = performance.now();
    presses = [];
    let last = 0, nextIdle = 1.2;
    const onKey = (e: KeyboardEvent): void => {
      const hid = hidFromDomCode(e.code); const k = keys.find((x) => x.code === hid);
      if (k && !e.repeat) notifyPress(k, b, (performance.now() - start) / 1000);
    };
    if (reactive) window.addEventListener('keydown', onKey);
    const frame = (): void => {
      const now = performance.now();
      const t = (now - start) / 1000;
      if (reactive && t > nextIdle && t - lastReal > 3) {
        notifyPress(keys[Math.floor(hash(Math.floor(t * 7)) * keys.length)], b, t, false);
        nextIdle = t + 0.9 + hash(Math.floor(t * 3)) * 1.2;
      }
      if (now - last > 33) {
        last = now;
        const out: Record<number, RGB> = {};
        keys.forEach((k, i) => { const c = qk?matrixColor(preview,k,b,t,i):keyColor(l, k, b, t, i); if (c) out[k.code] = c; });
        setColors(out);
      }
      if (animated) raf.current = requestAnimationFrame(frame);
    };
    frame();
    return () => { cancelAnimationFrame(raf.current); window.removeEventListener('keydown', onKey); };
  }, [l, keys, perKey,qk]);
  return colors;
}
