// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { modelById } from '@shared/models';
import { newProfile } from '@shared/defaults';
import { USER_LIGHT_MODE } from '@shared/protocols/aula04';
import { groups } from '../src/renderer/src/components/keyboard/groups';

const model = modelById('s75pro')!;
const keys = model.layout!;
it('keeps S75 slots and quick groups addressable', () => {
  expect(new Set(keys.map((k) => k.code)).size).toBe(80);
  expect(Object.values(groups).map((f) => keys.filter((k) => f(k.code)).length)).toEqual([80, 4, 4, 12, 10]);
});

it('selects, paints and reassigns via the existing store and saves a profile without HID', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const saveSettings = vi.fn();
  vi.stubGlobal('sword', { loadScreen: async () => null, saveSettings });
  const { useStore } = await import('../src/renderer/src/store');
  const { KeyboardView } = await import('../src/renderer/src/components/keyboard/KeyboardView');
  const p = newProfile(model, 'Preview');
  useStore.setState({
    t: (k) => String(k),
    prefs: { ...useStore.getState().prefs, knownDevices: [model.id] },
    settings: { [model.id]: { profiles: [p], activeProfile: p.id, macros: [] } },
  });
  const root = createRoot(document.body.appendChild(document.createElement('main')));
  const click = (label: string) =>
    act(() => {
      [...document.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
    });
  const mouse = (code: number, type: string, ctrlKey = false) =>
    act(() => {
      document
        .querySelector('[data-code="' + code + '"]')!
        .dispatchEvent(new MouseEvent(type, { bubbles: true, buttons: 1, ctrlKey }));
    });
  try {
    await act(async () => root.render(createElement(KeyboardView, { key: 'lighting', modelId: model.id, keys, setBrush: vi.fn() })));

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((type: string) =>
      type === '2d' ? ({ fillRect: vi.fn() } as unknown as CanvasRenderingContext2D) : null,
    );
    await click('3D');
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(document.body.textContent).toContain('WebGL недоступен');
    await mouse(26, 'mousedown');
    await mouse(22, 'mouseover');
    await click('Стрелки');
    expect(document.body.textContent).not.toContain('Закрасить');
    await act(() => document.querySelector<HTMLButtonElement>('button[aria-label="RGB 255, 0, 0"]')!.click());
    expect(saveSettings.mock.calls.at(-1)?.[1].profiles[0].keyboard.perKey[79]).toEqual([255,0,0]);
    saveSettings.mockClear();
    await act(async () => root.render(createElement(KeyboardView, { key: 'keys', modelId: model.id, keys, layer: 'base' })));
    expect(document.querySelector('.rgb-field')).toBeNull();
    await mouse(4, 'mousedown');
    await mouse(7, 'mousedown', true);
    await click('shortcut');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
    });
    expect(document.querySelector('[data-code="26"]')?.getAttribute('data-down')).toBe('true');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(document.querySelectorAll('[data-selected=true]')).toHaveLength(0);
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalled(), { timeout: 1500 });
    const kb = saveSettings.mock.calls.at(-1)![1].profiles[0].keyboard;
    expect(kb.lighting.mode).toBe(USER_LIGHT_MODE);
    expect(Object.keys(kb.perKey)).toEqual(['22', '26', '79', '80', '81', '82']);
    expect(kb.perKey[79]).toEqual([255, 0, 0]);
    expect(kb.keymap[4].type).toBe('key');
    expect(kb.keymap[7]).toEqual(kb.keymap[4]);
    expect(kb.fnKeymap).toEqual({});
    const {queueModelScreen, showModelScreen}=await import('../src/renderer/src/components/keyboard/firstScreen');
    const call=vi.fn().mockResolvedValue(undefined);
    const saveScreen=vi.fn();
    vi.stubGlobal('sword',{loadScreen:async()=>({name:'Existing GIF'}),saveScreen});
    useStore.setState({deviceFor:()=>({link:'usb'}) as never,call});
    queueModelScreen(model.id);
    await showModelScreen();
    expect(call).not.toHaveBeenCalled();
    vi.stubGlobal('sword',{loadScreen:async()=>null,saveScreen});
    vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/png;base64,AA==');
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
      fillRect:vi.fn(),fillText:vi.fn(),getImageData:()=>({data:new Uint8ClampedArray(135*240*4)})
    } as unknown as CanvasRenderingContext2D);
    queueModelScreen(model.id);
    await Promise.all([showModelScreen(),showModelScreen()]);
    expect(call).toHaveBeenCalledOnce();
    expect(saveScreen).toHaveBeenCalledWith(model.id,1,expect.objectContaining({frames:1,name:'S75 Pro'}));
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
