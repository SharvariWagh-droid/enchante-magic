/**
 * NIVARA, the Celestial Ice Guardian: a white arctic fox of the frozen north with
 * three great tails, built in code like the forest's guardians (an SDF body meshed
 * once, skinned to its skeleton), wearing layered shell fur (a full ruff, white
 * cheek tufts, long fur on her tails), a diadem of ice crystals, a crystal at the
 * tip of every tail, and living ice-blue eyes with slit pupils.
 *
 * She moves like a fox: a light, precise trot with her head carried level; at rest
 * her weight shifts, her ears swivel and flick, her three tails flow each on its own,
 * and when she awakens they fan out wide behind her and her crystals light.
 */
import * as THREE from 'three';
import type { KingdomQuality } from '../../Kingdom';
import { creatureUniforms, patchCreature } from '../alicorn/shaders';
import { LivingEyes } from '../guardian/eyes';
import { furMaterials, furShells } from '../guardian/fur';
import { buildRig, coarseSkin, restPose, smooth, v3, type Rig } from '../guardian/rig';
import { StarTrail } from './starTrail';
import { FOX_COLORS, FOX_EYE, FOX_HI, FOX_LO, foxBones, foxFur, foxPrims, P, TAIL_SEG, TAILS, tailChain } from './anatomy';

export interface FoxControl {
  /** 0 … 1: materialising out of the frost */
  reveal: number;
  /** her magic light (eyes, crystals, frost tracery) */
  glow: number;
  /** trot speed (body lengths per second-ish, 0 = standing) */
  speed: number;
  /** her three tails: 0 gathered behind her … 1 fanned out wide */
  fan: number;
  /** where she looks (world space) */
  look: THREE.Vector3 | null;
  /** a lowered head and a soft bow (0 … 1) */
  bow: number;
  /** 0 … 1: going home (the dissolve burns softly instead of white-hot) */
  leaving?: number;
}

export const foxControl = (): FoxControl => ({ reveal: 0, glow: 0, speed: 0, fan: 0, look: null, bow: 0 });

const REVEAL_AT: [number, number, number] = [0, 1.02, 0.7];

/** a trot: diagonal pairs (swing −1…1 forward/back, lift 0…1) */
function trot(ph: number) {
  const swing = Math.sin(ph * Math.PI * 2);
  const lift = Math.max(0, Math.sin(ph * Math.PI * 2 + Math.PI / 2)) ** 1.5;
  return { swing, lift };
}

