export interface Gear {
  id: string;
  name: string;
  photo: string;
  link: 'USB' | 'LIGHTSPEED' | 'Bluetooth' | '2.4 GHz';
  driver: 'g403' | 'rk84' | 'aj' | 'g435' | 'hc' | 'bt';
  battery?: number | null;
  pid: number;
}
export type GearAction =
  | { type: 'battery' }
  | { type: 'rgb'; color: string; mode: 'off' | 'static' | 'cycle' | 'breathe' | 'device'; zone: number }
  | { type: 'eq' | 'export'; gains: number[] }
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
