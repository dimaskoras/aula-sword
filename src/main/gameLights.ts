import {app,dialog,ipcMain,shell,type BrowserWindow} from 'electron';
import {spawn,type ChildProcess} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createServer,type Server} from 'node:http';
import {basename,dirname,join} from 'node:path';
import {existsSync,promises as fs} from 'node:fs';
import {chromaFrame,counterFrame,CS_PORT,type GameFrame,type GameStatus} from '../shared/gameLights';

const cfg = `"Swordry S75 Pro"
{
  "uri" "http://127.0.0.1:${CS_PORT}/swordry"
  "timeout" "2.0"
  "buffer" "0.05"
  "throttle" "0.05"
  "heartbeat" "1.0"
  "data" {
    "provider" "1"
    "map" "1"
    "round" "1"
    "player_id" "1"
    "player_state" "1"
    "player_weapons" "1"
  }
}
`;

// Opt-in only, separate from the native Chroma route. Never replace an existing config.
async function configureCS(){
  const result=await dialog.showOpenDialog({
    title:'Counter-Strike Global Offensive → game → csgo → cfg',
    defaultPath:join(process.env['ProgramFiles(x86)']??'C:/Program Files (x86)','Steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg'),
    properties:['openDirectory']
  });
  if(result.canceled || !result.filePaths[0])return false;
  const folder=result.filePaths[0];
  if(basename(folder).toLowerCase()!=='cfg'||basename(dirname(folder)).toLowerCase()!=='csgo')throw Error('cfg');
  const file=join(folder,'gamestate_integration_swordry.cfg');
  try {await fs.writeFile(file,cfg,{flag:'wx'})}
  catch(e) {
    if((e as NodeJS.ErrnoException).code!=='EEXIST'||await fs.readFile(file,'utf8')!==cfg)throw Error('cfg');
  }
  return true;
}

function gsi(send:(frame:GameFrame)=>void){
  return createServer({maxHeaderSize:4096,requestTimeout:3000,headersTimeout:3000},(req,res)=>{
    const finish=(code:number)=>{res.writeHead(code,{'Connection':'close'});res.end()};
    if(req.method!=='POST'||req.url!=='/swordry'||req.headers.origin||req.headers.host!=='127.0.0.1:'+CS_PORT){
      finish(403);return;
    }
    const chunks:Buffer[]=[];
    let size=0;
    req.on('error',()=>{});
    req.on('data',(chunk:Buffer)=>{
      size+=chunk.length;
      if(size>65536){req.destroy();return}
      chunks.push(chunk);
    });
    req.on('end',()=>{
      const frame=counterFrame(Buffer.concat(chunks).toString('utf8'));
      if(!frame){finish(400);return}
      finish(200);
      send(frame);
    });
  });
}

export function registerGameLights(window:()=>BrowserWindow|null){
  let helper:ChildProcess|undefined, server:Server|undefined;
  let active=false;
  const marker=join(app.getPath('userData'),'cs2-lighting.enabled');
  const state:GameStatus={chroma:'off',cs2:'off',configured:existsSync(marker)};
  const status=()=>window()?.webContents.send('games:status',state);
  const send=(frame:GameFrame)=>window()?.webContents.send('games:frame',frame);
  function startCS(){
    if(!active||server||!state.configured)return;
    const next=gsi(frame=>{if(server===next)send(frame)});
    server=next;
    next.maxConnections=4;
    next.on('error',()=>{
      if(server!==next)return;
      state.cs2='busy';status();
    });
    next.listen(CS_PORT,'127.0.0.1',()=>{
      if(server!==next)return;
      state.cs2='ready';status();
    });
  }
  function startReader(){
    state.chroma='starting';
    const exe=join(app.isPackaged?process.resourcesPath:join(app.getAppPath(),'release'),'chroma','Swordry.Chroma.exe');
    const child=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    helper=child;
    const lines=createInterface({input:child.stdout});
    lines.on('line',line=>{
      if(child!==helper)return;
      if(line==='missing'||line==='fault'||line==='ready'){
        state.chroma=line;status();
        if(line!=='ready')send({game:'chroma',colors:null});
      } else if(line==='idle')send({game:'chroma',colors:null});
      else if(line.length===528){
        const colors=chromaFrame(Buffer.from(line,'base64'));
        if(colors)send({game:'chroma',colors});
      }
    });
    function ended(){
      if(helper!==child)return;
      helper=undefined;
      if(state.chroma!=='missing')state.chroma='fault';
      send({game:'chroma',colors:null});status();
    }
    child.once('error',ended);child.once('close',ended);
    child.stdin.on('error',()=>{});

  }
  let detach:(()=>void)|undefined;
  function stop(){
    detach?.();detach=undefined;
    active=false;
    const old=helper;helper=undefined;
    old?.stdin?.end();
    if(old)setTimeout(()=>{if(old.exitCode===null)old.kill()},1200).unref();
    server?.close();server?.closeAllConnections();server=undefined;
    state.chroma='off';state.cs2='off';
  }
  ipcMain.handle('games:watch',(ev,enable:unknown)=>{
    if(ev.sender!==window()?.webContents||typeof enable!=='boolean')throw Error('Invalid request');
    if(!enable)stop();
    else if(!active){
      active=true;
      const owner=ev.sender;
      owner.once('destroyed',stop);
      owner.once('render-process-gone',stop);
      detach=()=>{
        owner.removeListener('destroyed',stop);
        owner.removeListener('render-process-gone',stop);
      };
      startReader();startCS();
    }
    return state;
  });
  ipcMain.handle('games:cs2',async ev=>{
    if(ev.sender!==window()?.webContents || !await configureCS())return false;
    await fs.writeFile(marker,'1');
    state.configured=true;startCS();status();return true;
  });
  ipcMain.handle('games:core',ev=>{
    if(ev.sender===window()?.webContents)
      return shell.openExternal('https://app-assets.razer.com/files/synapse/Razer_Chroma_SDK_Core_v4.1.0.10151444.exe');
  });
  app.on('before-quit',stop);
}
