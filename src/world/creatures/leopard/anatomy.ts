/**
 * NIVARA's anatomy as a snow leopard of the high peaks (shoulder ≈ 0.62 m before the
 * kingdom scales it up). Body space: metres, x across, y up (ground 0), z forward (the
 * head at +z). Every primitive belongs to one bone.
 *
 * Snow-leopard features: a long, low, powerful body; a deep chest; heavy shoulders and
 * haunches; thick legs on broad round paws; a round head with a short, broad muzzle, a
 * pink-grey nose, small rounded ears set wide; a lower jaw on its own bone (it opens to
 * roar, baring its fangs); and the famous tail: nearly as long as the body, thick and
 * soft its whole length, carried low and curling up at the end.
 *
 * Materials: 0 smoky-white fur, 1 dark lips and pads, 2 pink (inner ear, mouth),
 * 3 white belly and throat, 4 dark rim round the eyes, 5 pink-grey nose.
 */
import type { Prim, V3 } from '../sdfMesh';
import { primKit, type BoneDef } from '../guardian/rig';

export const TAIL_SEG = 6;
export const TAIL_ROOT: V3 = [0, 0.6, -0.64];

export const LEOPARD_COLORS: V3[] = [
  // white and icy silver (the owner's brief), so its black rosettes stand out
  [0.8, 0.82, 0.86],
  [0.04, 0.035, 0.04],
  [0.5, 0.24, 0.27],
  [0.93, 0.93, 0.96],
  [0.03, 0.03, 0.035],
  [0.4, 0.27, 0.29],
];

/** the tail at rest: low behind it, dipping, then curling up at the end */
export function tailChain(): V3[] {
  const dirs: V3[] = [
    [0, -0.45, -1],
    [0, -0.95, -0.55],
    [0, -0.55, -0.85],
    [0, 0.05, -1],
    [0, 0.6, -0.8],
    [0, 1, -0.3],
  ];
  const lens = [0.17, 0.17, 0.17, 0.16, 0.15, 0.13];
  const pts: V3[] = [TAIL_ROOT];
  let p = TAIL_ROOT;
  dirs.forEach((d, i) => {
    const l = Math.hypot(d[0], d[1], d[2]);
    p = [p[0] + (d[0] / l) * lens[i], p[1] + (d[1] / l) * lens[i], p[2] + (d[2] / l) * lens[i]];
    pts.push(p);
  });
  return pts;
}

const legs = (s: -1 | 1): BoneDef[] => {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  return [
    { name: `sh${L}`, at: [x(0.12), 0.6, 0.32], parent: 'chest' },
    { name: `el${L}`, at: [x(0.125), 0.33, 0.27], parent: `sh${L}` },
    { name: `wr${L}`, at: [x(0.12), 0.09, 0.32], parent: `el${L}` },
    { name: `pw${L}`, at: [x(0.12), 0.04, 0.35], parent: `wr${L}` },
    { name: `hp${L}`, at: [x(0.13), 0.6, -0.48], parent: 'root' },
    { name: `kn${L}`, at: [x(0.14), 0.36, -0.34], parent: `hp${L}` },
    { name: `hk${L}`, at: [x(0.13), 0.16, -0.6], parent: `kn${L}` },
    { name: `hf${L}`, at: [x(0.13), 0.04, -0.54], parent: `hk${L}` },
  ];
};

export function leopardBones(): BoneDef[] {
  const defs: BoneDef[] = [
    { name: 'root', at: [0, 0.6, -0.42], parent: null },
    { name: 'spine', at: [0, 0.6, -0.06], parent: 'root' },
    { name: 'chest', at: [0, 0.62, 0.26], parent: 'spine' },
    { name: 'neck', at: [0, 0.66, 0.44], parent: 'chest' },
    { name: 'head', at: [0, 0.75, 0.64], parent: 'neck' },
    { name: 'jaw', at: [0, 0.715, 0.66], parent: 'head' },
    { name: 'earL', at: [-0.075, 0.835, 0.62], parent: 'head' },
    { name: 'earR', at: [0.075, 0.835, 0.62], parent: 'head' },
    ...legs(-1),
    ...legs(1),
    { name: 'tailBase', at: TAIL_ROOT, parent: 'root' },
  ];
  const c = tailChain();
  for (let s = 0; s < TAIL_SEG; s++) defs.push({ name: `t${s}`, at: c[s], parent: s === 0 ? 'tailBase' : `t${s - 1}` });
  return defs;
}

