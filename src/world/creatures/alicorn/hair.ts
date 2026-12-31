/**
 * Mane, forelock and tail: hundreds of locks (ribbons textured with fine hair),
 * each grown from its root by small steps under gravity and kept off the body by
 * the same distance field the body was meshed from, so the hair drapes over the
 * neck and falls past the hocks instead of cutting through them. Locks are skinned
 * to the neck, head and tail bones; the vertex shader adds sway and streaming.
 */
import * as THREE from 'three';
import { rng } from '../../Kingdom';
import type { BodyField, V3 } from '../sdfMesh';
import { B, CREST, HORN_BASE, HORN_DIR, JOINT } from './anatomy';

interface Lock {
  pts: THREE.Vector3[];
  width: number;
  bones: (t: number, p: THREE.Vector3) => [number, number][];
  tint: THREE.Color;
  /** the colour at the root (default a cool white), toward `tint` at the tip */
  root?: THREE.Color;
  seed: number;
}

const WHITE_ROOT = new THREE.Color(0.97, 0.97, 1);

const SEG = 12;

/** pushes a point out of the body and the horn */
function clearOf(field: BodyField, p: THREE.Vector3, gap: number) {
  const a: V3 = [p.x, p.y, p.z];
  const d = field.dist(a);
  if (d < gap) {
    const g = field.grad(a);
    p.x += g[0] * (gap - d);
    p.y += g[1] * (gap - d);
    p.z += g[2] * (gap - d);
  }
  // the horn (a cone on the forehead)
  const hb = new THREE.Vector3(...HORN_BASE);
  const hd = new THREE.Vector3(...HORN_DIR);
  const rel = p.clone().sub(hb);
  const s = THREE.MathUtils.clamp(rel.dot(hd), 0, 0.42);
  const axis = hb.clone().addScaledVector(hd, s);
  const off = p.clone().sub(axis);
  const rad = 0.04 * (1 - s / 0.42) + gap * 0.6;
  const dl = off.length();
  if (dl < rad && dl > 1e-5) p.copy(axis).addScaledVector(off, rad / dl);
}

function grow(field: BodyField, root: THREE.Vector3, dir0: THREE.Vector3, len: number, gap: number, gravity: number, r: () => number, curl: number) {
  const pts = [root.clone()];
  const d = dir0.clone().normalize();
  const p = root.clone();
  const step = len / SEG;
  const ph = r() * 6.28;
  for (let i = 1; i <= SEG; i++) {
    // gravity bends the lock down more the further it is from its root
    d.y -= gravity * (0.35 + i / SEG);
    d.x += Math.sin(i * 0.7 + ph) * curl * 0.3;
    d.normalize();
    const prev = p.clone();
    p.addScaledVector(d, step);
    clearOf(field, p, gap);
    // hair keeps its length and follows the surface
    d.subVectors(p, prev).normalize();
    p.copy(prev).addScaledVector(d, step);
    pts.push(p.clone());
  }
  return pts;
}

const lerpBones = (knots: { q: number; b: number }[], q: number): [number, number][] => {
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i];
    const b = knots[i + 1];
    if (q <= b.q) {
      const t = (q - a.q) / (b.q - a.q);
      return [
        [a.b, 1 - t],
        [b.b, t],
      ];
    }
  }
  return [[knots[knots.length - 1].b, 1]];
};

