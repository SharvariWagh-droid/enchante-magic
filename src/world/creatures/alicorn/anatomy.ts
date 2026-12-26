/**
 * The alicorn's anatomy: skeleton and muscle masses of a light riding horse
 * (Arabian-like: refined head, arched neck, deep chest, strong hindquarters),
 * withers ≈ 1.55 m. Body space: metres, x to its left side… right side (+x),
 * y up (ground = 0), z forward (the head is at +z).
 *
 * Every primitive belongs to one bone, which is how the skin follows the rig.
 */
import { basisAlong, norm, type Prim, type V3 } from '../sdfMesh';

/** bone names, in index order */
export const BONES = [
  'root',
  'chest',
  'neck1',
  'neck2',
  'head',
  'earL',
  'earR',
  'shoulderL',
  'forearmL',
  'cannonFL',
  'pasternFL',
  'shoulderR',
  'forearmR',
  'cannonFR',
  'pasternFR',
  'thighL',
  'tibiaL',
  'cannonHL',
  'pasternHL',
  'thighR',
  'tibiaR',
  'cannonHR',
  'pasternHR',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  'tail5',
] as const;
export type BoneName = (typeof BONES)[number];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<BoneName, number>;

/** joint positions (bone heads) in body space */
export const JOINT: Record<BoneName, V3> = {
  root: [0, 1.32, -0.25],
  chest: [0, 1.32, 0.3],
  neck1: [0, 1.48, 0.6],
  neck2: [0, 1.78, 0.86],
  head: [0, 2.08, 1.05],
  earL: [-0.05, 2.16, 1.06],
  earR: [0.05, 2.16, 1.06],
  shoulderL: [-0.19, 1.2, 0.56],
  forearmL: [-0.17, 0.95, 0.42],
  cannonFL: [-0.16, 0.53, 0.47],
  pasternFL: [-0.16, 0.18, 0.48],
  shoulderR: [0.19, 1.2, 0.56],
  forearmR: [0.17, 0.95, 0.42],
  cannonFR: [0.16, 0.53, 0.47],
  pasternFR: [0.16, 0.18, 0.48],
  thighL: [-0.2, 1.3, -0.62],
  tibiaL: [-0.23, 0.98, -0.38],
  cannonHL: [-0.17, 0.56, -0.8],
  pasternHL: [-0.16, 0.19, -0.72],
  thighR: [0.2, 1.3, -0.62],
  tibiaR: [0.23, 0.98, -0.38],
  cannonHR: [0.17, 0.56, -0.8],
  pasternHR: [0.16, 0.19, -0.72],
  tail0: [0, 1.42, -0.93],
  tail1: [0, 1.33, -1.04],
  tail2: [0, 1.17, -1.11],
  tail3: [0, 0.98, -1.15],
  tail4: [0, 0.78, -1.16],
  tail5: [0, 0.58, -1.15],
};

export const PARENT: Record<BoneName, BoneName | null> = {
  root: null,
  chest: 'root',
  neck1: 'chest',
  neck2: 'neck1',
  head: 'neck2',
  earL: 'head',
  earR: 'head',
  shoulderL: 'chest',
  forearmL: 'shoulderL',
  cannonFL: 'forearmL',
  pasternFL: 'cannonFL',
  shoulderR: 'chest',
  forearmR: 'shoulderR',
  cannonFR: 'forearmR',
  pasternFR: 'cannonFR',
  thighL: 'root',
  tibiaL: 'thighL',
  cannonHL: 'tibiaL',
  pasternHL: 'cannonHL',
  thighR: 'root',
  tibiaR: 'thighR',
  cannonHR: 'tibiaR',
  pasternHR: 'cannonHR',
  tail0: 'root',
  tail1: 'tail0',
  tail2: 'tail1',
  tail3: 'tail2',
  tail4: 'tail3',
  tail5: 'tail4',
};

