import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ open: vi.fn(), feature: vi.fn(), devices: vi.fn() }));
vi.mock('../src/main/hid/transport', () => ({
  HidPort: { open: mocks.open }, hasFeatureReport: mocks.feature, listDevices: mocks.devices,
  pathIface: (d: { interface: number }) => d.interface, hex: () => '', sleep: async () => undefined, waitPrecise: async () => undefined,
}));
import { selectS75Screen } from '../src/shared/screenInterface';
import { Aula04Driver } from '../src/main/hid/drivers/aula04Driver';
import { S75PRO } from '../src/shared/models/s75pro';

const main = { path: 'mi_03', vendorId: 0x0c45, productId: 0x800a, release: 1, interface: 3, usagePage: 0xff13, usage: 1 };
const screen = { path: 'mi_02', vendorId: 0x0c45, productId: 0x800a, release: 1, interface: 2, usagePage: 0xff68, usage: 0x61 };
it('chooses only the observed screen collection and refuses missing or ambiguous matches', () => {
  expect(selectS75Screen([main, screen])).toBe(screen);
  expect(() => selectS75Screen([main])).toThrow();
  expect(() => selectS75Screen([screen, { ...screen, path: 'second-mi_02' }])).toThrow('Неоднозначный');
});
it('opens the screen for inspection without any discovery or feature writes', async () => {
  const writes = vi.fn(() => { throw new Error('Diagnostic must never write'); });
  const port = (info: typeof main) => ({ info, path: info.path, opened: true, write: writes, sendFeature: writes,
    exclusive: async (f: () => Promise<unknown>) => f(), close: async () => undefined });
  mocks.feature.mockImplementation(async (d) => d.interface === 3);
  mocks.open.mockImplementation(async (d) => port(d));
  mocks.devices.mockReturnValue([main, screen]);
  // The screen was absent at attach time and appeared later.
  const driver = await Aula04Driver.attach({ ...S75PRO, features: { ...S75PRO.features, perkey: false } }, [main], { log: vi.fn(), onStatus: () => undefined });
  expect(driver).not.toBeNull();
  const result = await driver!.inspectScreen();
  expect(result.opened).toBe(true); expect(result.interface).toBe(2); expect(result.transferVerified).toBe(false);
  expect(writes).not.toHaveBeenCalled();
  await driver!.close();
});

it('preserves the pre-weather GIF priming and full transfer sequence even if a pacing reply is absent', async () => {
  let command: Uint8Array = new Uint8Array(64);
  const events: string[] = [];
  const output = vi.fn(async (_id: number, data: Uint8Array) => { events.push('output'); return data; });
  const commands: number[] = [];
  const log = vi.fn();
  const base = (info: typeof main) => ({ info, path: info.path, opened: true,
    exclusive: async (f: () => Promise<unknown>) => f(), close: async () => undefined });
  mocks.feature.mockResolvedValue(true); mocks.devices.mockReturnValue([main, screen]);
  mocks.open.mockImplementation(async (info) => info.interface === 3 ? {
    ...base(info),
    sendFeature: async (_id: number, bytes: Uint8Array) => { command = bytes; commands.push(bytes[1]); events.push(`cmd:${bytes[1]}`); },
    getFeature: async () => { const reply = Buffer.alloc(65); reply.set(command, 1); reply[4] = 1; return reply; },
  } : { ...base(info), flushInput: () => undefined, write: output, nextInput: async () => null });
  const driver = await Aula04Driver.attach({ ...S75PRO, features: { ...S75PRO.features, perkey: false } }, [main], { log, onStatus: () => undefined });
  await driver!.uploadScreen([{ pixels: new Uint8Array(64800).fill(0x31), delayMs: 100 }]);
  expect(output).toHaveBeenCalledTimes(17); // one legacy priming report, then 16 data pages
  expect(output.mock.calls[0][1].every((x) => x === 0xff)).toBe(true);
  expect(events.slice(0, 3)).toEqual(['output', 'cmd:24', 'cmd:114']);
  expect(commands).toEqual([0x18, 0x72, 0x02]);
  expect(output.mock.calls[1][1][0]).toBe(1);
  expect(output.mock.calls[1][1][256]).toBe(0x31);
  expect(log.mock.calls.some((x) => String(x[1]).includes('display unverified'))).toBe(true);
  // Read-only inspection must not consume or repeat upload initialization.
  await driver!.inspectScreen();
  await driver!.uploadScreen([{ pixels: new Uint8Array(64800), delayMs: 100 }]);
  expect(output).toHaveBeenCalledTimes(33);
  await driver!.close();
});

it('keeps the F75 Max square display separate from an attached S75 Pro', async () => {
  const { F75MAX } = await import('../src/shared/models/f75max');
  const product = 'AULA F75Max';
  const output = vi.fn(async (_id: number, _bytes: Uint8Array) => undefined);
  const opened: string[] = [];
  mocks.feature.mockResolvedValue(true);
  mocks.devices.mockReturnValue([{ ...screen, product: 'AULA-S75Pro' }, { ...screen, product, path: 'max-mi_02' }]);
  mocks.open.mockImplementation(async info => {
    opened.push(info.path);
    return { info, path: info.path, opened: true, exclusive: (fn: () => Promise<void>) => fn(),
      sendFeature: async () => undefined, getFeature: async () => Buffer.alloc(65),
      write: output, flushInput: () => undefined, nextInput: async () => null, close: async () => undefined };
  });
  const driver = await Aula04Driver.attach({ ...F75MAX, features: { ...F75MAX.features, perkey: false } },
    [{ ...main, product }], { log: vi.fn(), onStatus: () => undefined });
  await driver!.uploadScreen([{ pixels: new Uint8Array(32768).fill(7), delayMs: 100 }]);
  expect(opened).toEqual(['mi_03', 'max-mi_02']);
  expect(output).toHaveBeenCalledTimes(9);
  expect([...output.mock.calls[0][1].slice(0, 3)]).toEqual([1, 50, 0]);
  expect(output.mock.calls[0][1][256]).toBe(7);
  await driver!.close();
});
