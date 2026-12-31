const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
// Chromium file:// origin, DOM strings encoded as Latin-1 (1) or UTF-16LE (0).
function decode(bytes){
  if(bytes[0]===1)return bytes.subarray(1).toString('latin1')
  if(bytes[0]===0)return bytes.subarray(1).toString('utf16le')
  return ''
}
async function legacy(dir){
  const source=path.join(dir,'Local Storage','leveldb')
  if(!fs.existsSync(path.join(source,'CURRENT')))return {}
  const copy=fs.mkdtempSync(path.join(os.tmpdir(),'swordry-import-'))
  const result={}
  let db
  try{
    for(const f of fs.readdirSync(source)){
      if(/^(CURRENT|MANIFEST-\d+|\d+\.(ldb|log|sst))$/.test(f))
        fs.copyFileSync(path.join(source,f),path.join(copy,f))
    }
    const {ClassicLevel}=require('classic-level')
    db=new ClassicLevel(copy,{createIfMissing:false,keyEncoding:'buffer',valueEncoding:'buffer'})
    for await(const [k,v] of db.iterator()){
      const sep=k.indexOf(0)
      if(sep<0||!/^_file:\/\/\/?$/.test(k.subarray(0,sep).toString()))continue
      const key=decode(k.subarray(sep+1))
      if(/^(swordry[-.]|sword\.initial-screen|r75:rgb:|gear-v1-|truck-sync-1$)/.test(key))
        result[key]=decode(v)
    }
    return result
  }finally{
    await db?.close()
    fs.rmSync(copy,{recursive:true,force:true})
  }
}
module.exports={legacy}
