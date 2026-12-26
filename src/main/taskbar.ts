import { app, shell } from 'electron';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { win32 } from 'node:path';

export const appId='io.github.dimaskoras.sword';
const links=()=>win32.join(app.getPath('appData'),'Microsoft','Internet Explorer','Quick Launch','User Pinned','TaskBar');
const marker=()=>win32.join(app.getPath('userData'),'pinned-before-update.json');
const names=['Swordry.lnk','Sword.lnk','Aula Sword.lnk'];

export function ownsLink(link:{target:string;appUserModelId?:string;args?:string},exe:string) {
  if(link.args || (link.appUserModelId && link.appUserModelId!==appId)) return false;
  return link.target.toLowerCase()===exe.toLowerCase() ||
    (link.appUserModelId===appId && /^(?:aula sword|swordry|sword)\.exe$/i.test(win32.basename(link.target)));
}

// A file moved into NSIS's temporary old-install directory may also be followed by Explorer.
export function rememberPin() {
  if(process.platform!=='win32' || !app.isPackaged) return;
  try {
    const pinned=names.filter(name=>{
      const path=win32.join(links(),name);
      return existsSync(path) && ownsLink(shell.readShortcutLink(path),process.execPath);
    });
    writeFileSync(marker(),JSON.stringify({pinned,time:Date.now(),version:app.getVersion()}));
  } catch { /* Missing or inaccessible shell data must not prevent an update. */ }
}

export function repairPin() {
  if(process.platform!=='win32' || !app.isPackaged || win32.basename(process.execPath).toLowerCase()!=='swordry.exe') return;
  let previous:string[]=[];
  try {
    const saved=JSON.parse(readFileSync(marker(),'utf8'));
    unlinkSync(marker());
    const age=Date.now()-saved.time;
    if(saved.version!==app.getVersion() && age>=0 && age<600000 && Array.isArray(saved.pinned)) previous=saved.pinned;
  } catch { /* Upgrades from 1.2.1 have no marker. */ }
  for(const name of names) {
    try {
      const path=win32.join(links(),name);
      const existing=existsSync(path);
      if(existing) {
        const link=shell.readShortcutLink(path);
        if(!ownsLink(link,process.execPath)) continue;
        if(link.target===process.execPath && link.appUserModelId===appId && link.icon===process.execPath) continue;
        if(link.target!==process.execPath && existsSync(link.target) && !link.target.includes('\\old-install\\')) continue;
      } else if(!previous.includes(name)) continue;
      shell.writeShortcutLink(path,existing?'update':'create',{
        target:process.execPath,cwd:win32.dirname(process.execPath),icon:process.execPath,iconIndex:0,appUserModelId:appId
      });
    } catch { /* Explorer owns the pin list. Do not edit Taskband or reset Explorer. */ }
  }
}
