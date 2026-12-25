import {it,expect} from 'vitest';
import {identify,mergeDevices,physicalKey} from '../src/main/gear';
import {matchPeripheral} from '../src/main/peripheralCatalog';
import type {Device} from 'node-hid';
import type {Gear} from '../src/shared/gear';

it('keeps ambiguous shared ASUS descriptors read only until the name matches',()=>{
  const d={vendorId:0x0b05,productId:0x18e3,usagePage:1,usage:2} as Device;
  expect(identify(d)).toMatchObject({ambiguous:true,driver:'generic'});
  expect(identify({...d,product:'ASUS ROG CHAKRAM'})?.name).toBe('ASUS ROG CHAKRAM');
  expect(identify({...d,path:'root#hid_virtual'})).toBeUndefined();
});
it('joins collections by instance and keeps distinct physical units separate',()=>{
  const d={vendorId:1,productId:3,path:'hid#vid_01&mi_01#7&abcd&0001#test'} as Device;
  expect(physicalKey(d)).toBe(physicalKey({...d,path:d.path!.replace('mi_01','mi_02').replace('0001','0002')}));
  expect(physicalKey(d)).not.toBe(physicalKey({...d,path:d.path!.replace('abcd','aa22')}));
  const usb={name:'Logitech G435',physicalId:'a',link:'LIGHTSPEED'} as Gear;
  const bt:Gear={...usb,link:'Bluetooth',battery:0};
  expect(mergeDevices([usb],[bt,{...bt,physicalId:'b'},{...bt,physicalId:undefined,link:'Windows audio'}])).toEqual([{...usb,battery:0},{...bt,physicalId:'b'}]);
});
it('normalizes OEM descriptors without guessing partial names',()=>{
  expect(matchPeripheral('Kingston HyperX Pulsefire Haste 2 (USB)')?.brand).toBe('HyperX');
  expect(matchPeripheral('RK84 Keyboard (Bluetooth)')?.brand).toBe('Royal Kludge');
  expect(matchPeripheral('ROG GLADIUS III (USB)')?.brand).toBe('ASUS');
  expect(matchPeripheral('HyperX Mouse')).toBeUndefined();
});