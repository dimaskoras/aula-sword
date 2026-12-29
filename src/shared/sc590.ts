export interface ScSettings {
  sc590:true;
  battery:number|null;
  polling:number|null;
  active:number|null;
  values:number[];
  sensor:number;
}
export type ScAction={type:'sc590';confirmed?:boolean} & (
  {op:'read'} | {op:'rate';hz:number} | {op:'activate';index:number} | {op:'edit';index:number;dpi:number}
);
export const scLimits=(index:number)=>index===5?{step:200,max:20000}:{step:100,max:12000};
export const scName='AULA SC590 Pro';
export const scProduct=/^(?:AULA[ _-]*)?SC[ _-]*590[ _-]*PRO(?:[ _-]*(?:BT|Bluetooth|Gaming|Mouse|Receiver|Dongle|2\.4G(?:Hz)?|Wireless|Wired|USB))*$/i;
