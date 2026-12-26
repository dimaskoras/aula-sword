// Applies theme and accent preferences to the document; "system" follows Windows.
import type { AppPrefs } from '@shared/ipc';

export const ACCENTS: { id: string; name: string; hex: string }[] = [
  { id: 'sky', name: 'Sky', hex: '#60CDFF' },
  { id: 'blue', name: 'Blue', hex: '#3b82f6' },
  { id: 'cyan', name: 'Cyan', hex: '#06b6d4' },
  { id: 'green', name: 'Green', hex: '#22c55e' },
  { id: 'purple', name: 'Purple', hex: '#8b5cf6' },
  { id: 'pink', name: 'Pink', hex: '#ec4899' },
  { id: 'red', name: 'Red', hex: '#ef4444' },
];

const media = window.matchMedia('(prefers-color-scheme: dark)');
let mediaBound = false;
let systemAccent = '#0078d4';

export async function initTheme(): Promise<void> {
  systemAccent = (await window.sword.systemAccent().catch(() => null)) ?? systemAccent;
}

const lighten = (hex: string, amt = 0.22): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amt));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};

// Choose ink against the actual accent, including custom and Windows colours.
export function accentInk(hex: string): string {
  const rgb = parseInt(hex.slice(1), 16);
  const [r, g, b] = [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map(v => {
    const c = v / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b > .179 ? '#050a10' : '#fff';
}

export function applyTheme(p: AppPrefs): void {
  const root = document.documentElement;
  const resolve = (): void => {
    root.dataset.theme = p.theme === 'system' ? (media.matches ? 'dark' : 'light') : p.theme;
  };
  resolve();
  if (!mediaBound) { media.addEventListener('change', () => { if (document.documentElement.dataset.themeMode === 'system') resolve(); }); mediaBound = true; }
  root.dataset.themeMode = p.theme;
  const preferred = p.accent === 'system' ? systemAccent : ACCENTS.find((a) => a.id === p.accent)?.hex ?? (p.accent?.startsWith('#') ? p.accent : '#60CDFF');
  const rgb = parseInt(preferred.slice(1), 16);
  const r = rgb >> 16, g = (rgb >> 8) & 255, b = rgb & 255;
  const hex = r > g && g > b && r - b > 28 ? '#60CDFF' : preferred;
  root.style.setProperty('--color-accent', hex);
  root.style.setProperty('--accent-ink', accentInk(hex));
  root.style.setProperty('--color-accent-2', lighten(hex));
}
