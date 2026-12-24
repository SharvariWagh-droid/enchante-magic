/**
 * PYRATHOS's anatomy: an Eastern dragon. Its rest pose lies straight along −z
 * (head at the front, z ≈ +0.5) at height AXIS_Y so the scale shader can wrap
 * rows of scales round it: a long serpent body (a chain of spine bones whose
 * radius swells through the chest and tapers to the tail), a long head with a
 * deep snout, heavy brow ridges, a lower jaw that opens, backswept branching
 * horns, and four short legs with five dark claws each. The mane and whiskers
 * are added on top (Pyrathos.ts).
 */
import type { Prim, V3 } from '../sdfMesh';
import { primKit, type BoneDef } from '../guardian/rig';

export const AXIS_Y = 0.6;
export const SPINE_N = 22;
/** where spine bone i sits (rest pose) */
export const spineZ = (i: number) => -0.32 - i * 0.3;
/** the body's radius along the spine (0 = neck … 1 = tail tip) */
export function spineR(k: number) {
  const neck = 0.19 + 0.08 * Math.min(1, k / 0.12);
  return k < 0.35 ? neck + 0.025 * Math.sin((k / 0.35) * Math.PI) : (0.27 * (1 - (k - 0.35) / 0.65) ** 1.2 + 0.03);
}
/** the spine bone that carries the root (rests on the ground), the legs' bones */
export const ROOT_I = 9;
export const FRONT_I = 3;
export const HIND_I = 12;

/** 0 obsidian scales, 1 black horn-plate (brows, spikes), 2 dark ember (tail plates), 3 dark claws, 4 eye rims, 5 ruby, 6 ivory bone (antlers, claws, teeth) */
export const DRAGON_COLORS: V3[] = [
  [0.045, 0.03, 0.032],
  [0.02, 0.016, 0.018],
  [0.25, 0.05, 0.02],
  [0.03, 0.025, 0.025],
  [0.015, 0.01, 0.01],
  [0.3, 0.03, 0.02],
  [0.62, 0.56, 0.46],
];

export const DRAGON_EYE: V3 = [0.148, AXIS_Y + 0.12, 0.21];
export const DRAGON_LO: V3 = [-0.85, AXIS_Y - 0.85, spineZ(SPINE_N - 1) - 0.35];
export const DRAGON_HI: V3 = [0.85, AXIS_Y + 1.05, 0.9];

const legNames = (p: string) => [`${p}a`, `${p}b`, `${p}c`];

export function dragonBones(): BoneDef[] {
  const defs: BoneDef[] = [];
  for (let i = 0; i < SPINE_N; i++) {
    const parent = i === ROOT_I ? null : i < ROOT_I ? `s${i + 1}` : `s${i - 1}`;
    defs.push({ name: `s${i}`, at: [0, AXIS_Y, spineZ(i)], parent });
  }
  defs.push({ name: 'head', at: [0, AXIS_Y, 0.02], parent: 's0' });
  defs.push({ name: 'jaw', at: [0, AXIS_Y - 0.04, 0.06], parent: 'head' });
  for (const [p, i] of [
    ['f', FRONT_I],
    ['h', HIND_I],
  ] as const) {
    for (const s of [-1, 1] as const) {
      const L = s < 0 ? 'L' : 'R';
      const r = spineR(i / (SPINE_N - 1));
      const z = spineZ(i);
      const [a, b, c] = legNames(p + L);
      defs.push({ name: a, at: [s * r * 0.85, AXIS_Y - r * 0.3, z], parent: `s${i}` });
      defs.push({ name: b, at: [s * (r * 0.85 + 0.1), AXIS_Y - r - 0.18, z + 0.06], parent: a });
      defs.push({ name: c, at: [s * (r * 0.85 + 0.12), AXIS_Y - r - 0.42, z + 0.0], parent: b });
    }
  }
  return defs;
}

