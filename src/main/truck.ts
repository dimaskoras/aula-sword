import {app,ipcMain,dialog,type BrowserWindow} from 'electron';
import {createSocket,type Socket} from 'node:dgram';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,statSync,writeFileSync,mkdirSync,renameSync,unlinkSync,lstatSync} from 'node:fs';
import {join,dirname,isAbsolute} from 'node:path';
import {execFileSync} from 'node:child_process';
import {bindings,decodeTruck,defaults,type TruckInfo,type TruckCommand} from '../shared/truck';

const dll='SwordryTruckSync.dll';
const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
function findGame(){
  const steam=join(process.env['ProgramFiles(x86)']??'C:/Program Files (x86)','Steam');
  const roots=new Set([steam]);
  try{
    const result=execFileSync(join(process.env.SystemRoot!,'System32/reg.exe'),['query','HKCU\\Software\\Valve\\Steam','/v','SteamPath'],{encoding:'utf8',windowsHide:true,timeout:1500});
    const location=result.match(/REG_SZ\s+([^\r\n]+)/)?.[1];
    if(location)roots.add(location.trim());
  }catch{/* Steam may be portable */}
  for(const root of [...roots]){
    try{
      const data=readFileSync(join(root,'steamapps/libraryfolders.vdf'),'utf8');
      for(const match of data.matchAll(/"path"\s+"([^"]+)"/g))roots.add(match[1].replaceAll('\\\\','/'));
    }catch{/* offer the folder picker */}
  }
  for(const root of roots){
    const dir=join(root,'steamapps/common/Euro Truck Simulator 2');
    if(existsSync(join(dir,'bin/win_x64/eurotrucks2.exe')))return dir;
  }
  return '';
}
function controls(){
  const dir=join(app.getPath('documents'),'Euro Truck Simulator 2');
  const files:{file:string;time:number}[]=[];
  for(const name of ['steam_profiles','profiles']){
    const base=join(dir,name);
    if(!existsSync(base))continue;
    for(const id of readdirSync(base)){
      const file=join(base,id,'controls.sii');
      if(existsSync(file))files.push({file,time:statSync(file).mtimeMs});
    }
  }
  const last=files.sort((a,b)=>b.time-a.time)[0];
  const text=last?readFileSync(last.file,'utf8'):'';
  return {mapped:text.includes('mix lblinker '),keys:bindings(text)};
}
export function registerTruck(window:()=>BrowserWindow|null){
  const home=join(app.getPath('userData'),'truck-sync');
  const pathFile=join(home,'folder.txt');
  const source=join(app.isPackaged?process.resourcesPath:join(app.getAppPath(),'release'),'truck',dll);
  let folder='';
  function manage(action:TruckCommand):TruckInfo{
    const info:TruckInfo={plugin:'absent',keys:defaults,mapped:false};
    try{Object.assign(info,controls())}catch{/* fallback to standard key assignments */}
    try{
      if(!folder&&existsSync(pathFile))folder=readFileSync(pathFile,'utf8');
      if(!folder||!existsSync(join(folder,'bin/win_x64/eurotrucks2.exe')))folder=findGame();
      if(!folder||!isAbsolute(folder))return info;
      const file=join(folder,'bin/win_x64/plugins',dll);
      const stamp=file+'.sha256';
      const has=existsSync(file);
      if(has && (lstatSync(file).isSymbolicLink()||!existsSync(stamp)||readFileSync(stamp,'utf8').trim()!==hash(file))){
        info.plugin='conflict';return info;
      }
      if(action==='remove'&&has){
        unlinkSync(file);unlinkSync(stamp);info.plugin='missing';return info;
      }
      info.plugin=!has?'missing':hash(source)===hash(file)?'installed':'outdated';
      if(action==='install'&&info.plugin!=='installed'){
        mkdirSync(dirname(file),{recursive:true});
        const tmp=file+'.'+process.pid+'.tmp';
        const digest=hash(source);
        writeFileSync(tmp,readFileSync(source),{flag:'wx'});
        try{
          if(hash(tmp)!==digest)throw Error('copy');
          writeFileSync(tmp+'.sha256',digest,{flag:'wx'});
          renameSync(tmp,file);
          renameSync(tmp+'.sha256',stamp);
          info.plugin='installed';
        }finally{
          if(existsSync(tmp))unlinkSync(tmp);
          if(existsSync(tmp+'.sha256'))unlinkSync(tmp+'.sha256');
        }
      }
    }catch{info.plugin='locked'}
    return info;
  }
  let socket:Socket|undefined;
  const close=()=>{const old=socket;socket=undefined;old?.close()};
  function listen(){
    return new Promise<void>((resolve,reject)=>{
      if(socket){resolve();return}
      const next=createSocket('udp4');
      socket=next;
      let last=0;
      next.on('error',()=>{
        if(socket===next){close();window()?.webContents.send('truck:packet',null)}
        reject(Error('UDP 38475'));
      });
      next.on('message',(data,peer)=>{
        if(socket!==next||peer.address!=='127.0.0.1')return;
        const packet=decodeTruck(data);
        if(!packet||packet.sim!=='ets')return;
        const now=Date.now();
        if(now-last<25&&packet.state.paused>=0)return;
        last=now;
        window()?.webContents.send('truck:packet',packet.state);
      });
      next.bind(38475,'127.0.0.1',resolve);
    });
  }
  ipcMain.handle('truck:command',async(ev,action:TruckCommand)=>{
    if(ev.sender!==window()?.webContents||!['status','choose','install','remove','enable','disable'].includes(action))throw Error('Invalid request');
    if(action==='choose'){
      const r=await dialog.showOpenDialog({title:'Euro Truck Simulator 2',properties:['openDirectory']});
      const dir=r.filePaths[0];
      if(!r.canceled){
        if(!dir||!existsSync(join(dir,'bin/win_x64/eurotrucks2.exe')))throw Error('Invalid folder');
        folder=dir;mkdirSync(home,{recursive:true});writeFileSync(pathFile,folder);
      }
    }
    if(action==='enable'){
      if(!socket){
        const owner=ev.sender;
        await listen();
        const current=socket as Socket|undefined;
        const cleanup=()=>{if(current===socket)close()};
        owner.once('destroyed',cleanup);
        current?.once('close',()=>owner.removeListener('destroyed',cleanup));
      }
    }
    if(action==='disable')close();
    const info=manage(action);
    return action==='enable'&&info.plugin==='outdated'?manage('install'):info;
  });
  app.on('before-quit',close);
}
