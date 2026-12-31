const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {ClassicLevel}=require('classic-level')
const {candidate}=require('../native/host/update.cjs')
const version=require('../package.json').version
const name='Swordry-Setup-'+version+'.exe'
const asset={name,digest:'sha256:'+'1'.repeat(64),browser_download_url:'https://github.com/dimaskoras/aula-sword/releases/download/v'+version+'/'+name}
const rows=[{tag_name:'v'+version,prerelease:false,assets:[asset]}]
assert.equal(candidate(rows,'1.7.1').version,version)
assert.equal(candidate(rows,'2.0.0-beta.1').version,version)
assert.equal(candidate([{...rows[0],tag_name:'v2.1.0-beta.1',prerelease:true}],'2.0.0'),undefined)
assert.equal(candidate(rows,'2.0.0-beta.0').version,version)
assert.equal(candidate(rows,version),undefined)
assert.throws(()=>candidate([{...rows[0],assets:[{...asset,digest:''}]}],'2.0.0-beta.0'))
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'swordry-test-'))
async function test(){
  const runtime=require.resolve('../native/host/runtime.cjs')
  require.cache[runtime]={exports:{app:{getVersion:()=> '2.0.0-beta.0',getPath:()=>tmp}}}
  const {autoUpdater}=require('../native/host/update.cjs')
  const original=global.fetch
  const body=Buffer.from('test update payload')
  asset.size=body.length
  asset.digest='sha256:'+require('node:crypto').createHash('sha256').update(body).digest('hex')
  let data=Buffer.alloc(body.length)
  global.fetch=async url=>url===asset.browser_download_url?new Response(data):Response.json(rows)
  try{
    assert.equal((await autoUpdater.checkForUpdates()).isUpdateAvailable,true)
    await assert.rejects(autoUpdater.downloadUpdate(),/Digest failed/)
    assert.equal(fs.existsSync(path.join(tmp,'updates',name)),false)
    data=body
    await autoUpdater.downloadUpdate()
    assert.deepEqual(fs.readFileSync(path.join(tmp,'updates',name)),body)
  }finally{global.fetch=original;delete require.cache[runtime]}
  const db=new ClassicLevel(path.join(tmp,'Local Storage','leveldb'),{keyEncoding:'buffer',valueEncoding:'buffer'})
  await db.put(Buffer.from('_file://\0\x01swordry-test'),Buffer.from('\0Профиль','utf16le').subarray(1))
  await db.close()
  const dir=path.resolve('release/native')
  require(path.join(dir,'resources/hid.node'))
  const prefs=path.join(tmp,'settings','prefs.json')
  fs.mkdirSync(path.dirname(prefs),{recursive:true})
  fs.writeFileSync(prefs,JSON.stringify({swordDefaults:true,minimizeToTray:false,minimizeToTrayOnMinimize:true,autostart:'off'}))
  const child=spawn(path.join(dir,'SwordryWorker.exe'),[path.join(dir,'resources/core.cjs')],{
    windowsHide:true,env:{...process.env,AULA_USER_DATA:tmp,AULA_SIM_ONLY:'1',AULA_SIM:'s75pro,r75,qk75',SWORDRY_READ_ONLY:'1'}})
  const timer=setTimeout(()=>child.kill(),16000)
  child.stderr.on('data',data=>process.stderr.write(data))
  try{
    const lines=require('node:readline').createInterface({input:child.stdout})
    const replies={}
    let hidden=false,stats=false
    const send=msg=>child.stdin.write(JSON.stringify(msg)+'\n')
    for await(const line of lines){
      if(!line.startsWith('{'))continue
      const msg=JSON.parse(line)
      if(msg.kind==='ready'){
        assert.equal(msg.migration?.['swordry-test'],'Профиль')
        await new Promise(resolve=>setTimeout(resolve,800))
        for(const [i,channel] of ['app:version','devices:list','app:prefs:load'].entries())
          child.stdin.write(JSON.stringify({kind:'rpc',label:'main',channel,id:i+1,args:[]})+'\n')
      }
      if(msg.kind==='hide')hidden=true
      if(msg.kind==='stats'){
        assert.match(msg.summary,/Обнаружено устройств: 3/)
        stats=true
      }
      if(msg.kind==='reply'){
        assert.ifError(msg.error)
        replies[msg.id]=msg.result
        if(Object.keys(replies).length===3){
          assert.equal(replies[3].minimizeToTray,true)
          assert.equal(JSON.parse(fs.readFileSync(prefs)).trayCloseV2,true)
          send({kind:'rpc',label:'main',channel:'app:close'})
          send({kind:'stats'})
        }
      }
      if(stats&&hidden)break
    }
    assert.equal(replies[1],version)
    for(const id of ['s75pro','r75','qk75'])assert.ok(JSON.stringify(replies[2]).includes(id),id)
    assert.ok(replies[3])
    assert.ok(hidden&&stats,'Closing should hide the app and leave statistics accessible')
    console.log('Native worker, simulated device list, migration and update selection passed')
  }finally{
    clearTimeout(timer)
    if(child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}
  }
}
test().finally(()=>fs.rmSync(tmp,{recursive:true,force:true,maxRetries:4}))
