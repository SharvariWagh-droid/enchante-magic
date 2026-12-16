/**
 * Palm-trajectory gestures for the Elemental Awakenings. Each one is a simple,
 * forgiving whole-hand movement (no finger precision), measured in stage px
 * relative to `unit` (the short side of the stage) so it works at any camera
 * distance and hand size.
 *
 *  - circle: the palm travels around a centre (counts signed turns)
 *  - wave:   the palm sweeps side to side (counts direction reversals)
 *  - rise:   the palm climbs from low to high (vertical travel)
 *  - push:   the palm comes toward the camera (its apparent size grows)
 *  - swipe:  one fast sideways cut
 */
export interface PalmSample {
  t: number; // ms
  x: number;
  y: number;
  /** apparent palm size (px); grows as the hand comes closer */
  size: number;
}

export class PalmTrail {
  readonly samples: PalmSample[] = [];
  constructor(private windowMs = 3000) {}

  push(s: PalmSample) {
    const last = this.samples[this.samples.length - 1];
    if (last && s.t <= last.t) return;
    this.samples.push(s);
    while (this.samples.length && s.t - this.samples[0].t > this.windowMs) this.samples.shift();
  }

  clear() {
    this.samples.length = 0;
  }

  get last() {
    return this.samples[this.samples.length - 1] ?? null;
  }
}

/**
 * Turns travelled around the trail's centroid (signed, so back-and-forth
 * cancels). Points too close to the centre (a still or jittering hand) are
 * ignored. Returns |turns|.
 */
export function circleTurns(s: PalmSample[], unit: number) {
  if (s.length < 6) return 0;
  let cx = 0;
  let cy = 0;
  for (const p of s) {
    cx += p.x;
    cy += p.y;
  }
  cx /= s.length;
  cy /= s.length;
  const minR = unit * 0.05;
  let total = 0;
  let prev: number | null = null;
  for (const p of s) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    if (Math.hypot(dx, dy) < minR) {
      prev = null;
      continue;
    }
    const a = Math.atan2(dy, dx);
    if (prev !== null) {
      let d = a - prev;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      total += d;
    }
    prev = a;
  }
  return Math.abs(total) / (Math.PI * 2);
}

/** Side-to-side sweeps: direction reversals with at least `minSpan` of travel between them. */
export function waveCount(s: PalmSample[], unit: number, minSpan = 0.1) {
  if (s.length < 4) return 0;
  const span = unit * minSpan;
  let count = 0;
  let dir = 0;
  let anchor = s[0].x;
  for (const p of s) {
    const d = p.x - anchor;
    if (dir >= 0 && d < -span) {
      if (dir > 0) count++;
      dir = -1;
      anchor = p.x;
    } else if (dir <= 0 && d > span) {
      if (dir < 0) count++;
      dir = 1;
      anchor = p.x;
    } else if ((dir > 0 && p.x > anchor) || (dir < 0 && p.x < anchor)) anchor = p.x;
  }
  return count;
}

/** How far (in units) the palm has climbed from the lowest point in the trail to now. */
export function riseAmount(s: PalmSample[], unit: number) {
  if (s.length < 2) return 0;
  let low = -Infinity;
  for (const p of s) low = Math.max(low, p.y);
  return Math.max(0, (low - s[s.length - 1].y) / unit);
}

/** Growth of the apparent palm size, now vs the smallest in the trail (1 = no change). */
export function pushRatio(s: PalmSample[]) {
  if (s.length < 2) return 1;
  let small = Infinity;
  for (const p of s) small = Math.min(small, p.size);
  return small > 0 ? s[s.length - 1].size / small : 1;
}

/** A fast sideways cut within the last `ms`: returns the direction (−1/1) or 0. */
export function swipe(s: PalmSample[], unit: number, ms = 260, minDist = 0.22) {
  const last = s[s.length - 1];
  if (!last) return 0;
  for (let i = s.length - 2; i >= 0; i--) {
    const p = s[i];
    if (last.t - p.t > ms) break;
    const dx = last.x - p.x;
    if (Math.abs(dx) > unit * minDist && Math.abs(dx) > Math.abs(last.y - p.y) * 1.5) return Math.sign(dx);
  }
  return 0;
}
