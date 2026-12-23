import type { VisionEngine, FrameRequest, LoadStep, VisionCapabilities, VisionOptions, VisionResult } from './VisionEngine';

/** width of the frames sent to the vision models */
const VISION_W = 640;

export interface FrameResult extends VisionResult {
  /** capture time (performance.now) of the frame */
  t: number;
  /**
   * The exact frame the models saw — kept only when segmentation was
   * requested, so the vanish compositor can cut the person out of the same
   * pixels the mask was computed from (no misaligned "ghost" edges).
   */
  frame: ImageBitmap | HTMLVideoElement | null;
}

export interface SubmitRequest extends FrameRequest {
  keepFrame: boolean;
}

/**
 * The single owner of the vision models. By default the models run in a Web
 * Worker, so rendering stays smooth while inference happens in parallel; if
 * workers (or ImageBitmap transfer) are unavailable it falls back to running
 * the same engine on the main thread.
 *
 * Usage per animation frame: `submit()` a new camera frame when `busy` is
 * false, then `take()` the newest finished result (if any).
 */
export class VisionClient {
  caps: VisionCapabilities | null = null;
  mode: 'worker' | 'main' = 'worker';
  /** a frame is being processed */
  busy = false;
  private worker: Worker | null = null;
  private engine: VisionEngine | null = null;
  private latest: FrameResult | null = null;
  private pending = new Map<number, { t: number; frame: ImageBitmap | null }>();
  private nextId = 1;
  private disposed = false;

  constructor(private opts: Omit<VisionOptions, 'useModule'>) {}

  async load(onStep: (s: LoadStep) => void): Promise<VisionCapabilities> {
    const canWorker = typeof Worker !== 'undefined' && typeof createImageBitmap !== 'undefined' && !new URLSearchParams(location.search).has('mainthread');
    if (canWorker) {
      try {
        this.caps = await this.loadWorker(onStep);
        this.mode = 'worker';
        return this.caps;
      } catch (err) {
        console.warn('[enchanté] vision worker unavailable, running models on the main thread', err);
        this.worker?.terminate();
        this.worker = null;
      }
    }
    if (this.disposed) throw new Error('disposed');
    this.mode = 'main';
    // the main-thread fallback (no Web Workers) loads MediaPipe only when needed
    const { VisionEngine } = await import('./VisionEngine');
    if (this.disposed) throw new Error('disposed');
    this.engine = new VisionEngine({ ...this.opts, useModule: false });
    this.caps = await this.engine.load(onStep);
    return this.caps;
  }

  private loadWorker(onStep: (s: LoadStep) => void): Promise<VisionCapabilities> {
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module', name: 'enchante-vision' });
      this.worker = w;
      const timeout = setTimeout(() => reject(new Error('vision worker timed out while loading')), 90000);
      w.onerror = (e) => {
        clearTimeout(timeout);
        reject(new Error(e.message || 'vision worker failed to start'));
      };
      w.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (m.type === 'step') onStep(m.step);
        else if (m.type === 'ready') {
          clearTimeout(timeout);
          w.onmessage = this.onWorkerMessage;
          w.onerror = (ev) => console.error('[enchanté] vision worker error', ev.message);
          resolve(m.caps);
        } else if (m.type === 'error') {
          clearTimeout(timeout);
          reject(new Error(m.message));
        }
      };
      w.postMessage({ type: 'init', opts: { ...this.opts, useModule: true } satisfies VisionOptions });
    });
  }

  private onWorkerMessage = (e: MessageEvent) => {
    const m = e.data;
    const p = this.pending.get(m.id);
    this.pending.delete(m.id);
    this.busy = this.pending.size > 0;
    if (!p) return;
    if (m.type === 'result' && !this.disposed) {
      this.setLatest({ ...(m.result as VisionResult), t: p.t, frame: p.frame });
    } else {
      p.frame?.close();
      if (m.type === 'frame-error') console.warn('[enchanté] vision frame failed:', m.message);
    }
  };

  private setLatest(r: FrameResult) {
    // an unconsumed older result is dropped (and its frame released)
    if (this.latest?.frame instanceof ImageBitmap && this.latest.frame !== r.frame) this.latest.frame.close();
    this.latest = r;
  }

  /** Starts processing the video's current frame. Returns false if still busy. */
  submit(video: HTMLVideoElement, t: number, req: SubmitRequest): boolean {
    if (this.busy || this.disposed) return false;
    const want: FrameRequest = { pose: req.pose, seg: req.seg, face: req.face };
    if (this.mode === 'main' && this.engine) {
      this.setLatest({ ...this.engine.process(video, t, want), t, frame: req.keepFrame ? video : null });
      return true;
    }
    if (!this.worker) return false;
    this.busy = true;
    const id = this.nextId++;
    // both bitmaps are requested in the same task, so they hold the same frame
    // the models shrink every frame to ~256 px anyway: send a 640-px copy, which
    // makes the copy, the transfer and the GPU upload ~4× cheaper (landmarks are
    // normalised, so nothing downstream depends on this size)
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const k = Math.min(1, VISION_W / vw);
    const forWorker = k < 1 ? createImageBitmap(video, { resizeWidth: Math.round(vw * k), resizeHeight: Math.round(vh * k), resizeQuality: 'medium' }) : createImageBitmap(video);
    const kept = req.keepFrame ? createImageBitmap(video) : Promise.resolve(null);
    Promise.all([forWorker, kept])
      .then(([bitmap, frame]) => {
        if (this.disposed || !this.worker) {
          bitmap.close();
          frame?.close();
          this.busy = false;
          return;
        }
        this.pending.set(id, { t, frame });
        this.worker.postMessage({ type: 'frame', id, t, bitmap, want }, [bitmap]);
      })
      .catch((err) => {
        // the video had no frame yet; try again next time
        this.busy = false;
        console.debug('[enchanté] could not grab a camera frame', err);
      });
    return true;
  }

  /** The newest finished result, once. */
  take(): FrameResult | null {
    const r = this.latest;
    this.latest = null;
    return r;
  }

  dispose() {
    this.disposed = true;
    if (this.latest?.frame instanceof ImageBitmap) this.latest.frame.close();
    this.latest = null;
    for (const p of this.pending.values()) p.frame?.close();
    this.pending.clear();
    if (this.worker) {
      this.worker.postMessage({ type: 'dispose' });
      // give the worker a moment to close its models, then make sure it is gone
      const w = this.worker;
      setTimeout(() => w.terminate(), 500);
      this.worker = null;
    }
    this.engine?.dispose();
    this.engine = null;
    this.busy = false;
  }
}
