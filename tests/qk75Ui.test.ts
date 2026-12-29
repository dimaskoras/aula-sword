// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {QK75} from '../src/shared/models/qk75';
import {newProfile} from '../src/shared/defaults';
vi.hoisted(()=>vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener(){},removeEventListener(){}})));
import {useStore} from '../src/renderer/src/store';
import {QkKeys} from '../src/renderer/src/components/keyboard/QkKeys';
import {LightingPanel} from '../src/renderer/src/components/keyboard/LightingPanel';

it('renders QK75 controls and keeps hardware writes disabled by default',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){} unobserve(){}});
  vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener(){},removeEventListener(){}}));
  vi.stubGlobal('sword',{libraryList:async()=>[]});
  const profile=newProfile(QK75,'QK75');
  const call=vi.fn().mockResolvedValue(4);
  useStore.setState({settings:{qk75:{profiles:[profile],activeProfile:profile.id,macros:[]}},
    call,prefs:{...useStore.getState().prefs,language:'ru'}});
  const host=document.createElement('main');
  const root=createRoot(host);
  try{
    await act(async()=>root.render(createElement(QkKeys,{ru:true})));
    const wheel=host.querySelector('svg [aria-label="Колёсико"]');
    expect(wheel).not.toBeNull();
    await act(async()=>{wheel!.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
    for(const text of ['Нажатие','Поворот влево','Поворот вправо'])expect(host.textContent).toContain(text);
    expect(call.mock.calls.map(args=>args[3])).toEqual([168,-2,-1]);
    expect(host.querySelectorAll('svg text').length).toBeGreaterThanOrEqual(81);
    await act(async()=>root.render(createElement(LightingPanel,{modelId:'qk75'})));
    expect(host.textContent).toContain('Цифровой дождь');
    expect(host.querySelector('input[type=file]')).toBeNull();
    expect(host.textContent).toContain('45 эффектов');
    expect(call.mock.calls.every(([,method])=>method==='qkReadKey')).toBe(true);
  }finally{await act(async()=>root.unmount());vi.unstubAllGlobals()}
});
