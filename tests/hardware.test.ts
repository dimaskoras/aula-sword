import {it,expect} from 'vitest';
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {heroFrames} from '../src/main/hid/hero68';
import {via} from '../src/main/hid/via';
import {transaction,checksum,Exchange,type PacketPort} from '../src/main/hid/transaction';
import {hidpp20,decodeDpi} from '../src/main/hid/hidpp';
import {effectPage} from '../src/main/hid/g5Lighting';

it('HERO 68 HE splits live RGB at 52 keys and checksums each report',()=>{
  const frames=heroFrames(Array(68).fill('#112233'));
  expect(frames).toHaveLength(6);
  expect(frames[3].subarray(0,11)).toEqual(Buffer.from([9,8,1,0,2,0,56,17,34,51,52]));
  expect(frames[4][10]).toBe(16);
  for(const f of frames)expect(f.reduce((n,v)=>n+v,0)&255).toBe(255);
  expect(()=>heroFrames(Array.from({length:68},(_,i)=>'#'+i.toString(16).padStart(6,'0')))).toThrow();
});
function mock(reply:(b:Buffer)=>Buffer|null):PacketPort {
  let packet:Buffer|null=null;
  return {write:async(_,bytes)=>{packet=reply(Buffer.from(bytes))},nextInput:async()=>packet};
}
it('HID++ IRoot and FeatureSet require a matching index before unified battery read',async()=>{
  const device=mock(b=>{
    const r=Buffer.alloc(20);
    r.set([17,255,b[1],b[2]]);
    if(!b[1]) r[4]=({1:1,4100:2} as Record<number,number>)[b.readUInt16BE(3)]??0;
    else if(b[1]===1 && b[2]===7) r[4]=2;
    else if(b[1]===1 && b[2]===23 && b[3]===2) r.set([16,4],4);
    else if(b[1]===2 && b[2]===23) r[4]=82;
    else throw Error('Unexpected request');
    return r;
  });
  expect(await hidpp20(device,{op:'inspect'})).toMatchObject({features:['UNIFIED_BATTERY'],battery:82});
  await expect(hidpp20(device,{op:'dpi',value:800})).rejects.toThrow('Unavailable');
  expect(decodeDpi(Buffer.from('0064e03200c80000','hex'))).toEqual([100,150,200]);
  expect(()=>decodeDpi(Buffer.from('0064e00000c8','hex'))).toThrow();
});
it('VIA v13 reads big endian layer data and rejects protected keycodes',async()=>{
  const port=mock(b=>{
    if(b[0]===1)b[2]=13;
    else if(b[0]===17)b[1]=2;
    else if(b[0]===18)b.set([0,4,0,5],4);
    else throw Error('Unexpected write');
    return b;
  });
  const matrix={rows:1,cols:2};
  expect(await via(port,matrix,{op:'inspect'})).toMatchObject({codes:[4,5],layers:2});
  await expect(via(port,matrix,{op:'key',layer:0,row:0,col:0,previous:4,code:0x7c00})).rejects.toThrow('Unsupported');
});
it('G5 requires LED signature and preserves adjacent bits',()=>{
  const b=Buffer.alloc(128);
  const op={op:'light',effect:1,brightness:3,speed:2} as const;
  expect(()=>effectPage(b,false,op)).toThrow();
  b.writeUInt16LE(0xa55a,126); b[59]=5;
  const out=effectPage(b,false,op);
  expect([out[58],out[59],b[59]]).toEqual([3,37,5]);
});
it('queues requests and retries only reads',async()=>{
  const calls:number[]=[];
  const bus=new Exchange(mock(b=>{calls.push(b[0]);return null}));
  await Promise.allSettled([bus.request(1,Buffer.of(7),()=>true,true),bus.request(1,Buffer.of(8),()=>true)]);
  expect(calls).toEqual([7,7,8]);
});
it('backs up before write and verifies rollback after read-back mismatch',async()=>{
  const root=await mkdtemp(join(tmpdir(),'swordry-'));
  try{
    let live=Buffer.of(1);
    await expect(transaction('mock',live,Buffer.of(2),async()=>live,async bytes=>{
      live=bytes[0]===2?Buffer.of(3):Buffer.from(bytes);
    },root)).rejects.toThrow('Read-back');
    expect(live[0]).toBe(1);
    const dir=join(root,'backups','hardware','mock');
    const file=join(dir,(await readdir(dir)).find(f=>f.endsWith('.bin'))!);
    expect(await readFile(file+'.sha256','utf8')).toBe(checksum(await readFile(file)));
  }finally{await rm(root,{recursive:true,force:true})}
});
