import type {Device} from 'node-hid';
import {scProduct,scLimits,type ScAction,type ScSettings} from '../../shared/sc590';
import {transaction} from './transaction';
import {sleep,type HidPort} from './transport';

// Wire facts and captured 3311 readings: OpenMouse-Project/mouse-protocol @ 76b1b26.
// The other SC590 Pro (FX92/BYKC) does not speak this protocol.
export function scPort(d:Device){
  return (!d.product || scProduct.test(d.product) || /^(?:(?:AULA|USB|2\.4G(?:Hz)?|Wireless|Gaming|Wired|HID|Optical)[ -]*)*Mouse$/i.test(d.product??'')) && d.vendorId===0xb6a4 && [0x4000,0x4001].includes(d.productId)
    && d.usagePage===0xff01 && d.usage===1 && !/virtual|bthle|bthenum|root#/i.test(d.path??'');
}
const rate=new Map([[125,8],[250,4],[500,2],[1000,1]]);
const skipped=new Set([1,8,15,21,28,34,36,43,49,55,61,67,73,79,85,91,97,103,109,115,121,127,133,139]);
const ticks=Array.from({length:144},(_,i)=>i).filter(i=>!skipped.has(i));
export function scStages(data:Buffer){
  if(data.length!==20)throw Error('SC590 DPI packet');
  const count=[1,3,7,15,31,63].indexOf(data[0])+1;
  if(!count || data[1]<1 || data[1]>count)throw Error('SC590 DPI mask');
  const values=Array.from({length:count},(_,i)=>{
    const {step,max}=scLimits(i);
    const value=(1+ticks.indexOf(data.readUInt16LE(i*2+2)))*step;
    if(!value||value>max)throw Error('SC590 DPI code');
    return value;
  });
  return {values,active:data[1]-1};
}

let sequence=0;
export class Sc590 {
  constructor(private port:Pick<HidPort,'sendFeature'|'getFeature'>,private radio:boolean,
    private root?:string,private pause=sleep){}
  private async packet(command:number,length:number,data?:Buffer){
    const body=Buffer.alloc(40);
    body[2]=command;
    body[3]=sequence=(sequence+1)&255;
    body[7]=length;
    data?.copy(body,8);
    await this.port.sendFeature(6,body);
    await this.pause(data?240:180);
    return body;
  }
  private async read(command:0x81|0x83|0x86){
    const n=command===0x81?3:command===0x83?1:20;
    for(let i=0;i<(this.radio?3:1);i++){
      const request=await this.packet(command,n);
      const raw=await this.port.getFeature(6,41);
      const body=raw.length===41&&raw[0]===6?raw.subarray(1):raw;
      if(body.length===40 && request.subarray(0,8).equals(body.subarray(0,8)) && !request.equals(body))
        return Buffer.from(body.subarray(8,8+n));
    }
    throw Error('SC590 stale or missing response');
  }
  private async status(){
    const b=await this.read(0x81);
    const pct=b[1]&127;
    return {sensor:b[2],battery:pct<=100?pct:null};
  }
  async battery(){
    const {battery}=await this.status();
    if(battery===null)throw Error('Battery unavailable');
    return battery;
  }
  private async polling(){
    const v=await this.read(0x83);
    if(![...rate.values()].includes(v[0]))throw Error('Unknown polling code');
    return v;
  }
  async run(action:ScAction):Promise<ScSettings>{
    const status=await this.status();
    if(action.op!=='read' && status.sensor!==8)throw Error('Unsupported SC590 sensor');
    const prefix='SC590-'+(this.radio?'receiver':'usb');
    if(action.op==='rate'){
      const value=rate.get(action.hz);
      if(!value)throw Error('Invalid polling rate');
      scStages(await this.read(0x86));
      const old=await this.polling();
      await transaction(prefix+'-rate',old,Buffer.from([value]),()=>this.polling(),
        async data=>{await this.packet(3,1,data)},this.root);
    }else if(action.op==='edit'||action.op==='activate'){
      const old=await this.read(0x86);
      const {values}=scStages(old);
      const i=action.index;
      if(!Number.isInteger(i)||i<0||i>=values.length)throw Error('Invalid DPI slot');
      const next=Buffer.from(old);
      if(action.op==='activate')next[1]=i+1;
      else{
        const {step,max}=scLimits(i);
        if(!Number.isInteger(action.dpi)||action.dpi<step||action.dpi>max||action.dpi%step)throw Error('Invalid DPI');
        next.writeUInt16LE(ticks[action.dpi/step-1],2+i*2);
      }
      // A physical DPI press can change the active index. Keep it when editing a different field.
      let attempted=false;
      await transaction(prefix+'-dpi',old,next,async()=>{
        const current=await this.read(0x86);
        scStages(current);
        if(attempted && action.op==='edit')current[1]=old[1];
        return current;
      },async data=>{
        if(attempted && action.op==='edit')data[1]=(await this.read(0x86))[1];
        attempted=true;
        await this.packet(6,20,data);
      },this.root);
    }else if(action.op!=='read')throw Error('Unsupported action');
    const code=await this.polling().catch(()=>null);
    const polling=code?1000/code[0]:null;
    const dpi=status.sensor===8?await this.read(0x86).then(scStages).catch(()=>null):null;
    return {sc590:true,...status,polling,values:dpi?.values??[],active:dpi?.active??null};
  }
}
