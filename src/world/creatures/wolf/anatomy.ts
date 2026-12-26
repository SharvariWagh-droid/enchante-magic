/**
 * KERAVYN's anatomy: a big, powerful storm wolf (withers ≈ 0.96 m before the
 * kingdom scales it up). Body space: metres, x to its left… right, y up (the paws
 * stand on y = 0), z forward (the nose at +z). Every primitive belongs to one bone.
 *
 * A wolf, not a fox or a dog: a deep, narrow chest under a heavy ruff, a tucked
 * waist, long strong legs on big paws, a broad skull with wide cheekbones, a long
 * straight muzzle, eyes set forward under a brow, and a long bushy tail. The lower
 * jaw is its own small body (jawPrims) hinged under the ear, so the mouth really
 * opens to snarl and to howl: the palate and the floor of the mouth are dark, the
 * lips black.
 *
 * Colours are applied in two steps: the primitives give the material channels
 * (WOLF_COLORS; the coat channel is white), then wolfCoat() paints the coat
 * pattern over every vertex by where it sits: a storm-charcoal saddle, mask and
 * crown, slate-blue flanks streaked like rain clouds, a silver ruff framing the
 * face, silver chest, throat, cheeks and belly (a grey storm wolf, dark and
 * heavy, so the lightning in it shows; never a white plush).
 */
import { norm, type Prim, type V3 } from '../sdfMesh';
import { primKit, type BoneDef } from '../guardian/rig';

/** 0 coat (white: the pattern is painted over it), 1 nose and pads, 2 lips, 3 mouth, 4 eye rims, 5 tongue */
export const WOLF_COLORS: V3[] = [
  [1, 1, 1],
  [0.012, 0.013, 0.018],
  [0.01, 0.011, 0.016],
  [0.17, 0.03, 0.04],
  [0.006, 0.007, 0.012],
  [0.2, 0.035, 0.05],
];
export const MAT = { coat: 0, nose: 1, lip: 2, mouth: 3, rim: 4, tongue: 5 } as const;

export const TAIL_N = 6;
/** the tail at rest: back and a little down from the croup, the tip lifting */
export function tailPoint(i: number): V3 {
  const k = i / TAIL_N;
  return [0, 0.81 - 0.25 * k + 0.2 * k * k, -0.575 - 0.64 * k];
}

export const WOLF_EYE: V3 = [0.05, 1.143, 0.842];
/** the jaw's hinge (under the ear, behind the cheek) */
export const JAW_AT: V3 = [0, 1.06, 0.745];
export const EAR_AT: V3 = [0.066, 1.2, 0.715];
export const WOLF_LO: V3 = [-0.4, -0.03, -1.34];
export const WOLF_HI: V3 = [0.4, 1.3, 1.1];
export const JAW_LO: V3 = [-0.08, 0.96, 0.7];
export const JAW_HI: V3 = [0.08, 1.1, 1.03];
/** the nose tip (for the howl's bolt) */
export const NOSE: V3 = [0, 1.1, 1.045];

export interface LegDef {
  /** the four joints of the leg, top to paw */
  joints: [string, string, string, string];
  front: boolean;
  side: -1 | 1;
}
export const LEGS: LegDef[] = [
  { joints: ['shL', 'elL', 'wrL', 'pwL'], front: true, side: -1 },
  { joints: ['shR', 'elR', 'wrR', 'pwR'], front: true, side: 1 },
  { joints: ['hpL', 'knL', 'hkL', 'hfL'], front: false, side: -1 },
  { joints: ['hpR', 'knR', 'hkR', 'hfR'], front: false, side: 1 },
];

