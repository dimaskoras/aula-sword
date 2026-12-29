import type { Gear } from './gear';
import type { HardwareInfo } from './hardware';
import type { DeviceModel } from './types';

export type Capability = 'dpi'|'buttons'|'rgb'|'perKeyRgb'|'macros'|'battery'|'pollRate'|'screen'|'eq'|'profiles'|'onboardMemory'|'keys'|'sound'|'sidetone'|'layers';
export type Status = 'verified'|'protocol-based'|'experimental';
export type Capabilities = Partial<Record<Capability,Status>>;
const declared:Record<Gear['driver'],Capability[]> = {
  g403:['dpi','buttons','pollRate','rgb','onboardMemory'], rk84:['keys','perKeyRgb','rgb'],
  aj:['dpi','buttons','rgb'],yjx:['dpi','pollRate','battery','onboardMemory'],
  hc:['sound','eq'],g435:['sound','eq','battery'],bt:['sound','eq'],generic:[]
};
export function capabilities(d:Gear, live?: HardwareInfo, direct=false) {
  const result:Capabilities={profiles:'protocol-based'};
  for(const key of declared[d.driver]) result[key]=['rk84','aj'].includes(d.driver)?'experimental':'protocol-based';
  if(d.kind==='headset') result.sound=result.eq='protocol-based';
  if(d.driver==='hc') {
    if(!d.capabilities || d.capabilities.includes('battery_status')) result.battery='protocol-based';
    if(!d.capabilities || d.capabilities.includes('sidetone')) result.sidetone='protocol-based';
    if(d.capabilities?.includes('lights') || [0xb18,0xa5b,0xa87,0xab5,0xafe,0xb1f].includes(d.pid)) result.rgb='protocol-based';
  }
  if(direct) result.rgb='protocol-based';
  if(live?.battery!=null || d.battery!=null) result.battery='protocol-based';
  if(live?.choices?.length && !result.dpi) result.dpi='experimental';
  if(d.capabilities?.includes('sc590')&&!d.ambiguous)result.dpi=result.pollRate=result.battery='protocol-based';
  if(live?.intervals?.length && !result.pollRate) result.pollRate='experimental';
  if(live?.controls?.length && !result.buttons) result.buttons='experimental';
  if(live?.profileCount && !result.onboardMemory) result.onboardMemory='protocol-based';
  if(live?.macroSlots) result.macros='protocol-based';
  if(live?.layers) {result.layers='protocol-based';result.keys=result.onboardMemory='experimental';}
  if(d.protocol==='hero68') result.perKeyRgb='experimental';
  if(live?.effects?.length) result.rgb=result.onboardMemory='experimental';
  return result;
}
export function nativeCapabilities(model:DeviceModel) {
  const f=model.features;
  const result:Capabilities={profiles:'protocol-based'};
  const status=model.verified?'protocol-based':'experimental';
  if(f.dpi) result.dpi=status;
  if(f.buttons) result.buttons=status;
  if(f.lighting) result.rgb=status;
  if(f.keymap) result.keys=status;
  if(f.fnLayer) result.layers=status;
  if(f.perkey) result.perKeyRgb=status;
  if(f.macros) result.macros=status;
  if(f.screen) result.screen=status;
  if(f.battery) result.battery=status;
  if(model.protocol==='aula04'){
    if(f.lighting) result.rgb='experimental';
    if(f.perkey) result.perKeyRgb='experimental';
  }
  return result;
}
