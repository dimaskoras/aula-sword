// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import * as T from 'three';
import {qkCap,qkCase} from '../src/renderer/src/components/keyboard/qkGeometry';
import {R75,RK_DIAL,RK_FRAME} from '../src/shared/models/r75';
import {QK75,QK_DIAL} from '../src/shared/models/qk75';
import {newProfile} from '../src/shared/defaults';
vi.hoisted(()=>vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener(){},removeEventListener(){}})));
import {useQkSave} from '../src/renderer/src/apply';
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
  useStore.setState({devices:[{modelId:'qk75',key:'qk75:usb',productName:'CIDOO QK75',link:'usb',battery:null,charging:false}],settings:{qk75:{profiles:[profile],activeProfile:profile.id,macros:[]}},
    call,prefs:{...useStore.getState().prefs,language:'ru'}});
  const host=document.createElement('main');
  const root=createRoot(host);
  try{
    await act(async()=>root.render(createElement(QkKeys,{ru:true})));
    expect(host.textContent).not.toContain('macOS');
    expect(host.textContent).toContain('Windows · Fn');
    const wheel=host.querySelector('svg [aria-label="Колёсико"]');
    expect(wheel).not.toBeNull();
    await act(async()=>{wheel!.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
    for(const text of ['Нажатие','Поворот влево','Поворот вправо'])expect(host.textContent).toContain(text);
    expect(call.mock.calls.map(args=>args[3])).toEqual([168,-2,-1]);
    expect(host.querySelectorAll('svg [data-code]')).toHaveLength(81);
    expect(host.querySelector('svg image')?.getAttribute('href')).toContain('qk75.jpg');
    expect(wheel?.getAttribute('cx')).toBe(String(QK_DIAL[0]));
    expect(wheel?.getAttribute('aria-pressed')).toBe('true');
    const tip=host.querySelector('.qk-combo')!;
    expect(tip.textContent).toContain('Enter');
    await act(async()=>{tip.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))});
    expect([...host.querySelectorAll('[data-hint=true]')].map(e=>e.getAttribute('data-code'))).toEqual(['40','175']);
    const buttons=[...host.querySelectorAll('button')].map(b=>b.textContent);
    expect(buttons).toEqual(expect.arrayContaining(['2D','3D']));
    await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA'}))});
    expect(host.querySelector('[data-code="4"]')?.getAttribute('data-down')).toBe('true');
    await act(async()=>{window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyA'}))});
    await act(async()=>root.render(createElement(LightingPanel,{modelId:'qk75'})));
    expect(host.textContent).toContain('Цифровой дождь');
    expect(host.querySelector('input[type=file]')).toBeNull();
    expect(host.textContent).toContain('45 эффектов');
    expect(host.textContent).not.toContain('Применить по USB');
    expect(call.mock.calls.every(([,method])=>method==='qkReadKey')).toBe(true);
    const rk=newProfile(R75,'R75');
    await act(async()=>root.unmount());
    const next=createRoot(host);
    try{
      useStore.setState({devices:[{modelId:'r75',key:'r75:usb',productName:'R75',link:'usb',battery:null,charging:false}],
        settings:{r75:{profiles:[rk],activeProfile:rk.id,macros:[]}}});
      await act(async()=>next.render(createElement(QkKeys,{modelId:'r75',ru:true})));
      expect(host.textContent).not.toContain('Windows · Fn');
      expect(host.querySelectorAll('svg [data-code]')).toHaveLength(80);
      expect(host.querySelector('svg image')?.getAttribute('href')).toContain('r75.jpg');
      await act(async()=>{host.querySelector('svg [aria-label="Колёсико"]')!.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
      expect(call.mock.calls.slice(-3).map(([m,,l,c])=>[m,l,c])).toEqual([['r75',0,168],['r75',0,-2],['r75',0,-1]]);
      await act(async()=>next.render(createElement(LightingPanel,{modelId:'r75'})));
      expect(host.textContent).toContain('Карта нажатий');
      const plan=host.querySelector('details')!;
      expect(plan.textContent).toContain('Fn + Backspace');
      const count=call.mock.calls.length;
      await act(async()=>{plan.querySelector('[data-code="4"]')!.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
      expect(plan.textContent).toContain('Красный ×1');
      expect(call.mock.calls.length).toBe(count);
      expect(plan.querySelector('[data-code="175"]')?.hasAttribute('role')).toBe(false);
    }finally{await act(async()=>next.unmount())}
  }finally{await act(async()=>root.unmount());vi.unstubAllGlobals()}
});

it.each([QK75,R75])('projects every $name cap separately and hits only the round encoder',model=>{
  const rk=model===R75;
  const scene=new T.Scene(),atlas=new T.Texture();
  const dial=qkCase(scene,rk);
  const caps=model.layout!.filter(k=>k.code!==168).map(k=>{
    const cap=qkCap(k,atlas,rk);
    const collides=model.layout!.some(o=>o!==k && o.code!==168 && o.x<k.x+k.w && o.x+o.w>k.x && o.y<k.y+k.h && o.y+o.h>k.y);
    expect(collides,k.name).toBe(false);
    const uv=cap.geometry.getAttribute('uv');
    let valid=true;
    for(let i=0;i<uv.count;i++){
      const x=uv.getX(i)*748,y=(1-uv.getY(i))*320;
      if(!(x>k.x&&x<k.x+k.w&&y>k.y&&y<k.y+k.h))valid=false;
    }
    expect(valid).toBe(true);
    scene.add(cap);
    return cap;
  });
  scene.updateMatrixWorld(true);
  expect(caps).toHaveLength(rk?80:81);
  const ray=new T.Raycaster(new T.Vector3(rk?RK_DIAL[0]-RK_FRAME.x-RK_FRAME.width/2:QK_DIAL[0]-374,
    rk?RK_FRAME.y+RK_FRAME.height/2-RK_DIAL[1]:161.5-QK_DIAL[1],200),new T.Vector3(0,0,-1));
  expect(ray.intersectObjects([...caps,...dial],false)[0].object.userData.code).toBe(-1);
  expect(ray.intersectObjects(caps,false)).toHaveLength(0);
  for(const cap of caps){
    ray.ray.origin.set(cap.position.x,cap.position.y,200);
    expect(ray.intersectObjects(caps,false)[0].object).toBe(cap);
  }
  scene.traverse(o=>{if(o instanceof T.Mesh){o.material.dispose();o.geometry.dispose()}});
  atlas.dispose();
});

it('coalesces slider events, saves the profile and verifies a single USB write without an unlock',async()=>{
  vi.useFakeTimers();
  const saveSettings=vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('sword',{saveSettings});
  const profile=newProfile(QK75,'Windows');
  const call=vi.fn().mockResolvedValue(undefined);
  useStore.setState({devices:[{modelId:'qk75',key:'qk75:usb',productName:'CIDOO QK75',link:'usb',battery:null,charging:false}],
    settings:{qk75:{profiles:[profile],activeProfile:profile.id,macros:[]}},
    call,prefs:{...useStore.getState().prefs,knownDevices:['qk75']}});
  try{
    for(const level of [88,100,150])useStore.getState().updateProfile('qk75',p=>{p.keyboard!.lighting.brightness=level},'lighting');
    expect(useQkSave.getState().status).toBe('pending');
    expect(call).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(saveSettings).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledWith('qk75','setLighting',expect.objectContaining({brightness:150}));
    expect(useQkSave.getState().status).toBe('verified');
    call.mockRejectedValueOnce(Error('readback'));
    useStore.getState().updateProfile('qk75',p=>{p.keyboard!.lighting.speed=55},'lighting');
    await vi.advanceTimersByTimeAsync(500);
    expect(useQkSave.getState().status).toBe('error');
  }finally{vi.useRealTimers();vi.unstubAllGlobals()}
});
