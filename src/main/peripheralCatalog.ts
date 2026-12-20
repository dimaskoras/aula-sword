import models from '../shared/peripheralModels.json';
import type { Gear } from '../shared/gear';

type Model = (typeof models)[number];
const byUsb = new Map<string, Model[]>();
const byName = new Map<string, Model[]>();
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const alias = (s: string) => normalize(s.replace(/\s+(?:(?:wireless|wired|rgb|mechanical|optical|gaming|usb|bluetooth)\s+)*(?:mouse|keyboard|headset|headphones)$/i, ''));
const shortNames = new Map<string, Model[]>();
const hex = (n: number) => n.toString(16).padStart(4, '0');
for (const model of models) {
  for (const id of model.usb ?? []) byUsb.set(id, [...byUsb.get(id) ?? [], model]);
  const short = alias(model.name);
  if (short.length > normalize(model.brand).length + 2)
    shortNames.set(short, [...shortNames.get(short) ?? [], model]);
  const key = normalize(model.name);
  byName.set(key, [...byName.get(key) ?? [], model]);
}

// Require a complete model name or an unambiguous product ID. Never assign
// a mouse's auxiliary keyboard interface as another device.
export function matchPeripheral(product: string, manufacturer = '', vid?: number, pid?: number) {
  const ids = vid && pid ? byUsb.get(hex(vid) + ':' + hex(pid)) : undefined;
  const named = byName.get(normalize(product)) ?? byName.get(normalize(manufacturer + product));
  if (named?.length === 1 && (!ids || ids.includes(named[0]))) return named[0];
  const aliases = shortNames.get(alias(product)) ?? shortNames.get(alias(manufacturer + ' ' + product));
  if (aliases?.length === 1 && (!ids || ids.includes(aliases[0]))) return aliases[0];
  if (!ids?.length || new Set(ids.map(m => m.kind)).size !== 1) return;
  if (ids.length === 1) return ids[0];
  if (ids.every(m => alias(m.name) === alias(ids[0].name))) return ids[0];
  const exact = ids.filter(m => normalize(m.name.slice(m.brand.length)) === normalize(product));
  return exact.length === 1 ? exact[0] : undefined;
}

const vendor:Record<string,string>={
  'Dark Project':'darkproject.eu', Corsair:'www.corsair.com', MSI:'www.msi.com', Logitech:'www.logitechg.com',
  Redragon:'www.redragonzone.com', Keychron:'www.keychron.com', Razer:'www.razer.com', SteelSeries:'steelseries.com',
  'Cooler Master':'www.coolermaster.com', Wooting:'wooting.io', Roccat:'www.turtlebeach.com', ASUS:'rog.asus.com',
  Glorious:'www.gloriousgaming.com', HyperX:'hyperx.com'
};
const page=(m:Model)=>m.url || (vendor[m.brand] ? 'https://'+vendor[m.brand]+'/' : undefined);
export const supportPage = (name: string) => {
  const model=models.find(m => m.name === name);
  return model && page(model);
};

export function catalogGear(model: Model) {
  return { name: model.name, kind: model.kind as Gear['kind'], brand: model.brand,
    photo: model.photo ?? '', capabilities: page(model) ? ['supportPage'] : [] };
}
