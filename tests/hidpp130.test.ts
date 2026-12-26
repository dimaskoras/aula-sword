import {it,expect} from 'vitest';
import {hidpp20, receiverName} from '../src/main/hid/hidpp';
import {checkWord} from '../src/main/hid/hero';
import type {PacketPort} from '../src/main/hid/transaction';

function device(reply:(b:Buffer)=>number[]|Buffer):PacketPort {
  let response: Buffer;
  return {write:async(_,data)=>{
    const b=Buffer.from(data);
    response=Buffer.alloc(20);
    response.set([17,...b.subarray(0,3)]);
    response.set(reply(b),4);
  },nextInput:async()=>response};
}

it('only exposes current profile stages with valid sector CRC and reads RGB zone count', async()=>{
  const bytes=Buffer.alloc(256);
  bytes.writeUInt16LE(800,3);
  bytes.writeUInt16LE(1600,5);
  bytes.writeUInt16BE(checkWord(bytes),254);
  const ids=[0,1,0x8100,0x8071];
  const port=device(b=>{
    if(!b[1]) return [Math.max(0,ids.indexOf(b.readUInt16BE(3)))];
    if(b[1]===1) return b[2]===7?[3]:[ids[b[3]]>>8,ids[b[3]]&255];
    if(b[1]===3 && b[2]===7 && b[3]===255 && b[4]===255) return [255,255,2];
    if(b[2]===7) return [1,2,1,1,1,6,7,1,0];
    if(b[2]===0x27) return [1];
    if(b[2]===0x47) return [0,1];
    if(b[2]===0x57 && b.readUInt16BE(3)===1) return bytes.subarray(b[6],b[6]+16);
    throw Error('Unexpected command');
  });
  expect(await hidpp20(port,{op:'inspect'})).toMatchObject({profileMode:'onboard',currentProfile:1,profileStages:[800,1600],zones:2});
  bytes[3]^=1;
  expect((await hidpp20(port,{op:'inspect'})).profileStages).toBeUndefined();
  await expect(hidpp20(port,{op:'paint',colors:[]})).rejects.toThrow('Unavailable');
});
it('uses the requested receiver slot and rejects a virtual endpoint',async()=>{
  let name='G915';
  const port=device(b=>{
    expect(b[0]).toBe(2);
    return !b[1]?[3]:b[2]===39?[0]:b[2]===7?[name.length]:Buffer.from(name);
  });
  expect(await receiverName(port,2)).toEqual({name:'Logitech G915',kind:'keyboard'});
  name='Virtual HID';
  expect(await receiverName(port,2)).toBeUndefined();
});