/**
 * KERAVYN, the Storm Wolf: a huge wolf of the thunder peaks, built in code like
 * the other guardians (an SDF body meshed once and skinned to its skeleton) and
 * dressed in layered shell fur and long locks that break into strands: a
 * storm-charcoal saddle and mask, slate-blue flanks streaked like rain clouds, a
 * silver ruff, chest and cheeks, a full brush of a tail. Lightning lives in it:
 * veins of light pulse under the fur (brightest down the legs), its eyes burn
 * electric blue round dark pupils, a storm-light wakes deep in its ears, and when
 * it howls everything blazes.
 *
 * It moves like a big wolf that owns the mountain: it stands square and proud,
 * chest out, tail carried level, looking down at you; at rest it breathes, shifts
 * its weight, swivels its ears, sways its tail; its paws stay planted (the legs
 * are solved so the body can crouch, rise and lean over them). Its jaw really
 * opens: to snarl and to howl (closed at rest, no lolling tongue).
 */
import * as THREE from 'three';
import type { KingdomQuality } from '../../Kingdom';
import { creatureUniforms, patchCreature } from '../alicorn/shaders';
import { hairTexture } from '../alicorn/textures';
import { furMaterials, furShells } from '../guardian/fur';
import { buildRig, coarseSkin, restPose, skinPoint, smooth, v3, type BoneDef, type Rig } from '../guardian/rig';
import { BodyField, meshBody } from '../sdfMesh';
import { JAW_HI, JAW_LO, jawPrims, LEGS, NOSE, TAIL_N, tailPoint, WOLF_COLORS, WOLF_HI, WOLF_LO, wolfBones, wolfFur, wolfPrims } from './anatomy';
import { bodyGeometry, earGeometry, eyeMesh, fangGeometry, paintCoat } from './parts';
import { patchWolfCoat, patchWolfFur, wolfUniforms } from './shaders';
import { StormMarks } from './stormMarks';
import { tuftGeometry, wolfTufts } from './tufts';

export interface WolfControl {
  /** 0 … 1: materialising out of the lightning */
  reveal: number;
  /** the storm in its veins, eyes and ears (0 … 1) */
  glow: number;
  /** a surge: the howl, a strike (0 … 1): everything blazes */
  surge: number;
  /** crouched low (0 … 1): coming out of the strike, or bowing to a closed hand */
  crouch: number;
  /** head down, eyes up under the brow, the jaw a little open (0 … 1) */
  snarl: number;
  /** THE HOWL: head thrown back to the sky, jaws wide (0 … 1) */
  howl: number;
  /** where it looks (world space) */
  look: THREE.Vector3 | null;
  /** a front paw raised and struck down on the rock (0 … 1, the stamp's phase) */
  stamp: number;
}

export const wolfControl = (): WolfControl => ({ reveal: 0, glow: 0, surge: 0, crouch: 0, snarl: 0, howl: 0, look: null, stamp: 0 });

const REVEAL_AT: [number, number, number] = [0, 0.95, 0.3];
/** a big wolf's head: broad and heavy, in proportion to the ruff round it */
const HEAD_SCALE = 1.12;
const REVEAL_SPAN = 2.4;

interface LegSolve {
  bones: [number, number, number, number];
  /** rest joint positions (body space) */
  rest: THREE.Vector3[];
  /** rest segment lengths and elevations */
  L1: number;
  L2: number;
  psi: [number, number, number];
  front: boolean;
}

/** elevation of a vector in the body's side plane (y up, z forward) */
const elev = (y: number, z: number) => Math.atan2(y, z);

