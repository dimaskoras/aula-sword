import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { identify } from '../src/main/gear';
import { aulaKeyboard } from '../src/shared/aulaCatalog';
import entries from '../src/shared/aulaKeyboards.json';

it('matches catalog revisions with a bundled image and HTTPS support page', () => {
  for (const [key, row] of Object.entries(entries)) {
    const photo = 'aula-' + key;
    expect(aulaKeyboard('AULA ' + row.name)?.photo).toBe(photo);
    expect(['png', 'jpg'].some(ext => existsSync('src/renderer/src/assets/gear/' + photo + '.' + ext))).toBe(true);
    expect(new URL(row.url).protocol).toBe('https:');
  }
});

it('separates shared keyboard IDs without claiming unrelated interfaces', () => {
  const d = { vendorId: 0x0c45, productId: 0x800a, usagePage: 1, usage: 6, product: 'AULA-F87 Pro V2', interface: 0, release: 1, path: 'hid-test' } as import('node-hid').Device;
  expect(identify(d)?.photo).toBe('aula-f87prov2');
  expect(identify({ ...d, usage: 2 })).toBeUndefined();
  for (const product of ['F87', 'AULA F87 unknown', 'AULA F75 Max', 'AULA-S75Pro', 'AULA F87 Virtual'])
    expect(identify({ ...d, product })).toBeUndefined();
});
