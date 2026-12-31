import {rememberPin} from './taskbar';
import { app, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CH, type AppPrefs, type UpdateState } from '@shared/ipc';

export const consumeStartHidden = () => false;
let prefs: (() => AppPrefs) | undefined;
let notify: (() => BrowserWindow | null) | undefined;
let canRestart = () => true;
let setQuitting = (_: boolean) => {};
let dailyTimer: ReturnType<typeof setInterval> | undefined;
let restartTimer: ReturnType<typeof setTimeout> | undefined;
let manual = false;
let state: UpdateState = { status: 'idle', current: app.getVersion() };

export const getState = () => state;
function report(status: UpdateState['status'], fields: Partial<UpdateState> = {}) {
  state = { current: app.getVersion(), status, checkedAt: Date.now(), ...fields };
  const win = notify?.();
  if (win && !win.isDestroyed()) win.webContents.send(CH.UPDATE_EVENT, state);
}

function failed(error = 'Не удалось скачать обновление. Проверьте доступ к GitHub и повторите попытку.') {
  if (state.status === 'installing') setQuitting(false);
  manual = false;
  report('error', { error });
}

function cleanOldDownloads() {
  const local = process.env.LOCALAPPDATA;
  if (!local) return;
  const current = app.getVersion();
  const cache = join(local, 'swordry-updater');
  const pending = join(cache, 'pending');
  const obsolete = (file: unknown) => {
    if (typeof file !== 'string') return false;
    const match = /^Sword(?:ry)?-Setup-(\d+\.\d+\.\d+)\.exe(?:\.blockmap)?$/i.exec(file);
    return !!match && match[1].localeCompare(current, 'en', { numeric: true }) <= 0;
  };
  for (const dir of [cache, pending]) {
    try {
      for (const file of readdirSync(dir)) {
        if (obsolete(file)) rmSync(join(dir, file), { force: true });
      }
    } catch { /* Missing or locked cache files can be left for the next launch. */ }
  }
  try {
    const metadata = join(pending, 'update-info.json');
    if (obsolete(JSON.parse(readFileSync(metadata, 'utf8')).fileName)) rmSync(metadata, { force: true });
  } catch { /* The updater creates its metadata when it downloads a release. */ }
}

export function setupUpdater(
  getWin: () => BrowserWindow | null,
  getPrefs: () => AppPrefs,
  restartAllowed: () => boolean,
  onQuitting: (quitting: boolean) => void,
) {
  notify = getWin;
  prefs = getPrefs;
  canRestart = restartAllowed;
  setQuitting = onQuitting;
  if (!app.isPackaged || process.env.AULA_SIM_ONLY) return;
  cleanOldDownloads();
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.on('error', () => {
    failed(state.status === 'installing' ? 'Не удалось запустить обновление. Повторите попытку.' : undefined);
  });
  autoUpdater.on('update-available', (info) => report('available', { latest: info.version }));
  autoUpdater.on('update-not-available', () => { manual = false; report('upToDate'); });
  autoUpdater.on('download-progress', (p) =>
    report('downloading', { latest: state.latest, progress: Math.round(p.percent) }),
  );
  autoUpdater.on('update-downloaded', (info) => {
    report('ready', { latest: info.version });
    queueRestart();
  });
  applyPrefs();
  setTimeout(() => {
    if (dailyTimer && state.status === 'idle') void runCheck(false);
  }, 7000);
}

const automatic = () => prefs?.().autoDownload === true && prefs?.().updateInterval !== 'never';

export function applyPrefs() {
  if (dailyTimer) clearInterval(dailyTimer);
  dailyTimer = undefined;
  if (!app.isPackaged || process.env.AULA_SIM_ONLY) return;
  if (automatic()) {
    dailyTimer = setInterval(() => void runCheck(false), 86400000);
    if (state.status === 'ready') queueRestart();
    if (state.status === 'available') void download();
  }
}

export const check = () => runCheck(true);

async function runCheck(requested: boolean): Promise<UpdateState> {
  if (!app.isPackaged || process.env.AULA_SIM_ONLY) {
    failed('Обновление доступно в установленном приложении.');
    return state;
  }
  if (requested) manual = true;
  if (state.status === 'ready') queueRestart();
  if (state.status === 'available') {
    await download();
    return state;
  }
  if (['checking', 'downloading', 'ready', 'installing'].includes(state.status)) return state;
  report('checking');
  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result) failed();
    else if (result.isUpdateAvailable && (manual || automatic())) await download();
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

function queueRestart() {
  if (restartTimer || state.status !== 'ready' || (!manual && !automatic())) return;
  restartTimer = setTimeout(() => {
    restartTimer = undefined;
    if (state.status !== 'ready' || (!manual && !automatic())) return;
    if (!canRestart()) {
      queueRestart();
      return;
    }
    report('installing', { latest: state.latest });
    setQuitting(true);
    try {
      if(!(app as typeof app & {native?:boolean}).native)rememberPin();
      autoUpdater.quitAndInstall(true, true);
    } catch {
      failed('Не удалось запустить обновление. Повторите попытку.');
    }
  }, 1500);
}

export function install() {
  if (state.status !== 'ready') return;
  manual = true;
  queueRestart();
}
