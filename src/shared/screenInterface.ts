/** Observed S75Pro screen collection: MI_02, vendor page FF68, usage 61.
 * Windows HidP_GetCaps independently reported output=4097/input=65 for it.
 * Selection is metadata-only; no dummy output reports are sent to discover it.
 */
interface Collection { path?: string; interface?: number; usagePage?: number; usage?: number }
export function selectS75Screen<T extends Collection>(candidates: T[]): T {
  const matches = candidates.filter((d) => {
    const match = /mi_([0-9a-f]{2})/i.exec(d.path ?? '');
    const iface = match ? parseInt(match[1], 16) : d.interface;
    return iface === 2 && d.usagePage === 0xFF68 && d.usage === 0x61;
  });
  if (matches.length !== 1) throw new Error(matches.length ? 'Неоднозначный интерфейс экрана: подключено несколько подходящих устройств.' : 'USB-интерфейс экранчика MI_02/FF68:61 не найден. Переподключите клавиатуру по USB.');
  return matches[0];
}
