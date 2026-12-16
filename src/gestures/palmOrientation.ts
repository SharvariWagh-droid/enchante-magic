import type { Vec2, Vec3 } from '../core/math';
import { LM, type HandSide, type TrackedHand } from '../vision/types';

/**
 * Which way a palm faces, from three landmarks of one hand.
 *
 * Landmarks are in mirrored video px (x right, y down, z away from the
 * camera, same scale as x). The cross product of wrist→index-knuckle and
 * wrist→pinky-knuckle is perpendicular to the palm; for a right hand it
 * points out of the BACK of the hand, for a left hand out of the palm (the
 * two hands are mirror images). The result is the unit vector out of the
 * palm: y < 0 means the palm faces the ceiling, y > 0 the floor, z < 0 the
 * camera.
 */
export function palmNormal(lm: readonly Vec3[], side: HandSide): Vec3 {
  const w = lm[LM.WRIST];
  const a = lm[LM.INDEX_MCP];
  const b = lm[LM.PINKY_MCP];
  const v1 = { x: a.x - w.x, y: a.y - w.y, z: a.z - w.z };
  const v2 = { x: b.x - w.x, y: b.y - w.y, z: b.z - w.z };
  let n = {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x,
  };
  if (side === 'right') n = { x: -n.x, y: -n.y, z: -n.z };
  const len = Math.hypot(n.x, n.y, n.z) || 1;
  return { x: n.x / len, y: n.y / len, z: n.z / len };
}

export type PalmFacing = 'up' | 'down' | 'camera' | 'away' | 'side';

/** classify the palm direction; `t` is how dominant the axis must be (0..1) */
export function palmFacing(n: Vec3, t = 0.45): PalmFacing {
  if (n.y < -t) return 'up';
  if (n.y > t) return 'down';
  if (n.z < -t) return 'camera';
  if (n.z > t) return 'away';
  return 'side';
}

export interface SeedHold {
  /** the two palms face each other (one up, one down) and are stacked */
  ok: boolean;
  /** point between the palms (video px) */
  center: Vec2;
  /** palm-to-palm distance (video px) */
  gap: number;
  /** the hand underneath (palm up) */
  lower: HandSide | null;
  /** why not, in words, for the instructions */
  hint: string;
}

/**
 * "Holding an invisible seed": one palm faces up, the other faces down, one
 * hand above the other with a gap between them. Either hand may be on top.
 */
export function seedHold(left: TrackedHand | null, right: TrackedHand | null): SeedHold {
  const none = (hint: string): SeedHold => ({ ok: false, center: { x: 0, y: 0 }, gap: 0, lower: null, hint });
  if (!left || !right || left.stale || right.stale) return none('Show both hands');
  const nl = palmNormal(left.lm, 'left');
  const nr = palmNormal(right.lm, 'right');
  const fl = palmFacing(nl, 0.35);
  const fr = palmFacing(nr, 0.35);
  const center = { x: (left.palm.x + right.palm.x) / 2, y: (left.palm.y + right.palm.y) / 2 };
  const gap = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y);
  const size = (left.size + right.size) / 2;
  let lower: HandSide | null = null;
  if (fl === 'up' && fr === 'down') lower = 'left';
  else if (fr === 'up' && fl === 'down') lower = 'right';
  if (!lower) {
    if (fl === 'up' || fr === 'up') return { ...none('Turn the other palm to face down'), center, gap };
    if (fl === 'down' || fr === 'down') return { ...none('Turn the other palm to face up'), center, gap };
    return { ...none('One palm up, the other palm down, facing each other'), center, gap };
  }
  const low = lower === 'left' ? left : right;
  const high = lower === 'left' ? right : left;
  const dy = low.palm.y - high.palm.y; // > 0 when the palm-up hand really is below
  const dx = Math.abs(low.palm.x - high.palm.x);
  if (dy < size * 0.35) return { ...none('Put the palm-up hand underneath the other one'), center, gap, lower };
  if (dx > size * 2.6) return { ...none('Bring your hands over each other'), center, gap, lower };
  if (gap > size * 5) return { ...none('Bring your hands a little closer'), center, gap, lower };
  return { ok: true, center, gap, lower, hint: 'Holding the seed…' };
}

