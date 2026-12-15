import { OneEuroFilter, angleOf, dist, sub, type Vec2, type Vec3 } from '../core/math';
import { computeFeatures, palmCenter, palmSize } from '../gestures/handFeatures';
import { LM, type FrameInfo, type HandSide, type TrackedHand } from './types';

/** Raw per-frame detection, as produced by MediaPipe (normalised, un-mirrored). */
export interface RawHand {
  landmarks: { x: number; y: number; z: number }[];
  /** MediaPipe label: 'Left' | 'Right' */
  label: string;
  score: number;
}

export interface HandTrackerOptions {
  /** Swap MediaPipe's left/right labels (for cameras that already mirror). */
  swapHands: boolean;
  /** How long a hand that disappears is kept alive (ms) */
  occlusionGraceMs: number;
}

class HandSlot {
  filters: OneEuroFilter[] = [];
  hand: TrackedHand | null = null;
  lastPalm: Vec2 | null = null;
  lastPalmT = 0;
  vel: Vec2 = { x: 0, y: 0 };
  constructor() {
    for (let i = 0; i < 63; i++) this.filters.push(new OneEuroFilter(1.6, 0.012));
  }
  reset() {
    this.filters.forEach((f) => f.reset());
    this.hand = null;
    this.lastPalm = null;
    this.vel = { x: 0, y: 0 };
  }
}

/**
 * Turns raw MediaPipe detections into stable, labelled, smoothed hands.
 *
 * - Mirrors x so coordinates match the mirrored on-screen preview.
 * - Maps MediaPipe's handedness to the user's *anatomical* hand. MediaPipe
 *   labels refer to the subject's hands for an un-mirrored image, which is what
 *   we feed it, so 'Left' means the user's left hand (configurable swap).
 * - Keeps identity stable when the label flickers for a frame or two by
 *   matching against where each hand was last frame.
 * - Holds a hand for a short grace period through brief occlusion.
 */
export class HandTracker {
  private slots: Record<HandSide, HandSlot> = { left: new HandSlot(), right: new HandSlot() };
  /** consecutive frames the model's label disagreed with our identity, per slot */
  private disagree: Record<HandSide, number> = { left: 0, right: 0 };

  constructor(public opts: HandTrackerOptions) {}

  reset() {
    this.slots.left.reset();
    this.slots.right.reset();
  }

  get(side: HandSide): TrackedHand | null {
    return this.slots[side].hand;
  }

  update(raw: RawHand[], frame: FrameInfo, t: number): { left: TrackedHand | null; right: TrackedHand | null } {
    const { width: W, height: H } = frame;
    // 1. convert to mirrored pixel space
    const dets = raw.map((r) => {
      const lm: Vec3[] = r.landmarks.map((p) => ({ x: (1 - p.x) * W, y: p.y * H, z: p.z * W }));
      let side: HandSide = r.label === 'Left' ? 'left' : 'right';
      if (this.opts.swapHands) side = side === 'left' ? 'right' : 'left';
      return { lm, side, score: r.score, palm: palmCenter(lm), size: palmSize(lm) };
    });

    // 2. resolve identity
    const assigned: Partial<Record<HandSide, (typeof dets)[number]>> = {};
    if (dets.length === 2 && dets[0].side === dets[1].side) {
      // Same label twice: trust screen position (user's left hand appears on the left of a mirror).
      const [a, b] = dets[0].palm.x < dets[1].palm.x ? [dets[0], dets[1]] : [dets[1], dets[0]];
      assigned.left = a;
      assigned.right = b;
    } else {
      for (const d of dets) {
        let side = d.side;
        const other: HandSide = side === 'left' ? 'right' : 'left';
        const mine = this.slots[side].hand;
        const theirs = this.slots[other].hand;
        // If this detection sits exactly where the *other* tracked hand was, and
        // nothing is where the labelled one was, the label probably flickered.
        if (dets.length === 1 && theirs && !theirs.stale && dist(theirs.palm, d.palm) < theirs.size * 1.2) {
          const nearMine = mine && dist(mine.palm, d.palm) < mine.size * 1.2;
          if (!nearMine) {
            this.disagree[other]++;
            if (this.disagree[other] < 8) side = other;
          }
        } else {
          this.disagree.left = 0;
          this.disagree.right = 0;
        }
        if (assigned[side]) side = side === 'left' ? 'right' : 'left';
        assigned[side] = d;
      }
    }

    // 3. update slots
    for (const side of ['left', 'right'] as HandSide[]) {
      const slot = this.slots[side];
      const d = assigned[side];
      if (d) {
        const lm: Vec3[] = d.lm.map((p, i) => ({
          x: slot.filters[i * 3].filter(p.x, t),
          y: slot.filters[i * 3 + 1].filter(p.y, t),
          z: slot.filters[i * 3 + 2].filter(p.z, t),
        }));
        const palm = palmCenter(lm);
        if (slot.lastPalm) {
          const dt = Math.max((t - slot.lastPalmT) / 1000, 1 / 120);
          const v = { x: (palm.x - slot.lastPalm.x) / dt, y: (palm.y - slot.lastPalm.y) / dt };
          slot.vel = { x: slot.vel.x * 0.5 + v.x * 0.5, y: slot.vel.y * 0.5 + v.y * 0.5 };
        }
        slot.lastPalm = palm;
        slot.lastPalmT = t;
        const features = computeFeatures(lm);
        const prev = slot.hand;
        const shapeSince = prev && !prev.stale && prev.features.shape === features.shape ? prev.shapeSince : t;
        slot.hand = {
          side,
          lm,
          score: d.score,
          size: palmSize(lm),
          palm,
          vel: slot.vel,
          angle: angleOf(sub(lm[LM.MIDDLE_MCP], lm[LM.WRIST])),
          features,
          stale: false,
          lastSeen: t,
          shapeSince,
        };
      } else if (slot.hand) {
        if (t - slot.hand.lastSeen > this.opts.occlusionGraceMs) {
          slot.reset();
        } else if (!slot.hand.stale) {
          slot.hand = { ...slot.hand, stale: true };
        }
      }
    }
    return { left: this.slots.left.hand, right: this.slots.right.hand };
  }
}

/** How long (ms) the hand has been holding its current static shape. */
export const heldFor = (h: TrackedHand | null, t: number) => (h && !h.stale ? t - h.shapeSince : 0);
