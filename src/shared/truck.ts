import type {Frame,Rgb} from './liveLighting';
import {S75PRO_KEYS} from './models/s75pro.layout';

export const channels = ["light_lblinker","light_rblinker","light_parking","light_low_beam","light_high_beam","light_beacon","light_brake","light_reverse","parking_brake","wipers","engine_enabled","fuel_warning","brake_air_pressure_warning","water_temperature_warning","hazard_warning","speed","navigation_speed_limit","engine_rpm","fuel","brake_air_pressure","water_temperature","wear_engine","wear_cabin","wear_chassis","wear_transmission","wear_wheels","cruise_control","input_steering","input_throttle","input_brake","connected","game_time","fuel_capacity","rpm_limit","paused","fine","delivery"] as const;
export type TruckState = Record<typeof channels[number],number>;
export type TruckPacket={sim:'ets'|'ats'; state:TruckState};
export type PluginStatus='absent'|'missing'|'installed'|'outdated'|'conflict'|'locked';
export type TruckInfo={plugin:PluginStatus; mapped:boolean; keys:Bindings};
export type TruckCommand='status'|'install'|'remove'|'choose'|'enable'|'disable';
export function decodeTruck(data:Uint8Array):TruckPacket|undefined{
  if(data.length!==4+4*channels.length || data[0]!==83 || data[1]!==84 || data[2]!==49 || ![65,69].includes(data[3]))return;
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const state={} as TruckState;
  for(const [i,name] of channels.entries()){
    const n=view.getFloat32(4+i*4,true);
    if(!Number.isFinite(n)||Math.abs(n)>1e8)return;
    state[name]=n;
  }
  return {sim:data[3]===69?'ets':'ats',state};
}
export const defaults={lblinker:[47],rblinker:[48],flasher4way:[9],light:[15],hblight:[14],
  parkingbrake:[44],wipers:[19],engine:[8],dbackward:[22,81],dforward:[26,82],
  dsteerleft:[4,80],dsteerright:[7,79],cruiectrl:[6],beacon:[18],attach:[23]};
export type Action=keyof typeof defaults;
export type Bindings=Record<Action,number[]>;
const physical=new Set(S75PRO_KEYS.map(k=>k.code));
const keys:Record<string,number>={lbracket:47,rbracket:48,semicolon:51,apostrophe:52,grave:53,comma:54,period:55,
  slash:56,minus:45,equals:46,backslash:49,space:44,enter:40,return:40,backspace:42,tab:43,
  lshift:225,rshift:229,lctrl:224,rctrl:228,lalt:226,ralt:230,capslock:57,capital:57,
  uarrow:82,darrow:81,larrow:80,rarrow:79,home:74,end:77,delete:76};