/** the head's frame: its long axis (poll → muzzle, forward and down) and its "up" (the forehead side) */
export const HEAD_DIR: V3 = norm([0, -0.64, 0.77]);
export const HEAD_UP: V3 = norm([0, 0.77, 0.64]);
const POLL: V3 = [0, 2.08, 1.05];
/** a point in head coordinates: a along the face, b toward the forehead, x to the side */
export function hp(a: number, b: number, x = 0): V3 {
  return [x, POLL[1] + HEAD_DIR[1] * a + HEAD_UP[1] * b, POLL[2] + HEAD_DIR[2] * a + HEAD_UP[2] * b];
}
/** where the horn grows (the forehead, above and between the eyes) and its direction */
export const HORN_BASE: V3 = hp(0.15, 0.085);
export const HORN_DIR: V3 = norm([0, HEAD_UP[1] * 0.95 + HEAD_DIR[1] * 0.32, HEAD_UP[2] * 0.95 + HEAD_DIR[2] * 0.32]);
export const EYE: V3 = hp(0.2, 0.03, 0.093);
/** wing roots on the withers, just behind the shoulder blades */
export const WING_ROOT: V3 = [0.15, 1.53, 0.3];
/** the crest the mane grows from (poll → withers) */
export const CREST: V3[] = [
  [0, 2.14, 1.02],
  [0, 2.02, 0.94],
  [0, 1.86, 0.83],
  [0, 1.7, 0.7],
  [0, 1.56, 0.55],
  [0, 1.52, 0.44],
];

const rc = (a: V3, b: V3, r: number, r2: number, bone: BoneName, k = 0.05, extra: Partial<Prim> = {}): Prim => ({ kind: 'rc', a, b, r, r2, k, bone: B[bone], mat: 0, ...extra });
const sph = (a: V3, r: number, bone: BoneName, k = 0.04, extra: Partial<Prim> = {}): Prim => ({ kind: 'rc', a, b: a, r, r2: r, k, bone: B[bone], mat: 0, ...extra });
const el = (a: V3, rad: V3, dir: V3, bone: BoneName, k = 0.08, extra: Partial<Prim> = {}): Prim => ({ kind: 'el', a, rad, basis: basisAlong(dir), r: 0, k, bone: B[bone], mat: 0, ...extra });
const hollow = (a: V3, r: number, bone: BoneName, k = 0.015): Prim => ({ kind: 'sub', a, r, k, bone: B[bone], mat: 0 });

const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];

function frontLeg(s: 1 | -1): Prim[] {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  const sh = `shoulder${L}` as BoneName;
  const fa = `forearm${L}` as BoneName;
  const cn = `cannonF${L}` as BoneName;
  const pa = `pastern${'F' + L}` as BoneName;
  const elbow: V3 = [x(0.17), 0.95, 0.42];
  const knee: V3 = [x(0.16), 0.53, 0.47];
  const fet: V3 = [x(0.16), 0.18, 0.48];
  const cor: V3 = [x(0.16), 0.075, 0.525];
  return [
    // shoulder blade sloping back from the point of the shoulder, and the upper arm
    el([x(0.165), 1.33, 0.45], [0.075, 0.12, 0.25], [0, 0.82, -0.57], sh, 0.09, { soft: 0.12 }),
    el([x(0.18), 1.08, 0.5], [0.095, 0.13, 0.12], [0, -0.7, -0.7], sh, 0.08, { soft: 0.1 }),
    // forearm: muscular at the top, slim above the knee
    rc(elbow, knee, 0.07, 0.036, fa, 0.05, { soft: 0.07 }),
    el([x(0.172), 0.84, 0.455], [0.058, 0.12, 0.065], [0, -1, 0.1], fa, 0.05, { soft: 0.07 }),
    sph(knee, 0.034, cn, 0.035, { soft: 0.05 }),
    // cannon with the flexor tendon behind it (a flat-backed, clean leg)
    rc(knee, fet, 0.027, 0.025, cn, 0.03, { soft: 0.05 }),
    rc([x(0.16), 0.49, 0.44], [x(0.16), 0.22, 0.452], 0.017, 0.018, cn, 0.03, { soft: 0.05 }),
    sph(fet, 0.032, pa, 0.03, { soft: 0.05 }),
    rc(fet, cor, 0.028, 0.035, pa, 0.03, { soft: 0.05 }),
    // hoof
    rc(cor, [x(0.16), 0.008, 0.553], 0.047, 0.061, pa, 0.012, { mat: 1, soft: 0.03 }),
  ];
}

