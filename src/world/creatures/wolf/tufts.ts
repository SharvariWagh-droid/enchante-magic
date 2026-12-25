/**
 * Locks of fur: the long fur that gives KERAVYN its heavy, wild silhouette (the
 * ruff, the cheek tufts, the hackles along the spine, the feathering behind the
 * legs, the full brush of the tail). Each lock is grown from a root on the body's
 * surface (found with the same distance field the body was meshed from) out along
 * the surface normal, then combed back the way the fur lies and bent by gravity,
 * kept off the body; it is drawn as two crossed ribbons tapering to a point, and
 * the ribbons carry UVs so a strand texture breaks each lock into hairs (soft
 * fur, not icicle spikes). Every lock follows the bones its root follows, and all
 * of them are ONE skinned mesh (a single draw call).
 */
import * as THREE from 'three';
import { rng } from '../../Kingdom';
import { norm, type BodyField, type V3 } from '../sdfMesh';
import { wolfCoat } from './anatomy';

export interface TuftRegion {
  /** locks at full density */
  n: number;
  /** a point near the body where a lock grows (it is moved onto the surface) */
  at: (r: () => number) => V3;
  /** length range (m) */
  len: [number, number];
  /** the way the fur lies there (unit) */
  comb: (p: V3) => V3;
  /** how much it first stands out from the skin (0 … 1) */
  lift: number;
  /** half-width at the root (m) */
  width: number;
  /** pull of gravity along the lock */
  droop: number;
  /** only grow where this is true (optional) */
  keep?: (p: V3) => boolean;
}

const SEG = 4;

