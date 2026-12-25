/**
 * Black basalt for the volcanic plain: leaning spires and crags of weathered rock
 * (lumpy faces, vertical ribs of columnar jointing, a flared foot, a broken tip),
 * smooth-shaded, each one its own shape, merged into one mesh per size so they
 * cost one draw call each. They replace seven-sided flat-shaded cones.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash3, noise3 } from '../noise';

/**
 * One spire, base radius about 1 and height 1 (y from 0 up), its shape set by
 * `seed`. `big` spires get the finer mesh (30 × 28); crags a coarse one (12 × 8).
 * Built as one welded grid (rings round the axis, a centre at each end), so the
 * surface is smooth everywhere with no seam to weld afterwards.
 */
export function basaltSpire(seed: number, big: boolean) {
  const S = big ? 30 : 12;
  const H = big ? 28 : 8;
  const pos = new Float32Array((S * (H + 1) + 2) * 3);
  const so = seed * 7.31;
  // it leans a little, and its ribs wind slowly round it
  const la = hash3(seed, 1, 2) * Math.PI * 2;
  const lean = 0.08 + hash3(seed, 3, 4) * 0.2;
  const lx = Math.cos(la);
  const lz = Math.sin(la);
  const twist = (hash3(seed, 5, 6) - 0.5) * 1.2;
  const ribs = 7 + Math.floor(hash3(seed, 7, 8) * 5);
  // the tip: broken off at a slant
  const tipA = hash3(seed, 9, 1) * Math.PI * 2;
  const tipY = (ca: number, sa: number, a: number) => 1 - 0.05 * (0.5 + 0.5 * Math.cos(a - tipA)) - 0.03 * noise3(ca * 3 + so, 0, sa * 3);
  let v = 0;
  for (let j = 0; j <= H; j++) {
    const y = j / H;
    // profile: a flared foot, a body that narrows (not a straight cone), a slender neck
    const prof = 0.8 * Math.pow(1 - y, 0.9) * (1 + 0.42 * Math.exp(-y * 8)) + 0.045;
    const off = lean * Math.pow(y, 1.6);
    for (let i = 0; i < S; i++, v++) {
      const a = (i / S) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // lumps and hollows of weathered rock (they break the cone's outline), finer pitting
      const lumps = (noise3(ca * 1.4 + so, y * 3.0, sa * 1.4) - 0.5) * 0.7 + (noise3(ca * 2.6 - so, y * 6.5, sa * 2.6) - 0.5) * 0.26;
      const pits = (noise3(ca * 4.5 + so, y * 10.0, sa * 4.5 - so) - 0.5) * 0.16;
      // vertical ribs: columns of basalt, sharp ridges between shallow rounded faces
      const ru = (((a + twist * y) / (Math.PI * 2)) * ribs + noise3(ca + so, y * 2, sa) * 0.6) % 1;
      const rib = ((ru < 0 ? ru + 1 : ru) - 0.5) * 2;
      const r = prof * (1 + lumps + pits) * (1 - 0.13 * (1 - rib * rib));
      pos[v * 3] = ca * r + lx * off;
      pos[v * 3 + 1] = j === H ? tipY(ca, sa, a) : y;
      pos[v * 3 + 2] = sa * r + lz * off;
    }
  }
  const top = v++;
  pos[top * 3] = lx * lean;
  pos[top * 3 + 1] = tipY(1, 0, 0);
  pos[top * 3 + 2] = lz * lean;
  const bottom = v++; // (0, 0, 0)
  const idx: number[] = [];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < S; i++) {
      const a = j * S + i;
      const b = j * S + ((i + 1) % S);
      const c = (j + 1) * S + ((i + 1) % S);
      const d = (j + 1) * S + i;
      idx.push(a, d, b, b, d, c);
    }
  for (let i = 0; i < S; i++) {
    const i1 = (i + 1) % S;
    idx.push(top, H * S + i1, H * S + i);
    idx.push(bottom, i, i1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * a spire with lesser pinnacles leaning out from its foot (crags: none or one), so
 * no outline is a single cone
 */
export function basaltCluster(seed: number, big: boolean) {
  const parts = [basaltSpire(seed, big)];
  const n = big ? 2 + Math.floor(hash3(seed, 11, 12) * 2) : Math.floor(hash3(seed, 11, 12) * 2);
  for (let k = 0; k < n; k++) {
    const a = hash3(seed, k, 13) * Math.PI * 2 + k * 2.1;
    const h = 0.28 + hash3(seed, k, 14) * 0.4;
    const r = 0.36 + hash3(seed, k, 15) * 0.24;
    const lean = 0.1 + hash3(seed, k, 16) * 0.14;
    // (Euler x then z: the pinnacle leans out, away from the main spire)
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(a) * 0.6, -0.03, Math.sin(a) * 0.6),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean)),
      new THREE.Vector3(r, h, r),
    );
    parts.push(basaltSpire(seed * 17 + k + 1, big && h > 0.45).applyMatrix4(m));
  }
  if (parts.length === 1) return parts[0];
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

/** spire clusters placed by matrices, merged (each from its own seed) */
export function basaltField(placements: THREE.Matrix4[], big: boolean, seed0: number) {
  const parts = placements.map((mat, i) => basaltCluster(seed0 + i, big).applyMatrix4(mat));
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}
