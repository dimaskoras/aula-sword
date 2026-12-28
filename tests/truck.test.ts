import {it,expect} from 'vitest';
import {bindings,channels,decodeTruck,defaults,preset,transition,truckColors,type TruckState} from '../src/shared/truck';

const off=Object.fromEntries(channels.map(channel=>[channel,0])) as TruckState;
const day={...off,game_time:720};
const options={...preset('Realistic'),brightness:100};
it('reads the SDK host packet and rejects invalid floats, sizes and versions',()=>{
  const data=Buffer.alloc(152);
  data.write('ST1E');
  data.writeFloatLE(1,4);
  data.writeFloatLE(600,4+32*4);
  const event=decodeTruck(data);
  expect(event?.state.light_lblinker).toBe(1);
  expect(event?.state.fuel_capacity).toBe(600);
  expect(decodeTruck(data.subarray(0,151))).toBeUndefined();
  data.writeFloatLE(NaN,4);
  expect(decodeTruck(data)).toBeUndefined();
  data.writeFloatLE(1,4);data[2]=0;
  expect(decodeTruck(data)).toBeUndefined();
});
it('follows remapped keys, multiple bindings and intentionally unbound controls',()=>{
  const b=bindings('mix lblinker `keyboard.z?0 | keyboard.lbracket?0`\nmix rblinker `keyboard.x?0`\nmix beacon `joy.b2?0`');
  expect(b.lblinker).toEqual([29,47]);
  expect(b.beacon).toEqual([]);
  const colors=truckColors({...day,light_lblinker:1,light_rblinker:1},b,options,0);
  for(const key of [29,47,27,9,80,79])expect(colors[key]).toEqual(options.colors.turn);
  expect(colors[48]).not.toEqual(options.colors.turn);
  expect(truckColors(day,b,options,0)[29]).not.toEqual(options.colors.turn);
});
it('supports independent gauges, brightness, brake input and speed warnings',()=>{
  const s={...day,engine_rpm:1250,rpm_limit:2500,fuel:100,fuel_capacity:500,input_brake:1,speed:30,navigation_speed_limit:20};
  const frame=truckColors(s,defaults,options,500);
  expect(frame[22]).toEqual(options.colors.brake);
  expect(frame[26]).toEqual(options.colors.brake);
  expect(frame[63]).toEqual(options.colors.running);
  expect(frame[64]).toEqual([0,0,0]);
  expect(frame[32]).toEqual([0,0,0]);
  expect(truckColors(s,defaults,{...options,digits:'rpm'},500)[32]).toEqual(options.colors.running);
  expect(truckColors({...s,game_time:0},defaults,options,500)[22][0]).toBe(89);
});
it('ignores loading transitions and distinguishes wear jumps from service and events',()=>{
  expect(transition(undefined,day)).toBeUndefined();
  expect(transition({...day,paused:1},{...day,wear_cabin:.5})).toBeUndefined();
  expect(transition(day,{...day,wear_cabin:.1})).toBe('impact');
  expect(transition(day,{...day,fuel:10})).toBe('fill');
  expect(transition(day,{...day,fine:1})).toBe('fine');
  expect(transition(day,{...day,delivery:1,paused:1})).toBe('delivery');
  expect(transition(day,{...day,connected:1})).toBe('attach');
});
