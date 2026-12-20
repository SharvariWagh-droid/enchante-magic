/**
 * The forest reindeer's anatomy: the same 29-bone skeleton as the alicorn (so it
 * walks, breathes and bows with the same rig), dressed as a great stag reindeer:
 * a wedge-shaped deer head with a broad brow, big eyes and a soft dark muzzle,
 * broad oval ears held out to the side, a thick neck with a hanging cream ruff,
 * a deep body with a pale belly and a white rump, slim dark legs on wide cloven
 * hooves, and a short tail. Antlers are separate geometry (antlers.ts).
 *
 * Materials: 0 coat, 1 hoof, 2 muzzle, 3 inner ear, 4 cream (ruff, rump, tail),
 * 5 dark legs, 6 pale belly.
 */
import { basisAlong, norm, type Prim, type V3 } from '../sdfMesh';
import { B, hp, type BoneName } from '../alicorn/anatomy';

/** eye position (left side is mirrored) */
export const R_EYE: V3 = hp(0.17, 0.008, 0.083);
/** where each antler grows from (right side; the left is mirrored) */
export const ANTLER_BASE: V3 = hp(0.04, 0.085, 0.055);

const rc = (a: V3, b: V3, r: number, r2: number, bone: BoneName, k = 0.05, extra: Partial<Prim> = {}): Prim => ({ kind: 'rc', a, b, r, r2, k, bone: B[bone], mat: 0, ...extra });
const sph = (a: V3, r: number, bone: BoneName, k = 0.04, extra: Partial<Prim> = {}): Prim => ({
  kind: 'rc',
  a,
  b: a,
  r,
  r2: r,
  k,
  bone: B[bone],
  mat: 0,
  ...extra,
});
const el = (a: V3, rad: V3, dir: V3, bone: BoneName, k = 0.08, extra: Partial<Prim> = {}): Prim => ({
  kind: 'el',
  a,
  rad,
  basis: basisAlong(dir),
  r: 0,
  k,
  bone: B[bone],
  mat: 0,
  ...extra,
});
const hollow = (a: V3, r: number, bone: BoneName, k = 0.015): Prim => ({
  kind: 'sub',
  a,
  r,
  k,
  bone: B[bone],
  mat: 0,
});
const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];

/** a cloven hoof: two broad toes and a dewclaw behind */
function hoof(x: number, fet: V3, cor: V3, ground: V3, bone: BoneName): Prim[] {
  const toe = (dx: number): Prim[] => [rc([cor[0] + dx, cor[1], cor[2]], [ground[0] + dx * 1.5, ground[1], ground[2]], 0.026, 0.034, bone, 0.01, { mat: 1, soft: 0.03 })];
  return [
    sph(fet, 0.032, bone, 0.03, { soft: 0.05, mat: 5 }),
    rc(fet, cor, 0.028, 0.032, bone, 0.03, { soft: 0.05, mat: 5 }),
    ...toe(0.019 * Math.sign(x || 1)),
    ...toe(-0.019 * Math.sign(x || 1)),
    sph([fet[0], fet[1] - 0.03, fet[2] - 0.045 * Math.sign(cor[2] - fet[2] || 1)], 0.014, bone, 0.01, { mat: 1 }),
  ];
}

