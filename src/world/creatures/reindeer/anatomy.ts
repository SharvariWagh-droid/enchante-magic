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
function hoof(x: number, fet: V3, cor: V3, ground: V3, bone: BoneName, slim = false): Prim[] {
  // (a doe's hooves are small and neat; her fetlock no wider than the leg above it)
  const t = slim ? 0.78 : 1;
  const toe = (dx: number): Prim[] => [rc([cor[0] + dx * t, cor[1], cor[2]], [ground[0] + dx * 1.5 * t, ground[1], ground[2]], 0.026 * t, 0.034 * t, bone, 0.01, { mat: 1, soft: 0.03 })];
  return [
    sph(fet, slim ? 0.023 : 0.032, bone, slim ? 0.02 : 0.03, { soft: 0.05, mat: 5 }),
    rc(fet, cor, slim ? 0.021 : 0.028, slim ? 0.025 : 0.032, bone, slim ? 0.02 : 0.03, { soft: 0.05, mat: 5 }),
    ...toe(0.019 * Math.sign(x || 1)),
    ...toe(-0.019 * Math.sign(x || 1)),
    sph([fet[0], fet[1] - 0.03, fet[2] - 0.045 * Math.sign(cor[2] - fet[2] || 1)], 0.014, bone, 0.01, { mat: 1 }),
  ];
}

function frontLeg(s: 1 | -1, slim = false, fine = 1): Prim[] {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  const sh = `shoulder${L}` as BoneName;
  const fa = `forearm${L}` as BoneName;
  const cn = `cannonF${L}` as BoneName;
  const pa = `pasternF${L}` as BoneName;
  // (a doe's elbow tucks in against her ribs)
  const elbow: V3 = slim ? [x(0.15), 0.99, 0.43] : [x(0.17), 0.95, 0.42];
  const knee: V3 = [x(0.16), 0.53, 0.47];
  const fet: V3 = [x(0.16), 0.18, 0.48];
  const cor: V3 = [x(0.16), 0.07, 0.53];
  return [
    el([x(slim ? 0.15 : 0.165), 1.33, 0.45], slim ? [0.058, 0.1, 0.22] : [0.075, 0.12, 0.24], [0, 0.82, -0.57], sh, slim ? 0.07 : 0.09, { soft: 0.12 }),
    el([x(slim ? 0.16 : 0.18), 1.08, 0.5], slim ? [0.058, 0.095, 0.09] : [0.075, 0.115, 0.105], [0, -0.7, -0.7], sh, slim ? 0.06 : 0.08, {
      soft: 0.1,
    }),
    rc(elbow, knee, slim ? 0.052 : 0.07, slim ? 0.026 : 0.035, fa, slim ? 0.035 : 0.05, { soft: 0.07 }),
    // (slim: muscles stay within their own bone, or a bent leg tears them apart)
    el([x(0.172), 0.84, 0.455], slim ? [0.044, 0.12, 0.05] : [0.06, 0.12, 0.065], [0, -1, 0.1], fa, slim ? 0.04 : 0.05, {
      soft: 0.07,
    }),
    // (a smooth union adds volume where it blends: slim joints keep a tight blend)
    sph(knee, (slim ? 0.025 : 0.034) * fine, cn, slim ? 0.02 : 0.03 * fine, { soft: 0.05, mat: 5 }),
    rc(knee, fet, (slim ? 0.025 : 0.026) * fine, (slim ? 0.02 : 0.024) * fine, cn, slim ? 0.02 : 0.03 * fine, { soft: 0.05, mat: 5 }),
    rc([x(0.16), 0.49, 0.445], [x(0.16), 0.22, 0.455], 0.016, 0.018, cn, 0.025, { soft: 0.05, mat: 5 }),
    ...hoof(x(1), fet, cor, [x(0.16), 0.008, 0.575], pa, slim),
  ];
}

