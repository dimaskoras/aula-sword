import layout from '../../shared/hero68.json';
import type {HardwareCommand,HardwareInfo} from '../../shared/hardware';
import type {PacketPort} from './transaction';

function frame(cmd:number,param:number,payload:number[]=[],total=1,index=0) {
  if(payload.length>56)throw Error('Oversized color segment');
  const packet=Buffer.alloc(64);
  packet.set([9,cmd,param,0,total,index,payload.length,...payload]);
  packet[63]=255-(packet.reduce((n,x)=>n+x,0)&255);
  return packet;
}

// One live color segment per output report. No store or firmware commands.
export function heroFrames(colors:string[]){
  if(!Array.isArray(colors)||colors.length!==layout.length)throw Error('Invalid key count');
  const groups=new Map<string,number[]>();
  layout.forEach(({id},i)=>{
    const color=colors[i];
    if(typeof color!=='string'||!/^#[a-f0-9]{6}$/i.test(color))throw Error('Invalid color');
    const key=color.toLowerCase();
    groups.set(key,[...groups.get(key)??[],id]);
  });
  const parts:number[][]=[];
  for(const [color,ids] of groups){
    const rgb=Buffer.from(color.slice(1),'hex');
    for(let n=0;n<ids.length;n+=52){
      const segment=ids.slice(n,n+52);
      parts.push([...rgb,segment.length,...segment]);
    }
  }
  if(parts.length>24)throw Error('Too many color segments');
  return [frame(1,128,[16]),frame(4,2,[19,0]),frame(4,4,[100,4]),
    ...parts.map((p,i)=>frame(8,1,p,parts.length,i)),frame(1,0)];
}
export async function hero68(port:PacketPort,cmd:HardwareCommand):Promise<HardwareInfo>{
  if(cmd.op!=='inspect' && cmd.op!=='paint')throw Error('Unsupported HERO action');
  if(cmd.op==='paint'){
    for(const packet of heroFrames(cmd.colors))await port.write(9,packet.subarray(1));
  }
  return {protocol:'hero68',features:['HERO 68 HE · RGB']};
}
