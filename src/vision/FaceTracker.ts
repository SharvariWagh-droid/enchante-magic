import type { Vec2 } from '../core/math';
import { clamp } from '../core/math';
import type { FaceFrame, FaceModelState } from './VisionEngine';
import { FACE_BLENDS, type FaceBlend } from './faceBlends';

/** Landmark indices of MediaPipe's 478-point face mesh that the filters use. */
export const FACE = {
  FOREHEAD: 10,
  CHIN: 152,
  NOSE_TIP: 1,
  NOSE_BASE: 2,
  /** face edges at cheekbone height (image-left / image-right of the un-mirrored frame) */
  EDGE_A: 234,
  EDGE_B: 454,
  CHEEK_A: 205,
  CHEEK_B: 425,
  MOUTH_A: 61,
  MOUTH_B: 291,
  LIP_TOP: 13,
  LIP_BOTTOM: 14,
  LIP_TOP_OUTER: 0,
  LIP_BOTTOM_OUTER: 17,
  /** eye centres (iris), upper and lower lid */
  IRIS_A: 468,
  IRIS_B: 473,
  EYE_A_TOP: 159,
  EYE_A_BOTTOM: 145,
  EYE_A_OUT: 33,
  EYE_A_IN: 133,
  EYE_B_TOP: 386,
  EYE_B_BOTTOM: 374,
  EYE_B_OUT: 263,
  EYE_B_IN: 362,
  BROW_A: 105,
  BROW_B: 334,
} as const;

/** The face outline, in order (MediaPipe FACEMESH_FACE_OVAL). */
export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127,
  162, 21, 54, 103, 67, 109,
];

/** One eye, in mirrored video px. `open` is 0 (closed) … 1 (wide). */
export interface EyeInfo {
  c: Vec2;
  iris: Vec2;
  w: number;
  open: number;
}

/** A face as the show sees it: mirrored video px, smoothed between model frames. */
export interface FaceInfo {
  /** the eye on the left / right of the mirrored screen */
  eyeL: EyeInfo;
  eyeR: EyeInfo;
  nose: Vec2;
  noseBase: Vec2;
  mouthL: Vec2;
  mouthR: Vec2;
  lipTop: Vec2;
  lipBottom: Vec2;
  forehead: Vec2;
  chin: Vec2;
  cheekL: Vec2;
  cheekR: Vec2;
  /** midpoint between the eyes */
  center: Vec2;
  /** distance between the eye centres (the unit for every filter size) */
  eyeDist: number;
  /** face width at cheekbone height */
  width: number;
  /** chin → forehead length */
  height: number;
  /** roll angle of the eye line, rad */
  roll: number;
  /** "up" direction of the face (unit vector) */
  up: Vec2;
  /** −1 … 1: how far the head is turned to the side (0 = facing the camera) */
  yaw: number;
  /** 0 … 1 mouth opening */
  mouthOpen: number;
  /** 0 … 1 */
  smile: number;
  blend: Record<FaceBlend, number>;
}

const N = 478;
const blank = () => Object.fromEntries(FACE_BLENDS.map((k) => [k, 0])) as Record<FaceBlend, number>;

/**
 * Turns face-landmarker results into a smooth, mirrored FaceInfo.
 *
 * Model results arrive at the vision rate (often 10–25 fps); every render
 * frame `tick()` eases the shown landmarks toward the newest result, so
 * filters glide instead of stepping. Fast head motion eases faster, so they
 * never lag far behind.
 */
export class FaceTracker {
  modelState: FaceModelState = 'off';
  /** the face is in the newest results */
  present = false;
  lastSeen = -Infinity;
  /** when the current sighting began / when the face was last lost */
  seenSince = -Infinity;
  goneSince: number | null = null;
  info: FaceInfo | null = null;

  private target = new Float32Array(N * 3);
  private shown = new Float32Array(N * 3);
  private blendT = blank();
  private blendS = blank();
  private has = false;
  private frameW = 1280;

  /** a vision result arrived (face = null: requested but not found) */
  ingest(face: FaceFrame | null, state: FaceModelState, frame: { width: number; height: number }, t: number) {
    this.modelState = state;
    if (!face || face.lm.length < N * 3) {
      if (this.present) this.goneSince = t;
      this.present = false;
      return;
    }
    if (!this.present) {
      this.seenSince = t;
      this.goneSince = null;
    }
    this.present = true;
    this.lastSeen = t;
    this.frameW = frame.width;
    const { width: W, height: H } = frame;
    const src = face.lm;
    const dst = this.target;
    for (let i = 0; i < N; i++) {
      dst[i * 3] = (1 - src[i * 3]) * W;
      dst[i * 3 + 1] = src[i * 3 + 1] * H;
      dst[i * 3 + 2] = src[i * 3 + 2] * W;
    }
    for (const k of FACE_BLENDS) this.blendT[k] = face.blend[k] ?? 0;
    if (!this.has) {
      this.shown.set(dst);
      Object.assign(this.blendS, this.blendT);
      this.has = true;
    }
  }

