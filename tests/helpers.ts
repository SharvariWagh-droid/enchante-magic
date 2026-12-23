import type { Vec3 } from '../src/core/math';
import { computeFeatures, palmCenter, palmSize } from '../src/gestures/handFeatures';
import type { HandSide, TrackedHand } from '../src/vision/types';

export type SynthShape = 'open' | 'spread' | 'fist' | 'point' | 'pinch' | 'snapReady' | 'snapRelease' | 'fingerHeart' | 'tuckedPinch';

type P = [number, number, number];

/** Builds a plausible 21-point hand (palm facing camera, fingers up) in palm units. */
export function handPoints(shape: SynthShape): P[] {
  const wrist: P = [0, 0.6, 0];
  const mcps: P[] = [
    [-0.3, -0.35, 0],
    [0, -0.4, 0],
    [0.25, -0.35, 0],
    [0.45, -0.25, 0],
  ];
  const spreadAngles = shape === 'spread' ? [-0.45, -0.15, 0.15, 0.45] : [-0.12, -0.03, 0.05, 0.14];
  const lengths = [
    [0.42, 0.26, 0.22],
    [0.46, 0.3, 0.24],
    [0.43, 0.28, 0.22],
    [0.34, 0.22, 0.2],
  ];
  const extendedFinger = (i: number): P[] => {
    const [x, y] = mcps[i];
    const a = spreadAngles[i];
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    const [l1, l2, l3] = lengths[i];
    return [
      mcps[i],
      [x + dx * l1, y + dy * l1, 0],
      [x + dx * (l1 + l2), y + dy * (l1 + l2), 0],
      [x + dx * (l1 + l2 + l3), y + dy * (l1 + l2 + l3), 0],
    ];
  };
  const foldedFinger = (i: number): P[] => {
    const [x, y] = mcps[i];
    return [mcps[i], [x, y - 0.3, -0.12], [x, y - 0.12, -0.32], [x, y + 0.12, -0.25]];
  };
  const thumbOut: P[] = [
    [-0.35, 0.35, 0],
    [-0.6, 0.1, 0],
    [-0.8, -0.1, 0],
    [-0.95, -0.3, 0],
  ];
  const thumbIn: P[] = [
    [-0.35, 0.35, 0],
    [-0.45, 0.1, -0.1],
    [-0.3, -0.05, -0.2],
    [-0.1, -0.1, -0.25],
  ];

  let thumb = thumbOut;
  let fingers: P[][] = [0, 1, 2, 3].map(extendedFinger);
  switch (shape) {
    case 'fist':
      thumb = thumbIn;
      fingers = [0, 1, 2, 3].map(foldedFinger);
      break;
    case 'point':
      thumb = thumbIn;
      fingers = [extendedFinger(0), foldedFinger(1), foldedFinger(2), foldedFinger(3)];
      break;
    case 'pinch': {
      const tip: P = [-0.55, -0.85, -0.1];
      thumb = [[-0.35, 0.35, 0], [-0.6, 0.05, -0.05], [-0.62, -0.4, -0.08], [tip[0] - 0.05, tip[1] + 0.05, tip[2]]];
      fingers[0] = [mcps[0], [-0.4, -0.75, -0.05], [-0.5, -0.92, -0.08], tip];
      break;
    }
    case 'snapReady': {
      const tip: P = [-0.35, -0.45, -0.3];
      thumb = [[-0.35, 0.35, 0], [-0.6, 0.05, -0.1], [-0.55, -0.25, -0.2], tip];
      fingers[1] = [mcps[1], [0, -0.75, -0.15], [-0.2, -0.75, -0.3], [tip[0] + 0.06, tip[1] - 0.04, tip[2]]];
      fingers[2] = foldedFinger(2);
      fingers[3] = foldedFinger(3);
      break;
    }
    case 'fingerHeart': {
      // Korean finger heart: index half-bent toward the thumb, the thumb's tip
      // crossing over the index between its last joint and tip; others folded
      fingers = [[mcps[0], [-0.36, -0.7, -0.05], [-0.48, -0.88, -0.1], [-0.6, -0.97, -0.12]], foldedFinger(1), foldedFinger(2), foldedFinger(3)];
      thumb = [[-0.35, 0.35, 0], [-0.62, 0.05, -0.04], [-0.72, -0.5, -0.08], [-0.4, -0.98, -0.16]];
      break;
    }
    case 'tuckedPinch': {
      // a pinch with the other fingers folded: tips meet end to end, no crossing
      const tip: P = [-0.55, -0.85, -0.1];
      fingers = [[mcps[0], [-0.4, -0.75, -0.05], [-0.5, -0.92, -0.08], tip], foldedFinger(1), foldedFinger(2), foldedFinger(3)];
      thumb = [[-0.35, 0.35, 0], [-0.62, 0.05, -0.05], [-0.68, -0.4, -0.08], [tip[0] - 0.03, tip[1] + 0.06, tip[2]]];
      break;
    }
    case 'snapRelease':
      // middle finger has slammed into the palm, thumb flew outward
      fingers = [0, 1, 2, 3].map(foldedFinger);
      break;
    default:
      break;
  }
  return [wrist, ...thumb, ...fingers.flat()];
}

const clock = 0;

/** Places a synthetic hand at (cx, cy) with the given palm size in px. */
export function makeHand(
  shape: SynthShape,
  side: HandSide,
  cx: number,
  cy: number,
  size = 100,
  opts: Partial<TrackedHand> = {},
): TrackedHand {
  const mirror = side === 'left' ? -1 : 1;
  const lm: Vec3[] = handPoints(shape).map(([x, y, z]) => ({ x: cx + x * size * mirror, y: cy + y * size, z: z * size }));
  const features = computeFeatures(lm);
  return {
    side,
    lm,
    score: 0.95,
    size: palmSize(lm),
    palm: palmCenter(lm),
    vel: { x: 0, y: 0 },
    angle: -Math.PI / 2,
    features,
    stale: false,
    lastSeen: clock,
    shapeSince: -100000,
    ...opts,
  };
}

/** A hand whose fingertips are placed explicitly (for two-hand heart tests). */
export function withTips(h: TrackedHand, tips: Partial<Record<4 | 8, { x: number; y: number }>>): TrackedHand {
  const lm = h.lm.map((p) => ({ ...p }));
  for (const [k, v] of Object.entries(tips)) {
    const i = Number(k);
    lm[i] = { ...lm[i], ...v! };
  }
  return { ...h, lm };
}
