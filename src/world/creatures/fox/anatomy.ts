/**
 * NIVARA's anatomy: a large, graceful arctic fox (shoulder ≈ 0.9 m before the
 * kingdom scales her up). Body space: metres, +x her left… right, y up (ground 0),
 * z forward (the head at +z). Every primitive belongs to one bone.
 *
 * Fox features: a deep chest under a full ruff, a tucked waist, fine long legs on
 * small oval paws, a wedge head (flat brow, wide cheekbones flaring into white cheek
 * tufts, a long fine muzzle with whisker pads, a dark lip line, a small black nose),
 * big pointed ears (separate geometry), and three great kitsune tails: each slim at
 * the root, swelling full and round, then tapering to a fine pointed tip, rising behind
 * her in a flame-like S and curling at the end; part of the one body, so they join it
 * seamlessly. A thick soft coat over a full, rounded body (never a stick-thin one).
 *
 * Materials: 0 white fur, 1 nose, lips and pads, 2 inner ear, 3 icy silver-blue (tail
 * tips, the backs of the legs), 4 dark rim round the eyes.
 */
import { norm, type Prim, type V3 } from '../sdfMesh';
import { primKit, type BoneDef } from '../guardian/rig';

/**
 * Proportions: a fox's chest hangs at about half its shoulder height. Every
 * height below is written for a taller draft and mapped by FY: the body is
 * lowered 0.18 m and the legs shortened to match (paws stay on the ground).
 */
export const FY = (y: number) => (y <= 0.82 ? y * 0.78 : y - 0.18);
export const P = (p: V3): V3 => [p[0], FY(p[1]), p[2]];

export const TAILS = 3;
export const TAIL_SEG = 5;
export const TAIL_ROOT: V3 = P([0, 0.86, -0.64]);

export const FOX_COLORS: V3[] = [
  [0.88, 0.89, 0.97],
  [0.02, 0.02, 0.03],
  [0.62, 0.5, 0.62],
  [0.74, 0.68, 0.98],
  [0.05, 0.06, 0.08],
];

const legs = (s: -1 | 1) => {
  const L = s < 0 ? 'L' : 'R';
  const x = (v: number) => v * s;
  return [
    { name: `sh${L}`, at: P([x(0.115), 0.82, 0.34]), parent: 'chest' },
    { name: `el${L}`, at: P([x(0.11), 0.52, 0.29]), parent: `sh${L}` },
    { name: `wr${L}`, at: P([x(0.105), 0.15, 0.32]), parent: `el${L}` },
    { name: `pw${L}`, at: P([x(0.105), 0.05, 0.35]), parent: `wr${L}` },
    { name: `hp${L}`, at: P([x(0.12), 0.82, -0.5]), parent: 'root' },
    { name: `kn${L}`, at: P([x(0.125), 0.5, -0.36]), parent: `hp${L}` },
    { name: `hk${L}`, at: P([x(0.115), 0.22, -0.6]), parent: `kn${L}` },
    { name: `hf${L}`, at: P([x(0.115), 0.05, -0.55]), parent: `hk${L}` },
  ];
};

/** the tails at rest: each a chain of TAIL_SEG joints sweeping up and back */
export function tailChain(i: number): V3[] {
  const k = TAILS > 1 ? i / (TAILS - 1) - 0.5 : 0;
  // a kitsune's three great tails: the middle one rising high behind her, the other two
  // leaning out to either side; each leaves her low and back, sweeps up in a flame-like
  // curve, and curls forward at its tip
  const side = k * 1.15;
  const a = Math.abs(k);
  const vary = 1 + 0.05 * Math.sin(i * 2.3 + 0.7) + (k === 0 ? 0.06 : 0);
  const pts: V3[] = [];
  let p: V3 = [TAIL_ROOT[0] + Math.sin(side) * 0.03, TAIL_ROOT[1] + 0.02, TAIL_ROOT[2] - 0.03];
  pts.push(p);
  const UP = [0.35, 0.85, 1.35, 1.5, 1.0];
  const BACK = [1, 0.8, 0.42, 0.04, -0.4];
  const OUT = [0.35, 0.55, 0.55, 0.45, 0.3];
  const LEN = [0.2, 0.28, 0.29, 0.25, 0.18];
  for (let s = 0; s < TAIL_SEG; s++) {
    const d = norm([Math.sin(side) * OUT[s] * 1.6, UP[s] - a * 0.55, -BACK[s] * (1 - a * 0.2)]);
    const len = LEN[s] * vary;
    p = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
    pts.push(p);
  }
  return pts;
}