export function wolfBones(): BoneDef[] {
  const defs: BoneDef[] = [
    { name: 'root', at: [0, 0.8, -0.38], parent: null },
    { name: 'spine', at: [0, 0.83, -0.04], parent: 'root' },
    { name: 'chest', at: [0, 0.86, 0.28], parent: 'spine' },
    { name: 'neck', at: [0, 0.93, 0.5], parent: 'chest' },
    { name: 'head', at: [0, 1.1, 0.7], parent: 'neck' },
    { name: 'jaw', at: JAW_AT, parent: 'head' },
    { name: 'earL', at: [-EAR_AT[0], EAR_AT[1], EAR_AT[2]], parent: 'head' },
    { name: 'earR', at: EAR_AT, parent: 'head' },
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    defs.push(
      { name: `sh${L}`, at: [x(0.12), 0.78, 0.37], parent: 'chest' },
      { name: `el${L}`, at: [x(0.125), 0.5, 0.285], parent: `sh${L}` },
      { name: `wr${L}`, at: [x(0.118), 0.155, 0.338], parent: `el${L}` },
      { name: `pw${L}`, at: [x(0.118), 0.05, 0.37], parent: `wr${L}` },
      { name: `hp${L}`, at: [x(0.13), 0.78, -0.43], parent: 'root' },
      { name: `kn${L}`, at: [x(0.145), 0.49, -0.3], parent: `hp${L}` },
      { name: `hk${L}`, at: [x(0.132), 0.215, -0.565], parent: `kn${L}` },
      { name: `hf${L}`, at: [x(0.13), 0.05, -0.5], parent: `hk${L}` },
    );
  }
  for (let i = 0; i < TAIL_N; i++) defs.push({ name: `tail${i}`, at: tailPoint(i), parent: i === 0 ? 'root' : `tail${i - 1}` });
  return defs;
}

