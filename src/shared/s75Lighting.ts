import type {LightingState} from './types';
import type {Frame} from './liveLighting';
import {S75PRO} from './models/s75pro';
import {USER_LIGHT_MODE} from './protocols/aula04';

export type SavedLight={lighting:LightingState;perKey:Frame}|{bar:number};
export function validLight(value:SavedLight):boolean{
  if(!value||typeof value!=='object')return false;
  if('bar' in value)return !!S75PRO.barModes?.some(b=>b.mode===value.bar);
  const number=(x:number,max:number)=>Number.isInteger(x)&&x>=0&&x<=max;
  const rgb=(c:unknown)=>Array.isArray(c)&&c.length===3&&c.every(n=>number(n,255));
  const l=value.lighting;
  if(!l||!(S75PRO.lightModes?.some(m=>m.mode===l.mode)||l.mode===USER_LIGHT_MODE)||
    !number(l.brightness,5)||!number(l.speed,5)||!number(l.direction,3)||typeof l.colorful!=='boolean'||!rgb(l.color))return false;
  const ids=new Set(S75PRO.layout?.map(k=>String(k.code)));
  return !!value.perKey && typeof value.perKey==='object' && !Array.isArray(value.perKey)&&
    Object.entries(value.perKey).every(([key,color])=>ids.has(key)&&rgb(color));
}

// The USB read returns emitted light, not the contents of non-volatile memory.
export async function commitLight(request:SavedLight,io:{
  read:()=>Promise<Frame|null>; backup:(before:Frame)=>void;
  write:()=>Promise<void>; restore:(before:Frame)=>Promise<boolean>
}){
  if(!validLight(request))throw Error('Invalid S75 lighting');
  const before=await io.read();
  if(!before||!Object.keys(before).length)throw Error('Unable to read S75 LEDs');
  io.backup(before);
  try{
    await io.write();
    const after=await io.read();
    if(!after||Object.keys(before).some(key=>!after[Number(key)]))throw Error('No LED readback');
    return 'ack-only';
  }catch{
    try{await io.restore(before)}catch{/* The device may be gone. */}
    throw Error('UNKNOWN: S75 lighting storage');
  }
}