function hindLeg(s: 1 | -1, slim = false, fine = 1): Prim[] {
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
    // (slim: the haunch melts into the rump instead of standing out as a ball)
    el([x(slim ? 0.15 : 0.165), slim ? 1.17 : 1.15, -0.6], slim ? [0.075, 0.21, 0.17] : [0.092, 0.24, 0.215], [0, -0.9, 0.2], th, slim ? 0.14 : 0.1, {
      soft: 0.14,
    }),
    rc(stifle, hock, slim ? 0.064 : 0.07, slim ? 0.028 : 0.036, tb, slim ? 0.045 : 0.06, { soft: 0.08 }),
    el([x(0.19), 0.82, -0.6], slim ? [0.04, 0.13, 0.058] : [0.05, 0.13, 0.075], norm([0, -0.42, -0.4]), tb, slim ? 0.045 : 0.05, { soft: 0.07 }),
    sph(hock, (slim ? 0.027 : 0.036) * fine, cn, slim ? 0.02 : 0.03 * fine, { soft: 0.05, mat: 5 }),
    rc(hock, fet, (slim ? 0.026 : 0.03) * fine, (slim ? 0.021 : 0.025) * fine, cn, slim ? 0.02 : 0.03 * fine, { soft: 0.05, mat: 5 }),
    rc([x(0.16), 0.52, -0.83], [x(0.16), 0.23, -0.75], 0.017, 0.018, cn, 0.025, { soft: 0.05, mat: 5 }),
    ...hoof(x(1), fet, cor, [x(0.16), 0.008, -0.63], pa, slim),
  ];
}