function frontLeg(s: 1 | -1): Prim[] {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  const sh = `shoulder${L}` as BoneName;
  const fa = `forearm${L}` as BoneName;
  const cn = `cannonF${L}` as BoneName;
  const pa = `pasternF${L}` as BoneName;
  const elbow: V3 = [x(0.17), 0.95, 0.42];
  const knee: V3 = [x(0.16), 0.53, 0.47];
  const fet: V3 = [x(0.16), 0.18, 0.48];
  const cor: V3 = [x(0.16), 0.07, 0.53];
  return [
    el([x(0.165), 1.33, 0.45], [0.075, 0.12, 0.24], [0, 0.82, -0.57], sh, 0.09, { soft: 0.12 }),
    el([x(0.18), 1.08, 0.5], [0.09, 0.125, 0.115], [0, -0.7, -0.7], sh, 0.08, {
      soft: 0.1,
    }),
    rc(elbow, knee, 0.07, 0.035, fa, 0.05, { soft: 0.07 }),
    el([x(0.172), 0.84, 0.455], [0.06, 0.12, 0.065], [0, -1, 0.1], fa, 0.05, {
      soft: 0.07,
    }),
    sph(knee, 0.034, cn, 0.03, { soft: 0.05, mat: 5 }),
    rc(knee, fet, 0.026, 0.024, cn, 0.03, { soft: 0.05, mat: 5 }),
    rc([x(0.16), 0.49, 0.445], [x(0.16), 0.22, 0.455], 0.016, 0.018, cn, 0.025, { soft: 0.05, mat: 5 }),
    ...hoof(x(1), fet, cor, [x(0.16), 0.008, 0.575], pa),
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
  const cor: V3 = [x(0.16), 0.07, -0.67];
  return [
    el([x(0.165), 1.15, -0.6], [0.115, 0.26, 0.25], [0, -0.9, 0.2], th, 0.1, {
      soft: 0.14,
    }),
    rc(stifle, hock, 0.07, 0.036, tb, 0.06, { soft: 0.08 }),
    el([x(0.19), 0.82, -0.6], [0.05, 0.13, 0.075], norm([0, -0.42, -0.4]), tb, 0.05, { soft: 0.07 }),
    sph(hock, 0.036, cn, 0.03, { soft: 0.05, mat: 5 }),
    rc(hock, fet, 0.03, 0.025, cn, 0.03, { soft: 0.05, mat: 5 }),
    rc([x(0.16), 0.52, -0.83], [x(0.16), 0.23, -0.75], 0.017, 0.018, cn, 0.025, { soft: 0.05, mat: 5 }),
    ...hoof(x(1), fet, cor, [x(0.16), 0.008, -0.63], pa),
  ];
}

export function reindeerPrims(): Prim[] {
  const H = norm([0, -0.6, 0.8]);
  const EYE = R_EYE;
  return [
    // ---- trunk: deep and strong, a level back
    el([0, 1.24, 0.2], [0.29, 0.35, 0.46], [0, 0, 1], 'chest', 0.12, {
      soft: 0.2,
      breath: 1,
    }),
    el([0, 1.25, -0.26], [0.27, 0.32, 0.44], [0, 0, 1], 'root', 0.12, {
      soft: 0.2,
      breath: 0.5,
    }),
    el([0, 1.13, 0.5], [0.23, 0.3, 0.19], [0, 0.2, 1], 'chest', 0.1, {
      soft: 0.15,
    }),
    el([0, 1.03, 0.02], [0.19, 0.13, 0.42], [0, 0, 1], 'root', 0.12, {
      soft: 0.18,
      breath: 0.8,
    }),
    rc([0, 1.48, 0.4], [0, 1.42, 0.05], 0.13, 0.12, 'chest', 0.1, {
      soft: 0.15,
    }),
    rc([0, 1.43, 0.08], [0, 1.42, -0.45], 0.14, 0.145, 'root', 0.1, {
      soft: 0.15,
    }),
    el([0, 1.37, -0.6], [0.27, 0.25, 0.3], [0, -0.15, 1], 'root', 0.1, {
      soft: 0.15,
    }),
    // pale belly and the white rump patch (colour: they sit just inside the skin)
    el([0, 0.95, 0.05], [0.15, 0.05, 0.36], [0, 0, 1], 'root', 0.06, {
      mat: 6,
      soft: 0.15,
    }),
    el([0, 1.3, -0.86], [0.17, 0.2, 0.07], [0, 0, 1], 'root', 0.06, {
      mat: 4,
      soft: 0.1,
    }),
    // a short tail, white beneath
    rc([0, 1.42, -0.88], [0, 1.3, -1.0], 0.07, 0.045, 'tail0', 0.05, {
      soft: 0.06,
      mat: 4,
    }),
    rc([0, 1.3, -1.0], [0, 1.2, -1.03], 0.045, 0.03, 'tail1', 0.03, {
      soft: 0.05,
      mat: 4,
    }),

    // ---- neck: thick and muscular, carried high
    el([0, 1.44, 0.62], [0.2, 0.3, 0.21], [0, 0.62, 0.78], 'neck1', 0.1, {
      soft: 0.14,
    }),
    el([0, 1.66, 0.76], [0.15, 0.25, 0.17], [0, 0.8, 0.6], 'neck1', 0.09, {
      soft: 0.12,
    }),
    el([0, 1.88, 0.92], [0.115, 0.2, 0.13], [0, 0.82, 0.57], 'neck2', 0.08, {
      soft: 0.12,
    }),
    rc([0, 1.58, 0.56], [0, 2.06, 0.99], 0.09, 0.06, 'neck2', 0.08, {
      soft: 0.1,
    }),
    // the ruff: long cream hair hanging under the throat and down the chest
    el([0, 1.62, 0.9], [0.14, 0.2, 0.12], [0, 0.55, 0.83], 'neck1', 0.08, {
      mat: 4,
      soft: 0.12,
    }),
    el([0, 1.42, 0.86], [0.12, 0.17, 0.1], [0, 0.85, 0.5], 'neck1', 0.08, {
      mat: 4,
      soft: 0.12,
    }),
    el([0, 1.84, 1.03], [0.1, 0.13, 0.08], [0, 0.6, 0.8], 'neck2', 0.06, {
      mat: 4,
      soft: 0.1,
    }),
    rc([0, 1.36, 0.92], [0, 1.24, 0.86], 0.07, 0.03, 'neck1', 0.06, {
      mat: 4,
      soft: 0.1,
    }),

    // ---- head: a broad brow tapering to a soft, hairy muzzle
    el(hp(0.07, 0.0), [0.105, 0.095, 0.11], H, 'head', 0.05, { soft: 0.08 }),
    el(hp(0.14, -0.075), [0.082, 0.085, 0.1], H, 'head', 0.06, { soft: 0.08 }),
    el(hp(0.27, -0.025), [0.062, 0.066, 0.14], H, 'head', 0.06, { soft: 0.07 }),
    el(hp(0.39, -0.035), [0.054, 0.06, 0.07], H, 'head', 0.05, {
      mat: 2,
      soft: 0.06,
    }),
    el(hp(0.43, -0.02), [0.045, 0.035, 0.03], H, 'head', 0.03, {
      mat: 2,
      soft: 0.05,
    }),
    el(hp(0.38, -0.1), [0.045, 0.028, 0.05], H, 'head', 0.03, {
      mat: 2,
      soft: 0.05,
    }),
    rc(hp(0.1, -0.15), hp(0.36, -0.08), 0.034, 0.024, 'head', 0.05, {
      soft: 0.06,
    }),
    // brows over the big eyes
    el(hp(0.15, 0.045, 0.068), [0.022, 0.014, 0.04], H, 'head', 0.025),
    el(hp(0.15, 0.045, -0.068), [0.022, 0.014, 0.04], H, 'head', 0.025),
    // ears: broad ovals held out to the side
    el([0.15, 2.2, 1.0], [0.035, 0.022, 0.085], norm([0.85, 0.35, -0.2]), 'earR', 0.02, { soft: 0.03 }),
    el([-0.15, 2.2, 1.0], [0.035, 0.022, 0.085], norm([-0.85, 0.35, -0.2]), 'earL', 0.02, { soft: 0.03 }),
    hollow([0.16, 2.22, 1.01], 0.02, 'earR', 0.01),
    hollow([-0.16, 2.22, 1.01], 0.02, 'earL', 0.01),
    hollow(EYE, 0.021, 'head', 0.014),
    hollow(mirror(EYE), 0.021, 'head', 0.014),
    hollow(hp(0.45, -0.01, 0.03), 0.014, 'head', 0.01),
    hollow(hp(0.45, -0.01, -0.03), 0.014, 'head', 0.01),
    ...frontLeg(1),
    ...frontLeg(-1),
    ...hindLeg(1),
    ...hindLeg(-1),
  ];
}

/** the box the body lives in */
export const R_LO: V3 = [-0.44, -0.02, -1.13];
export const R_HI: V3 = [0.44, 2.4, 1.5];

/** coat colours per material channel (linear) */
export const R_COLORS: V3[] = [
  [0.15, 0.078, 0.036], // coat: warm chestnut brown
  [0.03, 0.026, 0.024], // hooves
  [0.06, 0.045, 0.038], // muzzle
  [0.22, 0.15, 0.11], // inner ear
  [0.6, 0.5, 0.36], // cream ruff, rump, tail
  [0.07, 0.048, 0.032], // dark legs
  [0.32, 0.22, 0.13], // pale belly
];
