import { describe, expect, it, vi } from 'vitest';
import { identify, batteryValue, curve } from '../src/main/gear';
import { g403, ajFrame, rkFrames, parseColor } from '../src/main/hid/gearLighting';
import { nativeEq } from '../src/shared/gear';
import type { Device } from 'node-hid';

describe('peripheral discovery', () => {
  const usb = (productId: number, usagePage: number, usage = 2) =>
    identify({ vendorId: 0x046d, productId, usagePage, usage } as Device);
  it('only uses G403 long collection', () => {
    expect(usb(0xc08f, 0xff00)?.driver).toBe('g403');
    expect(usb(0xc08f, 0xff00, 1)).toBeUndefined();
    expect(usb(0xc08f, 1)).toBeUndefined();
  });
  it('separates receiver revisions from unsupported interfaces', () => {
    expect(usb(0x0acb, 0xffc0)?.driver).toBe('g435');
    expect(usb(0x0adf, 0xff00)?.driver).toBe('g435');
    expect(usb(0x0acb, 0xff00)?.driver).toBe('g435');
    expect(usb(0x0ac4, 1)?.name).toContain('G535');
    expect(nativeEq(0x0acb)).toBe(false);
  });
  it('rejects other mouse interfaces', () => {
    const mouse = { vendorId: 0x3151, productId: 0x5007, usagePage: 0xffff, usage: 2 } as Device;
    expect(identify(mouse)?.driver).toBe('aj');
    expect(identify({ ...mouse, usage: 1 })).toBeUndefined();
  });
});
describe('audio', () => {
  it('preserves zero, rejects missing values and impossible measurements', () => {
    expect(batteryValue('0% (3200 mV)\r\n', true)).toBe(0);
    expect(batteryValue('DEVICE_0_BATTERY_LEVEL="82"\r\n')).toBe(82);
    for (const s of [
      '',
      'DEVICE_0_BATTERY_LEVEL=101',
      'DEVICE_0_BATTERY_STATUS=BATTERY_UNAVAILABLE\nDEVICE_0_BATTERY_LEVEL=0',
    ])
      expect(() => batteryValue(s)).toThrow();
  });
  it('limits preamp and rejects injection', () => {
    expect(curve([4, ...Array(9).fill(0)])).toContain('Preamp: -4 dB');
    expect(() => curve(Array(10).fill(7))).toThrow();
    expect(() => curve(Array(10).fill('Include: x'))).toThrow();
  });
});
describe('lighting packets', () => {
  it('encodes AJ white with a 7-bit checksum', () => {
    const data = ajFrame([255, 255, 255]);
    expect(data.length).toBe(65);
    expect([...data.subarray(0, 9)]).toEqual([5, 7, 1, 4, 5, 7, 250, 250, 250]);
    expect(data[64]).toBe(6);
    expect(() => parseColor('#0000zz')).toThrow();
  });
  it('preserves RK headers across frame boundaries', () => {
    const packets = rkFrames([1, 2, 3]);
    expect(packets).toHaveLength(7);
    packets.forEach((f, i) => expect([...f.subarray(0, 3)]).toEqual([10, 7, i + 1]));
    expect(packets.flatMap((f, i) => [...f.subarray(i ? 3 : 5)]).filter(Boolean)).toHaveLength(84 * 3);
  });
  it('queries feature indexes and addresses only the selected G403 zone', async () => {
    const replies = [
      [14],
      [2],
      [0, 0, 1, 2],
      [0, 0, 0, 0],
      [0, 1, 0, 1],
      [1, 0, 2, 2],
      [1, 0, 0, 0],
      [1, 1, 0, 1],
      [],
      [],
    ];
    let last: Uint8Array;
    const write = vi.fn(async (_id: number, data: Uint8Array) => {
      last = data;
    });
    const nextInput = async () => {
      const out = Buffer.alloc(20);
      out.set([17, ...last.subarray(0, 3), ...replies.shift()!]);
      return out;
    };
    await g403({ write, nextInput }, { type: 'rgb', mode: 'static', color: '#abcdef', zone: 1 });
    expect([...write.mock.calls.at(-1)![1].subarray(0, 9)]).toEqual([255, 14, 55, 1, 1, 171, 205, 239, 2]);
  });
  it('fails closed without a HID++ response', async () => {
    const write = vi.fn(async () => {});
    await expect(g403({ write, nextInput: async () => null })).rejects.toThrow();
    expect(write).toHaveBeenCalledTimes(1);
  });
});
