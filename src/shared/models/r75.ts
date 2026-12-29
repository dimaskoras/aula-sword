import type {DeviceModel} from '../types';
import layout from './r75.json';

export const RK_FRAME={x:70,y:31,width:607,height:258,rx:13};
export const RK_DIAL=[653.75,65,21] as const;

// RK's Windows VIA definitions have different encoder switches and the same lighting menu.
export const R75:DeviceModel={
  id:'r75',name:'R75',brand:'Royal Kludge',kind:'keyboard',protocol:'qk75',
  bluetoothName:'^(?:(?:RK[ _-]*)?Royal[ _-]*Kludge[ _-]*)?(?:RK[ _-]*)?R75(?:[ _-]*Pro)?(?:[ _-]*(?:BT|Bluetooth|Keyboard|RGB))*[ _-]*[123]?$',
  usb:[0xe484,0xe487].map(productId=>({vendorId:0x342d,productId,role:'usb',usagePage:0xff60})),
  image:'r75',topImage:{id:'r75',width:748,height:320},tagline:'75% · QMK/VIA · RGB Matrix',
  specs:[{label:'USB',value:'342D:E484 / E487'},{label:'VIA',value:'6 × 15'},{label:'RGB Matrix',value:'0–45'}],
  features:{lighting:true,keymap:true,settings:true},
  layout:layout.keys,lightRange:{brightness:255,speed:255},
  lightModes:layout.effects.map((name,mode)=>({mode,name,caps:mode===0?1:3|([24,28,29,32].includes(mode)?0:32)}))
};
