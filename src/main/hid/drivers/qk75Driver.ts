import type {Device} from 'node-hid';
import type {DeviceStatus,KeyAction,LightingState} from '@shared/types';
import {QK75} from '@shared/models/qk75';
import layout from '@shared/models/qk75.json';
import {actionCode,encodeRGB,decodeRGB} from '@shared/qk75';
import {Exchange,transaction,type PacketPort} from '../transaction';
import {HidPort} from '../transport';
import type {Driver} from './types';

export class QkTransport {
  private bus:Exchange;
  constructor(port:PacketPort,private root?:string){this.bus=new Exchange(port,450)}
  async query(bytes:number[],echo=bytes.length,read=true){
    const packet=Buffer.alloc(32);packet.set(bytes);
    const answer=await this.bus.request(0,packet,b=>{
      const r=b.length===33&&b[0]===0?b.subarray(1):b;
      if(r[0]===255)throw Error('Unsupported VIA command');
      return r.length===32&&r.subarray(0,echo).equals(packet.subarray(0,echo));
    },read);
    return answer.subarray(answer.length-32);
  }
  async identify(){
    if((await this.query([1])).readUInt16BE(1)!==12||(await this.query([17]))[1]!==4)
      throw Error('Unsupported QK75 revision');
  }
  async readLight(){
    const values=Buffer.alloc(5);
    for(let i=1;i<=4;i++){
      const reply=await this.query([8,3,i]);
      values[i-1]=reply[3];
      if(i===4)values[4]=reply[4];
    }
    decodeRGB(values);
    return values;
  }
  async light(l:LightingState){
    const next=encodeRGB(l);
    const before=await this.readLight();
    const read=async()=>{
      const v=await this.readLight();
      if(next[0]!==before[0] && Math.abs(v[0]-next[0])<=2 && v[0]!==before[0])v[0]=next[0];
      return v;
    };
    await transaction('QK75-light',before,next,read,async v=>{
      const current=await this.readLight();
      for(let i=1;i<4;i++)if(current[i-1]!==v[i-1])await this.query([7,3,i,v[i-1]],3,false);
      if(current[3]!==v[3]||current[4]!==v[4])await this.query([7,3,4,v[3],v[4]],3,false);
      await this.query([9,3],2,false);
    },this.root);
  }
  async key(layer:number,code:number,action?:KeyAction){
    if(layer!==0&&layer!==2)throw Error('Windows layers only');
    const idx=layout.keys.find(k=>k.code===code)?.idx;
    const knob=code===-1||code===-2;
    if(!knob && idx===undefined)throw Error('Unknown key');
    const address=knob?[layer,0,code===-1?1:0]:[layer,idx!>>4,idx!%16];
    const read=async()=>Buffer.from((await this.query([knob?20:4,...address])).subarray(4,6));
    const before=await read();
    const old=before.readUInt16BE();
    if(!action)return old;
    if(!knob&&code!==168)throw Error("Wheel only");
    if(old>=0x5000&&!(old>=0x7700&&old<=0x770f)&&old!==0x7c16)throw Error('Protected VIA function');
    const value=actionCode(action);
    if(value>=0x5000&&!(value>=0x7700&&value<=0x770f)&&value!==0x7c16)throw Error('Protected VIA function');
    const after=Buffer.from([value>>8,value&255]);
    await transaction('QK75-'+[knob?'wheel':'key',...address].join('-'),before,after,read,
      async v=>{await this.query([knob?21:5,...address,...v],4,false)},this.root);
    return value;
  }
}

export class Qk75Driver implements Driver {
  readonly key='qk75:usb';
  readonly link='usb';
  readonly productName='CIDOO QK75';
  readonly model=QK75;
  readonly paths:string[];
  private constructor(private port:HidPort,private via:QkTransport){this.paths=[port.path]}
  static async attach(devices:Device[]){
    const raw=devices.find(d=>d.vendorId===0x36b0&&d.productId===0x30cc&&d.usagePage===0xff60&&d.usage===0x61);
    if(!raw)return null;
    const port=await HidPort.open(raw);
    const via=new QkTransport(port);
    try{await via.identify();return new Qk75Driver(port,via)}
    catch(e){await port.close();throw e}
  }
  async status():Promise<DeviceStatus>{
    return {key:this.key,modelId:'qk75',productName:this.productName,link:'usb',battery:null,charging:false,
      firmware:'VIA 12'};
  }
  async call(method:string,a:unknown[]){
    return this.port.exclusive<unknown>(async()=>{
      switch(method){
        case 'readLighting':return decodeRGB(await this.via.readLight());
        case 'setLighting':return this.via.light(a[0] as LightingState);
        case 'qkReadKey':return this.via.key(Number(a[0]),Number(a[1]));
        case 'qkKey':return this.via.key(Number(a[0]),Number(a[1]),a[2] as KeyAction);
        default:throw Error('QK75 operation unavailable');
      }
    });
  }
  async close(){
    await this.port.close();
  }
}
