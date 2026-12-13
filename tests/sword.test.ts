import {it, expect, vi} from 'vitest';
import {DEFAULT_PREFS} from '../src/shared/ipc';
import {defaultKeyboardProfile} from '../src/shared/defaults';
import {modelById} from '../src/shared/models';
import {isOfficialDriver} from '../src/main/vendorSoftware';
vi.mock('electron',()=>({app:{}}));
it('recognizes the official S75 driver without targeting other utilities',()=>{
 expect(isOfficialDriver('DeviceDriver','C:/Program Files (x86)/S75Pro/DeviceDriver.exe')).toBe(true);
 expect(isOfficialDriver('DeviceDriver','C:/AnotherApp/DeviceDriver.exe')).toBe(false);
 expect(isOfficialDriver('KeyboardDriver',null)).toBe(false);
 expect(isOfficialDriver('Aula Sword','D:/Aula Sword/Aula Sword.exe')).toBe(false);
 expect(isOfficialDriver('Aula Hub',null)).toBe(true);
});
it('defaults to no sleep and stable updates',()=>{
 expect(defaultKeyboardProfile(modelById('s75pro')!).settings.sleep).toBe(0);
 expect(DEFAULT_PREFS).toMatchObject({blockVendorSoftware:true,autoDownload:true,updateChannel:'stable',onboarded:false,userName:''});
});
