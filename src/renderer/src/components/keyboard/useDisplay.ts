import { useEffect, useState } from 'react';
import { fitFrames } from '@shared/screenFrames';
import { CENTRE, decodeImage, drawInto, type DecodedFrame } from '../../media';

export function useDisplay(id: string, size?: { width: number; height: number }) {
  const [canvas] = useState(() => document.createElement('canvas'));
  useEffect(() => {
    if (!size) return;
    let disposed = false,
      timer = 0;
    let frames: DecodedFrame[] = [];
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillRect(0, 0, size.width, size.height);
    void window.sword
      .loadScreen(id, 1)
      .then(async (saved) => {
        if (!saved || disposed) return;
        frames = await decodeImage(saved.dataUrl);
        if (disposed) {
          frames.forEach((f) => f.bitmap.close());
          return;
        }
        const plan = fitFrames(frames, saved.frames, 30);
        let i = 0;
        const draw = () => {
          const f = plan[i];
          if (!f) return;
          drawInto(ctx, frames[f.index].bitmap, size.width, size.height, saved.mode, saved.pos ?? CENTRE);
          canvas.dispatchEvent(new Event('frame'));
          i = (i + 1) % plan.length;
          if (plan.length > 1) timer = window.setTimeout(draw, Math.min(f.delayMs, 500));
        };
        draw();
      })
      .catch(() => {
        /* Keep the display black if no local image can be decoded. */
      });
    return () => {
      disposed = true;
      clearTimeout(timer);
      frames.forEach((f) => f.bitmap.close());
    };
  }, [id, size, canvas]);
  return canvas;
}
