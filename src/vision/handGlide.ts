import type { Vec3 } from '../core/math';
import type { TrackedHand } from './types';

type Hands = { left: TrackedHand | null; right: TrackedHand | null };

/** how quickly the drawn hand catches up with the tracked one (s): about one camera frame */
const TAU = 0.045;
/** a jump farther than this many palm sizes is a new hand, not a movement: no glide */
const SNAP = 3;

/**
 * Smooth hands for drawing. The camera model finds the hands only 15–30 times a second
 * while the show draws 60 times a second, so a hand drawn where it was last found moves
 * in small steps. This eases the drawn landmarks and palm toward the latest tracked
 * hand on every drawn frame, so the magic that follows a hand glides.
 *
 * Only what is drawn is smoothed: gesture recognition still reads the tracked hands
 * directly, so what counts as a gesture is unchanged. Shape, features, staleness and
 * timings are always the tracked hand's own.
 */
export class HandGlide {
  private out: Hands = { left: null, right: null };

  reset() {
    this.out = { left: null, right: null };
  }

  /** dt in seconds (0 while paused: the hands then hold still) */
  update(src: Hands, dt: number): Hands {
    this.out = { left: this.side(src.left, this.out.left, dt), right: this.side(src.right, this.out.right, dt) };
    return this.out;
  }

  private side(h: TrackedHand | null, prev: TrackedHand | null, dt: number): TrackedHand | null {
    if (!h) return null;
    if (!prev || prev.lm.length !== h.lm.length || Math.hypot(h.palm.x - prev.palm.x, h.palm.y - prev.palm.y) > h.size * SNAP) return h;
    const k = dt > 0 ? 1 - Math.exp(-dt / TAU) : 0;
    const lm: Vec3[] = h.lm.map((p, i) => {
      const q = prev.lm[i];
      return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k, z: q.z + (p.z - q.z) * k };
    });
    return { ...h, lm, palm: { x: prev.palm.x + (h.palm.x - prev.palm.x) * k, y: prev.palm.y + (h.palm.y - prev.palm.y) * k } };
  }
}