export function dragonPrims(B: Record<string, number>): Prim[] {
  const { rc, sph, el, hollow } = primKit(B);
  const Y = AXIS_Y;
  const out: Prim[] = [];
  // ---- the serpent body, bone by bone (soft blends make it one smooth tube)
  for (let i = 0; i < SPINE_N - 1; i++) {
    const k0 = i / (SPINE_N - 1);
    const k1 = (i + 1) / (SPINE_N - 1);
    out.push(rc([0, Y, spineZ(i)], [0, Y, spineZ(i + 1)], spineR(k0), spineR(k1), `s${i}`, 0.06, { breath: i < 8 ? 1 - i / 8 : 0, soft: 0.06 }));
  }
  // the neck joins the head
  out.push(rc([0, Y, spineZ(0)], [0, Y + 0.03, -0.04], spineR(0), 0.17, 's0', 0.08, { soft: 0.08 }));
  // ---- the head: big and wedge-shaped, a heavy skull, deep-set eyes under jutting
  // brow ridges, a long snout ending in a broad nose, a lower jaw full of teeth
  const E = DRAGON_EYE;
  out.push(
    el([0, Y + 0.06, 0.04], [0.19, 0.13, 0.22], [0, 0, 1], 'head', 0.06),
    // jutting brows (black horn-plate), angled down toward the snout: a scowl
    el([0.12, Y + 0.2, 0.15], [0.09, 0.04, 0.19], [0.3, -0.35, 1], 'head', 0.02, { mat: 1 }),
    el([-0.12, Y + 0.2, 0.15], [0.09, 0.04, 0.19], [-0.3, -0.35, 1], 'head', 0.02, { mat: 1 }),
    // spiked brow crests sweeping back over the eyes
    rc([0.13, Y + 0.2, 0.25], [0.2, Y + 0.3, -0.12], 0.035, 0.004, 'head', 0.015, { mat: 1 }),
    rc([-0.13, Y + 0.2, 0.25], [-0.2, Y + 0.3, -0.12], 0.035, 0.004, 'head', 0.015, { mat: 1 }),
    // the snout and the broad nose
    rc([0, Y + 0.05, 0.18], [0, Y + 0.03, 0.68], 0.125, 0.08, 'head', 0.04),
    el([0, Y + 0.1, 0.5], [0.1, 0.05, 0.16], [0, 0.15, 1], 'head', 0.04, { mat: 1 }),
    el([0, Y + 0.07, 0.69], [0.105, 0.065, 0.07], [0, 0, 1], 'head', 0.03),
    sph([0.06, Y + 0.09, 0.72], 0.035, 'head', 0.03),
    sph([-0.06, Y + 0.09, 0.72], 0.035, 'head', 0.03),
    hollow([0.065, Y + 0.095, 0.755], 0.017, 'head', 0.008),
    hollow([-0.065, Y + 0.095, 0.755], 0.017, 'head', 0.008),
    // the upper lip line
    rc([0.1, Y - 0.02, 0.12], [0.075, Y - 0.025, 0.66], 0.03, 0.02, 'head', 0.03),
    rc([-0.1, Y - 0.02, 0.12], [-0.075, Y - 0.025, 0.66], 0.03, 0.02, 'head', 0.03),
    // the lower jaw (it opens to breathe fire)
    rc([0, Y - 0.08, 0.06], [0, Y - 0.07, 0.62], 0.11, 0.065, 'jaw', 0.06),
    // eye sockets: dark rims sunk under the brow
    sph([E[0], E[1], E[2] - 0.006], 0.055, 'head', 0.014, { mat: 4 }),
    sph([-E[0], E[1], E[2] - 0.006], 0.055, 'head', 0.014, { mat: 4 }),
    hollow([E[0], E[1], E[2] + 0.01], 0.045, 'head', 0.01),
    hollow([-E[0], E[1], E[2] + 0.01], 0.045, 'head', 0.01),
  );
  // teeth: a row of ivory points along each side of the mouth, long fangs in front
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = 0.26 + i * 0.06;
      const x = s * (0.085 - i * 0.004);
      const fang = i === 5 ? 1.9 : 1;
      out.push(rc([x, Y - 0.03, z], [x * 0.96, Y - 0.03 - 0.035 * fang, z + 0.008], 0.011 * fang, 0.002, 'head', 0.004, { mat: 6 }));
      out.push(rc([x * 0.9, Y - 0.07, z - 0.02], [x * 0.88, Y - 0.07 + 0.03 * (i === 4 ? 1.7 : 1), z - 0.012], 0.009 * (i === 4 ? 1.6 : 1), 0.002, 'jaw', 0.004, { mat: 6 }));
    }
    // backswept spikes along the cheek and the jaw (black horn)
    for (let i = 0; i < 4; i++) {
      const z = 0.08 - i * 0.07;
      out.push(rc([s * 0.17, Y + 0.02 - i * 0.03, z], [s * (0.34 + i * 0.03), Y - 0.04 - i * 0.05, z - 0.22], 0.03, 0.003, i < 2 ? 'head' : 'jaw', 0.02, { mat: 1 }));
    }
  }
  // ---- antlers: great branching antlers of pale bone, swept up and back
  for (const s of [-1, 1]) {
    const a: V3 = [s * 0.1, Y + 0.18, 0.0];
    const b: V3 = [s * 0.2, Y + 0.48, -0.22];
    const c: V3 = [s * 0.3, Y + 0.78, -0.48];
    const d: V3 = [s * 0.36, Y + 0.98, -0.78];
    out.push(
      rc(a, b, 0.05, 0.038, 'head', 0.025, { mat: 6 }),
      rc(b, c, 0.038, 0.026, 'head', 0.02, { mat: 6 }),
      rc(c, d, 0.026, 0.006, 'head', 0.015, { mat: 6 }),
      // tines: forward and up from the beam
      rc(b, [s * 0.24, Y + 0.7, -0.05], 0.026, 0.005, 'head', 0.015, { mat: 6 }),
      rc(c, [s * 0.38, Y + 0.98, -0.32], 0.02, 0.004, 'head', 0.012, { mat: 6 }),
      rc(c, [s * 0.42, Y + 0.82, -0.62], 0.018, 0.004, 'head', 0.012, { mat: 6 }),
      rc([s * 0.15, Y + 0.33, -0.1], [s * 0.3, Y + 0.4, 0.05], 0.022, 0.004, 'head', 0.012, { mat: 6 }),
    );
  }
  // ---- four short, powerful legs, five dark claws each
  for (const [p, i] of [
    ['f', FRONT_I],
    ['h', HIND_I],
  ] as const) {
    for (const s of [-1, 1] as const) {
      const L = s < 0 ? 'L' : 'R';
      const r = spineR(i / (SPINE_N - 1));
      const z = spineZ(i);
      const A: V3 = [s * r * 0.85, Y - r * 0.3, z];
      const Bp: V3 = [s * (r * 0.85 + 0.1), Y - r - 0.18, z + 0.06];
      const C: V3 = [s * (r * 0.85 + 0.12), Y - r - 0.42, z];
      out.push(
        el([s * r * 0.7, Y - r * 0.35, z], [0.09, 0.12, 0.11], [0, -1, 0], `${p}${L}a`, 0.06, { soft: 0.08 }),
        rc(A, Bp, 0.095, 0.07, `${p}${L}a`, 0.05),
        rc(Bp, C, 0.065, 0.055, `${p}${L}b`, 0.04),
        el([C[0], C[1] - 0.01, C[2] + 0.06], [0.1, 0.045, 0.11], [0, 0, 1], `${p}${L}c`, 0.03),
      );
      // four great hooked talons of pale bone
      for (let c = 0; c < 4; c++) {
        const cx = (c - 1.5) * 0.045;
        const cz = C[2] + 0.13 - Math.abs(c - 1.5) * 0.025;
        const m: V3 = [C[0] + cx * 1.4, C[1] - 0.0, cz + 0.07];
        out.push(
          rc([C[0] + cx, C[1] - 0.01, cz - 0.02], m, 0.024, 0.016, `${p}${L}c`, 0.01, { mat: 6 }),
          rc(m, [C[0] + cx * 1.5, C[1] - 0.09, cz + 0.11], 0.016, 0.002, `${p}${L}c`, 0.006, { mat: 6 }),
        );
      }
    }
  }
  // ---- dorsal spikes: a row of black horn blades down the neck and back, ember-red at the tips
  for (let i = 0; i < 16; i++) {
    const k = i / (SPINE_N - 1);
    const r = spineR(k);
    const z = spineZ(i) + 0.05;
    const h = (0.2 + 0.12 * Math.max(0, 1 - i / 5)) * (1 - i / 22);
    const a: V3 = [0, Y + r * 0.85, z];
    const m: V3 = [0, Y + r + h * 0.6, z - h * 0.45];
    const t: V3 = [0, Y + r + h, z - h * 0.95];
    out.push(rc(a, m, 0.045 * (1 - i / 26), 0.02, `s${i}`, 0.02, { mat: 1 }), rc(m, t, 0.02, 0.002, `s${i}`, 0.008, { mat: 5 }));
  }
  // ---- the tail's end: a flared, flame-like tuft of plates
  const tz = spineZ(SPINE_N - 1);
  out.push(el([0, Y + 0.02, tz - 0.12], [0.02, 0.12, 0.2], [0, 0, 1], `s${SPINE_N - 1}`, 0.04, { mat: 5 }));
  return out;
}

