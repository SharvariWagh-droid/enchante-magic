/**
 * NIVARA, the Celestial Ice Guardian, as a snow leopard of the frozen peaks: built in
 * code like the other guardians (an SDF body meshed once and skinned to its skeleton),
 * in thick layered shell fur, smoky white with charcoal rosettes, a white belly, and
 * its long, thick tail ringed in dark. It wears ornate silver armour (helm, breastplate,
 * pauldrons, back plates over a blue drape, greaves) lit by ice-blue runes and gems, and
 * frost wisps swirl round it. Its magic is ice:
 *
 *   - pale ice-blue eyes with round pupils and an inner frost light;
 *   - fangs, hidden while its mouth is closed: its jaw opens when it roars, baring four long ivory canines (the kingdom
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
import type { V3 } from '../sdfMesh';
import { armorTextures } from './armorTextures';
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
  /** the armour's runes and gems (they light up when it awakens and roars) */
  private glowMats: THREE.MeshPhysicalMaterial[] = [];
  private wisps: THREE.Points | null = null;
  private wispSeed: Float32Array | null = null;
  private fangs: THREE.Object3D[] = [];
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
      roughness: 0.62,
      sheen: 1,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color(0.75, 0.78, 0.92),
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
    // (a short sleek coat needs only a few layers: each is one more draw of the whole body)
    const shells = q.tier >= 2 ? 4 : q.tier === 1 ? 3 : 2;
    const furBase = await coarseSkin(rig, LEOPARD_LO, LEOPARD_HI, cell * 1.6, LEOPARD_COLORS, coat, leopardFur);
    paintMarks(furBase.geometry);
    // (fine and dense: a sleek coat with a soft sheen, not tufts)
    const mats = furMaterials(this.u, {
      key: 'nivara-leopard',
      shells,
      density: 640,
      root: new THREE.Color(0.86, 0.87, 0.92),
      tip: new THREE.Color(1.12, 1.13, 1.18),
      sheen: new THREE.Color(0.7, 0.74, 0.9),
      droop: 0.6,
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
    // (no armour unless asked for, ?leopardarmor: a snow leopard's own white coat and black
    // rosettes, the owner's brief, were hidden under it)
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('leopardarmor')) this.buildArmor(rig, B, defs);
    this.buildWisps();
    this.buildWhiskers(head, headAt);

    // ---- eyes: a snow leopard's pale eyes, ice-blue here, with round pupils
    this.eyes = new LivingEyes(
      {
        r: 0.016,
        inset: 0.4,
        rimW: 0.18,
        glint: 0.16,
        iris: {
          // dark, glossy eyeballs with expressive icy-blue irises (the owner's brief)
          inner: 'rgb(170,225,255)',
          mid: 'rgb(80,150,210)',
          outer: 'rgb(18,40,64)',
          fibre: 'rgba(200,240,255,1)',
          limbal: 'rgb(1,2,3)',
          sclera: 'rgb(3,3,4)',
          pupil: { kind: 'round', r: 0.42 },
          size: 0.9,
          seed: 41,
        },
        glow: new THREE.Color(0.3, 0.7, 1.4),
        glowK: 0.45,
        shape: [1.55, 0.72],
        lid: new THREE.Color(0.05, 0.05, 0.06),
        // narrowed: a predator's stare
        open: 0.55,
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
    // (long, sharp, white: it is dangerous)
    const fang = new THREE.ConeGeometry(0.0075, 0.036, 10, 1);
    fang.rotateX(Math.PI);
    fang.translate(0, -0.018, 0);
    const small = new THREE.ConeGeometry(0.0055, 0.022, 8, 1);
    small.translate(0, -0.011, 0);
    for (const sx of [1, -1]) {
      // upper canines: long, pointing down and a little back
      const up = new THREE.Mesh(fang, toothMat);
      up.position.copy(v3([FANG_UP[0] * sx, FANG_UP[1], FANG_UP[2]]).sub(headAt));
      up.rotation.set(-0.12, 0, sx * 0.05);
      head.add(up);
      this.fangs.push(up);
      // lower canines: shorter, pointing up, on the jaw
      const lo = new THREE.Mesh(fang, toothMat);
      lo.scale.setScalar(0.7);
      lo.position.copy(v3([FANG_LO[0] * sx, FANG_LO[1] - 0.004, FANG_LO[2] - 0.012]).sub(jawAt));
      lo.rotation.set(Math.PI + 0.15, 0, sx * 0.05);
      jaw.add(lo);
      this.fangs.push(lo);
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Mesh(small, toothMat);
        t.position.copy(v3([sx * (0.012 - i * 0.006), FANG_UP[1] + 0.002, FANG_UP[2] + 0.004]).sub(headAt));
        head.add(t);
        this.fangs.push(t);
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

  /**
   * NIVARA's armour (the reference: an armoured snow leopard): ornate engraved silver
   * with glowing ice-blue runes and blue gems; a helm with a diamond gem on its brow and
   * a guard down the bridge of the nose, a breastplate, layered pauldrons, segmented
   * plates down the back over a blue cloth drape held by leather straps, and greaves on
   * all four legs. Every piece rides its own bone; the runes and gems light up when it
   * awakens and when it roars.
   */
  private buildArmor(rig: Rig, B: Record<string, number>, defs: ReturnType<typeof leopardBones>) {
    const tex = armorTextures();
    this.disposables.push(...tex.all);
    const silver = (runes: boolean) =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0.95, 0.97, 1.02),
        map: tex.engrave,
        bumpMap: tex.engrave,
        bumpScale: 1.2,
        metalness: 0.62,
        roughness: 0.3,
        roughnessMap: tex.rough,
        clearcoat: 0.5,
        clearcoatRoughness: 0.2,
        emissive: new THREE.Color(0.35, 0.8, 1.6),
        emissiveMap: runes ? tex.runes : tex.trim,
        emissiveIntensity: 0.4,
        envMapIntensity: 2.4,
        side: THREE.DoubleSide,
      });
    const plain = silver(false);
    const runed = silver(true);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.04, 0.22, 0.85),
      roughness: 0.12,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: new THREE.Color(0.1, 0.45, 1.5),
      emissiveIntensity: 0.9,
      flatShading: true,
      envMapIntensity: 0.6,
    });
    const cloth = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(1, 1, 1),
      map: tex.cloth,
      roughness: 0.75,
      sheen: 1,
      sheenColor: new THREE.Color(0.4, 0.6, 1),
      sheenRoughness: 0.4,
      side: THREE.DoubleSide,
    });
    const leather = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.2, 0.1, 0.05), roughness: 0.7, metalness: 0.05 });
    this.glowMats = [plain, runed, gemMat];
    this.disposables.push(plain, runed, gemMat, cloth, leather);

    const groups = new Map<string, Map<THREE.Material, THREE.BufferGeometry[]>>();
    const put = (bone: string, mat: THREE.Material, g: THREE.BufferGeometry, at: V3, rot: [number, number, number, string?] = [0, 0, 0], scale: V3 = [1, 1, 1]) => {
      const m = new THREE.Matrix4().compose(
        v3(at).sub(v3(defs[B[bone]].at)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], (rot[3] ?? 'XYZ') as THREE.EulerOrder)),
        v3(scale),
      );
      const x = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
      if (!x.attributes.uv) x.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
      const byMat = groups.get(bone) ?? groups.set(bone, new Map()).get(bone)!;
      (byMat.get(mat) ?? byMat.set(mat, []).get(mat)!).push(x);
    };
    /** a piece of a sphere's shell, its cap toward +y (phi round y, theta down from +y) */
    const cap = (theta0: number, theta1: number, phiC = Math.PI / 2, phiW = Math.PI * 2) => new THREE.SphereGeometry(1, 28, 14, phiC - phiW / 2, phiW, theta0, theta1 - theta0);
    /** a piece of an open tube round the z axis (angles from straight up, sideways) */
    const arc = (r: number, len: number, a0: number, a1: number, rTail = r) => {
      const g = new THREE.CylinderGeometry(r, rTail, len, 28, 1, true, Math.PI + a0, a1 - a0);
      g.rotateX(Math.PI / 2);
      return g;
    };
    const gem = new THREE.OctahedronGeometry(1, 0);
    const scratch: THREE.BufferGeometry[] = [gem];

    // ---- the helm: a shell over the brow and crown (the ears stand free), a guard down
    // the bridge of the nose, a cheek plate either side, and the diamond gem on its brow
    const skull: V3 = [0, 0.765, 0.645];
    const helm = cap(0, 1.05, Math.PI / 2, 2.1);
    scratch.push(helm);
    put('head', runed, helm, skull, [0.32, 0, 0], [0.14, 0.124, 0.136]);
    const ridge = new THREE.CylinderGeometry(0.006, 0.016, 0.1, 6, 1);
    ridge.rotateX(Math.PI / 2);
    scratch.push(ridge);
    put('head', plain, ridge, [0, 0.81, 0.775], [0.48, 0, 0], [1.4, 0.45, 1]);
    for (const sx of [1, -1]) {
      const cheek = cap(0, 0.5, Math.PI / 2, 1.2);
      scratch.push(cheek);
      put('head', plain, cheek, [sx * 0.02, 0.765, 0.66], [0.2, 0, -sx * 1.25], [0.13, 0.12, 0.115]);
    }
    put('head', gemMat, gem, [0, 0.856, 0.762], [0.75, 0, 0], [0.017, 0.027, 0.009]);
    for (const sx of [1, -1]) put('head', gemMat, gem, [sx * 0.042, 0.846, 0.748], [0.75, 0, sx * 0.3], [0.007, 0.011, 0.005]);

    // ---- the breastplate: a broad curved shell over its chest, runes and a great gem
    const breast = cap(1.2, 2.25, Math.PI / 2, 1.9);
    scratch.push(breast);
    put('chest', runed, breast, [0, 0.6, 0.27], [0, 0, 0], [0.19, 0.225, 0.275]);
    put('chest', gemMat, gem, [0, 0.5, 0.5], [-0.9, 0, 0], [0.024, 0.034, 0.012]);
    for (const sx of [1, -1]) put('chest', gemMat, gem, [sx * 0.085, 0.47, 0.465], [-0.9, sx * 0.4, 0], [0.012, 0.018, 0.007]);
    // a gorget round the base of the neck
    const gorget = arc(0.13, 0.05, -2.2, 2.2, 0.15);
    scratch.push(gorget);
    put('neck', plain, gorget, [0, 0.67, 0.42], [-0.6, 0, 0]);

    // ---- pauldrons: three layered plates over each shoulder, a gem on the top one
    for (const sx of [1, -1]) {
      const sh = sx > 0 ? 'shR' : 'shL';
      [0, 1].forEach((k) => {
        const p = cap(0, 0.9 - k * 0.1, Math.PI / 2, Math.PI * 2);
        scratch.push(p);
        const s = 0.095 - k * 0.01;
        put(sh, k === 0 ? runed : plain, p, [sx * (0.135 + k * 0.01), 0.61 - k * 0.06, 0.31], [0, 0, -sx * (0.75 + k * 0.25)], [s, s * 0.55, s * 1.25]);
      });
      put(sh, gemMat, gem, [sx * 0.21, 0.67, 0.31], [0, 0, -sx * 0.8], [0.011, 0.015, 0.011]);
    }

    // ---- the back: a drape of blue cloth over its back and flanks, held by two leather
    // straps round its girth, and over it a row of overlapping silver plates
    const backTop = (z: number) => {
      if (z > 0.08) return 0.6 + 0.19 * Math.sqrt(Math.max(0, 1 - ((z - 0.24) / 0.24) ** 2));
      if (z > -0.3) return 0.57 + 0.155;
      return 0.6 + 0.165 * Math.sqrt(Math.max(0, 1 - ((z + 0.44) / 0.19) ** 2));
    };
    const boneAt = (z: number) => (z > 0.08 ? 'chest' : z > -0.3 ? 'spine' : 'root');
    const drape = arc(0.19, 0.34, -1.6, 1.6, 0.19);
    scratch.push(drape);
    put('spine', cloth, drape, [0, 0.55, -0.04], [0, 0, 0], [1, 1.03, 1]);
    for (const z of [0.12, -0.2]) {
      const strap = new THREE.TorusGeometry(1, 0.045, 6, 40);
      scratch.push(strap);
      put(boneAt(z), leather, strap, [0, z > 0 ? 0.6 : 0.565, z], [0, 0, 0], [0.185, z > 0 ? 0.215 : 0.185, 0.2]);
    }
    for (let i = 0; i < 7; i++) {
      const z = 0.2 - i * 0.085;
      const r = 0.13;
      const top = Math.max(backTop(z) + 0.05, z < 0.13 && z > -0.22 ? 0.79 : 0);
      const plate = arc(r, 0.1, -1.0, 1.0, r * 1.06);
      scratch.push(plate);
      put(boneAt(z), i % 2 ? plain : runed, plate, [0, top - r, z], [-0.08, 0, 0]);
      put(boneAt(z), gemMat, gem, [0, top + 0.006, z + 0.01], [-1.2, 0, 0], [0.008, 0.012, 0.004]);
    }

    // ---- greaves on all four legs, a gem on each
    for (const sx of [1, -1]) {
      const L = sx > 0 ? 'R' : 'L';
      const fore = new THREE.CylinderGeometry(0.06, 0.05, 0.15, 24, 1, true);
      scratch.push(fore);
      put(`el${L}`, runed, fore, [sx * 0.123, 0.2, 0.297], [-0.18, 0, 0]);
      put(`el${L}`, gemMat, gem, [sx * 0.123, 0.23, 0.355], [-0.3, 0, 0], [0.01, 0.015, 0.006]);
      const hind = new THREE.CylinderGeometry(0.06, 0.046, 0.15, 24, 1, true);
      scratch.push(hind);
      put(`kn${L}`, runed, hind, [sx * 0.135, 0.26, -0.48], [-0.86, 0, 0]);
      put(`kn${L}`, gemMat, gem, [sx * 0.135, 0.3, -0.435], [-0.86, 0, 0], [0.009, 0.014, 0.006]);
    }

    for (const [bone, byMat] of groups)
      for (const [mat, geos] of byMat) {
        const g = mergeGeometries(geos);
        geos.forEach((x) => x.dispose());
        if (!g) continue;
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat);
        m.frustumCulled = false;
        m.castShadow = true;
        rig.bones[B[bone]].add(m);
        this.disposables.push(g);
      }
    scratch.forEach((g) => g.dispose());
  }

  /** wisps of frost swirling round it (cyan motes on slow spiralling paths) */
  private buildWisps() {
    const n = 140;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    this.wispSeed = seed;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(160,230,255,0.5)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.PointsMaterial({ size: 0.05, map: tex, color: new THREE.Color(0.55, 0.9, 1.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    this.wisps = p;
    this.body.add(p);
    this.disposables.push(g, m, tex);
  }

  private updateWisps(t: number, k: number) {
    const p = this.wisps;
    const s = this.wispSeed;
    if (!p || !s) return;
    (p.material as THREE.PointsMaterial).opacity = 0.75 * k;
    p.visible = k > 0.01;
    if (!p.visible) return;
    const pos = p.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const a = s[i * 4] * Math.PI * 2 + t * (0.35 + 0.4 * s[i * 4 + 1]) * (i % 2 ? 1 : -1);
      const life = (t * (0.12 + 0.1 * s[i * 4 + 2]) + s[i * 4 + 3]) % 1;
      const z = -0.9 + 1.8 * s[i * 4 + 2];
      const r = 0.32 + 0.2 * s[i * 4 + 1] + 0.1 * Math.sin(life * Math.PI * 2);
      pos.setXYZ(i, Math.cos(a) * r, 0.15 + life * 0.95, z + Math.sin(a) * r * 0.6);
    }
    pos.needsUpdate = true;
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
    // (it stalks: its head carried low, level, its eyes fixed up at you)
    rot('neck', 0.16 + bow * 0.45 + this.look.y * 0.35 + roar * 0.04, this.look.x * 0.45, 0);
    rot('head', -0.12 + this.look.y * 0.55 + bow * 0.25 - roar * 0.25, this.look.x * 0.5, tilt * 0.4);
    // the jaw: a low snarl at rest (fangs bared, a growl in its breath), wide when it roars
    const snarl = 0.05 + 0.03 * Math.max(0, Math.sin(t * 0.9));
    rot('jaw', snarl + roar * 0.55, 0, 0);
    if (this.mouthMesh) this.mouthMesh.visible = true;

    // ---- ears: alert, swivelling; flattened back when it roars
    const flick = (k: number) => Math.max(0, Math.sin(t * 0.79 + k * 2.3)) ** 14 * 0.5;
    rot('earL', 0.2 + flick(1) * 0.15 + roar * 0.35, 0.12 + Math.sin(t * 0.5) * 0.14 + this.look.x * 0.3 - roar * 0.4, -flick(1) * 0.25);
    rot('earR', 0.2 + flick(2) * 0.15 + roar * 0.35, -0.12 + Math.sin(t * 0.5 + 1.7) * 0.14 + this.look.x * 0.3 + roar * 0.4, flick(2) * 0.25);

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
    const g = Math.max(c.glow, roar);
    this.glowMats.forEach((m, i) => (m.emissiveIntensity = (i === 2 ? 0.9 : i === 0 ? 0.25 : 0.4) + (i === 2 ? 2.2 : 1.8) * g));
    this.updateWisps(t, c.reveal * (0.45 + 0.55 * g) * (1 - 0.9 * (c.leaving ?? 0)));
    // its fangs are always bared: it is dangerous
    for (const f of this.fangs) f.visible = true;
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
