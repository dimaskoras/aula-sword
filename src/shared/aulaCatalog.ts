import entries from './aulaKeyboards.json';

const keyboards: Record<string, { name: string; url: string }> = entries;

// Match the whole reported model, including revision and suffix, never a partial family name.
export function aulaKeyboard(product = '', manufacturer = '') {
  if (!/\bAULA\b/i.test(manufacturer) && !/^\s*AULA[ _-]*/i.test(product)) return;
  const key = product.trim().toLowerCase().replace(/^aula/, '').replace(/[ _-]/g, '')
    .replace(/^(?:mechanical|gaming)?keyboard/, '').replace(/(?:mechanical|gaming)?keyboard$/, '');
  if (!Object.hasOwn(keyboards, key)) return;
  const row = keyboards[key];
  return { name: 'AULA ' + row.name, photo: 'aula-' + key, url: row.url };
}
