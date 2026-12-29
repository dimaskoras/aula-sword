import type {DeviceModel} from '../types';
import layout from './qk75.json';

// Quarter-pixel scale for the 2992 × 1280 reference. VIA addresses stay independent.
export const QK_FRAME={x:56,y:25,width:636,height:273,rx:18};
export const QK_DIAL=[659,63.75,21.25] as const;

export const QK75:DeviceModel={
  id:'qk75',name:'QK75',brand:'CIDOO',kind:'keyboard',protocol:'qk75',
  bluetoothName:'^CIDOO[ _-]*QK[ _-]*75(?:[ _-]*[123])?$',
  usb:[{vendorId:0x36b0,productId:0x30cc,role:'usb',usagePage:0xff60}],
  image:'qk75',topImage:{id:'qk75',width:748,height:320},tagline:'75% · VIA 12 · RGB Matrix',
  specs:[{label:'USB',value:'36B0:30CC'},{label:'VIA',value:'12 · 6 × 16'},{label:'RGB Matrix',value:'45'}],
  features:{lighting:true,keymap:true,settings:true},
  layout:layout.keys,lightRange:{brightness:200,speed:255},
  lightModes:layout.effects.map((name,mode)=>({mode,name:name.replaceAll('_',' ').replace(/^./,s=>s.toUpperCase()),
    caps:mode===0?1:3|([24,28,29,32].includes(mode)?0:32)}))
};
