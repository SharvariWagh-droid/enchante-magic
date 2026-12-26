/**
 * PYRATHOS, the Eternal Fire Dragon: an Eastern dragon built like the other
 * guardians (an SDF body meshed once and skinned to a chain of spine bones),
 * wearing fine, smooth, overlapping crimson-and-obsidian scales whose free edges glow
 * with molten light, a rising mane of flame (shell strands that burn toward their tips),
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
import { AXIS_Y, DRAGON_COLORS, DRAGON_EYE, DRAGON_HI, DRAGON_LO, dragonBeard, dragonBones, dragonMane, dragonPrims, ROOT_I, SPINE_N, spineR, spineZ } from './anatomy';
import { aimChain, Trail, type FlightBeat } from './flight';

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
  /** flying: the head's path (body space) and what it is doing; null = the coiled guardian pose */
  flight?: FlightBeat | null;
  /** the camera (world space): a flying dragon turns its back away from you and its face toward you */
  eye?: THREE.Vector3 | null;
  /** 0 … 1: it is going home (the dissolve burns softly instead of white-hot) */
  leaving?: number;
}

export const dragonControl = (): DragonControl => ({ reveal: 0, glow: 0, rear: 0, jaw: 0, bow: 0, look: null, flight: null, eye: null });

const REVEAL_AT: [number, number, number] = [0, AXIS_Y, 0.4];
/** the head, larger than the body it was modelled with */
const HEAD_SCALE = 1.18;

/**
 * The same Eastern dragon, two guardians: PYRATHOS of the volcano ('fire'), and
 * NERATHYS of the deep ('sea'): pearl-silver scales with a mother-of-pearl
 * sheen, translucent aqua fins along her back that glow at their tips, a
 * silver-white beard, ice-blue slit eyes and a cold sea-light inside her.
 */
export type DragonStyle = 'fire' | 'sea';

