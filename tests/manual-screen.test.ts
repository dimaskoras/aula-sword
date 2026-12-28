import { expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ app: {} }));
vi.mock('../src/main/hid/transport', () => ({}));
import { DeviceManager } from '../src/main/hid/manager';
import { S75PRO } from '../src/shared/models/s75pro';
import { F75MAX } from '../src/shared/models/f75max';
import { screenRect } from '../src/shared/screenFrames';

for (const model of [S75PRO, F75MAX]) {
  it(model.id + ' crops to the TFT and dispatches only confirmed manual USB frames', async () => {
    const { width, height, maxFrames } = model.screen!;
    const bitmap = { width: 400, height: 200 };
    expect(screenRect(bitmap, width, height, 'cover', { x: 1, y: 0 }))
      .toEqual([width - height * 2, 0, height * 2, height]);
    expect(screenRect(bitmap, width, height, 'fit', { x: 1, y: 0 }))
      .toEqual([0, (height - width / 2) / 2, width, width / 2]);
    const manager = new DeviceManager();
    const driver = { model, link: 'usb', call: vi.fn() };
    (manager as unknown as { drivers: Map<string, typeof driver> }).drivers.set('k', driver);
    const frames = [60, 120].map(delayMs => ({ delayMs, pixels: new Uint8Array(width * height * 2) }));
    const upload = (data: unknown = frames, slot = 1) => manager.call('k', 'uploadScreen', [data, slot, 'manual']);
    if (!model.verified) {
      await expect(upload()).rejects.toThrow('Experimental');
      await manager.call('k', 'allowExperimental', [true]);
    }
    await expect(upload()).resolves.toBe(false);
    manager.confirmScreen = vi.fn(async () => true);
    await expect(manager.call('k', 'uploadScreen', [frames, 1])).rejects.toThrow();
    await expect(upload([], 1)).rejects.toThrow();
    await expect(upload(frames, 2)).rejects.toThrow();
    await expect(upload(Array(maxFrames + 1).fill(frames[0]))).rejects.toThrow();
    await expect(upload([{ pixels: new Uint8Array(2), delayMs: 100 }])).rejects.toThrow();
    await expect(manager.call('k', 'setMacros', [])).rejects.toThrow();
    driver.link = 'dongle';
    await expect(upload()).rejects.toThrow();
    expect(manager.confirmScreen).not.toHaveBeenCalled();
    expect(driver.call).not.toHaveBeenCalled();
    driver.link = 'usb';
    await expect(upload()).resolves.toBe(true);
    expect(driver.call).toHaveBeenCalledWith('uploadScreen', [frames, 1]);
    expect(driver.call).toHaveBeenCalledTimes(1);
  });
}
