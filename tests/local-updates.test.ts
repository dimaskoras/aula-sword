import { expect, it, vi } from 'vitest';
import { DEFAULT_PREFS } from '../src/shared/ipc';
import { setupUpdater, check, download, getState, install } from '../src/main/updater';
const engine = vi.hoisted(() => {
  const handlers: Record<string, (info: object) => void> = {};
  return {
    on: (name: string, fn: (v: object) => void) => {
      handlers[name] = fn;
    },
    checkForUpdates: vi.fn(async () => {
      handlers['update-available']({ version: '1.0.1' });
      return { isUpdateAvailable: true };
    }),
    downloadUpdate: vi.fn(async () => {
      handlers['update-downloaded']({ version: '1.0.1' });
    }),
    quitAndInstall: vi.fn(),
  };
});
vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '1.0.0' } }));
vi.mock('electron-updater', () => ({ autoUpdater: engine }));
it('installs only downloaded releases, and honours manual checks', async () => {
  setupUpdater(
    () => null,
    () => ({ ...DEFAULT_PREFS, autoDownload: false, updateInterval: 'never' }),
  );
  install();
  expect(engine.quitAndInstall).not.toHaveBeenCalled();
  expect((await check()).status).toBe('available');
  expect(engine.downloadUpdate).not.toHaveBeenCalled();
  await download();
  expect(getState().status).toBe('ready');
  install();
  expect(engine.quitAndInstall).toHaveBeenCalledOnce();
});
