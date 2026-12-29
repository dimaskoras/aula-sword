import {it,expect} from 'vitest';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Device} from 'node-hid';
import {Sc590,scPort,scStages} from '../src/main/hid/sc590';
import {scProduct} from '../src/shared/sc590';

const sample=[63,3,9,0,18,0,38,0,69,0,76,0,119,0,47,0,143,0,0,4];
function fixture(radio:boolean){
  const bus={dpi:Buffer.from(sample),rate:1,chip:8,stale:0,writes:[] as number[],ignore:false};
  let last=Buffer.alloc(40);
  const api=new Sc590({
    async sendFeature(id,data){
      expect(id).toBe(6);
      expect(data.length).toBe(40);
      last=Buffer.from(data);
      if(last[2]<128)bus.writes.push(last[2]);
      if(last[2]===3)bus.rate=last[8];
      if(last[2]===6&&!bus.ignore)last.copy(bus.dpi,0,8,28);
    },
    async getFeature(id,length){
      expect([id,length]).toEqual([6,41]);
      const reply=Buffer.from(last);
      if(bus.stale-->0)reply[3]^=1;
      if(last[2]===129)reply.set([+radio,radio?80:214,bus.chip],8);
      if(last[2]===131)reply[8]=bus.rate;
      if(last[2]===134)reply.set(bus.dpi,8);
      return radio?reply:Buffer.concat([Buffer.from([6]),reply]);
    }
  },radio,mkdtempSync(join(tmpdir(),'sword-sc590-')),async()=>{});
  return {api,bus};
}
it.each([false,true])('SC590 validates reports, DPI stages and polling (radio=%s)',async radio=>{
  const {api,bus}=fixture(radio);
  bus.stale=+radio;
  expect(await api.run({type:'sc590',op:'read'})).toMatchObject({battery:radio?80:86,values:[800,1600,3200,5800,6400,20000],active:2,polling:1000});
  expect((await api.run({type:'sc590',op:'activate',index:0})).active).toBe(0);
  expect((await api.run({type:'sc590',op:'edit',index:5,dpi:16000})).values[5]).toBe(16000);
  expect([...bus.dpi.subarray(14)]).toEqual(sample.slice(14));
  expect((await api.run({type:'sc590',op:'rate',hz:500})).polling).toBe(500);
  expect(bus.writes).toEqual([6,6,3]);
});
it('rejects stale reads, invalid sensor, invalid DPI and ignored writes',async()=>{
  const {api,bus}=fixture(false);
  bus.stale=1;
  await expect(api.battery()).rejects.toThrow('stale');
  bus.chip=7;
  await expect(api.run({type:'sc590',op:'rate',hz:125})).rejects.toThrow('sensor');
  bus.chip=8;
  await expect(api.run({type:'sc590',op:'edit',index:5,dpi:900})).rejects.toThrow('Invalid');
  expect(bus.writes).toEqual([]);
  bus.ignore=true;
  await expect(api.run({type:'sc590',op:'activate',index:1})).rejects.toThrow('mismatch');
  expect(()=>scStages(Buffer.alloc(20))).toThrow();
});
it('does not use SC590 commands on other mouse interfaces',()=>{
  const d={product:'AULA SC590Pro',vendorId:0xb6a4,productId:0x4000,usagePage:0xff01,usage:1,path:'usb'} as Device;
  expect(scPort(d)).toBe(true);
  expect(scPort({...d,product:'2.4G Wireless Mouse',productId:0x4001})).toBe(true);
  expect(scPort({...d,usagePage:1})).toBe(false);
  expect(scPort({...d,product:'AULA SC580'})).toBe(false);
  expect(scPort({...d,path:'BTHLE'})).toBe(false);
  expect(scProduct.test('AULA SC590 Pro BT')).toBe(true);
});