export interface PalmsFacing {
  /** both palms face each other side by side, close together (holding a small ball) */
  ok: boolean;
  /** point between the palms (video px) */
  center: Vec2;
  /** palm-to-palm distance (video px) */
  gap: number;
  /** average palm size (video px) */
  size: number;
  hint: string;
}

/**
 * "Holding a tiny ball": both hands side by side at the same height, palms
 * turned toward each other, a few centimetres apart. Forgiving: a hand only
 * has to be turned mostly sideways (not shown flat to the camera), so small
 * errors in the landmark depth never block it.
 */
export function palmsFacing(left: TrackedHand | null, right: TrackedHand | null): PalmsFacing {
  const none = (hint: string, center: Vec2 = { x: 0, y: 0 }, gap = 0, size = 0): PalmsFacing => ({ ok: false, center, gap, size, hint });
  if (!left || !right || left.stale || right.stale) return none('Show both hands');
  const center = { x: (left.palm.x + right.palm.x) / 2, y: (left.palm.y + right.palm.y) / 2 };
  const gap = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y);
  const size = (left.size + right.size) / 2;
  if (left.features.shape === 'fist' || right.features.shape === 'fist') return none('Open both hands', center, gap, size);
  const nl = palmNormal(left.lm, 'left');
  const nr = palmNormal(right.lm, 'right');
  // the left hand (on the left of the mirrored picture) faces right (+x), the right hand faces left (−x)
  const toward = nl.x > 0.3 && nr.x < -0.3;
  const sideways = Math.abs(nl.z) < 0.6 && Math.abs(nr.z) < 0.6 && Math.abs(nl.y) < 0.75 && Math.abs(nr.y) < 0.75;
  if (!toward && !sideways) return none('Turn your palms to face each other, like holding a ball', center, gap, size);
  if (right.palm.x < left.palm.x) return none('Hold your hands side by side', center, gap, size);
  if (Math.abs(left.palm.y - right.palm.y) > size * 1.6) return none('Hold both hands at the same height', center, gap, size);
  if (gap > size * 4.5) return none('Bring your palms closer together', center, gap, size);
  if (gap < size * 0.45) return none('Leave a little space between your palms', center, gap, size);
  return { ok: true, center, gap, size, hint: 'A tiny galaxy is forming…' };
}

export interface CuppedHands {
  /** both hands held together, open, side by side at the same height (holding an egg) */
  ok: boolean;
  /** point between the palms (video px) */
  center: Vec2;
  /** average hand size (video px) */
  size: number;
  /** slope of the line from the left palm to the right palm (radians) */
  tilt: number;
  hint: string;
}

/**
 * "Holding an egg": both hands open and close together, side by side, at
 * about the same height. Forgiving on purpose: palms up (cupped) is the
 * natural pose, but sideways or toward the camera also counts; only palms
 * turned down (and fists) are refused, since nothing could rest on them.
 */
export function handsCupped(left: TrackedHand | null, right: TrackedHand | null): CuppedHands {
  const none = (hint: string, center: Vec2 = { x: 0, y: 0 }, size = 0, tilt = 0): CuppedHands => ({ ok: false, center, size, tilt, hint });
  if (!left || !right || left.stale || right.stale) return none('Show both hands');
  const center = { x: (left.palm.x + right.palm.x) / 2, y: (left.palm.y + right.palm.y) / 2 };
  const size = (left.size + right.size) / 2;
  const tilt = Math.atan2(right.palm.y - left.palm.y, Math.abs(right.palm.x - left.palm.x) || 1);
  const gap = Math.hypot(left.palm.x - right.palm.x, left.palm.y - right.palm.y);
  if (left.features.shape === 'fist' || right.features.shape === 'fist') return none('Open both hands, like a little bowl', center, size, tilt);
  const down = palmFacing(palmNormal(left.lm, 'left'), 0.55) === 'down' && palmFacing(palmNormal(right.lm, 'right'), 0.55) === 'down';
  if (down) return none('Turn your palms up, as if holding an egg', center, size, tilt);
  if (gap > size * 2.8) return none('Bring your hands together, side by side', center, size, tilt);
  if (Math.abs(left.palm.y - right.palm.y) > size * 1.2) return none('Hold both hands at the same height', center, size, tilt);
  return { ok: true, center, size, tilt, hint: 'Holding the egg…' };
}
