import type { Device } from 'node-hid';
import viaCatalog from '../../shared/via.json';
import rules from '../../shared/transports.json';
import { aulaKeyboard } from '../../shared/aulaCatalog';
import type { Gear } from '../../shared/gear';
import { HidPort } from './transport';
import { hidpp20,receiverName } from './hidpp';
import {hero68} from './hero68';
import { via } from './via';
import { g5Lighting } from './g5Lighting';
import type { HardwareCommand } from '../../shared/hardware';

export const matrixFor=(d:Device)=>{
  const key=[d.vendorId,d.productId].map(n=>n.toString(16).padStart(4,'0')).join(':');
  return (viaCatalog as Record<string,{name:string;rows:number;cols:number}>)[key];
};
export function family(d:Device) {
  const match=rules.find(r=>(r.vid==null || r.vid===d.vendorId) && (r.pid==null || r.pid===d.productId)
    && (r.interface==null || r.interface===d.interface) && r.usagePage===d.usagePage && (r.usage==null || r.usage===d.usage));
  if(match?.family==='hero68' && aulaKeyboard(d.product,d.manufacturer)?.photo==='aula-hero68he') return 'hero68';
  if(match?.family==='via' && matrixFor(d)) return 'via';
  if(match?.family==='hidpp') return 'hidpp';
  if(match?.family==='g5' && match.models?.includes(aulaKeyboard(d.product,d.manufacturer)?.photo.slice(5)??'')) return 'g5';
}
export const receivers = new Set([0xc539,0xc53a,0xc53d,0xc53f,0xc541,0xc545,0xc547,0xc54d]);
export async function inspect(d:Device, gear:Gear, cmd:HardwareCommand) {
  const protocol=family(d);
  if (!protocol || protocol!==gear.protocol) throw Error('Protocol mismatch');
  const port=await HidPort.open(d);
  try {
    return await port.exclusive(async()=>{
      if(protocol==='hero68') return hero68(port,cmd);
      if(protocol==='via') return via(port,matrixFor(d),cmd);
      if(protocol==='g5') return g5Lighting(port,gear.photo.slice(5),cmd);
      if(gear.slot!=null && cmd.op!=='inspect') {
        const current=await receiverName(port,gear.slot);
        if(current?.name!==gear.name || current.kind!==gear.kind) throw Error('Receiver device changed');
      }
      return hidpp20(port,cmd,gear.slot);
    });
  } finally {await port.close();}
}
