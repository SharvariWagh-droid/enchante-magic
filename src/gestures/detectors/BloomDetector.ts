import { THRESHOLDS } from '../gestureConfig';
import { clamp } from '../../core/math';
import type { TrackedHand } from '../../vision/types';

/**
 * Bloom intent: after the bud appears, pushing the palm toward the camera
 * (the hand grows in the image) or moving it inward toward the body's centre
 * line opens the flower. Progress follows the motion and never goes back.
 */
export class BloomDetector {
  private base: { size: number; x: number; inwardSign: number } | null = null;
  progress = 0;
  cfg = THRESHOLDS.bloom;

  start(h: TrackedHand, bodyCenterX: number) {
    this.base = { size: h.size, x: h.palm.x, inwardSign: h.palm.x > bodyCenterX ? -1 : 1 };
    this.progress = 0;
  }

  get started() {
    return this.base !== null;
  }

  update(h: TrackedHand | null): number {
    if (!this.base || !h || h.stale) return this.progress;
    // Pulling the hand back (or outward) re-arms the gesture instead of
    // wasting it: the reference moves so the current position maps to the
    // progress already reached, and the next push continues from there.
    const b = this.base;
    const sizeRef = h.size / (1 + this.progress * this.cfg.pushGrowth);
    if (sizeRef < b.size) b.size = sizeRef;
    const xRef = h.palm.x - this.progress * this.cfg.inwardPalms * b.size * b.inwardSign;
    if ((xRef - b.x) * b.inwardSign < 0) b.x = xRef;
    const push = (h.size / this.base.size - 1) / this.cfg.pushGrowth;
    const inward = ((h.palm.x - this.base.x) * this.base.inwardSign) / (this.cfg.inwardPalms * this.base.size);
    this.progress = Math.max(this.progress, clamp(Math.max(push, inward)));
    return this.progress;
  }

  reset() {
    this.base = null;
    this.progress = 0;
  }
}
