import type {HwEvent} from './ipc';
import type {Profile} from './types';
import {USER_LIGHT_MODE} from './protocols/aula04';

// A notification from a physical control must never trigger a write back.
export function recordHardwareChange(p:Profile,e:HwEvent){
  if(e.kind==='light'){
    const l=p.keyboard?.lighting;
    if(!l)return;
    if(e.change==='mode')l.mode=e.mode;
    else if(e.change==='brightness')l.brightness=e.level;
    else if(l.mode!==USER_LIGHT_MODE){
      if(e.color==='multi')l.colorful=true;
      else{l.colorful=false;l.color=e.color}
    }
  }else if(p.mouse){
    if(e.kind==='dpi')p.mouse.dpiActive=e.stage;
    else p.mouse.polling=e.hz;
  }
}
