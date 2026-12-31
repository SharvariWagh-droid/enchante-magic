/**
 * THE ALICORN: the Nature kingdom's guardian. An original creature, built entirely
 * in code at load (no external model):
 *
 *   body   one seamless skinned surface meshed from an anatomical distance field
 *          (sdfMesh + anatomy): ribcage, shoulders, hindquarters, an arched neck,
 *          a refined head with eye sockets and nostrils, four jointed legs, hooves;
 *          baked ambient occlusion; pearl coat with sheen and iridescence.
 *   rig    29 bones (spine, neck, head, ears, 4 × 4 leg bones, 6 tail bones),
 *          animated procedurally: breathing, blinking, head and ear motion,
 *          weight shifts, a four-beat walk, rearing, bowing, flight.
 *   horn   a spiralled, pearlescent horn with light running up its grooves.
 *   eyes   glossy eyes with blinking lids.
 *   hair   ~500 skinned locks for mane, forelock and tail, draped by the field.
 *   wings  ~140 individually placed feathers per wing (wings.ts).
 *   magic  materialisation (dissolve with a glowing edge), inner glow, a light,
 *          and sparkles shed from the body, the horn, the hooves and the wingtips.
 */
import * as THREE from 'three';
import type { KingdomQuality } from '../../Kingdom';
import { BodyField, meshBody, type V3 } from '../sdfMesh';
import { alicornPrims, B, BODY_HI, BODY_LO, BONES, EYE, HEAD_DIR, HEAD_UP, hp, HORN_BASE, HORN_DIR, JOINT, PARENT } from './anatomy';
import { hairGeometry, maneLocks, sylvanTailLocks, tailLocks } from './hair';
import { creatureUniforms, patchCreature } from './shaders';
import { eyeTexture, hairTexture } from './textures';
import { Wings } from './wings';
import { A_COLORS, ANTLER_BASE, R_COLORS, R_EYE, R_HI, R_LO, reindeerPrims, S_COLORS, sylvaraPrims } from '../reindeer/anatomy';
import { FairyWings } from '../aurelia/fairyWings';
import { antlerGeometry } from '../reindeer/antlers';
import { LivingEyes } from '../guardian/eyes';
import { furMaterials, furShells } from '../guardian/fur';

/**
 * which creature the rig wears: the winged alicorn, the great forest reindeer
 * (antlers, no wings), AURELIA (a white deer with golden antlers hung with
 * crystals, fairy wings, golden filigree and a flowing tail), or SYLVARA, the
 * moss-crowned guardian (the default): a red deer of the summer forest, russet
 * coat with cream dapples, lit by the low sun, living antlers of bark and moss
 * with leaves and white blossoms and amber seed-lights hanging from them, and a
 * garland of ivy and blossom round her neck. No wings: a deer's silhouette.
 */
export type CreatureKind = 'alicorn' | 'reindeer' | 'aurelia' | 'sylvan';
/** SYLVARA's light: the low sun through the trees */
const SUN: [number, number, number] = [1.0, 0.74, 0.4];
/** AURELIA's coat under the low sun: warm, but kept pale (her portrait is cream-gold) */
const CREAM_SUN: [number, number, number] = [1.0, 0.88, 0.7];
/** the reindeer's magic light: warm spring gold */
const SPRING: [number, number, number] = [1.0, 0.86, 0.45];

export interface AlicornControl {
  /** forward speed (m/s) the caller moves it at: drives the walk */
  speed: number;
  /** 0 … 1 */
  rear: number;
  wings: number;
  flap: number;
  fly: number;
  bow: number;
  glow: number;
  reveal: number;
  /** a world point to look at */
  look: THREE.Vector3 | null;
  /** the head lowered to the ground to graze, legs set wide (0 … 1; deer only) */
  graze?: number;
  /** 0 … 1: going home (the dissolve burns softly instead of white-hot) */
  leaving?: number;
}

export const restControl = (): AlicornControl => ({
  speed: 0,
  rear: 0,
  wings: 0,
  flap: 0,
  fly: 0,
  bow: 0,
  glow: 0,
  reveal: 1,
  look: null,
});

const COAT: V3 = [0.79, 0.775, 0.86];
const HOOF: V3 = [0.5, 0.48, 0.56];
const MUZZLE: V3 = [0.44, 0.4, 0.5];
const EAR: V3 = [0.62, 0.56, 0.66];

const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** one leg's walk cycle: stance (planted, sweeping back) then swing (lifted, forward) */
function legCycle(ph: number) {
  const st = 0.62;
  if (ph < st) return { swing: 1 - 2 * (ph / st), lift: 0 };
  const u = (ph - st) / (1 - st);
  return { swing: -1 + 2 * smooth(u), lift: Math.sin(u * Math.PI) };
}

export class Alicorn {
  constructor(readonly kind: CreatureKind = 'alicorn') {}
  readonly object = new THREE.Group();
  /** the reindeer's antler tips (head-bone space) */
  private antlerTips: { mesh: THREE.Object3D; at: THREE.Vector3 }[] = [];
  /** the body pitches inside the object (rearing) */
  private body = new THREE.Group();
  private bones: THREE.Bone[] = [];
  private rest: THREE.Vector3[] = [];
  private skeleton: THREE.Skeleton | null = null;
  private skin: THREE.SkinnedMesh | null = null;
  /** the meshes that cast shadows once she is revealed (collected on the first update) */
  private casters: THREE.Mesh[] | null = null;
  private u = creatureUniforms();
  private wings: Wings | null = null;
  private fairy: FairyWings | null = null;
  /** AURELIA's crystals hanging from her antlers: they swing, and always hang down */
  private pendants: { holder: THREE.Object3D; phase: number; len: number }[] = [];
  private lids: THREE.Object3D[] = [];
  /** SYLVARA's living eyes (emerald and gold irises, real pupils, blinking lids) */
  private living: LivingEyes | null = null;
  private horn: THREE.Mesh | null = null;
  private hornTipLocal = new THREE.Vector3();
  private light = new THREE.PointLight(0xc8d8ff, 0, 7, 1.6);
  private sparkles: Sparkles | null = null;
  private disposables: { dispose(): void }[] = [];
  private restPos: Float32Array | null = null;
  private restSkin: Uint16Array | null = null;
  // state
  private walkPh = 0;
  private walkK = 0;
  private blinkAt = 2;
  /** the reindeer: when it last came up out of a bow (for a little head toss), and the tail's next flick */
  private tossAt = -10;
  private wasBowed = false;
  private tailFlickAt = 3;
  private tailFlickStart = -10;
  private blinkStart = -10;
  private cockSide = 0;
  private cockAt = 6;
  private look = new THREE.Vector2();
  private hoofDown = [true, true, true, true];
  private shadows = false;
  private tmp = new THREE.Vector3();
  private tmpM = new THREE.Matrix4();

  get ready() {
    return !!this.skin;
  }

