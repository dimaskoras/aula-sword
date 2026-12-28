import type {Frame, Rgb} from './liveLighting';

export type SourceName='chroma'|'cs2';
export type ChromaState='off'|'starting'|'missing'|'ready'|'fault';
export type GameStatus={chroma:ChromaState; cs2:'off'|'ready'|'busy'; configured:boolean};
export type GameFrame={game:SourceName;colors:Frame|null};
export const CS_PORT=38476;

// Chroma RZKEY matrix, row/column to physical USB usages in S75PRO_KEYS.
// Keep holes in the source grid. The right column on the 75% keyboard is not a numpad.
export const matrix = [
  [0,41,0,58,59,60,61,62,63,64,65,66,67,68,69],
  [0,53,30,31,32,33,34,35,36,37,38,39,45,46,42,0,74],
  [0,43,20,26,8,21,23,28,24,12,18,19,47,48,49,76,77],
  [0,57,4,22,7,9,10,11,13,14,15,51,52,0,40],
  [0,225,0,29,27,6,25,5,17,16,54,55,56,0,229,0,82],
  [0,224,227,226,0,0,0,44,0,0,0,230,175,0,228,80,81,79]
];

export function chromaFrame(rgb:Uint8Array):Frame|undefined {
  if(rgb.length!==6*22*3)return;
  const out:Frame={};
  matrix.forEach((row,y)=>row.forEach((key,x)=>{
    if(!key)return;
    const i=(y*22+x)*3;
    out[key]=[rgb[i],rgb[i+1],rgb[i+2]];
  }));
  return out;
}
const orange:Rgb=[255,85,0], green:Rgb=[20,220,85], red:Rgb=[255,15,8], blue:Rgb=[30,110,255];

// CS2's local Game State Integration posts snapshots, including while spectating.
export function counterFrame(body:string):GameFrame|undefined {
  let g;
  try {g=JSON.parse(body)} catch {return}
  if(g?.provider?.appid!==730)return;
  const idle:GameFrame={game:'cs2',colors:null};
  const p=g.player, hp=p?.state?.health;
  if(!g.map || !p || p.activity!=='playing' || (g.provider.steamid && p.steamid!==g.provider.steamid)
    || !Number.isInteger(hp) || hp<0 || hp>100) return idle;
  const colors:Frame={};
  for(let i=0;i<10;i++) colors[58+i] = i*10<hp ? hp<=25?red:hp<=50?orange:green : [12,4,4];
  const team:Rgb = p.team==='T'?[255,165,48]:[60,150,255];
  for(const id of [26,4,22,7]) colors[id]=hp?team:red;
  for(const w of Object.values(p.weapons??{}) as {state?:string;ammo_clip?:number;ammo_clip_max?:number}[]){
    if(w?.state!=='active')continue;
    const count=w.ammo_clip,max=w.ammo_clip_max;
    if(typeof count==='number' && typeof max==='number' && max>0 && count>=0 && count<=max){
      for(let i=0;i<10;i++)colors[30+i]=i*max<10*count?blue:[4,6,12];
      if(count<=max*.25)colors[21]=red;
    }
  }
  if(g.round?.bomb==='planted') colors[8]=red;
  if(g.round?.phase==='over' && g.round.win_team) colors[44]=g.round.win_team===p.team?green:red;
  return {game:'cs2',colors};
}