export class StormWolf {
  readonly object = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private u = creatureUniforms();
  private wu = wolfUniforms();
  private wind = { value: new THREE.Vector3() };
  private eyeU: ReturnType<typeof eyeMesh>['u'] | null = null;
  private disposables: { dispose(): void }[] = [];
  private marks = new StormMarks();
  private light = new THREE.PointLight(0xa8c4ff, 0, 7, 1.6);
  private legs: LegSolve[] = [];
  private look = new THREE.Vector2();
  private shift = 0;
  private shiftK = 0;
  private shiftAt = 3;
  private blinkAt = 2;
  private blinkT = -1;
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private m4b = new THREE.Matrix4();
  private headAt = new THREE.Vector3();
  /** the four paws (world), for sparks and arcs */
  readonly paws = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = wolfBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;
    const coat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.72,
      sheen: 1,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0.46, 0.48, 0.54),
      envMapIntensity: 0.8,
    });
    patchCreature(coat, this.u, { key: 'keravyn-coat', ao: true, breath: true, grain: true, rim: 0.07, inner: 0.03, tint: [0.84, 0.86, 0.93], revealAt: REVEAL_AT, revealSpan: REVEAL_SPAN });
    patchWolfCoat(coat, this.wu, 'keravyn-coat-v');
    // the body's resolution and its fur follow the quality tier
    const cell = q.tier >= 2 ? 0.0105 : q.tier === 1 ? 0.0128 : 0.0165;
    const rig = await buildRig(defs, wolfPrims(B), WOLF_LO, WOLF_HI, cell, WOLF_COLORS, coat, q.shadows);
    paintCoat(rig.skin.geometry);
    this.rig = rig;
    this.body.add(rig.skin);
    this.disposables.push(rig.skin.geometry, coat);

    // ---- the lower jaw: its own small body, hinged under the ear
    const jawField = new BodyField(jawPrims(B));
    const jm = await meshBody(jawField, JAW_LO, JAW_HI, Math.min(cell, 0.0075), WOLF_COLORS);
    const jawGeo = bodyGeometry(jm, B.jaw);
    // (bald, so a shade darker than the furred chin above it: it must not read as a tongue)
    paintCoat(jawGeo, 0.55);
    const jaw = new THREE.SkinnedMesh(jawGeo, coat);
    jaw.bind(rig.skeleton, new THREE.Matrix4());
    jaw.frustumCulled = false;
    jaw.castShadow = q.shadows;
    this.body.add(jaw);
    this.disposables.push(jawGeo);

    // ---- fur: shells over a coarser copy of the body
    // (a short storm coat needs fewer layers: each is one more draw of the body)
    const shells = q.tier >= 2 ? 5 : q.tier === 1 ? 4 : 3;
    const furBase = await coarseSkin(rig, WOLF_LO, WOLF_HI, cell * 1.6, WOLF_COLORS, coat, wolfFur);
    paintCoat(furBase.geometry);
    const mats = furMaterials(this.u, {
      key: 'keravyn',
      shells,
      // (dense strands with charcoal-silver tips: bright, sparse tips made a pale haze round
      // its body that read as see-through against the storm)
      density: q.tier >= 1 ? 200 : 160,
      root: new THREE.Color(0.34, 0.35, 0.39),
      tip: new THREE.Color(0.74, 0.76, 0.84),
      sheen: new THREE.Color(0.5, 0.53, 0.6),
      droop: 0.5,
      rim: new THREE.Color(0.08, 0.18, 0.46),
      revealAt: REVEAL_AT,
      revealSpan: REVEAL_SPAN,
      wind: this.wind,
    });
    patchWolfFur(mats, this.wu, 'keravyn-fur-v');
    for (const s of furShells(furBase, mats, q.shadows)) this.body.add(s);
    this.disposables.push(furBase.geometry, ...mats);

    // ---- locks of fur: the ruff, the cheek tufts, the hackles, the brush of the tail
    // (a strand texture breaks every lock into hairs)
    const tuftTex = hairTexture();
    const tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tuftTex, alphaTest: 0.4, roughness: 0.78, side: THREE.DoubleSide });
    patchCreature(tuftMat, this.u, { key: 'keravyn-tuft', rim: 0.06, tint: [0.84, 0.86, 0.93], revealAt: REVEAL_AT, revealSpan: REVEAL_SPAN });
    patchWolfCoat(tuftMat, this.wu, 'keravyn-tuft-v', { veins: false, tipGlow: true });
    const tuftGeo = tuftGeometry(rig.field, wolfTufts((k) => tailPoint(k * TAIL_N)), q.tier >= 2 ? 1 : q.tier === 1 ? 0.75 : 0.45);
    const tufts = new THREE.SkinnedMesh(tuftGeo, tuftMat);
    tufts.bind(rig.skeleton, new THREE.Matrix4());
    tufts.frustumCulled = false;
    tufts.castShadow = q.shadows;
    this.body.add(tufts);
    this.disposables.push(tuftGeo, tuftMat, tuftTex);

    // ---- the ears (glowing inside), teeth and claws
    const earMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    patchCreature(earMat, this.u, { key: 'keravyn-ear', rim: 0.1, tint: [0.72, 0.8, 1.02], revealAt: REVEAL_AT, revealSpan: REVEAL_SPAN });
    patchWolfCoat(earMat, this.wu, 'keravyn-ear-v', { veins: false, glowAttr: true });
    const earGeo = earGeometry(B);
    const ears = new THREE.SkinnedMesh(earGeo, earMat);
    ears.bind(rig.skeleton, new THREE.Matrix4());
    ears.frustumCulled = false;
    this.body.add(ears);
    const fangMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    patchCreature(fangMat, this.u, { key: 'keravyn-fang', revealAt: REVEAL_AT, revealSpan: REVEAL_SPAN });
    const fangGeo = fangGeometry(B);
    const fangs = new THREE.SkinnedMesh(fangGeo, fangMat);
    fangs.bind(rig.skeleton, new THREE.Matrix4());
    fangs.frustumCulled = false;
    this.body.add(fangs);
    this.disposables.push(earGeo, earMat, fangGeo, fangMat);

    // ---- eyes: burning electric blue
    const head = rig.bones[B.head];
    head.scale.setScalar(HEAD_SCALE);
    this.headAt.copy(v3(defs[B.head].at));
    const eyes = eyeMesh();
    eyes.mesh.position.copy(this.headAt).multiplyScalar(-1);
    head.add(eyes.mesh);
    this.eyeU = eyes.u;
    this.disposables.push(eyes.mesh.geometry, eyes.mesh.material as THREE.Material);

    this.legs = LEGS.map((L) => this.legSolve(defs, B, L.joints, L.front));
    // its storm marks: glowing runes, lightning crackling over them, the dark collar
    this.marks.build(rig, defs, B, wolfFur);
    this.disposables.push(this.marks);
    // above its shoulders: it rims the dark coat and lights the rock round it (in front of
    // the chest it burned a hot spot into the silver fur)
    this.light.position.set(0, 1.55, 0.2);
    this.body.add(this.light);
    this.object.add(this.body);
  }

  private legSolve(defs: BoneDef[], B: Record<string, number>, names: [string, string, string, string], front: boolean): LegSolve {
    const rest = names.map((n) => v3(defs[B[n]].at));
    const s1 = rest[1].clone().sub(rest[0]);
    const s2 = rest[2].clone().sub(rest[1]);
    const s3 = rest[3].clone().sub(rest[2]);
    return {
      bones: names.map((n) => B[n]) as [number, number, number, number],
      rest,
      L1: Math.hypot(s1.y, s1.z),
      L2: Math.hypot(s2.y, s2.z),
      psi: [elev(s1.y, s1.z), elev(s2.y, s2.z), elev(s3.y, s3.z)],
      front,
    };
  }

  headPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 1.1, 0.7);
    return r.bones[r.B.head].getWorldPosition(out);
  }

  /** the mouth (world) and the way it faces, for the howl's bolt */
  mouth(out: THREE.Vector3, dir: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 1.1, 1);
    const head = r.bones[r.B.head];
    out.set(NOSE[0], NOSE[1] - 0.04, NOSE[2] - 0.03).sub(this.headAt);
    head.localToWorld(out);
    dir.set(0, -0.12, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).normalize();
    return out;
  }

  /** a random point on its skin (world), lifted a little off the fur */
  skinPoint(out: THREE.Vector3, lift = 0.04) {
    const r = this.rig;
    if (!r) return out.copy(this.object.position);
    skinPoint(r, out, this.m4b);
    return out.addScaledVector(this.tmp2.copy(out).sub(this.object.position).setY(0).normalize(), lift);
  }

  /** a point on one leg (0 = shoulder/hip … 1 = paw), world */
  legPoint(leg: number, t: number, out: THREE.Vector3) {
    const r = this.rig;
    const L = this.legs[leg];
    if (!r || !L) return out.copy(this.object.position);
    const seg = Math.min(2, Math.floor(t * 3));
    const k = t * 3 - seg;
    r.bones[L.bones[seg]].getWorldPosition(out);
    r.bones[L.bones[seg + 1]].getWorldPosition(this.tmp2);
    return out.lerp(this.tmp2, k);
  }

  update(dt: number, t: number, c: WolfControl) {
    const r = this.rig;
    if (!r) return;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uGlow.value = c.glow;
    this.wu.uVein.value = c.surge;
    const howl = smooth(c.howl);
    const snarl = smooth(c.snarl) * (1 - howl);
    const crouch = smooth(c.crouch);
    // heavy breathing after the howl and in a snarl, slow at rest
    const pant = Math.max(snarl, howl * 0.3);
    u.uBreath.value = (0.005 + 0.004 * pant) * Math.sin(t * ((Math.PI * 2) / (3.4 - 2.2 * pant)));
    restPose(r);
    const B = r.B;
    const bn = r.bones;
    const rot = (n: string | number, x: number, y = 0, z = 0) => {
      this.e.set(x, y, z, 'YXZ');
      bn[typeof n === 'number' ? n : B[n]].quaternion.setFromEuler(this.e);
    };

    // ---- weight shifts at rest
    if (t > this.shiftAt) {
      this.shift = this.shift === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      this.shiftAt = t + 3.5 + Math.random() * 4;
    }
    this.shiftK += (this.shift - this.shiftK) * Math.min(1, dt * 1.5);
    const calm = 1 - Math.max(howl, snarl, crouch);

    // ---- the body over its planted paws: a crouch lowers it, the howl lifts the chest
    const root = bn[B.root];
    root.position.y += -0.17 * crouch - 0.035 * snarl + 0.025 * howl + Math.sin(t * 1.7) * 0.004 * calm;
    root.position.x += this.shiftK * 0.018 * calm;
    root.position.z += -0.03 * crouch + 0.02 * snarl;
    const rootP = 0.05 * crouch + 0.03 * snarl - 0.05 * howl;
    const spineP = -0.04 * howl + 0.02 * crouch;
    // proud at rest: the chest a little up and out
    const chestP = -0.1 * howl + 0.05 * snarl + 0.04 * crouch - 0.03 * calm;
    rot('root', rootP, 0, this.shiftK * 0.02 * calm);
    rot('spine', spineP);
    rot('chest', chestP);

    // ---- head and neck: watching what it watches; low in a snarl; thrown back to howl
    let yaw = Math.sin(t * 0.19) * 0.12 + Math.sin(t * 0.53 + 1) * 0.04;
    let pit = Math.sin(t * 0.31) * 0.04;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const dx = local.x;
      const dy = local.y - 1.1;
      const dz = local.z - 0.7;
      yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.0, 1.0) + yaw * 0.2;
      pit = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, -0.35, 0.4);
    }
    const kL = Math.min(1, dt * 2.6);
    this.look.x += (yaw - this.look.x) * kL;
    this.look.y += (pit - this.look.y) * kL;
    const ly = this.look.x * (1 - 0.7 * howl);
    const lp = this.look.y * (1 - howl);
    rot('neck', -0.02 - 0.08 * calm + lp * 0.35 + 0.32 * snarl - 0.75 * howl + 0.2 * crouch, ly * 0.45, 0);
    rot('head', lp * 0.5 - 0.16 * snarl - 0.2 * howl + 0.12 * crouch, ly * 0.5, Math.sin(t * 0.43) * 0.03 * calm);
    // the jaw: closed at rest, a breath of a pant after effort, teeth bared in a snarl, wide to howl
    const jaw = 0.012 * Math.max(0, Math.sin(t * 2.1)) * pant + 0.13 * snarl + 0.55 * howl;
    rot('jaw', jaw);

    // ---- ears: pricked and swivelling; laid back in a snarl, up and back to howl
    // (a positive x turn tips an ear forward)
    const flick = (k: number) => Math.max(0, Math.sin(t * 0.7 + k * 2.1)) ** 16 * 0.5;
    const earBack = 0.6 * snarl + 0.3 * howl + 0.3 * crouch;
    rot('earL', 0.04 - earBack + flick(1) * 0.3, 0.1 + Math.sin(t * 0.4) * 0.12 * calm + ly * 0.25, -flick(1) * 0.25 + 0.25 * snarl);
    rot('earR', 0.04 - earBack + flick(2) * 0.3, -0.1 + Math.sin(t * 0.4 + 1.9) * 0.12 * calm + ly * 0.25, flick(2) * 0.25 - 0.25 * snarl);

    // ---- the tail: a slow heavy sway; raised with the howl, low in a crouch
    // (it points back: a positive x turn lifts it)
    for (let i = 0; i < TAIL_N; i++) {
      const w = 0.4 + i * 0.16;
      // carried level and confident at rest
      const lift = i === 0 ? 0.08 * calm + 0.3 * howl - 0.28 * crouch + 0.12 * snarl : 0.04 * howl - 0.03;
      rot(`tail${i}`, lift + Math.sin(t * 0.8 - i * 0.5) * 0.03 * w, Math.sin(t * 0.55 - i * 0.45) * 0.13 * w * (0.6 + 0.4 * calm), 0);
    }

    // ---- legs: the paws stay planted, the joints are solved under the body
    this.object.updateMatrixWorld(true);
    const skin = r.skin;
    this.m4.copy(skin.matrixWorld).invert();
    const stampK = c.stamp > 0 ? Math.sin(Math.min(1, c.stamp) * Math.PI) : 0;
    this.legs.forEach((L, i) => {
      const parentP = L.front ? rootP + spineP + chestP : rootP;
      const J0 = bn[L.bones[0]].getWorldPosition(this.tmp).applyMatrix4(this.m4);
      // the paw's target: where it stands (a front paw can rise and strike the rock)
      const paw = L.rest[3].clone();
      if (i === 1 && stampK > 0) {
        paw.y += 0.16 * stampK;
        paw.z += 0.07 * stampK;
      }
      const T2y = paw.y + (L.rest[2].y - L.rest[3].y);
      const T2z = paw.z + (L.rest[2].z - L.rest[3].z);
      const dy = T2y - J0.y;
      const dz = T2z - J0.z;
      const dist = THREE.MathUtils.clamp(Math.hypot(dy, dz), Math.abs(L.L1 - L.L2) + 0.01, (L.L1 + L.L2) * 0.999);
      const A = Math.acos(THREE.MathUtils.clamp((L.L1 * L.L1 + dist * dist - L.L2 * L.L2) / (2 * L.L1 * dist), -1, 1));
      const phi = elev(dy, dz);
      // the elbow points back, the stifle forward
      const phi1 = L.front ? phi - A : phi + A;
      const J1y = J0.y + Math.sin(phi1) * L.L1;
      const J1z = J0.z + Math.cos(phi1) * L.L1;
      const phi2 = elev(T2y - J1y, T2z - J1z);
      const th1 = L.psi[0] - phi1 - parentP;
      const th2 = L.psi[1] - phi2 - (parentP + th1);
      const th3 = -(parentP + th1 + th2) + (i === 1 ? -0.5 * stampK : 0);
      rot(L.bones[0], th1);
      rot(L.bones[1], th2);
      rot(L.bones[2], th3);
      rot(L.bones[3], i === 1 ? 0.6 * stampK : 0);
    });

    // ---- eyes, light, wind in the fur
    if (t > this.blinkAt) {
      this.blinkT = t;
      this.blinkAt = t + 2.5 + Math.random() * 4.5;
    }
    const bk = (t - this.blinkT) / 0.22;
    const blink = bk < 0 || bk > 1 ? 0 : bk < 0.4 ? bk / 0.4 : 1 - (bk - 0.4) / 0.6;
    if (this.eyeU) {
      this.eyeU.uBlink.value = Math.max(blink * (1 - howl * 0.6), 0.35 * crouch * (1 - c.glow));
      this.eyeU.uGlow.value = c.glow;
      this.eyeU.uVein.value = c.surge;
      this.eyeU.uShow.value = c.reveal > 0.55 ? 1 : 0;
    }
    // (kept low: lit from inside it should glow, not glare white)
    this.light.intensity = (0.5 + 1.5 * c.glow + 5 * c.surge) * c.reveal * (0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3));
    this.wind.value.set(0.25 + Math.sin(t * 1.1) * 0.2, 0, -0.2 + Math.sin(t * 0.7) * 0.1);
    this.marks.update(t, c.glow, c.surge, c.reveal);
    this.object.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) bn[this.legs[i].bones[3]].getWorldPosition(this.paws[i]);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.rig = null;
  }
}
