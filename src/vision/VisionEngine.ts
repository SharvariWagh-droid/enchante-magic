import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  PoseLandmarker,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';

const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';

const MODELS = {
  hand: {
    local: 'models/hand_landmarker.task',
    cdn: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
  },
  pose: {
    local: 'models/pose_landmarker_lite.task',
    cdn: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  },
  segmenter: {
    local: 'models/selfie_segmenter.tflite',
    cdn: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  },
  face: {
    local: 'models/face_landmarker.task',
    cdn: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
  },
};

import { FACE_BLENDS, type FaceBlend } from './faceBlends';
export { FACE_BLENDS, type FaceBlend };

/** off = never requested · loading = lazily loading on first request · ready · failed */
export type FaceModelState = 'off' | 'loading' | 'ready' | 'failed';

export interface FaceFrame {
  /** 478 landmarks × (x, y, z), normalised like hand landmarks, un-mirrored */
  lm: Float32Array;
  blend: Record<FaceBlend, number>;
}

export type Delegate = 'GPU' | 'CPU';
export type LoadStep = 'runtime' | 'hands' | 'pose' | 'segmenter';

export interface VisionCapabilities {
  hands: boolean;
  pose: boolean;
  segmentation: boolean;
  delegate: Delegate;
  warnings: string[];
}

/** Anything MediaPipe can read a frame from (the video on the main thread, an ImageBitmap in the worker). */
export type FrameSource = HTMLVideoElement | ImageBitmap | VideoFrame;

export interface VisionOptions {
  /** absolute URL of the app's base path, e.g. http://localhost:5173/ */
  baseUrl: string;
  /** skip the GPU delegate (`?cpu` in the page URL) */
  forceCpu: boolean;
  /** use the ES-module build of the wasm loader (required inside module workers) */
  useModule: boolean;
  /**
   * which models this engine loads: everything (default), only the hands, or the
   * rest (pose, segmentation, face). The worker setup runs hands in a worker of
   * their own, so a slow pose or segmentation never delays the next hand result.
   */
  tasks?: 'all' | 'hands' | 'aux';
}

export interface FrameRequest {
  pose: boolean;
  seg: boolean;
  /** run the face landmarker (loaded lazily the first time this is true) */
  face?: boolean;
}

export interface RawHandData {
  landmarks: { x: number; y: number; z: number }[];
  label: string;
  score: number;
}

/** Everything the models found in one camera frame. Plain data, so it can cross a worker boundary. */
export interface VisionResult {
  hands: RawHandData[];
  /** null = not requested or no person found */
  pose: { x: number; y: number; z: number; visibility?: number }[] | null;
  poseRequested: boolean;
  seg: SegmentationFrame | null;
  /** null = not requested, not loaded yet, or no face found */
  face: FaceFrame | null;
  faceState: FaceModelState;
  ms: { hands: number; pose: number; seg: number; face: number };
}

export interface SegmentationFrame {
  /** person confidence 0..1, row-major, un-mirrored */
  mask: Float32Array;
  width: number;
  height: number;
}

