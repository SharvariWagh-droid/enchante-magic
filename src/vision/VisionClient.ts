import type { VisionEngine, FrameRequest, LoadStep, VisionCapabilities, VisionOptions, VisionResult } from './VisionEngine';

/** width of the frames sent to the vision models */
const VISION_W = 640;
/** VideoFrame input for the workers (ImageBitmap where it is missing or fails) */
let useVideoFrame = typeof VideoFrame !== 'undefined' && !new URLSearchParams(location.search).has('bitmapframes');

export interface FrameResult extends VisionResult {
  /** capture time (performance.now) of the frame */
  t: number;
  /**
   * The exact frame the models saw — kept only when segmentation was
   * requested, so the vanish compositor can cut the person out of the same
   * pixels the mask was computed from (no misaligned "ghost" edges).
   */
  frame: ImageBitmap | HTMLVideoElement | null;
  /**
   * this result carries fresh pose / segmentation / face output (with two workers
   * those arrive less often than hands; without them the previous values stand)
   */
  aux: boolean;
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

  /**
   * Two workers: one runs only the hand model, the other pose, segmentation and
   * face. Before, one worker ran them one after another on every frame, so each
   * pose or segmentation pass (100-1000 ms on an integrated GPU while a 3D world
   * is drawn) delayed the next hand result: hands felt lost. Now hands never wait.
   */
  private loadWorker(onStep: (s: LoadStep) => void): Promise<VisionCapabilities> {
    const start = (tasks: 'hands' | 'aux', name: string) =>
      new Promise<{ w: Worker; caps: VisionCapabilities }>((resolve, reject) => {
        const w = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module', name });
        const timeout = setTimeout(() => reject(new Error(`vision worker (${tasks}) timed out while loading`)), 90000);
        w.onerror = (e) => {
          clearTimeout(timeout);
          reject(new Error(e.message || 'vision worker failed to start'));
        };
        w.onmessage = (e: MessageEvent) => {
          const m = e.data;
          if (m.type === 'step') onStep(m.step);
          else if (m.type === 'ready') {
            clearTimeout(timeout);
            resolve({ w, caps: m.caps });
          } else if (m.type === 'error') {
            clearTimeout(timeout);
            reject(new Error(m.message));
          }
        };
        // the body models run on the CPU (XNNPACK): measured as fast as on the GPU here,
        // and the graphics chip is left to the hand model and the 3D drawing
        w.postMessage({ type: 'init', opts: { ...this.opts, useModule: true, tasks, forceCpu: this.opts.forceCpu || tasks === 'aux' } satisfies VisionOptions });
      });
    const handsP = start('hands', 'enchante-vision-hands');
    const auxP = start('aux', 'enchante-vision-body').catch((err) => {
      console.warn('[enchanté] pose / segmentation worker unavailable', err);
      return null;
    });
    return Promise.all([handsP, auxP]).then(([h, a]) => {
      this.worker = h.w;
      h.w.onmessage = this.onHandsMessage;
      h.w.onerror = (ev) => console.error('[enchanté] vision worker error', ev.message);
      const caps: VisionCapabilities = { ...h.caps, warnings: [...h.caps.warnings] };
      if (a) {
        this.aux = a.w;
        a.w.onmessage = this.onAuxMessage;
        a.w.onerror = (ev) => console.error('[enchanté] body vision worker error', ev.message);
        caps.pose = a.caps.pose;
        caps.segmentation = a.caps.segmentation;
        caps.warnings.push(...a.caps.warnings);
      } else {
        caps.pose = false;
        caps.segmentation = false;
        caps.warnings.push('Body tracking unavailable — the tiara will follow your hands instead of your head.');
      }
      return caps;
    });
  }

  private aux: Worker | null = null;
  private auxBusy = false;
  /** pose / segmentation / face asked for while the body worker was busy: sent when it is free */
  private auxWant: FrameRequest = { pose: false, seg: false, face: false };
  private auxId = 1;
  private auxPending: { id: number; t: number; frame: ImageBitmap | null } | null = null;
  private latestHands: (VisionResult & { t: number }) | null = null;
  private latestAux: (VisionResult & { t: number; frame: ImageBitmap | null }) | null = null;
  private faceState: VisionResult['faceState'] = 'off';

  private onHandsMessage = (e: MessageEvent) => {
    const m = e.data;
    const p = this.pending.get(m.id);
    this.pending.delete(m.id);
    this.busy = this.pending.size > 0;
    if (!p) return;
    if (m.type === 'result' && !this.disposed) this.latestHands = { ...(m.result as VisionResult), t: p.t };
    else if (m.type === 'frame-error') console.warn('[enchanté] vision frame failed:', m.message);
  };

  private onAuxMessage = (e: MessageEvent) => {
    const m = e.data;
    const p = this.auxPending;
    this.auxPending = null;
    this.auxBusy = false;
    if (!p || p.id !== m.id) {
      p?.frame?.close();
      return;
    }
    if (m.type === 'result' && !this.disposed) {
      // an unconsumed older body result gives way (and its kept frame is released)
      if (this.latestAux?.frame && this.latestAux.frame !== p.frame) this.latestAux.frame.close();
      this.latestAux = { ...(m.result as VisionResult), t: p.t, frame: p.frame };
      this.faceState = (m.result as VisionResult).faceState;
    } else {
      p.frame?.close();
      if (m.type === 'frame-error') console.warn('[enchanté] body vision frame failed:', m.message);
    }
  };

