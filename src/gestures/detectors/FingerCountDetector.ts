import { THRESHOLDS } from '../gestureConfig';
import type { TrackedHand } from '../../vision/types';

/** how far back the vote looks (ms) */
const WINDOW_MS = 420;
/** share of the window's frames that must agree */
const AGREE = 0.6;

/**
 * Emits a finger count once it has been held steadily.
 *
 * Counts come from a vote over the last ~0.4 s of frames instead of the last
 * frame alone: one shaky frame (the thumb flickering in and out, a finger half
 * hidden) no longer restarts the hold, and a passing count on the way from 1
 * to 3 is never chosen. The winning count must hold for `holdMs`.
 */
export class FingerCountDetector {
  private samples: { t: number; c: number }[] = [];
  private current = -1;
  private since = 0;
  private emitted = -1;
  progress = 0;
  cfg = THRESHOLDS.fingerCount;

  update(h: TrackedHand | null, t: number): number | null {
    if (!h || h.stale) {
      this.samples = [];
      this.current = -1;
      this.progress = 0;
      return null;
    }
    const raw = h.features.shape === 'fist' ? 0 : h.features.fingerCount;
    this.samples.push({ t, c: raw });
    while (this.samples.length && t - this.samples[0].t > WINDOW_MS) this.samples.shift();
    // the count most frames agree on (or none while it is still settling)
    const votes = new Map<number, number>();
    for (const s of this.samples) votes.set(s.c, (votes.get(s.c) ?? 0) + 1);
    let best = -1;
    let n = 0;
    for (const [c, v] of votes)
      if (v > n) {
        best = c;
        n = v;
      }
    // (no clear majority: the count is unsettled, and the hold starts over)
    const c = this.samples.length >= 4 && n >= this.samples.length * AGREE ? best : -1;
    if (c !== this.current) {
      this.current = c;
      this.since = t;
      // showing a different count re-arms the same element
      if (c !== this.emitted) this.emitted = -1;
    }
    this.progress = c > 0 ? Math.min((t - this.since) / this.cfg.holdMs, 1) : 0;
    if (c > 0 && c !== this.emitted && t - this.since >= this.cfg.holdMs) {
      this.emitted = c;
      return c;
    }
    return null;
  }
}