  /** every render frame */
  tick(dt: number, t: number) {
    if (!this.has) return;
    // forget a face that has been gone for a while
    if (!this.present && t - this.lastSeen > 450) {
      this.info = null;
      return;
    }
    const s = this.shown;
    const g = this.target;
    // how far the face moved since the last shown frame → catch up faster
    const move = Math.hypot(g[FACE.NOSE_TIP * 3] - s[FACE.NOSE_TIP * 3], g[FACE.NOSE_TIP * 3 + 1] - s[FACE.NOSE_TIP * 3 + 1]);
    const rate = 16 + clamp(move / (this.frameW * 0.02)) * 30;
    const k = 1 - Math.exp(-dt * rate);
    for (let i = 0; i < s.length; i++) s[i] += (g[i] - s[i]) * k;
    const kb = 1 - Math.exp(-dt * 18);
    for (const b of FACE_BLENDS) this.blendS[b] += (this.blendT[b] - this.blendS[b]) * kb;
    this.info = this.derive();
  }

  /** a smoothed landmark in mirrored video px */
  p(i: number): Vec2 {
    return { x: this.shown[i * 3], y: this.shown[i * 3 + 1] };
  }

  reset() {
    this.present = false;
    this.has = false;
    this.info = null;
    this.goneSince = null;
    this.seenSince = -Infinity;
    this.lastSeen = -Infinity;
  }

  private derive(): FaceInfo {
    const p = (i: number) => this.p(i);
    const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
    const eye = (iris: number, top: number, bottom: number, out: number, inn: number, blink: number): EyeInfo => {
      const o = p(out);
      const i = p(inn);
      const w = d(o, i);
      const lid = d(p(top), p(bottom)) / Math.max(1, w);
      return {
        c: { x: (o.x + i.x) / 2, y: (o.y + i.y) / 2 },
        iris: p(iris),
        w,
        open: clamp(Math.min(lid / 0.32, 1 - blink * 0.9)),
      };
    };
    const a = eye(FACE.IRIS_A, FACE.EYE_A_TOP, FACE.EYE_A_BOTTOM, FACE.EYE_A_OUT, FACE.EYE_A_IN, this.blendS.eyeBlinkRight);
    const b = eye(FACE.IRIS_B, FACE.EYE_B_TOP, FACE.EYE_B_BOTTOM, FACE.EYE_B_OUT, FACE.EYE_B_IN, this.blendS.eyeBlinkLeft);
    // after mirroring, landmark set A (the subject's right eye) is usually on the screen's right
    const [eyeL, eyeR] = a.c.x < b.c.x ? [a, b] : [b, a];
    const mA = p(FACE.MOUTH_A);
    const mB = p(FACE.MOUTH_B);
    const [mouthL, mouthR] = mA.x < mB.x ? [mA, mB] : [mB, mA];
    const cA = p(FACE.CHEEK_A);
    const cB = p(FACE.CHEEK_B);
    const [cheekL, cheekR] = cA.x < cB.x ? [cA, cB] : [cB, cA];
    const eA = p(FACE.EDGE_A);
    const eB = p(FACE.EDGE_B);
    const nose = p(FACE.NOSE_TIP);
    const forehead = p(FACE.FOREHEAD);
    const chin = p(FACE.CHIN);
    const center = { x: (eyeL.c.x + eyeR.c.x) / 2, y: (eyeL.c.y + eyeR.c.y) / 2 };
    const eyeDist = Math.max(1, d(eyeL.c, eyeR.c));
    const roll = Math.atan2(eyeR.c.y - eyeL.c.y, eyeR.c.x - eyeL.c.x);
    const width = d(eA, eB);
    // yaw: where the nose tip sits between the two face edges
    const lo = Math.min(eA.x, eB.x);
    const span = Math.max(1, Math.abs(eA.x - eB.x));
    const yaw = clamp(((nose.x - lo) / span - 0.5) * 2.4, -1, 1);
    const lipTop = p(FACE.LIP_TOP);
    const lipBottom = p(FACE.LIP_BOTTOM);
    const mouthW = Math.max(1, d(mouthL, mouthR));
    const mouthOpen = clamp(Math.max(d(lipTop, lipBottom) / mouthW / 0.55, this.blendS.jawOpen * 1.2));
    return {
      eyeL,
      eyeR,
      nose,
      noseBase: p(FACE.NOSE_BASE),
      mouthL,
      mouthR,
      lipTop,
      lipBottom,
      forehead,
      chin,
      cheekL,
      cheekR,
      center,
      eyeDist,
      width,
      height: d(forehead, chin),
      roll,
      up: { x: Math.sin(roll), y: -Math.cos(roll) },
      yaw,
      mouthOpen,
      smile: clamp((this.blendS.mouthSmileLeft + this.blendS.mouthSmileRight) / 1.4),
      blend: { ...this.blendS },
    };
  }
}
