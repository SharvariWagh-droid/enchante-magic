import { THRESHOLDS } from '../gestureConfig';
import type { TrackedHand } from '../../vision/types';

/** Emits a finger count once it has been held steadily. */
export class FingerCountDetector {
  private current = -1;
  private since = 0;
  private emitted = -1;
  progress = 0;
  cfg = THRESHOLDS.fingerCount;

  update(h: TrackedHand | null, t: number): number | null {
    if (!h || h.stale) {
      this.current = -1;
      this.progress = 0;
      return null;
    }
    const c = h.features.shape === 'fist' ? 0 : h.features.fingerCount;
    if (c !== this.current) {
      this.current = c;
      this.since = t;
      this.emitted = -1;
    }
    this.progress = c > 0 ? Math.min((t - this.since) / this.cfg.holdMs, 1) : 0;
    if (c > 0 && c !== this.emitted && t - this.since >= this.cfg.holdMs) {
      this.emitted = c;
      return c;
    }
    return null;
  }
}
