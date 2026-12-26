/**
 * Paints the realistic fire textures off the main thread (see fireTex.ts): it gets the
 * list of (temperature, variant) to paint and sends each lick's pixels back as it goes.
 */
import { flamePixels } from './fireTexPaint';

self.onmessage = (e: MessageEvent<[0 | 1 | 2, number][]>) => {
  for (const [t, v] of e.data) {
    const d = flamePixels(t, v);
    (self as unknown as Worker).postMessage({ t, v, d }, [d.buffer]);
  }
};
