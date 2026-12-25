/**
 * KAELUM, the Thunderstorm Griffin: an eagle's head and great feathered wings on
 * the body of a lion, built like the other guardians (an SDF body meshed once and
 * skinned to its skeleton) with a short storm-grey coat, a silver feathered
 * mantle (shell plumage), golden eagle eyes with round pupils, lightning veins
 * that light in its coat and through its wings when it calls the storm, and
 * layered feathered wings (primaries, secondaries, coverts) that open, beat and
 * fold.
 *
 * Commanding, not restless: it stands square and still, its head turning in
 * short, sharp moves like a bird of prey's, its tail swinging slowly.
 */
import * as THREE from 'three';
import type { KingdomQuality } from '../../Kingdom';
import { creatureUniforms, patchCreature } from '../alicorn/shaders';
import { Wings } from '../alicorn/wings';
import { LivingEyes } from '../guardian/eyes';
import { furMaterials, furShells } from '../guardian/fur';
import { buildRig, coarseSkin, restPose, smooth, v3, type Rig } from '../guardian/rig';
import { GRIFFIN_COLORS, GRIFFIN_EYE, GRIFFIN_HI, GRIFFIN_LO, GRIFFIN_WING_ROOT, griffinBones, griffinFur, griffinPrims, TAIL_N } from './anatomy';

export interface GriffinControl {
  /** 0 … 1: materialising out of the storm */
  reveal: number;
  /** storm light in its veins, eyes and wings (0 … 1) */
  glow: number;
  /** wings: 0 folded … 1 spread wide */
  spread: number;
  /** wingbeat amplitude (0 … 1) */
  flap: number;
  /** rearing up on its haunches, forepaws raised (0 … 1) */
  rear: number;
  /** where it looks (world space) */
  look: THREE.Vector3 | null;
  /** crouched low, ready to spring (0 … 1) */
  crouch: number;
  /** in the air: forelegs folded under the chest, hind legs and talons tucked back, tail streaming (0 … 1) */
  fly?: number;
}

export const griffinControl = (): GriffinControl => ({ reveal: 0, glow: 0, spread: 0, flap: 0, rear: 0, look: null, crouch: 0 });

const REVEAL_AT: [number, number, number] = [0, 1.5, 0.7];

export class Griffin {
  readonly object = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig | null = null;
  private u = creatureUniforms();
  private wind = { value: new THREE.Vector3() };
  private eyes: LivingEyes | null = null;
  private wings: Wings | null = null;
  private disposables: { dispose(): void }[] = [];
  private light = new THREE.PointLight(0x9fb8ff, 0, 7, 1.6);
  private look = new THREE.Vector2();
  private lookWant = new THREE.Vector2();
  private nextGlance = 0;
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private q2 = new THREE.Quaternion();
  private tmp = new THREE.Vector3();
  /** wing tips (world), for lightning arcs */
  readonly tips = [new THREE.Vector3(), new THREE.Vector3()];

  get ready() {
    return !!this.rig;
  }

