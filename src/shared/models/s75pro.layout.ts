// AULA S75 Pro key layout: positions and indices taken from the vendor driver's rgb-keyboard.xml.
// x/y/w/h are in the vendor's 800x300 keyboard image space; idx = keymap slot, light = LED slot.
import type { KeyDef } from '../types';

import layout from './s75pro.layout.json';
export const S75PRO_KEYS: KeyDef[] = layout.keys;
