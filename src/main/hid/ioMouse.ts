import type {Device} from 'node-hid';
import type {Gear} from '../../shared/gear';
import {Exchange,type PacketPort} from './transaction';

// IO's WebHID catalogue. CompX IDs are shared across brands, including keyboards.
const radio=new Set([0xf5d5,0xfb08,0xfb40,0xf57c,0xf57e]);
const cable=new Set([0xf511,0xfb09,0xfb3f,0xf57d]);
const families=/^(?:(?:red square )?io(?: by red square)? )?(aurora|nova|ergo|airox)(?: (pro|se))?(?: (v2))?(?: (?:8k|4k|2\.4g(?:hz)?|wired|wireless|receiver|dongle|gaming|mouse|bt|bluetooth))*$/i;
export const ioBrand='IO by Red Square';
export function ioMouse(d:Pick<Device,'vendorId'|'productId'|'manufacturer'|'product'>,bt=false){
  const {vendorId:v,productId:p}=d;
  const text=(d.product??'').trim().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
  const match=families.exec(text);
  const airox=v===0x248a?(p===0x5d2e?'Airox SE':p===0x5e2e?'Airox':null):null;
  const shared=v===0x249a&&p===0x5c2f;
  const compx=v===0x3554 && (radio.has(p)||cable.has(p));
  const branded=/^(?:red square )?io /i.test(text)||/^(?:io(?: by red square)?|red square)$/i.test(d.manufacturer?.trim()??'');
  const nova=compx && [0xf57c,0xf57d,0xf57e].includes(p) && /^nova\b/i.test(text);
  let name:string;
  if(match && (branded||nova||((airox||shared)&&/^airox/i.test(text)))){
    name=match[1][0].toUpperCase()+match[1].slice(1).toLowerCase();
    if(match[2])name+=match[2].toLowerCase()==='se'?' SE':' Pro';
    if(match[3])name+=' v2';
  } else if((airox||shared)&&(!text||/^(?:USB (?:Gaming )?Mouse|2\.4G (?:Receiver|Mouse)|Gaming Mouse)$/i.test(text))){
    name=airox??'Airox / Airox SE';
  } else return;
  const link:Gear['link']=bt||/bluetooth|\bBT\b/i.test(text)?'Bluetooth':
    shared||compx&&radio.has(p)||/receiver|dongle|2\.4g/i.test(text)?'2.4 GHz':'USB';
  return {name:'IO '+name,brand:ioBrand,kind:'mouse' as const,link,photo:'',driver:'generic' as const,
    capabilities:['supportPage'],compx:compx&&link!=='Bluetooth'&&!name.startsWith('Airox')};
}

export function ioBatteryPort(d:Device){
  return d.usagePage===0xff02 && d.usage===2 && !!ioMouse(d)?.compx;
}

// Read-only CompX report 8. Reject echoes, stale commands and unrelated reports.
export async function ioBattery(port:PacketPort,receiver:boolean){
  const bus=new Exchange(port,500);
  async function get(op:3|4){
    const body=Buffer.alloc(16);
    body[0]=op;
    body[15]=0x55-8-op;
    return bus.request(8,body,r=>r.length===17 && r[0]===8 && r[1]===op &&
      !r.subarray(1).equals(body) && (r.reduce((s,n)=>s+n,0)&255)===0x55,true);
  }
  if(receiver && !(await get(3))[6])throw Error('IO: mouse offline');
  const reply=await get(4);
  if(reply[6]>100 || reply[7]>1 || (!reply[6]&&!reply.readUInt16BE(8)))throw Error('IO: battery unavailable');
  return reply[6];
}
