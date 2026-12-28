import {expect,it} from 'vitest';
import {S75PRO_KEYS} from '../src/shared/models/s75pro.layout';
import {chromaFrame,matrix} from '../src/shared/gameLights';

it('maps each physical S75 Pro key once, keeping holes in the rectangular source',()=>{
  const keys=matrix.flat().filter(Boolean).sort((a,b)=>a-b);
  expect(keys).toEqual(S75PRO_KEYS.map(k=>k.code).sort((a,b)=>a-b));
  expect(new Set(keys).size).toBe(keys.length);
});

it('keeps the bracket keys distinct and rejects incomplete RGB data',()=>{
  const raw=new Uint8Array(6*22*3);
  raw.set([11,22,33,44,55,66],(22*2+12)*3);
  const colors=chromaFrame(raw);
  expect(colors?.[47]).toEqual([11,22,33]);
  expect(colors?.[48]).toEqual([44,55,66]);
  expect(chromaFrame(raw.subarray(1))).toBeUndefined();
});
