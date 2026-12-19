import { describe, it, expect } from 'vitest';
import { hidFromDomCode } from '../src/shared/keycodes';
import { keymapBlock } from '../src/shared/protocols/aula04';
import { matrixBlock } from '../src/shared/protocols/g5kb';
import { F75_KEYS, F75_EXTRA } from '../src/shared/models/f75.layout';
import { MODELS } from '../src/shared/models';
import { identify } from '../src/main/gear';
import { decodeConfig, encodeWrite, READ_CONFIG } from '../src/shared/yjx';
import type { Device } from 'node-hid';

describe('function row reset and assignment', () => {
  for (const model of MODELS.filter((m) => m.kind === 'keyboard'))
    it(model.id + ' reports F1-F12 HID usages and clears Alt bindings', () => {
      for (let i = 1; i <= 12; i++) {
        const code = hidFromDomCode('F' + i)!;
        expect(code).toBe(57 + i);
        const k = model.layout!.find((x) => x.name === 'F' + i)!;
        expect(k.code).toBe(code);
        const map = { [code]: { type: 'key' as const, mods: 4, code } };
        if (model.id === 'f75') {
          const block = matrixBlock(F75_KEYS, map, new Map(), 128, F75_EXTRA);
          expect([...block.slice(k.idx * 4, k.idx * 4 + 4)]).toEqual([0, 4, code, 0]);
          expect([
            ...matrixBlock(F75_KEYS, {}, new Map(), 128, F75_EXTRA).slice(k.idx * 4, k.idx * 4 + 4),
          ]).toEqual([0, 0, code, 0]);
        } else {
          expect([...keymapBlock(model.layout!, map).slice(k.idx * 4, k.idx * 4 + 4)]).toEqual([2, 4, code, 0]);
          expect([...keymapBlock(model.layout!, {}).slice(k.idx * 4, k.idx * 4 + 4)]).toEqual([0, 0, 0, 0]);
        }
      }
    });
});
it('discovers catalog peripherals and rejects uncataloged HID collections', () => {
  for (const v of [0xa8a4, 0xa8a5])
    expect(identify({ vendorId: v, productId: 0x2255, usagePage: 0xff01 } as Device)?.driver).toBe('yjx');
  expect(
    identify({ vendorId: 0x0951, productId: 123, usagePage: 1, usage: 2, product: 'HyperX Mouse' } as Device),
  ).toBeUndefined();
  expect(identify({ vendorId: 0x046d, productId: 0xc08f, usagePage: 1, usage: 6, product: 'Logitech Logitech' } as Device)).toBeUndefined();
  expect(identify({ vendorId: 0x046d, productId: 0xc08f, usagePage: 0xff00, usage: 2 } as Device)?.name).toBe('Logitech G403 HERO');
  expect(identify({ vendorId: 0x046d, productId: 0xc52b, usagePage: 1, usage: 6, product: 'Unified Virtual' } as Device)).toBeUndefined();
  expect(identify({ vendorId: 0x1234, productId: 0x5678, usagePage: 1, usage: 2, product: 'HIDI2C Device' } as Device)).toBeUndefined();
  expect(identify({ vendorId: 0x1038, productId: 0x1260, usagePage: 0xff00 } as Device)?.driver).toBe('hc');
});
it('preserves YJX unknown fields during a settings write', () => {
  const bytes = new Uint8Array(64);
  bytes.set(READ_CONFIG);
  bytes[10] = 4;
  bytes[11] = 6;
  bytes[12] = 2;
  bytes[30] = 77;
  bytes[51] = 4;
  bytes[52] = 5;
  for (let i = 0; i < 6; i++) {
    bytes[13 + 2 * i] = 0x20;
    bytes[14 + 2 * i] = 0x03;
  }
  const config = decodeConfig(bytes);
  const next = encodeWrite(bytes, { ...config, pollingRate: 500 });
  expect(next[30]).toBe(77);
  expect(next[10]).toBe(3);
});
