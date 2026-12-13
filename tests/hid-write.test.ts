import { expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ write: vi.fn() }));
vi.mock('node-hid', () => ({ default: { HIDAsync: { open: async () => ({ on: () => undefined, write: mock.write, close: async () => undefined }) } } }));
import { HidPort } from '../src/main/hid/transport';

it('rejects a short HID output write instead of reporting a complete frame', async () => {
  const port = await HidPort.open({ path: 'fake-screen', vendorId: 0x0c45, productId: 0x800a, release: 1, interface: 2 });
  mock.write.mockResolvedValue(64);
  await expect(port.write(0, new Uint8Array(4096))).rejects.toThrow('64/4097');
  mock.write.mockResolvedValue(4097);
  await expect(port.write(0, new Uint8Array(4096))).resolves.toBeUndefined();
  expect(mock.write.mock.calls.at(-1)![0].length).toBe(4097);
  await port.close();
});
