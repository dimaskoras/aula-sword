const esbuild=require('esbuild')
const {resolve,join}=require('node:path')
const fs=require('node:fs')
const dir='release/native/resources'
fs.mkdirSync(dir,{recursive:true})
const host=resolve('native/host/runtime.cjs')
esbuild.build({
  entryPoints:['src/main/index.ts'],bundle:true,platform:'node',target:'node22',
  outfile:join(dir,'core.cjs'),define:{VERSION:JSON.stringify(require('../package.json').version),__BUILD_STAMP__:JSON.stringify(new Date().toISOString())},
  alias:{electron:host,'electron-updater':resolve('native/host/update.cjs'),'@electron-toolkit/utils':host,'@shared':resolve('src/shared')},
  plugins:[{name:'native',setup(build){
    build.onResolve({filter:/^\.\/osd$/},()=>({path:host}))
    build.onResolve({filter:/^node-gyp-build$/},()=>({path:'level',namespace:'level'}))
    build.onLoad({filter:/.*/,namespace:'level'},()=>({contents:"module.exports=()=>require(process.resourcesPath+'/level.node')"}))
    build.onResolve({filter:/^pkg-prebuilds\/bindings$/},()=>({path:'binding',namespace:'hid'}))
    build.onLoad({filter:/.*/,namespace:'hid'},()=>({contents:"module.exports=()=>require(process.resourcesPath+'/hid.node')"}))
  }}]
}).catch(()=>process.exitCode=1)
fs.copyFileSync('node_modules/node-hid/prebuilds/HID-win32-'+process.arch+'/node-napi-v4.node',join(dir,'hid.node'))
fs.copyFileSync('node_modules/classic-level/prebuilds/win32-'+process.arch+'/classic-level.node',join(dir,'level.node'))
fs.copyFileSync(process.execPath,join(dir,'../SwordryWorker.exe'))
for(const f of ['bin','cli','peripherals','knob-watch.ps1','KnobBridge.cs','display-watch.ps1','media-watch.ps1','vendor-restore.ps1']){
  fs.cpSync(join('resources',f),join(dir,f),{recursive:true})
}
for(const f of ['truck','chroma'])if(fs.existsSync('release/'+f))fs.cpSync('release/'+f,join(dir,f),{recursive:true})
for(const name of fs.readdirSync(join(dir,'bin')).filter(n=>n.endsWith('.cmd'))){
  const f=join(dir,'bin',name)
  fs.writeFileSync(f,fs.readFileSync(f,'utf8').replaceAll('Swordry.exe','SwordryWorker.exe'))
}
