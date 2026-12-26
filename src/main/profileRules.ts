import {dialog,ipcMain} from 'electron';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {validExe} from '../shared/profileRules';

export function registerProfileRules(){
  ipcMain.handle('profiles:choose',async()=>{
    const result=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'Windows',extensions:['exe']}]});
    const path=result.filePaths[0];
    return !result.canceled && validExe(path)?path:null;
  });
  ipcMain.handle('profiles:running',async(_,paths:unknown)=>{
    if(!Array.isArray(paths)||paths.length>128||!paths.every(validExe)) throw Error('Invalid rules');
    if(!paths.length || process.platform!=='win32') return [];
    // Never pass user paths to PowerShell or expose the process list to the renderer.
    const {stdout}=await promisify(execFile)(join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process -ErrorAction Stop | ForEach-Object { $_.Path }'],
      {windowsHide:true,timeout:6000,encoding:'utf8'});
    if(!stdout.trim()) throw Error('Process scan unavailable');
    const active=new Set(stdout.toLowerCase().split(/\r?\n/));
    return paths.filter(path=>active.has(path.toLowerCase()));
  });
}