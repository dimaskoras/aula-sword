import type {KeyAction,LightingState} from './types';
import type {Rgb} from './liveLighting';

export function integer(n:number,max:number,min=0){
  if(!Number.isInteger(n)||n<min||n>max)throw Error('QK75: invalid value');
  return n;
}
export function encodeRGB(l:LightingState){
  if(!Array.isArray(l.color)||l.color.length!==3)throw Error("Invalid RGB");
  const [r,g,b]=l.color.map(n=>integer(n,255));
  const high=Math.max(r,g,b),delta=high-Math.min(r,g,b);
  const h=!delta?0:high===r?(g-b)/delta:high===g?2+(b-r)/delta:4+(r-g)/delta;
  return Buffer.from([high?integer(l.brightness,255):0,integer(l.mode,45),integer(l.speed,255),
    Math.round(((h+6)%6)*255/6),high?Math.round(delta*255/high):0]);
}
export function decodeRGB(data:Uint8Array,maxMode=45):LightingState{
  const h=data[3]*6/255,s=data[4]/255;
  const color=[5,3,1].map(n=>Math.round(255*(1-s*Math.max(0,Math.min(1,(n+h)%6,4-(n+h)%6))))) as Rgb;
  return {brightness:integer(data[0],255),mode:integer(data[1],maxMode),speed:data[2],color,colorful:false,direction:0};
}

const media:Record<number,number>={226:168,233:169,234:170,181:171,182:172,183:173,205:174};
export function actionCode(a:KeyAction):number{
  switch(a.type){
    case 'disable':return 0;
    case 'key':{
      const k=integer(a.code,231,4),mods=integer(a.mods,255);
      if(k>115&&k<224 || (mods>15&&(mods&15)))throw Error('Unsupported VIA shortcut');
      return k|((mods>15?16+(mods>>4):mods)<<8);
    }
    case 'media':if(Object.hasOwn(media,a.usage))return media[a.usage];break;
  }
  throw Error('Unsupported QK75 action');
}
export function wheelAction(value:number):KeyAction|undefined{
  if(value===0)return {type:'disable'};
  for(const [usage,v] of Object.entries(media))if(value===v)return {type:'media',usage:Number(usage)};
  const code=value&255,mods=value>>8;
  if(mods<=31&&((code>=4&&code<=115)||(code>=224&&code<=231)))
    return {type:'key',code,mods:mods>=16?(mods&15)<<4:mods};
}
