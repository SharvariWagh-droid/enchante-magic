/**
 * Reindeer antlers, built in code: a main beam sweeping back, up and forward
 * again, a flattened brow tine over the face, a bez tine, a back tine, and a
 * crown of tines at the top. Each branch is a tapering tube along a smooth
 * curve; velvet brown at the base, pale polished bone at the tips (vertex colour).
 * Coordinates: metres, relative to the antler's base, body space (y up, z forward).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = new THREE.Color(0.075, 0.05, 0.032);
const TIP = new THREE.Color(0.86, 0.74, 0.5);

/** a tube along a Catmull-Rom curve through `pts`, radius r0 → r1, coloured from c0 (u = 0) to the tip colour */
function branch(pts: [number, number, number][], r0: number, r1: number, colourFrom: number, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const seg = 28;
  const radial = 10;
  const frames = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const p = curve.getPointAt(u);
    const r = THREE.MathUtils.lerp(r0, r1, Math.pow(u, 0.8)) * (1 + 0.08 * Math.sin(u * 37));
    const n = frames.normals[i];
    const b = frames.binormals[i];
    const k = THREE.MathUtils.clamp(colourFrom + (1 - colourFrom) * Math.pow(u, 1.6), 0, 1);
    c.copy(BASE).lerp(TIP, k);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const x = Math.cos(a) * r * flat;
      const y = Math.sin(a) * r;
      pos.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const d = a + radial + 1;
      idx.push(a, d, a + 1, d, d + 1, a + 1);
    }
  // a rounded cap at the tip
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** one antler; s = +1 right, -1 left. Returns the geometry and its tip points (for sparkles) */
export function antlerGeometry(s: 1 | -1, style: 'reindeer' | 'aurelia' | 'sylvan' = 'reindeer') {
  if (style === 'sylvan') return sylvanAntler(s);
  const aur = style !== 'reindeer';
  const X = (x: number, y: number, z: number): [number, number, number] => [x * s, y, z];
  const beam = [X(0, 0, 0), X(0.07, 0.1, -0.07), X(0.17, 0.28, -0.15), X(0.26, 0.5, -0.12), X(0.3, 0.7, -0.01), X(0.29, 0.86, 0.13), X(0.25, 0.95, 0.24)];
  const parts = [
    branch(beam, 0.044, 0.015, 0),
    // brow tine: forward and down over the face, flattened like a shovel
    // (AURELIA has none: her brow stays clear)
    ...(aur ? [] : [branch([X(0.02, 0.05, -0.03), X(0.04, 0.12, 0.06), X(0.04, 0.15, 0.16), X(0.03, 0.14, 0.25)], 0.024, 0.008, 0.15, 1.8)]),
    // bez tine
    branch([X(0.13, 0.22, -0.13), X(0.17, 0.3, -0.02), X(0.2, 0.36, 0.09), X(0.21, 0.39, 0.17)], 0.022, 0.007, 0.25),
    // back tine
    branch([X(0.26, 0.5, -0.12), X(0.32, 0.6, -0.2), X(0.37, 0.7, -0.26)], 0.019, 0.006, 0.4),
    // the crown
    branch([X(0.3, 0.7, -0.01), X(0.38, 0.8, -0.04), X(0.45, 0.9, -0.05)], 0.018, 0.006, 0.45),
    branch([X(0.29, 0.83, 0.1), X(0.36, 0.93, 0.08), X(0.41, 1.02, 0.1)], 0.017, 0.006, 0.5),
    branch([X(0.29, 0.86, 0.13), X(0.3, 0.97, 0.2), X(0.31, 1.05, 0.24)], 0.016, 0.006, 0.5),
  ];
  // AURELIA's crown is wider and more delicate: extra tines curling up and out
  const extra: [number, number, number][][] = aur
    ? [
        [X(0.22, 0.42, -0.14), X(0.3, 0.5, -0.24), X(0.36, 0.62, -0.3), X(0.38, 0.72, -0.3)],
        [X(0.3, 0.74, -0.02), X(0.4, 0.78, 0.04), X(0.5, 0.86, 0.06), X(0.56, 0.96, 0.04)],
        [X(0.27, 0.92, 0.2), X(0.22, 1.02, 0.28), X(0.2, 1.12, 0.3)],
        [X(0.42, 0.95, 0.09), X(0.48, 1.04, 0.14), X(0.5, 1.12, 0.12)],
      ]
    : [];
  for (const e of extra) parts.push(branch(e, 0.014, 0.005, 0.5));
  const geo = mergeGeometries(parts)!;
  const foliage = foliageGeometry(
    [...extra, beam, [X(0.13, 0.22, -0.13), X(0.17, 0.3, -0.02), X(0.2, 0.36, 0.09), X(0.21, 0.39, 0.17)], [X(0.3, 0.7, -0.01), X(0.38, 0.8, -0.04), X(0.45, 0.9, -0.05)], [X(0.29, 0.83, 0.1), X(0.36, 0.93, 0.08), X(0.41, 1.02, 0.1)]],
    s,
    aur,
    false,
  );
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  const tips = [beam[beam.length - 1], X(0.03, 0.14, 0.25), X(0.21, 0.39, 0.17), X(0.37, 0.7, -0.26), X(0.45, 0.9, -0.05), X(0.41, 1.02, 0.1), X(0.31, 1.05, 0.24)].map((p) => new THREE.Vector3(...p));
  for (const e of extra) tips.push(new THREE.Vector3(...e[e.length - 1]));
  /** where crystals hang from (AURELIA) */
  const pendants = aur ? [X(0.17, 0.28, -0.15), X(0.28, 0.6, -0.08), X(0.36, 0.62, -0.3), X(0.4, 0.78, 0.04), X(0.29, 0.86, 0.13), X(0.21, 0.39, 0.17), X(0.45, 0.9, -0.05), X(0.5, 0.86, 0.06), X(0.26, 0.5, -0.12), X(0.38, 0.8, -0.04)].map((p) => new THREE.Vector3(...p)) : [];
  if (aur) {
    // a little larger, in proportion to her long neck
    const k = 1.22;
    geo.scale(k, k, k);
    foliage.scale(k, k, k);
    for (const t of [...tips, ...pendants]) t.multiplyScalar(k);
  }
  return { geo, tips, foliage, pendants };
}

