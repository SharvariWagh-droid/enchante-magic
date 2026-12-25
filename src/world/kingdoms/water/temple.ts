/**
 * The drowned temple's masonry and its kelp, as geometry:
 * - fluted Doric shafts (twenty sharp-edged flutes), whole or broken off at a
 *   splintered slant, with a moulded base and a cushion-and-slab capital;
 * - an arch of wedge-shaped stones (voussoirs) round a keystone, not a tube;
 * - giant kelp: a thin stem with leaf blades that float up from it, turning
 *   round the stem, instead of flat ribbons.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3 } from '../noise';

const FLUTES = 20;

/**
 * a fluted shaft, unit height (y 0 … 1), radius 0.48 at the foot tapering to 0.42;
 * `broken`: the top splinters off at a slant (`seed` varies the break)
 */
export function columnShaft(broken = false, seed = 1) {
  const S = FLUTES * 6;
  const g = new THREE.CylinderGeometry(0.42, 0.48, 1, S, 8, false);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  const tilt = 0.12 + 0.06 * Math.sin(seed * 3.1);
  const ta = seed * 2.3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 1e-6) {
      // each flute a shallow round groove; the ridges between them stay sharp
      const a = Math.atan2(z, x);
      const u = (((a / (Math.PI * 2)) * FLUTES) % 1 + 1) % 1;
      const k = 1 - 0.055 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.5) ** 2));
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    if (broken && y > 0.999) {
      const a = r > 1e-6 ? Math.atan2(z, x) : 0;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rr = Math.min(1, r / 0.42);
      // a slanting break with a splintered edge (the middle a little lower)
      const drop = tilt * (0.5 + 0.5 * Math.cos(a - ta)) * rr + 0.08 * noise3(ca * 3 + seed, 0.5, sa * 3) * rr + (1 - rr) * 0.04;
      p.setY(i, 1 - drop);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** a turned profile: [radius, height] points spun round the y axis */
function lathe(points: [number, number][], segments: number) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/** the column's foot: a square plinth and a rounded moulding (origin at the bottom) */
export function columnBase() {
  const plinth = new THREE.BoxGeometry(1.16, 0.18, 1.16);
  plinth.translate(0, 0.09, 0);
  const torus = lathe(
    [
      [0, 0.18],
      [0.6, 0.18],
      [0.62, 0.22],
      [0.62, 0.27],
      [0.59, 0.31],
      [0.53, 0.33],
      [0.5, 0.36],
      [0.49, 0.4],
      [0, 0.4],
    ],
    40,
  );
  // (each part keeps its own normals: crisp box edges, a smoothly turned moulding)
  const g = mergeGeometries([plinth, torus], false)!;
  plinth.dispose();
  torus.dispose();
  return g;
}

/** the capital: a ring, the flaring cushion (echinus) and the square slab (abacus); origin at the bottom */
export function columnCapital() {
  const echinus = lathe(
    [
      [0, 0],
      [0.42, 0],
      [0.44, 0.03],
      [0.43, 0.06],
      [0.45, 0.08],
      [0.5, 0.13],
      [0.56, 0.19],
      [0.6, 0.24],
      [0.6, 0.26],
      [0, 0.26],
    ],
    40,
  );
  const abacus = new THREE.BoxGeometry(1.26, 0.18, 1.26);
  abacus.translate(0, 0.26 + 0.09, 0);
  const g = mergeGeometries([echinus, abacus], false)!;
  echinus.dispose();
  abacus.dispose();
  return g;
}

/** height of the capital (the arch springs from its top) */
export const CAPITAL_H = 0.44;

/**
 * a semicircular arch of `n` wedge stones round radius `r` (centre at the origin,
 * in the xy plane), each `t` deep (radially) and `d` thick, with thin joints;
 * the keystone stands proud
 */
export function voussoirArch(r: number, t: number, d: number, n = 13) {
  const parts: THREE.BufferGeometry[] = [];
  const gap = 0.012;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI + gap;
    const a1 = ((i + 1) / n) * Math.PI - gap;
    const key = i === (n - 1) / 2;
    const ri = r - t / 2;
    const ro = r + t / 2 + (key ? 0.12 : 0);
    const dd = d / 2 + (key ? 0.05 : 0);
    // a wedge: 8 corners, 6 faces (split per face so its edges stay crisp)
    const c = (a: number, rr: number, z: number) => [Math.cos(a) * rr, Math.sin(a) * rr, z];
    const v = [c(a0, ri, -dd), c(a1, ri, -dd), c(a1, ro, -dd), c(a0, ro, -dd), c(a0, ri, dd), c(a1, ri, dd), c(a1, ro, dd), c(a0, ro, dd)];
    const faces = [
      [0, 3, 2, 1], // back
      [4, 5, 6, 7], // front
      [0, 1, 5, 4], // inner (intrados)
      [3, 7, 6, 2], // outer (extrados)
      [0, 4, 7, 3], // joint
      [1, 2, 6, 5], // joint
    ];
    const pos: number[] = [];
    for (const [a, b, cc, dI] of faces) for (const k of [a, b, cc, a, cc, dI]) pos.push(...v[k]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

/**
 * giant kelp of unit height (y 0 … 1; instances stretch it): a thin stem and
 * leaf blades along it that float up and out, turning round the stem. Every
 * vertex keeps (across the blade 0 … 1) in uv.x for the midrib.
 */
export function kelpGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const stem = new THREE.PlaneGeometry(0.03, 1, 1, 14);
  stem.translate(0, 0.5, 0);
  parts.push(stem);
  const stem2 = stem.clone().rotateY(Math.PI / 2);
  parts.push(stem2);
  const N = 12;
  for (let i = 0; i < N; i++) {
    const y = 0.1 + (i / N) * 0.84;
    const len = 0.16 - i * 0.004;
    const b = new THREE.PlaneGeometry(0.1, len, 1, 4);
    const p = b.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) {
      const v = p.getY(j) / len + 0.5; // 0 at the stem … 1 at the tip
      // a lance: narrow where it joins the stem, widest a third of the way, a pointed tip
      const w = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.08)), 0.8) * (v > 0.98 ? 0.15 : 1);
      p.setX(j, p.getX(j) * w);
      p.setY(j, v * len);
    }
    // floats up and out from the stem, alternating round it
    b.translate(0.02, 0, 0);
    b.rotateZ(-0.5 - (i % 2) * 0.12);
    b.rotateY(i * 2.39996);
    b.translate(0, y, 0);
    parts.push(b);
  }
  const g = mergeGeometries(parts.map((x) => x.toNonIndexed()), false)!;
  for (const p of parts) p.dispose();
  g.computeVertexNormals();
  return g;
}

/** a water-worn boulder (radius about 1, flattened): smooth lumps, no facets */
export function boulderGeometry(seed = 1) {
  const g0 = new THREE.IcosahedronGeometry(1, 3);
  g0.deleteAttribute('normal');
  g0.deleteAttribute('uv');
  const g = mergeVertices(g0, 1e-4);
  g0.dispose();
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = 1 + (noise3(x * 1.3 + seed, y * 1.3, z * 1.3) - 0.5) * 0.55 + (noise3(x * 3.2 - seed, y * 3.2, z * 3.2 + 5) - 0.5) * 0.14;
    p.setXYZ(i, x * n, y * n * 0.68, z * n);
  }
  g.computeVertexNormals();
  return g;
}