export class IceFox {
  readonly object = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private u = creatureUniforms();
  private wind = { value: new THREE.Vector3() };
  private eyes: LivingEyes | null = null;
  private crystalMat: THREE.MeshPhysicalMaterial | null = null;
  private disposables: { dispose(): void }[] = [];
  private light = new THREE.PointLight(0x9fd0ff, 0, 6, 1.6);
  /** the constellation trail from her tail tips (world space: the kingdom adds it to its scene) */
  trail: StarTrail | null = null;
  private tailTips: number[] = [];
  private walkPh = 0;
  private walkK = 0;
  private look = new THREE.Vector2();
  private shift = 0;
  private shiftAt = 4;
  private tmp = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  /** paws that touched the ground this frame (world positions), for frost prints */
  readonly steps: THREE.Vector3[] = [];
  private down = [true, true, true, true];

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = foxBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
    const coat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.78,
      sheen: 1,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0.84, 0.78, 1),
      envMapIntensity: 0.8,
    });
    // (white and silver fur, lavender where the moonlight grazes it, crystalline frost markings)
    patchCreature(coat, this.u, { key: 'nivara-coat', ao: true, breath: true, grain: true, frost: true, rim: 0.18, inner: 0.06, tint: [0.8, 0.74, 1.18], revealAt: REVEAL_AT, revealSpan: 2.2 });
    const cell = q.tier >= 2 ? 0.0095 : q.tier === 1 ? 0.0115 : 0.0145;
    const rig = await buildRig(defs, foxPrims(B), FOX_LO, FOX_HI, cell, FOX_COLORS, coat, q.shadows);
    this.rig = rig;
    this.tailTips = Array.from({ length: TAILS }, (_, i) => B[`t${i}_${TAIL_SEG - 1}`]);
    this.trail = new StarTrail(TAILS);
    this.disposables.push(this.trail);
    this.body.add(rig.skin);
    this.disposables.push(rig.skin.geometry, coat);

    // ---- fur: shells over a coarser copy of the body
    // (a sleek coat needs fewer layers: each is one more draw of the body)
    const shells = q.tier >= 2 ? 6 : q.tier === 1 ? 5 : 3;
    const furBase = await coarseSkin(rig, FOX_LO, FOX_HI, cell * 1.6, FOX_COLORS, coat, foxFur);
    const mats = furMaterials(this.u, {
      key: 'nivara',
      shells,
      // (silver-blue at the roots under white tips: depth in the coat instead of a flat,
      // speckled white that disappeared into the snow)
      density: 170,
      root: new THREE.Color(0.66, 0.66, 0.86),
      tip: new THREE.Color(1.0, 1.0, 1.05),
      sheen: new THREE.Color(0.78, 0.74, 1.0),
      droop: 0.35,
      rim: new THREE.Color(0.78, 0.66, 1.3),
      revealAt: REVEAL_AT,
      revealSpan: 2.2,
      wind: this.wind,
    });
    for (const s of furShells(furBase, mats, q.shadows)) this.body.add(s);
    this.disposables.push(furBase.geometry, ...mats);

    const head = rig.bones[B.head];
    const headAt = v3(defs[B.head].at);
    this.buildEars(rig, B, defs);
    this.buildCrystals(rig, B, defs, head, headAt);

    // ---- eyes: almond fox eyes, ice-blue irises, vertical slit pupils
    const eyePlaces = [1, -1].map((sx) => ({
      at: v3([FOX_EYE[0] * sx, FOX_EYE[1], FOX_EYE[2]]).sub(headAt),
      gaze: new THREE.Vector3(0.55 * sx, 0.06, 0.83),
      // outer corner raised: the fox's sly, upswept almond
      tilt: -sx * 0.3,
    }));
    this.eyes = new LivingEyes(
      {
        r: 0.019,
        inset: 0.32,
        rimW: 0.17,
        glint: 0.16,
        iris: {
          inner: 'rgb(210,240,255)',
          mid: 'rgb(110,190,240)',
          outer: 'rgb(60,110,200)',
          fibre: 'rgba(230,250,255,1)',
          limbal: 'rgb(20,30,70)',
          sclera: 'rgb(40,50,80)',
          pupil: { kind: 'slit', w: 0.13, h: 0.62 },
          size: 0.46,
          seed: 31,
        },
        glow: new THREE.Color(0.35, 0.75, 1.4),
        glowK: 1.1,
        shape: [1.45, 0.82],
        lid: new THREE.Color(0.06, 0.07, 0.09),
        open: 0.92,
      },
      eyePlaces,
    );
    head.add(this.eyes.group);
    this.disposables.push(this.eyes);

    this.light.position.set(0, 1.25, 0.9);
    this.body.add(this.light);
    this.object.add(this.body);
  }

  /** tall pointed ears: white backs, pale inner fur, dark-silver tips */
  private buildEars(rig: Rig, B: Record<string, number>, defs: ReturnType<typeof foxBones>) {
    // (a closed, thick ear with a rounded back, not a paper cone)
    const outer = new THREE.ConeGeometry(0.054, 0.14, 24, 8, false);
    outer.translate(0, 0.07, 0);
    // flatten front to back, cup the front, round the back
    const p = outer.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      const y = p.getY(i);
      p.setZ(i, z * (z > 0 ? 0.36 : 0.8) - 0.006 * Math.sin((y / 0.14) * Math.PI));
      p.setX(i, p.getX(i) * (1 + 0.12 * Math.sin((y / 0.14) * Math.PI)));
    }
    outer.computeVertexNormals();
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // an arctic fox's ear: silver-white, darkening to slate at the tip
      const t = THREE.MathUtils.smoothstep(p.getY(i), 0.07, 0.14);
      colors.set([0.8 - 0.56 * t, 0.85 - 0.54 * t, 0.94 - 0.5 * t], i * 3);
    }
    outer.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const inner = new THREE.ConeGeometry(0.038, 0.112, 16, 2, true);
    inner.translate(0, 0.058, 0.012);
    const ip = inner.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ip.count; i++) ip.setZ(i, ip.getZ(i) * 0.3 + 0.01);
    inner.computeVertexNormals();
    const oMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.82, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0.7, 0.85, 1), side: THREE.DoubleSide });
    const iMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.62, 0.52, 0.6), roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(1, 0.92, 0.96), side: THREE.DoubleSide });
    patchCreature(oMat, this.u, { key: 'nivara-ear', revealAt: [0, 0.05, 0], revealSpan: 0.6, rim: 0.12, tint: [0.62, 0.82, 1.15] });
    for (const [n, sx] of [
      ['earL', -1],
      ['earR', 1],
    ] as const) {
      const g = new THREE.Group();
      g.rotation.set(-0.12, 0, sx * -0.22);
      g.add(new THREE.Mesh(outer, oMat), new THREE.Mesh(inner, iMat));
      g.position.set(0, -0.01, 0);
      rig.bones[B[n]].add(g);
    }
    void defs;
    this.disposables.push(outer, inner, oMat, iMat);
  }

  /** a diadem of three ice crystals on her brow, a crystal at every tail tip, shards in her ruff */
  private buildCrystals(rig: Rig, B: Record<string, number>, defs: ReturnType<typeof foxBones>, head: THREE.Bone, headAt: THREE.Vector3) {
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.scale(0.35, 1, 0.35);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.75, 0.9, 1.0),
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      iridescence: 0.7,
      iridescenceIOR: 1.4,
      emissive: new THREE.Color(0.35, 0.7, 1.4),
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 2.6,
      flatShading: true,
    });
    this.crystalMat = mat;
    const put = (parent: THREE.Object3D, at: THREE.Vector3, size: number, tilt: THREE.Euler) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(at);
      m.scale.setScalar(size);
      m.rotation.copy(tilt);
      parent.add(m);
    };
    // the diadem: one tall crystal over the brow, two smaller ones beside it
    put(head, v3(P([0, 1.29, 0.66])).sub(headAt), 0.045, new THREE.Euler(0.35, 0, 0));
    put(head, v3(P([0.032, 1.278, 0.655])).sub(headAt), 0.026, new THREE.Euler(0.3, 0, -0.45));
    put(head, v3(P([-0.032, 1.278, 0.655])).sub(headAt), 0.026, new THREE.Euler(0.3, 0, 0.45));
    // at every tail tip
    for (let i = 0; i < TAILS; i++) {
      const c = tailChain(i);
      const tipBone = rig.bones[B[`t${i}_${TAIL_SEG - 1}`]];
      const at = v3(c[TAIL_SEG]).sub(v3(c[TAIL_SEG - 1]));
      const dir = at.clone().normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      put(tipBone, at.multiplyScalar(1.12), 0.05, e);
    }
    // a few shards in the ruff, like frost caught in the fur
    const neck = rig.bones[B.neck];
    const neckAt = v3(defs[B.neck].at);
    for (const [x, y, z, s] of [
      [0.0, 0.93, 0.55, 0.03],
      [0.08, 0.97, 0.5, 0.022],
      [-0.08, 0.97, 0.5, 0.022],
    ] as const)
      put(neck, v3(P([x, y, z])).sub(neckAt), s, new THREE.Euler(1.1, 0, x * 4));
    this.disposables.push(geo, mat);
  }

  headPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 1.02, 0.6);
    return r.bones[r.B.head].getWorldPosition(out);
  }

  update(dt: number, t: number, c: FoxControl) {
    const r = this.rig;
    if (!r) return;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uGlow.value = c.glow;
    u.uEdge.value = 1 - 0.9 * (c.leaving ?? 0);
    u.uBreath.value = (0.004 + 0.004 * this.walkK) * Math.sin(t * ((Math.PI * 2) / (3.2 - 1.2 * this.walkK)));
    restPose(r);
    const B = r.B;
    const bn = r.bones;
    const rot = (n: string, x: number, y = 0, z = 0) => {
      this.e.set(x, y, z, 'YXZ');
      bn[B[n]].quaternion.setFromEuler(this.e);
    };

    // ---- gait: a light trot
    const wantWalk = THREE.MathUtils.clamp(c.speed / 1.2, 0, 1);
    this.walkK += (wantWalk - this.walkK) * Math.min(1, dt * 4);
    const wk = this.walkK;
    if (c.speed > 0.01) this.walkPh = (this.walkPh + dt * (0.9 + c.speed * 0.6)) % 1;
    if (t > this.shiftAt) {
      this.shift = this.shift === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      this.shiftAt = t + 4 + Math.random() * 5;
    }
    const idle = 1 - wk;
    const legsDef = [
      { a: 'shL', b: 'elL', cc: 'wrL', d: 'pwL', front: true, off: 0 },
      { a: 'shR', b: 'elR', cc: 'wrR', d: 'pwR', front: true, off: 0.5 },
      { a: 'hpL', b: 'knL', cc: 'hkL', d: 'hfL', front: false, off: 0.5 },
      { a: 'hpR', b: 'knR', cc: 'hkR', d: 'hfR', front: false, off: 0 },
    ];
    const bow = smooth(c.bow);
    this.steps.length = 0;
    legsDef.forEach((L, i) => {
      const { swing, lift } = trot((this.walkPh + L.off) % 1);
      if (L.front) {
        rot(L.a, -swing * 0.42 * wk - bow * 0.35, 0, 0);
        rot(L.b, -lift * 0.25 * wk + bow * 0.25, 0, 0);
        rot(L.cc, lift * 1.1 * wk + bow * 0.2, 0, 0);
        rot(L.d, lift * 0.6 * wk, 0, 0);
      } else {
        const shift = idle * (this.shift === (i === 2 ? -1 : 1) ? 1 : 0) * 0.5;
        rot(L.a, swing * 0.38 * wk + bow * 0.1, 0, 0);
        rot(L.b, -lift * 0.5 * wk - shift * 0.15, 0, 0);
        rot(L.cc, lift * 0.9 * wk + shift * 0.25, 0, 0);
        rot(L.d, lift * 0.6 * wk + shift * 0.3, 0, 0);
      }
      const isDown = lift < 0.05;
      if (isDown && !this.down[i] && wk > 0.3) this.steps.push(bn[B[L.d]].getWorldPosition(new THREE.Vector3()));
      this.down[i] = isDown;
    });

    // ---- body: a smooth glide in the trot (a fox's back stays level), breathing at rest
    const root = bn[B.root];
    root.position.y += -0.012 * wk * Math.abs(Math.sin(this.walkPh * Math.PI * 2)) - 0.06 * bow;
    root.position.x += Math.sin(t * 0.33) * 0.01 * idle + this.shift * 0.012 * idle;
    this.e.set(0.04 * bow, 0, Math.sin(t * 0.33) * 0.01 * idle + this.shift * 0.015 * idle, 'YXZ');
    root.quaternion.setFromEuler(this.e);

    // ---- head and neck: watching you, the soft tilt of a curious fox
    let yaw = Math.sin(t * 0.21) * 0.18 + Math.sin(t * 0.57 + 1) * 0.06;
    let pit = Math.sin(t * 0.37) * 0.05;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const dx = local.x;
      const dy = local.y - 1.02;
      const dz = local.z - 0.6;
      yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.1, 1.1) + yaw * 0.25;
      pit = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, -0.4, 0.45);
    }
    this.look.x += (yaw - this.look.x) * Math.min(1, dt * 2.2);
    this.look.y += (pit - this.look.y) * Math.min(1, dt * 2.2);
    const tilt = (Math.sin(t * 0.41) * 0.12 + Math.sin(t * 1.07 + 2) * 0.04) * idle;
    rot('neck', -0.05 + bow * 0.5 + this.look.y * 0.35, this.look.x * 0.45, 0);
    rot('head', this.look.y * 0.55 + bow * 0.25 - 0.04 * wk, this.look.x * 0.5, tilt);

    // ---- ears: pricked, swivelling, flicking
    const flick = (k: number) => Math.max(0, Math.sin(t * 0.83 + k * 2.3)) ** 14 * 0.6;
    rot('earL', -0.08 + flick(1) * 0.4, 0.15 + Math.sin(t * 0.5) * 0.18 + this.look.x * 0.3, -flick(1) * 0.3);
    rot('earR', -0.08 + flick(2) * 0.4, -0.15 + Math.sin(t * 0.5 + 1.7) * 0.18 + this.look.x * 0.3, flick(2) * 0.3);

    // ---- three tails: gathered or fanned, each flowing on its own (slow, heavy waves
    // rolling out to the tips: great tails, not whips)
    // (they unfold one by one: the middle tail first, then one side, then the other)
    for (let i = 0; i < TAILS; i++) {
      const ord = i === 1 ? 0 : i === 0 ? 1 : 2;
      const fan = smooth(Math.min(1, Math.max(0, c.fan * 2.4 - ord * 0.45 - 0.2)));
      const k = TAILS > 1 ? i / (TAILS - 1) - 0.5 : 0;
      const ph = i * 2.1;
      const gather = (1 - fan) * k * 1.6;
      for (let s = 0; s < TAIL_SEG; s++) {
        const w = 0.5 + s * 0.28;
        const sway = Math.sin(t * (0.62 + i * 0.08) - s * 0.7 + ph) * 0.12 * w * (1 + wk * 0.6);
        const lift = Math.sin(t * 0.55 + ph - s * 0.5) * 0.05 * w;
        // fanned, they open like a peacock's train: the outer tails lean far out, every tip curls
        // (staggered front and back so the fan has depth; each tail curls toward its tip)
        const stag = (i % 2 === 0 ? 1 : -1) * 0.1 * fan;
        if (s === 0) rot(`t${i}_${s}`, 0.3 * (1 - fan) - 0.1 * wk + lift + stag, -gather * 0.4 + sway * 0.6, gather * 0.6 + sway * 0.4 - k * fan * 0.3);
        else rot(`t${i}_${s}`, lift + 0.04 * (1 - fan) + 0.05 * s * fan, sway * 0.5, sway * 0.7 - k * fan * 0.05 * s);
      }
    }

    // ---- eyes, crystals, light, wind in the fur
    const eyeLook = this.tmp.set(0, 0, 0);
    void eyeLook;
    this.eyes?.update(t, c.glow, null, (1 - c.reveal) * 0.6 + bow * 0.3);
    if (this.crystalMat) this.crystalMat.emissiveIntensity = 0.08 + 2.2 * c.glow;
    this.light.intensity = 5 * c.glow * c.reveal;
    this.wind.value.set(Math.sin(t * 0.7) * 0.15, 0, -0.35 * wk - 0.05);
    this.object.updateMatrixWorld(true);
    this.trail?.update(t, dt, c.glow * c.reveal, (i, out) => (this.rig ? out.setFromMatrixPosition(this.rig.bones[this.tailTips[i]].matrixWorld) : out));
    void this.q;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.rig = null;
  }
}
