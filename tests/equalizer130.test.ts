import {expect,it,vi} from 'vitest';
import {audioGraph,presets,validGains} from '../src/renderer/src/equalizer';
it('rejects invalid curves and returns every filter to unity on bypass',()=>{
  expect(validGains([...presets[0],0])).toBe(false);
  expect(validGains(presets[0].map(()=>NaN))).toBe(false);
  const node=()=>({connect:vi.fn(),gain:{value:1,setTargetAtTime:vi.fn()},frequency:{value:0},Q:{value:0}});
  const filters:ReturnType<typeof node>[]=[];
  const input=node();
  const ctx={sampleRate:48000,currentTime:1,createMediaElementSource:node,createGain:()=>input,createBiquadFilter:()=>{const f=node();filters.push(f);return f}};
  const set=audioGraph(ctx as unknown as AudioContext,{} as HTMLMediaElement);
  set(presets[1],true);
  expect(filters.map(f=>f.gain.setTargetAtTime.mock.calls[0][0])).toEqual(presets[1]);
  expect(input.gain.setTargetAtTime.mock.calls[0][0]).toBeLessThan(1);
  set(presets[1],false);
  expect(filters.map(f=>f.gain.setTargetAtTime.mock.calls[1][0])).toEqual(presets[0]);
  expect(input.gain.setTargetAtTime.mock.calls[1][0]).toBe(1);
});