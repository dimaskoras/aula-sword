// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';

it('keeps G435 polling manual, distinguishes settings and routes G403 RGB separately', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const controlGear = vi.fn(async () => 73);
  vi.stubGlobal('sword', { controlGear });
  const { GearPanel } = await import('../src/renderer/src/components/GearPanel');
  const { useStore } = await import('../src/renderer/src/store');
  useStore.setState((s) => ({ prefs: { ...s.prefs, language: 'ru' } }));
  const el = document.createElement('main');
  const root = createRoot(el);
  await act(async () =>
    root.render(
      createElement(
        'div',
        null,
        createElement(GearPanel, {
          d: { id: 'g', name: 'Logitech G435', photo: 'g435', driver: 'g435', link: 'LIGHTSPEED', pid: 0x0acb },
        }),
        createElement(GearPanel, {
          d: { id: 'm', name: 'Logitech G403 HERO', photo: 'g403', driver: 'g403', link: 'USB', pid: 0xc08f },
        }),
      ),
    ),
  );
  expect(el.querySelectorAll('img[src]').length).toBe(2);
  const [headset, mouse] = Array.from(el.querySelectorAll('.peripheral-view'));
  const click = async (label: string, scope: Element) =>
    act(async () => {
      const button = Array.from(scope.querySelectorAll('button')).find((b) => b.textContent === label);
      expect(button, label).toBeDefined();
      button!.click();
    });
  expect(controlGear).not.toHaveBeenCalled();
  await click('Звук', headset);
  expect(controlGear).toHaveBeenLastCalledWith('g', { type: 'volume', value: -1 });
  await click('Эквалайзер', headset);
  expect(headset.querySelectorAll('section input[type=range]').length).toBe(10);
  expect(controlGear).toHaveBeenCalledTimes(1);
  await click('Обзор', headset);
  vi.stubGlobal('confirm', () => false);
  await click('Проверить заряд', headset);
  expect(el.innerHTML).not.toContain('�');
  expect(controlGear).toHaveBeenCalledTimes(1);
  vi.stubGlobal('confirm', () => true);
  await click('Проверить заряд', headset);
  expect(el.textContent).toContain('73%');
  expect(Array.from(headset.querySelectorAll('nav button')).find(b => b.textContent === 'Подсветка')?.hasAttribute('disabled')).toBe(true);
  await click('Подсветка', mouse);
  await click('Дыхание', mouse);
  await act(async()=>{ await new Promise(r=>setTimeout(r,350)); });
  expect(controlGear).toHaveBeenLastCalledWith('m', expect.objectContaining({ mode: 'breathe', zone: -1 }));
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
