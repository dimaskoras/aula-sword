import { validInt, type HardwareCommand, type HardwareInfo } from '../../shared/hardware';
import { header, writePackets, REPORT_SIZE, REPORT_ID, CMD, READ } from '../../shared/protocols/g5kb';
import { type HidPort, sleep } from './transport';
import { transaction } from './transaction';

export function effectPage(page:Buffer, au75:boolean, command:HardwareCommand) {
  if (page.length!==128 || page.readUInt16LE(126)!==0xa55a) throw Error('Unknown G5 LED page');
  const changed=Buffer.from(page);
  if (command.op==='light') {
    const effect=validInt(command.effect,0,18);
    changed[9]=0;
    changed[10]=effect;
    if (!au75) changed[56]=changed[57]=255;
    if (effect) {
      if (au75) changed[11]=31+effect;
      const pos=58+2*(effect-1);
      changed[pos]=validInt(command.brightness,0,4);
      changed[pos+1]=(page[pos+1]&15) | (validInt(command.speed,0,4)<<4);
    }
  }
  return changed;
}

export async function g5Lighting(port:HidPort, model:string, command:HardwareCommand):Promise<HardwareInfo> {
  if(command.op!=='inspect' && command.op!=='light') throw Error('Unsupported G5 action');
  const request=Buffer.from(header(CMD.LED|READ,0,1,0,128));
  const read=async()=>{
    await port.sendFeatureRaw(request);
    await sleep(25);
    const response=await port.getFeature(REPORT_ID,REPORT_SIZE);
    if(response.length<136 || !response.subarray(0,8).equals(request.subarray(0,8))) throw Error('G5 header mismatch');
    return response.subarray(8,136);
  };
  const page=await read();
  const next=effectPage(page,model==='au75',command);
  if(command.op==='light') await transaction(model+'-lighting',page,next,read,async data=>{
    await port.sendFeatureRaw(writePackets(CMD.LED,0,data)[0]);
    await sleep(30);
  });
  const effect=validInt(next[10],0,18),pos=58+2*(effect-1);
  return {protocol:'g5',features:['G5KB'],effects:Array.from({length:19},(_,i)=>i),effect,
    brightness:effect?next[pos]:0,speed:effect?next[pos+1]>>>4:0};
}
