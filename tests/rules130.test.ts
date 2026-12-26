import {expect,it} from 'vitest';
import {winner,switchProfile,validExe} from '../src/shared/profileRules';
it('matches only full paths, skips deleted profiles and restores a previous profile',()=>{
  const rules=['game','music'].map(profile=>({device:'f75',profile,exe:'C:\\Apps\\'+profile+'.exe'}));
  const open=rules.map(r=>r.exe.toLowerCase());
  expect(winner(rules,['D:\\Apps\\game.exe'],'f75',['game'])).toBeUndefined();
  expect(winner(rules,open,'f75',['music'])).toBe('music');
  expect(winner(rules,open,'f75',['game','music'])).toBe('game');
  expect(winner(rules,open,'sc900',['game'])).toBeUndefined();
  const a=switchProfile('work','work',undefined,'music');
  const b=switchProfile(a.base,a.current,a.previous,'game');
  expect(switchProfile(b.base,b.current,b.previous,undefined).current).toBe('work');
  expect(switchProfile(b.base,'manual',b.previous,undefined).current).toBe('manual');
});
it('rejects command lines and accepts paths with spaces and Unicode',()=>{
  expect(validExe('C:\\Игры 2\\Game.exe')).toBe(true);
  for(const path of ['Game.exe','C:\\game.exe /run','C:\\run.cmd','https://foo.exe',null]) expect(validExe(path)).toBe(false);
});