export function wolfPrims(B: Record<string, number>): Prim[] {
  const { rc, sph, el, hollow } = primKit(B);
  const E = WOLF_EYE;
  const out: Prim[] = [
    // ---- the torso: deep chest and brisket, withers, a tucked waist, strong hips
    el([0, 0.745, 0.3], [0.138, 0.24, 0.25], [0, 0, 1], 'chest', 0.1, { breath: 1, soft: 0.15 }),
    el([0, 0.89, 0.22], [0.118, 0.09, 0.2], [0, 0.1, 1], 'chest', 0.09, { soft: 0.14 }),
    el([0, 0.71, 0.47], [0.12, 0.17, 0.1], [0, 0.25, 1], 'chest', 0.08, { breath: 0.6, soft: 0.12 }),
    el([0, 0.775, -0.06], [0.11, 0.145, 0.3], [0, 0.06, 1], 'spine', 0.11, { breath: 0.6, soft: 0.16 }),
    el([0, 0.86, -0.13], [0.11, 0.07, 0.25], [0, 0, 1], 'spine', 0.08, { soft: 0.14 }),
    el([0, 0.79, -0.43], [0.125, 0.155, 0.19], [0, 0.1, 1], 'root', 0.1, { soft: 0.13 }),
    el([0, 0.86, -0.46], [0.11, 0.07, 0.14], [0, -0.1, 1], 'root', 0.07, { soft: 0.12 }),
    // ---- the neck and the heavy ruff round it
    rc([0, 0.88, 0.44], [0, 1.07, 0.665], 0.15, 0.093, 'neck', 0.09, { soft: 0.13 }),
    el([0, 0.94, 0.5], [0.15, 0.185, 0.15], [0, 0.6, 0.8], 'neck', 0.1, { soft: 0.13 }),
    el([0, 0.9, 0.585], [0.12, 0.16, 0.1], [0, 0.8, 0.6], 'neck', 0.08, { soft: 0.12 }),
    // ---- the head: a broad skull, wide cheekbones, a brow over forward-set eyes
    el([0, 1.135, 0.735], [0.088, 0.076, 0.105], [0, 0.05, 1], 'head', 0.05),
    el([0.062, 1.097, 0.775], [0.05, 0.048, 0.068], [0, -0.1, 1], 'head', 0.045),
    el([-0.062, 1.097, 0.775], [0.05, 0.048, 0.068], [0, -0.1, 1], 'head', 0.045),
    el([0, 1.166, 0.815], [0.07, 0.027, 0.05], [0, 0.35, 1], 'head', 0.035),
    el([0.042, 1.168, 0.83], [0.03, 0.018, 0.034], [0.3, 0.2, 1], 'head', 0.02),
    el([-0.042, 1.168, 0.83], [0.03, 0.018, 0.034], [-0.3, 0.2, 1], 'head', 0.02),
    // the throat under the jaw, so the head sits on the neck without a waist
    el([0, 1.025, 0.705], [0.072, 0.058, 0.075], [0, -0.3, 1], 'head', 0.05),
    // ---- the long, straight muzzle: its top, the fuller lips at its sides, the nose
    rc([0, 1.117, 0.84], [0, 1.09, 1.0], 0.05, 0.031, 'head', 0.035),
    rc([0.03, 1.075, 0.835], [0.02, 1.068, 0.99], 0.036, 0.023, 'head', 0.03),
    rc([-0.03, 1.075, 0.835], [-0.02, 1.068, 0.99], 0.036, 0.023, 'head', 0.03),
    el([0, 1.103, 1.02], [0.027, 0.021, 0.021], [0, 0.2, 1], 'head', 0.012, { mat: MAT.nose }),
    hollow([0.011, 1.098, 1.04], 0.006, 'head', 0.004),
    hollow([-0.011, 1.098, 1.04], 0.006, 'head', 0.004),
    // the palate (dark: it shows when the jaw drops) and the black lip line at its sides
    rc([0, 1.058, 0.8], [0, 1.06, 0.97], 0.024, 0.017, 'head', 0.012, { mat: MAT.mouth }),
    rc([0.04, 1.049, 0.81], [0.021, 1.05, 0.985], 0.012, 0.009, 'head', 0.012, { mat: MAT.lip }),
    rc([-0.04, 1.049, 0.81], [-0.021, 1.05, 0.985], 0.012, 0.009, 'head', 0.012, { mat: MAT.lip }),
    // eye sockets: dark rims sunk under the brow
    sph([E[0], E[1], E[2] - 0.004], 0.024, 'head', 0.012, { mat: MAT.rim }),
    sph([-E[0], E[1], E[2] - 0.004], 0.024, 'head', 0.012, { mat: MAT.rim }),
    hollow([E[0], E[1], E[2] + 0.004], 0.017, 'head', 0.01),
    hollow([-E[0], E[1], E[2] + 0.004], 0.017, 'head', 0.01),
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    out.push(
      // ---- foreleg: shoulder blade and upper arm, the point of the elbow, a strong
      // forearm, the wrist, the pastern, a big paw with four toes and a dark pad
      el([x(0.105), 0.78, 0.33], [0.066, 0.17, 0.11], [0, -1, -0.25], `sh${L}`, 0.08, { soft: 0.13 }),
      rc([x(0.12), 0.7, 0.36], [x(0.125), 0.5, 0.285], 0.068, 0.052, `sh${L}`, 0.06, { soft: 0.09 }),
      sph([x(0.125), 0.5, 0.255], 0.046, `el${L}`, 0.04, { soft: 0.07 }),
      rc([x(0.125), 0.5, 0.295], [x(0.118), 0.16, 0.335], 0.048, 0.033, `el${L}`, 0.04, { soft: 0.07 }),
      sph([x(0.118), 0.155, 0.338], 0.034, `wr${L}`, 0.03, { soft: 0.05 }),
      rc([x(0.118), 0.155, 0.338], [x(0.118), 0.065, 0.37], 0.031, 0.03, `wr${L}`, 0.03, { soft: 0.05 }),
      el([x(0.118), 0.036, 0.392], [0.05, 0.036, 0.064], [0, 0, 1], `pw${L}`, 0.025, { soft: 0.05 }),
      el([x(0.118), 0.012, 0.385], [0.032, 0.012, 0.035], [0, 0, 1], `pw${L}`, 0.01, { soft: 0.03, mat: MAT.nose }),
      // ---- hind leg: the haunch, the thigh to the stifle, the gaskin, the point of
      // the hock, the long metatarsus, the hind paw
      el([x(0.1), 0.72, -0.43], [0.08, 0.18, 0.14], [0, -0.95, 0.3], `hp${L}`, 0.08, { soft: 0.14 }),
      rc([x(0.13), 0.62, -0.38], [x(0.145), 0.48, -0.3], 0.075, 0.058, `hp${L}`, 0.06, { soft: 0.1 }),
      rc([x(0.145), 0.49, -0.3], [x(0.132), 0.215, -0.565], 0.056, 0.034, `kn${L}`, 0.045, { soft: 0.08 }),
      sph([x(0.132), 0.225, -0.59], 0.03, `hk${L}`, 0.025, { soft: 0.05 }),
      rc([x(0.132), 0.215, -0.565], [x(0.13), 0.065, -0.505], 0.031, 0.029, `hk${L}`, 0.03, { soft: 0.05 }),
      el([x(0.13), 0.034, -0.482], [0.046, 0.034, 0.06], [0, 0, 1], `hf${L}`, 0.025, { soft: 0.05 }),
      el([x(0.13), 0.011, -0.488], [0.03, 0.011, 0.032], [0, 0, 1], `hf${L}`, 0.01, { soft: 0.03, mat: MAT.nose }),
    );
    for (let i = 0; i < 4; i++) {
      const c = i - 1.5;
      out.push(
        sph([x(0.118) + c * 0.024, 0.026, 0.435 - Math.abs(c) * 0.014], 0.019, `pw${L}`, 0.012, { soft: 0.03 }),
        sph([x(0.13) + c * 0.022, 0.025, -0.437 - Math.abs(c) * 0.013], 0.017, `hf${L}`, 0.012, { soft: 0.03 }),
      );
    }
  }
  // ---- the tail: thick at the root, fullest along its middle, tapering to the tip
  const tr = [0.05, 0.058, 0.064, 0.062, 0.054, 0.042];
  for (let i = 0; i < TAIL_N; i++) {
    const a = tailPoint(i);
    const b = tailPoint(i + 1);
    out.push(rc(a, b, tr[i], tr[Math.min(TAIL_N - 1, i + 1)] * (i === TAIL_N - 1 ? 0.6 : 1), `tail${i}`, 0.04, { soft: 0.06 }));
  }
  return out;
}

