import { expect, it } from 'vitest';
import { MODELS, resolveModel } from '@shared/models';
import { F75MAX } from '@shared/models/f75max';

it('uses USB product identity before remembered keyboard or receiver defaults', () => {
  const shared = MODELS.filter(m => m.protocol === 'aula04');
  const identify = (product: string) => resolveModel(shared, product, () => shared[0])?.id;
  for (const name of ['AULA F75Max', 'AULA-F75 MAX', 'F75_Max']) expect(identify(name)).toBe('f75max');
  expect(identify('AULA-S75Pro')).toBe('s75pro');
  expect(identify('AULA L99')).toBe('l99');
  expect(identify('AULA F87')).toBeUndefined();
  expect(resolveModel(shared, '2.4G Dongle', () => undefined)).toBeUndefined();
});

it('addresses F75 Max keys independently of the F75 and S75 matrices', () => {
  const keys = F75MAX.layout!;
  expect(new Set(keys.map(k => k.idx)).size).toBe(80);
  expect(keys.find(k => k.code === 0x2a)?.idx).toBe(103);
  expect(keys.find(k => k.code === 0x4c)?.light).toBe(119);
});
