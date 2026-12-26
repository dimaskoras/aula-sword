export const features = {
  0x2201: 'ADJUSTABLE_DPI', 0x8060: 'REPORT_RATE', 0x8100: 'ONBOARD_PROFILES',
  0x8070: 'COLOR_LED_EFFECTS', 0x8071: 'RGB_EFFECTS', 0x8080: 'PER_KEY_LIGHTING',
  0x8081: 'PER_KEY_LIGHTING_V2', 0x1000: 'BATTERY', 0x1004: 'UNIFIED_BATTERY', 0x1b04: 'REPROG_CONTROLS_V4',
};
export type Protocol = 'hidpp' | 'via' | 'g5' | 'hero68';
export type HardwareInfo = {
  protocol: Protocol; features: string[]; battery?: number; slot?: number;
  dpi?: number; choices?: number[]; rate?: number; intervals?: number[];
  controls?: {cid:number; current:number; targets:number[]}[];
  layers?:number; rows?:number; cols?:number; codes?: number[]; layer?:number;
  effect?:number; brightness?:number; speed?:number; effects?:number[];
  zones?:number; profileCount?:number; profileMode?:'onboard'|'host';
  currentProfile?: number; profileStages?: number[]; macroSlots?:number; macroBytes?:number;
};
export type HardwareCommand =
  | {op:'paint'; colors:string[]}
  | {op:'inspect'; layer?:number}
  | {op:'dpi'|'rate'; value:number}
  | {op:'remap'; cid:number; target:number}
  | {op:'light'; effect:number; brightness:number; speed:number}
  | {op:'key'; layer:number; row:number; col:number; previous:number; code:number};
export function validInt(v: number, min: number, max: number) {
  if (!Number.isInteger(v) || v < min || v > max) throw Error('Unsupported value');
  return v;
}
