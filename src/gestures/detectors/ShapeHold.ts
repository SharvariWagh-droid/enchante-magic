import type { HandShape, TrackedHand } from '../../vision/types';

/**
 * Fires once when a hand has held one of `shapes` for `holdMs`. It re-arms
 * only after the shape has been released, so holding a pose never repeats.
 */
export class ShapeHold {
  private fired = false;
  private releasedAt = 0;
  constructor(
    public shapes: HandShape[],
    public holdMs: number,
    public releaseMs = 150,
  ) {}

  /** 0..1 while holding (for UI rings) */
  progress = 0;

  update(h: TrackedHand | null, t: number): boolean {
    const holding = !!h && !h.stale && this.shapes.includes(h.features.shape);
    if (!holding) {
      this.progress = 0;
      if (this.fired) {
        if (!this.releasedAt) this.releasedAt = t;
        if (t - this.releasedAt >= this.releaseMs) this.fired = false;
      }
      return false;
    }
    this.releasedAt = 0;
    const held = t - h!.shapeSince;
    this.progress = Math.min(held / this.holdMs, 1);
    if (!this.fired && held >= this.holdMs) {
      this.fired = true;
      return true;
    }
    return false;
  }

  get isHeld() {
    return this.fired;
  }

  reset() {
    this.fired = false;
    this.progress = 0;
  }
}
