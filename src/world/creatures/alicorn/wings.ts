/**
 * Feathered wings. Each wing is a three-bone arm (humerus, forearm, hand) in the
 * wing's own plane, carrying individually placed feathers in anatomical tracts:
 * primaries on the hand, secondaries on the forearm, tertials and scapulars by
 * the body, then greater, median, lesser and marginal coverts layered over them,
 * and the alula at the wrist. Every frame the arm's joint angles blend from folded
 * (the hand tucked back, feathers lying back along the body) to spread, the wing
 * plane rolls for the flap, the tips bend with the air, and each feather's matrix
 * is rebuilt from where it sits on the arm.
 */
import * as THREE from 'three';
import { rng } from '../../Kingdom';
import type { BodyField } from '../sdfMesh';
import { WING_ROOT } from './anatomy';
import { patchCreature, type CreatureUniforms } from './shaders';
import { featherTexture } from './textures';

interface Feather {
  /** 0 humerus, 1 forearm, 2 hand */
  seg: number;
  s: number;
  len: number;
  wid: number;
  /** angle from the segment's direction when spread (negative: toward the trailing edge) */
  ang: number;
  /** absolute in-plane angle when folded */
  fold: number;
  layer: number;
  /** order within its row (stacking) */
  order: number;
  /** base pushed toward the leading edge (m) */
  lead: number;
}

const L1 = 0.42;
const L2 = 0.62;
const L3 = 0.52;

function tracts(): Feather[] {
  const r = rng(404);
  const f: Feather[] = [];
  const jitter = (a: number) => a + (r() - 0.5) * 0.04;
  // primaries: fan from trailing (inner) to along the hand (outer)
  const pLen = [0.7, 0.73, 0.77, 0.81, 0.85, 0.89, 0.93, 0.97, 0.99, 0.96, 0.86];
  pLen.forEach((len, i) => {
    const k = i / (pLen.length - 1);
    f.push({ seg: 2, s: 0.06 + k * 0.94, len, wid: 0.13, ang: jitter(-1.42 + 1.36 * k ** 1.25), fold: -1.5 + 0.05 * k, layer: 0, order: pLen.length - i, lead: 0 });
  });
  // secondaries: along the forearm, all toward the trailing edge
  for (let i = 0; i < 14; i++) {
    const k = i / 13;
    f.push({ seg: 1, s: 0.03 + k * 0.95, len: 0.64 + 0.04 * k, wid: 0.15, ang: jitter(-1.6 + 0.12 * k), fold: -1.53 - 0.03 * k, layer: 0, order: 14 - i, lead: 0 });
  }
  // tertials: by the elbow, long and broad
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    f.push({ seg: 0, s: 0.4 + k * 0.58, len: 0.5 + 0.12 * k, wid: 0.16, ang: jitter(-1.72), fold: -1.56, layer: 0.5, order: i, lead: 0 });
  }
  // greater coverts over every flight feather
  for (let i = 0; i < 14; i++) {
    const k = i / 13;
    f.push({ seg: 1, s: 0.02 + k * 0.95, len: 0.3, wid: 0.12, ang: jitter(-1.5), fold: -1.52, layer: 1, order: 14 - i, lead: 0.01 });
  }
  for (let i = 0; i < 10; i++) {
    const k = i / 9;
    f.push({ seg: 2, s: 0.04 + k * 0.88, len: 0.34 - 0.08 * k, wid: 0.11, ang: jitter(-1.3 + 0.9 * k), fold: -1.5, layer: 1, order: 10 - i, lead: 0.01 });
  }
  // median coverts
  for (let i = 0; i < 20; i++) {
    const k = i / 19;
    const seg = k < 0.3 ? 0 : 1;
    const s = seg === 0 ? 0.3 + (k / 0.3) * 0.65 : ((k - 0.3) / 0.7) * 0.97;
    f.push({ seg, s, len: 0.19, wid: 0.09, ang: jitter(-1.45), fold: -1.5, layer: 2, order: i, lead: 0.025 });
  }
  // lesser coverts: the rounded front of the wing
  for (let i = 0; i < 30; i++) {
    const k = i / 29;
    const seg = k < 0.3 ? 0 : k < 0.82 ? 1 : 2;
    const s = seg === 0 ? 0.15 + (k / 0.3) * 0.8 : seg === 1 ? ((k - 0.3) / 0.52) * 0.98 : ((k - 0.82) / 0.18) * 0.6;
    f.push({ seg, s, len: 0.12, wid: 0.075, ang: jitter(-1.25), fold: -1.45, layer: 3, order: i, lead: 0.045 });
  }
  // marginal coverts along the leading edge
  for (let i = 0; i < 34; i++) {
    const k = i / 33;
    const seg = k < 0.28 ? 0 : k < 0.8 ? 1 : 2;
    const s = seg === 0 ? 0.1 + (k / 0.28) * 0.85 : seg === 1 ? ((k - 0.28) / 0.52) * 0.98 : ((k - 0.8) / 0.2) * 0.85;
    f.push({ seg, s, len: 0.075, wid: 0.06, ang: jitter(-0.95), fold: -1.3, layer: 4, order: i, lead: 0.06 });
  }
  // scapulars: from the back over the root of the wing
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    f.push({ seg: 0, s: k * 0.45, len: 0.3 + 0.16 * k, wid: 0.13, ang: jitter(-1.85 + 0.1 * k), fold: -1.6, layer: 3.5, order: i, lead: 0.02 });
  }
  // alula at the wrist
  for (let i = 0; i < 3; i++) f.push({ seg: 2, s: 0.02 + i * 0.03, len: 0.15 - i * 0.025, wid: 0.06, ang: 0.35 - i * 0.2, fold: -1.2, layer: 2.5, order: i, lead: 0.03 });
  return f;
}

