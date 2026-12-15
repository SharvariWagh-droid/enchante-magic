import { THRESHOLDS } from '../gestureConfig';
import type { Vec2 } from '../../core/math';
import type { TrackedHand } from '../../vision/types';

export interface ClapResult {
  at: Vec2;
  audio: boolean;
}

/**
 * A clap = both hands far apart, then meeting fast near the centre of the
 * frame. An audible transient close in time confirms it (required only if
 * `requireSound` is set). Hands often merge into one detection at the moment
 * of contact, so a hand that *just* disappeared still counts.
 */
export class ClapDetector {
  private hist: { t: number; d: number }[] = [];
  private pending: { t: number; at: Vec2 } | null = null;
  private cooldownUntil = 0;
  private lastPair: { mid: Vec2; d: number; t: number } | null = null;
  /** last frame where both hands were freshly tracked */
  private lastBoth: { mid: Vec2; d: number; t: number; size: number } | null = null;
  cfg = THRESHOLDS.clap;

  update(
    left: TrackedHand | null,
    right: TrackedHand | null,
    frameW: number,
    t: number,
    transients: number[],
    requireSound: boolean,
  ): ClapResult | null {
    const audioNear = (center: number) => transients.some((ta) => Math.abs(ta - center) <= this.cfg.audioWindowMs);

    // resolve a pending (visual) clap
    if (this.pending) {
      const p = this.pending;
      if (audioNear(p.t)) {
        this.pending = null;
        return this.fire(t, p.at, true);
      }
      if (t - p.t > this.cfg.audioWindowMs) {
        this.pending = null;
        if (!requireSound) return this.fire(t, p.at, false);
      }
      return null;
    }
    if (t < this.cooldownUntil) return null;

    // Fast claps at low frame rates: the frame of contact often holds a single
    // merged hand while the other vanishes. If both were clearly apart a moment
    // ago and the surviving hand has landed where they were converging, it's a clap.
    const fresh = [left, right].filter((h): h is TrackedHand => !!h && !h.stale);
    if (fresh.length === 1 && this.lastBoth && t - this.lastBoth.t <= this.cfg.maxApproachMs) {
      const lb = this.lastBoth;
      const h = fresh[0];
      const fromMid = Math.hypot(h.palm.x - lb.mid.x, h.palm.y - lb.mid.y) / lb.size;
      const inCenter = h.palm.x > frameW * this.cfg.centerBand[0] && h.palm.x < frameW * this.cfg.centerBand[1];
      if (lb.d >= this.cfg.apart && fromMid <= this.cfg.mergedRadius && inCenter) {
        this.hist = [];
        this.lastBoth = null;
        this.pending = { t, at: { ...h.palm } };
        if (audioNear(t)) {
          this.pending = null;
          return this.fire(t, h.palm, true);
        }
        return null;
      }
    }

    if (left && right) {
      const size = (left.size + right.size) / 2;
      const d = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y) / size;
      const mid = { x: (left.palm.x + right.palm.x) / 2, y: (left.palm.y + right.palm.y) / 2 };
      this.hist.push({ t, d });
      this.lastPair = { mid, d, t };
      while (this.hist.length && t - this.hist[0].t > 1200) this.hist.shift();

      const both = !left.stale && !right.stale;
      if (both) this.lastBoth = { mid, d, t, size };
      const merged = left.stale !== right.stale && d < this.cfg.together * 1.5; // one hand vanished on contact
      if ((both && d < this.cfg.together) || merged) {
        const inCenter = mid.x > frameW * this.cfg.centerBand[0] && mid.x < frameW * this.cfg.centerBand[1];
        // when were the hands last clearly apart?
        let apartT = -Infinity;
        for (let i = this.hist.length - 1; i >= 0; i--) {
          if (this.hist[i].d >= this.cfg.apart) {
            apartT = this.hist[i].t;
            break;
          }
        }
        if (inCenter && t - apartT <= this.cfg.maxApproachMs) {
          this.hist = [];
          this.pending = { t, at: mid };
          if (audioNear(t)) {
            this.pending = null;
            return this.fire(t, mid, true);
          }
        }
      }
    } else {
      this.hist = [];
    }
    return null;
  }

  private fire(t: number, at: Vec2, audio: boolean): ClapResult {
    this.cooldownUntil = t + this.cfg.cooldownMs;
    return { at, audio };
  }

  get lastDistance() {
    return this.lastPair?.d ?? null;
  }
}