export function foxBones(): BoneDef[] {
  const defs: BoneDef[] = [
    { name: 'root', at: P([0, 0.84, -0.42]), parent: null },
    { name: 'spine', at: P([0, 0.86, -0.08]), parent: 'root' },
    { name: 'chest', at: P([0, 0.88, 0.24]), parent: 'spine' },
    { name: 'neck', at: P([0, 0.97, 0.42]), parent: 'chest' },
    { name: 'head', at: P([0, 1.19, 0.6]), parent: 'neck' },
    { name: 'earL', at: P([-0.07, 1.3, 0.6]), parent: 'head' },
    { name: 'earR', at: P([0.07, 1.3, 0.6]), parent: 'head' },
    ...legs(-1),
    ...legs(1),
    { name: 'tailBase', at: TAIL_ROOT, parent: 'root' },
  ];
  for (let i = 0; i < TAILS; i++) {
    const c = tailChain(i);
    for (let s = 0; s < TAIL_SEG; s++) defs.push({ name: `t${i}_${s}`, at: c[s], parent: s === 0 ? 'tailBase' : `t${i}_${s - 1}` });
  }
  return defs;
}

export const FOX_EYE: V3 = P([0.05, 1.232, 0.715]);
export const FOX_LO: V3 = [-1.05, -0.03, -1.75];
export const FOX_HI: V3 = [1.05, 2.25, 0.95];
/** her brow (for the frost tracery and the crystals) */
export const FOX_BROW: V3 = P([0, 1.29, 0.73]);

