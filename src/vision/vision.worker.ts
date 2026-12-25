/// <reference lib="webworker" />
/**
 * Runs the MediaPipe models off the main thread, so drawing the show never
 * waits for hand / pose / segmentation inference.
 *
 * Protocol (main → worker):
 *   { type: 'init', opts: VisionOptions }
 *   { type: 'frame', id, t, bitmap: ImageBitmap, want: FrameRequest }   (bitmap is transferred)
 *   { type: 'dispose' }
 * (worker → main):
 *   { type: 'step', step } · { type: 'ready', caps } · { type: 'error', message }
 *   { type: 'result', id, result: VisionResult }                        (mask buffer is transferred)
 */
import { VisionEngine, type FrameRequest, type VisionOptions } from './VisionEngine';

type InMsg =
  | { type: 'init'; opts: VisionOptions }
  | { type: 'frame'; id: number; t: number; bitmap: ImageBitmap | VideoFrame; want: FrameRequest }
  | { type: 'dispose' };

declare const self: DedicatedWorkerGlobalScope;
let engine: VisionEngine | null = null;

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const m = e.data;
  if (m.type === 'init') {
    engine = new VisionEngine(m.opts);
    try {
      const caps = await engine.load((step) => self.postMessage({ type: 'step', step }));
      self.postMessage({ type: 'ready', caps });
    } catch (err) {
      self.postMessage({ type: 'error', message: String((err as Error)?.message ?? err) });
    }
  } else if (m.type === 'frame') {
    try {
      if (!engine) throw new Error('vision worker not initialised');
      const result = engine.process(m.bitmap, m.t, m.want);
      const transfer: Transferable[] = [];
      if (result.seg) transfer.push(result.seg.mask.buffer);
      if (result.face) transfer.push(result.face.lm.buffer);
      self.postMessage({ type: 'result', id: m.id, result }, transfer);
    } catch (err) {
      self.postMessage({ type: 'frame-error', id: m.id, message: String((err as Error)?.message ?? err) });
    } finally {
      m.bitmap.close();
    }
  } else if (m.type === 'dispose') {
    engine?.dispose();
    engine = null;
    self.close();
  }
};