  async build(q: KingdomQuality) {
    const defs = griffinBones();
    // (a light sheen only: at 0.8 the pale blue velvet washed the whole griffin out to lavender-white)
    const coat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.7,
      sheen: 0.3,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0.55, 0.6, 0.85),
      envMapIntensity: 0.8,
    });
    patchCreature(coat, this.u, { key: 'kaelum-coat', ao: true, breath: true, grain: true, storm: true, rim: 0.12, inner: 0.05, revealAt: REVEAL_AT, revealSpan: 2.6 });
    const cell = q.tier >= 2 ? 0.0105 : q.tier === 1 ? 0.0125 : 0.016;
    const rig = await buildRig(defs, griffinPrims(Object.fromEntries(defs.map((d, i) => [d.name, i]))), GRIFFIN_LO, GRIFFIN_HI, cell, GRIFFIN_COLORS, coat, q.shadows);
    this.rig = rig;
    this.body.add(rig.skin);
    this.disposables.push(rig.skin.geometry, coat);

    // ---- the short lion coat and the silver mantle of feathers: shells
    const shells = q.tier >= 2 ? 7 : q.tier === 1 ? 5 : 3;
    const furBase = await coarseSkin(rig, GRIFFIN_LO, GRIFFIN_HI, cell * 1.6, GRIFFIN_COLORS, coat, griffinFur);
    const mats = furMaterials(this.u, {
      key: 'kaelum',
      shells,
      density: 300,
      root: new THREE.Color(0.34, 0.36, 0.44),
      tip: new THREE.Color(0.86, 0.88, 0.94),
      sheen: new THREE.Color(0.55, 0.6, 1.0),
      droop: 0.7,
      // (a faint rim: at full glow a strong blue rim lit every strand edge, the whole griffin lavender)
      rim: new THREE.Color(0.07, 0.09, 0.26),
      revealAt: REVEAL_AT,
      revealSpan: 2.6,
      wind: this.wind,
    });
    for (const s of furShells(furBase, mats, q.shadows)) this.body.add(s);
    this.disposables.push(furBase.geometry, ...mats);

    // ---- eyes: an eagle's, golden-white with a round black pupil, under a heavy brow
    const head = rig.bones[rig.B.head];
    const headAt = v3(defs[rig.B.head].at);
    this.eyes = new LivingEyes(
      {
        r: 0.022,
        inset: 0.35,
        iris: {
          inner: 'rgb(255,240,170)',
          mid: 'rgb(240,190,60)',
          outer: 'rgb(200,130,30)',
          fibre: 'rgba(255,245,200,1)',
          limbal: 'rgb(60,30,5)',
          sclera: 'rgb(40,30,20)',
          pupil: { kind: 'round', r: 0.36 },
          size: 0.5,
          seed: 17,
        },
        glow: new THREE.Color(0.7, 0.8, 1.6),
        glowK: 0.8,
        shape: [1.1, 0.92],
        lid: new THREE.Color(0.55, 0.57, 0.62),
        // (the lid low under the brow: a raptor's level glare, not a wide round stare)
        open: 0.78,
      },
      [1, -1].map((sx) => ({
        at: v3([GRIFFIN_EYE[0] * sx, GRIFFIN_EYE[1], GRIFFIN_EYE[2]]).sub(headAt),
        gaze: new THREE.Vector3(0.7 * sx, 0.02, 0.72),
        // a raptor's level, piercing stare
        tilt: sx * 0.08,
      })),
    );
    head.add(this.eyes.group);
    this.disposables.push(this.eyes);

    // ---- wings: midnight-blue and storm-grey flight feathers, silver coverts
    // (in the chest bone's space, so they ride the body when it rears)
    const chest = rig.bones[rig.B.chest];
    const chestAt = v3(defs[rig.B.chest].at);
    this.wings = new Wings(this.u, coat, q.shadows, rig.field, {
      root: GRIFFIN_WING_ROOT,
      scale: 1.25,
      key: 'kaelum-feather',
      storm: true,
      iridescence: 0.25,
      sheen: new THREE.Color(0.55, 0.6, 1.0),
      sheenK: 0.22,
      color: (layer, r) => {
        const v = r();
        if (layer < 1) return new THREE.Color().setRGB(0.16 + 0.08 * v, 0.19 + 0.08 * v, 0.34 + 0.1 * v); // midnight flight feathers
        if (layer < 2) return new THREE.Color().setRGB(0.26 + 0.07 * v, 0.28 + 0.07 * v, 0.37 + 0.07 * v); // storm grey
        return new THREE.Color().setRGB(0.4 + 0.08 * v, 0.42 + 0.08 * v, 0.5 + 0.08 * v); // storm-silver coverts (white ones covered the folded wing)
      },
    });
    this.wings.group.position.copy(chestAt).multiplyScalar(-1);
    chest.add(this.wings.group);
    this.disposables.push(this.wings);

    this.light.position.set(0, 1.5, 0.9);
    this.body.add(this.light);
    this.object.add(this.body);
  }

  headPoint(out: THREE.Vector3) {
    const r = this.rig;
    if (!r) return out.set(0, 1.5, 0.65);
    return r.bones[r.B.head].getWorldPosition(out);
  }

  update(dt: number, t: number, c: GriffinControl) {
    const r = this.rig;
    if (!r) return;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uGlow.value = c.glow;
    u.uBreath.value = 0.006 * Math.sin(t * ((Math.PI * 2) / 3.6));
    restPose(r);
    const B = r.B;
    const bn = r.bones;
    const rot = (n: string, x: number, y = 0, z = 0) => {
      this.e.set(x, y, z, 'YXZ');
      bn[B[n]].quaternion.setFromEuler(this.e);
    };

    // ---- stance: square and still; rearing lifts the forequarters, a crouch lowers all
    const rear = smooth(c.rear);
    const crouch = smooth(c.crouch);
    const root = bn[B.root];
    root.position.y += -0.1 * crouch + 0.04 * rear;
    root.position.z += -0.08 * rear;
    rot('root', -0.55 * rear + 0.05 * crouch, 0, 0);
    rot('spine', -0.12 * rear, 0, 0);
    // hind legs stay planted: the hips undo the body's pitch
    for (const L of ['L', 'R']) {
      rot(`hp${L}`, 0.55 * rear - 0.2 * crouch, 0, 0);
      rot(`kn${L}`, -0.35 * rear - 0.45 * crouch, 0, 0);
      rot(`hk${L}`, 0.25 * rear + 0.7 * crouch, 0, 0);
      rot(`hf${L}`, -0.45 * rear - 0.05 * crouch, 0, 0);
      // forelegs: raised and curled, claws out, when it rears
      const side = L === 'L' ? 1 : -1;
      const paw = Math.sin(t * 1.3 + side) * 0.08 * rear;
      rot(`sh${L}`, -0.6 * rear - 0.3 * crouch + paw, 0, 0);
      rot(`el${L}`, 0.9 * rear + 0.3 * crouch, 0, 0);
      rot(`wr${L}`, -0.5 * rear + 0.2 * crouch, 0, 0);
      rot(`pw${L}`, 0.4 * rear, 0, 0);
    }
    const fly = smooth(c.fly ?? 0);
    if (fly > 0) {
      // an eagle's flight: forelegs folded under the breast, hind legs swept back
      const blend = (n: string, x: number) => {
        const q = bn[B[n]].quaternion;
        this.e.set(x, 0, 0, 'YXZ');
        q.slerp(this.q2.setFromEuler(this.e), fly);
      };
      for (const L of ['L', 'R']) {
        blend(`hp${L}`, 0.95);
        blend(`kn${L}`, -0.35);
        blend(`hk${L}`, 0.9);
        blend(`hf${L}`, 0.6);
        blend(`sh${L}`, -1.0);
        blend(`el${L}`, 1.7);
        blend(`wr${L}`, -0.9);
        blend(`pw${L}`, 0.5);
      }
    }

    // ---- head: a raptor's short, sharp glances, then a fixed stare at what it watches
    if (t > this.nextGlance) {
      this.lookWant.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.2);
      this.nextGlance = t + 1.2 + Math.random() * 2.6;
    }
    let yaw = this.lookWant.x;
    let pit = this.lookWant.y;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const dx = local.x;
      const dy = local.y - 1.5;
      const dz = local.z - 0.65;
      yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.0, 1.0) + this.lookWant.x * 0.15;
      pit = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, -0.4, 0.4);
    }
    // birds move their heads in quick snaps, then hold
    const snap = Math.min(1, dt * 9);
    this.look.x += (yaw - this.look.x) * snap;
    this.look.y += (pit - this.look.y) * snap;
    rot('neck', -0.1 + 0.45 * rear + this.look.y * 0.3 - 0.25 * crouch, this.look.x * 0.4, 0);
    rot('head', this.look.y * 0.6 - 0.25 * rear + 0.2 * crouch, this.look.x * 0.55, Math.sin(t * 0.37) * 0.04);

    // ---- the tail: a slow, heavy swing, the tuft flicking
    for (let i = 0; i < TAIL_N; i++) {
      const w = 0.3 + i * 0.18;
      rot(`tail${i}`, (i === 0 ? 0.1 - 0.2 * rear : 0.06 + Math.sin(t * 0.9 - i * 0.6) * 0.05 * w) * (1 - fly) + fly * (i === 0 ? -0.35 : 0.02 + Math.sin(t * 2.2 - i * 0.7) * 0.06), Math.sin(t * 0.55 - i * 0.5) * 0.22 * w * (1 - fly * 0.7), 0);
    }

    // ---- wings, eyes, light, wind
    this.wings?.update(dt, { spread: c.spread, flap: c.flap, rate: 0.9 + 0.5 * c.flap });
    if (this.wings) {
      this.wings.group.updateMatrixWorld(true);
      for (let i = 0; i < 2; i++) this.tips[i].copy(this.wings.tips[i]).applyMatrix4(this.wings.group.matrixWorld);
    }
    this.eyes?.update(t, c.glow, null, (1 - c.reveal) * 0.6);
    this.light.intensity = 6 * c.glow * c.reveal;
    this.wind.value.set(0.3 + Math.sin(t * 1.3) * 0.25, 0, -0.15 + Math.sin(t * 0.7) * 0.1);
    this.object.updateMatrixWorld(true);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.rig = null;
  }
}
