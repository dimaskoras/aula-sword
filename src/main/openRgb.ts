import { Client, type Device } from 'openrgb-sdk/dist/index.js';
import type { Gear } from '../shared/gear';
import { parseColor } from './hid/gearLighting';

import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {connect} from 'node:net';

function online() {
  return new Promise<boolean>(resolve=>{
    const socket=connect(6742,'127.0.0.1');
    const done=(ok:boolean)=>{socket.destroy();resolve(ok)};
    socket.once('connect',()=>done(true)).once('error',()=>done(false)).setTimeout(350,()=>done(false));
  });
}
let starting:Promise<void>|undefined;
async function launch(){
  if(await online() || !process.env.ProgramFiles) return;
  const exe=join(process.env.ProgramFiles,'OpenRGB','OpenRGB.exe');
  if(!existsSync(exe)) return;
  const child=spawn(exe,['--gui','--startminimized','--noautoconnect','--server','--server-host','127.0.0.1'],{windowsHide:true,stdio:'ignore'});
  let failed=false;
  child.once('error',()=>{failed=true});
  child.unref();
  for(let i=0;i<25 && !failed;i++){await wait(400);if(await online())return}
}

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Only use the loopback SDK on explicit request. Re-resolve the controller on
// every write because the server can reorder devices after a hotplug.
export async function openRgb(d: Gear, color?: string, mode?:string) {
  if(color===undefined && mode===undefined) {
    starting??=launch().finally(()=>{starting=undefined});
    await starting;
  }
  const client = new Client('Swordry', 6742, '127.0.0.1');
  let ended = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error('OpenRGB timeout')), 3500);
    client.on('error', reject);
  });
  async function send() {
    await client.connect(900);
    const controllers: Device[] = await client.getAllControllerData();
    const type = d.kind === 'keyboard' ? 5 : d.kind === 'mouse' ? 6 : 8;
    const matches = controllers.filter(c => {
      if (c.type !== type) return false;
      const pair = /vid_([0-9a-f]{4}).*pid_([0-9a-f]{4})/i.exec(c.location);
      if (pair && d.vid && d.pid) return parseInt(pair[1], 16) === d.vid && parseInt(pair[2], 16) === d.pid;
      return [c.name, (c.vendor ?? '') + c.name].some(n => key(n) === key(d.name));
    });
    const target = matches[0];
    if (ended || matches.length !== 1) throw Error('OpenRGB controller unavailable');
    const direct=!!target.colors.length && target.modes.some(m=>/^direct$/i.test(m.name));
    const modes=target.modes.map(m=>m.name).filter(n=>n && !/^direct$/i.test(n));
    if(mode!==undefined){
      if(!modes.includes(mode)) throw Error('Unknown OpenRGB mode');
      await client.updateMode(target.deviceId,mode);
    } else if (color!==undefined) {
      if(!direct) throw Error('OpenRGB Direct unavailable');
      const [red, green, blue] = parseColor(color);
      client.setCustomMode(target.deviceId);
      client.updateLeds(target.deviceId, target.colors.map(() => ({ red, green, blue })));
    }
    return {direct,modes};
  }
  try {
    return await Promise.race([send(), deadline]);
  } finally {
    ended = true;
    clearTimeout(timer);
    client.disconnect();
  }
}
