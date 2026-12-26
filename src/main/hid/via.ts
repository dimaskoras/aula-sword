import type { HardwareInfo, HardwareCommand } from '../../shared/hardware';
import { validInt } from '../../shared/hardware';
import { Exchange, transaction, type PacketPort } from './transaction';

export async function via(port: PacketPort, matrix:{rows:number;cols:number}, command:HardwareCommand):Promise<HardwareInfo> {
  const {rows,cols}=matrix;
  const bus=new Exchange(port,700);
  async function query(bytes:number[], echo=bytes.length) {
    const packet=Buffer.alloc(32);
    packet.set(bytes);
    const raw=await bus.request(0,packet,b=>{
      const r=b.length===33 && b[0]===0?b.subarray(1):b;
      if (r[0]===255) throw Error('VIA command unavailable');
      return r.length===32 && r.subarray(0,echo).equals(packet.subarray(0,echo));
    },bytes[0]!==5);
    return raw.subarray(raw.length-32);
  }
  if(command.op!=='key' && command.op!=='inspect') throw Error('VIA action');
  const version=validInt((await query([1])).readUInt16BE(1),9,13);
  const layers=validInt((await query([0x11]))[1],1,32);
  const layer=validInt(command.layer??0,0,layers-1);
  const size=validInt(rows*cols*2,2,1024);
  const read=async()=>{
    const result=Buffer.alloc(size);
    for(let i=0;i<size;i+=28) {
      const offset=layer*size+i, count=Math.min(size-i,28);
      (await query([0x12,offset>>>8,offset&255,count])).copy(result,i,4,4+count);
    }
    return result;
  };
  const page=await read();
  if (command.op==='key') {
    const row=validInt(command.row,0,rows-1),col=validInt(command.col,0,cols-1);
    const offset=2*(row*cols+col),old=page.readUInt16BE(offset);
    // Keep layer selectors, protected keys and all QMK system keycodes out of the editor.
    if(old!==command.previous) throw Error('Stale keymap');
    validInt(old,4,101);
    const next=Buffer.from(page);
    next.writeUInt16BE(validInt(command.code,4,101),offset);
    await transaction('VIA-layer-'+layer,page,next,read,async block=>{
      await query([5,layer,row,col,block[offset],block[offset+1]]);
    });
    next.copy(page);
  }
  let macros={};
  if(command.op==='inspect') {
    try {
      const macroSlots=(await query([0x0c]))[1];
      if(macroSlots) {
        const macroBytes=(await query([0x0d])).readUInt16BE(1);
        if(macroBytes>=macroSlots) macros={macroSlots,macroBytes};
      }
    } catch { /* Optional dynamic macros. Never request macro contents. */ }
  }
  return {protocol:'via',...macros,features:['VIA '+version],rows,cols,layers,layer,
    codes:Array.from({length:size/2},(_,i)=>page.readUInt16BE(2*i))};
}