/** the bone weights at p, the way the body's own skin is weighted (closest primitives, top four) */
export function skinAt(field: BodyField, p: V3): { i: number[]; w: number[] } {
  const prims = field.all;
  const ds: number[] = [];
  let dmin = 1e9;
  for (const c of prims) {
    const d = c.p.kind === 'sub' ? 1 : field.primDist(c, p);
    ds.push(d);
    if (d < dmin) dmin = d;
  }
  const bw = new Map<number, number>();
  prims.forEach((c, k) => {
    if (c.p.kind === 'sub') return;
    const x = 1 - (ds[k] - dmin) / (c.p.soft ?? 0.05);
    if (x <= 0) return;
    bw.set(c.p.bone, (bw.get(c.p.bone) ?? 0) + x * x);
  });
  const top = [...bw.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tot = top.reduce((s, [, w]) => s + w, 0) || 1;
  const i = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  top.forEach(([b, wt], k) => {
    i[k] = b;
    w[k] = wt / tot;
  });
  if (!top.length) w[0] = 1;
  return { i, w };
}

/** moves p onto the surface; returns false when there is no surface near */
function toSurface(field: BodyField, p: V3) {
  for (let it = 0; it < 4; it++) {
    const d = field.dist(p);
    if (d > 0.3) return false;
    const g = field.grad(p);
    p[0] -= g[0] * d;
    p[1] -= g[1] * d;
    p[2] -= g[2] * d;
  }
  return Math.abs(field.dist(p)) < 0.01;
}

export function tuftGeometry(field: BodyField, regions: TuftRegion[], density: number, seed = 7) {
  const r = rng(seed);
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const along: number[] = [];
  const si: number[] = [];
  const sw: number[] = [];
  const idx: number[] = [];
  const V = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
  for (const reg of regions) {
    const n = Math.round(reg.n * density);
    for (let k = 0; k < n; k++) {
      const p = reg.at(r);
      if (!toSurface(field, p)) continue;
      if (reg.keep && !reg.keep(p)) continue;
      const g = field.grad(p);
      const N = V(g);
      const comb = V(reg.comb(p));
      const len = reg.len[0] + (reg.len[1] - reg.len[0]) * r();
      const width = reg.width * (0.75 + 0.5 * r());
      // grow: out of the skin, combed, drooping, never back into the body
      const pts: THREE.Vector3[] = [V(p).addScaledVector(N, -0.004)];
      const d = N.clone().multiplyScalar(reg.lift).addScaledVector(comb, 1 - reg.lift).normalize();
      const q = pts[0].clone();
      const wob = (r() - 0.5) * 0.5;
      for (let s = 1; s <= SEG; s++) {
        d.addScaledVector(comb, 0.28).add(new THREE.Vector3(0, -reg.droop * (0.2 + s / SEG) * 0.3, 0)).normalize();
        d.x += wob * 0.08;
        d.normalize();
        q.addScaledVector(d, len / SEG);
        const qa: V3 = [q.x, q.y, q.z];
        const dd = field.dist(qa);
        const clear = 0.006 + 0.012 * (s / SEG);
        if (dd < clear) {
          const gg = field.grad(qa);
          q.add(new THREE.Vector3(gg[0], gg[1], gg[2]).multiplyScalar(clear - dd));
        }
        pts.push(q.clone());
      }
      const skin = skinAt(field, p);
      const coat = wolfCoat(p);
      // two crossed ribbons, tapering to the tip
      const base = pos.length / 3;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const tan = pts[Math.min(SEG, s + 1)].clone().sub(pts[Math.max(0, s - 1)]).normalize();
        const side = new THREE.Vector3().crossVectors(tan, N).normalize();
        const flat = new THREE.Vector3().crossVectors(side, tan).normalize();
        const wv = width * (1 - t) ** 0.85 * (s === 0 ? 0.8 : 1);
        // shaded at the root by the fur over it, a little lighter toward the tip (never glaring)
        const shade = 0.68 + 0.3 * t;
        // the light it gets: the skin's normal near the root, its own toward the tip
        const n2 = N.clone().lerp(flat, 0.35 * t).normalize();
        for (const [ax, sgn] of [
          [side, -1],
          [side, 1],
          [flat, -1],
          [flat, 1],
        ] as const) {
          const v = pts[s].clone().addScaledVector(ax, sgn * wv * (ax === flat ? 0.7 : 1));
          pos.push(v.x, v.y, v.z);
          nrm.push(n2.x, n2.y, n2.z);
          col.push(coat[0] * shade, coat[1] * shade, coat[2] * shade);
          uv.push(sgn < 0 ? 0 : 1, t);
          along.push(t);
          si.push(...skin.i);
          sw.push(...skin.w);
        }
      }
      for (let s = 0; s < SEG; s++) {
        const a = base + s * 4;
        const b = a + 4;
        idx.push(a, a + 1, b + 1, a, b + 1, b, a + 2, a + 3, b + 3, a + 2, b + 3, b + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  return geo;
}

// ------------------------------------------------------------------ where KERAVYN's locks grow

const around = (r: () => number, c: V3, rad: V3): V3 => {
  const a = r() * Math.PI * 2;
  const b = Math.acos(2 * r() - 1);
  return [c[0] + Math.sin(b) * Math.cos(a) * rad[0], c[1] + Math.cos(b) * rad[1], c[2] + Math.sin(b) * Math.sin(a) * rad[2]];
};
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function wolfTufts(tail: (k: number) => V3): TuftRegion[] {
  return [
    // the ruff: a heavy mane round the neck, swept back and down over the shoulders
    {
      n: 300,
      at: (r) => {
        const k = r();
        const c = lerp3([0, 0.9, 0.44], [0, 1.06, 0.66], k);
        const a = (r() - 0.5) * Math.PI * 1.9;
        return [c[0] + Math.sin(a) * 0.3, c[1] + Math.cos(a) * 0.3, c[2] - 0.05];
      },
      len: [0.1, 0.17],
      comb: (p) => norm([Math.sign(p[0]) * 0.35, -0.4, -1]),
      lift: 0.42,
      width: 0.03,
      droop: 0.55,
      keep: (p) => p[1] > 0.78,
    },
    // the bib: long white fur hanging down the chest
    {
      n: 90,
      at: (r) => around(r, [0, 0.78, 0.6], [0.14, 0.2, 0.06]),
      len: [0.07, 0.12],
      comb: (p) => norm([Math.sign(p[0]) * 0.2, -1, 0.1]),
      lift: 0.28,
      width: 0.026,
      droop: 0.9,
      keep: (p) => p[2] > 0.45,
    },
    // cheek tufts, flaring out and back
    {
      n: 70,
      at: (r) => {
        const s = r() < 0.5 ? -1 : 1;
        return [s * 0.16, 1.07 + (r() - 0.5) * 0.06, 0.74 + (r() - 0.5) * 0.08];
      },
      len: [0.05, 0.085],
      comb: (p) => norm([Math.sign(p[0]) * 0.9, -0.3, -0.6]),
      lift: 0.4,
      width: 0.02,
      droop: 0.35,
      keep: (p) => p[1] < 1.12,
    },
    // the hackles: a ridge of longer fur along the spine, lying back (raised a little)
    {
      n: 110,
      at: (r) => {
        const c = lerp3([0, 1.15, 0.6], [0, 1.0, -0.1], r() ** 0.8);
        return [(r() - 0.5) * 0.08, c[1], c[2]];
      },
      len: [0.06, 0.11],
      comb: () => norm([0, 0.12, -1]),
      lift: 0.4,
      width: 0.024,
      droop: 0.3,
    },
    // feathering behind the forearms and at the elbows
    {
      n: 70,
      at: (r) => {
        const s = r() < 0.5 ? -1 : 1;
        const y = 0.3 + r() * 0.26;
        return [s * 0.125, y, 0.2 + (y - 0.3) * 0.15];
      },
      len: [0.04, 0.07],
      comb: () => norm([0, -0.5, -1]),
      lift: 0.35,
      width: 0.017,
      droop: 0.6,
    },
    // "trousers": fluffy fur behind the thighs
    {
      n: 90,
      at: (r) => {
        const s = r() < 0.5 ? -1 : 1;
        return [s * 0.12, 0.48 + r() * 0.3, -0.62];
      },
      len: [0.05, 0.09],
      comb: (p) => norm([Math.sign(p[0]) * 0.2, -0.6, -1]),
      lift: 0.35,
      width: 0.022,
      droop: 0.7,
    },
    // the belly fringe
    {
      n: 50,
      at: (r) => [(r() - 0.5) * 0.18, 0.5, -0.2 + r() * 0.45],
      len: [0.04, 0.07],
      comb: () => norm([0, -1, -0.4]),
      lift: 0.25,
      width: 0.018,
      droop: 0.9,
    },
    // the tail: a full brush, locks all along it, streaming back
    {
      n: 300,
      at: (r) => {
        const k = 0.08 + r() * 0.92;
        const c = tail(k);
        const a = r() * Math.PI * 2;
        return [c[0] + Math.cos(a) * 0.2, c[1] + Math.sin(a) * 0.2, c[2]];
      },
      len: [0.11, 0.19],
      comb: (p) => {
        // along the tail (its local direction), a little outward
        const k = Math.min(1, Math.max(0, (-0.575 - p[2]) / 0.64));
        const a = tail(Math.max(0, k - 0.05));
        const b = tail(Math.min(1, k + 0.05));
        return norm([b[0] - a[0] + p[0] * 0.6, b[1] - a[1] + (p[1] - tail(k)[1]) * 0.6, b[2] - a[2]]);
      },
      lift: 0.3,
      width: 0.032,
      droop: 0.3,
    },
  ];
}