export const LEOPARD_EYE: V3 = [0.047, 0.775, 0.742];
/** where the fangs sit (upper canines, either side of the front of the muzzle) */
export const FANG_UP: V3 = [0.026, 0.7, 0.805];
export const FANG_LO: V3 = [0.022, 0.688, 0.795];
/** the mouth (for its open interior and the ice it throws) */
export const MOUTH: V3 = [0, 0.69, 0.8];
export const LEOPARD_LO: V3 = [-0.55, -0.03, -1.62];
export const LEOPARD_HI: V3 = [0.55, 1.0, 0.95];

export function leopardPrims(B: Record<string, number>): Prim[] {
  const { rc, sph, el, hollow } = primKit(B);
  const out: Prim[] = [
    // ---- torso: a deep chest, a long supple back, heavy haunches
    el([0, 0.6, 0.24], [0.15, 0.19, 0.24], [0, 0, 1], 'chest', 0.09, { breath: 1, soft: 0.14 }),
    el([0, 0.57, -0.08], [0.13, 0.155, 0.28], [0, 0.03, 1], 'spine', 0.1, { breath: 0.6, soft: 0.15 }),
    el([0, 0.6, -0.44], [0.14, 0.165, 0.19], [0, 0.08, 1], 'root', 0.09, { soft: 0.12 }),
    // the white belly and throat (a pale underside the length of it)
    el([0, 0.47, 0.06], [0.1, 0.07, 0.34], [0, 0, 1], 'spine', 0.08, { mat: 3, soft: 0.14 }),
    // ---- neck: thick, muscled
    rc([0, 0.63, 0.36], [0, 0.72, 0.58], 0.12, 0.09, 'neck', 0.08, { soft: 0.1 }),
    el([0, 0.62, 0.44], [0.085, 0.08, 0.1], [0, 0.4, 0.9], 'neck', 0.07, { mat: 3, soft: 0.1 }),
    // ---- head: round skull, broad cheeks, a short broad muzzle
    el([0, 0.765, 0.645], [0.105, 0.09, 0.098], [0, 0, 1], 'head', 0.05),
    el([0.062, 0.725, 0.69], [0.062, 0.055, 0.065], [0, -0.2, 1], 'head', 0.045),
    el([-0.062, 0.725, 0.69], [0.062, 0.055, 0.065], [0, -0.2, 1], 'head', 0.045),
    el([0, 0.8, 0.71], [0.07, 0.03, 0.06], [0, 0.2, 1], 'head', 0.04),
    el([0, 0.728, 0.77], [0.05, 0.036, 0.042], [0, -0.15, 1], 'head', 0.035),
    // whisker pads, either side of the muzzle (white)
    el([0.022, 0.708, 0.795], [0.022, 0.018, 0.019], [0, 0, 1], 'head', 0.012, { mat: 3 }),
    el([-0.022, 0.708, 0.795], [0.022, 0.018, 0.019], [0, 0, 1], 'head', 0.012, { mat: 3 }),
    // the nose: a broad pink-grey pad on the bridge's end
    el([0, 0.744, 0.812], [0.019, 0.01, 0.01], [0, 0.5, 1], 'head', 0.003, { mat: 5 }),
    rc([0, 0.785, 0.73], [0, 0.75, 0.81], 0.026, 0.018, 'head', 0.03),
    // the dark line of the lips
    rc([0.045, 0.693, 0.74], [0.012, 0.69, 0.81], 0.007, 0.005, 'head', 0.005, { mat: 1 }),
    rc([-0.045, 0.693, 0.74], [-0.012, 0.69, 0.81], 0.007, 0.005, 'head', 0.005, { mat: 1 }),
    // ---- the lower jaw and chin (its own bone: it opens to roar)
    el([0, 0.675, 0.74], [0.05, 0.026, 0.065], [0, -0.1, 1], 'jaw', 0.012, { mat: 3, soft: 0.02 }),
    // ---- a heavy brow over each eye, angled down toward the nose: a hunter's glare
    rc([0.022, 0.79, 0.77], [0.075, 0.808, 0.722], 0.012, 0.014, 'head', 0.02),
    rc([-0.022, 0.79, 0.77], [-0.075, 0.808, 0.722], 0.012, 0.014, 'head', 0.02),
    // ---- dark rims round the eyes, set into sockets
    el([0.047, 0.775, 0.738], [0.026, 0.018, 0.02], [0, 0, 1], 'head', 0.01, { mat: 4 }),
    el([-0.047, 0.775, 0.738], [0.026, 0.018, 0.02], [0, 0, 1], 'head', 0.01, { mat: 4 }),
    hollow([0.047, 0.775, 0.746], 0.017, 'head', 0.008),
    hollow([-0.047, 0.775, 0.746], 0.017, 'head', 0.008),
    // ---- small rounded ears, set wide, pink inside
    el([0.078, 0.855, 0.615], [0.036, 0.036, 0.013], [0, 0.15, 1], 'earR', 0.02),
    el([-0.078, 0.855, 0.615], [0.036, 0.036, 0.013], [0, 0.15, 1], 'earL', 0.02),
    el([0.078, 0.853, 0.627], [0.022, 0.022, 0.006], [0, 0.15, 1], 'earR', 0.006, { mat: 2 }),
    el([-0.078, 0.853, 0.627], [0.022, 0.022, 0.006], [0, 0.15, 1], 'earL', 0.006, { mat: 2 }),
    // ---- the tail root
    sph([0, 0.6, -0.6], 0.08, 'tailBase', 0.06),
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    out.push(
      // heavy shoulder, forearm, wrist, a broad round paw
      el([x(0.11), 0.56, 0.31], [0.07, 0.15, 0.1], [0, -1, -0.1], `sh${L}`, 0.07, { soft: 0.1 }),
      rc([x(0.125), 0.45, 0.3], [x(0.125), 0.33, 0.27], 0.062, 0.05, `sh${L}`, 0.05, { soft: 0.07 }),
      rc([x(0.125), 0.33, 0.27], [x(0.12), 0.09, 0.32], 0.05, 0.04, `el${L}`, 0.04, { soft: 0.06 }),
      rc([x(0.12), 0.09, 0.32], [x(0.12), 0.045, 0.35], 0.04, 0.042, `wr${L}`, 0.03, { soft: 0.04 }),
      el([x(0.12), 0.035, 0.37], [0.052, 0.035, 0.062], [0, 0, 1], `pw${L}`, 0.025, { soft: 0.04 }),
      sph([x(0.12), 0.012, 0.37], 0.022, `pw${L}`, 0.01, { mat: 1 }),
      // haunch and thigh, gaskin, hock, paw
      el([x(0.11), 0.54, -0.45], [0.08, 0.18, 0.14], [0, -0.95, 0.3], `hp${L}`, 0.07, { soft: 0.12 }),
      rc([x(0.14), 0.38, -0.36], [x(0.13), 0.16, -0.6], 0.06, 0.036, `kn${L}`, 0.045, { soft: 0.07 }),
      rc([x(0.13), 0.16, -0.6], [x(0.13), 0.045, -0.55], 0.036, 0.04, `hk${L}`, 0.03, { soft: 0.04 }),
      el([x(0.13), 0.035, -0.52], [0.05, 0.034, 0.06], [0, 0, 1], `hf${L}`, 0.025, { soft: 0.04 }),
      sph([x(0.13), 0.012, -0.52], 0.021, `hf${L}`, 0.01, { mat: 1 }),
    );
  }
  // ---- the great tail: thick and soft its whole length, a rounded end
  const c = tailChain();
  const rad = [0.075, 0.072, 0.07, 0.068, 0.067, 0.066, 0.064];
  for (let s = 0; s < TAIL_SEG; s++) out.push(rc(c[s], c[s + 1], rad[s], rad[s + 1], `t${s}`, s === 0 ? 0.05 : 0.06, { soft: 0.06 }));
  return out;
}

