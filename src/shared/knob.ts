import type { KeyAction } from './types';

export const KNOB_KEYS = { press: 0xad, left: 0xae, right: 0xaf } as const;
export type KnobGesture = keyof typeof KNOB_KEYS;
export type KnobBindings = Partial<Record<KnobGesture, KeyAction>>;

export const KNOB_LABELS: Record<KnobGesture, string> = {
  press: 'Нажатие',
  left: 'Поворот влево',
  right: 'Поворот вправо',
};

export function knobGesture(report: Uint8Array, link: 'usb' | '2.4g'): KnobGesture | undefined {
  if (report.length !== 3 || report[0] !== (link === 'usb' ? 3 : 1) || report[2] !== 0) return;
  if (report[1] === 0xe2) return 'press';
  if (report[1] === 0xea) return 'left';
  if (report[1] === 0xe9) return 'right';
}