  async build(q: KingdomQuality) {
    this.shadows = q.shadows;
    const deer = this.kind !== 'alicorn';
    const aur = this.kind === 'aurelia';
    const syl = this.kind === 'sylvan';
    // SYLVARA has AURELIA's slender, doe-like build
    const field = new BodyField(deer ? syl ? sylvaraPrims() : reindeerPrims(aur ? 'aurelia' : 'reindeer') : alicornPrims());
    const cell = q.tier >= 2 ? 0.0115 : q.tier === 1 ? 0.014 : 0.019;
    const m = deer ? await meshBody(field, R_LO, R_HI, cell, syl ? S_COLORS : aur ? A_COLORS : R_COLORS) : await meshBody(field, BODY_LO, BODY_HI, cell, [COAT, HOOF, MUZZLE, EAR]);
    this.restPos = m.position;
    this.restSkin = m.skinIndex;

    // ---- skeleton
    for (const name of BONES) {
      const b = new THREE.Bone();
      b.name = name;
      const par = PARENT[name];
      const p = v3(JOINT[name]);
      if (par) p.sub(v3(JOINT[par]));
      b.position.copy(p);
      b.rotation.order = 'YXZ';
      this.bones.push(b);
      this.rest.push(p.clone());
    }
    BONES.forEach((name, i) => {
      const par = PARENT[name];
      if (par) this.bones[B[par]].add(this.bones[i]);
    });

    // ---- the body
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
    const col = new Float32Array((m.color.length / 4) * 3);
    const ao = new Float32Array(m.color.length / 4);
    for (let i = 0; i < ao.length; i++) {
      col[i * 3] = m.color[i * 4];
      col[i * 3 + 1] = m.color[i * 4 + 1];
      col[i * 3 + 2] = m.color[i * 4 + 2];
      ao[i] = m.color[i * 4 + 3];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
    geo.setAttribute('aBreath', new THREE.BufferAttribute(m.breath, 1));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    const coat = syl
      ? new THREE.MeshPhysicalMaterial({
          // a summer coat: short, dense, a soft warm sheen where the low sun grazes it
          vertexColors: true,
          roughness: 0.66,
          envMapIntensity: 0.55,
          sheen: 0.4,
          sheenRoughness: 0.42,
          sheenColor: new THREE.Color(1.0, 0.76, 0.46),
        })
      : aur
      ? new THREE.MeshPhysicalMaterial({
          // ivory fur with a soft golden sheen where the light grazes it
          vertexColors: true,
          roughness: 0.6,
          envMapIntensity: 0.7,
          sheen: 0.9,
          sheenRoughness: 0.45,
          sheenColor: new THREE.Color(1.0, 0.8, 0.48),
        })
      : deer
      ? new THREE.MeshPhysicalMaterial({
          // a dense, soft winter coat: matte, with a warm sheen where the light grazes it
          vertexColors: true,
          roughness: 0.72,
          envMapIntensity: 0.5,
          sheen: 0.35,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(0.55, 0.36, 0.2),
        })
      : new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.52,
          envMapIntensity: 0.75,
          sheen: 0.7,
          sheenRoughness: 0.45,
          sheenColor: new THREE.Color(0.72, 0.72, 0.98),
          iridescence: 0.6,
          iridescenceIOR: 1.32,
          iridescenceThicknessRange: [240, 540],
          clearcoat: 0.12,
          clearcoatRoughness: 0.5,
        });
    if (syl)
      patchCreature(coat, this.u, {
        key: 'sylvan-coat',
        ao: true,
        breath: true,
        inner: 0.05,
        rim: 0.1,
        grain: true,
        dapples: true,
        tint: CREAM_SUN,
      });
    else if (aur)
      patchCreature(coat, this.u, {
        key: 'aurelia-coat',
        ao: true,
        breath: true,
        inner: 0.2,
        rim: 0.28,
        grain: true,
        filigree: true,
        tint: SPRING,
      });
    else if (deer)
      patchCreature(coat, this.u, {
        key: 'deer-coat',
        ao: true,
        breath: true,
        inner: 0.1,
        rim: 0.2,
        grain: true,
        markings: true,
        tint: SPRING,
      });
    else
      patchCreature(coat, this.u, {
        key: 'coat',
        ao: true,
        breath: true,
        stockings: true,
        inner: 0.18,
        rim: 0.22,
        grain: true,
      });
    const skin = new THREE.SkinnedMesh(geo, coat);
    skin.frustumCulled = false;
    skin.castShadow = q.shadows;
    skin.receiveShadow = q.shadows;
    skin.add(this.bones[0]);
    skin.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    skin.bind(this.skeleton, new THREE.Matrix4());
    this.body.add(skin);
    if ((syl || aur) && q.tier >= 1) await this.buildFur(field, q, cell, coat, skin);
    this.disposables.push(geo, coat);

    const head = this.bones[B.head];
    const headAt = v3(JOINT.head);
    if (deer) this.buildAntlers(head, headAt, q.shadows);
    if (syl) {
      this.buildSylvan(head, headAt);
      this.buildSylvanTail(field, q);
    } else if (aur) this.buildAurelia(field, q, head, headAt);
    else this.buildHairAndHorn(field, q, head, headAt);

