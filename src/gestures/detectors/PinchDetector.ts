import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';
import { LM, type TrackedHand } from '../../vision/types';

export type PinchPhase = 'start' | 'hold' | 'end' | null;

/** Pinch with hysteresis so it doesn't flicker at the threshold. */
export class PinchDetector {
  active = false;
  since = 0;
  point: Vec2 | null = null;
  private frames = 0;
  private lostAt = 0;
  cfg = THRESHOLDS.pinch;

  update(h: TrackedHand | null, t: number): PinchPhase {
    if (!h || h.stale) {
      if (this.active) {
        if (!this.lostAt) this.lostAt = t;
        if (t - this.lostAt > 180) {
          this.active = false;
          this.frames = 0;
          this.lostAt = 0;
          return 'end';
        }
        return 'hold';
      }
      this.frames = 0;
      return null;
    }
    this.lostAt = 0;
    const r = h.features.pinchRatio;
    this.point = {
      x: (h.lm[LM.THUMB_TIP].x + h.lm[LM.INDEX_TIP].x) / 2,
      y: (h.lm[LM.THUMB_TIP].y + h.lm[LM.INDEX_TIP].y) / 2,
    };
    if (!this.active) {
      const closed = r < this.cfg.enter && h.features.indexReach > 1.0;
      this.frames = closed ? this.frames + 1 : 0;
      if (this.frames >= 2) {
        this.active = true;
        this.since = t;
        return 'start';
      }
      return null;
    }
    if (r > this.cfg.exit) {
      this.active = false;
      this.frames = 0;
      return 'end';
    }
    return 'hold';
  }

  reset() {
    this.active = false;
    this.frames = 0;
    this.point = null;
  }
}
