import { features, validInt, type HardwareCommand, type HardwareInfo } from '../../shared/hardware';
import { checkSector } from './hero';
import { Exchange, transaction, type PacketPort } from './transaction';

const word = (v:number) => [v >>> 8, v & 255];
export function decodeDpi(bytes: Buffer) {
  const values: number[] = [];
  for (let i=0; i+1<bytes.length; i+=2) {
    const n = bytes.readUInt16BE(i);
    if (!n) break;
    if ((n & 0xe000) !== 0xe000) values.push(n);
    else {
      const step = n & 0x1fff, start = values.at(-1), end = bytes.readUInt16BE(i+=2);
      if (!start || !step || start>=end || (end-start)%step || (end-start)/step>4096) throw Error('Invalid DPI range');
      for (let v=start+step;v<=end;v+=step) values.push(v);
    }
  }
  return values;
}

// Solaar HID++ 2.0. Only use the selected logical endpoint, never broadcast a command.
export function client(port: PacketPort,slot=255) {
  const bus = new Exchange(port, 450);
  const query = async (index:number, fn:number, params:number[]=[], write=false) => {
    const data = Buffer.alloc(19);
    data.set([slot,index,fn | 7,...params]);
    const r = await bus.request(17,data,b => {
      if (b[0]!==17 || b[1]!==slot) return false;
      if (b[2]===255 && b[3]===index && b[4]===data[2]) throw Error('HID++ rejected');
      return b.length===20 && b[2]===index && b[3]===data[2];
    },!write);
    return r.subarray(4);
  };
  return query;
}
export async function receiverName(port:PacketPort,slot:number) {
  const q=client(port,slot);
  const idx=(await q(0,0,[0,5]))[0];
  if (!idx) return;
  const type=(await q(idx,32))[0];
  const kind=type===0 || type===2?'keyboard' as const:type===3 || type===5?'mouse' as const:undefined;
  if (!kind) return;
  const size=validInt((await q(idx,0))[0],1,80);
  const chunks=[];
  for(let i=0;i<size;i+=16) chunks.push(await q(idx,16,[i]));
  const name=Buffer.concat(chunks).subarray(0,size).toString('utf8').trim();
  if (!name || /receiver|virtual|dongle/i.test(name)) return;
  return {name:/^logitech /i.test(name)?name:'Logitech '+name,kind};
}
async function onboard(query:ReturnType<typeof client>,idx:number,info:HardwareInfo) {
  const caps=await query(idx,0);
  info.profileCount=caps[3];
  const mode=(await query(idx,0x20))[0];
  if (mode===2) info.profileMode='host';
  if (mode!==1) return;
  info.profileMode='onboard';
  const sector=(await query(idx,0x40)).readUInt16BE();
  if (!sector || sector>caps[3]) return;
  info.currentProfile=sector;
  // Only decode the known five-stage, 256 byte profile format. Do not read macros.
  if (caps[0]!==1 || caps[1]!==2 || caps.readUInt16BE(7)!==256 || sector>=caps[6]) return;
  const parts=[];
  for(let i=0;i<256;i+=16) parts.push(await query(idx,0x50,[...word(sector),...word(i)]));
  const bytes=checkSector(Buffer.concat(parts));
  if((await query(idx,0x40)).readUInt16BE()!==sector) return;
  const stages=Array.from({length:5},(_,i)=>bytes.readUInt16LE(3+i*2)).filter(Boolean);
  if(stages.length && stages.every(n=>n>=50 && n<0xe000)) info.profileStages=stages;
}