/**
 * SYLVARA's crown: a red deer's royal antler, not a pair of poles. A thick main
 * beam sweeps back and out, then up, curving forward at the top; a long brow
 * tine reaches out over her face, bez and trez tines rise from the front of the
 * beam, and three crown tines open into a cup. Every tine curves up toward its
 * tip. Living leaves sprout along it and a few white blossoms open near the tips.
 */
function sylvanAntler(s: 1 | -1) {
  const K = 0.86;
  const X = (x: number, y: number, z: number): [number, number, number] => [x * s * K, y * K, z * K];
  const beam = [X(0, 0, 0), X(0.07, 0.07, -0.06), X(0.18, 0.18, -0.13), X(0.3, 0.32, -0.14), X(0.39, 0.47, -0.08), X(0.44, 0.6, 0.0), X(0.45, 0.71, 0.07), X(0.42, 0.8, 0.12)];
  const brow = [X(0.03, 0.04, -0.02), X(0.08, 0.08, 0.09), X(0.11, 0.12, 0.22), X(0.12, 0.21, 0.32)];
  const bez = [X(0.13, 0.14, -0.11), X(0.2, 0.2, -0.0), X(0.25, 0.27, 0.11), X(0.27, 0.37, 0.18)];
  const trez = [X(0.35, 0.41, -0.11), X(0.45, 0.47, -0.04), X(0.54, 0.55, 0.02), X(0.6, 0.66, 0.04)];
  const crown = [
    [X(0.44, 0.6, -0.02), X(0.53, 0.68, -0.12), X(0.6, 0.8, -0.18)],
    [X(0.45, 0.68, 0.04), X(0.56, 0.75, 0.08), X(0.66, 0.86, 0.07)],
    [X(0.43, 0.76, 0.1), X(0.47, 0.88, 0.18), X(0.48, 0.98, 0.21)],
  ];
const parts = [
    branch(beam, 0.058, 0.017, 0),
    branch(brow, 0.032, 0.009, 0.12),
    branch(bez, 0.028, 0.008, 0.2),
    branch(trez, 0.025, 0.008, 0.35),
    ...crown.map((c, i) => branch(c, 0.021 - i * 0.001, 0.006, 0.5)),
  ];
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  // foliage: along the beam and every tine (the beam is the 4th from last, as foliageGeometry expects)
  const foliage = foliageGeometry([brow, crown[0], crown[1], beam, bez, trez, crown[2]], s, true, true);
  const tips = [beam, brow, bez, trez, ...crown].map((b) => new THREE.Vector3(...b[b.length - 1]));
  // dewdrops of light hang under the tines
  const pendants = [X(0.18, 0.18, -0.13), X(0.22, 0.23, 0.05), X(0.47, 0.51, -0.02), X(0.53, 0.7, -0.1), X(0.38, 0.45, -0.1), X(0.56, 0.77, 0.07)].map((p) => new THREE.Vector3(...p));
  return { geo, tips, foliage, pendants };
}