function featherGeometry(flipU: boolean) {
  const g = new THREE.PlaneGeometry(1, 1, 2, 8);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    // arched along its length, cambered across
    p.setZ(i, -0.09 * y * y + 0.05 * (1 - 4 * x * x) * Math.min(1, y * 4));
    if (flipU) uv.setX(i, 1 - uv.getX(i));
  }
  g.computeVertexNormals();
  return g;
}

export interface WingPose {
  /** 0 folded … 1 spread */
  spread: number;
  /** flap amplitude 0 … 1 */
  flap: number;
  /** flaps per second */
  rate: number;
}

const lerpA = (a: number, b: number, t: number) => a + (b - a) * t;

/** another creature's wings: where they root, their feathers' colours, their size */
export interface WingOptions {
  /** the shoulder joint (body space) */
  root?: [number, number, number];
  /** colour of a feather by its layer (0 flight feathers … 3 lesser coverts) */
  color?: (layer: number, r: () => number) => THREE.Color;
  /** uniform size */
  scale?: number;
  /** shader key and creature patch extras (e.g. lightning veins) */
  key?: string;
  storm?: boolean;
  iridescence?: number;
  sheen?: THREE.Color;
  /** strength of the sheen (default 0.7); a strong pale sheen washes dark feathers out */
  sheenK?: number;
}