/** the lower jaw: its own small body, all on the jaw bone (its top, the floor of the mouth, is dark; a tongue lies in it) */
export function jawPrims(B: Record<string, number>): Prim[] {
  const { rc, sph, el } = primKit(B);
  return [
    rc([0, 1.042, 0.77], [0, 1.03, 0.98], 0.03, 0.017, 'jaw', 0.028),
    sph([0, 1.024, 0.958], 0.02, 'jaw', 0.018),
    el([0, 1.038, 0.79], [0.041, 0.031, 0.06], [0, 0, 1], 'jaw', 0.028),
    rc([0.028, 1.043, 0.8], [0.016, 1.042, 0.97], 0.008, 0.006, 'jaw', 0.008, { mat: MAT.lip }),
    rc([-0.028, 1.043, 0.8], [-0.016, 1.042, 0.97], 0.008, 0.006, 'jaw', 0.008, { mat: MAT.lip }),
    rc([0, 1.05, 0.8], [0, 1.046, 0.95], 0.019, 0.012, 'jaw', 0.01, { mat: MAT.mouth }),
    el([0, 1.049, 0.87], [0.017, 0.007, 0.06], [0, 0.04, 1], 'jaw', 0.008, { mat: MAT.tongue }),
  ];
}

// ------------------------------------------------------------------ the coat

const STORM: V3 = [0.016, 0.017, 0.022]; // charcoal
const SLATE: V3 = [0.075, 0.077, 0.085]; // charcoal grey (silver-tipped by its fur)
const SILVER: V3 = [0.5, 0.52, 0.57]; // silver-grey

const fract = (x: number) => x - Math.floor(x);
const hash3 = (x: number, y: number, z: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
/** smooth value noise in [0, 1] */
export function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fy = y - iy;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const h = (i: number, j: number, k: number) => hash3(ix + i, iy + j, iz + k);
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy),
    l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}