/** fur length (m) by where on the body a point is */
export function leopardFur(p: V3): number {
  // a sleek, short coat lying flat over the muscle (a real big cat, not a plush toy);
  // only the great tail stays thick
  const [, y, z] = p;
  if (z < -0.62 && y > 0.12) return 0.03; // the tail
  if (z > 0.76 && y < 0.8) return 0.002; // muzzle and nose
  if (y < 0.07) return 0.003; // paws
  if (y < 0.3) return 0.005; // lower legs
  if (z > 0.55 && y > 0.66) return 0.005; // head
  if (y < 0.48) return 0.014; // its belly
  return 0.009;
}

/** a hash-jittered 3D grid: the distance to the nearest feature point, in cells */
function cellDist(p: V3, cell: number): number {
  const q = [p[0] / cell, p[1] / cell, p[2] / cell];
  const i = q.map(Math.floor);
  let best = 9;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const k = [i[0] + a, i[1] + b, i[2] + c];
        const h = (n: number) => {
          const s = Math.sin(k[0] * 127.1 + k[1] * 311.7 + k[2] * 74.7 + n * 19.19) * 43758.5453;
          return s - Math.floor(s);
        };
        const d = Math.hypot(k[0] + 0.15 + 0.7 * h(1) - q[0], k[1] + 0.15 + 0.7 * h(2) - q[1], k[2] + 0.15 + 0.7 * h(3) - q[2]);
        if (d < best) best = d;
      }
  return best;
}

