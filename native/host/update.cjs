const {EventEmitter}=require('node:events')
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const semver=require('semver')
const repo='dimaskoras/aula-sword'
const host=()=>require('./runtime.cjs').app
const current=()=>host().getVersion()
function candidate(rows,version){
  const beta=!!semver.prerelease(version)
  for(const r of rows.filter(r=>!r.draft&&(beta||!r.prerelease)&&/^v\d+\.\d+\.\d+(-beta\.\d+)?$/.test(r.tag_name)
    && semver.valid(r.tag_name)&&semver.gt(r.tag_name,version)&& (beta||!semver.prerelease(r.tag_name))).sort((a,b)=>semver.rcompare(a.tag_name,b.tag_name))){
    const name='Swordry-Setup-'+r.tag_name.slice(1)+'.exe'
    const asset=r.assets.find(a=>a.name===name)
    if(!asset||!/^sha256:[a-f0-9]{64}$/.test(asset.digest)||asset.browser_download_url!=='https://github.com/'+repo+'/releases/download/'+r.tag_name+'/'+name)
      throw Error('Invalid release metadata')
    return {version:r.tag_name.slice(1),asset}
  }
}
class Updates extends EventEmitter{
  async checkForUpdates(){
    const res=await fetch('https://api.github.com/repos/'+repo+'/releases?per_page=30',{signal:AbortSignal.timeout(20000)})
    if(!res.ok)throw Error('Release check failed')
    this.next=candidate(await res.json(),current())
    this.emit(this.next?'update-available':'update-not-available',this.next)
    return {isUpdateAvailable:!!this.next}
  }
  async downloadUpdate(){
    const {asset}=this.next
    const dir=path.join(host().getPath('userData'),'updates')
    fs.mkdirSync(dir,{recursive:true})
    const dest=path.join(dir,asset.name)
    const tmp=dest+'.tmp'
    const res=await fetch(asset.browser_download_url,{signal:AbortSignal.timeout(900000)})
    if(!res.ok)throw Error('Download failed')
    const hash=createHash('sha256')
    const fd=fs.openSync(tmp,'w')
    let total=0,last=-1
    try{
      for await(const part of res.body){
        total+=part.length
        if(total>asset.size)throw Error('Unexpected length')
        fs.writeFileSync(fd,part);hash.update(part)
        const percent=Math.floor(total*100/asset.size)
        if(percent!==last)this.emit('download-progress',{percent})
        last=percent
      }
    }finally{fs.closeSync(fd)}
    if(total!==asset.size||'sha256:'+hash.digest('hex')!==asset.digest){fs.unlinkSync(tmp);throw Error('Digest failed')}
    fs.renameSync(tmp,dest)
    this.file=dest
    this.emit('update-downloaded',this.next)
  }
  quitAndInstall(){
    if(!this.file)throw Error('No update')
    const child=spawn(this.file,['--updated','/S','--force-run'],{detached:true,windowsHide:true,stdio:'ignore'})
    child.once('error',e=>this.emit('error',e))
    child.once('spawn',()=>{child.unref();host().quit()})
  }
}
module.exports={autoUpdater:new Updates(),candidate}