function crestAt(q: number) {
  const f = q * (CREST.length - 1);
  const i = Math.min(CREST.length - 2, Math.floor(f));
  const t = f - i;
  const a = CREST[i];
  const b = CREST[i + 1];
  return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

function tints(r: () => number) {
  const k = r();
  if (k < 0.45) return new THREE.Color(0.86, 0.89, 1.0);
  if (k < 0.75) return new THREE.Color(0.9, 0.86, 1.0);
  return new THREE.Color(0.95, 0.95, 1.0);
}

export function maneLocks(field: BodyField, density: number): Lock[] {
  const r = rng(1234);
  const locks: Lock[] = [];
  const crestKnots = [
    { q: 0, b: B.head },
    { q: 0.22, b: B.neck2 },
    { q: 0.62, b: B.neck1 },
    { q: 1, b: B.chest },
  ];
  const n = Math.round(300 * density);
  for (let i = 0; i < n; i++) {
    const q = 0.04 + r() * 0.96;
    const side = r() < 0.8 ? 1 : -1;
    const root = crestAt(q).add(new THREE.Vector3((r() - 0.5) * 0.04, (r() - 0.3) * 0.02, (r() - 0.5) * 0.03));
    const len = 0.34 + r() * 0.26 + Math.sin(q * Math.PI) * 0.14;
    const dir = new THREE.Vector3(side * (0.3 + r() * 0.3), 0.45 + r() * 0.3, -0.2 - r() * 0.2);
    const gap = 0.006 + r() * 0.03;
    const pts = grow(field, root, dir, len, gap, 0.5, r, 0.45);
    const bones = lerpBones(crestKnots, q);
    locks.push({ pts, width: 0.035 + r() * 0.03, bones: () => bones, tint: tints(r), seed: r() });
  }
  // the forelock, parting around the horn
  const nf = Math.round(26 * density);
  for (let i = 0; i < nf; i++) {
    const side = i % 2 ? 1 : -1;
    const root = new THREE.Vector3(side * (0.01 + r() * 0.04), 2.155 + r() * 0.01, 1.05 + r() * 0.03);
    const dir = new THREE.Vector3(side * (0.35 + r() * 0.3), 0.35, 1);
    const pts = grow(field, root, dir, 0.2 + r() * 0.12, 0.008 + r() * 0.02, 0.45, r, 0.15);
    locks.push({ pts, width: 0.025 + r() * 0.02, bones: () => [[B.head, 1]], tint: tints(r), seed: r() });
  }
  return locks;
}

/** `plume`: AURELIA's tail: shorter, lifted and fanned out in a flowing plume, not a horse's fall */
/** the tail's bone chain, and skinning by the nearest point on it */
function tailChain() {
  const chain = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'].map((k) => new THREE.Vector3(...JOINT[k as 'tail0']));
  const bonesOf = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'].map((k) => B[k as 'tail0']);
  const skin = (_t: number, p: THREE.Vector3): [number, number][] => {
    let best = 0;
    let bd = 1e9;
    let bt = 0;
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i];
      const ab = chain[i + 1].clone().sub(a);
      const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
      const d = a.clone().addScaledVector(ab, t).distanceToSquared(p);
      if (d < bd) {
        bd = d;
        best = i;
        bt = t;
      }
    }
    // below the chain's end everything follows the last bone
    if (p.y < chain[chain.length - 1].y) return [[bonesOf[bonesOf.length - 1], 1]];
    return [
      [bonesOf[best], 1 - bt],
      [bonesOf[best + 1], bt],
    ];
  };
  return { chain, skin };
}

export function tailLocks(field: BodyField, density: number, plume = false): Lock[] {
  const r = rng(4321);
  const { chain, skin } = tailChain();
  const locks: Lock[] = [];
  const n = Math.round(230 * density);
  for (let i = 0; i < n; i++) {
    const along = r() * 0.85;
    const a = chain[0].clone().lerp(chain[1], along);
    const ang = r() * Math.PI * 2;
    const rad = 0.012 + r() * 0.025;
    const root = a.add(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.7, 0));
    const dir = plume ? new THREE.Vector3(Math.cos(ang) * 0.3, 0.75 + r() * 0.5, -1) : new THREE.Vector3(Math.cos(ang) * 0.12, 0.2 + r() * 0.3, -1);
    const len = plume ? 0.62 + r() * 0.36 : 1.0 + r() * 0.32;
    const pts = grow(field, root, dir, len, 0.012, 0.42, r, 0.1);
    // a gentle spread toward the ends
    const spread = new THREE.Vector3(Math.cos(ang), plume ? 0.4 : 0, Math.sin(ang) * 0.6).multiplyScalar(plume ? 0.08 + r() * 0.14 : 0.02 + r() * 0.05);
    pts.forEach((p, k) => p.addScaledVector(spread, (k / SEG) ** 1.5));
    locks.push({ pts, width: plume ? 0.022 + r() * 0.02 : 0.032 + r() * 0.025, bones: skin, tint: tints(r), seed: r() });
  }
  return locks;
}

