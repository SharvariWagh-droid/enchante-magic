/**
 * NIVARA, the Celestial Ice Guardian, as a snow leopard of the frozen peaks: built in
 * code like the other guardians (an SDF body meshed once and skinned to its skeleton),
 * in thick layered shell fur, smoky white with charcoal rosettes, a white belly, and
 * its long, thick tail ringed in dark. Its magic is ice:
 *
 *   - scales of living ice along its spine and over its shoulders, and a crest of ice
 *     crystals on its brow, lit from within when it awakens;
 *   - pale ice-blue eyes with round pupils and an inner frost light;
 *   - fangs: its jaw opens when it roars, baring four long ivory canines (the kingdom
 *     sends a volley of ice shards out of its roar).
 *
 * It moves like a big cat: a low, smooth, rolling walk, its head carried low and
 * level, its shoulders working; at rest its tail sweeps slowly and its tip curls.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { KingdomQuality } from '../../Kingdom';
import { creatureUniforms, patchCreature } from '../alicorn/shaders';
import { LivingEyes } from '../guardian/eyes';
import { furMaterials, furShells } from '../guardian/fur';
import { buildRig, coarseSkin, restPose, smooth, v3, type Rig } from '../guardian/rig';
import type { FoxControl } from '../fox/IceFox';
import type { StarTrail } from '../fox/starTrail';
import { FANG_LO, FANG_UP, LEOPARD_COLORS, LEOPARD_EYE, LEOPARD_HI, LEOPARD_LO, leopardBones, leopardFur, leopardMarks, leopardPrims, MOUTH, TAIL_SEG } from './anatomy';

/** the fox's controls, plus its roar (0 … 1: the jaw open, the head thrust forward) */
export interface LeopardControl extends FoxControl {
  roar: number;
}
export const leopardControl = (): LeopardControl => ({ reveal: 0, glow: 0, speed: 0, fan: 0, look: null, bow: 0, roar: 0 });

const REVEAL_AT: [number, number, number] = [0, 0.7, 0.5];
/** the charcoal of its markings (linear) */
const MARK = new THREE.Color(0.035, 0.035, 0.045);

function walk(ph: number) {
  const swing = Math.sin(ph * Math.PI * 2);
  const lift = Math.max(0, Math.sin(ph * Math.PI * 2 + Math.PI / 2)) ** 1.5;
  return { swing, lift };
}

