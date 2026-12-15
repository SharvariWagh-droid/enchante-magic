import { AngleFilter, OneEuroFilter, VecFilter, type Vec2 } from '../core/math';
import type { FrameInfo, HeadState } from './types';

export interface RawPoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

const P = {
  NOSE: 0,
  L_EYE: 2,
  R_EYE: 5,
  L_EAR: 7,
  R_EAR: 8,
  L_SHOULDER: 11,
  R_SHOULDER: 12,
  L_WRIST: 15,
  R_WRIST: 16,
  L_HIP: 23,
  R_HIP: 24,
};

const vis = (p: RawPoseLandmark | undefined, th = 0.5) => !!p && (p.visibility ?? 1) > th;

/**
 * Tracks the head (centre, width, roll, crown point) from pose landmarks and
 * smooths it heavily so a tiara never jitters, while still following quickly.
 */
export class PoseTracker {
  private center = new VecFilter(1.0, 0.004);
  private crown = new VecFilter(1.0, 0.004);
  private width = new OneEuroFilter(0.8, 0.002);
  private roll = new AngleFilter(1.0, 0.2);
  private head: HeadState | null = null;

  reset() {
    this.center.reset();
    this.crown.reset();
    this.width.reset();
    this.roll.reset();
    this.head = null;
  }

  get state() {
    return this.head;
  }

  update(landmarks: RawPoseLandmark[] | null, frame: FrameInfo, t: number): HeadState | null {
    if (!landmarks || landmarks.length < 25) {
      if (this.head && t - this.head.lastSeen > 1500) this.reset();
      return this.head;
    }
    const { width: W, height: H } = frame;
    const m = (p: RawPoseLandmark): Vec2 => ({ x: (1 - p.x) * W, y: p.y * H });

    const lE = landmarks[P.L_EAR];
    const rE = landmarks[P.R_EAR];
    const lEye = landmarks[P.L_EYE];
    const rEye = landmarks[P.R_EYE];
    const nose = landmarks[P.NOSE];
    if (!vis(nose, 0.4) && !(vis(lEye) && vis(rEye))) {
      return this.head;
    }

    let a: Vec2;
    let b: Vec2;
    let rawWidth: number;
    if (vis(lE, 0.3) && vis(rE, 0.3)) {
      a = m(lE);
      b = m(rE);
      rawWidth = Math.hypot(a.x - b.x, a.y - b.y) * 1.25;
    } else {
      a = m(lEye);
      b = m(rEye);
      rawWidth = Math.hypot(a.x - b.x, a.y - b.y) * 2.6;
    }
    // order left→right on screen so roll is the visual tilt
    if (a.x > b.x) [a, b] = [b, a];
    const rawRoll = Math.atan2(b.y - a.y, b.x - a.x);
    const eyeMid = vis(lEye) && vis(rEye) ? { x: (m(lEye).x + m(rEye).x) / 2, y: (m(lEye).y + m(rEye).y) / 2 } : m(nose);
    const rawCenter = { x: (a.x + b.x) / 2 * 0.5 + eyeMid.x * 0.5, y: (a.y + b.y) / 2 * 0.5 + eyeMid.y * 0.5 };

    const width = this.width.filter(Math.max(rawWidth, 10), t);
    const roll = this.roll.filter(rawRoll, t);
    const center = this.center.filter(rawCenter, t);
    // "up" for a rolled head is perpendicular to the ear line
    const up = { x: Math.sin(roll), y: -Math.cos(roll) };
    const crown = this.crown.filter({ x: center.x + up.x * width * 0.62, y: center.y + up.y * width * 0.62 }, t);

    const ls = landmarks[P.L_SHOULDER];
    const rs = landmarks[P.R_SHOULDER];
    const shoulderY = vis(ls) && vis(rs) ? ((ls.y + rs.y) / 2) * H : null;

    // body bounds from visible landmarks (used by spells that surround the body)
    const pts = [P.NOSE, P.L_SHOULDER, P.R_SHOULDER, P.L_HIP, P.R_HIP, P.L_WRIST, P.R_WRIST]
      .map((i) => landmarks[i])
      .filter((p) => vis(p, 0.3))
      .map(m);
    let body: HeadState['body'] = null;
    if (pts.length >= 3) {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.min(...xs) - width * 0.4;
      const maxX = Math.max(...xs) + width * 0.4;
      const minY = Math.min(...ys, center.y - width * 0.8);
      const maxY = Math.min(Math.max(...ys) + width * 0.5, H);
      body = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }

    this.head = {
      center,
      width,
      roll,
      crown,
      nose: m(nose),
      shoulderY,
      // pose "left" = subject's left, same convention as hands
      wrists: {
        left: vis(landmarks[P.L_WRIST], 0.4) ? m(landmarks[P.L_WRIST]) : null,
        right: vis(landmarks[P.R_WRIST], 0.4) ? m(landmarks[P.R_WRIST]) : null,
      },
      body,
      confidence: nose.visibility ?? 1,
      lastSeen: t,
    };
    return this.head;
  }
}