/** mane length (m): a long dark mane behind the head and down the neck, thinning along the back */
export function dragonMane(p: V3): number {
  const [x, y, z] = p;
  const top = (y - AXIS_Y) / Math.max(0.05, Math.hypot(x, y - AXIS_Y));
  if (z > 0.12) return 0;
  // not on the antlers or the cheek spikes: only the skin of the skull and the neck
  if (y > AXIS_Y + 0.34 || Math.abs(x) > 0.3) return 0;
  if (z > -0.05) return top > -0.2 ? 0.1 * Math.min(1, (top + 0.2) / 0.4) : 0; // round the back of the skull
  if (top < 0.15) return 0;
  const along = -z / -spineZ(SPINE_N - 1);
  const fade = along < 0.3 ? 1 : Math.max(0, 1 - (along - 0.3) / 0.6);
  return (0.04 + 0.14 * Math.max(0, 1 - along / 0.22)) * fade * Math.min(1, (top - 0.15) / 0.35);
}

/** beard length (m): a white beard under the chin and down the throat */
export function dragonBeard(p: V3): number {
  const [x, y, z] = p;
  if (z < 0.05 || z > 0.58 || y > AXIS_Y - 0.1) return 0;
  return 0.13 * Math.min(1, (0.58 - z) / 0.2) * Math.max(0, 1 - Math.abs(x) / 0.1);
}
