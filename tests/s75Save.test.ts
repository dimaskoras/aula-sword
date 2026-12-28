import {it,expect,vi} from 'vitest';
import {commitLight,validLight} from '../src/shared/s75Lighting';
import {defaultKeyboardProfile} from '../src/shared/defaults';
import {S75PRO} from '../src/shared/models/s75pro';
import type {Frame} from '../src/shared/liveLighting';

const {lighting,perKey}=defaultKeyboardProfile(S75PRO);
const frame:Frame={26:[1,2,3]};
function mockIO(){
  return {read:vi.fn<()=>Promise<Frame|null>>().mockResolvedValue(frame),backup:vi.fn(),
    write:vi.fn().mockResolvedValue(undefined),restore:vi.fn().mockResolvedValue(true)};
}
it('accepts supported light modes only and rejects nonphysical keys',()=>{
  expect(validLight({lighting,perKey})).toBe(true);
  expect(validLight({bar:0x21})).toBe(true);
  expect(validLight({bar:0x80})).toBe(false);
  expect(validLight({lighting:{...lighting,mode:253},perKey})).toBe(false);
  expect(validLight({lighting,perKey:{999:[1,1,1]}})).toBe(false);
});
it('reads LEDs before and after the edit, never reports verified flash',async()=>{
  const io=mockIO();
  await expect(commitLight({lighting,perKey},io)).resolves.toBe('ack-only');
  expect(io.read).toHaveBeenCalledTimes(2);
  expect(io.backup.mock.invocationCallOrder[0]).toBeLessThan(io.write.mock.invocationCallOrder[0]);
});
it('prevents a write with no initial reading',async()=>{
  const io=mockIO();io.read.mockResolvedValue(null);
  await expect(commitLight({lighting,perKey},io)).rejects.toThrow();
  expect(io.write).not.toHaveBeenCalled();
});
it('attempts visual recovery without retrying an uncertain persistent write',async()=>{
  const io=mockIO();io.read.mockResolvedValueOnce(frame).mockResolvedValue(null);
  await expect(commitLight({lighting,perKey},io)).rejects.toThrow('UNKNOWN');
  expect(io.restore).toHaveBeenCalledWith(frame);
  expect(io.write).toHaveBeenCalledTimes(1);
});
