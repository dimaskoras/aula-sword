import type { DeviceModel } from '../types';
import { R75 } from './r75';
import { QK75 } from './qk75';
import { S75PRO } from './s75pro';
import { SC900 } from './sc900';
import { F75 } from './f75';
import { F75MAX } from './f75max';
import { L99 } from './l99';

export const MODELS: DeviceModel[] = [S75PRO, L99, SC900, F75, F75MAX, QK75, R75];

export const modelById = (id: string): DeviceModel | undefined => MODELS.find((m) => m.id === id);

export const modelForIds = (vendorId: number, productId: number): DeviceModel | undefined =>
  MODELS.find((m) => m.usb.some((u) => u.vendorId === vendorId && u.productId === productId));

/** A product descriptor outranks a remembered receiver pairing. */
export function resolveModel(candidates: DeviceModel[], product: string,
  paired: (models: DeviceModel[]) => DeviceModel | undefined): DeviceModel | undefined {
  const named = candidates.filter(m => m.productMatch && new RegExp(m.productMatch, 'i').test(product));
  if (candidates.some(m => m.protocol === 'aula04') && /(?:unified|virtual)/i.test(product)) return undefined;
  if (named.length === 1) return named[0];
  if (named.length > 1) return undefined;
  if (candidates.some(m => m.protocol === 'aula04') && /[a-z][ _-]*[0-9]{2}/i.test(product)) return undefined;
  if (candidates.length === 1) return candidates[0];
  return paired(candidates);
}
