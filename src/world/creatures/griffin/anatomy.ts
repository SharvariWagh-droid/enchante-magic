/**
 * KAELUM's anatomy: an eagle's head (a heavy brow over fierce eyes, a hooked
 * beak with its cere) on a feathered neck, on the body of a lion (deep chest,
 * lean waist, powerful haunches, feline legs with big paws and dark claws) and a
 * long lion's tail ending in a tuft. Body space: y up, +z forward, metres; the
 * paws stand on y = 0.
 */
import type { Prim, V3 } from '../sdfMesh';
import { primKit, type BoneDef } from '../guardian/rig';

/** 0 storm-grey coat, 1 beak, 2 claws, 3 eye rims, 4 midnight blue, 5 silver head feathers */
export const GRIFFIN_COLORS: V3[] = [
  [0.13, 0.14, 0.18], // the storm-dark body (the head's white mantle is channel 5)
  [0.5, 0.36, 0.08],
  [0.04, 0.04, 0.05],
  [0.03, 0.03, 0.04],
  [0.1, 0.13, 0.27],
  [0.44, 0.47, 0.54],
];

export const TAIL_N = 6;
const TAIL0: V3 = [0, 0.98, -0.86];
export function tailPoint(i: number): V3 {
  // a lion's tail: out and down in a long, lazy curve
  const k = i / TAIL_N;
  return [0, TAIL0[1] - 0.62 * k + 0.12 * k * k * 2, TAIL0[2] - 0.62 * k - 0.1 * k * k];
}

export const GRIFFIN_EYE: V3 = [0.062, 1.545, 0.728];
export const GRIFFIN_LO: V3 = [-0.6, -0.03, -1.8];
export const GRIFFIN_HI: V3 = [0.6, 1.8, 1.05];
/** where the wings join the body (at the withers) */
export const GRIFFIN_WING_ROOT: V3 = [0.13, 1.14, 0.2];

export function griffinBones(): BoneDef[] {
  const defs: BoneDef[] = [
    { name: 'root', at: [0, 0.96, -0.5], parent: null },
    { name: 'spine', at: [0, 0.98, -0.12], parent: 'root' },
    { name: 'chest', at: [0, 1.0, 0.22], parent: 'spine' },
    { name: 'neck', at: [0, 1.14, 0.46], parent: 'chest' },
    { name: 'head', at: [0, 1.48, 0.64], parent: 'neck' },
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    defs.push(
      { name: `sh${L}`, at: [x(0.16), 0.92, 0.32], parent: 'chest' },
      { name: `el${L}`, at: [x(0.17), 0.52, 0.27], parent: `sh${L}` },
      { name: `wr${L}`, at: [x(0.16), 0.13, 0.31], parent: `el${L}` },
      { name: `pw${L}`, at: [x(0.16), 0.05, 0.36], parent: `wr${L}` },
      { name: `hp${L}`, at: [x(0.17), 0.94, -0.64], parent: 'root' },
      { name: `kn${L}`, at: [x(0.19), 0.56, -0.5], parent: `hp${L}` },
      { name: `hk${L}`, at: [x(0.17), 0.24, -0.78], parent: `kn${L}` },
      { name: `hf${L}`, at: [x(0.17), 0.05, -0.72], parent: `hk${L}` },
    );
  }
  for (let i = 0; i < TAIL_N; i++) defs.push({ name: `tail${i}`, at: tailPoint(i), parent: i === 0 ? 'root' : `tail${i - 1}` });
  return defs;
}

