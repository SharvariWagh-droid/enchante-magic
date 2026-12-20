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
const TIP = new THREE.Color(0.62, 0.54, 0.42);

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
export function antlerGeometry(s: 1 | -1) {
  const X = (x: number, y: number, z: number): [number, number, number] => [x * s, y, z];
  const beam = [X(0, 0, 0), X(0.07, 0.1, -0.07), X(0.17, 0.28, -0.15), X(0.26, 0.5, -0.12), X(0.3, 0.7, -0.01), X(0.29, 0.86, 0.13), X(0.25, 0.95, 0.24)];
  const parts = [
    branch(beam, 0.044, 0.015, 0),
    // brow tine: forward and down over the face, flattened like a shovel
    branch([X(0.02, 0.05, -0.03), X(0.04, 0.12, 0.06), X(0.04, 0.15, 0.16), X(0.03, 0.14, 0.25)], 0.024, 0.008, 0.15, 1.8),
    // bez tine
    branch([X(0.13, 0.22, -0.13), X(0.17, 0.3, -0.02), X(0.2, 0.36, 0.09), X(0.21, 0.39, 0.17)], 0.022, 0.007, 0.25),
    // back tine
    branch([X(0.26, 0.5, -0.12), X(0.32, 0.6, -0.2), X(0.37, 0.7, -0.26)], 0.019, 0.006, 0.4),
    // the crown
    branch([X(0.3, 0.7, -0.01), X(0.38, 0.8, -0.04), X(0.45, 0.9, -0.05)], 0.018, 0.006, 0.45),
    branch([X(0.29, 0.83, 0.1), X(0.36, 0.93, 0.08), X(0.41, 1.02, 0.1)], 0.017, 0.006, 0.5),
    branch([X(0.29, 0.86, 0.13), X(0.3, 0.97, 0.2), X(0.31, 1.05, 0.24)], 0.016, 0.006, 0.5),
  ];
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  geo.computeVertexNormals();
  const tips = [beam[beam.length - 1], X(0.03, 0.14, 0.25), X(0.21, 0.39, 0.17), X(0.37, 0.7, -0.26), X(0.45, 0.9, -0.05), X(0.41, 1.02, 0.1), X(0.31, 1.05, 0.24)].map((p) => new THREE.Vector3(...p));
  return { geo, tips };
}
