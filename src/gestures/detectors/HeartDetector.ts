import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';
import { LM, type TrackedHand } from '../../vision/types';

/**
 * Two-handed heart: index fingertips touch at the top, thumb tips touch at the
 * bottom, with the index tips clearly above the thumbs. Held briefly.
 */
export class HeartDetector {
  private since = 0;
  private cooldownUntil = 0;
  progress = 0;
  cfg = THRESHOLDS.heart;

  /** geometry check only (exported for tests) */
  static shapeOf(left: TrackedHand, right: TrackedHand): { center: Vec2; size: number } | null {
    const size = (left.size + right.size) / 2;
    const li = left.lm[LM.INDEX_TIP];
    const ri = right.lm[LM.INDEX_TIP];
    const lt = left.lm[LM.THUMB_TIP];
    const rt = right.lm[LM.THUMB_TIP];
    const cfg = THRESHOLDS.heart;
    const indexTouch = Math.hypot(li.x - ri.x, li.y - ri.y) < cfg.tipsTouch * size;
    const thumbTouch = Math.hypot(lt.x - rt.x, lt.y - rt.y) < cfg.tipsTouch * size;
    const topY = (li.y + ri.y) / 2;
    const botY = (lt.y + rt.y) / 2;
    const above = botY - topY > cfg.aboveBy * size;
    const palmsApart = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y) > size * 0.9;
    if (!(indexTouch && thumbTouch && above && palmsApart)) return null;
    return { center: { x: (li.x + ri.x + lt.x + rt.x) / 4, y: (topY + botY) / 2 }, size: Math.abs(botY - topY) };
  }

  update(left: TrackedHand | null, right: TrackedHand | null, t: number): { center: Vec2; size: number } | null {
    if (!left || !right || left.stale || right.stale || t < this.cooldownUntil) {
      this.since = 0;
      this.progress = 0;
      return null;
    }
    const shape = HeartDetector.shapeOf(left, right);
    if (!shape) {
      this.since = 0;
      this.progress = 0;
      return null;
    }
    if (!this.since) this.since = t;
    this.progress = Math.min((t - this.since) / this.cfg.holdMs, 1);
    if (t - this.since >= this.cfg.holdMs) {
      this.since = 0;
      this.progress = 0;
      this.cooldownUntil = t + this.cfg.cooldownMs;
      return shape;
    }
    return null;
  }
}