  private setLatest(r: FrameResult) {
    // (main-thread fallback) an unconsumed older result is dropped (and its frame released)
    if (this.latest?.frame instanceof ImageBitmap && this.latest.frame !== r.frame) this.latest.frame.close();
    this.latest = r;
  }

  /** Starts processing the video's current frame. Returns false if still busy. */
  submit(video: HTMLVideoElement, t: number, req: SubmitRequest): boolean {
    if (this.busy || this.disposed) return false;
    const want: FrameRequest = { pose: req.pose, seg: req.seg, face: req.face };
    if (this.mode === 'main' && this.engine) {
      this.setLatest({ ...this.engine.process(video, t, want), t, frame: req.keepFrame ? video : null, aux: true });
      return true;
    }
    if (!this.worker) return false;
    this.busy = true;
    const id = this.nextId++;
    // the models shrink every frame to ~256 px anyway: send a 640-px copy, which
    // makes the copy, the transfer and the GPU upload ~4× cheaper (landmarks are
    // normalised, so nothing downstream depends on this size)
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const k = Math.min(1, VISION_W / vw);
    // A camera frame travels to a worker best as a VideoFrame: the models read it
    // straight from the camera's buffer. An ImageBitmap copy had to be read back
    // and re-uploaded inside the worker (measured: ~230 ms a hand pass in the worker
    // against ~100 ms with the video on the main thread, on an Iris Xe on battery).
    const small = (): Promise<ImageBitmap | VideoFrame> => {
      if (useVideoFrame) {
        try {
          return Promise.resolve(new VideoFrame(video, { timestamp: Math.round(t * 1000) }));
        } catch {
          useVideoFrame = false;
        }
      }
      return k < 1 ? createImageBitmap(video, { resizeWidth: Math.round(vw * k), resizeHeight: Math.round(vh * k), resizeQuality: 'medium' }) : createImageBitmap(video);
    };
    // the body worker: whatever was asked for since it last ran, when it is free
    if (this.aux) {
      this.auxWant = { pose: this.auxWant.pose || req.pose, seg: this.auxWant.seg || req.seg, face: !!(this.auxWant.face || req.face) };
    }
    const sendAux = !!this.aux && !this.auxBusy && (this.auxWant.pose || this.auxWant.seg || !!this.auxWant.face);
    const auxWant = this.auxWant;
    if (sendAux) {
      this.auxBusy = true;
      this.auxWant = { pose: false, seg: false, face: false };
    }
    // all bitmaps are requested in the same task, so they hold the same frame
    const handsBitmap = small();
    const auxBitmap = sendAux ? small() : Promise.resolve(null);
    // the exact frame the mask is computed from, for the person cut-out
    const kept = sendAux && auxWant.seg && req.keepFrame !== false ? createImageBitmap(video) : Promise.resolve(null);
    Promise.all([handsBitmap, auxBitmap, kept])
      .then(([bitmap, aBitmap, frame]) => {
        if (this.disposed || !this.worker) {
          bitmap.close();
          aBitmap?.close();
          frame?.close();
          this.busy = false;
          this.auxBusy = false;
          return;
        }
        this.pending.set(id, { t, frame: null });
        this.worker.postMessage({ type: 'frame', id, t, bitmap, want: { pose: false, seg: false, face: false } }, [bitmap]);
        if (aBitmap && this.aux) {
          const aid = this.auxId++;
          this.auxPending = { id: aid, t, frame };
          this.aux.postMessage({ type: 'frame', id: aid, t, bitmap: aBitmap, want: auxWant }, [aBitmap]);
        } else frame?.close();
      })
      .catch((err) => {
        // the video had no frame yet; try again next time
        this.busy = false;
        if (sendAux) {
          this.auxBusy = false;
          this.auxWant = auxWant;
        }
        console.debug('[enchanté] could not grab a camera frame', err);
      });
    return true;
  }

  /** The newest finished result, once: the newest hands, with any new body results. */
  take(): FrameResult | null {
    if (this.mode === 'main') {
      const r = this.latest;
      this.latest = null;
      return r;
    }
    const h = this.latestHands;
    if (!h) return null;
    const a = this.latestAux;
    this.latestHands = null;
    this.latestAux = null;
    return {
      hands: h.hands,
      pose: a?.pose ?? null,
      poseRequested: a?.poseRequested ?? false,
      seg: a?.seg ?? null,
      face: a?.face ?? null,
      faceState: a?.faceState ?? this.faceState,
      ms: { hands: h.ms.hands, pose: a?.ms.pose ?? 0, seg: a?.ms.seg ?? 0, face: a?.ms.face ?? 0 },
      t: h.t,
      frame: a?.frame ?? null,
      aux: !!a,
    };
  }

  dispose() {
    this.disposed = true;
    if (this.latest?.frame instanceof ImageBitmap) this.latest.frame.close();
    this.latest = null;
    for (const p of this.pending.values()) p.frame?.close();
    this.pending.clear();
    if (this.latestAux?.frame) this.latestAux.frame.close();
    this.latestAux = null;
    this.latestHands = null;
    this.auxPending?.frame?.close();
    this.auxPending = null;
    if (this.aux) {
      this.aux.postMessage({ type: 'dispose' });
      const a = this.aux;
      setTimeout(() => a.terminate(), 500);
      this.aux = null;
    }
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