    // ---- eyes and lids
    if (syl || aur) {
      // the forest god's eyes: a real iris round a pupil, a wet cornea with a
      // catchlight, dark lashes and blinking lids. SYLVARA's are a deer's deep, dark
      // eyes in warm amber: dark amber-brown with a gleam of gold round a wide pupil
      // (bright gold made them look like a cartoon's); AURELIA's warm amber, lit from
      // within by soft gold.
      this.living = new LivingEyes(
        {
          // AURELIA's are large, dark-rimmed almond eyes, clearly defined in her face
          r: aur ? 0.02 : 0.024,
          inset: aur ? 0.6 : 0.72,
          rimW: aur ? undefined : 0.2,
          glint: aur ? undefined : 0.15,
          lashes: aur ? undefined : 14,
          iris: aur
            ? {
                inner: 'rgb(250,215,120)',
                mid: 'rgb(214,128,40)',
                outer: 'rgb(120,58,18)',
                fibre: 'rgba(255,230,150,1)',
                limbal: 'rgb(40,18,6)',
                sclera: 'rgb(48,32,22)',
                pupil: { kind: 'round', r: 0.36 },
                size: 0.5,
                seed: 11,
              }
            : {
                // AURELIA: a real deer's eyes, black and glossy all over (no white, barely
                // a hint of deep brown round the pupil), with a bright wet glint
                inner: 'rgb(34,20,10)',
                mid: 'rgb(14,8,4)',
                outer: 'rgb(5,3,2)',
                fibre: 'rgba(60,36,18,1)',
                limbal: 'rgb(2,1,1)',
                sclera: 'rgb(3,3,3)',
                pupil: { kind: 'round', r: 0.45 },
                size: 0.9,
                seed: 7,
              },
          // (her soft golden-green glow round the eyes)
          glow: aur ? new THREE.Color(1.1, 0.7, 0.25) : new THREE.Color(0.55, 1.0, 0.32),
          glowK: aur ? 0.6 : 0.05,
          shape: aur ? [1.2, 0.86] : [1.45, 0.86],
          lid: aur ? new THREE.Color(0.3, 0.22, 0.16) : new THREE.Color(0.11, 0.065, 0.035),
          open: 0.95,
        },
        [1, -1].map((sx) => {
          const at = v3(R_EYE);
          at.x *= sx;
          return { at: at.sub(headAt), gaze: new THREE.Vector3(0.84 * sx, 0.06, 0.54) };
        }),
      );
      head.add(this.living.group);
      this.disposables.push(this.living);
    }
    const eyeTex = eyeTexture();
    // (a deer's eyes: large, dark and gentle)
    const eyeMat = deer
      ? new THREE.MeshPhysicalMaterial({
          // the forest god's eyes: deep amber with a soft golden light in them
          color: aur || syl ? new THREE.Color(0.07, 0.035, 0.012) : new THREE.Color(0.16, 0.07, 0.01),
          emissive: new THREE.Color(0.55, 0.32, 0.05),
          emissiveIntensity: aur || syl ? 0.1 : 0.35,
          roughness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          envMapIntensity: 2,
        })
      : new THREE.MeshPhysicalMaterial({
          map: eyeTex,
          roughness: 0.08,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          envMapIntensity: 1.6,
        });
    const er = aur || syl ? 0.023 : deer ? 0.021 : 0.0215;
    const eyeGeo = new THREE.SphereGeometry(er, 28, 18);
    const lidGeo = new THREE.SphereGeometry(er * 1.107, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const lidMat = deer
      ? new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0.11, 0.065, 0.035),
          roughness: 0.75,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0.62, 0.6, 0.68),
          roughness: 0.55,
          sheen: 0.6,
          sheenColor: new THREE.Color(0.7, 0.7, 0.95),
        });
    for (const sx of syl || aur ? [] : [1, -1]) {
      const g = new THREE.Group();
      const at = v3(deer ? R_EYE : EYE);
      at.x *= sx;
      g.position.copy(at.sub(headAt));
      // horse eyes look out to the side and a little forward, along the face
      const gaze = new THREE.Vector3(0.84 * sx, 0.06, 0.54).normalize();
      const upv = new THREE.Vector3(0, 1, 0).sub(gaze.clone().multiplyScalar(gaze.y)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(upv, gaze), upv, gaze));
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      if (aur || syl) {
        // a doe's eye: almond-shaped and set into the face, not a ball on it,
        // ringed in dark lashes, with a bright catchlight (what makes it look alive)
        eye.scale.set(1.15, 0.78, 0.62);
        eye.position.z = -er * 0.28;
        const rim = new THREE.Mesh(this.eyeRimGeo(er), this.eyeRimMat());
        rim.scale.set(1.15, 0.8, 1);
        rim.position.z = er * 0.05;
        const glint = new THREE.Mesh(this.glintGeo(er), this.glintMat());
        glint.position.set(er * 0.32, er * 0.26, er * 0.2);
        g.add(rim, glint);
      }
      g.add(eye);
      const upper = new THREE.Mesh(lidGeo, lidMat);
      const lower = new THREE.Mesh(lidGeo, lidMat);
      lower.rotation.x = Math.PI + (deer ? 0.85 : 0.42);
      g.add(upper, lower);
      this.lids.push(upper);
      head.add(g);
    }
    this.disposables.push(eyeTex, eyeMat, eyeGeo, lidGeo, lidMat);

    // ---- wings: attached at the withers (the alicorn only)
    if (!deer) {
      this.wings = new Wings(this.u, coat, q.shadows, field);
      this.body.add(this.wings.group);
    }

    // ---- light and sparkles
    this.light.position.set(0, 1.45, 0.65);
    if (deer) this.light.color.setRGB(1, 0.85, 0.55);
    if (aur) this.light.color.setRGB(1, 0.9, 0.72);
    if (syl) this.light.color.setRGB(1, 0.78, 0.5);
    this.body.add(this.light);
    // (SYLVARA's sparkles are warm, like pollen in the low sun)
    this.sparkles = new Sparkles(Math.round(900 * Math.max(0.5, q.density)), syl);
    this.object.add(this.body);
    void HEAD_DIR;
  }

  /** the alicorn's mane, forelock, tail and horn */
  private buildHairAndHorn(field: BodyField, q: KingdomQuality, head: THREE.Bone, headAt: THREE.Vector3) {
    // ---- mane, forelock, tail
    const hairTex = hairTexture();
    const hairMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: hairTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.4,
      sheen: 1,
      sheenRoughness: 0.3,
      sheenColor: new THREE.Color(0.85, 0.88, 1),
      iridescence: 0.5,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [200, 480],
    });
    patchCreature(hairMat, this.u, {
      key: 'hair',
      hair: true,
      inner: 0.15,
      rim: 0.12,
    });
    const d = q.density;
    const mane = new THREE.SkinnedMesh(hairGeometry(field, maneLocks(field, d)), hairMat);
    const tailAxis = (p: THREE.Vector3) =>
      new THREE.Vector3(p.x, 0, 0)
        .normalize()
        .add(new THREE.Vector3(0, 0.3, -0.6))
        .normalize();
    const tail = new THREE.SkinnedMesh(hairGeometry(field, tailLocks(field, d), tailAxis), hairMat);
    for (const h of [mane, tail]) {
      h.frustumCulled = false;
      h.castShadow = q.shadows;
      h.bind(this.skeleton!, new THREE.Matrix4());
      this.body.add(h);
      this.disposables.push(h.geometry);
    }
    this.disposables.push(hairMat, hairTex);

    // ---- the horn
    const hornGeo = hornGeometry();
    const hornMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.95, 0.93, 0.99),
      roughness: 0.16,
      iridescence: 1,
      iridescenceIOR: 1.75,
      iridescenceThicknessRange: [280, 820],
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      sheen: 0.4,
      sheenColor: new THREE.Color(0.8, 0.85, 1),
    });
    patchCreature(hornMat, this.u, {
      key: 'horn',
      horn: true,
      revealOff: v3(HORN_BASE),
    });
    const horn = new THREE.Mesh(hornGeo, hornMat);
    horn.position.copy(v3(HORN_BASE).sub(headAt));
    horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(HORN_DIR));
    horn.castShadow = q.shadows;
    head.add(horn);
    this.horn = horn;
    this.hornTipLocal.set(0, 0.42, 0);
    this.disposables.push(hornGeo, hornMat);
  }

  /** the reindeer's antlers: on the head bone, dissolving in with the body */
  private buildAntlers(head: THREE.Bone, headAt: THREE.Vector3, shadows: boolean) {
    const aur = this.kind === 'aurelia';
    const syl = this.kind === 'sylvan';
    const mat = syl
      ? new THREE.MeshPhysicalMaterial({
          // AURELIA's antlers: living wood, warm bark under soft velvet
          color: new THREE.Color(0.15, 0.08, 0.035),
          roughness: 0.82,
          sheen: 0.45,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color(0.38, 0.25, 0.14),
        })
      : aur
      ? new THREE.MeshPhysicalMaterial({
          // AURELIA's antlers: polished living gold, lit from within
          color: new THREE.Color(0.95, 0.6, 0.18),
          metalness: 0.9,
          roughness: 0.22,
          emissive: new THREE.Color(1.0, 0.55, 0.12),
          // a warm inner light, not a glare: the gold keeps its polish up close
          emissiveIntensity: 0.2,
          clearcoat: 0.6,
          clearcoatRoughness: 0.2,
        })
      : new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.5,
      sheen: 0.6,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0.6, 0.48, 0.32),
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    });
    this.disposables.push(mat);
    for (const sx of [1, -1] as const) {
      const { geo, tips, foliage, pendants } = antlerGeometry(sx, syl ? 'sylvan' : aur ? 'aurelia' : 'reindeer');
      const base = v3(ANTLER_BASE);
      base.x *= sx;
      const mk = new THREE.MeshPhysicalMaterial();
      mk.copy(mat);
      patchCreature(mk, this.u, {
        key: `antler${sx}`,
        revealOff: base,
        inner: syl ? 0.08 : aur ? 0.1 : 0.25,
        tint: syl ? SUN : SPRING,
        veins: aur || syl ? undefined : 0.9,
        // (wood-coloured: bark, not moss)
        moss: false,
      });
      const mesh = new THREE.Mesh(geo, mk);
      mesh.position.copy(base.clone().sub(headAt));
      mesh.castShadow = shadows;
      head.add(mesh);
      // leaves and glowing blossoms growing on the antlers
      const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
      patchCreature(fm, this.u, { key: `foliage${sx}`, revealOff: base, inner: syl ? 0.08 : 0.15, tint: syl ? SUN : SPRING, veins: syl ? 0.3 : aur ? 0.45 : 1.6 });
      const leaves = new THREE.Mesh(foliage, fm);
      leaves.position.copy(mesh.position);
      head.add(leaves);
      this.disposables.push(foliage, fm);
      for (const at of tips) this.antlerTips.push({ mesh, at });
      if (aur) this.hangCrystals(mesh, pendants, sx);
      // (crystals hang from her antlers, as in her portrait)
      if (syl) this.hangCrystals(mesh, pendants, sx);
      this.disposables.push(geo, mk);
    }
  }

  /** crystals on fine golden threads, hanging from AURELIA's antlers */
  private crystalGeo: THREE.BufferGeometry | null = null;
  /** her necklace's emerald (it glows with the forest's magic) */
  private emeraldMat: THREE.MeshPhysicalMaterial | null = null;
  private crystalMat: THREE.Material | null = null;
  private threadMat: THREE.Material | null = null;
  private hangCrystals(antler: THREE.Mesh, at: THREE.Vector3[], sx: number, seeds = false) {
    if (!this.crystalGeo && seeds) {
      // SYLVARA: little amber seed-lights, like lanterns, on threads of spider silk
      const g = new THREE.SphereGeometry(0.011, 12, 8);
      g.scale(1, 1.35, 1);
      this.crystalGeo = g;
      this.crystalMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.7, 0.3), emissive: new THREE.Color(1.0, 0.6, 0.2), emissiveIntensity: 1.4, roughness: 0.4 });
      this.threadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.72, 0.62), transparent: true, opacity: 0.5 });
      this.disposables.push(g, this.crystalMat, this.threadMat);
    }
    if (!this.crystalGeo) {
      const g = new THREE.OctahedronGeometry(0.02, 0);
      g.scale(1, 1.9, 1);
      this.crystalGeo = g;
      this.crystalMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0.8, 0.86, 1.0),
        emissive: new THREE.Color(0.55, 0.62, 1.0),
        emissiveIntensity: 0.7,
        roughness: 0.04,
        metalness: 0,
        iridescence: 1,
        iridescenceIOR: 1.6,
        clearcoat: 1,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      });
      this.threadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.45) });
      this.disposables.push(g, this.crystalMat, this.threadMat);
    }
    at.forEach((p, i) => {
      const len = 0.05 + ((i * 37 + (sx > 0 ? 11 : 23)) % 7) * 0.012;
      const holder = new THREE.Group();
      holder.position.copy(p);
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, len, 3), this.threadMat!);
      thread.position.y = -len / 2;
      this.disposables.push(thread.geometry);
      const gem = new THREE.Mesh(this.crystalGeo!, this.crystalMat!);
      gem.position.y = -len - 0.035;
      holder.add(thread, gem);
      antler.add(holder);
      this.pendants.push({ holder, phase: i * 1.7 + (sx > 0 ? 0 : 0.9), len });
    });
  }

  private shared = new Map<string, THREE.BufferGeometry | THREE.Material>();
  private once<T extends THREE.BufferGeometry | THREE.Material>(key: string, make: () => T): T {
    let v = this.shared.get(key) as T | undefined;
    if (!v) {
      v = make();
      this.shared.set(key, v);
      this.disposables.push(v);
    }
    return v;
  }
  /**
   * SYLVARA's coat: short, dense summer fur as shells over a coarser copy of
   * her body (longer at the throat and chest, shortest on the face and legs).
   * Medium and High quality; Low keeps the painted grain of the smooth coat.
   */
  private async buildFur(field: BodyField, q: KingdomQuality, cell: number, coat: THREE.Material, base: THREE.SkinnedMesh) {
    const aur = this.kind === 'aurelia';
    const m = await meshBody(field, R_LO, R_HI, cell * 1.7, aur ? A_COLORS : S_COLORS);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
    const n = m.position.length / 3;
    const col = new Float32Array(n * 3);
    const fur = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      col[i * 3] = m.color[i * 4];
      col[i * 3 + 1] = m.color[i * 4 + 1];
      col[i * 3 + 2] = m.color[i * 4 + 2];
      const y = m.position[i * 3 + 1];
      const z = m.position[i * 3 + 2];
      // throat ruff, body, legs, hooves (none), face
      const throat = Math.exp(-(((y - 1.45) / 0.25) ** 2) - (((z - 0.75) / 0.2) ** 2));
      fur[i] = aur
        ? // AURELIA: a soft long coat, a flowing ruff down the throat and breast
          y < 0.1 ? 0 : y < 0.75 ? 0.005 : z > 0.95 && y > 1.6 ? 0.004 : 0.011 + 0.026 * throat
        : // her fluffy white ruff down the throat and breast
          y < 0.1 ? 0 : y < 0.75 ? 0.004 : z > 0.95 && y > 1.6 ? 0.0035 : 0.008 + 0.032 * throat;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aFur', new THREE.BufferAttribute(fur, 1));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    const furBase = new THREE.SkinnedMesh(geo, coat);
    furBase.bind(base.skeleton, base.bindMatrix);
    const mats = furMaterials(this.u, {
      key: aur ? 'aurelia' : 'sylvara',
      shells: q.tier >= 2 ? (aur ? 6 : 4) : 3,
      density: aur ? 480 : 420,
      // AURELIA: ivory fur with cool roots and sun-gold tips, a warm golden rim
      // (the forest deer: deep chestnut roots, tips only a little lighter, so the coat
      // reads chestnut-brown in the forest's haze instead of pale tan)
      root: aur ? new THREE.Color(0.7, 0.66, 0.66) : new THREE.Color(0.52, 0.44, 0.4),
      tip: aur ? new THREE.Color(1.1, 1.06, 0.98) : new THREE.Color(0.98, 0.9, 0.82),
      sheen: aur ? new THREE.Color(1.0, 0.8, 0.45) : new THREE.Color(1.0, 0.86, 0.58),
      droop: aur ? 0.6 : 0.5,
      rim: aur ? new THREE.Color(1.0, 0.82, 0.45) : new THREE.Color(0.7, 0.9, 0.35),
      revealAt: [0, 2.05, 1.2],
      revealSpan: 3.1,
    });
    for (const sh of furShells(furBase, mats, false)) this.body.add(sh);
    this.disposables.push(geo, ...mats);
  }

  private eyeRimGeo = (er: number) => this.once('eyeRim', () => new THREE.TorusGeometry(er * 1.02, er * 0.2, 8, 32));
  private eyeRimMat = () => this.once('eyeRimMat', () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.035, 0.028, 0.028), roughness: 0.6 }));
  private glintGeo = (er: number) => this.once('glint', () => new THREE.SphereGeometry(er * 0.2, 10, 6));
  private glintMat = () => this.once('glintMat', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.55, 1.45) }));

  /**
   * AURELIA's ears: large, leaf-shaped cups on the ear bones (so they still
   * swivel and flick): ivory fur outside, rosy pink inside, the tips pointed.
   */
  private buildEars(out: V3 = [0.9, 0.84, 0.74], inn: V3 = [0.95, 0.62, 0.62], sheen: V3 = [1, 0.82, 0.5], size = 1, up = 0.42) {
    const geo = new THREE.SphereGeometry(1, 22, 14, 0, Math.PI);
    geo.rotateY(Math.PI); // the cup opens toward +z
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const taper = y > 0 ? 1 - 0.8 * Math.pow(y, 1.6) : 1 - 0.25 * y * y;
      p.setX(i, p.getX(i) * taper);
      p.setZ(i, p.getZ(i) * (0.6 + 0.4 * taper));
    }
    geo.translate(0, 1, 0); // the root at the origin
    geo.scale(0.038 * size, 0.095 * size, 0.02 * size);
    geo.computeVertexNormals();
    this.disposables.push(geo);
    const outer = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...out), roughness: 0.6, sheen: 0.9, sheenColor: new THREE.Color(...sheen), side: THREE.FrontSide });
    const inner = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...inn), roughness: 0.7, sheen: 0.5, sheenColor: new THREE.Color(1, 0.8, 0.8), side: THREE.BackSide });
    for (const sx of [1, -1] as const) {
      const bone = this.bones[sx > 0 ? B.earR : B.earL];
      const root = new THREE.Vector3(0.112 * sx, 2.18, 1.0);
      for (const [m, k] of [
        [outer, 'o'],
        [inner, 'i'],
      ] as const) {
        const mat = new THREE.MeshPhysicalMaterial();
        mat.copy(m);
        patchCreature(mat, this.u, { key: `ear${k}${sx}`, revealOff: root, inner: 0.15, tint: SPRING });
        const ear = new THREE.Mesh(geo, mat);
        ear.position.copy(root.clone().sub(v3(JOINT[sx > 0 ? 'earR' : 'earL'])));
        // pointing up, out and a little back; the cup facing forward and out
        const Y = new THREE.Vector3(0.9 * sx, up, -0.14).normalize();
        const Z0 = new THREE.Vector3(0.45 * sx, 0.05, 1).normalize();
        const Z = Z0.addScaledVector(Y, -Z0.dot(Y)).normalize();
        const X = new THREE.Vector3().crossVectors(Y, Z);
        ear.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
        bone.add(ear);
        this.disposables.push(mat);
      }
    }
  }

  /**
   * SYLVARA build (AURELIA): her large leaf-shaped ears (cream-gold outside, warm
   * cream inside) and a necklace of golden vines with an emerald at her breast.
   */
  private buildSylvan(head: THREE.Bone, headAt: THREE.Vector3) {
    void head;
    void headAt;
    // (a deer's ears are big: they frame her face, raised and turned toward you)
    this.buildEars([0.3, 0.15, 0.06], [0.72, 0.52, 0.44], [1.0, 0.7, 0.4], 1.32, 0.62);
    const neck = this.bones[B.neck1];
    const n0 = v3(JOINT.neck1);
    // ---- her necklace (the portrait): a vine of living gold round the base of her neck,
    // a second finer vine twining round it, small gold leaves, and an emerald at her breast
    // (out beyond the fur of her ruff, so it sits on top of it, not buried in it)
    const ring = (a: number, out = 0) =>
      new THREE.Vector3(Math.sin(a) * (0.232 + out), 1.41 - 0.13 * (0.5 + 0.5 * Math.cos(a)), 0.52 + Math.cos(a) * (0.3 + out));
    const N = 48;
    const main: THREE.Vector3[] = [];
    const twine: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      main.push(ring(a).sub(n0));
      // the finer vine winds round the main one
      const w = a * 9;
      twine.push(ring(a, 0.011 * Math.cos(w)).add(new THREE.Vector3(0, 0.011 * Math.sin(w), 0)).sub(n0));
    }
    const vineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(main, true), 160, 0.009, 8, true);
    const twineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(twine, true), 240, 0.0042, 6, true);
    const gold = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(1.0, 0.72, 0.3), metalness: 1, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: new THREE.Color(0.35, 0.22, 0.05), emissiveIntensity: 0.25, envMapIntensity: 1.8 });
    patchCreature(gold, this.u, { key: 'necklace', revealOff: n0, inner: 0.05 });
    const goldI = gold.clone();
    patchCreature(goldI, this.u, { key: 'necklace-leaf', revealOff: n0, instanced: true, inner: 0.05 });
    const emerald = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.05, 0.6, 0.22),
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      emissive: new THREE.Color(0.08, 0.7, 0.25),
      emissiveIntensity: 0.55,
      flatShading: true,
      envMapIntensity: 1.2,
    });
    this.emeraldMat = emerald;
    const leaf = new THREE.SphereGeometry(1, 8, 5);
    leaf.scale(0.015, 0.0025, 0.028);
    leaf.translate(0, 0, 0.022);
    const leaves = new THREE.InstancedMesh(leaf, goldI, 30);
    const d = new THREE.Object3D();
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + 0.08;
      const c = ring(a);
      const out = new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize();
      d.position.copy(c).sub(n0);
      d.lookAt(d.position.clone().add(out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i % 2 ? 1.1 : -1.1).add(new THREE.Vector3(0, i % 2 ? 0.5 : -0.5, 0))));
      d.scale.setScalar(0.85 + 0.3 * Math.abs(Math.sin(i * 2.1)));
      d.updateMatrix();
      leaves.setMatrixAt(i, d.matrix);
    }
    // the emerald, in a gold setting with three small leaves, at the lowest point in front
    const front = ring(0).sub(n0);
    const setting = new THREE.TorusGeometry(0.032, 0.005, 8, 24);
    const settingM = new THREE.Mesh(setting, gold);
    settingM.position.copy(front).add(new THREE.Vector3(0, -0.045, 0.014));
    settingM.rotation.set(-0.35, 0, 0);
    const gemGeo = new THREE.OctahedronGeometry(1, 0);
    gemGeo.scale(0.024, 0.034, 0.014);
    const gem = new THREE.Mesh(gemGeo, emerald);
    gem.position.copy(settingM.position).add(new THREE.Vector3(0, 0, 0.004));
    gem.rotation.set(-0.35, 0, 0);
    const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.026, 6), gold);
    bail.position.copy(front).add(new THREE.Vector3(0, -0.016, 0.007));
    const vine = new THREE.Mesh(vineGeo, gold);
    const fine = new THREE.Mesh(twineGeo, gold);
    for (const o of [vine, fine, leaves, settingM, gem, bail]) {
      o.frustumCulled = false;
      neck.add(o);
    }
    this.disposables.push(vineGeo, twineGeo, gold, goldI, emerald, leaf, setting, gemGeo, bail.geometry);
  }

  /** SYLVARA's tail: a full plume of russet hair that warms to cream and gold at its tips */
  private buildSylvanTail(field: BodyField, q: KingdomQuality) {
    const hairTex = hairTexture();
    const hairMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: hairTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.5,
      sheen: 0.9,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color(1.0, 0.9, 0.7),
      envMapIntensity: 0.5,
    });
    patchCreature(hairMat, this.u, { key: 'sylvan-tail', hair: true, inner: 0.06, rim: 0.22, tint: CREAM_SUN });
    const tailAxis = (p: THREE.Vector3) => new THREE.Vector3(p.x, 0, 0).normalize().add(new THREE.Vector3(0, 0.45, -0.5)).normalize();
    const tail = new THREE.SkinnedMesh(hairGeometry(field, sylvanTailLocks(field, Math.max(0.6, q.density)), tailAxis), hairMat);
    tail.frustumCulled = false;
    tail.bind(this.skeleton!, new THREE.Matrix4());
    this.body.add(tail);
    this.disposables.push(tail.geometry, hairMat, hairTex);
  }

  /** AURELIA: fairy wings, a flowing luminous tail, and jewels on her brow and breast */
  private buildAurelia(field: BodyField, q: KingdomQuality, head: THREE.Bone, headAt: THREE.Vector3) {
    this.buildEars();
    // ---- wings at the withers
    this.fairy = new FairyWings(this.u, new THREE.Vector3(0.085, 1.56, 0.3), 1.5);
    this.body.add(this.fairy.group);
    // ---- the flowing tail: long silky locks, glowing softly
    const hairTex = hairTexture();
    const hairMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(1.0, 0.95, 0.86),
      map: hairTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.38,
      sheen: 1,
      sheenRoughness: 0.3,
      sheenColor: new THREE.Color(1.0, 0.84, 0.55),
    });
    patchCreature(hairMat, this.u, { key: 'aurelia-hair', hair: true, inner: 0.7, rim: 0.4, tint: SPRING });
    const tailAxis = (p: THREE.Vector3) => new THREE.Vector3(p.x, 0, 0).normalize().add(new THREE.Vector3(0, 0.3, -0.6)).normalize();
    const tail = new THREE.SkinnedMesh(hairGeometry(field, tailLocks(field, q.density * 1.3, true), tailAxis), hairMat);
    tail.frustumCulled = false;
    tail.bind(this.skeleton!, new THREE.Matrix4());
    this.body.add(tail);
    this.disposables.push(tail.geometry, hairMat, hairTex);
    // ---- jewels: a crystal on the brow and a larger one on the breast, set in gold
    const jewel = (r: number) => {
      const g = new THREE.OctahedronGeometry(r, 0);
      g.scale(0.8, 1.15, 0.55);
      const m = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0.82, 0.9, 1),
        emissive: new THREE.Color(0.5, 0.65, 1),
        emissiveIntensity: 0.9,
        roughness: 0.03,
        iridescence: 1,
        clearcoat: 1,
        flatShading: true,
      });
      const setting = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, r * 0.16, 6, 20), new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 0.76, 0.36), metalness: 0.9, roughness: 0.3 }));
      const o = new THREE.Group();
      o.add(new THREE.Mesh(g, m), setting);
      this.disposables.push(g, m, setting.geometry, setting.material as THREE.Material);
      return o;
    };
    const brow = jewel(0.016);
    brow.position.copy(v3(hp(0.1, 0.1)).sub(headAt));
    brow.lookAt(brow.position.clone().add(v3(HEAD_UP).multiplyScalar(0.4).add(v3(HEAD_DIR))));
    head.add(brow);
    const breast = jewel(0.034);
    const neck = this.bones[B.neck1];
    breast.position.copy(new THREE.Vector3(0, 1.36, 0.76).sub(v3(JOINT.neck1)));
    breast.rotation.x = -0.35;
    neck.add(breast);
  }

  /** the sparkles live in the world (their trails stay behind as it moves) */
  get particles() {
    return this.sparkles?.points ?? null;
  }

  /** the middle of the face (for close-ups) */
  headPoint(out: THREE.Vector3) {
    const h = this.bones[B.head];
    if (!h) return out.set(0, 0, 0);
    return h.localToWorld(out.set(0, -0.15, 0.17));
  }

  hornTip(out: THREE.Vector3) {
    if (this.antlerTips.length) {
      const t = this.antlerTips[Math.floor(Math.random() * this.antlerTips.length)];
      return t.mesh.localToWorld(out.copy(t.at));
    }
    if (!this.horn) return out.set(0, 0, 0);
    return this.horn.localToWorld(out.copy(this.hornTipLocal));
  }

  update(dt: number, t: number, c: AlicornControl) {
    if (!this.skin && !this.skeleton) return;
    const bn = this.bones;
    const u = this.u;
    u.uTime.value = t;
    u.uReveal.value = c.reveal;
    u.uEdge.value = 1 - 0.9 * (c.leaving ?? 0);
    u.uGlow.value = c.glow;
    if (this.emeraldMat) this.emeraldMat.emissiveIntensity = 0.55 + 1.3 * c.glow;
    const exert = Math.max(c.rear, c.fly, this.walkK * 0.4);
    u.uBreath.value = (0.007 + 0.01 * exert) * Math.sin(t * ((Math.PI * 2) / (3.6 - 1.6 * exert)));
    for (let i = 0; i < bn.length; i++) {
      bn[i].position.copy(this.rest[i]);
      bn[i].rotation.set(0, 0, 0);
    }
    const R = (name: keyof typeof B) => bn[B[name]].rotation;

    // ---- gait
    const wantWalk = THREE.MathUtils.clamp(c.speed / 1.4, 0, 1) * (1 - c.fly) * (1 - c.rear);
    this.walkK += (wantWalk - this.walkK) * Math.min(1, dt * 4);
    const wk = this.walkK;
    if (c.speed > 0.01) this.walkPh = (this.walkPh + dt * (0.55 + c.speed * 0.32)) % 1;
    const legs = [
      {
        a: 'shoulderL',
        b: 'forearmL',
        c: 'cannonFL',
        d: 'pasternFL',
        front: true,
        off: 0.25,
        side: -1,
      },
      {
        a: 'shoulderR',
        b: 'forearmR',
        c: 'cannonFR',
        d: 'pasternFR',
        front: true,
        off: 0.75,
        side: 1,
      },
      {
        a: 'thighL',
        b: 'tibiaL',
        c: 'cannonHL',
        d: 'pasternHL',
        front: false,
        off: 0,
        side: -1,
      },
      {
        a: 'thighR',
        b: 'tibiaR',
        c: 'cannonHR',
        d: 'pasternHR',
        front: false,
        off: 0.5,
        side: 1,
      },
    ] as const;
    // the idle: the weight rests on one hind leg while the other is cocked on its toe
    const idle = (1 - wk) * (1 - c.rear) * (1 - c.fly);
    if (t > this.cockAt) {
      this.cockSide = this.cockSide === 0 ? (Math.random() < 0.5 ? 1 : 2) : 0;
      this.cockAt = t + 5 + Math.random() * 6;
    }
    const steps: number[] = [];
    // the bow: the alicorn dips its head; the reindeer makes a deep, slow reverence
    // (left foreleg stretched forward, the right folded under it to kneel, chest
    // lowered, head and antlers swept down toward you)
    const deer = this.kind !== 'alicorn';
    const hb = deer ? 0 : c.bow;
    const db = deer ? smooth(c.bow) : 0;
    legs.forEach((L, i) => {
      const { swing, lift } = legCycle((this.walkPh + L.off) % 1);
      const paw = Math.sin(t * 5.5 + L.side) * 0.5 + 0.5;
      if (L.front) {
        R(L.a).x = -swing * 0.34 * wk - c.rear * (0.95 + 0.25 * paw) - c.fly * 0.55 - hb * (L.side < 0 ? 0.42 : 0) + db * (L.side < 0 ? -0.62 : 0.12);
        R(L.b).x = -lift * 0.3 * wk - c.rear * 0.2 * paw - c.fly * 0.25 + db * (L.side < 0 ? 0.08 : 0.3);
        R(L.c).x = lift * 1.25 * wk + c.rear * (1.45 + 0.35 * paw) + c.fly * 1.5 + hb * (L.side > 0 ? 0.3 : 0) + db * (L.side < 0 ? 0.05 : 2.05);
        R(L.d).x = lift * 0.7 * wk + c.rear * 0.6 + c.fly * 0.5 + db * (L.side < 0 ? -0.15 : 0.55);
      } else {
        const cock = idle * (this.cockSide === (L.side < 0 ? 1 : 2) ? smooth((t - (this.cockAt - 5)) * 1.5) : 0);
        R(L.a).x = -swing * 0.3 * wk + c.rear * 0.2 + c.fly * 0.55 + cock * 0.05 - db * 0.16;
        R(L.b).x = -lift * 0.55 * wk - c.rear * 0.35 - c.fly * 0.2 - cock * 0.12;
        R(L.c).x = lift * 0.95 * wk + c.rear * 0.3 + c.fly * 0.75 + cock * 0.32 + db * 0.22;
        R(L.d).x = lift * 0.85 * wk + c.fly * 0.6 + cock * 0.55;
      }
      // a hoof touching down
      const down = lift < 0.05;
      if (down && !this.hoofDown[i] && wk > 0.3) steps.push(i);
      this.hoofDown[i] = down;
    });

    // ---- body: bob and sway with the walk, weight shifts at rest, rearing
    const root = bn[B.root];
    root.position.y += -0.022 * wk * (1 - Math.cos(this.walkPh * Math.PI * 4)) * 0.5 - 0.02 * hb - 0.12 * db;
    root.position.x += Math.sin(t * 0.37) * 0.018 * idle + Math.sin(this.walkPh * Math.PI * 2) * 0.012 * wk;
    root.rotation.z = Math.sin(t * 0.37) * 0.012 * idle + Math.sin(this.walkPh * Math.PI * 2) * 0.02 * wk;
    const pitch = -0.88 * smooth(c.rear) - 0.12 * c.fly + 0.04 * hb + 0.14 * db;
    const pivot = new THREE.Vector3(0, 0.05, -0.7);
    this.body.rotation.x = pitch;
    this.body.position.copy(pivot).sub(pivot.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch));

    // ---- neck and head: idle looking about, the walk's nod, looking at things
    let yaw = Math.sin(t * 0.23) * 0.14 + Math.sin(t * 0.61 + 1) * 0.06;
    let pit = Math.sin(t * 0.4) * 0.05;
    if (c.look) {
      this.body.updateWorldMatrix(true, false);
      const local = this.body.worldToLocal(this.tmp.copy(c.look));
      const dx = local.x - JOINT.head[0];
      const dy = local.y - JOINT.head[1];
      const dz = local.z - JOINT.head[2];
      yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1.05, 1.05) + yaw * 0.3;
      pit = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 0.7, -0.45, 0.4);
    }
    this.look.x += (yaw - this.look.x) * Math.min(1, dt * 2.4);
    this.look.y += (pit - this.look.y) * Math.min(1, dt * 2.4);
    const nod = Math.sin(this.walkPh * Math.PI * 4) * 0.06 * wk;
    R('neck1').y = this.look.x * 0.3;
    R('neck2').y = this.look.x * 0.33;
    R('head').y = this.look.x * 0.37;
    if (deer) {
      // a reindeer's liveliness: a curious tilt of the head while it watches you,
      // and a toss of the antlers as it comes up out of a bow
      if (db > 0.8) this.wasBowed = true;
      else if (this.wasBowed && db < 0.15) {
        this.wasBowed = false;
        this.tossAt = t;
      }
      const ts = t - this.tossAt;
      const toss = ts > 0 && ts < 1.1 ? Math.sin(ts * Math.PI * 2.6) * Math.exp(-ts * 2.4) : 0;
      const still = (1 - wk) * (1 - db);
      R('head').z = (Math.sin(t * 0.47) * 0.1 + Math.sin(t * 1.13 + 2) * 0.035) * still + toss * 0.18;
      R('neck2').y += toss * 0.22;
    }
    R('neck1').x = nod + hb * 0.42 + db * 0.42 + c.rear * 0.32 - c.fly * 0.1;
    R('neck2').x = this.look.y * 0.4 * (1 - db) + hb * 0.3 + db * 0.22 + c.rear * 0.12;
    R('head').x = this.look.y * 0.6 * (1 - db) + hb * 0.32 + db * 0.3 + c.rear * 0.22 + nod * 0.5;
    if (this.kind === 'sylvan') {
      // SYLVARA carries her head forward, the neck sloping up from the chest, the face
      // level: a deer's alert carriage, not a llama's upright neck
      const carry = 1 - Math.max(db, smooth(c.rear));
      R('neck1').x += 0.16 * carry;
      R('neck2').x += 0.05 * carry;
      R('head').x -= 0.14 * carry;
    }
    if (deer && c.graze) {
      // grazing: the neck sweeps down to the grass, the head turned to crop it, ears relaxed
      const gz = smooth(c.graze);
      R('neck1').x += 0.95 * gz;
      R('neck2').x += 0.42 * gz;
      R('head').x += 0.3 * gz + Math.sin(t * 3.1) * 0.04 * gz;
      R('head').y += Math.sin(t * 0.9) * 0.18 * gz;
      R('shoulderL').x -= 0.1 * gz;
      R('shoulderR').x += 0.06 * gz;
    }
    // ears: pricked toward what it watches, flicking now and then
    const flick = (k: number) => Math.max(0, Math.sin(t * 0.9 + k * 2.1)) ** 12 * 0.5;
    // (a reindeer's ears are busier: they swivel on their own, listening all round)
    const swivel = (k: number) => (deer ? Math.sin(t * 0.55 + k * 1.7) * 0.22 + flick(k + 3) * 0.6 : 0);
    R('earL').y = 0.25 + this.look.x * 0.4 + flick(1) + swivel(1);
    R('earR').y = -0.25 + this.look.x * 0.4 - flick(2) - swivel(2);
    R('earL').x = R('earR').x = 0.18 - c.rear * 0.4 - c.fly * 0.5;
    R('earL').z = -0.12;
    R('earR').z = 0.12;

    // ---- tail: a slow swish; lifted when it moves; streaming in flight
    // (a deer flicks its short tail up now and then, quick as a blink)
    if (deer && t > this.tailFlickAt) {
      this.tailFlickStart = t;
      this.tailFlickAt = t + 2 + Math.random() * 4;
    }
    // (AURELIA's is a real deer's tail now: short, so it flicks like one too)
    const tf = (t - this.tailFlickStart) / 0.45;
    const tailFlick = deer && tf > 0 && tf < 1 ? Math.sin(tf * Math.PI) ** 2 : 0;
    // (AURELIA's hangs down over her white rump, brown side out, as a deer's does at rest;
    // held level, it showed its white underside like a flag)
    const hang = this.kind === 'sylvan' ? 0.7 * (1 - c.fly) : 0;
    R('tail0').x = 0.12 - hang * (1 - tailFlick) + 0.18 * wk + 0.35 * c.rear + 1.2 * c.fly + Math.sin(t * 0.8) * 0.04 - tailFlick * 0.9;
    for (let k = 1; k < 6; k++) {
      const n = `tail${k}` as 'tail1';
      R(n).y = Math.sin(t * 1.25 - k * 0.55) * (0.08 + 0.03 * k) * (1 + wk);
      R(n).x = c.fly * 0.08 - c.rear * 0.05;
    }

    // ---- blinking: a quick close and a slower open, every few seconds
    if (t > this.blinkAt) {
      this.blinkStart = t;
      this.blinkAt = t + 2.2 + Math.random() * 4.5;
    }
    const bk = (t - this.blinkStart) / 0.26;
    const blink = bk < 0 || bk > 1 ? 0 : bk < 0.35 ? bk / 0.35 : 1 - (bk - 0.35) / 0.65;
    // (the reindeer's eyes are wide open and bright; the alicorn's softly hooded)
    const [lidOpen, lidClose] = deer ? [-0.9, 1.6] : [-0.62, 1.32];
    this.living?.update(t, c.glow, null, (1 - c.reveal) * 0.5);
    for (const lid of this.lids) {
      lid.rotation.x = lidOpen + blink * lidClose;
      // (the reindeer's eyes are wide open: its lids only show when it blinks)
      if (deer) lid.visible = blink > 0.05;
    }

    // ---- wings and hair
    const spread = Math.max(c.wings, c.fly);
    this.wings?.update(dt, { spread, flap: c.flap, rate: 1.15 + 0.4 * c.flap });
    this.fairy?.update(dt, { spread: c.wings, flap: c.flap, rate: 0.5 + 0.35 * c.flap });
    // AURELIA's crystals: hang straight down whatever her head does, swinging a little
    if (this.pendants.length) {
      const pq = new THREE.Quaternion();
      const sw = new THREE.Quaternion();
      const e = new THREE.Euler();
      for (const p of this.pendants) {
        const parent = p.holder.parent!;
        parent.updateWorldMatrix(true, false);
        parent.getWorldQuaternion(pq).invert();
        const swing = 0.12 + 0.35 * this.walkK;
        e.set(Math.sin(t * 2.1 + p.phase) * swing * 0.5, 0, Math.sin(t * 1.7 + p.phase * 1.3) * swing * 0.6);
        sw.setFromEuler(e);
        p.holder.quaternion.copy(pq).multiply(this.object.quaternion).multiply(sw);
      }
    }
    u.uStream.value.set(0, 0.12 * c.fly + 0.06 * c.rear, -0.42 * c.fly - 0.07 * wk - 0.14 * c.rear);
    if (this.skin === null) this.skin = this.body.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    const castShadow = this.shadows && c.reveal > 0.6;
    // only the parts chosen to cast when she was built (body, first fur shell, antlers,
    // hair) follow the reveal. Before, every mesh on her was switched on here: the outer
    // fur shells, the crystals, threads and eye glints were all drawn a second time into
    // the shadow map (about 57 extra draw calls a shadow frame) for shadows too small to see
    if (!this.casters) {
      const casters: THREE.Mesh[] = (this.casters = []);
      this.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.castShadow || (m.material as THREE.Material).type === 'MeshBasicMaterial') return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const r = (m.geometry.boundingSphere?.radius ?? 1) * Math.max(m.scale.x, m.scale.y, m.scale.z);
        if (r >= 0.045 || (m as THREE.SkinnedMesh).isSkinnedMesh) casters.push(m);
        else m.castShadow = false;
      });
    }
    for (const m of this.casters) m.castShadow = castShadow;

    // ---- light and sparkles
    this.light.intensity = 9 * c.glow * c.reveal;
    this.object.updateMatrixWorld(true);
    const sp = this.sparkles;
    if (sp) {
      sp.time = t;
      const shed = (n: number, from: () => THREE.Vector3, vel: number, life: number) => {
        let k = n * dt;
        while (k > 0) {
          if (k >= 1 || Math.random() < k) sp.emit(from(), vel, life, t);
          k -= 1;
        }
      };
      const revealing = c.reveal > 0.02 && c.reveal < 0.99 ? 1 : 0;
      shed(170 * c.glow + 320 * revealing, () => this.randomSkinPoint(), 0.25, 2.2);
      shed(40 * c.glow, () => this.hornTip(new THREE.Vector3()), 0.18, 1.6);
      if (c.flap > 0.2 && this.wings) {
        for (const tip of this.wings.tips) shed(60 * c.flap, () => this.body.localToWorld(tip.clone()), 0.12, 2.6);
      }
      if (this.fairy && c.wings > 0.4) {
        for (const tip of this.fairy.tips) shed(30 * c.wings * (0.4 + c.glow), () => this.body.localToWorld(tip.clone()), 0.1, 2.4);
      }
      for (const i of steps) {
        const L = legs[i];
        const hoof = bn[B[L.d]];
        for (let n = 0; n < 14; n++) sp.emit(hoof.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 0.15, -0.12, (Math.random() - 0.5) * 0.15)), 0.35, 1.4, t);
      }
      sp.update();
    }
  }

  /** a random point on the skin, where the skeleton has it now */
  private randomSkinPoint() {
    const P = this.restPos!;
    const S = this.restSkin!;
    const i = Math.floor(Math.random() * (P.length / 3));
    const b = S[i * 4];
    const bone = this.bones[b];
    this.tmpM.multiplyMatrices(bone.matrixWorld, this.skeleton!.boneInverses[b]);
    return new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(this.tmpM);
  }

  dispose() {
    this.wings?.dispose();
    this.fairy?.dispose();
    this.sparkles?.dispose();
    this.skeleton?.dispose();
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.object.removeFromParent();
    this.sparkles?.points.removeFromParent();
  }
}

