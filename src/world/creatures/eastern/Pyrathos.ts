/**
 * PYRATHOS, the Eternal Fire Dragon: an Eastern dragon built like the other
 * guardians (an SDF body meshed once and skinned to a chain of spine bones),
 * wearing overlapping crimson-and-obsidian scales whose seams glow with molten
 * light, a rising mane of flame (shell strands that burn toward their tips),
 * backswept golden horns, long whiskers that drift in its own heat, and molten
 * gold eyes with slit pupils.
 *
 * Powerful and unhurried: its raised neck holds still while the long body behind
 * it coils and slowly undulates; its head moves with weight; it breathes.
 */
import * as THREE from 'three';
import type { KingdomQuality } from '../../Kingdom';
import { creatureUniforms, patchCreature } from '../alicorn/shaders';
import { LivingEyes } from '../guardian/eyes';
import { furMaterials, furShells } from '../guardian/fur';
import { buildRig, coarseSkin, restPose, smooth, v3, type Rig } from '../guardian/rig';
import { AXIS_Y, DRAGON_COLORS, DRAGON_EYE, DRAGON_HI, DRAGON_LO, dragonBeard, dragonBones, dragonMane, dragonPrims, FRONT_I, HIND_I, ROOT_I, SPINE_N } from './anatomy';

export interface DragonControl {
  /** 0 … 1: materialising (from the head back) */
  reveal: number;
  /** inner fire: eyes, scale seams, mane, aura (0 … 1) */
  glow: number;
  /** the neck raised high, head lifted to the sky (0 … 1) */
  rear: number;
  /** the jaw open (0 … 1) */
  jaw: number;
  /** a lowered head (0 … 1) */
  bow: number;
  /** where it looks (world space) */
  look: THREE.Vector3 | null;
}

export const dragonControl = (): DragonControl => ({ reveal: 0, glow: 0, rear: 0, jaw: 0, bow: 0, look: null });

const REVEAL_AT: [number, number, number] = [0, AXIS_Y, 0.4];

/**
 * The same Eastern dragon, two guardians: PYRATHOS of the volcano ('fire'), and
 * NERATHYS of the deep ('sea'): pearl-silver scales with a mother-of-pearl
 * sheen, translucent aqua fins along her back that glow at their tips, a
 * silver-white beard, ice-blue slit eyes and a cold sea-light inside her.
 */
export type DragonStyle = 'fire' | 'sea';

/** NERATHYS' colours per material channel (linear) */
const SEA_COLORS: [number, number, number][] = [
  [0.62, 0.68, 0.74], // pearl-silver scales
  [0.36, 0.48, 0.58], // brows and spikes: blue-grey horn
  [0.4, 0.62, 0.72], // tail plates: sea-glass
  [0.5, 0.56, 0.62], // claws
  [0.05, 0.08, 0.1], // eye rims
  [0.25, 0.55, 0.7], // aquamarine
  [0.86, 0.88, 0.9], // pale horn and teeth
];

