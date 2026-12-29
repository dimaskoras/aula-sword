import {it,expect} from 'vitest';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {batteryPercent} from '../src/main/bluetoothBattery';
import {QK75} from '../src/shared/models/qk75';
import {QkTransport} from '../src/main/hid/drivers/qk75Driver';
import {decodeRGB,encodeRGB,wheelAction,actionCode} from '../src/shared/qk75';
import layout from '../src/shared/models/qk75.json';
function keyboard(version=12,pid=0x30cc){
  const rgb=Buffer.from([100,1,80,0,255]);
  const keys=new Map<string,number>(),sent:Buffer[]=[];
  let response=Buffer.alloc(32);
  const device={rgb,sent,corrupt:false,normalize:false,reject:false,refuseSpeed:false,lag:0};
  const via=new QkTransport({
    async write(id,bytes){
      expect(id).toBe(0);
      expect(bytes.length).toBe(32);
      sent.push(Buffer.from(bytes));
      const b=response=Buffer.from(bytes);
      const [cmd,x,y,n]=b,address=[x,y,n].join('/');
      switch(cmd){
        case 1:b.writeUInt16BE(version,1);break;
        case 17:b[1]=4;break;
        case 4:case 20:b.writeUInt16BE(keys.get(address)??4,4);break;
        case 5:case 21:keys.set(address,b.readUInt16BE(4));break;
        case 7:
          if(!device.reject&&!(device.refuseSpeed&&y===3))b.copy(rgb,y-1,3,y===4?5:4);
          if(device.normalize&&y===2){rgb[2]=0;rgb[3]=122;device.lag=1}
          break;
        case 8:rgb.copy(b,3,y-1,y===4?5:y);if(y===2&&device.lag>0){device.lag--;b[3]=1}break;
        case 9:if(device.corrupt){rgb[1]=2;device.corrupt=false}break;
        default:throw Error('unexpected command');
      }
    },
    async nextInput(){return response}
  },mkdtempSync(join(tmpdir(),'swordry-qk75-')),pid);
  return {via,device};
}
it('only queries VIA and rejects incompatible revisions',async()=>{
  const {via,device}=keyboard();
  await via.identify();
  expect(device.sent.map(b=>b[0])).toEqual([1,17]);
  expect(layout.effects).toHaveLength(46);
  expect(new Set(layout.keys.map(k=>k.idx)).size).toBe(82);
  await expect(keyboard(11).via.identify()).rejects.toThrow();
});
it('verifies RGB settings and rolls back a failed readback',async()=>{
  const {via,device}=keyboard();
  const next=Buffer.from([150,45,120,85,255]);
  expect(encodeRGB(decodeRGB(next))).toEqual(next);
  await via.light(decodeRGB(next));
  expect(device.rgb).toEqual(next);
  device.corrupt=true;
  await expect(via.light(decodeRGB(Buffer.from([40,1,0,0,0])))).rejects.toThrow(/mismatch/);
  expect(device.rgb).toEqual(next);
});
it('writes only the requested wheel press or direction on one layer',async()=>{
  const {via,device}=keyboard();
  await via.key(2,168,{type:'key',code:5,mods:1});
  expect(await via.key(2,168)).toBe(261);
  expect(await via.key(0,168)).toBe(4);
  for(const layer of [1,3])await expect(via.key(layer,-2,{type:'disable'})).rejects.toThrow('Windows layers only');
  await via.key(0,-2,{type:'media',usage:233});
  expect(await via.key(0,-2)).toBe(169);
  expect(await via.key(0,-1)).toBe(4);
  expect(wheelAction(169)).toEqual({type:'media',usage:233});
  expect(wheelAction(261)).toEqual({type:'key',code:5,mods:1});
  await expect(via.key(0,4,{type:'disable'})).rejects.toThrow('Wheel only');
  expect(()=>actionCode({type:'key',mods:0,code:0x7c00})).toThrow();
});

it('recognizes CIDOO Bluetooth channels and rejects invalid battery readings',()=>{
  const pattern=new RegExp(QK75.bluetoothName!,'i');
  for(const name of ['CIDOO QK75-1','CIDOO QK75-2','CIDOO QK75-3'])expect(pattern.test(name)).toBe(true);
  for(const name of ['QK75','CIDOO QK75-4','CIDOO QK75 PRO'])expect(pattern.test(name)).toBe(false);
  for(const value of [0,42,100])expect(batteryPercent(value)).toBe(value);
  for(const value of [-1,255,null,'0',undefined])expect(batteryPercent(value)).toBeNull();
});

it('accepts high CIDOO readback without exceeding the factory slider range on edits',async()=>{
  const {via,device}=keyboard();
  device.rgb[0]=255;
  const light=decodeRGB(await via.readLight());
  await via.light({...light,mode:5});
  expect(device.rgb[0]).toBe(255);
  expect(device.sent.some(b=>b[0]===7 && b[2]===1)).toBe(false);
  await expect(via.light({...light,brightness:220})).rejects.toThrow('limit');
  await via.light({...light,brightness:200});
  expect(device.rgb[0]).toBe(200);
});

it.each([[0xe484,0,14],[0xe487,3,12]])('uses RK VIA RGB and the correct encoder at PID %i',async(pid,row,col)=>{
  const {via,device}=keyboard(12,pid);
  await via.identify();
  await via.key(0,168,{type:'media',usage:226});
  expect([...device.sent.find(p=>p[0]===5)!.subarray(0,6)]).toEqual([5,0,row,col,0,168]);
  await via.key(0,-1,{type:'media',usage:233});
  expect(await via.key(0,-1)).toBe(169);
  await expect(via.key(2,168)).rejects.toThrow();
  const next=Buffer.from([255,32,220,85,255]);
  await via.light(decodeRGB(next));
  expect(device.rgb).toEqual(next);
  const sent=device.sent.length;
  await via.light(decodeRGB(next));
  expect(device.sent.slice(sent).every(b=>b[0]===8)).toBe(true);
});

it.each([0xe484,0xe487])('R75 verifies only edited fields after a delayed mode switch %i',async pid=>{
  const {via,device}=keyboard(13,pid);
  device.normalize=true;
  await via.light(decodeRGB(Buffer.from([150,22,42,12,100])),['mode']);
  expect([...device.rgb]).toEqual([100,22,0,122,255]);
  expect(device.sent.filter(p=>p[0]===7||p[0]===9).map(p=>p[0])).toEqual([7,9]);
});
it('does not save a rejected R75 mode or replay defaults',async()=>{
  const {via,device}=keyboard(12,0xe487);
  device.reject=true;
  await expect(via.light({...decodeRGB(device.rgb),mode:6},['mode'])).rejects.toThrow('mismatch');
  expect(device.sent.filter(p=>p[0]===7||p[0]===9).map(p=>p[0])).toEqual([7]);
});

it('can leave a private firmware mode, rolls back a partially applied batch before SAVE',async()=>{
  const {via,device}=keyboard(12,0xe487);
  device.rgb[1]=46;
  const normal=decodeRGB(Buffer.from([100,1,80,0,255]));
  await via.light(normal,['mode']);
  expect(device.rgb[1]).toBe(1);
  device.refuseSpeed=true;
  await expect(via.light({...normal,mode:2,speed:45})).rejects.toThrow('mismatch');
  expect(device.rgb[1]).toBe(1);
  expect(device.sent.filter(p=>p[0]===9)).toHaveLength(1);
});
