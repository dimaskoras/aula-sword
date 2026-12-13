import { rgb565 } from '@shared/protocols/aula04';
import { modelById } from '@shared/models';
import { useStore } from '../../store';

const pending = 'aula-sword.initial-screen';
export function queueModelScreen(id: string) {
  if (id === 's75pro') localStorage.setItem(pending, id);
}

export async function showModelScreen() {
  const id = localStorage.getItem(pending);
  if (id !== 's75pro') return;
  const store = useStore.getState();
  const model = modelById(id);
  if (!model?.screen || !store.prefs.knownDevices.includes(id) || store.deviceFor(id)?.link !== 'usb') return;
  // Consume before any await. Never retry a write with an unknown outcome.
  localStorage.removeItem(pending);
  try {
    if (await window.aula.loadScreen(id, 1)) return;
    if (useStore.getState().busy[id + ':uploadScreen']) return;
    const c = document.createElement('canvas');
    const { width, height } = model.screen;
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#11161a';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#60CDFF';
    ctx.font = '600 20px Segoe UI';
    ctx.fillText(model.brand, width / 2, height / 2 - 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px Segoe UI';
    ctx.fillText(model.name, width / 2, height / 2 + 14, width - 12);
    const dataUrl = c.toDataURL();
    const pixels = rgb565(ctx.getImageData(0, 0, width, height).data, width, height);
    await store.call(id, 'uploadScreen', [{ pixels, delayMs: 100 }], 1);
    await window.aula.saveScreen(id, 1, { name: model.name, mode: 'fit', frames: 1, dataUrl, thumb: dataUrl });
  } catch {
    store.toast('Не удалось установить заставку. Проверьте раздел «Экран».', 'error');
  }
}
