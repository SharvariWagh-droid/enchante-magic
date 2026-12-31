import type { Vec2, Vec3 } from '../core/math';
import type { TrackedHand } from './types';

type Hands = { left: TrackedHand | null; right: TrackedHand | null };

/** the shortest and longest ease (s): about a third of the time between camera results */
const TAU_MIN = 0.04;
const TAU_MAX = 0.085;
/** a jump farther than this many palm sizes is a new hand, not a movement: no glide */
const SNAP = 3;
/** how much of the hand's own speed carries it on between results (0 … 1) */
const CARRY = 0.85;
/** it is never carried farther than this many palm sizes ahead of where it was found */
const LEAD_MAX = 1.2;

interface SideState {
  out: TrackedHand | null;
  /** the source hand's lastSeen the last time a new result came */
  seen: number;
  /** seconds since that result came (drawn-frame time) */
  since: number;
  /** the time between results, smoothed (ms) */
  interval: number;
  /** the hand's speed (px/s) from its last results, quicker to follow than the tracker's own
   *  (which the gestures read, and which is left as it is) */
  vel: Vec2;
  last: { x: number; y: number; t: number } | null;
}

const fresh = (): SideState => ({ out: null, seen: -1, since: 0, interval: 60, vel: { x: 0, y: 0 }, last: null });

/**
 * Smooth hands for drawing. The camera model finds the hands only 7–30 times a second
 * (much less on a laptop's shared graphics chip) while the show draws 60 times a second,
 * so a hand drawn where it was last found moves in steps, a step behind the real hand.
 *
 * Between results the drawn hand carries on along the hand's own measured speed (for at
 * most one result's time, and less than all of it, so it does not run past a hand that
 * stops), and eases toward that moving target with a time constant scaled to how often
 * results actually arrive. The magic that follows a hand glides continuously instead of
 * jumping and waiting, and it sits closer to where the hand really is now.
 *
 * Only what is drawn is smoothed: gesture recognition still reads the tracked hands
 * directly, so what counts as a gesture is unchanged. Shape, features, staleness and
 * timings are always the tracked hand's own.
 */
export class HandGlide {
  private s: Record<'left' | 'right', SideState> = { left: fresh(), right: fresh() };

  reset() {
    this.s = { left: fresh(), right: fresh() };
  }

  /** dt in seconds (0 while paused: the hands then hold still) */
  update(src: Hands, dt: number): Hands {
    return { left: this.side(src.left, this.s.left, dt), right: this.side(src.right, this.s.right, dt) };
  }

  private side(h: TrackedHand | null, st: SideState, dt: number): TrackedHand | null {
    if (!h) {
      st.out = null;
      st.seen = -1;
      st.last = null;
      st.vel = { x: 0, y: 0 };
      return null;
    }
    // a new result: how long since the last one (the camera's real pace)
    if (h.lastSeen !== st.seen) {
      if (st.seen >= 0) st.interval = st.interval * 0.8 + Math.min(300, Math.max(16, h.lastSeen - st.seen)) * 0.2;
      st.seen = h.lastSeen;
      st.since = 0;
      if (st.last && h.lastSeen > st.last.t) {
        const s = 1000 / Math.max(8, h.lastSeen - st.last.t);
        st.vel = { x: st.vel.x * 0.3 + (h.palm.x - st.last.x) * s * 0.7, y: st.vel.y * 0.3 + (h.palm.y - st.last.y) * s * 0.7 };
      }
      st.last = { x: h.palm.x, y: h.palm.y, t: h.lastSeen };
    } else st.since += dt;
    const prev = st.out;
    if (!prev || prev.lm.length !== h.lm.length || Math.hypot(h.palm.x - prev.palm.x, h.palm.y - prev.palm.y) > h.size * SNAP) {
      st.out = h;
      return h;
    }
    // where the hand has got to by now, going on as it was going (not while it is lost)
    const lead = h.stale ? 0 : Math.min(st.since, st.interval / 1000) * CARRY;
    const off: Vec2 = { x: st.vel.x * lead, y: st.vel.y * lead };
    const len = Math.hypot(off.x, off.y);
    const cap = h.size * LEAD_MAX;
    if (len > cap) {
      off.x *= cap / len;
      off.y *= cap / len;
    }
    const tau = Math.min(TAU_MAX, Math.max(TAU_MIN, (st.interval / 1000) * 0.35));
    const k = dt > 0 ? 1 - Math.exp(-dt / tau) : 0;
    const lm: Vec3[] = h.lm.map((p, i) => {
      const q = prev.lm[i];
      return { x: q.x + (p.x + off.x - q.x) * k, y: q.y + (p.y + off.y - q.y) * k, z: q.z + (p.z - q.z) * k };
    });
    const out: TrackedHand = { ...h, lm, palm: { x: prev.palm.x + (h.palm.x + off.x - prev.palm.x) * k, y: prev.palm.y + (h.palm.y + off.y - prev.palm.y) * k } };
    st.out = out;
    return out;
  }
}
