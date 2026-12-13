import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS } from '../src/shared/ipc';

const engine = vi.hoisted(() => {
  const handlers: Record<string, (info: object) => void> = {};
  return {
    on: (name: string, fn: (v: object) => void) => { handlers[name] = fn; },
    checkForUpdates: vi.fn(async () => {
      handlers['update-available']({ version: '1.0.4' });
      return { isUpdateAvailable: true };
    }),
    downloadUpdate: vi.fn(async () => { handlers['update-downloaded']({ version: '1.0.4' }); }),
    quitAndInstall: vi.fn(),
  };
});
vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '1.0.3' } }));
vi.mock('electron-updater', () => ({ autoUpdater: engine }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubEnv('LOCALAPPDATA', '');
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it('downloads and starts a silent restart after one click with auto-update disabled', async () => {
  const updater = await import('../src/main/updater');
  const quitting = vi.fn();
  updater.setupUpdater(
    () => null,
    () => ({ ...DEFAULT_PREFS, autoDownload: false, updateInterval: 'never' }),
    () => true,
    quitting,
  );
  updater.install();
  await vi.advanceTimersByTimeAsync(7500);
  expect(engine.checkForUpdates).not.toHaveBeenCalled();
  expect(engine.quitAndInstall).not.toHaveBeenCalled();
  expect((await updater.check()).status).toBe('ready');
  expect(engine.downloadUpdate).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1500);
  expect(updater.getState().status).toBe('installing');
  expect(quitting).toHaveBeenCalledWith(true);
  expect(engine.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
});

it('downloads automatically and waits until an active screen transfer finishes', async () => {
  const updater = await import('../src/main/updater');
  let uploading = true;
  updater.setupUpdater(
    () => null,
    () => ({ ...DEFAULT_PREFS, autoDownload: true, updateInterval: 'daily' }),
    () => !uploading,
    vi.fn(),
  );
  await vi.advanceTimersByTimeAsync(10_000);
  expect(updater.getState().status).toBe('ready');
  expect(engine.downloadUpdate).toHaveBeenCalledOnce();
  expect(engine.quitAndInstall).not.toHaveBeenCalled();
  uploading = false;
  await vi.advanceTimersByTimeAsync(1500);
  expect(engine.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
});