export async function hidpp20(port:PacketPort, command:HardwareCommand, slot=255) {
  const query=client(port,slot);
  const info:HardwareInfo = {protocol:'hidpp',slot,features:[]};
  const set = (await query(0,0,[0,1]))[0];
  if (!set) throw Error('FeatureSet unavailable');
  const count = (await query(set,0))[0];
  const indexes = new Map<number,number>();
  for (const [id, label] of Object.entries(features)) {
    const idx = (await query(0,0,word(+id)))[0];
    if (!idx || idx>count || (await query(set,16,[idx])).readUInt16BE()!==+id) continue;
    indexes.set(+id,idx);
    info.features.push(label);
  }
  const dpi=indexes.get(0x2201), rate=indexes.get(0x8060), battery=indexes.get(0x1004) || indexes.get(0x1000);
  const controls=indexes.get(0x1b04), led=indexes.get(0x8070), profiles=indexes.get(0x8100);
  if (command.op==='dpi' && !dpi || command.op==='rate' && !rate || command.op==='remap' && !controls ||
      !['inspect','remap','dpi','rate'].includes(command.op)) throw Error('Unavailable');
  if (dpi) {
    const page=await query(dpi,16,[0]);
    if(page[0]!==0) throw Error('Sensor mismatch');
    info.choices=decodeDpi(page.subarray(1,15));
    const read=async()=>{
      const r=await query(dpi,32,[0]);
      if(r[0]!==0) throw Error('Sensor mismatch');
      return r.subarray(1,3);
    };
    const before=await read();
    info.dpi=before.readUInt16BE();
    if(command.op==='dpi') {
      if(!info.choices.includes(command.value) || !info.choices.includes(info.dpi)) throw Error('DPI unsupported');
      await transaction('HIDPP-dpi',before,Buffer.from(word(command.value)),read,
        async data=>{await query(dpi,48,[0,...data],true);});
      info.dpi=command.value;
    }
    if(!info.choices.includes(info.dpi)) info.choices=[];
  }
  if (rate) {
    const mask=(await query(rate,0))[0];
    info.intervals=Array.from({length:8},(_,i)=>i+1).filter(i=>mask & (1<<(i-1)));
    const read=async()=> (await query(rate,16)).subarray(0,1);
    const before=await read();
    info.rate=before[0];
    if (command.op==='rate') {
      if (!info.intervals.includes(command.value) || !info.intervals.includes(info.rate)) throw Error('Rate unsupported');
      await transaction('HIDPP-rate',before,Buffer.of(command.value),read,
        async data=>{await query(rate,32,[data[0]],true);});
      info.rate=command.value;
    }
    if(!info.intervals.includes(info.rate)) info.intervals=[];
  }
  if (battery) {
    const value=(await query(battery,indexes.has(0x1004)?16:0))[0];
    if (value>0 && value<=100) info.battery=value;
  }
  if (profiles) await onboard(query,profiles,info).catch(()=>undefined);
  const rgb=indexes.get(0x8071);
  if (led) info.zones=(await query(led,0).catch(()=>undefined))?.[0];
  else if(rgb) info.zones=(await query(rgb,0,[255,255,0]).catch(()=>undefined))?.[2];
  if (controls) {
    const total=validInt((await query(controls,0))[0],0,96);
    const list=[];
    for (let i=0;i<total;i++) {
      const row=await query(controls,16,[i]);
      list.push({cid:row.readUInt16BE(),group:row[6],mask:row[7]});
    }
    info.controls=[];
    for (const {cid,mask} of list) {
      if (!mask || cid===0x50) continue; // keep primary mouse click
      const targets=list.filter(x=>x.cid===cid || (x.group>=1 && x.group<=8 && (mask & 1<<(x.group-1)))).map(x=>x.cid);
      const read=async()=>{
        const r=await query(controls,32,word(cid));
        if (r.readUInt16BE()!==cid) throw Error('CID mismatch');
        return Buffer.from(word(r.readUInt16BE(3)||cid));
      };
      const before=await read();
      if (command.op==='remap' && command.cid===cid) {
        if (!targets.includes(before.readUInt16BE()) || !targets.includes(command.target)) throw Error('Incompatible control');
        await transaction('HIDPP-controls',before,Buffer.from(word(command.target)),read,
          async data=>{await query(controls,48,[...word(cid),0,...data],true);});
      }
      info.controls.push({cid,current:command.op==='remap' && command.cid===cid?command.target:before.readUInt16BE(),targets});
    }
    if (command.op==='remap' && !info.controls.some(c=>c.cid===command.cid)) throw Error('Unknown control');
  }
  return info;
}
