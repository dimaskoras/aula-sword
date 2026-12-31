const fs=require('node:fs')
fs.copyFileSync('src-tauri/target/release/swordry.exe','release/native/Swordry.exe')
for(const file of ['Swordry.exe','SwordryWorker.exe','resources/core.cjs','resources/hid.node']){
 if(!fs.statSync('release/native/'+file).size)throw Error('Missing '+file)
}
