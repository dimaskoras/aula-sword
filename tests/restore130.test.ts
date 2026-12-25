import {expect,it,vi} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as P from '../src/shared/protocols/incott';
import {incottSnapshot} from '../src/main/hid/incottSnapshot';
import {transaction} from '../src/main/hid/transaction';

it('SC900 snapshots round trip LED extras, sensor, stages, buttons and timing',()=>{
  for(const before of [P.setDpiCycle(4,1,1,[3,7]), P.setDpiStage(2,1600), P.setPolling(500),
    P.setButton(2,0xf101), P.setLiftOff(7), P.setSleep(300),P.setFireKey(2,40),P.setDebounce(10)]) {
    const raw=before.slice(); raw[1]|=128;
    expect(incottSnapshot(before,raw)).toEqual(before);
    expect(()=>incottSnapshot(before,raw.slice(0,4))).toThrow();
  }
  expect(()=>incottSnapshot(P.setReceiverLed(0),P.query(P.CMD.Q_RECEIVER_LED))).toThrow();
  expect(()=>incottSnapshot(P.setDpiStage(1,800),P.query(P.CMD.Q_DPI_VALUE,2))).toThrow();
});
it('a lost single-bank acknowledgement never triggers blind rollback',async()=>{
  const root=await mkdtemp(join(tmpdir(),'sword-'));
  const write=vi.fn(async()=>{throw Error('unplugged')});
  try {
    await expect(transaction('mock',Buffer.of(4),Buffer.of(8),
      vi.fn().mockResolvedValueOnce(Buffer.of(4)).mockRejectedValue(Error('offline')),write,root)).rejects.toThrow('UNKNOWN');
    expect(write).toHaveBeenCalledTimes(1);
  } finally {await rm(root,{recursive:true})}
});