export function foxPrims(B: Record<string, number>): Prim[] {
  const kit = primKit(B);
  // (every point goes through P; leg radii a little fuller than the draft)
  const rc = (a: V3, b: V3, r: number, r2: number, n: string, k?: number, x?: Partial<Prim>) => kit.rc(P(a), P(b), n.length <= 3 && /^(sh|el|wr|pw|hp|kn|hk|hf)/.test(n) ? r * 1.32 : r, n.length <= 3 && /^(sh|el|wr|pw|hp|kn|hk|hf)/.test(n) ? r2 * 1.32 : r2, n, k, x);
  const sph = (a: V3, r: number, n: string, k?: number, x?: Partial<Prim>) => kit.sph(P(a), r, n, k, x);
  const el = (a: V3, rad: V3, dir: V3, n: string, k?: number, x?: Partial<Prim>) => kit.el(P(a), rad, dir, n, k, x);
  const hollow = (a: V3, r: number, n: string, k?: number) => kit.hollow(P(a), r, n, k);
  const out: Prim[] = [
    // ---- torso: deep chest, tucked waist, rounded hips
    el([0, 0.87, 0.22], [0.14, 0.18, 0.23], [0, 0, 1], 'chest', 0.09, { breath: 1, soft: 0.14 }),
    el([0, 0.86, -0.07], [0.12, 0.135, 0.27], [0, 0.05, 1], 'spine', 0.1, { breath: 0.6, soft: 0.15 }),
    el([0, 0.865, -0.44], [0.128, 0.145, 0.18], [0, 0.1, 1], 'root', 0.09, { soft: 0.12 }),
    // ---- neck and the ruff
    rc([0, 0.93, 0.36], [0, 1.13, 0.56], 0.12, 0.078, 'neck', 0.08, { soft: 0.1 }),
    el([0, 0.95, 0.42], [0.118, 0.15, 0.12], [0, 0.55, 0.83], 'neck', 0.08, { soft: 0.1 }),
    // ---- head: flat brow, wide cheekbones, long fine muzzle
    el([0, 1.205, 0.6], [0.098, 0.082, 0.098], [0, 0, 1], 'head', 0.05),
    el([0.064, 1.17, 0.625], [0.056, 0.05, 0.07], [0, -0.3, 1], 'head', 0.045),
    el([-0.064, 1.17, 0.625], [0.056, 0.05, 0.07], [0, -0.3, 1], 'head', 0.045),
    el([0, 1.245, 0.655], [0.072, 0.028, 0.06], [0, 0, 1], 'head', 0.04),
    rc([0, 1.19, 0.67], [0, 1.152, 0.85], 0.052, 0.023, 'head', 0.05),
    rc([0, 1.135, 0.65], [0, 1.128, 0.81], 0.038, 0.016, 'head', 0.035),
    // a black nose at the tip of the muzzle (standing proud of it, so it shows)
    el([0, 1.162, 0.866], [0.031, 0.023, 0.025], [0, 0.3, 1], 'head', 0.008, { mat: 1 }),
    // whisker pads either side of the muzzle, and the dark line of her lips
    sph([0.026, 1.148, 0.79], 0.022, 'head', 0.02),
    sph([-0.026, 1.148, 0.79], 0.022, 'head', 0.02),
    rc([0.044, 1.128, 0.67], [0.02, 1.13, 0.83], 0.008, 0.0055, 'head', 0.006, { mat: 1 }),
    rc([-0.044, 1.128, 0.67], [-0.02, 1.13, 0.83], 0.008, 0.0055, 'head', 0.006, { mat: 1 }),
    // the bridge of the nose, a fine ridge from the brow
    rc([0, 1.235, 0.69], [0, 1.18, 0.82], 0.022, 0.012, 'head', 0.03),
    // dark rims round the eyes (her "eyeliner"), set into shallow sockets
    sph([0.05, 1.232, 0.712], 0.03, 'head', 0.012, { mat: 4 }),
    sph([-0.05, 1.232, 0.712], 0.03, 'head', 0.012, { mat: 4 }),
    hollow([0.05, 1.232, 0.72], 0.024, 'head', 0.01),
    hollow([-0.05, 1.232, 0.72], 0.024, 'head', 0.01),
    // ---- the tail root
    sph([0, 0.86, -0.6], 0.075, 'tailBase', 0.06),
  ];
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const x = (v: number) => v * s;
    out.push(
      // shoulder and upper arm, forearm, pastern, paw
      el([x(0.1), 0.8, 0.31], [0.058, 0.13, 0.085], [0, -1, -0.15], `sh${L}`, 0.07, { soft: 0.1 }),
      rc([x(0.112), 0.74, 0.32], [x(0.11), 0.52, 0.29], 0.05, 0.036, `sh${L}`, 0.05, { soft: 0.07 }),
      rc([x(0.11), 0.52, 0.29], [x(0.105), 0.15, 0.32], 0.031, 0.022, `el${L}`, 0.035, { soft: 0.06 }),
      rc([x(0.105), 0.15, 0.32], [x(0.105), 0.05, 0.35], 0.022, 0.024, `wr${L}`, 0.03, { soft: 0.04, mat: 3 }),
      el([x(0.105), 0.03, 0.37], [0.031, 0.022, 0.044], [0, 0, 1], `pw${L}`, 0.02, { soft: 0.04 }),
      sph([x(0.105), 0.012, 0.36], 0.018, `pw${L}`, 0.01, { mat: 1 }),
      // haunch and thigh, gaskin, hock, paw
      el([x(0.1), 0.74, -0.45], [0.065, 0.15, 0.11], [0, -0.95, 0.3], `hp${L}`, 0.07, { soft: 0.12 }),
      rc([x(0.125), 0.52, -0.38], [x(0.115), 0.22, -0.6], 0.042, 0.024, `kn${L}`, 0.045, { soft: 0.07 }),
      rc([x(0.115), 0.22, -0.6], [x(0.115), 0.05, -0.55], 0.023, 0.024, `hk${L}`, 0.03, { soft: 0.04, mat: 3 }),
      el([x(0.115), 0.03, -0.52], [0.031, 0.022, 0.044], [0, 0, 1], `hf${L}`, 0.02, { soft: 0.04 }),
      sph([x(0.115), 0.012, -0.53], 0.018, `hf${L}`, 0.01, { mat: 1 }),
    );
  }
  // ---- three great tails: slim at the root, swelling full, tapering to a fine lavender tip
  // (radius at each joint: one smooth taper from root to point, the fullest a little past
  // the middle, like a flame or a brush)
  const rad = [0.045, 0.092, 0.122, 0.112, 0.068, 0.01];
  for (let i = 0; i < TAILS; i++) {
    const c = tailChain(i);
    for (let s = 0; s < TAIL_SEG; s++)
      out.push(kit.rc(c[s], c[s + 1], rad[s], rad[s + 1], `t${i}_${s}`, s === 0 ? 0.04 : 0.07, { soft: 0.06, mat: s === TAIL_SEG - 1 ? 3 : 0 }));
  }
  return out;
}

/** fur length (m) by where on the body a point is */
export function foxFur(p: V3): number {
  const [x, y, z] = p;
  if (z < -0.6 && y > 0.57) return 0.055; // tails: long, full, soft fur
  if (z > 0.74) return 0.004; // muzzle
  if (y < 0.1) return 0.006; // paws
  if (y < 0.31) return 0.016; // lower legs
  // a great ruff round her neck and chest, and white tufts flaring from her cheeks
  const ruff = Math.exp(-(((z - 0.42) / 0.15) ** 2) - (((y - 0.78) / 0.15) ** 2));
  const cheek = Math.exp(-(((Math.abs(x) - 0.08) / 0.045) ** 2) - (((y - 0.98) / 0.055) ** 2) - (((z - 0.62) / 0.065) ** 2));
  if (y > 0.92 && z > 0.5) return 0.012 + 0.045 * cheek; // head
  return 0.024 + 0.05 * ruff;
}
