// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';

it('keeps G435 polling manual, distinguishes settings and routes G403 RGB separately', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const controlGear = vi.fn(async () => 73);
  vi.stubGlobal('aula', { controlGear });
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
  for (const id of ['G435', 'G403'])
    await act(async () => el.querySelector<HTMLButtonElement>('button[aria-label*="' + id + '"]')!.click());
  expect(el.querySelectorAll('details input[type=range]').length).toBe(10);
  expect(el.innerHTML).not.toContain('�');
  expect(controlGear).not.toHaveBeenCalled();
  const click = async (label: string) =>
    act(async () =>
      Array.from(el.querySelectorAll('button'))
        .find((b) => b.textContent === label)!
        .click(),
    );
  vi.stubGlobal('confirm', () => false);
  await click('Проверить заряд');
  expect(el.innerHTML).not.toContain('�');
  expect(controlGear).not.toHaveBeenCalled();
  vi.stubGlobal('confirm', () => true);
  await click('Проверить заряд');
  expect(el.textContent).toContain('73%');
  await click('Дыхание');
  expect(controlGear).toHaveBeenLastCalledWith('m', expect.objectContaining({ mode: 'breathe', zone: -1 }));
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
