import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

// A single refraction map for the hovered button. Only the background is displaced.
// The red/green channels encode the inward normal of the rounded edge.
export function lensMap(width: number, height: number, radius: number) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(width / 2, height / 2, radius);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x + .5 - width / 2;
      const dy = y + .5 - height / 2;
      const u = Math.max(0, Math.abs(dx) - width / 2 + r);
      const v = Math.max(0, Math.abs(dy) - height / 2 + r);
      const distance = Math.hypot(u, v);
      const bend = distance ? 127 * Math.max(0, 1 - (r - distance) / 6) ** 2 / distance : 0;
      const i = (y * width + x) * 4;
      pixels[i] = 128 - Math.sign(dx) * u * bend;
      pixels[i + 1] = 128 - Math.sign(dy) * v * bend;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}

// One delegated listener also covers menus and dialogs rendered through portals.
export function GlassOptics() {
  const map = useRef<SVGFEImageElement>(null);
  useEffect(() => {
    const media = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let current: HTMLButtonElement | null = null;
    let frame = 0;
    // Reuse identical button geometries in dense toolbars. Bound memory on resize.
    const maps = new Map<string, string>();
    const clear = () => {
      cancelAnimationFrame(frame);
      current?.removeAttribute('data-lens');
      current?.style.removeProperty('--glint-x');
      current?.style.removeProperty('--glint-y');
      current = null;
    };
    const move = (event: PointerEvent) => {
      if (!media.matches || event.pointerType === 'touch') return;
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button:enabled') : null;
      if (button !== current) {
        clear();
        if (!button || !getComputedStyle(button).getPropertyValue('--glass-control')) return;
        current = button;
        const width = button.offsetWidth, height = button.offsetHeight;
        if (width && height && width * height <= 24000 && map.current) {
          const radius = parseFloat(getComputedStyle(button).borderTopLeftRadius);
          const key = [width, height, radius].join('/');
          let src = maps.get(key);
          if (!src) {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.putImageData(new ImageData(lensMap(width, height, radius), width, height), 0, 0);
            src = canvas.toDataURL();
            if (maps.size >= 32) maps.clear();
            maps.set(key, src);
          }
          map.current.setAttribute('href', src);
          button.dataset.lens = '';
        }
      }
      if (!button) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = button.getBoundingClientRect();
        button.style.setProperty('--glint-x', (event.clientX - bounds.left) + 'px');
        button.style.setProperty('--glint-y', (event.clientY - bounds.top) + 'px');
      });
    };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', clear);
    media.addEventListener('change', clear);
    return () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', clear);
      media.removeEventListener('change', clear);
      clear();
    };
  }, []);
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
      <defs>
        <filter id="swordry-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={map} preserveAspectRatio="none" result="normals" />
          <feDisplacementMap in="SourceGraphic" in2="normals" scale="10" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

// Animate the selected button's background only. Text and click targets stay in place.
export function GlassRail({ children, nav, label, className = '' }: {
  children: ReactNode; nav?: boolean; label?: string; className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const slide = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const target = root.current?.querySelector<HTMLElement>(':scope > button[aria-pressed="true"]') ?? null;
    const from = previous.current;
    previous.current = target;
    if (from === target) return;
    slide.current?.cancel();
    if (!from?.isConnected || !target || !target.animate ||
        !window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)').matches) return;
    if (from.offsetTop !== target.offsetTop || !target.offsetWidth) return;
    const dx = from.offsetLeft - target.offsetLeft;
    const ratio = from.offsetWidth / target.offsetWidth;
    slide.current = target.animate([
      { transform: `translateX(${dx}px) scaleX(${ratio})` },
      { transform: 'none' },
    ], { pseudoElement: '::before', duration: 250, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
  const classes = 'glass-rail ' + className;
  return nav
    ? <nav ref={root} className={classes}>{children}</nav>
    : <div ref={root} role="group" aria-label={label} className={classes}>{children}</div>;
}
