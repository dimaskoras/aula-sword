import { app, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { CH, type AppPrefs, type UpdateState } from '@shared/ipc';

export const consumeStartHidden = () => false;
let prefs: (() => AppPrefs) | undefined;
let notify: (() => BrowserWindow | null) | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let state: UpdateState = { status: 'idle', current: app.getVersion() };
export const getState = () => state;
function report(status: UpdateState['status'], fields: Partial<UpdateState> = {}) {
  state = { current: app.getVersion(), status, checkedAt: Date.now(), ...fields };
  const win = notify?.();
  if (win && !win.isDestroyed()) win.webContents.send(CH.UPDATE_EVENT, state);
}
const failed = () =>
  report('error', { error: 'Не удалось получить обновление. Проверьте доступ к GitHub и повторите проверку.' });
export function setupUpdater(getWin: () => BrowserWindow | null, getPrefs: () => AppPrefs) {
  notify = getWin;
  prefs = getPrefs;
  if (!app.isPackaged || process.env.AULA_SIM_ONLY) return;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.autoDownload = false;
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.on('error', failed);
  autoUpdater.on('update-available', (info) => report('available', { latest: info.version }));
  autoUpdater.on('update-not-available', () => report('upToDate'));
  autoUpdater.on('download-progress', (p) =>
    report('downloading', { latest: state.latest, progress: Math.round(p.percent) }),
  );
  autoUpdater.on('update-downloaded', (info) => report('ready', { latest: info.version }));
  applyPrefs();
  if (timer)
    setTimeout(() => {
      if (timer && state.status === 'idle') void check();
    }, 7000);
}
export function applyPrefs() {
  if (timer) clearInterval(timer);
  timer = undefined;
  if (!prefs || !app.isPackaged || process.env.AULA_SIM_ONLY) return;
  autoUpdater.autoInstallOnAppQuit = prefs().autoDownload;
  if (prefs().updateInterval !== 'never') timer = setInterval(() => void check(), 86400000);
}
export async function check(): Promise<UpdateState> {
  if (['checking', 'downloading', 'ready'].includes(state.status)) return state;
  if (!app.isPackaged || process.env.AULA_SIM_ONLY) {
    report('error', { error: 'Проверка доступна в установленном приложении.' });
    return state;
  }
  report('checking');
  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result) failed();
    else if (result.isUpdateAvailable && prefs?.().autoDownload) await download();
  } catch {
    failed();
  }
  return state;
}
export async function download() {
  if (state.status !== 'available') return;
  report('downloading', { latest: state.latest, progress: 0 });
  try {
    await autoUpdater.downloadUpdate();
  } catch {
    failed();
  }
}
export function install() {
  if (state.status === 'ready') autoUpdater.quitAndInstall(false, true);
}