/**
 * The forest god's antlers are alive: small leaves sprout along them, and pale
 * blossoms (which glow: see `veins` in the shader) open near the tips.
 */
function foliageGeometry(branches: [number, number, number][][], s: number, aur = false, syl = false) {
  let seed = s > 0 ? 7 : 19;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const colour = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.getAttribute('position').count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const leafCols = [new THREE.Color(0.1, 0.3, 0.05), new THREE.Color(0.2, 0.42, 0.08), new THREE.Color(0.32, 0.5, 0.1)];
  const bloomCols = syl
    ? [new THREE.Color(1.0, 0.97, 0.9), new THREE.Color(0.98, 0.92, 0.8), new THREE.Color(1.0, 0.9, 0.86)]
    : aur
    ? [new THREE.Color(1.0, 0.74, 0.86), new THREE.Color(1.0, 0.86, 0.92), new THREE.Color(0.98, 0.66, 0.8)]
    : [new THREE.Color(0.98, 0.9, 0.95), new THREE.Color(1.0, 0.82, 0.9), new THREE.Color(1.0, 0.96, 0.78)];
  branches.forEach((pts, bi) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const main = bi === branches.length - 4; // the beam
    const n = syl ? (main ? 9 : 4) : aur ? (main ? 7 : 3) : bi === 0 ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const u = main || !aur || syl ? (bi === 0 || main ? 0.12 + (i / n) * 0.8 : 0.15 + (i / n) * 0.7) : 0.25 + (i / n) * 0.6;
      const p = curve.getPointAt(u);
      // a leaf: a pointed oval on a short stalk, tilted out from the antler
      const leaf = new THREE.SphereGeometry(1, 8, 5);
      leaf.scale(0.016, 0.0025, 0.04);
      leaf.translate(0, 0, 0.042);
      e.set(-0.6 + rnd() * 1.2, rnd() * Math.PI * 2, -0.5 + rnd());
      q.setFromEuler(e);
      m.compose(p, q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + rnd() * 0.5));
      leaf.applyMatrix4(m);
      parts.push(colour(leaf.toNonIndexed(), leafCols[Math.floor(rnd() * 3)]));
    }
    // blossoms: clusters of five petals around a gold heart, near the end of each branch
    // AURELIA's antlers are laden with blossom, like a fruit tree in spring
    const blooms = syl ? (main ? 5 : 2) : aur ? (main ? 11 : 6) : bi === 0 ? 3 : 1;
    for (let k = 0; k < blooms; k++) {
      const u = aur ? 0.25 + (k / blooms) * 0.7 + rnd() * 0.05 : bi === 0 ? 0.35 + k * 0.25 : 0.55 + rnd() * 0.2;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u);
      const out = new THREE.Vector3(s * 0.6, 0.3, rnd() - 0.5).normalize().add(t.multiplyScalar(-0.3)).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
      const size = (aur ? 1.25 : 0.9) + rnd() * 0.5;
      const c = bloomCols[Math.floor(rnd() * 3)];
      for (let j = 0; j < 5; j++) {
        const petal = new THREE.SphereGeometry(1, 7, 4);
        petal.scale(0.011, 0.003, 0.016);
        petal.translate(0, 0.004, 0.014);
        petal.rotateX(-0.35);
        petal.rotateY((j / 5) * Math.PI * 2);
        petal.applyMatrix4(m.compose(p.clone().addScaledVector(out, 0.012), q, new THREE.Vector3(size, size, size)));
        parts.push(colour(petal.toNonIndexed(), c));
      }
      const heart = new THREE.SphereGeometry(0.006, 6, 4);
      heart.applyMatrix4(m.compose(p.clone().addScaledVector(out, 0.016), q, new THREE.Vector3(size, size, size)));
      parts.push(colour(heart.toNonIndexed(), new THREE.Color(1, 0.8, 0.3)));
    }
  });
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  return geo;
}
