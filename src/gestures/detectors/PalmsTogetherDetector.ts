import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';
import type { TrackedHand } from '../../vision/types';

/**
 * Both palms brought together (a "prayer" / closing-the-book motion) and held
 * for a moment. Purely visual — sounds can never trigger it.
 *
 * 1. Arm: both hands seen clearly apart (≥ `apart` palm sizes between palm
 *    centres). This stops a pose that merely *starts* close from firing.
 * 2. Touch: the palms come within `together` palm sizes — or the two hands
 *    merge into one detection exactly where they were converging (MediaPipe
 *    often loses one of two touching hands).
 * 3. Confirm: the touch is held for `holdMs`.
 */
function minGap(a: TrackedHand, b: TrackedHand) {
  let m = Infinity;
  for (const p of a.lm) {
    for (const q of b.lm) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < m) m = d;
    }
  }
  return m;
}

export class PalmsTogetherDetector {
  cfg = THRESHOLDS.palms;
  private armed = false;
  private touchSince: number | null = null;
  private lastBoth: { mid: Vec2; d: number; t: number; size: number } | null = null;
  private cooldownUntil = 0;
  /** last distance between the palms in palm sizes (for feedback) */
  distance: number | null = null;
  /** closest distance between the two hands' landmarks, in palm sizes */
  gap: number | null = null;
  /** 0..1 while the touch is being confirmed */
  progress = 0;

  get isArmed() {
    return this.armed;
  }

  reset() {
    this.armed = false;
    this.touchSince = null;
    this.lastBoth = null;
    this.distance = null;
    this.progress = 0;
  }

  update(left: TrackedHand | null, right: TrackedHand | null, t: number): Vec2 | null {
    this.progress = 0;
    let touching = false;
    let at: Vec2 | null = null;
    if (left && right) {
      const size = (left.size + right.size) / 2;
      const d = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y) / size;
      const mid = { x: (left.palm.x + right.palm.x) / 2, y: (left.palm.y + right.palm.y) / 2 };
      this.distance = d;
      if (!left.stale && !right.stale) {
        this.lastBoth = { mid, d, t, size };
        if (d >= this.cfg.apart) this.armed = true;
      }
      // touching: the palms overlap (prayer pose, centres close) or the two hands meet
      // edge to edge (closest landmarks almost touching)
      this.gap = minGap(left, right) / size;
      touching = d <= this.cfg.together || (this.gap <= this.cfg.gap && d <= this.cfg.together * 1.5);
      at = mid;
    } else {
      // one detection left: did the two hands just merge where they were meeting?
      const h = left ?? right;
      const lb = this.lastBoth;
      if (h && lb && t - lb.t <= this.cfg.mergeMemoryMs && lb.d <= this.cfg.mergeFrom) {
        const fromMid = Math.hypot(h.palm.x - lb.mid.x, h.palm.y - lb.mid.y) / lb.size;
        if (fromMid <= this.cfg.mergedRadius) {
          touching = true;
          at = lb.mid;
          // still merged where they met: keep the memory alive while the touch is held
          lb.t = t;
        }
      }
      if (!h) this.distance = null;
    }
    if (!touching || !this.armed || t < this.cooldownUntil) {
      this.touchSince = null;
      return null;
    }
    this.touchSince ??= t;
    this.progress = Math.min((t - this.touchSince) / this.cfg.holdMs, 1);
    if (t - this.touchSince < this.cfg.holdMs) return null;
    this.armed = false;
    this.touchSince = null;
    this.cooldownUntil = t + this.cfg.cooldownMs;
    return at;
  }
}