async function firstOk<T>(attempts: (() => Promise<T>)[]): Promise<T> {
  let last: unknown;
  for (const a of attempts) {
    try {
      return await a();
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function modelAvailable(url: string) {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    const type = r.headers.get('content-type') ?? '';
    // Vite answers unknown paths with index.html, so check it is not HTML.
    return r.ok && !type.includes('text/html');
  } catch {
    return false;
  }
}

/**
 * Owns the MediaPipe tasks. Hands are required; pose and segmentation are
 * optional and the show degrades gracefully without them.
 */
export class VisionEngine {
  hands: HandLandmarker | null = null;
  pose: PoseLandmarker | null = null;
  segmenter: ImageSegmenter | null = null;
  face: FaceLandmarker | null = null;
  faceState: FaceModelState = 'off';
  /** set by load(): builds a task with the same GPU→CPU / local→CDN fallbacks */
  private makeFace: (() => Promise<FaceLandmarker>) | null = null;
  caps: VisionCapabilities = { hands: false, pose: false, segmentation: false, delegate: 'GPU', warnings: [] };
  private lastTs = -1;
  private disposed = false;

  constructor(private opts: VisionOptions) {}

  async load(onStep: (s: LoadStep) => void): Promise<VisionCapabilities> {
    onStep('runtime');
    const { baseUrl, useModule } = this.opts;
    const localWasm = new URL('mediapipe/wasm', baseUrl).href;
    const wasmFile = useModule ? 'vision_wasm_module_internal.wasm' : 'vision_wasm_internal.wasm';
    const fileset = await firstOk([
      async () => {
        if (!(await modelAvailable(`${localWasm}/${wasmFile}`))) throw new Error('no local wasm');
        return FilesetResolver.forVisionTasks(localWasm, useModule);
      },
      () => FilesetResolver.forVisionTasks(CDN_WASM, useModule),
    ]);

    const urls = async (m: { local: string; cdn: string }) => {
      const local = new URL(m.local, baseUrl).href;
      return (await modelAvailable(local)) ? [local, m.cdn] : [m.cdn];
    };

    // The ES-module loader (used in workers) is evaluated only once, but
    // MediaPipe clears the global `ModuleFactory` after creating each task.
    // Re-supply it before every task so pose and segmentation can load too.
    const restoreFactory = async () => {
      if (!useModule) return;
      const mod = await import(/* @vite-ignore */ fileset.wasmLoaderPath);
      (globalThis as unknown as { ModuleFactory?: unknown }).ModuleFactory = mod.default;
    };

    const withDelegates = async <T>(make: (delegate: Delegate, url: string) => Promise<T>, modelUrls: string[]) => {
      const attempts: (() => Promise<{ task: T; delegate: Delegate }>)[] = [];
      for (const delegate of (this.opts.forceCpu ? ['CPU'] : ['GPU', 'CPU']) as Delegate[]) {
        for (const url of modelUrls)
          attempts.push(async () => {
            await restoreFactory();
            return { task: await make(delegate, url), delegate };
          });
      }
      return firstOk(attempts);
    };

    // The face model is only needed by one spell, so it is loaded on demand.
    this.makeFace = async () =>
      (
        await withDelegates(
          (delegate, modelAssetPath) =>
            FaceLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numFaces: 1,
              outputFaceBlendshapes: true,
              minFaceDetectionConfidence: 0.5,
              minFacePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5,
            }),
          await urls(MODELS.face),
        )
      ).task;

    const tasks = this.opts.tasks ?? 'all';
    if (tasks !== 'aux') {
    onStep('hands');
    const handRes = await withDelegates(
      (delegate, modelAssetPath) =>
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
      await urls(MODELS.hand),
    );
    this.hands = handRes.task;
    this.caps.hands = true;
    this.caps.delegate = handRes.delegate;
    if (handRes.delegate === 'CPU' && !this.opts.forceCpu) this.caps.warnings.push('GPU acceleration unavailable — running on CPU, effects may be slower.');
    }
    if (this.disposed || tasks === 'hands') return this.caps;

    onStep('pose');
    try {
      const poseRes = await withDelegates(
        (delegate, modelAssetPath) =>
          PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        await urls(MODELS.pose),
      );
      this.pose = poseRes.task;
      this.caps.pose = true;
    } catch (e) {
      console.warn('[enchanté] pose model failed to load', e);
      this.caps.warnings.push('Body tracking unavailable — the tiara will follow your hands instead of your head.');
    }
    if (this.disposed) return this.caps;

    onStep('segmenter');
    try {
      const segRes = await withDelegates(
        (delegate, modelAssetPath) =>
          ImageSegmenter.createFromOptions(fileset, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          }),
        await urls(MODELS.segmenter),
      );
      this.segmenter = segRes.task;
      this.caps.segmentation = true;
    } catch (e) {
      console.warn('[enchanté] segmentation model failed to load', e);
      this.caps.warnings.push('Body segmentation unavailable — the Vanishing Spell is disabled.');
    }
    return this.caps;
  }

  /** Starts loading the face model in the background (once). */
  private ensureFace() {
    if (this.faceState !== 'off' || !this.makeFace) return;
    this.faceState = 'loading';
    this.makeFace().then(
      (task) => {
        if (this.disposed) return task.close();
        this.face = task;
        this.faceState = 'ready';
      },
      (e) => {
        console.warn('[enchanté] face model failed to load', e);
        this.faceState = 'failed';
      },
    );
  }

  /** MediaPipe requires strictly increasing timestamps in VIDEO mode. */
  private ts(t: number) {
    const v = Math.max(Math.floor(t), this.lastTs + 1);
    this.lastTs = v;
    return v;
  }

  /** Runs the requested models on one frame. */
  process(src: FrameSource, t: number, want: FrameRequest): VisionResult {
    const t0 = performance.now();
    const hands: RawHandData[] = [];
    const hr = this.detectHands(src, t);
    hr?.landmarks.forEach((lm, i) => {
      const c = hr.handedness[i]?.[0];
      hands.push({ landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })), label: c?.categoryName ?? 'Right', score: c?.score ?? 0 });
    });
    const t1 = performance.now();
    const poseRequested = want.pose && !!this.pose;
    const pose = poseRequested ? this.detectPose(src, t) : null;
    const t2 = performance.now();
    const seg = want.seg ? this.segment(src, t) : null;
    const t3 = performance.now();
    if (want.face) this.ensureFace();
    const face = want.face && this.face ? this.detectFace(src, t) : null;
    const t4 = performance.now();
    return {
      hands,
      pose: pose && pose.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
      poseRequested,
      seg,
      face,
      faceState: this.faceState,
      ms: { hands: t1 - t0, pose: t2 - t1, seg: t3 - t2, face: want.face && this.face ? t4 - t3 : 0 },
    };
  }

  detectHands(video: FrameSource, t: number): HandLandmarkerResult | null {
    if (!this.hands) return null;
    return this.hands.detectForVideo(video, this.ts(t));
  }

  detectPose(video: FrameSource, t: number): PoseLandmarkerResult['landmarks'][number] | null {
    if (!this.pose) return null;
    const res = this.pose.detectForVideo(video, this.ts(t));
    const lm = res.landmarks[0] ?? null;
    res.close();
    return lm;
  }

  detectFace(video: FrameSource, t: number): FaceFrame | null {
    if (!this.face) return null;
    const res = this.face.detectForVideo(video, this.ts(t));
    const pts = res.faceLandmarks[0];
    if (!pts) return null;
    const lm = new Float32Array(pts.length * 3);
    for (let i = 0; i < pts.length; i++) {
      lm[i * 3] = pts[i].x;
      lm[i * 3 + 1] = pts[i].y;
      lm[i * 3 + 2] = pts[i].z;
    }
    const blend = Object.fromEntries(FACE_BLENDS.map((k) => [k, 0])) as Record<FaceBlend, number>;
    for (const c of res.faceBlendshapes[0]?.categories ?? []) if (c.categoryName in blend) blend[c.categoryName as FaceBlend] = c.score;
    return { lm, blend };
  }

  segment(video: FrameSource, t: number): SegmentationFrame | null {
    if (!this.segmenter) return null;
    const res = this.segmenter.segmentForVideo(video, this.ts(t));
    try {
      const m = res.confidenceMasks?.[0];
      if (!m) return null;
      // copy: the underlying buffer is released by close()
      return { mask: new Float32Array(m.getAsFloat32Array()), width: m.width, height: m.height };
    } finally {
      res.close();
    }
  }

  dispose() {
    this.disposed = true;
    for (const task of [this.hands, this.pose, this.segmenter, this.face]) {
      try {
        task?.close();
      } catch {
        /* already closed */
      }
    }
    this.hands = this.pose = this.segmenter = null;
    this.face = null;
  }
}
