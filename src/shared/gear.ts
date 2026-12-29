export interface Gear {
  id: string;
  name: string;
  nickname?: string;
  legacyId?: string;
  physicalId?: string;
  ambiguous?: boolean;
  slot?: number;
  protocol?: import('./hardware').Protocol;
  photo: string;
  link: 'USB' | 'LIGHTSPEED' | 'Bluetooth' | '2.4 GHz' | 'Windows audio';
  driver: 'g403' | 'rk84' | 'aj' | 'yjx' | 'g435' | 'hc' | 'bt' | 'generic';
  vid?: number;
  kind?: 'mouse' | 'keyboard' | 'headset' | 'other';
  brand?: string;
  capabilities?: string[];
  battery?: number | null;
  measured?: string;
  pid: number;
}
export type MouseProfile = {
  stages: number[];
  buttons: number[];
  rate: number;
  main: number;
  shift: number;
  crc: number;
  current: number;
  interval: number;
  mask: number;
};
export type MixRow = { pid: number; name: string; level: number };
export type GearResult =
  | import('./sc590').ScSettings
  | {direct:boolean; modes:string[]}
  | import('./hardware').HardwareInfo
  | number
  | boolean
  | string
  | void
  | MouseProfile
  | MixRow[]
  | import('./yjx').YjxMouseConfig;
export type GearAction =
  | import('./sc590').ScAction
  | {type:'hardware'; command:import('./hardware').HardwareCommand; experimental?:boolean}
  | {type:'experimental'; enabled:boolean}
  | { type: 'ioInput' | 'diagnostic' | 'windows' | 'aulaSupport' | 'supportPage' }
  | {type:'openRgb';mode?:string}
  | { type: 'yjx'; config?: import('./yjx').YjxMouseConfig }
  | { type: 'profile'; save?: MouseProfile; restore?: boolean }
  | { type: 'dpi' | 'rate' | 'micLevel'; value: number }
  | { type: 'mix'; pid: number; value: number }
  | { type: 'rkColors'; colors: Record<number, string>; brightness: number; speed: number; sleep: number }
  | { type: 'rkKeys'; keys: Record<number, number> }
  | { type: 'rkEffect'; effect: number; color: string; speed: number; brightness: number; sleep: number }
  | { type: 'ajDpi'; slot: number; stages: number[]; active: number }
  | { type: 'ajKey'; slot: number; key: number; usage: number; mods: number }
  | { type: 'battery' }
  | {
      type: 'rgb';
      color: string;
      mode: 'off' | 'static' | 'cycle' | 'breathe' | 'device';
      zone: number;
      persist?: boolean;
    }
  | { type: 'eq' | 'export' | 'apo'; gains: number[] }
  | { type: 'volume' | 'mute'; value: number }
  | { type: 'sound' | 'mic' }
  | { type: 'lights' | 'sidetone'; value: number };
export const bands = [20, 50, 125, 250, 500, 1000, 2500, 5000, 10000, 20000];
export const headsets: Record<number, string> = {
  0x0acb: 'G435',
  0x0adf: 'G435',
  0x0ac4: 'G535',
  0x0a66: 'G533',
  0x0b18: 'G522',
  0x0a5b: 'G933',
  0x0a87: 'G935',
  0x0a1f: 'G930',
  0x0ab5: 'G733',
  0x0afe: 'G733',
  0x0b1f: 'G733',
  0x0aa7: 'G PRO',
  0x0aaa: 'G PRO X',
  0x0aba: 'G PRO X',
  0x0afb: 'G PRO X 2',
  0x0afc: 'G PRO X 2',
  0x0af7: 'G PRO X 2',
  0x0b45: 'G PRO X 3',
};
export const nativeEq = (pid: number) => [0x0b18, 0x0b45].includes(pid);
export const hasLights = (pid: number) => [0x0b18, 0x0a5b, 0x0a87, 0x0ab5, 0x0afe, 0x0b1f].includes(pid);