export function reindeerPrims(style: 'reindeer' | 'aurelia' = 'reindeer'): Prim[] {
  const aur = style === 'aurelia';
  /** AURELIA: no hanging ruff (a smooth, slender neck), bigger ears, a finer muzzle, deeper-set eyes */
  const ruff = (p: Prim): Prim[] => (aur ? [] : [p]);
  /** AURELIA's face is shorter: a doe's fine, pointed muzzle */
  const m = aur ? 0.74 : 1;
  const H = norm([0, -0.6, 0.8]);
  const EYE = R_EYE;
  return [
    // ---- trunk: deep and strong, a level back
    el([0, 1.26, 0.2], aur ? [0.19, 0.28, 0.46] : [0.21, 0.3, 0.46], [0, 0, 1], 'chest', 0.12, {
      soft: 0.2,
      breath: 1,
    }),
    el([0, 1.27, -0.26], [0.195, 0.27, 0.44], [0, 0, 1], 'root', 0.12, {
      soft: 0.2,
      breath: 0.5,
    }),
    el([0, 1.15, 0.5], aur ? [0.145, 0.22, 0.16] : [0.175, 0.27, 0.19], [0, 0.2, 1], 'chest', aur ? 0.07 : 0.1, {
      soft: 0.15,
    }),
    el([0, 1.09, 0.06], [0.13, 0.1, 0.36], [0, 0, 1], 'root', 0.12, {
      soft: 0.18,
      breath: 0.8,
    }),
    rc([0, 1.48, 0.4], [0, 1.43, 0.05], 0.1, 0.092, 'chest', 0.1, {
      soft: 0.15,
    }),
    rc([0, 1.43, 0.08], [0, 1.42, -0.45], 0.1, 0.11, 'root', 0.1, {
      soft: 0.15,
    }),
    el([0, 1.37, -0.6], [0.195, 0.23, 0.28], [0, -0.15, 1], 'root', 0.1, {
      soft: 0.15,
    }),
    // pale belly and the white rump patch (colour: they sit just inside the skin)
    el([0, 1.0, 0.06], [0.1, 0.05, 0.32], [0, 0, 1], 'root', 0.06, {
      mat: 6,
      soft: 0.15,
    }),
    el([0, 1.31, -0.84], [0.13, 0.18, 0.07], [0, 0, 1], 'root', 0.06, {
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

    // ---- neck: thick and muscular, carried high (AURELIA's: long and slender)
    el([0, 1.46, 0.62], aur ? [0.118, 0.19, 0.18] : [0.145, 0.26, 0.16], [0, 0.62, 0.78], 'neck1', aur ? 0.13 : 0.1, {
      soft: 0.14,
    }),
    el([0, 1.67, 0.77], aur ? [0.09, 0.15, 0.15] : [0.105, 0.22, 0.125], [0, 0.8, 0.6], 'neck1', aur ? 0.12 : 0.09, {
      soft: 0.12,
    }),
    el([0, 1.88, 0.92], aur ? [0.074, 0.12, 0.12] : [0.088, 0.18, 0.1], [0, 0.82, 0.57], 'neck2', aur ? 0.1 : 0.08, {
      soft: 0.12,
    }),
    rc([0, 1.58, 0.56], [0, 2.06, 0.99], aur ? 0.072 : 0.07, aur ? 0.052 : 0.05, 'neck2', aur ? 0.09 : 0.08, {
      soft: 0.1,
    }),
    // the ruff: long cream hair hanging under the throat and down the chest
    ...ruff(el([0, 1.62, 0.86], [0.07, 0.13, 0.06], [0, 0.55, 0.83], 'neck1', 0.08, {
      mat: 4,
      soft: 0.12,
    })),
    ...ruff(el([0, 1.44, 0.82], [0.065, 0.11, 0.055], [0, 0.85, 0.5], 'neck1', 0.08, {
      mat: 4,
      soft: 0.12,
    })),
    ...ruff(el([0, 1.84, 0.99], [0.055, 0.085, 0.045], [0, 0.6, 0.8], 'neck2', 0.06, {
      mat: 4,
      soft: 0.1,
    })),
    ...ruff(rc([0, 1.36, 0.9], [0, 1.26, 0.85], 0.05, 0.022, 'neck1', 0.06, {
      mat: 4,
      soft: 0.1,
    })),

    // ---- head: a broad brow tapering to a soft, hairy muzzle
    el(hp(0.07, 0.0), aur ? [0.112, 0.1, 0.118] : [0.105, 0.095, 0.11], H, 'head', 0.05, { soft: 0.08 }),
    el(hp(0.14, -0.06), aur ? [0.07, 0.062, 0.09] : [0.07, 0.07, 0.095], H, 'head', 0.06, { soft: 0.08 }),
    el(hp(0.27 * m, -0.025), aur ? [0.046, 0.054, 0.15] : [0.062, 0.066, 0.14], H, 'head', 0.06, { soft: 0.07 }),
    el(hp(0.39 * m, -0.035), aur ? [0.035, 0.043, 0.062] : [0.054, 0.06, 0.07], H, 'head', 0.05, {
      mat: 2,
      soft: 0.06,
    }),
    el(hp(0.43 * m, -0.02), aur ? [0.029, 0.025, 0.026] : [0.045, 0.035, 0.03], H, 'head', 0.03, {
      mat: 2,
      soft: 0.05,
    }),
    el(hp(0.38 * m, -0.1), aur ? [0.032, 0.022, 0.045] : [0.045 * m, 0.028, 0.05], H, 'head', 0.03, {
      mat: 2,
      soft: 0.05,
    }),
    rc(hp(aur ? 0.13 : 0.1, aur ? -0.11 : -0.15), hp(0.36 * m, aur ? -0.075 : -0.08), aur ? 0.024 : 0.034, aur ? 0.014 : 0.024, 'head', 0.05, {
      soft: 0.06,
    }),
    // brows over the big eyes
    el(hp(0.15, 0.05, 0.062), aur ? [0.012, 0.006, 0.026] : [0.014, 0.008, 0.03], H, 'head', aur ? 0.035 : 0.02),
    el(hp(0.15, 0.05, -0.062), aur ? [0.012, 0.006, 0.026] : [0.014, 0.008, 0.03], H, 'head', aur ? 0.035 : 0.02),
    // ears: broad ovals held out to the side (AURELIA's are separate cupped meshes,
    // built in Alicorn.ts on the ear bones: here only their bases)
    ...(aur
      ? [sph([0.1, 2.17, 1.0], 0.022, 'earR', 0.045), sph([-0.1, 2.17, 1.0], 0.022, 'earL', 0.045)]
      : [
          el([0.15, 2.2, 1.0], [0.035, 0.022, 0.085], norm([0.85, 0.35, -0.2]), 'earR', 0.02, { soft: 0.03 }),
          el([-0.15, 2.2, 1.0], [0.035, 0.022, 0.085], norm([-0.85, 0.35, -0.2]), 'earL', 0.02, { soft: 0.03 }),
          hollow([0.16, 2.22, 1.01], 0.02, 'earR', 0.01),
          hollow([-0.16, 2.22, 1.01], 0.02, 'earL', 0.01),
        ]),
    hollow(EYE, aur ? 0.025 : 0.021, 'head', 0.014),
    hollow(mirror(EYE), aur ? 0.025 : 0.021, 'head', 0.014),
    hollow(hp(0.45 * m, -0.01, 0.03 * m), 0.014, 'head', 0.01),
    hollow(hp(0.45 * m, -0.01, -0.03 * m), 0.014, 'head', 0.01),
    ...frontLeg(1, aur),
    ...frontLeg(-1, aur),
    ...hindLeg(1, aur),
    ...hindLeg(-1, aur),
  ];
}

/**
 * SYLVARA: a red deer hind built like a guardian, not a fawn. A deep, broad chest
 * and strong shoulders (seen from the front she is as wide as a real deer, not a
 * llama), a neck that is thick where it meets the chest and tapers to a fine
 * throat, a full-sized deer head (long tapering face, broad brow), muscular upper
 * legs that thin to slender cannons, round haunches, a cream throat patch, belly
 * and rump. Same skeleton, materials and eye/antler sockets as the others.
 */
export function sylvaraPrims(): Prim[] {
  const m = 0.95;
  const H = norm([0, -0.6, 0.8]);
  const EYE = R_EYE;
  return [
    // ---- trunk: a deep barrel of a chest, a tucked waist, a round rump, a level back
    el([0, 1.25, 0.2], [0.225, 0.31, 0.46], [0, 0, 1], 'chest', 0.12, { soft: 0.2, breath: 1 }),
    el([0, 1.27, -0.27], [0.2, 0.27, 0.42], [0, 0, 1], 'root', 0.12, { soft: 0.2, breath: 0.5 }),
    el([0, 1.13, 0.5], [0.18, 0.26, 0.19], [0, 0.2, 1], 'chest', 0.1, { soft: 0.15 }),
    el([0, 1.08, 0.08], [0.14, 0.1, 0.36], [0, 0, 1], 'root', 0.12, { soft: 0.18, breath: 0.8 }),
    rc([0, 1.5, 0.42], [0, 1.45, 0.05], 0.105, 0.095, 'chest', 0.1, { soft: 0.15 }),
    rc([0, 1.45, 0.08], [0, 1.44, -0.45], 0.1, 0.11, 'root', 0.1, { soft: 0.15 }),
    el([0, 1.37, -0.6], [0.205, 0.245, 0.29], [0, -0.15, 1], 'root', 0.1, { soft: 0.15 }),
    // cream belly and rump patch, just inside the skin (colour only)
    el([0, 1.0, 0.08], [0.11, 0.05, 0.33], [0, 0, 1], 'root', 0.06, { mat: 6, soft: 0.15 }),
    // (the white rump sits just inside the skin: colour, not a bulge)
    el([0, 1.32, -0.8], [0.13, 0.18, 0.06], [0, 0, 1], 'root', 0.03, { mat: 4, soft: 0.08 }),
    // a deer's tail: slender and leaf-shaped, carried down over the white rump, brown on
    // top and white beneath (it flicks up to flash the white); the hair gives its shape
    el([0, 1.39, -0.96], [0.048, 0.024, 0.1], [0, -0.6, -1], 'tail0', 0.035, { soft: 0.05 }),
    el([0, 1.27, -1.07], [0.036, 0.02, 0.085], [0, -0.85, -0.5], 'tail1', 0.025, { soft: 0.04 }),
    el([0, 1.35, -0.99], [0.035, 0.01, 0.09], [0, -0.65, -1], 'tail0', 0.015, { mat: 4, soft: 0.03 }),

    // ---- neck: slender and graceful, springing cleanly from the chest and tapering to a
    // fine throat (the owner: no fat on her neck)
    el([0, 1.45, 0.6], [0.14, 0.23, 0.178], [0, 0.55, 0.83], 'neck1', 0.12, { soft: 0.14 }),
    el([0, 1.67, 0.77], [0.105, 0.19, 0.128], [0, 0.75, 0.66], 'neck1', 0.1, { soft: 0.12 }),
    el([0, 1.89, 0.93], [0.084, 0.14, 0.1], [0, 0.8, 0.6], 'neck2', 0.08, { soft: 0.11 }),
    // a clean throat line in front and the crest behind give the neck its depth
    rc([0, 1.42, 0.76], [0, 1.74, 0.9], 0.062, 0.052, 'neck1', 0.07, { soft: 0.1 }),
    rc([0, 1.74, 0.9], [0, 2.0, 1.04], 0.052, 0.045, 'neck2', 0.06, { soft: 0.09 }),
    rc([0, 1.58, 0.54], [0, 1.82, 0.76], 0.074, 0.06, 'neck1', 0.08, { soft: 0.1 }),
    rc([0, 1.82, 0.76], [0, 2.06, 0.99], 0.06, 0.048, 'neck2', 0.07, { soft: 0.1 }),
    // her white throat and chest, just inside the skin (colour, not a fat ruff)
    el([0, 1.55, 0.79], [0.075, 0.18, 0.05], [0, 0.6, 0.8], 'neck1', 0.02, { mat: 4, soft: 0.08 }),
    el([0, 1.15, 0.6], [0.12, 0.19, 0.06], [0, 0.2, 1], 'chest', 0.03, { mat: 4, soft: 0.1 }),
    // her pale throat patch (colour only)
    el([0, 1.95, 1.07], [0.055, 0.07, 0.04], [0, 0.6, 0.8], 'neck2', 0.04, { mat: 4, soft: 0.08 }),

    // ---- head: a broad brow, full cheeks, a long face tapering to a dark nose
    el(hp(0.06, 0.0), [0.104, 0.078, 0.112], H, 'head', 0.05, { soft: 0.08 }),
    el(hp(0.15, -0.055), [0.08, 0.07, 0.096], H, 'head', 0.06, { soft: 0.08 }),
    el(hp(0.27 * m, -0.018), [0.05, 0.058, 0.138], H, 'head', 0.06, { soft: 0.07 }),
    el(hp(0.39 * m, -0.026), [0.043, 0.05, 0.062], H, 'head', 0.05, { mat: 4, soft: 0.06 }),
    el(hp(0.43 * m, -0.014), [0.036, 0.03, 0.027], H, 'head', 0.03, { mat: 2, soft: 0.05 }),
    el(hp(0.38 * m, -0.088), [0.036, 0.022, 0.044], H, 'head', 0.03, { mat: 4, soft: 0.05 }),
    rc(hp(0.11, -0.13), hp(0.36 * m, -0.07), 0.03, 0.02, 'head', 0.05, { soft: 0.06 }),
    // a pale band behind the nose (colour only)
    el(hp(0.33 * m, -0.07), [0.05, 0.03, 0.03], H, 'head', 0.03, { mat: 4, soft: 0.05 }),
    // brows over the big eyes
    el(hp(0.15, 0.05, 0.064), [0.013, 0.007, 0.028], H, 'head', 0.03),
    el(hp(0.15, 0.05, -0.064), [0.013, 0.007, 0.028], H, 'head', 0.03),
    // the ears are cupped meshes on the ear bones (Alicorn.ts): here only their bases
    sph([0.1, 2.17, 1.0], 0.024, 'earR', 0.045),
    sph([-0.1, 2.17, 1.0], 0.024, 'earL', 0.045),
    hollow(EYE, 0.025, 'head', 0.014),
    hollow(mirror(EYE), 0.025, 'head', 0.014),
    hollow(hp(0.45 * m, -0.01, 0.03 * m), 0.014, 'head', 0.01),
    hollow(hp(0.45 * m, -0.01, -0.03 * m), 0.014, 'head', 0.01),
    // strong legs: full shoulders and haunches, slender cannons
    ...frontLeg(1, false, 0.82),
    ...frontLeg(-1, false, 0.82),
    ...hindLeg(1, false, 0.85),
    ...hindLeg(-1, false, 0.85),
  ];
}

/** the box the body lives in */
export const R_LO: V3 = [-0.44, -0.02, -1.13];
export const R_HI: V3 = [0.44, 2.4, 1.5];

/** coat colours per material channel (linear) */
export const R_COLORS: V3[] = [
  [0.19, 0.098, 0.036], // coat: deep golden brown
  [0.03, 0.026, 0.024], // hooves
  [0.06, 0.045, 0.038], // muzzle
  [0.22, 0.15, 0.11], // inner ear
  [0.8, 0.74, 0.62], // ivory ruff, rump, tail
  [0.13, 0.075, 0.035], // dark legs
  [0.45, 0.36, 0.25], // pale belly
];

/**
 * AURELIA's (SYLVARA build) colours per material channel (linear): a warm
 * wood-brown coat, white throat, chest, muzzle and rump, darker legs, a fawn
 * belly, a black nose and hooves, and warm pinkish-cream inside the ears.
 */
export const S_COLORS: V3[] = [
  [0.3, 0.115, 0.035], // AURELIA: a rich, warm chestnut-brown coat (the owner's brief)
  [0.035, 0.028, 0.024], // dark hooves
  [0.035, 0.026, 0.022], // black nose
  [0.6, 0.42, 0.36], // warm inner ear
  [0.9, 0.84, 0.68], // cream throat, chest, muzzle, rump and under the tail
  [0.22, 0.085, 0.028], // legs: deeper chestnut
  [0.84, 0.74, 0.54], // cream underside
];

/** AURELIA's colours per material channel (linear): ivory fur, golden hooves, a dark nose, rosy ears */
export const A_COLORS: V3[] = [
  [0.9, 0.8, 0.64], // warm ivory coat
  [0.85, 0.6, 0.22], // golden hooves
  [0.09, 0.075, 0.075], // nose
  [0.85, 0.55, 0.55], // rosy inner ear
  [0.93, 0.9, 0.84], // white ruff, rump, tail
  [0.78, 0.74, 0.67], // legs: ivory
  [0.88, 0.85, 0.8], // belly
];
