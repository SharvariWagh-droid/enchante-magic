import {
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  PoseLandmarker,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';

const LOCAL_WASM = `${import.meta.env.BASE_URL}mediapipe/wasm`;
const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';

const MODELS = {
  hand: {
    local: `${import.meta.env.BASE_URL}models/hand_landmarker.task`,
    cdn: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
  },
  pose: {
    local: `${import.meta.env.BASE_URL}models/pose_landmarker_lite.task`,
    cdn: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  },
  segmenter: {
    local: `${import.meta.env.BASE_URL}models/selfie_segmenter.tflite`,
    cdn: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  },
};

export type Delegate = 'GPU' | 'CPU';
export type LoadStep = 'runtime' | 'hands' | 'pose' | 'segmenter';

export interface VisionCapabilities {
  hands: boolean;
  pose: boolean;
  segmentation: boolean;
  delegate: Delegate;
  warnings: string[];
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
  caps: VisionCapabilities = { hands: false, pose: false, segmentation: false, delegate: 'GPU', warnings: [] };
  private lastTs = -1;
  private disposed = false;

  async load(onStep: (s: LoadStep) => void): Promise<VisionCapabilities> {
    onStep('runtime');
    const fileset = await firstOk([
      async () => {
        if (!(await modelAvailable(`${LOCAL_WASM}/vision_wasm_internal.wasm`))) throw new Error('no local wasm');
        return FilesetResolver.forVisionTasks(LOCAL_WASM);
      },
      () => FilesetResolver.forVisionTasks(CDN_WASM),
    ]);

    const urls = async (m: { local: string; cdn: string }) => ((await modelAvailable(m.local)) ? [m.local, m.cdn] : [m.cdn]);

    const withDelegates = async <T>(make: (delegate: Delegate, url: string) => Promise<T>, modelUrls: string[]) => {
      const attempts: (() => Promise<{ task: T; delegate: Delegate }>)[] = [];
      // `?cpu` in the URL skips the GPU delegate (useful when a GPU driver misbehaves).
      const forceCpu = typeof location !== 'undefined' && new URLSearchParams(location.search).has('cpu');
      for (const delegate of (forceCpu ? ['CPU'] : ['GPU', 'CPU']) as Delegate[]) {
        for (const url of modelUrls) attempts.push(async () => ({ task: await make(delegate, url), delegate }));
      }
      return firstOk(attempts);
    };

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
    const cpuForced = new URLSearchParams(location.search).has('cpu');
    if (handRes.delegate === 'CPU' && !cpuForced) this.caps.warnings.push('GPU acceleration unavailable — running on CPU, effects may be slower.');
    if (this.disposed) return this.caps;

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

  /** MediaPipe requires strictly increasing timestamps in VIDEO mode. */
  private ts(t: number) {
    const v = Math.max(Math.floor(t), this.lastTs + 1);
    this.lastTs = v;
    return v;
  }

  detectHands(video: HTMLVideoElement, t: number): HandLandmarkerResult | null {
    if (!this.hands) return null;
    return this.hands.detectForVideo(video, this.ts(t));
  }

  detectPose(video: HTMLVideoElement, t: number): PoseLandmarkerResult['landmarks'][number] | null {
    if (!this.pose) return null;
    const res = this.pose.detectForVideo(video, this.ts(t));
    const lm = res.landmarks[0] ?? null;
    res.close();
    return lm;
  }

  segment(video: HTMLVideoElement, t: number): SegmentationFrame | null {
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
    for (const task of [this.hands, this.pose, this.segmenter]) {
      try {
        task?.close();
      } catch {
        /* already closed */
      }
    }
    this.hands = this.pose = this.segmenter = null;
  }
}
