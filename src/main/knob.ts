import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { app } from 'electron';
import HID from 'node-hid';
import type { Device, HID as HidDevice } from 'node-hid';
import { KNOB_KEYS, knobGesture, type KnobGesture } from '@shared/knob';
import type { AppPrefs } from '@shared/ipc';
import type { DeviceStatus, Macro } from '@shared/types';
import { knobAction, nativeMedia } from './knobActions';
import { KnobPair } from './knobPair';

const gestures = Object.keys(KNOB_KEYS) as KnobGesture[];
const pair = new KnobPair();
let child: ChildProcessWithoutNullStreams | undefined;
let reader: HidDevice | undefined;
let selectedPath: string | undefined;
let ready = false;
let armed = 0;
let retryAt = 0;
let scanning: ReturnType<typeof setInterval> | undefined;
let actions: Partial<Record<KnobGesture, (string | number)[]>> = {};
let readPrefs: () => AppPrefs;
let readDevices: () => DeviceStatus[];
let readMacros: () => Macro[];
let log: (message: string) => void;
let playing = false;
let lastInputError = 0;
const held = new Map<string, string>();

function send(line: string) {
  if (child?.stdin.writable) child.stdin.write(line + '\n');
}

function arm(mask: number) {
  if (!ready || mask === armed) return;
  armed = mask;
  send('arm ' + mask);
}

function releaseAll() {
  for (const command of [...held.values()].reverse()) send(command);
  held.clear();
}

async function play(sequence: (string | number)[]) {
  if (playing) return;
  if (!sequence.some(step => typeof step === 'number')) {
    for (const step of sequence) send(String(step));
    return;
  }
  playing = true;
  const instance = child;
  try {
    for (const step of sequence) {
      if (!instance || child !== instance) break;
      if (typeof step === 'number') {
        await new Promise(resolve => setTimeout(resolve, step));
        continue;
      }
      send(step);
      const [kind, value, flag] = step.split(' ');
      if (kind !== 'key') continue;
      const identity = value + ' ' + (Number(flag) & 1);
      if (Number(flag) & 2) held.delete(identity);
      else held.set(identity, 'key ' + value + ' ' + (Number(flag) + 2));
    }
  } finally {
    if (child === instance) releaseAll();
    playing = false;
  }
}

function launch() {
  if (child || Date.now() < retryAt) return;
  const path = join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(),'resources'), 'knob-watch.ps1');
  const current = spawn('powershell.exe', ['-NoProfile','-ExecutionPolicy','Bypass','-File',path], {
    windowsHide: true, stdio: ['pipe','pipe','pipe'],
  });
  child = current;
  const lost = () => {
    if (child !== current) return;
    child = undefined;
    ready = false;
    armed = 0;
    pair.reset();
    retryAt = Date.now() + 10_000;
    log('Не удалось запустить обработчик колеса. Штатные действия сохранены.');
  };
  current.stdin.on('error', lost);
  current.on('error', lost);
  current.on('exit', lost);
  current.stderr.on('data', () => {
    if (child === current && Date.now() - lastInputError > 10_000) {
      lastInputError = Date.now();
      log('Windows не приняла действие колеса. Проверь права активного приложения.');
    }
  });
  createInterface({input: current.stdout}).on('line', line => {
    if (child !== current) return;
    if (line === 'ready') {
      ready = true;
      armForReader();
      return;
    }
    const vk = Number(/^hit (17[3-5])$/.exec(line)?.[1]);
    const gesture = gestures.find(item => KNOB_KEYS[item] === vk);
    if (!gesture) return;
    pair.intercepted(gesture, confirmed => {
      const sequence = confirmed ? actions[gesture] : undefined;
      if (sequence === undefined) {
        for (const command of nativeMedia(vk)) send(command);
      } else {
        void play(sequence);
      }
    });
  });
}

function armForReader() {
  arm(reader ? gestures.reduce((mask, gesture, index) => actions[gesture] === undefined ? mask : mask | (1 << index), 0) : 0);
}

function closeReader() {
  arm(0);
  pair.reset();
  selectedPath = undefined;
  const previous = reader;
  reader = undefined;
  try { previous?.close(); } catch { /* The device may already be unplugged. */ }
}

function supportedDevice(d: Device, link: 'usb' | '2.4g') {
  if (!d.path || d.usagePage !== 0x0c || d.usage !== 1) return false;
  if (link === 'usb') return d.vendorId === 0x0c45 && d.productId === 0x800a && d.interface === 1;
  return (d.vendorId === 0x05ac && d.productId === 0x024f && d.interface === 2) ||
    (d.vendorId === 0x0c45 && d.productId === 0xfefe);
}

export function refreshKnob() {
  if (process.platform !== 'win32' || process.env.AULA_SIM_ONLY || !readPrefs) return;
  const bindings = readPrefs().knob;
  const macros = readMacros();
  actions = {};
  for (const gesture of gestures) {
    const action = bindings?.[gesture];
    if (action) actions[gesture] = knobAction(action, macros);
  }
  if (!gestures.some(gesture => actions[gesture] !== undefined)) {
    stopKnob();
    return;
  }
  if (!scanning) scanning = setInterval(refreshKnob, 1200);
  const link = readDevices().find(d => d.modelId === 's75pro')?.link;
  if (link !== 'usb' && link !== '2.4g') { closeReader(); return; }
  let devices: Device[];
  try { devices = HID.devices().filter(d => supportedDevice(d, link)); } catch { closeReader(); return; }
  if (devices.length !== 1) { closeReader(); return; }
  const path = devices[0].path!;
  if (path !== selectedPath) {
    closeReader();
    try {
      const device = new HID.HID(path);
      reader = device;
      selectedPath = path;
      device.on('data', (data: Buffer) => {
        if (reader !== device || !ready || !armed) return;
        const gesture = knobGesture(data, link);
        if (gesture && actions[gesture] !== undefined) pair.physical(gesture);
      });
      device.on('error', () => { if (reader === device) closeReader(); });
    } catch { return; }
  }
  launch();
  armForReader();
}

export function startKnob(getPrefs: () => AppPrefs, getDevices: () => DeviceStatus[], getMacros: () => Macro[], onLog: (message: string) => void) {
  readPrefs = getPrefs;
  readDevices = getDevices;
  readMacros = getMacros;
  log = onLog;
  refreshKnob();
}

export function stopKnob() {
  if (scanning) clearInterval(scanning);
  scanning = undefined;
  closeReader();
  releaseAll();
  const previous = child;
  child = undefined;
  ready = false;
  armed = 0;
  if (previous?.stdin.writable) previous.stdin.end();
}