/** the ribbons of all the locks in one skinned geometry */
export function hairGeometry(field: BodyField, locks: Lock[], axisNormal?: (p: THREE.Vector3) => THREE.Vector3) {
  const nv = locks.length * (SEG + 1) * 2;
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const col = new Float32Array(nv * 3);
  const hair = new Float32Array(nv * 2);
  const si = new Uint16Array(nv * 4);
  const sw = new Float32Array(nv * 4);
  const idx: number[] = [];
  let v = 0;
  const tan = new THREE.Vector3();
  const wd = new THREE.Vector3();
  for (const L of locks) {
    const base = v;
    for (let k = 0; k <= SEG; k++) {
      const p = L.pts[k];
      const t = k / SEG;
      tan.subVectors(L.pts[Math.min(SEG, k + 1)], L.pts[Math.max(0, k - 1)]).normalize();
      const g = field.grad([p.x, p.y, p.z]);
      const n = axisNormal ? axisNormal(p) : new THREE.Vector3(g[0], g[1], g[2]);
      wd.crossVectors(tan, n).normalize();
      const w = L.width * (1 - 0.55 * t * t);
      const bones = L.bones(t, p);
      for (const s of [-0.5, 0.5]) {
        pos.set([p.x + wd.x * w * s, p.y + wd.y * w * s, p.z + wd.z * w * s], v * 3);
        nor.set([n.x, n.y, n.z], v * 3);
        uv.set([s + 0.5, t], v * 2);
        // roots shaded by the hair over them, each lock a little brighter or darker
        const c = (L.root ?? WHITE_ROOT).clone().lerp(L.tint, Math.min(1, t * 1.3)).multiplyScalar((0.72 + 0.28 * Math.min(1, t * 2.5)) * (0.84 + 0.16 * L.seed));
        col.set([c.r, c.g, c.b], v * 3);
        hair.set([t, L.seed], v * 2);
        bones.forEach(([b, wt], j) => {
          si[v * 4 + j] = b;
          sw[v * 4 + j] = wt;
        });
        v++;
      }
      if (k < SEG) {
        const a = base + k * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aHair', new THREE.BufferAttribute(hair, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx);
  return geo;
}

/**
 * SYLVARA's tail: a full, flowing plume carried out behind her and falling in a soft
 * arc (a forest god's tail, not a horse's fall), russet-chestnut at the root like her
 * coat, warming to cream and gold at the tips where the low sun catches it.
 */
export function sylvanTailLocks(field: BodyField, density: number): Lock[] {
  const r = rng(8642);
  const { chain, skin } = tailChain();
  const locks: Lock[] = [];
  const n = Math.round(640 * density);
  // a real deer's tail: slender and leaf-shaped (widest in the middle, a fine tip), carried
  // down over the rump, wood-brown on top with a white fringe round its edges and white
  // beneath (the owner: the stubby tuft did not look good)
  const rootA = new THREE.Color(0.25, 0.12, 0.045);
  const rootB = new THREE.Color(0.2, 0.095, 0.035);
  const tipA = new THREE.Color(0.3, 0.15, 0.06);
  const tipB = new THREE.Color(0.38, 0.2, 0.08);
  const white = new THREE.Color(0.93, 0.91, 0.86);
  for (let i = 0; i < n; i++) {
    // roots along the first two joints of the tail (its whole slender length)
    const along = r() ** 0.8;
    const seg = along < 0.55 ? 0 : 1;
    const f = seg === 0 ? along / 0.55 : (along - 0.55) / 0.45;
    const a = chain[seg].clone().lerp(chain[seg + 1], seg === 1 ? f * 0.7 : f);
    const tang = chain[seg + 1].clone().sub(chain[seg]).normalize();
    const ang = r() * Math.PI * 2;
    // flat: the hairs fan out to both sides and lie back along the tail
    const rad = 0.006 + r() * 0.018;
    const side = Math.cos(ang);
    const root = a.add(new THREE.Vector3(side * rad * 1.5, Math.sin(ang) * rad * 0.4, 0));
    const under = Math.sin(ang) < -0.3;
    const fringe = Math.abs(side) > 0.85 && r() < 0.3;
    // hanging softly down over the rump, not held out like a flag
    const dir = tang.clone().add(new THREE.Vector3(side * 0.22, -0.95, 0.12));
    // the leaf: short at the root, longest past the middle, a fine point at the tip
    const shape = Math.sin(Math.PI * Math.min(1, 0.12 + along * 0.88)) ** 0.7;
    const len = (0.05 + 0.11 * shape) * (0.85 + r() * 0.3);
    const pts = grow(field, root, dir, len, 0.008, 0.85, r, 0.03);
    const spread = new THREE.Vector3(side, 0, 0).multiplyScalar((0.006 + r() * 0.014) * shape);
    pts.forEach((p, k) => p.addScaledVector(spread, (k / SEG) ** 1.2));
    // (the fringe is a soft cream edge, not bright white strands)
    const tint = under ? white.clone().lerp(tipB, r() * 0.12) : fringe ? white.clone().lerp(tipB, 0.35 + r() * 0.25) : tipA.clone().lerp(tipB, r());
    locks.push({ pts, width: 0.012 + r() * 0.01, bones: skin, tint, root: under || fringe ? white.clone().multiplyScalar(0.85) : rootA.clone().lerp(rootB, r()), seed: r() });
  }
  return locks;
}