const ss = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** how white the coat is at p (0 storm-blue … 1 white) */
export function whiteness(p: V3): number {
  const [x, y, z] = p;
  const ax = Math.abs(x);
  // ragged edges: the white breaks into the blue in streaks along the fur
  const n = vnoise(x * 18, y * 7, z * 18) - 0.5;
  let w = 0;
  // the belly and the underside of the chest
  w = Math.max(w, ss(0.08, -0.04, y - (z > 0.15 ? 0.6 : 0.665) - n * 0.05));
  // the white bib: brisket, chest front and throat, up to the jaw
  const bib = ((x / 0.13) ** 2 + ((y - 0.83) / 0.3) ** 2 + ((z - 0.56) / 0.17) ** 2) ** 0.5;
  w = Math.max(w, ss(1.15, 0.7, bib + n * 0.35));
  if (y > 0.82 && y < 1.08 && z > 0.42 && z < 0.82) w = Math.max(w, ss(-0.01, 0.06, z - (y - 0.4) + n * 0.05) * ss(1.09, 1.03, y));
  // the ruff: silver-grey on the sides of the neck, framing the dark mask (darker over the nape)
  const ruff = Math.exp(-(((z - 0.52) / 0.15) ** 2) - (((y - 0.95) / 0.14) ** 2));
  w = Math.max(w, 0.62 * ruff * ss(0.03, 0.12, ax) * (0.8 + n * 0.8));
  // the head: white cheeks, lower muzzle and chin; a storm-blue mask over the brow and eyes
  if (z > 0.62) {
    const cheek = ss(1.115, 1.075, y + n * 0.03) * ss(0.02, 0.055, ax);
    const lowMuzzle = ss(1.085, 1.06, y) * ss(0.83, 0.88, z);
    w = Math.max(w, cheek, lowMuzzle, ss(1.06, 1.03, y));
  }
  // the backs of the forelegs (feathering) and the inside of the legs, paler
  if (y < 0.62 && z > 0.15) w = Math.max(w, 0.55 * ss(0.0, -0.035, z - (0.28 + (0.62 - y) * 0.1)) * ss(0.62, 0.45, y));
  if (y < 0.6 && ax < 0.115) w = Math.max(w, 0.45 * ss(0.115, 0.09, ax));
  // the inner thighs
  if (z < -0.25 && y < 0.7 && y > 0.3) w = Math.max(w, 0.6 * ss(0.11, 0.075, ax));
  // the tail: pale beneath, a white-tipped brush
  if (z < -0.6) {
    const k = Math.min(1, (-0.6 - z) / 0.64);
    const axis = 0.81 - 0.25 * k + 0.2 * k * k;
    w = Math.max(w, ss(0.0, -0.05, y - axis + n * 0.04) * 0.8, ss(-1.08, -1.24, z));
  }
  return Math.min(1, Math.max(0, w));
}

/** the coat's colour at p (linear): a storm-charcoal saddle, slate-blue flanks in streaks, silver below, in front and in the ruff */
export function wolfCoat(p: V3): V3 {
  const [x, y, z] = p;
  const w = whiteness(p);
  // slate where the light falls on the flanks and shoulders, in streaks like rain clouds
  const streak = vnoise(x * 9, y * 26, z * 9);
  const flank = ss(0.06, 0.15, Math.abs(x)) * ss(0.98, 0.78, y) + ss(1.1, 1.2, y) * ss(0.6, 0.8, z) * 0.5;
  const blue = Math.min(1, 0.2 + 0.6 * flank + 0.5 * (streak - 0.4));
  const dark = mix3(STORM, SLATE, Math.max(0, blue));
  return mix3(dark, SILVER, w);
}

/** fur length (m) by where on the body a point is */
export function wolfFur(p: V3): number {
  const [x, y, z] = p;
  const ax = Math.abs(x);
  if (z > 0.86 && y > 0.98) return 0.004; // the muzzle
  if (z > 0.79 && y > 1.03 && y < 1.075) return 0; // the lips
  if (y < 0.07) return 0.006; // paws
  if (y < 0.2) return 0.01; // pasterns
  if (z < -0.6 && y > 0.4) {
    // the tail: a full brush
    const k = Math.min(1, (-0.6 - z) / 0.64);
    return 0.04 + 0.04 * Math.sin(Math.min(1, k * 1.2) * Math.PI * 0.85);
  }
  if (y < 0.45) return 0.01 + (ax < 0.1 ? 0 : 0.004); // lower legs
  // the ruff: long round the neck and over the shoulders
  const ruff = Math.exp(-(((z - 0.5) / 0.17) ** 2) - (((y - 0.9) / 0.17) ** 2));
  if (z > 0.66 && y > 1.0) {
    // the head: short on the brow, a fuller ruff of fur on the cheeks
    const cheek = Math.exp(-(((ax - 0.08) / 0.04) ** 2) - (((y - 1.08) / 0.045) ** 2) - (((z - 0.74) / 0.06) ** 2));
    return 0.012 + 0.035 * cheek;
  }
  return 0.014 + 0.045 * ruff + 0.008 * ss(0.8, 0.95, y);
}

/** the direction fur lies at p (unit, body space): back along the body, down the legs, out on the cheeks */
export function wolfComb(p: V3): V3 {
  const [x, y, z] = p;
  if (z < -0.6 && y > 0.4) return norm([0, -0.15, -1]);
  if (y < 0.5) return norm([0, -1, -0.15]);
  if (z > 0.66 && y > 1.0) return norm([Math.sign(x) * 0.8, -0.35, -0.6]);
  return norm([Math.sign(x) * 0.15, -0.45, -1]);
}
