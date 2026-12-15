import { THRESHOLDS, type SnapMode } from '../gestureConfig';
import type { HandSide, TrackedHand } from '../../vision/types';

export interface SnapResult {
  side: HandSide | null;
  method: SnapMode;
}

/**
 * Finger-snap recognition.
 *
 * Landmarks alone cannot see a snap reliably (it lasts ~10 ms and motion-blurs
 * the fingers), so the default method fuses two cues:
 *   1. the hand was seen in the snap position (thumb pressed to middle finger)
 *   2. the microphone heard a sharp transient shortly after
 * An ordinary noise without the hand pose never triggers, and the pose alone
 * never triggers. Without a microphone the visual "press → release" motion is
 * used, and a fist → flick-open gesture is offered as a robust alternative.
 */
export class SnapDetector {
  private lastReady: Record<HandSide, number> = { left: -Infinity, right: -Infinity };
  private wasReady: Record<HandSide, boolean> = { left: false, right: false };
  private fistAt: Record<HandSide, number> = { left: -Infinity, right: -Infinity };
  private cooldownUntil = 0;
  private pendingAudio: number[] = [];
  cfg = THRESHOLDS.snap;

  /** true while any hand is in the snap position (UI feedback) */
  ready = false;

  update(hands: { left: TrackedHand | null; right: TrackedHand | null }, t: number, newTransients: number[], mode: SnapMode): SnapResult | null {
    this.ready = false;
    let visual: HandSide | null = null;
    let flick: HandSide | null = null;

    for (const side of ['left', 'right'] as HandSide[]) {
      const h = hands[side];
      if (!h || h.stale) {
        this.wasReady[side] = false;
        continue;
      }
      const f = h.features;
      const isReady = f.thumbMiddleRatio < this.cfg.readyRatio && f.shape !== 'fist';
      if (isReady) {
        this.lastReady[side] = t;
        this.ready = true;
      }
      // visual release: was pressed, now thumb and middle flew apart and middle is folded
      if (
        !isReady &&
        t - this.lastReady[side] < this.cfg.releaseWithinMs &&
        f.thumbMiddleRatio > this.cfg.releaseRatio &&
        !f.extended[2]
      ) {
        visual = side;
      }
      this.wasReady[side] = isReady;

      // flick alternative
      if (f.shape === 'fist' && t - h.shapeSince >= this.cfg.flickFistMs) this.fistAt[side] = t;
      if ((f.shape === 'open' || f.shape === 'spread') && t - this.fistAt[side] < this.cfg.flickOpenWithinMs) {
        flick = side;
        this.fistAt[side] = -Infinity;
      }
    }

    this.pendingAudio.push(...newTransients);
    this.pendingAudio = this.pendingAudio.filter((ta) => t - ta <= this.cfg.audioAfterMs);
    if (t < this.cooldownUntil) return null;

    if (mode === 'audio+hand') {
      for (const ta of this.pendingAudio) {
        for (const side of ['left', 'right'] as HandSide[]) {
          const r = this.lastReady[side];
          if (r >= ta - this.cfg.audioBeforeMs && r <= ta + this.cfg.audioAfterMs) {
            return this.fire(t, side, mode);
          }
        }
      }
      return null;
    }
    if (mode === 'hand' && visual) return this.fire(t, visual, mode);
    if (mode === 'flick' && flick) return this.fire(t, flick, mode);
    return null;
  }

  private fire(t: number, side: HandSide | null, method: SnapMode): SnapResult {
    this.cooldownUntil = t + this.cfg.cooldownMs;
    this.pendingAudio = [];
    this.lastReady = { left: -Infinity, right: -Infinity };
    return { side, method };
  }
}