/** NERATHYS' colours per material channel (linear) */
const SEA_COLORS: [number, number, number][] = [
  [0.38, 0.46, 0.52], // pearl-silver scales (red under 0.4: the shader keeps red over 0.5 for bone, which had left her body without scales)
  [0.36, 0.48, 0.58], // brows and spikes: blue-grey horn
  [0.4, 0.62, 0.72], // tail plates: sea-glass
  [0.5, 0.56, 0.62], // claws
  [0.05, 0.08, 0.1], // eye rims
  [0.25, 0.55, 0.7], // aquamarine
  [0.86, 0.88, 0.9], // pale horn and teeth
  [0.8, 0.84, 0.88], // the antlers: pearl horn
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
  // ---- flight: the body follows the trail its head has flown
  private trail = new Trail(0.03, 8.4);
  private fly: {
    head: THREE.Bone[];
    tail: THREE.Bone[];
    dHead: number[];
    dTail: number[];
    tHead: THREE.Vector3[];
    tTail: THREE.Vector3[];
    wHead: THREE.Quaternion[];
    wTail: THREE.Quaternion[];
    pHead: THREE.Vector3[];
    pTail: THREE.Vector3[];
    rHead: THREE.Vector3[];
    rTail: THREE.Vector3[];
    ds: number[];
    pts: THREE.Vector3[];
    up: THREE.Vector3;
    headQ: THREE.Quaternion;
  } | null = null;
  private flying = false;
  /** the head's flown point: the choreography's point followed by a critically damped
   *  spring, so there is no kink where one move hands over to the next */
  private lead = new THREE.Vector3();
  private leadV = new THREE.Vector3();
  private leadA = new THREE.Vector3();
  /** the choreography's point last frame (a jump means a new flight) */
  private lastTarget = new THREE.Vector3();

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = dragonBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
    const sea = this.style === 'sea';
    const COLORS = sea ? SEA_COLORS : DRAGON_COLORS;
    const coat = sea
      ? // (a wet sheen, not a mirror: a strong clearcoat and a velvet sheen over the
        // whole body read as pale rubber and drowned her scales)
        new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.34,
          metalness: 0.3,
          clearcoat: 0.35,
          clearcoatRoughness: 0.3,
          envMapIntensity: 0.75,
          iridescence: 0.55,
          iridescenceIOR: 1.35,
          iridescenceThicknessRange: [220, 520],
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
    patchCreature(coat, this.u, { key: sea ? 'nerathys-coat' : 'pyrathos-coat', ao: true, breath: true, scales: sea ? { axisY: AXIS_Y, size: 0.068, seam: [0.25, 1.1, 1.6], belly: [0.15, 0.55, 0.85], back: [0.016, 0.05, 0.075], plate: [0.46, 0.52, 0.55], contrast: 0.55, overlap: true } : { axisY: AXIS_Y, size: 0.07, contrast: 0.8, overlap: true, seam: [1.3, 0.22, 0.03] }, tint: sea ? [0.3, 0.9, 1.4] : [1.4, 0.38, 0.08], revealAt: REVEAL_AT, revealSpan: 7.5 });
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
      // (PYRATHOS: sparse tufts that rise like flames, not a fuzz)
      density: sea ? 130 : 85,
      // (PYRATHOS: a mane of living flame, dark crimson at the root, burning orange-gold
      // toward the tips; a dark mane had disappeared against its own body)
      root: sea ? new THREE.Color(0.5, 0.65, 0.75) : new THREE.Color(0.07, 0.012, 0.008),
      tip: sea ? new THREE.Color(0.75, 1.0, 1.1) : new THREE.Color(0.62, 0.14, 0.025),
      sheen: sea ? new THREE.Color(0.6, 0.9, 1.0) : new THREE.Color(0.9, 0.35, 0.08),
      droop: sea ? 0.15 : -0.3,
      rim: sea ? new THREE.Color(0.3, 0.7, 0.9) : new THREE.Color(0.55, 0.16, 0.03),
      emitTip: sea ? new THREE.Color(0.08, 0.3, 0.4) : new THREE.Color(0.85, 0.24, 0.03),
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
    // a great head on the slender body (it and everything on it: jaw, eyes, whiskers, mane)
    head.scale.setScalar(HEAD_SCALE);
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
        glowK: sea ? 1.8 : 2.4,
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

  /** the middle of the body (world): where a camera following it aims */
  centrePoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 2, 0);
    return r.bones[r.B[`s${ROOT_I}`]].getWorldPosition(out);
  }

  /** a random point along the spine (world), for flames running along the body */
  spinePoint(out: THREE.Vector3, up: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 0, 0);
    const i = Math.floor(Math.random() ** 1.6 * (SPINE_N - 6));
    const b = r.bones[r.B[`s${i}`]];
    b.updateWorldMatrix(true, false);
    const rad = spineR(i / (SPINE_N - 1));
    out.set((Math.random() - 0.5) * rad * 0.4, rad * 1.1 + 0.04, (Math.random() - 0.5) * 0.3).applyMatrix4(b.matrixWorld);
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
    u.uEdge.value = 1 - 0.93 * (c.leaving ?? 0);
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
    if (c.flight) {
      this.flyPose(dt, t, c, c.flight);
      return;
    }
    this.flying = false;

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

  /** the trail-following chains (built once) */
  private flyRig() {
    if (this.fly || !this.rig) return this.fly;
    const r = this.rig;
    const bone = (n: string) => r.bones[r.B[n]];
    const head: THREE.Bone[] = [];
    for (let i = ROOT_I; i >= 0; i--) head.push(bone(`s${i}`));
    head.push(bone('head'));
    const tail: THREE.Bone[] = [];
    for (let i = ROOT_I; i < SPINE_N; i++) tail.push(bone(`s${i}`));
    // arc distance of each joint behind the head joint (rest pose: straight along -z)
    const hz = 0.02;
    const dHead = head.map((_, k) => (k === head.length - 1 ? 0 : hz - spineZ(ROOT_I - k)));
    const dTail = tail.map((_, k) => hz - spineZ(ROOT_I + k));
    const ds = [0, ...Array.from({ length: SPINE_N }, (_, i) => hz - spineZ(i))];
    const v = () => new THREE.Vector3();
    const q = () => new THREE.Quaternion();
    this.fly = {
      head,
      tail,
      dHead,
      dTail,
      tHead: head.map(v),
      tTail: tail.map(v),
      wHead: head.map(q),
      wTail: tail.map(q),
      pHead: head.map(v),
      pTail: tail.map(v),
      rHead: head.map(() => new THREE.Vector3(0, 0, 1)),
      rTail: tail.map(() => new THREE.Vector3(0, 0, -1)),
      ds,
      pts: ds.map(v),
      up: new THREE.Vector3(0, 1, 0),
      headQ: new THREE.Quaternion(),
    };
    return this.fly;
  }

  /**
   * Flying: the head is at the beat's lead point and every joint behind it lies on
   * the path the head has flown, with a slow ripple running down the body; the
   * back turns up (and away from you when it climbs), the head looks where it is
   * going, or at you, or at the sky.
   */
  private flyPose(dt: number, t: number, c: DragonControl, b: FlightBeat) {
    const r = this.rig!;
    const F = this.flyRig()!;
    const bn = r.bones;
    const B = r.B;
    // a new flight (or one far from where the last left off) starts afresh: the body
    // straight below the head, as it rises out of the ground
    if (!this.flying || this.trail.empty || this.lastTarget.distanceToSquared(b.lead) > 4) {
      this.trail.reset(b.lead, new THREE.Vector3(0, -1, 0));
      this.lead.copy(b.lead);
      this.leadV.set(0, 0, 0);
      this.flying = true;
    }
    // the spring (ω = 4.5/s, sub-stepped so a slow frame cannot make it overshoot)
    const W = 4.5;
    for (let left = Math.min(dt, 0.25); left > 1e-5; ) {
      const h = Math.min(left, 1 / 120);
      this.leadA.subVectors(b.lead, this.lead).multiplyScalar(W * W).addScaledVector(this.leadV, -2 * W);
      this.leadV.addScaledVector(this.leadA, h);
      this.lead.addScaledVector(this.leadV, h);
      left -= h;
    }
    this.lastTarget.copy(b.lead);
    this.trail.push(this.lead);
    this.trail.sample(F.ds, F.pts);
    // the ripple: lateral and vertical waves travelling from the neck to the tail
    const tan = this.tmp;
    const side = new THREE.Vector3();
    const upv = new THREE.Vector3();
    for (let i = 1; i < F.pts.length; i++) {
      const d = F.ds[i];
      // (none at the head, full along the body, a little less at the very tip)
      const k = smooth(d / 1.6) * (1 - 0.35 * smooth((d - 5) / 1.6));
      if (k <= 0) continue;
      tan.subVectors(F.pts[i - 1], F.pts[i]).normalize();
      side.crossVectors(tan, F.up).normalize();
      upv.crossVectors(side, tan);
      // the classic serpent: S-curves rolling down the body, side to side and up and down
      // (slow and deep: power, not wriggling)
      const ph = t * 1.5 - d * 2.0;
      F.pts[i].addScaledVector(side, Math.sin(ph) * 0.21 * k).addScaledVector(upv, Math.sin(ph * 0.85 + 1.4) * 0.12 * k);
    }
    // targets per chain: pts[0] = head joint, pts[1 + i] = spine joint i
    for (let k = 0; k < F.head.length; k++) F.tHead[k].copy(k === F.head.length - 1 ? F.pts[0] : F.pts[1 + ROOT_I - k]);
    for (let k = 0; k < F.tail.length; k++) F.tTail[k].copy(F.pts[1 + ROOT_I + k]);

    // ---- the root: on its point, facing along the body toward the head
    const fwd = new THREE.Vector3().subVectors(F.tHead[1], F.tHead[0]).normalize();
    // its back faces the sky; climbing steeply, it faces away from you (you see its chest)
    const away = new THREE.Vector3(0, 0, -1);
    if (c.eye) {
      this.object.updateWorldMatrix(true, false);
      const eyeL = this.body.worldToLocal(this.tmp.copy(c.eye));
      away.subVectors(F.tHead[0], eyeL).setY(0).normalize();
    }
    const steep = Math.min(1, Math.abs(fwd.y) ** 2 * 1.2);
    const hint = new THREE.Vector3(0, 1, 0).lerp(away, steep).normalize();
    F.up.lerp(hint, Math.min(1, dt * 3)).normalize();
    const x = new THREE.Vector3().crossVectors(F.up, fwd);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize();
    const y = new THREE.Vector3().crossVectors(fwd, x);
    const rootQ = new THREE.Quaternion().setFromRotationMatrix(this.m.makeBasis(x, y, fwd));
    const root = bn[B[`s${ROOT_I}`]];
    root.position.copy(F.tHead[0]);
    root.quaternion.copy(rootQ);
    F.wHead[0].copy(rootQ);
    F.pHead[0].copy(F.tHead[0]);
    F.wTail[0].copy(rootQ);
    F.pTail[0].copy(F.tHead[0]);
    aimChain(F.head, F.tHead, F.rHead, F.wHead, F.pHead);
    aimChain(F.tail, F.tTail, F.rTail, F.wTail, F.pTail);

    // ---- the head: where it is going, at you, or up at the sky
    const neckQ = F.wHead[F.head.length - 2];
    const go = new THREE.Vector3().subVectors(F.pts[0], F.pts[2]).normalize();
    const want = go.clone();
    if (c.eye && b.lookYou > 0) {
      const eyeL = this.body.worldToLocal(this.tmp.copy(c.eye));
      want.lerp(eyeL.sub(F.pts[0]).normalize(), b.lookYou).normalize();
    }
    if (b.rear > 0) want.lerp(new THREE.Vector3(0, 1, 0).addScaledVector(go, 0.35).normalize(), b.rear * 0.85).normalize();
    // keep the turn within what a neck can do
    const neckFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(neckQ);
    const ang = neckFwd.angleTo(want);
    if (ang > 1.2) want.copy(neckFwd).lerp(want, 1.2 / ang).normalize();
    const hu = new THREE.Vector3(0, 1, 0).applyQuaternion(neckQ);
    const hx = new THREE.Vector3().crossVectors(hu, want);
    if (hx.lengthSq() < 1e-6) hx.set(1, 0, 0);
    hx.normalize();
    const hy = new THREE.Vector3().crossVectors(want, hx);
    const target = new THREE.Quaternion().setFromRotationMatrix(this.m.makeBasis(hx, hy, want));
    // the head has weight: it comes round smoothly
    F.headQ.slerp(target, Math.min(1, dt * 4));
    if (F.headQ.lengthSq() < 0.5) F.headQ.copy(target);
    bn[B.head].quaternion.copy(neckQ).invert().multiply(F.headQ);
    this.e.set(0.2 + 0.5 * smooth(c.jaw) + 0.03 * Math.max(0, Math.sin(t * 0.8)), 0, 0, 'YXZ');
    bn[B.jaw].quaternion.setFromEuler(this.e);

    this.whiskers.forEach((w, i) => {
      const s = i % 2 === 0 ? 1 : -1;
      // streaming back in the wind of its flight
      this.e.set(0.25 + Math.sin(t * 1.9 + i) * 0.15, s * (0.25 + Math.sin(t * 1.3 + i * 2) * 0.2), Math.sin(t * 2.2 + i * 1.3) * 0.12, 'YXZ');
      w.quaternion.setFromEuler(this.e);
    });
    this.eyes?.update(t, c.glow, null, (1 - c.reveal) * 0.7);
    this.light.intensity = 5 * c.glow * c.reveal * (0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3));
    this.light.position.copy(F.pHead[Math.min(F.pHead.length - 1, 4)]);
    this.wind.value.set(-go.x * 0.6, 0.2 - go.y * 0.4, -go.z * 0.6);
    this.object.updateMatrixWorld(true);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.whiskers = [];
    this.rig = null;
  }
}
