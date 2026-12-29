import {afterEach,expect,it,vi} from 'vitest';
import type {Device} from 'node-hid';
import {DeviceManager} from '../src/main/hid/manager';
import * as hid from '../src/main/hid/transport';
import {ioBattery,ioBatteryPort,ioMouse} from '../src/main/hid/ioMouse';
import {identify} from '../src/main/gear';
import {isMatrixPort} from '../src/main/hid/drivers/qk75Driver';
import {R75} from '../src/shared/models/r75';
import {supportPage} from '../src/main/peripheralCatalog';

afterEach(()=>{vi.restoreAllMocks()});
const usb=(product:string,productId:number,vendorId=0x342d)=>({
  vendorId,productId,product,path:'hid#vid_'+vendorId+'#'+productId,usagePage:0xff60,usage:0x61
} as Device);

it('recognizes the IO descriptor before rejecting generic receiver names',()=>{
  const io={...usb('IO Aurora Receiver',0xfb08,0x3554),usagePage:0xff02,usage:2};
  expect(identify(io)).toMatchObject({name:'IO Aurora',kind:'mouse',link:'2.4 GHz'});
  expect(ioBatteryPort(io)).toBe(true);
  for(const product of ['Wireless Receiver','AULA','NOVA','IO Type 68'])expect(ioBatteryPort({...io,product})).toBe(false);
  expect(ioBatteryPort({...io,usagePage:1})).toBe(false);
  expect(ioMouse({...io,product:'NOVA',productId:0xf57d})).toMatchObject({link:'USB',name:'IO Nova'});
  expect(ioMouse({...io,product:'io Ergo Pro 8k Receiver',productId:0xfb40})).toMatchObject({link:'2.4 GHz'});
  expect(ioMouse({...io,product:'IO by Red Square Nova SE v2'},true)?.link).toBe('Bluetooth');
  expect(ioMouse(usb('2.4G Receiver',0x5c2f,0x249a))?.name).toBe('IO Airox / Airox SE');
  expect(supportPage('IO Airox')).toBe('https://web.io.vision/');
});

it('limits the IO request to link status and power and rejects invalid packets',async()=>{
  let reply=Buffer.alloc(0),battery=68,bad=false,online=true,read=false;
  const calls:number[]=[];
  const port={
    async write(id:number,b:Uint8Array){
      expect(id).toBe(8);expect(b.length).toBe(16);
      expect(b[15]).toBe(0x55-8-b[0]);
      calls.push(b[0]);read=false;
      reply=Buffer.from([8,...b]);
      reply[5]=2;
      reply[6]=b[0]===3?Number(online):battery;
      reply[16]=(reply[16]-2-reply[6]+Number(bad))&255;
    },
    async nextInput(){if(read)return null;read=true;return reply}
  };
  expect(await ioBattery(port,true)).toBe(68);
  expect(calls).toEqual([3,4]);
  online=false;
  await expect(ioBattery(port,true)).rejects.toThrow('offline');
  expect(calls).toEqual([3,4,3]);
  battery=255;
  await expect(ioBattery(port,false)).rejects.toThrow('unavailable');
  bad=true;
  await expect(ioBattery(port,false)).rejects.toThrow('timeout');
});

it('distinguishes VIA USB endpoints, receivers and keyboards sharing an OEM VID',()=>{
  for(const pid of [0xe484,0xe487])expect(isMatrixPort(usb('R75',pid))).toBe(true);
  expect(isMatrixPort(usb('RK 2.4G Dongle',0xe487))).toBe(false);
  expect(isMatrixPort(usb('Unknown',0xe489))).toBe(false);
  expect(isMatrixPort(usb('Wireless 2.4G Dongle',0x3002,0x36b0))).toBe(false);
  const pattern=new RegExp(R75.bluetoothName!,'i');
  for(const name of ['RK R75','R75Pro','RK-R75 BT1','Royal Kludge R75'])expect(pattern.test(name)).toBe(true);
  for(const name of ['R750','RK84','Star75'])expect(pattern.test(name)).toBe(false);
});

it.each([usb('CIDOO QK75',0x30cc,0x36b0),usb('R75Pro',0xe487)])(
  'shows $product after an open failure, retries, reads brightness 255 and handles disconnect',async d=>{
  const manager=new DeviceManager();
  let devices=[d],reply=Buffer.alloc(32);
  vi.spyOn(hid,'listDevices').mockImplementation(()=>devices);
  const close=vi.fn().mockResolvedValue(undefined);
  const port={path:d.path,close,exclusive:async(fn:()=>Promise<unknown>)=>fn(),
    async write(_id:number,buf:Buffer){
      reply=Buffer.from(buf);
      if(buf[0]===1)reply[2]=12;
      else if(buf[0]===17)reply[1]=4;
      else if(buf[0]===8)reply[3]=buf[2]===1?255:1;
      else throw Error('unexpected write');
    },async nextInput(){return reply}};
  vi.spyOn(hid.HidPort,'open').mockRejectedValueOnce(Error('busy')).mockResolvedValue(port as unknown as hid.HidPort);
  await manager.rescan();
  const passive=manager.getStatuses()[0];
  expect(passive.note).toBe('via-busy');
  await expect(manager.call(passive.key,'setLighting',[])).rejects.toThrow();
  await manager.rescan();
  const [active]=manager.getStatuses();
  expect(manager.getStatuses()).toHaveLength(1);
  expect(active.key).toBe(passive.modelId+':usb');
  expect(await manager.call(active.key,'readLighting',[])).toMatchObject({brightness:255});
  devices=[];
  await manager.rescan();
  expect(close).toHaveBeenCalledOnce();
  expect(manager.getStatuses()).toHaveLength(0);
});

it('uses a passive status for radio and missing or ambiguous control endpoints',async()=>{
  const manager=new DeviceManager();
  const rk=usb('R75',0xe484);
  const open=vi.spyOn(hid.HidPort,'open').mockRejectedValue(Error());
  const list=vi.spyOn(hid,'listDevices');
  for(const [devices,note] of [
    [[usb('RK 2.4G Dongle',0xe487)],'receiver'],
    [[{...rk,usage:6,usagePage:1}],'no-via'],
    [[{...usb('RK Gaming Keyboard',0x015e,0x258a),usage:6,usagePage:1}],'no-via'],
    [[rk,{...rk,path:'second'}],'multiple']
  ] as [Device[],string][]){
    list.mockReturnValue(devices);
    await manager.rescan();
    expect(manager.getStatuses()).toMatchObject([{modelId:'r75',note}]);
  }
  expect(open).not.toHaveBeenCalled();
});
