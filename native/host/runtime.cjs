// Private stdio transport. Only the Rust parent can reach this worker.
const {EventEmitter}=require('node:events')
const path=require('node:path')
const {createInterface}=require('node:readline')
const {spawn,execFileSync}=require('node:child_process')
const os=require('node:os')
const root=path.dirname(process.execPath)
const entry=path.join(root,'Swordry.exe')
process.env.PORTABLE_EXECUTABLE_FILE=entry
process.execPath=entry
process.resourcesPath=path.join(root,'resources')
process.getSystemVersion=os.release
process.versions.electron ||= 'Tauri 2'
const appData=process.env.APPDATA
const paths={appData,documents:process.env.SWORDRY_DOCUMENTS||path.join(os.homedir(),'Documents'),userData:path.join(appData,'Swordry')}
const send=value=>process.stdout.write(JSON.stringify(value)+'\n')
console.log=console.info=console.warn=console.error
const handlers=new Map(), listeners=new EventEmitter(), pending=new Map()
let seq=0, visible=false, stopped=false, restart, hotkey, closing=false
const ask=(kind,payload)=>new Promise(resolve=>{
  pending.set(++seq,resolve)
  send({kind,payload,id:seq})
})
function end(){
  if(stopped)return
  stopped=true
  app.emit('before-quit')
  setTimeout(()=>{send({kind:restart?'restart':'exit',args:restart});process.exit(0)},400)
}
const app=Object.assign(new EventEmitter(),{
  isPackaged:!process.env.AULA_SIM_ONLY&&!process.env.AULA_USER_DATA, getPath:k=>paths[k], setPath:(k,v)=>{paths[k]=v},
  getAppPath:()=>root,getVersion:()=>VERSION,requestSingleInstanceLock:()=>true,
  whenReady:()=>Promise.resolve(),quit:end,exit:end,relaunch:opts=>{restart=opts?.args||[]},
  setLoginItemSettings:()=>{},native:true
})
const contents=Object.assign(new EventEmitter(),{isDestroyed:()=>stopped,send:(channel,...args)=>send({kind:'event',channel,args})})
const main={
  webContents:contents,isDestroyed:()=>stopped,isVisible:()=>visible,isMinimized:()=>false,
  show:()=>send({kind:'show'}),focus:()=>{},hide:()=>send({kind:'hide'}),
  minimize:()=>send({kind:'minimize'}),maximize:()=>send({kind:'maximize'}),isMaximized:()=>false
}
const ipcMain={
  handle:(k,f)=>handlers.set(k,f),
  on:(k,f)=>listeners.on(k,f)
}
const dialog={
  showMessageBox:(...a)=>ask('confirm',a.at(-1)).then(ok=>({response:ok?1:0})),
  showOpenDialog:(...a)=>ask('open',a.at(-1)).then(p=>({canceled:!p,filePaths:p?[p]:[]})),
  showSaveDialog:(...a)=>ask('save',a.at(-1)).then(p=>({canceled:!p,filePath:p}))
}
const globalShortcut={
  isRegistered:()=>!!hotkey,
  register:(_,fn)=>{hotkey=fn;send({kind:'hotkey',enable:true});return true},
  unregister:()=>{hotkey=null;send({kind:'hotkey',enable:false})},
  unregisterAll:()=>{hotkey=null}
}
class Notification extends EventEmitter{
  static isSupported(){return true}
  constructor(data){super();this.data=data}
  show(){send({kind:'notify',title:this.data.title,body:this.data.body})}
}
const external=async s=>{
  if(!/^(https:\/\/|ms-settings:|[a-z]:[\\/])/i.test(s))throw Error('Invalid destination')
  spawn('explorer.exe',[s],{windowsHide:true,stdio:'ignore'}).unref()
}
const shell={openPath:external,openExternal:external}
const systemPreferences={getAccentColor:()=>process.env.SWORDRY_ACCENT}
let osd={}
async function start(getPrefs,uploads,detach){
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
  lines.on('close',end)
  lines.on('line',async line=>{
    let msg
    try{
      msg=JSON.parse(line,(_,v)=>v && Array.isArray(v.$bytes)?Uint8Array.from(v.$bytes):v)
      const {id,channel,args=[],kind,label}=msg
      if(kind==='result'){pending.get(id)?.(msg.value);pending.delete(id);return}
      if(kind==='visibility'){visible=msg.visible;return}
      if(kind==='detach'){detach();contents.emit('destroyed');return}
      if(kind==='stats'){
        const devices=await handlers.get('devices:list')()
        const gear=process.env.AULA_SIM_ONLY?[]:await Promise.resolve(handlers.get('gear:scan')()).catch(()=>null)
        const rows=[...devices,...(gear||[])].map(d=>{
          const battery=Number.isFinite(d.battery)?' · '+d.battery+'%':''
          return [d.name||d.productName||d.modelId,d.link].filter(Boolean).join(' · ')+battery
        })
        const minutes=Math.floor(process.uptime()/60)
        const summary=['Время работы Swordry: '+Math.floor(minutes/60)+' ч '+minutes%60+' мин',
          'Обнаружено устройств: '+rows.length,'',...rows]
        if(!gear)summary.push('Часть устройств не удалось опросить.')
        send({kind:'stats',summary:summary.join('\n')})
        return
      }
      if(kind==='hotkey'){hotkey?.();return}
      if(kind==='exit'){if(!uploads())end();return}
      if(channel==='app:close'||channel==='app:minimize'){
        const close=channel==='app:close'
        if(close?getPrefs().minimizeToTray:getPrefs().minimizeToTrayOnMinimize)main.hide()
        else if(close){if(!uploads())end()}else main.minimize()
        return
      }
      const event={sender:label==='main'?contents:null}
      if(!id){listeners.emit(channel,event,...args);return}
      if(process.env.SWORDRY_READ_ONLY && ((channel==='device:call'&&!/^(status|readAll|readSettings|readLighting|readBanks|qkReadKey|inspectScreen)$/.test(args[1]))||channel==='gear:control'))
        throw Error('Read-only measurement')
      const fn=handlers.get(channel)
      if(!fn)throw Error('Unknown command '+channel)
      const result=await fn(event,...args)
      send({kind:'reply',id,label,token:msg.token,result})
    }catch(e){if(msg?.id)send({kind:'reply',label:msg.label,id:msg.id,token:msg.token,error:String(e.message||e)})}
  })
  const migration=await require('./legacy.cjs').legacy(paths.userData).catch(()=>null)
  send({kind:'ready',migration,hidden:process.argv.includes('--hidden'),language:getPrefs().language})
}
Object.assign(app,{main,start,wake:()=>send({kind:'wake'})})
module.exports={app,dialog,ipcMain,Notification,globalShortcut,shell,systemPreferences,main,start,
  configureOsd:o=>{osd=o},showOsd:p=>send({kind:'osd',opts:osd,payload:p}),
  electronApp:{setAppUserModelId(){}},is:{dev:false}}
