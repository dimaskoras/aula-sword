import {bands} from '@shared/gear';

export const presets=[bands.map(()=>0),[3,4,3,1,0,0,0,0,0,0],[-3,-2,-1,0,1,2,3,1,0,-1],[0,0,-1,-1,0,1,3,2,1,0]];
export function validGains(data:unknown):data is number[]{
  return Array.isArray(data) && data.length===bands.length && bands.every((_,i)=>Number.isInteger(data[i])&&Math.abs(data[i])<=6);
}
export function audioGraph(ctx:AudioContext,audio:HTMLMediaElement,meter?:AnalyserNode){
  const source=ctx.createMediaElementSource(audio);
  const input=ctx.createGain();
  source.connect(input);
  let tail:AudioNode=input;
  const filters=bands.map(hz=>{
    const f=ctx.createBiquadFilter();
    f.type='peaking';
    f.frequency.value=Math.min(hz,ctx.sampleRate*.48);
    f.Q.value=1.4;
    tail.connect(f);
    tail=f;
    return f;
  });
  if(meter) tail.connect(meter);
  tail.connect(ctx.destination);
  return (gains:number[],enabled:boolean)=>{
    const values=enabled && validGains(gains)?gains:presets[0];
    const headroom=values.reduce((sum,n)=>sum+Math.max(0,n),0);
    const target=10**(-headroom/20);
    const now=ctx.currentTime;
    input.gain.setTargetAtTime(target,now,target < input.gain.value ? .006 : .045);
    filters.forEach((f,i)=>f.gain.setTargetAtTime(values[i],now,.018));
  };
}