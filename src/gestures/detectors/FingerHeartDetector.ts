import type { Vec2 } from '../../core/math';
import { LM, type HandSide, type TrackedHand } from '../../vision/types';

/**
 * The Korean finger heart (손가락 하트), one hand at a time: thumb and index
 * crossed near their tips, middle, ring and pinky folded.
 *
 * Told apart from its look-alikes:
 *  - a fist: the thumb and index tips are tucked against the palm; here they stand clear of it
 *  - a pinch / OK sign: the tips meet end to end; here the thumb crosses OVER the index
 *    (its tip passes the index line), and the other three fingers are folded
 *  - pointing: the thumb is away from the index
 *
 * Each hand has its own debounce (a short hold), hysteresis (a lower score keeps
 * the pose than starts it) and cooldown, so the two hands make hearts
 * independently and a wobbly frame neither drops nor repeats one.
 */
export const FINGER_HEART = {
  /** a hand must be tracked at least this well */
  minScore: 0.6,
  /** confidence to start the pose / to keep it */
  enter: 0.6,
  keep: 0.35,
  /** the pose must hold this long before the first heart (debounce) */
  holdMs: 160,
  /** a new heart at most this often per hand while the pose is held */
  repeatMs: 1300,
  /** and after letting go, the next heart is no sooner than this */
  cooldownMs: 650,
  /** fingertips must stand at least this far from the palm centre (palm sizes) */
  tipClear: 0.7,
  /** thumb tip to index tip/DIP, at most (palm sizes) */
  tipsNear: 0.5,
  /** a finger counts as folded when its tip is this close to the palm centre (palm
   *  sizes), even if the tracker calls it half-extended (curled toward the camera) */
  foldedNear: 0.85,
  /** how quickly the smoothed score follows the raw one (per second): a single
   *  jittery frame neither starts nor drops the pose */
  smoothRate: 14,
};

export interface FingerHeartHit {
  side: HandSide;
  /** where the little heart forms (video px): between the crossed tips */
  at: Vec2;
  /** palm size (video px), for scale */
  size: number;
  confidence: number;
}

const d2 = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** closest distance between segments ab and cd (2D) */
function segDist(a: Vec2, b: Vec2, c: Vec2, d: Vec2) {
  const ptSeg = (p: Vec2, s0: Vec2, s1: Vec2) => {
    const vx = s1.x - s0.x;
    const vy = s1.y - s0.y;
    const l2 = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - s0.x) * vx + (p.y - s0.y) * vy) / l2));
    return Math.hypot(p.x - (s0.x + vx * t), p.y - (s0.y + vy * t));
  };
  return Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b));
}

/** where segment ab crosses segment cd: params (s on ab, u on cd), or null if parallel */
function crossParams(a: Vec2, b: Vec2, c: Vec2, d: Vec2) {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const qx = c.x - a.x;
  const qy = c.y - a.y;
  return { s: (qx * sy - qy * sx) / den, u: (qx * ry - qy * rx) / den };
}

/**
 * How much a single hand looks like a finger heart, 0..1 (pure: no state).
 * Exported for tests and for the debug overlay.
 */