function hindLeg(s: 1 | -1): Prim[] {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  const th = `thigh${L}` as BoneName;
  const tb = `tibia${L}` as BoneName;
  const cn = `cannonH${L}` as BoneName;
  const pa = `pasternH${L}` as BoneName;
  const stifle: V3 = [x(0.23), 0.98, -0.38];
  const hock: V3 = [x(0.17), 0.56, -0.8];
  const fet: V3 = [x(0.16), 0.19, -0.72];
  const cor: V3 = [x(0.16), 0.075, -0.68];
  return [
    // the big muscles of the hindquarter: thigh and the hamstrings behind
    el([x(0.165), 1.15, -0.6], [0.125, 0.27, 0.26], [0, -0.9, 0.2], th, 0.1, { soft: 0.14 }),
    // gaskin down to the hock
    rc(stifle, hock, 0.07, 0.038, tb, 0.06, { soft: 0.08 }),
    el([x(0.19), 0.82, -0.6], [0.05, 0.13, 0.075], norm([0, -0.42, -0.4]), tb, 0.05, { soft: 0.07 }),
    sph(hock, 0.038, cn, 0.035, { soft: 0.05 }),
    sph([x(0.17), 0.6, -0.86], 0.028, cn, 0.03, { soft: 0.05 }),
    rc(hock, fet, 0.032, 0.026, cn, 0.03, { soft: 0.05 }),
    rc([x(0.16), 0.52, -0.83], [x(0.16), 0.23, -0.75], 0.017, 0.018, cn, 0.03, { soft: 0.05 }),
    sph(fet, 0.032, pa, 0.03, { soft: 0.05 }),
    rc(fet, cor, 0.028, 0.035, pa, 0.03, { soft: 0.05 }),
    rc(cor, [x(0.16), 0.008, -0.655], 0.047, 0.06, pa, 0.012, { mat: 1, soft: 0.03 }),
  ];
}