/** a spiralled horn: two twisted ridges, 4½ turns, tapering to a fine point (uv: around, along) */
function hornGeometry() {
  const radial = 32;
  const rings = 90;
  const L = 0.42;
  const R0 = 0.033;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const s = j / rings;
    for (let i = 0; i <= radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      const ridge = 1 + 0.15 * Math.sin(2 * a + s * Math.PI * 2 * 4.5) * (1 - s * 0.6);
      const r = (R0 * (1 - s) ** 0.85 + 0.0012) * ridge;
      pos.push(Math.cos(a) * r, s * L - 0.02, Math.sin(a) * r);
      uv.push(i / radial, s);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * (radial + 1) + i;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** world-space sparkles: a ring buffer, animated on the GPU */
class Sparkles {
  readonly points: THREE.Points;
  time = 0;
  private next = 0;
  private dirty = false;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  constructor(
    private n: number,
    warm = false,
  ) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(n).fill(-1e3), 1));
    this.geo.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uWarm: { value: warm ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute vec3 aVel; attribute float aBorn; attribute float aLife;
        varying float vA; varying float vHue;
        void main() {
          float age = uTime - aBorn;
          float k = age / aLife;
          vA = k < 0. || k > 1. ? 0. : (1. - k) * smoothstep(0., 0.08, k) * (0.6 + 0.4 * sin(age * 18. + aBorn * 7.));
          vHue = fract(aBorn * 3.17);
          vec3 p = position + aVel * age + vec3(0., 0.12 * age * age, 0.);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.05 * (1.2 - k)) * 500. / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uWarm;
        varying float vA; varying float vHue;
        void main() {
          vec2 d = gl_PointCoord - .5;
          float r = length(d);
          float star = max(0., 1. - r * 2.) + max(0., 1. - abs(d.x) * 14.) * max(0., 1. - abs(d.y) * 2.2) * .6 + max(0., 1. - abs(d.y) * 14.) * max(0., 1. - abs(d.x) * 2.2) * .6;
          vec3 c = mix(mix(vec3(0.75, 0.85, 1.6), vec3(1.25, 0.95, 1.6), vHue), mix(vec3(1.6, 1.1, 0.5), vec3(1.5, 1.35, 0.9), vHue), uWarm);
          gl_FragColor = vec4(c * star * vA * 1.6, 1.);
          if (vA * star < 0.003) discard;
        }`,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }
  emit(at: THREE.Vector3, vel: number, life: number, t: number) {
    const i = this.next++ % this.n;
    (this.geo.attributes.position as THREE.BufferAttribute).setXYZ(i, at.x, at.y, at.z);
    (this.geo.attributes.aVel as THREE.BufferAttribute).setXYZ(i, (Math.random() - 0.5) * vel, Math.random() * vel * 0.8, (Math.random() - 0.5) * vel);
    (this.geo.attributes.aBorn as THREE.BufferAttribute).setX(i, t);
    (this.geo.attributes.aLife as THREE.BufferAttribute).setX(i, life * (0.6 + Math.random() * 0.6));
    this.dirty = true;
  }
  update() {
    this.mat.uniforms.uTime.value = this.time;
    if (this.dirty) {
      for (const k of ['position', 'aVel', 'aBorn', 'aLife']) this.geo.attributes[k].needsUpdate = true;
      this.dirty = false;
    }
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