export class Wings {
  readonly group = new THREE.Group();
  readonly tips = [new THREE.Vector3(), new THREE.Vector3()];
  private feathers = tracts();
  private meshes: THREE.InstancedMesh[] = [];
  private arms: THREE.InstancedMesh;
  private phase = 0;
  private prevRoll = 0;
  private bend = 0;
  private tex = featherTexture();
  private m = new THREE.Matrix4();
  private v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  constructor(
    u: CreatureUniforms,
    coat: THREE.Material,
    shadows: boolean,
    private field: BodyField,
    private o: WingOptions = {},
  ) {
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.5,
      sheen: o.sheenK ?? 0.7,
      sheenRoughness: 0.4,
      sheenColor: o.sheen ?? new THREE.Color(0.78, 0.8, 1.0),
      iridescence: o.iridescence ?? 0.55,
      iridescenceIOR: 1.35,
      iridescenceThicknessRange: [220, 520],
      envMapIntensity: 1,
    });
    patchCreature(mat, u, { key: o.key ?? 'feather', instanced: true, inner: 0.1, rim: 0.12, storm: o.storm });
    const r = rng(9);
    const colors = this.feathers.map((f) => {
      if (o.color) return o.color(f.layer, r);
      // flight feathers carry the iridescent blue-lavender of the tips; coverts are pearl
      const tint = f.layer < 1 ? 0.2 + 0.12 * r() : f.layer < 2 ? 0.1 + 0.06 * r() : 0.04 * r();
      const lav = r() < 0.5;
      return new THREE.Color(1 - tint * (lav ? 0.6 : 1.0), 1 - tint * (lav ? 1.0 : 0.6), 1);
    });
    for (const side of [0, 1]) {
      const im = new THREE.InstancedMesh(featherGeometry(side === 1), mat, this.feathers.length);
      im.frustumCulled = false;
      im.castShadow = shadows;
      im.receiveShadow = shadows;
      colors.forEach((c, i) => im.setColorAt(i, c));
      this.meshes.push(im);
      this.group.add(im);
    }
    // the arm itself: covered, so a simple tapered limb under the feathers
    const armGeo = new THREE.CylinderGeometry(0.75, 1, 1, 10, 1);
    armGeo.translate(0, 0.5, 0);
    this.arms = new THREE.InstancedMesh(armGeo, coat, 6);
    this.arms.frustumCulled = false;
    this.arms.castShadow = shadows;
    this.group.add(this.arms);
  }

  update(dt: number, p: WingPose) {
    const sp = THREE.MathUtils.clamp(p.spread, 0, 1);
    this.phase += dt * p.rate * Math.PI * 2;
    const flapS = Math.sin(this.phase);
    const up = Math.max(0, Math.cos(this.phase));
    // joint angles in the wing plane (from the span axis toward the leading edge)
    const a1 = lerpA(-1.32, 0.16, sp);
    const a2 = lerpA(1.47, -0.1 - 0.25 * p.flap * up, sp);
    const a3 = lerpA(-1.52, 0.02 - 0.5 * p.flap * up, sp);
    // the plane rolls from folded (down along the side) to spread, plus the flap
    const roll = lerpA(-1.22, 0.2, sp) + p.flap * sp * (0.15 + 0.72 * flapS);
    const vel = dt > 0 ? (roll - this.prevRoll) / dt : 0;
    this.prevRoll = roll;
    this.bend += (THREE.MathUtils.clamp(-vel * 0.05, -0.3, 0.3) + 0.05 * sp - this.bend) * Math.min(1, dt * 10);
    const pitch = -0.12 * p.flap * flapS * sp;
    const U = new THREE.Vector3(Math.cos(roll), Math.sin(roll), 0);
    const Vf = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const N = new THREE.Vector3().crossVectors(Vf, U).normalize();
    const V = new THREE.Vector3().crossVectors(U, N).normalize();
    const lift = 0.035 + 0.05 * (1 - sp);
    const S = new THREE.Vector2(0, 0);
    const E = new THREE.Vector2(Math.cos(a1), Math.sin(a1)).multiplyScalar(L1);
    const W = E.clone().add(new THREE.Vector2(Math.cos(a2), Math.sin(a2)).multiplyScalar(L2));
    const T = W.clone().add(new THREE.Vector2(Math.cos(a3), Math.sin(a3)).multiplyScalar(L3));
    const joints = [S, E, W, T];
    const segA = [a1, a2, a3];
    const bend = this.bend;

    for (const side of [0, 1]) {
      const sx = side === 0 ? 1 : -1;
      const root = this.o.root ?? WING_ROOT;
      const R = new THREE.Vector3((root[0] + 0.06 * (1 - sp)) * sx, root[1] - 0.03 * (1 - sp), root[2]);
      const Us = U.clone().setX(U.x * sx);
      const Vs = V.clone().setX(V.x * sx);
      const Ns = N.clone().setX(N.x * sx);
      const k = this.o.scale ?? 1;
      const map = (u: number, v: number, off: number, out: THREE.Vector3) =>
        out
          .copy(R)
          .addScaledVector(Us, u * k)
          .addScaledVector(Vs, v * k)
          .addScaledVector(Ns, (bend * u * u + off + lift) * k);
      const im = this.meshes[side];
      const [B, Tp, X, Y] = this.v;
      this.feathers.forEach((f, i) => {
        const j0 = joints[f.seg];
        const j1 = joints[f.seg + 1];
        const a = segA[f.seg];
        const bu = j0.x + (j1.x - j0.x) * f.s + Math.cos(a + Math.PI / 2) * f.lead;
        const bv = j0.y + (j1.y - j0.y) * f.s + Math.sin(a + Math.PI / 2) * f.lead;
        const ang = lerpA(f.fold, a + f.ang, sp);
        const tu = bu + Math.cos(ang) * f.len;
        const tv = bv + Math.sin(ang) * f.len;
        const off = f.layer * 0.012 + f.order * 0.0009;
        map(bu, bv, off, B);
        map(tu, tv, off, Tp);
        // a folding wing lies on the body: its feathers rest on the coat, not in it
        if (sp < 0.97) {
          const gap = 0.02 + f.layer * 0.012 + f.order * 0.0006;
          this.rest(B, gap);
          this.rest(Tp, gap + 0.01);
        }
        Y.subVectors(Tp, B);
        X.crossVectors(Y, Ns).normalize().multiplyScalar(f.wid * k);
        const Z = this.v[4].copy(Ns).multiplyScalar(f.len * 0.5 * k);
        this.m.makeBasis(X, Y, Z).setPosition(B);
        im.setMatrixAt(i, this.m);
        if (i === 9) this.tips[side].copy(Tp);
      });
      im.instanceMatrix.needsUpdate = true;
      // the arm bones under the coverts
      for (let s = 0; s < 3; s++) {
        const a3d = map(joints[s].x, joints[s].y, 0.004, this.v[0].clone());
        const b3d = map(joints[s + 1].x, joints[s + 1].y, 0.004, this.v[1].clone());
        const dir = b3d.clone().sub(a3d);
        const len = dir.length();
        const rad = [0.05, 0.036, 0.024][s] * k;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        this.m.compose(a3d, q, new THREE.Vector3(rad, len, rad));
        this.arms.setMatrixAt(side * 3 + s, this.m);
      }
    }
    this.arms.instanceMatrix.needsUpdate = true;
  }

  private rest(p: THREE.Vector3, gap: number) {
    const d = this.field.dist([p.x, p.y, p.z]);
    if (d >= gap) return;
    const g = this.field.grad([p.x, p.y, p.z], 0.01);
    p.x += g[0] * (gap - d);
    p.y += g[1] * (gap - d);
    p.z += g[2] * (gap - d);
  }

  dispose() {
    this.tex.dispose();
    for (const im of this.meshes) {
      im.geometry.dispose();
      (im.material as THREE.Material).dispose();
      im.dispose();
    }
    this.arms.geometry.dispose();
    this.arms.dispose();
  }
}