export class Pyrathos {
  constructor(readonly style: DragonStyle = 'fire') {}
  readonly object = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private u = creatureUniforms();
  private wind = { value: new THREE.Vector3() };
  private eyes: LivingEyes | null = null;
  private whiskers: THREE.Object3D[] = [];
  private disposables: { dispose(): void }[] = [];
  private light = new THREE.PointLight(0xff7a2a, 0, 9, 1.5);
  private look = new THREE.Vector2();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private tmp = new THREE.Vector3();
  private m = new THREE.Matrix4();

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = dragonBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
    const sea = this.style === 'sea';
    const COLORS = sea ? SEA_COLORS : DRAGON_COLORS;
    const coat = sea
      ? new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.22,
          metalness: 0.35,
          clearcoat: 0.8,
          clearcoatRoughness: 0.12,
          envMapIntensity: 1.1,
          iridescence: 0.75,
          iridescenceIOR: 1.35,
          iridescenceThicknessRange: [220, 520],
          sheen: 0.4,
          sheenColor: new THREE.Color(0.6, 0.85, 1.0),
        })
      : new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.38,
          metalness: 0.45,
          clearcoat: 0.35,
          clearcoatRoughness: 0.3,
          envMapIntensity: 0.55,
          sheen: 0.1,
          sheenColor: new THREE.Color(0.8, 0.3, 0.1),
        });
    patchCreature(coat, this.u, { key: sea ? 'nerathys-coat' : 'pyrathos-coat', ao: true, breath: true, scales: sea ? { axisY: AXIS_Y, size: 0.115, seam: [0.25, 1.1, 1.6], belly: [0.15, 0.55, 0.85] } : { axisY: AXIS_Y, size: 0.115 }, tint: sea ? [0.3, 0.9, 1.4] : [1.4, 0.38, 0.08], revealAt: REVEAL_AT, revealSpan: 7.5 });
    const cell = q.tier >= 2 ? 0.0145 : q.tier === 1 ? 0.018 : 0.023;
    const rig = await buildRig(defs, dragonPrims(B), DRAGON_LO, DRAGON_HI, cell, COLORS, coat, q.shadows);
    this.rig = rig;
    this.body.add(rig.skin);
    this.disposables.push(rig.skin.geometry, coat);

    // ---- the mane of flame: strands that rise like fire and burn toward their tips
    const shells = q.tier >= 2 ? 7 : q.tier === 1 ? 5 : 3;
    const maneBase = await coarseSkin(rig, DRAGON_LO, DRAGON_HI, cell * 1.8, COLORS, coat, dragonMane);
    // (NERATHYS: translucent aqua fins that glow toward their tips, like light in deep water)
    const mats = furMaterials(this.u, {
      key: sea ? 'nerathys-fins' : 'pyrathos-mane',
      shells,
      density: sea ? 130 : 170,
      root: sea ? new THREE.Color(0.5, 0.65, 0.75) : new THREE.Color(0.015, 0.012, 0.012),
      tip: sea ? new THREE.Color(0.75, 1.0, 1.1) : new THREE.Color(0.2, 0.025, 0.02),
      sheen: sea ? new THREE.Color(0.6, 0.9, 1.0) : new THREE.Color(0.5, 0.12, 0.05),
      droop: sea ? 0.15 : 0.35,
      rim: sea ? new THREE.Color(0.3, 0.7, 0.9) : new THREE.Color(0.12, 0.03, 0.01),
      emitTip: sea ? new THREE.Color(0.08, 0.3, 0.4) : new THREE.Color(0.12, 0.02, 0.006),
      revealAt: REVEAL_AT,
      revealSpan: 7.5,
      wind: this.wind,
    });
    for (const s of furShells(maneBase, mats, false)) this.body.add(s);
    this.disposables.push(maneBase.geometry, ...mats);

    // ---- the beard: long and white under the chin
    const beardBase = await coarseSkin(rig, DRAGON_LO, DRAGON_HI, cell * 1.4, COLORS, coat, dragonBeard);
    const bmats = furMaterials(this.u, {
      key: sea ? 'nerathys-beard' : 'pyrathos-beard',
      shells,
      density: 140,
      root: new THREE.Color(0.35, 0.32, 0.3),
      tip: new THREE.Color(0.85, 0.82, 0.78),
      sheen: new THREE.Color(0.9, 0.8, 0.7),
      droop: 1.2,
      rim: sea ? new THREE.Color(0.3, 0.6, 0.8) : new THREE.Color(0.6, 0.3, 0.15),
      revealAt: REVEAL_AT,
      revealSpan: 7.5,
      wind: this.wind,
    });
    for (const s of furShells(beardBase, bmats, false)) this.body.add(s);
    this.disposables.push(beardBase.geometry, ...bmats);

    // ---- eyes: molten gold, a black slit pupil, a burning inner light
    const head = rig.bones[B.head];
    const headAt = v3(defs[B.head].at);
    this.eyes = new LivingEyes(
      {
        r: 0.05,
        inset: 0.2,
        iris: sea
          ? {
              inner: 'rgb(220,250,255)',
              mid: 'rgb(90,200,240)',
              outer: 'rgb(20,90,160)',
              fibre: 'rgba(200,245,255,1)',
              limbal: 'rgb(4,20,40)',
              sclera: 'rgb(10,25,35)',
              pupil: { kind: 'slit', w: 0.1, h: 0.7 },
              size: 0.5,
              seed: 53,
            }
          : {
              inner: 'rgb(255,245,170)',
              mid: 'rgb(255,175,30)',
              outer: 'rgb(210,80,10)',
              fibre: 'rgba(255,235,150,1)',
              limbal: 'rgb(60,10,0)',
              sclera: 'rgb(40,10,5)',
              pupil: { kind: 'slit', w: 0.12, h: 0.7 },
              size: 0.5,
              seed: 51,
            },
        glow: sea ? new THREE.Color(0.4, 1.6, 2.6) : new THREE.Color(3, 1.1, 0.15),
        glowK: sea ? 1.4 : 2,
        shape: [1.35, 0.8],
        lid: sea ? new THREE.Color(0.25, 0.3, 0.35) : new THREE.Color(0.12, 0.02, 0.015),
        open: 0.85,
      },
      [1, -1].map((sx) => ({
        at: v3([DRAGON_EYE[0] * sx, DRAGON_EYE[1], DRAGON_EYE[2]]).sub(headAt),
        gaze: new THREE.Vector3(0.6 * sx, 0.08, 0.8),
        tilt: -sx * 0.18,
      })),
    );
    head.add(this.eyes.group);
    this.disposables.push(this.eyes);

    // ---- whiskers: two long barbels from the snout and two from the chin
    const wMat = new THREE.MeshStandardMaterial({ color: sea ? new THREE.Color(0.75, 0.85, 0.9) : new THREE.Color(0.6, 0.55, 0.48), roughness: 0.5, metalness: 0.1 });
    for (const [x, y, z, dx, dy, len, r] of [
      [0.08, 0.08, 0.72, 1, 0.1, 1.5, 0.008],
      [-0.08, 0.08, 0.72, -1, 0.1, 1.5, 0.008],
      [0.06, -0.08, 0.5, 0.7, -0.6, 0.6, 0.005],
      [-0.06, -0.08, 0.5, -0.7, -0.6, 0.6, 0.005],
    ] as const) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        pts.push(new THREE.Vector3(dx * len * 0.45 * k + dx * 0.05 * Math.sin(k * 5), dy * len * 0.5 * k - 0.12 * k * k, -len * 0.75 * k * k));
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 5, false);
      // taper toward the tip
      const p = geo.attributes.position as THREE.BufferAttribute;
      const n = pts.length;
      void n;
      const holder = new THREE.Group();
      holder.position.set(x, AXIS_Y + y - headAt.y, z - headAt.z);
      const mesh = new THREE.Mesh(geo, wMat);
      mesh.castShadow = q.shadows;
      holder.add(mesh);
      head.add(holder);
      this.whiskers.push(holder);
      this.disposables.push(geo);
      void p;
    }
    this.disposables.push(wMat);

    // the fire inside the mouth (seen between the teeth)
    const mouthMat = new THREE.MeshBasicMaterial({ color: sea ? new THREE.Color(0.3, 1.6, 2.4) : new THREE.Color(3, 0.9, 0.15), toneMapped: false });
    const mouthGeo = new THREE.SphereGeometry(1, 12, 8);
    const glowIn = new THREE.Mesh(mouthGeo, mouthMat);
    glowIn.scale.set(0.06, 0.035, 0.22);
    glowIn.position.set(0, AXIS_Y - 0.05 - headAt.y, 0.36 - headAt.z);
    head.add(glowIn);
    this.disposables.push(mouthGeo, mouthMat);

    if (sea) this.light.color.setRGB(0.45, 0.85, 1);
    this.light.position.set(0, AXIS_Y + 0.3, -0.6);
    this.body.add(this.light);
    this.object.add(this.body);
  }

  /** the mouth (world) and the direction it faces, for the breath */
  mouth(out: THREE.Vector3, dir: THREE.Vector3) {
    const r = this.rig;
    if (!r) return false;
    const h = r.bones[r.B.head];
    h.updateWorldMatrix(true, false);
    out.set(0, -0.04, 0.74).applyMatrix4(h.matrixWorld);
    dir.set(0, -0.15, 1).transformDirection(h.matrixWorld);
    return true;
  }

  headPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 2, 0);
    return r.bones[r.B.head].getWorldPosition(out);
  }

  /** a random point along the spine (world), for flames running along the body */
  spinePoint(out: THREE.Vector3, up: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 0, 0);
    const i = Math.floor(Math.random() ** 1.6 * (SPINE_N - 6));
    const b = r.bones[r.B[`s${i}`]];
    b.updateWorldMatrix(true, false);
    const k = i / (SPINE_N - 1);
    const rad = 0.2 * (1 - k) + 0.05;
    out.set((Math.random() - 0.5) * rad * 0.4, rad * 1.25 + 0.04, (Math.random() - 0.5) * 0.3).applyMatrix4(b.matrixWorld);
    up.set(0, 1, 0).transformDirection(b.matrixWorld);
    return out;
  }

  update(dt: number, t: number, c: DragonControl) {
    const r = this.rig;
    if (!r) return;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uGlow.value = c.glow;
    u.uBreath.value = 0.01 * Math.sin(t * ((Math.PI * 2) / 4.2));
    restPose(r);
    const B = r.B;
    const bn = r.bones;
    const rot = (n: string, x: number, y = 0, z = 0) => {
      this.e.set(x, y, z, 'YXZ');
      bn[B[n]].quaternion.setFromEuler(this.e);
    };
    const rear = smooth(c.rear);
    const bow = smooth(c.bow);

    // ---- where it looks: the neck and head share the turn
    let yaw = Math.sin(t * 0.17) * 0.25;
    let pit = Math.sin(t * 0.23) * 0.06;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const hp = bn[B.head].getWorldPosition(new THREE.Vector3());
      const hl = this.body.worldToLocal(hp);
      yaw = THREE.MathUtils.clamp(Math.atan2(local.x - hl.x, local.z - hl.z), -0.9, 0.9);
      pit = THREE.MathUtils.clamp(-Math.atan2(local.y - hl.y, Math.hypot(local.x - hl.x, local.z - hl.z)), -0.5, 0.5);
    }
    // heavy: the head comes round slowly
    this.look.x += (yaw - this.look.x) * Math.min(1, dt * 1.1);
    this.look.y += (pit - this.look.y) * Math.min(1, dt * 1.1);

    // ---- the raised neck: an S-curve from the coil up to the head
    const S = [-0.5, -0.46, -0.3, -0.05, 0.2, 0.38, 0.46, 0.42, 0.3];
    for (let i = 0; i <= 8; i++) {
      const rise = i >= 5 ? -0.12 * rear + 0.1 * bow : 0.1 * rear - 0.12 * bow;
      const sway = Math.sin(t * 0.45 - i * 0.35) * 0.03;
      const k = 8 - i; // s8 at the root, s0 at the head
      rot(`s${k}`, S[i] + rise + (k < 3 ? this.look.y * 0.15 : 0), sway + (k < 5 ? this.look.x * 0.12 : 0), 0);
    }
    rot('head', 0.12 - 0.45 * rear + 0.3 * bow + this.look.y * 0.4, this.look.x * 0.3, Math.sin(t * 0.31) * 0.04);
    rot('jaw', 0.2 + 0.45 * smooth(c.jaw) + 0.03 * Math.max(0, Math.sin(t * 0.8)), 0, 0);

    // ---- the coil behind: curving round on the ground, a slow wave running down it
    rot(`s${ROOT_I}`, 0, 0.25 + Math.sin(t * 0.21) * 0.05, 0);
    for (let i = ROOT_I + 1; i < SPINE_N; i++) {
      const k = (i - ROOT_I) / (SPINE_N - ROOT_I);
      const wave = Math.sin(t * 0.9 - i * 0.55) * (0.06 + 0.12 * k);
      rot(`s${i}`, Math.sin(t * 0.7 - i * 0.4) * 0.02 * k, 0.3 + wave, 0);
    }

    // ---- legs: the hind pair planted in the coil, the front pair raised, claws ready
    for (const L of ['L', 'R']) {
      const s = L === 'L' ? 1 : -1;
      rot(`f${L}a`, -0.7 - 0.2 * rear + Math.sin(t * 0.6 + s) * 0.05, 0, s * 0.15);
      rot(`f${L}b`, 0.9, 0, 0);
      rot(`f${L}c`, -0.3 + 0.2 * rear, 0, 0);
      rot(`h${L}a`, 0.05, 0, 0);
      rot(`h${L}b`, -0.1, 0, 0);
      rot(`h${L}c`, 0.05, 0, 0);
    }
    void FRONT_I;
    void HIND_I;

    // ---- whiskers drift in the heat
    this.whiskers.forEach((w, i) => {
      const s = i % 2 === 0 ? 1 : -1;
      this.e.set(Math.sin(t * 0.9 + i) * 0.12, s * (0.1 + Math.sin(t * 0.7 + i * 2) * 0.15), Math.sin(t * 1.1 + i * 1.3) * 0.1, 'YXZ');
      w.quaternion.setFromEuler(this.e);
    });

    this.eyes?.update(t, c.glow, null, (1 - c.reveal) * 0.7 + bow * 0.3);
    this.light.intensity = 5 * c.glow * c.reveal * (0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3));
    this.wind.value.set(Math.sin(t * 0.8) * 0.15, 0.2, Math.cos(t * 0.6) * 0.1);
    this.object.updateMatrixWorld(true);
    void this.m;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.whiskers = [];
    this.rig = null;
  }
}