/** darken a body's vertex colours where its markings are (rest positions, body space) */
function paintMarks(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!col) return;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const m = leopardMarks([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    if (m <= 0) continue;
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(MARK, Math.min(1, m) * 0.95);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

export class SnowLeopard {
  readonly object = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private u = creatureUniforms();
  private wind = { value: new THREE.Vector3() };
  private eyes: LivingEyes | null = null;
  private iceMat: THREE.MeshPhysicalMaterial | null = null;
  private mouthMesh: THREE.Mesh | null = null;
  private disposables: { dispose(): void }[] = [];
  private light = new THREE.PointLight(0x9fd0ff, 0, 6, 1.6);
  /** (no constellation trail: the ice guardian's trail belonged to the fox) */
  readonly trail: StarTrail | null = null;
  private walkPh = 0;
  private walkK = 0;
  private look = new THREE.Vector2();
  private shift = 0;
  private shiftAt = 4;
  private tmp = new THREE.Vector3();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  readonly steps: THREE.Vector3[] = [];
  private down = [true, true, true, true];

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = leopardBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
    const coat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.8,
      sheen: 1,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0.82, 0.84, 1),
      envMapIntensity: 0.7,
    });
    patchCreature(coat, this.u, { key: 'nivara-leopard-coat', ao: true, breath: true, grain: true, frost: true, rim: 0.16, inner: 0.05, tint: [0.92, 0.94, 1.08], revealAt: REVEAL_AT, revealSpan: 1.8 });
    const cell = q.tier >= 2 ? 0.0085 : q.tier === 1 ? 0.0105 : 0.013;
    const rig = await buildRig(defs, leopardPrims(B), LEOPARD_LO, LEOPARD_HI, cell, LEOPARD_COLORS, coat, q.shadows);
    this.rig = rig;
    paintMarks(rig.skin.geometry);
    this.body.add(rig.skin);
    this.disposables.push(rig.skin.geometry, coat);

    // ---- fur: thick shells over a coarser copy of the body, carrying the same markings
    const shells = q.tier >= 2 ? 7 : q.tier === 1 ? 5 : 3;
    const furBase = await coarseSkin(rig, LEOPARD_LO, LEOPARD_HI, cell * 1.6, LEOPARD_COLORS, coat, leopardFur);
    paintMarks(furBase.geometry);
    const mats = furMaterials(this.u, {
      key: 'nivara-leopard',
      shells,
      density: 190,
      root: new THREE.Color(0.55, 0.56, 0.64),
      tip: new THREE.Color(1.02, 1.02, 1.06),
      sheen: new THREE.Color(0.8, 0.84, 1.0),
      droop: 0.3,
      rim: new THREE.Color(0.6, 0.8, 1.3),
      revealAt: REVEAL_AT,
      revealSpan: 1.8,
      wind: this.wind,
    });
    for (const s of furShells(furBase, mats, q.shadows)) this.body.add(s);
    this.disposables.push(furBase.geometry, ...mats);

    const head = rig.bones[B.head];
    const headAt = v3(defs[B.head].at);
    const jaw = rig.bones[B.jaw];
    const jawAt = v3(defs[B.jaw].at);
    this.buildMouth(head, headAt, jaw, jawAt);
    this.buildIce(rig, B, defs);
    this.buildWhiskers(head, headAt);

    // ---- eyes: a snow leopard's pale eyes, ice-blue here, with round pupils
    this.eyes = new LivingEyes(
      {
        r: 0.019,
        inset: 0.36,
        rimW: 0.18,
        glint: 0.16,
        iris: {
          inner: 'rgb(226,246,255)',
          mid: 'rgb(130,200,236)',
          outer: 'rgb(58,120,176)',
          fibre: 'rgba(235,250,255,1)',
          limbal: 'rgb(16,30,52)',
          sclera: 'rgb(30,38,56)',
          pupil: { kind: 'round', r: 0.3 },
          size: 0.48,
          seed: 41,
        },
        glow: new THREE.Color(0.4, 0.8, 1.4),
        glowK: 0.9,
        shape: [1.32, 0.95],
        lid: new THREE.Color(0.05, 0.05, 0.06),
        open: 0.9,
      },
      [1, -1].map((sx) => ({
        at: v3([LEOPARD_EYE[0] * sx, LEOPARD_EYE[1], LEOPARD_EYE[2]]).sub(headAt),
        gaze: new THREE.Vector3(0.36 * sx, 0.04, 0.93),
        tilt: -sx * 0.12,
      })),
    );
    head.add(this.eyes.group);
    this.disposables.push(this.eyes);

    this.light.position.set(0, 0.95, 0.85);
    this.body.add(this.light);
    this.object.add(this.body);
  }

  /** the fangs (four ivory canines and a row of small teeth), the dark mouth, the tongue */
  private buildMouth(head: THREE.Bone, headAt: THREE.Vector3, jaw: THREE.Bone, jawAt: THREE.Vector3) {
    const toothMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.92, 0.89, 0.8), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
    const fang = new THREE.ConeGeometry(0.0085, 0.04, 10, 1);
    fang.translate(0, -0.02, 0);
    const small = new THREE.ConeGeometry(0.0055, 0.022, 8, 1);
    small.translate(0, -0.011, 0);
    for (const sx of [1, -1]) {
      // upper canines: long, pointing down and a little back
      const up = new THREE.Mesh(fang, toothMat);
      up.position.copy(v3([FANG_UP[0] * sx, FANG_UP[1], FANG_UP[2]]).sub(headAt));
      up.rotation.set(-0.12, 0, sx * 0.05);
      head.add(up);
      // lower canines: shorter, pointing up, on the jaw
      const lo = new THREE.Mesh(fang, toothMat);
      lo.scale.setScalar(0.7);
      lo.position.copy(v3([FANG_LO[0] * sx, FANG_LO[1] - 0.004, FANG_LO[2] - 0.012]).sub(jawAt));
      lo.rotation.set(Math.PI + 0.15, 0, sx * 0.05);
      jaw.add(lo);
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Mesh(small, toothMat);
        t.position.copy(v3([sx * (0.012 - i * 0.006), FANG_UP[1] + 0.002, FANG_UP[2] + 0.004]).sub(headAt));
        head.add(t);
      }
    }
    // the mouth's dark interior (it shows only when the jaw drops) and the tongue
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.18, 0.03, 0.04), roughness: 0.6 }));
    inner.scale.set(0.04, 0.02, 0.05);
    inner.position.copy(v3([MOUTH[0], MOUTH[1] - 0.002, MOUTH[2] - 0.045]).sub(headAt));
    head.add(inner);
    this.mouthMesh = inner;
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.62, 0.22, 0.26), roughness: 0.35, clearcoat: 0.6 }));
    tongue.scale.set(0.03, 0.009, 0.05);
    tongue.position.copy(v3([0, 0.682, 0.745]).sub(jawAt));
    jaw.add(tongue);
    this.disposables.push(toothMat, fang, small, inner.geometry, inner.material as THREE.Material, tongue.geometry, tongue.material as THREE.Material);
  }

  /** scales of living ice along its spine and over its shoulders, and a crest on its brow */
  private buildIce(rig: Rig, B: Record<string, number>, defs: ReturnType<typeof leopardBones>) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.72, 0.88, 1.0),
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 0.8,
      iridescenceIOR: 1.35,
      emissive: new THREE.Color(0.35, 0.7, 1.4),
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.9,
      envMapIntensity: 2.4,
      flatShading: true,
    });
    this.iceMat = mat;
    // one scale: a flat, six-sided plate of ice, pointed toward the tail, overlapping the next
    const plate = new THREE.CylinderGeometry(1, 1, 0.22, 6, 1);
    plate.scale(1, 1, 1.5);
    const byBone = new Map<string, THREE.BufferGeometry[]>();
    const put = (bone: string, at: [number, number, number], size: number, rx: number, rz = 0) => {
      const g = plate.clone();
      const m = new THREE.Matrix4().compose(
        v3(at).sub(v3(defs[B[bone]].at)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)),
        new THREE.Vector3(size, size, size),
      );
      g.applyMatrix4(m);
      (byBone.get(bone) ?? byBone.set(bone, []).get(bone)!).push(g);
    };
    // along the spine: a ridge of overlapping scales from the shoulders to the tail root,
    // with a smaller scale either side of each (the back's top, plus its fur)
    const back = (z: number) => {
      if (z > 0.08) return { bone: 'chest', y: 0.6 + 0.19 * Math.sqrt(Math.max(0, 1 - ((z - 0.24) / 0.24) ** 2)) + 0.05 };
      if (z > -0.3) return { bone: 'spine', y: 0.57 + 0.155 + 0.05 };
      return { bone: 'root', y: 0.6 + 0.165 * Math.sqrt(Math.max(0, 1 - ((z + 0.44) / 0.19) ** 2)) + 0.05 };
    };
    for (let i = 0; i < 13; i++) {
      const z = 0.36 - i * 0.075;
      const { bone, y } = back(z);
      const s = 0.036 - Math.abs(i - 5) * 0.0015;
      put(bone, [0, y, z], s, -0.12);
      if (i > 0 && i < 12) for (const sx of [1, -1]) put(bone, [sx * 0.055, y - 0.016, z - 0.03], s * 0.75, -0.12, sx * 0.5);
    }
    // over each shoulder, a small fan of scales
    for (const sx of [1, -1])
      for (const [dy, dz, s] of [
        [0.0, 0.0, 0.03],
        [-0.05, 0.035, 0.025],
        [-0.045, -0.04, 0.024],
      ] as const)
        put(sx > 0 ? 'shR' : 'shL', [sx * 0.165, 0.66 + dy, 0.33 + dz], s, -0.2, sx * 1.1);
    // the brow: a crest of three ice crystals
    const crest = new THREE.OctahedronGeometry(1, 0);
    crest.scale(0.3, 1, 0.3);
    for (const [x, y, z, s, rz] of [
      [0, 0.855, 0.66, 0.035, 0],
      [0.026, 0.846, 0.655, 0.022, -0.45],
      [-0.026, 0.846, 0.655, 0.022, 0.45],
    ] as const) {
      const g = crest.clone();
      g.applyMatrix4(new THREE.Matrix4().compose(v3([x, y, z]).sub(v3(defs[B.head].at)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, rz)), new THREE.Vector3(s, s, s)));
      (byBone.get('head') ?? byBone.set('head', []).get('head')!).push(g);
    }
    for (const [bone, geos] of byBone) {
      const g = mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x)));
      geos.forEach((x) => x.dispose());
      if (!g) continue;
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      rig.bones[B[bone]].add(m);
      this.disposables.push(g);
    }
    plate.dispose();
    crest.dispose();
    this.disposables.push(mat);
  }

  /** long white whiskers either side of the muzzle */
  private buildWhiskers(head: THREE.Bone, headAt: THREE.Vector3) {
    const pts: number[] = [];
    for (const sx of [1, -1])
      for (let i = 0; i < 6; i++) {
        const a = v3([sx * 0.03, 0.71 - i * 0.005, 0.8 - i * 0.004]).sub(headAt);
        const spread = (i - 2.5) * 0.12;
        const dir = new THREE.Vector3(sx * 0.95, 0.05 + spread * 0.4, -0.15 + spread * 0.2).normalize();
        const len = 0.1 + (i % 3) * 0.015;
        const mid = a.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, -0.006, 0));
        const end = a.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, -0.02, 0));
        pts.push(a.x, a.y, a.z, mid.x, mid.y, mid.z, mid.x, mid.y, mid.z, end.x, end.y, end.z);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(0.95, 0.96, 1.0), transparent: true, opacity: 0.75 });
    const lines = new THREE.LineSegments(g, m);
    lines.frustumCulled = false;
    head.add(lines);
    this.disposables.push(g, m);
  }

  headPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 0.75, 0.64);
    return r.bones[r.B.head].getWorldPosition(out);
  }

  /** its open mouth (world), where the ice it throws comes from */
  mouthPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 0.7, 0.8);
    const h = r.bones[r.B.head];
    return h.localToWorld(out.copy(v3(MOUTH)).sub(v3(leopardBones()[r.B.head].at)).add(new THREE.Vector3(0, 0, 0.04)));
  }

  update(dt: number, t: number, c: FoxControl & { roar?: number }) {
    const r = this.rig;
    if (!r) return;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uGlow.value = c.glow;
    u.uEdge.value = 1 - 0.9 * (c.leaving ?? 0);
    u.uBreath.value = (0.005 + 0.004 * this.walkK) * Math.sin(t * ((Math.PI * 2) / (3.6 - 1.2 * this.walkK)));
    restPose(r);
    const B = r.B;
    const bn = r.bones;
    const rot = (n: string, x: number, y = 0, z = 0) => {
      this.e.set(x, y, z, 'YXZ');
      bn[B[n]].quaternion.setFromEuler(this.e);
    };
    const roar = smooth(c.roar ?? 0);

    // ---- gait: a big cat's low, rolling walk
    const wantWalk = THREE.MathUtils.clamp(c.speed / 1.2, 0, 1);
    this.walkK += (wantWalk - this.walkK) * Math.min(1, dt * 4);
    const wk = this.walkK;
    if (c.speed > 0.01) this.walkPh = (this.walkPh + dt * (0.75 + c.speed * 0.55)) % 1;
    if (t > this.shiftAt) {
      this.shift = this.shift === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      this.shiftAt = t + 4 + Math.random() * 5;
    }
    const idle = 1 - wk;
    const legsDef = [
      { a: 'shL', b: 'elL', cc: 'wrL', d: 'pwL', front: true, off: 0 },
      { a: 'shR', b: 'elR', cc: 'wrR', d: 'pwR', front: true, off: 0.5 },
      { a: 'hpL', b: 'knL', cc: 'hkL', d: 'hfL', front: false, off: 0.75 },
      { a: 'hpR', b: 'knR', cc: 'hkR', d: 'hfR', front: false, off: 0.25 },
    ];
    const bow = smooth(c.bow);
    this.steps.length = 0;
    legsDef.forEach((L, i) => {
      const { swing, lift } = walk((this.walkPh + L.off) % 1);
      if (L.front) {
        // (it braces its forelegs when it roars)
        rot(L.a, -swing * 0.36 * wk - bow * 0.3 - roar * 0.12, 0, 0);
        rot(L.b, -lift * 0.3 * wk + bow * 0.3 + roar * 0.1, 0, 0);
        rot(L.cc, lift * 1.0 * wk + bow * 0.15, 0, 0);
        rot(L.d, lift * 0.5 * wk, 0, 0);
      } else {
        const shift = idle * (this.shift === (i === 2 ? -1 : 1) ? 1 : 0) * 0.5;
        rot(L.a, swing * 0.34 * wk + bow * 0.12, 0, 0);
        rot(L.b, -lift * 0.45 * wk - shift * 0.15, 0, 0);
        rot(L.cc, lift * 0.85 * wk + shift * 0.25, 0, 0);
        rot(L.d, lift * 0.5 * wk + shift * 0.3, 0, 0);
      }
      const isDown = lift < 0.05;
      if (isDown && !this.down[i] && wk > 0.3) this.steps.push(bn[B[L.d]].getWorldPosition(new THREE.Vector3()));
      this.down[i] = isDown;
    });

    // ---- body: low and smooth, the shoulders rolling with the stride
    const root = bn[B.root];
    root.position.y += -0.01 * wk * Math.abs(Math.sin(this.walkPh * Math.PI * 4)) - 0.05 * bow;
    root.position.x += Math.sin(t * 0.3) * 0.008 * idle + this.shift * 0.01 * idle;
    this.e.set(0.03 * bow, Math.sin(this.walkPh * Math.PI * 2) * 0.04 * wk, Math.sin(t * 0.3) * 0.008 * idle + Math.sin(this.walkPh * Math.PI * 2) * 0.02 * wk, 'YXZ');
    root.quaternion.setFromEuler(this.e);
    rot('chest', -roar * 0.08, -Math.sin(this.walkPh * Math.PI * 2) * 0.06 * wk, 0);

    // ---- head and neck: watching you, low and steady; thrust forward when it roars
    let yaw = Math.sin(t * 0.19) * 0.16 + Math.sin(t * 0.53 + 1) * 0.05;
    let pit = Math.sin(t * 0.33) * 0.04;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const dx = local.x;
      const dy = local.y - 0.75;
      const dz = local.z - 0.64;
      yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.1, 1.1) + yaw * 0.25;
      pit = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, -0.45, 0.4);
    }
    this.look.x += (yaw - this.look.x) * Math.min(1, dt * 2.2);
    this.look.y += (pit - this.look.y) * Math.min(1, dt * 2.2);
    const tilt = (Math.sin(t * 0.37) * 0.08 + Math.sin(t * 1.01 + 2) * 0.03) * idle * (1 - roar);
    rot('neck', 0.02 + bow * 0.45 + this.look.y * 0.35 + roar * 0.12, this.look.x * 0.45, 0);
    rot('head', this.look.y * 0.55 + bow * 0.25 - roar * 0.3, this.look.x * 0.5, tilt);
    // the jaw: closed, a breath of an opening at rest, wide when it roars
    rot('jaw', 0.02 + 0.015 * Math.max(0, Math.sin(t * 0.7)) + roar * 0.62, 0, 0);
    if (this.mouthMesh) this.mouthMesh.visible = roar > 0.03;

    // ---- ears: alert, swivelling; flattened back when it roars
    const flick = (k: number) => Math.max(0, Math.sin(t * 0.79 + k * 2.3)) ** 14 * 0.5;
    rot('earL', -0.05 + flick(1) * 0.3 + roar * 0.5, 0.12 + Math.sin(t * 0.5) * 0.14 + this.look.x * 0.3 - roar * 0.4, -flick(1) * 0.25);
    rot('earR', -0.05 + flick(2) * 0.3 + roar * 0.5, -0.12 + Math.sin(t * 0.5 + 1.7) * 0.14 + this.look.x * 0.3 + roar * 0.4, flick(2) * 0.25);

    // ---- the great tail: a slow heavy sweep rolling out to the tip, which curls; raised
    // and lashing when it roars (`fan`: its magic, lifting the tail)
    const lift = smooth(Math.min(1, c.fan));
    for (let s = 0; s < TAIL_SEG; s++) {
      const w = 0.4 + s * 0.22;
      const sway = Math.sin(t * (0.55 + roar * 1.2) - s * 0.6) * 0.16 * w * (1 + wk * 0.4 + roar * 0.6);
      const curl = s >= TAIL_SEG - 2 ? 0.18 + 0.12 * Math.sin(t * 0.8 - s) : 0;
      rot(`t${s}`, (s === 0 ? -0.15 * lift - 0.1 * roar : -0.05 * lift) - curl, sway, 0);
    }

    // ---- eyes, ice, light, wind in the fur
    this.eyes?.update(t, Math.max(c.glow, roar), null, (1 - c.reveal) * 0.6 + bow * 0.3 + roar * 0.2);
    if (this.iceMat) this.iceMat.emissiveIntensity = 0.3 + 2.2 * Math.max(c.glow, roar);
    this.light.intensity = 4 * Math.max(c.glow, roar) * c.reveal;
    this.wind.value.set(Math.sin(t * 0.7) * 0.12, 0, -0.3 * wk - 0.05);
    this.object.updateMatrixWorld(true);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.rig = null;
  }
}