for(let i=0;i<26;i++)keys[String.fromCharCode(97+i)]=4+i;
for(let i=0;i<10;i++)keys['key'+(i+1)%10]=30+i;
for(let i=1;i<=12;i++)keys['f'+i]=57+i;
export function bindings(controls:string):Bindings{
  const result={...defaults};
  for(const [,name,expression] of controls.matchAll(/\bmix\s+(\w+)\s+`([^`\r\n]*)`/gi)){
    const id=name.toLowerCase() as Action;
    if(!Object.prototype.hasOwnProperty.call(result,id))continue;
    const codes=Array.from(expression.matchAll(/\bkeyboard\.(\w+)\?/gi),m=>keys[m[1].toLowerCase()]);
    result[id]=[...new Set(codes.filter(code=>physical.has(code)))];
  }
  return result;
}

export const palette={base:[26,55,83],turn:[255,78,0],brake:[255,13,9],beam:[42,100,255],
  running:[16,235,88],reverse:[230,245,255],cruise:[0,218,191]} satisfies Record<string,Rgb>;
export const meters=['rpm','fuel','air','temp','wear','off'] as const;
export type Meter=typeof meters[number];
export const presets=['Realistic','Minimal','Immersive','Night Drive','Custom'] as const;
export function preset(name:typeof presets[number]){
  const night=name==='Night Drive',minimal=name==='Minimal';
  return {name,brightness:night?40:80,night:night?18:35,speed:100,auto:true,signals:true,lights:true,
    dashboard:!minimal,warnings:true,atmosphere:!minimal,arrows:!minimal,controls:true,
    top:'rpm' as Meter,digits:'fuel' as Meter,colors:{...palette,base:(night?[62,18,4]:name==='Immersive'?[54,22,93]:palette.base) as Rgb}};
}
export type Options=ReturnType<typeof preset>;
export type Effect='start'|'stop'|'impact'|'fill'|'attach'|'delivery'|'fine';
export function transition(a:TruckState|undefined,b:TruckState):Effect|undefined{
  if(!a)return;
  if(b.delivery>a.delivery)return 'delivery';
  if(b.fine>a.fine)return 'fine';
  if(a.paused||b.paused)return;
  if(['wear_engine','wear_cabin','wear_chassis','wear_transmission'].some(k=>b[k as keyof TruckState]-a[k as keyof TruckState]>.001))return 'impact';
  if(b.connected&&!a.connected)return 'attach';
  if(b.engine_enabled!==a.engine_enabled)return b.engine_enabled?'start':'stop';
  if(b.fuel>a.fuel+.001 && Math.abs(b.speed)<.5)return 'fill';
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const scale=(rgb:Rgb,x:number):Rgb=>rgb.map(v=>Math.round(clamp(v*x/255)*255)) as Rgb;
const mix=(a:Rgb,b:Rgb,x:number):Rgb=>a.map((v,i)=>Math.round(v+(b[i]-v)*clamp(x))) as Rgb;
export function truckColors(s:TruckState,b:Bindings,o:Options,now:number,fx?:{kind:Effect;at:number}):Frame{
  const p=o.colors, t=now*o.speed/100000, pulse=.55-.45*Math.cos(2*Math.PI*t);
  const hour=s.game_time/60,day=clamp(Math.min((hour-5)/2,(21-hour)/2));
  const strength=(o.auto?o.night+(o.brightness-o.night)*day:o.brightness)/100;
  const background=o.auto&&o.atmosphere?mix(p.base,[125,47,10],.7*(1-Math.abs(2*day-1))):p.base;
  const wear=Math.max(s.wear_engine,s.wear_cabin,s.wear_chassis,s.wear_transmission,s.wear_wheels);
  const ratio=(m:Meter)=>({rpm:s.engine_rpm/(s.rpm_limit||2500),fuel:s.fuel_capacity?s.fuel/s.fuel_capacity:0,
    temp:s.water_temperature/120,air:s.brake_air_pressure/150,wear,off:0})[m];
  const out:Frame={};
  const paint=(action:Action,c:Rgb)=>{for(const id of b[action])out[id]=c};
  for(const key of S75PRO_KEYS){
    const x=(key.x-97)/600;
    let c=scale(background,o.atmosphere?(o.name==='Immersive'?.52+.24*Math.sin(t*3-x*4):.45):0);
    if(o.lights && s.light_reverse)c=scale(p.reverse,.25+.75*pulse);
    if(o.lights && s.light_beacon)c=mix(c,p.turn,Math.max(0,Math.cos(x*6.28-t*6))**5);
    if(o.controls && s.wipers)c=mix(c,p.beam,clamp(1-7*Math.abs(x-Math.abs(t%2-1))));
    if(o.warnings && wear>.3)c=mix(c,p.brake,pulse*.55);
    if(o.atmosphere&&fx){
      const phase=(now-fx.at)*o.speed/120000;
      if(phase>=0&&phase<1){
        const wave=clamp(1-5*Math.abs(x-phase));
        switch(fx.kind){
          case 'start': case 'attach': c=mix(c,p.running,wave);break;
          case 'stop': c=scale(background,1-phase);break;
          case 'impact': c=mix(c,p.brake,Math.max(1-phase*4,1-7*Math.abs(Math.abs(x-.5)-phase*.6)));break;
          case 'fill': c=x<ratio('fuel')?p.running:c;break;
          case 'delivery': c=mix(p.cruise,p.running,.5+.5*Math.sin(10*(x-phase)));break;
          case 'fine': c=(x<.5)===(phase<.5)?p.brake:p.beam;break;
        }
      }
    }
    out[key.code]=c;
  }
  function bar(m:Meter,start:number,n:number){
    if(m==='off'||(m==='fuel'&&!s.fuel_capacity))return;
    const v=clamp(ratio(m));
    for(let i=0;i<n;i++){
      const high=m==='air'||m==='fuel'?v<.18:m==='wear'?v>.25:m==='temp'?v>.85:i/n>=.8;
      const color=high?p.brake:m==='rpm'&&i/n>.6?p.turn:p.running;
      out[start+i]=i<n*v?scale(color,m==='rpm'&&v>.91?pulse:1):[0,0,0];
    }
  }
  if(o.dashboard){bar(o.top,58,12);bar(o.digits,30,10)}
  if(o.controls){
    paint('engine',s.engine_enabled?p.running:scale(p.brake,.4));
    if(s.input_steering>.04)paint('dsteerleft',p.cruise);
    if(s.input_steering<-.04)paint('dsteerright',p.cruise);
    if(s.input_throttle>.02)paint('dforward',scale(p.running,.3+.7*s.input_throttle));
    if(s.wipers)paint('wipers',p.beam);
    if(s.connected)paint('attach',p.running);
    if(s.cruise_control>0)paint('cruiectrl',p.cruise);
    if(s.parking_brake)paint('parkingbrake',p.brake);
    if(s.light_brake||s.input_brake>.02){
      for(const k of S75PRO_KEYS)if(k.y>225)out[k.code]=scale(p.brake,.65);
      paint('dbackward',p.brake);
    }
  }
  if(o.lights){
    if(s.light_low_beam||s.light_parking)paint('light',scale(p.running,s.light_low_beam?1:.35));
    if(s.light_high_beam)paint('hblight',p.beam);
    if(s.light_beacon)paint('beacon',scale(p.turn,pulse));
  }
  if(o.warnings){
    if(s.navigation_speed_limit>0 && Math.abs(s.speed)>s.navigation_speed_limit+.1)paint('dforward',scale(p.brake,pulse));
    if(s.fuel_warning)out[41]=scale(p.turn,pulse);
    if(s.brake_air_pressure_warning)paint('parkingbrake',scale(p.brake,pulse));
    if(s.water_temperature_warning)paint('engine',scale(p.brake,pulse));
  }
  if(o.signals){
    const left=!!s.light_lblinker,right=!!s.light_rblinker;
    if(left){paint('lblinker',p.turn);if(o.arrows)out[80]=p.turn}
    if(right){paint('rblinker',p.turn);if(o.arrows)out[79]=p.turn}
    if(left&&right)paint('flasher4way',p.turn);
  }
  for(const key of S75PRO_KEYS)out[key.code]=scale(s.paused&&o.atmosphere&&!(fx&&now-fx.at<120000/o.speed&&['fine','delivery'].includes(fx.kind))?scale(p.base,.3+.7*pulse):out[key.code],strength);
  return out;
}