export function alicornPrims(): Prim[] {
  const H = HEAD_DIR;
  const prims: Prim[] = [
    // ---- trunk: a deep ribcage (breathes), loins, croup and hips
    el([0, 1.24, 0.2], [0.25, 0.345, 0.46], [0, 0, 1], 'chest', 0.12, { soft: 0.2, breath: 1 }),
    el([0, 1.25, -0.26], [0.235, 0.315, 0.44], [0, 0, 1], 'root', 0.12, { soft: 0.2, breath: 0.5 }),
    el([0, 1.13, 0.5], [0.2, 0.29, 0.19], [0, 0.2, 1], 'chest', 0.1, { soft: 0.15 }),
    el([0, 1.04, 0.02], [0.165, 0.12, 0.42], [0, 0, 1], 'root', 0.12, { soft: 0.18, breath: 0.8 }),
    rc([0, 1.5, 0.4], [0, 1.43, 0.05], 0.13, 0.12, 'chest', 0.1, { soft: 0.15 }),
    rc([0, 1.44, 0.08], [0, 1.43, -0.45], 0.14, 0.15, 'root', 0.1, { soft: 0.15 }),
    el([0, 1.39, -0.6], [0.24, 0.24, 0.32], [0, -0.15, 1], 'root', 0.1, { soft: 0.15 }),
    el([0.165, 1.38, -0.53], [0.12, 0.15, 0.2], [0, 0, 1], 'root', 0.08, { soft: 0.12 }),
    el([-0.165, 1.38, -0.53], [0.12, 0.15, 0.2], [0, 0, 1], 'root', 0.08, { soft: 0.12 }),
    // tail dock
    rc([0, 1.42, -0.9], [0, 1.31, -1.04], 0.06, 0.04, 'tail0', 0.05, { soft: 0.06 }),

    // ---- neck: deep and laterally flat, arched along the crest
    el([0, 1.42, 0.62], [0.2, 0.3, 0.21], [0, 0.62, 0.78], 'neck1', 0.1, { soft: 0.14 }),
    el([0, 1.65, 0.75], [0.145, 0.25, 0.17], [0, 0.8, 0.6], 'neck1', 0.09, { soft: 0.12 }),
    el([0, 1.87, 0.9], [0.108, 0.22, 0.13], [0, 0.82, 0.57], 'neck2', 0.08, { soft: 0.12 }),
    rc([0, 1.58, 0.56], [0, 2.08, 0.99], 0.085, 0.055, 'neck2', 0.08, { soft: 0.1 }),
    rc([0, 1.38, 0.78], [0, 1.95, 1.08], 0.095, 0.056, 'neck2', 0.08, { soft: 0.1 }),

    // ---- head: a refined, slightly dished face; big round cheeks; a fine muzzle
    el(hp(0.1, 0.0), [0.1, 0.088, 0.13], H, 'head', 0.05, { soft: 0.08 }),
    el(hp(0.18, -0.1), [0.102, 0.125, 0.13], H, 'head', 0.06, { soft: 0.08 }),
    rc(hp(0.15, -0.18), hp(0.46, -0.075), 0.038, 0.028, 'head', 0.05, { soft: 0.06 }),
    rc(hp(0.2, 0.035), hp(0.5, 0.0), 0.06, 0.05, 'head', 0.05, { soft: 0.07 }),
    el(hp(0.33, -0.025), [0.072, 0.075, 0.17], H, 'head', 0.06, { soft: 0.07 }),
    el(hp(0.52, -0.045), [0.068, 0.074, 0.075], H, 'head', 0.05, { mat: 2, soft: 0.06 }),
    el(hp(0.53, -0.115), [0.05, 0.034, 0.05], H, 'head', 0.03, { mat: 2, soft: 0.05 }),
    // brow ridges over the eyes, the cheekbone's crest below them
    el(hp(0.18, 0.07, 0.078), [0.032, 0.02, 0.055], H, 'head', 0.025),
    el(hp(0.18, 0.07, -0.078), [0.032, 0.02, 0.055], H, 'head', 0.025),
    rc(hp(0.2, -0.02, 0.085), hp(0.34, -0.06, 0.07), 0.018, 0.012, 'head', 0.03),
    rc(hp(0.2, -0.02, -0.085), hp(0.34, -0.06, -0.07), 0.018, 0.012, 'head', 0.03),
    // ears: tall, finely pointed, slightly cupped forward
    rc(hp(0.0, 0.075, 0.052), [0.08, 2.35, 1.05], 0.036, 0.006, 'earR', 0.02, { soft: 0.03 }),
    rc(hp(0.0, 0.075, -0.052), [-0.08, 2.35, 1.05], 0.036, 0.006, 'earL', 0.02, { soft: 0.03 }),
    // carved: eye sockets, nostrils, the hollow of each ear
    hollow(EYE, 0.023, 'head', 0.014),
    hollow(mirror(EYE), 0.023, 'head', 0.014),
    hollow(hp(0.57, -0.025, 0.043), 0.017, 'head', 0.012),
    hollow(hp(0.57, -0.025, -0.043), 0.017, 'head', 0.012),
    hollow([0.068, 2.24, 1.098], 0.016, 'earR', 0.01),
    hollow([-0.068, 2.24, 1.098], 0.016, 'earL', 0.01),
    ...frontLeg(1),
    ...frontLeg(-1),
    ...hindLeg(1),
    ...hindLeg(-1),
  ];
  return prims;
}

/** the box the body lives in */
export const BODY_LO: V3 = [-0.44, -0.02, -1.13];
export const BODY_HI: V3 = [0.44, 2.4, 1.62];
