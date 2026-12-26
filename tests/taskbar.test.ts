import {expect,it} from 'vitest';
import {appId,ownsLink} from '../src/main/taskbar';
it('repairs only Swordry pins, including an NSIS-moved target',()=>{
  const exe='C:\\Program Files\\Aula Sword\\Swordry.exe';
  expect(ownsLink({target:exe},exe)).toBe(true);
  expect(ownsLink({target:'C:\\Temp\\old-install\\Swordry.exe',appUserModelId:appId},exe)).toBe(true);
  expect(ownsLink({target:exe,appUserModelId:'another-app'},exe)).toBe(false);
  expect(ownsLink({target:exe,args:'--custom'},exe)).toBe(false);
  expect(ownsLink({target:'C:\\Other\\Swordry.exe'},exe)).toBe(false);
});