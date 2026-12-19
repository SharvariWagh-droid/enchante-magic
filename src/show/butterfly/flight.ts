/**
 * How a real butterfly moves its wings (used by the 3D and the 2D butterflies).
 *
 * Wing angle θ is the hinge angle of a wing about the body (radians):
 * 0 = spread flat, positive = raised over the back (≈ 1.5: closed together),
 * negative = pushed down below the body.
 *
 * - Flapping: a quick downstroke (40% of the beat) and a slower upstroke; the
 *   wings sweep from almost closed above the back to a little below the body.
 *   The body is pushed up by each downstroke.
 * - Gliding: wings held in a shallow V, with a small flutter.
 * - Resting: wings closed over the back, now and then opened flat to bask.
 */

const TAU = Math.PI * 2;
const UP = 1.32;
const DOWN = -0.38;
const DOWN_FRAC = 0.4;

const ease = (x: number) => x * x * (3 - 2 * x);
const frac = (x: number) => x - Math.floor(x);

export interface WingState {
  /** hinge angle (rad) */
  angle: number;
  /** wing twist this instant (rad, + while the wings go down) */
  twist: number;
  /** body lift from the stroke, as a fraction of the wingspan (+ = up) */
  lift: number;
}

/** flapping flight; `phase` in radians (one beat = 2π); `glide` 0 … 1 */
export function flapWings(phase: number, glide = 0): WingState {
  const u = frac(phase / TAU);
  let angle: number;
  let twist: number;
  let lift: number;
  if (u < DOWN_FRAC) {
    const k = u / DOWN_FRAC;
    angle = UP + (DOWN - UP) * ease(k);
    twist = 0.35 * Math.sin(Math.PI * k);
    lift = 0.05 * Math.sin(Math.PI * k);
  } else {
    const k = (u - DOWN_FRAC) / (1 - DOWN_FRAC);
    angle = DOWN + (UP - DOWN) * ease(k);
    twist = -0.2 * Math.sin(Math.PI * k);
    lift = -0.025 * Math.sin(Math.PI * k);
  }
  const g = Math.min(1, Math.max(0, glide));
  if (g > 0) {
    const held = 0.28 + 0.06 * Math.sin(phase * 0.5);
    angle += (held - angle) * g;
    twist *= 1 - g;
    lift *= 1 - g;
  }
  return { angle, twist, lift };
}

/** resting on something: closed over the back, now and then basking open; `phase` advances slowly */
export function restWings(phase: number): WingState {
  // open for part of each slow cycle, closed the rest
  const s = Math.sin(phase);
  const open = ease(Math.min(1, Math.max(0, (s - 0.1) / 0.6)));
  return { angle: 1.48 - 1.38 * open, twist: 0, lift: 0 };
}

/** how much of the 2D sprite's width to show for a hinge angle (the 2D fallback) */
export function spriteOpen(angle: number) {
  return Math.max(0.08, Math.cos(Math.min(1.5, Math.abs(angle))));
}

/** a slowly wandering 0 … 1 glide amount for a butterfly (`t` seconds, `seed` any number) */
export function glideAmount(t: number, seed: number) {
  const n = Math.sin(t * 0.43 + seed * 7.1) + 0.6 * Math.sin(t * 1.13 + seed * 3.7);
  return ease(Math.min(1, Math.max(0, (n - 0.75) / 0.5)));
}