export function griffinPrims(B: Record<string, number>): Prim[] {
  const { rc, sph, el, hollow } = primKit(B);
  const H = 5; // silver head feathers
  const out: Prim[] = [
    // ---- the lion: deep chest, lean waist, powerful haunches
    el([0, 0.98, 0.2], [0.23, 0.28, 0.3], [0, 0, 1], 'chest', 0.1, { breath: 1, soft: 0.15 }),
    el([0, 0.97, -0.14], [0.185, 0.2, 0.32], [0, 0.04, 1], 'spine', 0.11, { breath: 0.6, soft: 0.15 }),
    el([0, 0.95, -0.58], [0.2, 0.22, 0.24], [0, 0.1, 1], 'root', 0.1, { soft: 0.13 }),
    // midnight-blue belly and chest plumage
    el([0, 0.82, 0.24], [0.15, 0.13, 0.2], [0, -0.3, 1], 'chest', 0.08, { mat: 4, soft: 0.12 }),
    // ---- the feathered neck: thick, arched, a mantle of plumage at its base
    rc([0, 1.04, 0.36], [0, 1.4, 0.6], 0.15, 0.095, 'neck', 0.09, { soft: 0.12, mat: H }),
    el([0, 1.08, 0.38], [0.2, 0.2, 0.14], [0, 0.6, 0.8], 'neck', 0.1, { soft: 0.13, mat: H }),
    // ---- the eagle's head: rounded crown, heavy brow, the cheeks
    el([0, 1.53, 0.66], [0.082, 0.074, 0.11], [0, -0.1, 1], 'head', 0.05, { mat: H }),
    el([0, 1.575, 0.705], [0.09, 0.03, 0.065], [0, 0.25, 1], 'head', 0.03, { mat: H }),
    el([0.058, 1.52, 0.7], [0.05, 0.05, 0.06], [0, -0.2, 1], 'head', 0.04, { mat: H }),
    el([-0.058, 1.52, 0.7], [0.05, 0.05, 0.06], [0, -0.2, 1], 'head', 0.04, { mat: H }),
    // the beak: the cere, the deep upper mandible curving to a hooked tip, the lower
    rc([0, 1.535, 0.735], [0, 1.53, 0.77], 0.042, 0.04, 'head', 0.03, { mat: 1 }),
    rc([0, 1.53, 0.77], [0, 1.5, 0.835], 0.037, 0.024, 'head', 0.02, { mat: 1 }),
    rc([0, 1.5, 0.835], [0, 1.445, 0.85], 0.024, 0.005, 'head', 0.012, { mat: 1 }),
    rc([0, 1.472, 0.75], [0, 1.466, 0.812], 0.025, 0.01, 'head', 0.012, { mat: 1 }),
    // dark rims and sockets for the eyes
    sph([GRIFFIN_EYE[0], GRIFFIN_EYE[1], GRIFFIN_EYE[2] - 0.004], 0.027, 'head', 0.01, { mat: 3 }),
    sph([-GRIFFIN_EYE[0], GRIFFIN_EYE[1], GRIFFIN_EYE[2] - 0.004], 0.027, 'head', 0.01, { mat: 3 }),
    hollow([GRIFFIN_EYE[0], GRIFFIN_EYE[1], GRIFFIN_EYE[2] + 0.004], 0.021, 'head', 0.008),
    hollow([-GRIFFIN_EYE[0], GRIFFIN_EYE[1], GRIFFIN_EYE[2] + 0.004], 0.021, 'head', 0.008),
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    out.push(
      // shoulder, the heavy forearm of a big cat, the wrist, a broad paw
      el([x(0.14), 0.86, 0.3], [0.085, 0.18, 0.12], [0, -1, -0.1], `sh${L}`, 0.08, { soft: 0.12 }),
      rc([x(0.165), 0.74, 0.3], [x(0.17), 0.52, 0.27], 0.07, 0.055, `sh${L}`, 0.06, { soft: 0.08 }),
      rc([x(0.17), 0.52, 0.27], [x(0.16), 0.13, 0.31], 0.052, 0.04, `el${L}`, 0.045, { soft: 0.07 }),
      rc([x(0.16), 0.13, 0.31], [x(0.16), 0.05, 0.36], 0.04, 0.042, `wr${L}`, 0.035, { soft: 0.05 }),
      el([x(0.16), 0.042, 0.39], [0.058, 0.038, 0.07], [0, 0, 1], `pw${L}`, 0.025, { soft: 0.05 }),
      // the haunch, thigh, gaskin, hock, hind paw
      el([x(0.15), 0.8, -0.6], [0.1, 0.2, 0.15], [0, -0.95, 0.3], `hp${L}`, 0.08, { soft: 0.13 }),
      rc([x(0.19), 0.56, -0.5], [x(0.175), 0.24, -0.78], 0.06, 0.04, `kn${L}`, 0.05, { soft: 0.07 }),
      rc([x(0.17), 0.24, -0.78], [x(0.17), 0.05, -0.72], 0.038, 0.04, `hk${L}`, 0.035, { soft: 0.05 }),
      el([x(0.17), 0.04, -0.69], [0.054, 0.036, 0.066], [0, 0, 1], `hf${L}`, 0.025, { soft: 0.05 }),
    );
    // dark claws: four on each paw
    for (let c = 0; c < 4; c++) {
      const cx = (c - 1.5) * 0.028;
      out.push(rc([x(0.16) + cx, 0.03, 0.44], [x(0.16) + cx * 1.1, 0.008, 0.475], 0.011, 0.003, `pw${L}`, 0.006, { mat: 2 }));
      out.push(rc([x(0.17) + cx, 0.03, -0.635], [x(0.17) + cx * 1.1, 0.008, -0.605], 0.01, 0.003, `hf${L}`, 0.006, { mat: 2 }));
    }
  }
  // ---- the tail and its midnight tuft
  for (let i = 0; i < TAIL_N; i++) {
    const a = tailPoint(i);
    const b = tailPoint(i + 1);
    out.push(rc(a, b, 0.045 - i * 0.004, 0.041 - i * 0.004, `tail${i}`, 0.03, { soft: 0.05 }));
  }
  const tip = tailPoint(TAIL_N);
  out.push(el(tip, [0.05, 0.05, 0.1], [0, -0.6, -0.8], `tail${TAIL_N - 1}`, 0.04, { mat: 4, soft: 0.06 }));
  return out;
}

/** fur and plumage length (m) by where on the body a point is */
export function griffinFur(p: V3): number {
  const [, y, z] = p;
  if (z > 0.73 && y > 1.4) return 0; // the beak
  if (y < 0.1) return 0.002; // paws
  if (y < 0.5) return 0.005; // lower legs
  if (z < -0.86) return z < -1.4 ? 0.04 : 0.004; // tail, tuft
  // feathered head and neck (a mantle); the head itself sleek like a raptor's (longer
  // shells there made it a fluffy, plush-toy bird up close)
  if (z > 0.3 && y > 1.02) return y > 1.42 ? 0.005 : 0.022;
  return 0.007; // the lion's short coat
}
