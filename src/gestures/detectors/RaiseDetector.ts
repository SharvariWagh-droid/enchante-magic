import { THRESHOLDS } from '../gestureConfig';
import type { HeadState, TrackedHand } from '../../vision/types';

/** Both hands raised above the head (or high in the frame without pose). */
export class RaiseDetector {
  private since = 0;
  private cooldownUntil = 0;
  progress = 0;
  cfg = THRESHOLDS.raise;

  update(left: TrackedHand | null, right: TrackedHand | null, head: HeadState | null, frameH: number, t: number): boolean {
    if (!left || !right || left.stale || right.stale || t < this.cooldownUntil) {
      this.since = 0;
      this.progress = 0;
      return false;
    }
    const line = head ? head.center.y - head.width * 0.25 : frameH * 0.33;
    const raised = left.palm.y < line && right.palm.y < line;
    if (!raised) {
      this.since = 0;
      this.progress = 0;
      return false;
    }
    if (!this.since) this.since = t;
    this.progress = Math.min((t - this.since) / this.cfg.holdMs, 1);
    if (t - this.since >= this.cfg.holdMs) {
      this.since = 0;
      this.progress = 0;
      this.cooldownUntil = t + this.cfg.cooldownMs;
      return true;
    }
    return false;
  }

  reset() {
    this.since = 0;
    this.cooldownUntil = 0;
  }
}
