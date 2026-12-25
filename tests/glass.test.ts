// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { GlassRail, lensMap } from '../src/renderer/src/components/Glass';

afterEach(() => vi.unstubAllGlobals());

it('refracts opposite edges inward and leaves the centre unchanged', () => {
  const map = lensMap(60, 32, 12);
  const normal = (x: number, y: number) => Array.from(map.slice((60 * y + x) * 4, (60 * y + x) * 4 + 2));
  expect(normal(30, 16)).toEqual([128, 128]);
  expect(normal(0, 16)[0]).toBeGreaterThan(200);
  expect(normal(59, 16)[0]).toBeLessThan(56);
  expect(normal(30, 0)[1]).toBeGreaterThan(200);
  expect(normal(30, 31)[1]).toBeLessThan(56);
});

it('chooses readable ink for dark and light system accents', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const { accentInk } = await import('../src/renderer/src/theme');
  expect(accentInk('#60CDFF')).toBe('#050a10');
  expect(accentInk('#ffffff')).toBe('#050a10');
  expect(accentInk('#001020')).toBe('#fff');
});

it.each([true, false])('moves only the lens within a row, motion allowed = %s', async (motion) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: motion }));
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const render = (active: number) => act(() => root.render(createElement(GlassRail, {
    nav: true,
    children: [0, 1, 2].map(id => createElement('button', { key: id, 'aria-pressed': id === active }, id)),
  })));
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  try {
    await render(0);
    const buttons = host.querySelectorAll('button');
    buttons.forEach((button, index) => Object.defineProperties(button, {
      offsetTop: { value: index === 2 ? 44 : 0 },
      offsetLeft: { value: index * 64 },
      offsetWidth: { value: index === 0 ? 60 : 120 },
      animate: { value: animate },
    }));
    buttons[1].focus();
    await render(1);
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    if (motion) expect(animate).toHaveBeenCalledWith(
      [{ transform: 'translateX(-64px) scaleX(0.5)' }, { transform: 'none' }],
      expect.objectContaining({ pseudoElement: '::before', duration: 250 }),
    );
    await render(2);
    expect(animate).toHaveBeenCalledTimes(motion ? 1 : 0);
    expect(cancel).toHaveBeenCalledTimes(motion ? 1 : 0);
  } finally {
    await act(() => root.unmount());
    host.remove();
  }
});