/**
 * How dark the coat is here (0 … 1): a snow leopard's markings, painted from the body's
 * own rest shape. Large open rosettes (broken rings) over the back and flanks, solid
 * spots on the head, neck and legs, broad dark rings along the tail and a dark tail
 * tip; the belly and throat stay clear and white.
 */
export function leopardMarks(p: V3): number {
  const [x, y, z] = p;
  const tail = z < -0.64 && y > 0.12;
  if (tail) {
    // rings along the tail, wider toward its end, and a dark tip
    const c = tailChain();
    const u = Math.min(1, Math.max(0, (-z - 0.64) / 0.7)) + Math.max(0, y - 0.45) * 0.6;
    const ring = Math.max(0, Math.sin(u * 22) - 0.35) * 1.4;
    const tip = y > c[TAIL_SEG - 1][1] - 0.02 && z < c[TAIL_SEG - 1][2] + 0.08 ? 1 : 0;
    return Math.min(1, Math.max(ring * (0.5 + 0.5 * u), tip));
  }
  if (y < 0.47 && Math.abs(x) < 0.1 && z > -0.4 && z < 0.5) return 0; // belly
  // the dark tear lines of a big cat's face: from the inner corner of each eye down
  // beside the nose to the lips (they make its stare fierce)
  if (z > 0.7 && y > 0.69 && y < 0.79) {
    const ax = Math.abs(x);
    const want = 0.03 + (0.775 - y) * 0.35;
    const dz = 0.765 + (0.775 - y) * 0.4;
    if (Math.abs(ax - want) < 0.006 && Math.abs(z - dz) < 0.04) return 1;
  }
  if (z > 0.76) return 0; // muzzle
  const head = z > 0.55 && y > 0.66;
  const leg = y < 0.36;
  if (head || leg) {
    // small solid spots
    const d = cellDist(p, head ? 0.03 : 0.045);
    return d < 0.32 ? 1 : d < 0.4 ? (0.4 - d) / 0.08 : 0;
  }
  // rosettes: a ring round each feature point, broken in places
  const cell = 0.1;
  const d = cellDist(p, cell);
  // (bold rings: they must read from across the kingdom, through the snow and the frost)
  const ring = 1 - Math.min(1, Math.abs(d - 0.34) / 0.16);
  const gap = cellDist([p[0] + 3.1, p[1], p[2]], 0.028) > 0.42 ? 0 : 1;
  return Math.max(0, ring) * (0.55 + 0.45 * gap);
}