export function fingerHeartScore(h: TrackedHand | null): { score: number; at: Vec2 } {
  const none = { score: 0, at: { x: 0, y: 0 } };
  if (!h || h.stale || h.score < FINGER_HEART.minScore) return none;
  const lm = h.lm;
  const f = h.features;
  const size = h.size;
  const palm = h.palm;
  // middle, ring and pinky folded (curled toward the camera, as a finger heart usually
  // is, the tracker may call a finger half-extended: its tip near the palm still counts)
  const tips = [LM.MIDDLE_TIP, LM.RING_TIP, LM.PINKY_TIP];
  const folded = [2, 3, 4].filter((i, j) => !f.extended[i] || d2(lm[tips[j]], palm) / size < FINGER_HEART.foldedNear).length;
  if (folded < 3) return none;
  const tT = lm[LM.THUMB_TIP];
  const tI = lm[LM.THUMB_IP];
  const iT = lm[LM.INDEX_TIP];
  const iD = lm[LM.INDEX_DIP];
  const iP = lm[LM.INDEX_PIP];
  // both tips stand clear of the palm (a fist tucks them in)
  const clear = Math.min(d2(tT, palm), d2(iT, palm)) / size;
  if (clear < FINGER_HEART.tipClear * 0.8) return none;
  const kClear = Math.min(1, (clear - FINGER_HEART.tipClear * 0.8) / (FINGER_HEART.tipClear * 0.4));
  // the tips are together
  const near = Math.min(d2(tT, iT), d2(tT, iD)) / size;
  if (near > FINGER_HEART.tipsNear * 1.3) return none;
  const kNear = Math.min(1, Math.max(0, (FINGER_HEART.tipsNear * 1.3 - near) / (FINGER_HEART.tipsNear * 0.6)));
  // crossed: the thumb's last bone passes over the index's last two bones
  // (s runs along the thumb from its last joint to its tip, u along the index from
  // its middle joint to its tip): the crossing must come BEFORE the thumb's tip, so
  // the tip overshoots the index; a pinch only meets at the very ends (s >= 1)
  let kCross = 0;
  const x = crossParams(tI, tT, iP, iT);
  const crossed = !!x && x.s > 0.2 && x.s < 0.95 && x.u > 0.05 && x.u < 1.02;
  if (crossed) kCross = 1;
  else {
    // a near miss (the landmarks of crossed fingers jitter): partial credit
    const gap = segDist(tI, tT, iP, iT) / size;
    kCross = Math.max(0, 1 - gap / 0.14) * 0.55;
  }
  // a pinch meets tip to tip: the thumb tip sits right on the index tip and does not pass it
  const tipToTip = d2(tT, iT) / size;
  const kNotPinch = crossed ? 1 : Math.min(1, tipToTip / 0.25);
  const score = kClear * kNear * kCross * kNotPinch;
  const at = { x: (tT.x + iD.x + iT.x) / 3, y: (tT.y + iD.y + iT.y) / 3 };
  return { score, at };
}

interface SideState {
  /** the score, smoothed over the last few frames */
  smooth: number;
  lastT: number;
  on: boolean;
  since: number;
  lastFire: number;
  lastOff: number;
}

export class FingerHeartDetector {
  private st: Record<HandSide, SideState> = {
    left: { smooth: 0, lastT: -1, on: false, since: 0, lastFire: -1e9, lastOff: -1e9 },
    right: { smooth: 0, lastT: -1, on: false, since: 0, lastFire: -1e9, lastOff: -1e9 },
  };
  /** 0..1 per hand: how far the current pose is through its debounce */
  readonly progress: Record<HandSide, number> = { left: 0, right: 0 };

  reset() {
    for (const s of ['left', 'right'] as HandSide[]) {
      this.st[s] = { smooth: 0, lastT: -1, on: false, since: 0, lastFire: -1e9, lastOff: -1e9 };
      this.progress[s] = 0;
    }
  }

  update(hands: { left: TrackedHand | null; right: TrackedHand | null }, t: number): FingerHeartHit[] {
    const out: FingerHeartHit[] = [];
    for (const side of ['left', 'right'] as HandSide[]) {
      const h = hands[side];
      const s = this.st[side];
      const raw = fingerHeartScore(h);
      const at = raw.at;
      // (smoothed: frame-rate independent; a hand that vanishes drops it at once)
      const dtS = s.lastT < 0 ? 1 : Math.max(0, (t - s.lastT) / 1000);
      s.lastT = t;
      s.smooth = !h ? 0 : s.smooth + (raw.score - s.smooth) * Math.min(1, dtS * FINGER_HEART.smoothRate);
      const score = s.smooth;
      if (!s.on) {
        if (score >= FINGER_HEART.enter) {
          s.on = true;
          s.since = t;
        }
      } else if (score < FINGER_HEART.keep) {
        s.on = false;
        s.lastOff = t;
      }
      if (!s.on || !h) {
        this.progress[side] = 0;
        continue;
      }
      this.progress[side] = Math.min(1, (t - s.since) / FINGER_HEART.holdMs);
      const held = t - s.since >= FINGER_HEART.holdMs;
      const fresh = s.lastFire < s.since; // first heart of this pose
      const ready = t - s.lastFire >= (fresh ? FINGER_HEART.cooldownMs : FINGER_HEART.repeatMs);
      if (held && ready) {
        s.lastFire = t;
        out.push({ side, at, size: h.size, confidence: score });
      }
    }
    return out;
  }
}
