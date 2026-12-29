/**
 * THE ANCIENT FOREST: the Nature kingdom.
 *
 * A real-time 3D forest built from photographed and scanned assets (Poly Haven,
 * CC0; see src/core/credits.ts):
 *   - far:  a misty pine forest photographed in 360° (the backdrop) that also
 *           lights the scene (its HDR version, image-based lighting);
 *   - mid:  tall pine trunks with scanned pine bark, an ancient root cluster, a
 *           dead trunk and stumps, mossy rocks;
 *   - near: ferns, grass, periwinkle, moss, shrubs and wild flowers, instanced,
 *           swaying in the wind on the GPU;
 *   - air:  a low sun behind the trees (shadows, light shafts in the compositor),
 *           height mist, pollen in the light, fireflies in the shade.
 *
 * Magic: on the surge the camera's picture dissolves into thick mist and the forest
 * grows in around you, nearest plants first. Your casting hand is a light in the
 * forest (it lights the ferns it passes over) and flowers bloom where it points.
 * The guardian's gate glows between the trees on the left before it emerges.
 */
import * as THREE from 'three';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import { guardianBeat, guardianKind, type GuardianBeat, type KingdomFrame } from '../../worldHost';
import { GuardianButterflies } from '../../creatures/aurelia/butterflies';
import { Alicorn, restControl, type AlicornControl } from '../../creatures/alicorn/Alicorn';
import { glowTexture, growUniforms, instanced, modelParts, motes, patchFoliage, pbrSet, type ModelPart, type Placement } from '../shared';

/** when (s into her 32-second cycle) Pip remarks on what the guardian is doing: rearing in
 *  light, strolling, grazing among the flowers, calling to the sky, bowing to you */
const PIP_BEATS: [number, GuardianBeat][] = [
  [0.5, 'rear'],
  [10.5, 'stroll'],
  [18.2, 'graze'],
  [23.0, 'call'],
  [27.0, 'bow'],
];

const DIR = '/worlds/nature/';
const M = (n: string) => `${DIR}${n}.glb`;

/** the backdrop photo covers this much of the horizon and these latitudes */
const BACK_PHI = 120;
const BACK_TOP = 60;
const BACK_BOTTOM = -22;
/** the mist where the 3D ground meets the photo (linear; matches the photo's horizon) */
const MIST = new THREE.Color(0.33, 0.36, 0.37);
const SURGE_S = 3.6;
/** the awakening's emerge phase (natureScene.emergeS) */
const EMERGE_S = 1.6;
/** where the guardian materialises (before the gate) and where it walks to */
const G_FROM = new THREE.Vector2(-3.7, -7.4);
const G_TO = new THREE.Vector2(-0.75, -2.1);
/** the reindeer comes closer than the alicorn did, so you see its bow up close */
const R_FROM = new THREE.Vector2(-3.4, -5.6);
const R_TO = new THREE.Vector2(-0.55, 0.7);
/** where the reindeer walks off to, back into the trees */
const G_AWAY = new THREE.Vector2(3.6, -9.5);

/** gentle forest floor: a shallow valley along the view, little hills */
export function groundHeight(x: number, z: number) {
  const valley = Math.min(1, Math.abs(x) / 18) ** 2 * 1.6;
  const back = Math.max(0, -z - 18) * 0.04;
  const hills = Math.sin(x * 0.35 + 1.3) * Math.cos(z * 0.27) * 0.25 + Math.sin(x * 0.9 - z * 0.6) * 0.07;
  return valley + back + hills;
}

export class NatureKingdom implements Kingdom {
  readonly id = 'nature' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  private urls: string[] = [];
  private grow = { ...growUniforms(0.3), uGuard: { value: new THREE.Vector4(0, 0, 0, 0) } };
  private bloom = growUniforms(1.3);
  private backdrop: THREE.Mesh | null = null;
  private sun = new THREE.DirectionalLight(0xffe2b8, 3.2);
  private hemi = new THREE.HemisphereLight(0xc8d8e0, 0x3a3020, 0.35);
  private handLight = new THREE.PointLight(0xf2ffc8, 0, 9, 1.6);
  private gateLight = new THREE.PointLight(0xfff0c0, 0, 14, 1.6);
  private gateGlow: THREE.Sprite | null = null;
  private pollen: THREE.Points | null = null;
  private flies: THREE.Points | null = null;
  private flowers: THREE.InstancedMesh[] = [];
  private flowerNext = 0;
  private flowerAt = 0;
  private flowerPool = 0;
  /** pool size per flower kind; only the flowers bloomed so far are drawn (count) */
  private flowerPer = 0;
  private surgeAt = -1;
  private growK = 0;
  private yaw = 0;
  private handK = 0;
  private wasIdle = true;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmp = new THREE.Vector3();
  private readonly mtx = new THREE.Matrix4();
  /** the guardian: an alicorn built in code (creatures/alicorn) */
  guardian: Alicorn | null = null;
  /** glowing butterflies dancing around AURELIA */
  private butterflies: GuardianButterflies | null = null;
  private lastHoofBloom = 0;
  private guardianAt = -1;
  private ctl: AlicornControl = restControl();
  private heading = 0;
  private gPos = new THREE.Vector3();
  private handPoint: THREE.Vector3 | null = null;
  /** inspection (?debug): pin the guardian's timeline and orbit the camera around it */
  /** (inspection) `leave`: the moment (e, s) she is sent home, for a still frame of her going */
  debug: { e?: number; orbit?: number; dist?: number; height?: number; ty?: number; head?: boolean; palm?: { x: number; y: number; open: boolean }; leave?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(MIST.clone(), 0.04);
    this.camera.rotation.order = 'YXZ';

    const acquire = <T>(url: string, p: Promise<T>) => {
      this.urls.push(url);
      return p;
    };
    const [env, backTex, ground, bark, fern, grass, peri, moss, shrub, rocks1, rocks2, roots, trunk, stump, celandine, ursinia] = await Promise.all([
      acquire(`${DIR}misty_pines_1k.hdr`, assets.environment(`${DIR}misty_pines_1k.hdr`)),
      acquire(`${DIR}backdrop.webp`, assets.texture(`${DIR}backdrop.webp`, true)),
      pbrSet(assets, `${DIR}forest_leaves_04`, new THREE.Vector2(26, 26)),
      pbrSet(assets, `${DIR}pine_bark`, new THREE.Vector2(2, 10)),
      acquire(M('fern_02'), modelParts(assets, M('fern_02'))),
      acquire(M('grass_medium_02'), modelParts(assets, M('grass_medium_02'))),
      acquire(M('periwinkle_plant'), modelParts(assets, M('periwinkle_plant'))),
      acquire(M('moss_01'), modelParts(assets, M('moss_01'))),
      acquire(M('shrub_02'), modelParts(assets, M('shrub_02'))),
      acquire(M('rock_moss_set_01'), modelParts(assets, M('rock_moss_set_01'))),
      acquire(M('rock_moss_set_02'), modelParts(assets, M('rock_moss_set_02'))),
      acquire(M('root_cluster_01'), modelParts(assets, M('root_cluster_01'))),
      acquire(M('dead_tree_trunk'), modelParts(assets, M('dead_tree_trunk'))),
      acquire(M('tree_stump_01'), modelParts(assets, M('tree_stump_01'))),
      acquire(M('celandine_01'), modelParts(assets, M('celandine_01'))),
      acquire(M('flower_ursinia'), modelParts(assets, M('flower_ursinia'))),
    ]);
    this.urls.push(...ground.urls, ...bark.urls);

    // ---- light: the photographed forest lights everything; a low sun behind the trees
    s.environment = env;
    s.environmentIntensity = 0.75;
    s.add(this.hemi);
    const sun = this.sun;
    sun.position.set(-14, 20, -34);
    sun.target.position.set(0, 0, -4);
    s.add(sun, sun.target);
    if (q.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const sc = sun.shadow.camera;
      sc.left = -22;
      sc.right = 22;
      sc.top = 22;
      sc.bottom = -22;
      sc.near = 5;
      sc.far = 90;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      sun.shadow.radius = 3;
    }

    // ---- far: the photographed forest, on a slice of a big sphere around the camera
    backTex.colorSpace = THREE.SRGBColorSpace;
    const D = THREE.MathUtils.degToRad;
    const back = new THREE.Mesh(
      new THREE.SphereGeometry(300, 64, 32, D(270 - BACK_PHI / 2), D(BACK_PHI), D(90 - BACK_TOP), D(BACK_TOP - BACK_BOTTOM)),
      new THREE.MeshBasicMaterial({ map: backTex, side: THREE.BackSide, fog: false, depthWrite: false, color: new THREE.Color(0.8, 0.85, 0.88) }),
    );
    // seen from inside, the sphere's texture runs right-to-left: mirror it back
    back.scale.x = -1;
    back.renderOrder = -10;
    back.frustumCulled = false;
    this.backdrop = back;
    s.add(back);
    // a mist-coloured sky above the photo, so a tall screen never sees past its top
    s.background = MIST.clone();

    // ---- the forest floor
    const gGeo = new THREE.PlaneGeometry(110, 110, 110, 110);
    gGeo.rotateX(-Math.PI / 2);
    gGeo.translate(0, 0, -20);
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, groundHeight(gp.getX(i), gp.getZ(i)));
    gGeo.computeVertexNormals();
    const gMat = new THREE.MeshStandardMaterial({ map: ground.map, normalMap: ground.normalMap, roughnessMap: ground.arm, aoMap: ground.arm, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.2, 1.2) });
    // living ground: moss creeping over the leaf litter in soft patches (world-space noise)
    gMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vWp;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
float mossN = n2(vWp.xz * 0.22) * 0.65 + n2(vWp.xz * 0.9) * 0.35;
float moss = smoothstep(0.42, 0.7, mossN);
vec3 mossCol = vec3(0.16, 0.26, 0.07) * (0.7 + 0.6 * n2(vWp.xz * 3.1));
diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.92, 0.95, 0.85), mossCol * (0.6 + diffuseColor.g * 1.4), moss * 0.85);`,
        );
    };
    gMat.customProgramCacheKey = () => 'nature-ground';
    const floor = new THREE.Mesh(gGeo, gMat);
    floor.receiveShadow = true;
    s.add(floor);

    const R = rng(7);
    const near = new THREE.Vector3(0, 0, 7);
    // growth order: the forest grows in around you, nearest first
    const delayOf = (x: number, z: number) => Math.min(0.62, Math.hypot(x - near.x, z - near.z) / 46) + R() * 0.08;
    const scatter = (n: number, x0: number, x1: number, z0: number, z1: number, s0: number, s1: number, clear = 0): Placement[] => {
      const out: Placement[] = [];
      let guard = 0;
      while (out.length < n && guard++ < n * 20) {
        const x = x0 + (x1 - x0) * R();
        const z = z0 + (z1 - z0) * R();
        // keep the guardian's path through the middle more open
        if (clear && Math.abs(x) < clear && z > -18 && R() < 0.85) continue;
        out.push({ x, y: groundHeight(x, z) - 0.02, z, rot: R() * Math.PI * 2, scale: s0 + (s1 - s0) * R(), delay: delayOf(x, z), seed: R() });
      }
      return out;
    };
    /** placements spread over what the camera sees (a wedge widening with distance), denser near */
    const inView = (n: number, zNear: number, zFar: number, s0: number, s1: number, clear = 0, margin = 1.5): Placement[] => {
      const out: Placement[] = [];
      let guard = 0;
      while (out.length < n && guard++ < n * 30) {
        const u = Math.pow(R(), 0.8);
        const z = zNear + (zFar - zNear) * u;
        const half = (6.5 - z) * 0.78 + margin;
        const x = (R() * 2 - 1) * half;
        if (clear && Math.abs(x) < clear && z > -16 && z < 2 && R() < 0.8) continue;
        out.push({ x, y: groundHeight(x, z) - 0.03, z, rot: R() * Math.PI * 2, scale: s0 + (s1 - s0) * R(), delay: delayOf(x, z), seed: R() });
      }
      return out;
    };
    const split = (all: Placement[], k: number) => Array.from({ length: k }, (_, i) => all.filter((_, j) => j % k === i));
    const d = q.density;

    // ---- mid: tall pines with scanned bark (instanced), roots, dead wood, stones
    const tGeo = new THREE.CylinderGeometry(0.34, 0.5, 34, 22, 30, true);
    tGeo.translate(0, 17, 0);
    const tp = tGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i);
      const y = tp.getY(i);
      const z = tp.getZ(i);
      const a = Math.atan2(z, x);
      // bark ridges, a slight bend, the flare of the roots at the foot
      const flare = 1 + Math.max(0, 1 - y / 1.4) ** 2 * 0.9;
      const ridge = 1 + Math.sin(a * 9 + y * 0.7) * 0.03 + Math.sin(a * 3 + y * 0.21) * 0.04;
      tp.setXYZ(i, x * flare * ridge + Math.sin(y * 0.09) * 0.25, y, z * flare * ridge);
    }
    tGeo.computeVertexNormals();
    const tMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughnessMap: bark.arm, aoMap: bark.arm, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.6, 1.6) });
    const trunkSpots: [number, number, number][] = [
      [-3.4, -4, 1.25],
      [4.2, -6.5, 1.1],
      [-7.5, -11, 1.2],
      [7.8, -2, 1.35],
      [-11, -3, 1.4],
      [2.4, -16, 0.95],
      [-4.6, -20, 1.0],
      [10.5, -14, 1.1],
      [-13.5, -15, 1.2],
      [6.2, -24, 0.9],
      [-8.8, -27, 0.95],
      [0.8, -30, 0.85],
      [14, -26, 1.0],
      [-17, -22, 1.1],
      [-2.8, -36, 0.8],
      [9.5, -36, 0.85],
      [17.5, -6, 1.3],
      [-19, -8, 1.3],
    ];
    const trunks = new THREE.InstancedMesh(tGeo, tMat, trunkSpots.length);
    trunkSpots.forEach(([x, z, sc], i) => {
      const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.04, R() * 6.28, (R() - 0.5) * 0.04));
      this.mtx.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.3, z), rot, new THREE.Vector3(sc, 1, sc));
      trunks.setMatrixAt(i, this.mtx);
    });
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    trunks.frustumCulled = false;
    s.add(trunks);

    const place = (parts: ModelPart[], x: number, z: number, scale: number, rot: number, idx = 0, cast = true) => {
      const p = parts[idx % parts.length];
      const mesh = new THREE.Mesh(p.geometry, p.material);
      mesh.position.set(x, groundHeight(x, z) - 0.05, z);
      mesh.rotation.y = rot;
      mesh.scale.setScalar(scale);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      s.add(mesh);
      return mesh;
    };
    // an ancient root cluster at the foot of the nearest pine, another deeper in
    // (performance: only the pines and the fallen trunk cast shadows; the shadow pass
    // drew every root, stump and rock a second time for shadows nobody could see)
    place(roots, -3.2, -3.6, 1.15, 0.6, 0, false);
    place(roots, 7.6, -1.6, 1.3, 2.4, 0, false);
    place(trunk, 4.6, -9.5, 1.0, 1.2);
    place(stump, -6.2, -7.5, 1.1, 0.3, 0, false);
    place(stump, 8.8, -18, 1.3, 2.0, 0, false);
    for (const [x, z, sc, i] of [
      [-5.2, 0.8, 0.9, 0],
      [3.4, -1.2, 0.7, 1],
      [-8.5, -6, 1.2, 2],
      [6.6, -12.5, 1.1, 3],
      [-2.5, -14, 0.8, 4],
      [11, -8, 1.3, 1],
    ] as const)
      place(i % 2 ? rocks1 : rocks2, x, z, sc, R() * 6.28, i, false);

    // ---- near: the living green, instanced, swaying, growing in
    // (scanned at real size: a fern ~0.4 m, a moss tuft a few cm; this is an ancient forest)
    // (Medium and Low: 30% fewer of the small plants; they were about half of the
    // kingdom's triangles, a few thousand each, drawn dozens of times)
    const pd = q.tier >= 2 ? 1 : 0.7;
    const ferns = inView(Math.round(110 * d * pd), 4.2, -30, 1.8, 2.9, 1.6);
    s.add(instanced(fern, split(ferns, fern.length), this.grow, 0.035, 'fern'));
    const grasses = inView(Math.round(95 * d * pd), 5, -24, 1.6, 2.5, 0);
    s.add(instanced(grass, split(grasses, grass.length), this.grow, 0.07, 'grass'));
    const peris = inView(Math.round(32 * d * pd), 5, -14, 1.5, 2.1, 0);
    s.add(instanced(peri, split(peris, peri.length), this.grow, 0.03, 'peri'));
    const mosses = inView(Math.round(110 * d * pd), 5.5, -16, 7, 11, 0);
    s.add(instanced(moss, split(mosses, moss.length), this.grow, 0.0, 'moss'));
    const shrubs = scatter(Math.round(12 * d), -18, 18, -34, -6, 1.3, 2.0, 4);
    s.add(instanced(shrub, split(shrubs, shrub.length), this.grow, 0.02, 'shrub'));
    const wild = inView(Math.round(42 * d), 5, -12, 1.8, 2.6, 0);
    s.add(instanced(celandine, split(wild, celandine.length), this.grow, 0.1, 'wild'));

    // ---- flowers that bloom where your hand points (a pool of instances, born at a time)
    const per = Math.max(10, Math.round(26 * (0.5 + d * 0.5)));
    this.flowerPool = per * 2;
    this.flowerPer = per;
    for (const parts of [celandine, ursinia]) {
      const p = parts[2 % parts.length];
      const g = p.geometry.clone();
      g.setAttribute('aDelay', new THREE.InstancedBufferAttribute(new Float32Array(per).fill(1e9), 1));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(per).map(() => R()), 1));
      const mat = p.material.clone();
      // a touch of their own light, so the bloom reads as magic in the shade
      const sm = mat as THREE.MeshStandardMaterial;
      sm.emissive = new THREE.Color(0.25, 0.22, 0.08);
      sm.emissiveIntensity = 0.6;
      patchFoliage(mat, this.bloom, 0.1, 'bloom');
      const im = new THREE.InstancedMesh(g, mat, per);
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = true;
      s.add(im);
      this.flowers.push(im);
    }

    // ---- air and magic
    const glow = glowTexture();
    this.gateGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.5, 1.4, 1.0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    this.gateGlow.position.set(-5.5, 1.6, -11);
    this.gateGlow.scale.setScalar(7);
    this.gateLight.position.set(-5.5, 1.4, -10.5);
    // (your hand's own glow is drawn by the 2D layer on top; here it is a light in the forest)
    s.add(this.gateGlow, this.gateLight, this.handLight);
    this.pollen = motes(Math.round(420 * d), new THREE.Vector3(0, 3, -6), new THREE.Vector3(10, 3, 12), new THREE.Color(1.5, 1.25, 0.7), 0.055, 0.05, 11);
    this.flies = motes(Math.round(90 * d), new THREE.Vector3(0, 1.1, -7), new THREE.Vector3(11, 0.9, 11), new THREE.Color(1.3, 2.2, 0.8), 0.09, 0.0, 29);
    s.add(this.pollen, this.flies);

    // ---- the guardian: AURELIA (the forest reindeer with ?reindeer, the alicorn with ?alicorn)
    const g = new Alicorn(guardianKind());
    await g.build(q);
    g.object.visible = false;
    s.add(g.object);
    if (g.particles) s.add(g.particles);
    this.guardian = g;
    {
      // butterflies keep every guardian company
      this.butterflies = new GuardianButterflies(Math.round(10 + 8 * Math.min(1, q.density)));
      s.add(this.butterflies.mesh);
    }
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const active = f.phase !== 'idle' && f.phase !== 'tease';
    // the growth clock starts with the surge
    if (f.phase === 'surge' && (this.surgeAt < 0 || this.wasIdle)) this.surgeAt = time;
    this.wasIdle = !active;
    const want = !active ? 0 : f.phase === 'surge' ? Math.min(1, (time - this.surgeAt) / (SURGE_S * 0.95)) : 1;
    this.growK = f.phase === 'after' || !active ? this.growK : Math.max(this.growK, want);
    if (!active && f.k < 0.01) {
      // the kingdom has faded: next time it grows in again, and the hand's flowers go
      this.growK = 0;
      this.surgeAt = -1;
      for (const im of this.flowers) {
        const a = im.geometry.attributes.aDelay as THREE.InstancedBufferAttribute;
        (a.array as Float32Array).fill(1e9);
        a.needsUpdate = true;
        im.count = 0;
      }
    }
    const g = this.growK;
    for (const u of [this.grow, this.bloom]) u.uTime.value = time;
    this.grow.uGrow.value = g;
    this.bloom.uGrow.value = time;
    const gust = 0.75 + 0.35 * Math.sin(time * 0.31) + 0.2 * Math.sin(time * 0.83);
    this.grow.uWind.value = this.bloom.uWind.value = gust;

    // the mist: a white-out while the camera's picture dissolves, then it thins
    const e = g * g * (3 - 2 * g);
    (this.scene.fog as THREE.FogExp2).density = 0.15 + (0.034 - 0.15) * e;
    if (this.backdrop) (this.backdrop.material as THREE.MeshBasicMaterial).color.setRGB(0.8, 0.85, 0.88).lerp(MIST, 1 - e);

    // ---- the camera: a slow walk in, breathing, looking where your hand is
    const cam = this.camera;
    const vfov = aspect >= 1.5 ? 42 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(66 / 2)) / aspect));
    if (Math.abs(cam.fov - vfov) > 0.01 || Math.abs(cam.aspect - aspect) > 0.001) {
      cam.fov = Math.min(80, vfov);
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    const walk = e;
    const z = 9.5 - 3 * walk - (f.phase === 'flight' || f.phase === 'after' ? Math.min(1, f.pt / 12) * 0.8 : 0);
    const wantYaw = f.palm ? -(f.palm.x - 0.5) * 0.16 : 0;
    this.yaw += (wantYaw - this.yaw) * (1 - Math.exp(-dt * 1.2));
    cam.position.set(Math.sin(time * 0.21) * 0.12, 1.55 + Math.sin(time * 0.43) * 0.035, z);
    cam.rotation.set(0.035 + Math.sin(time * 0.37) * 0.006, this.yaw + Math.sin(time * 0.17) * 0.012, 0);
    if (this.backdrop) this.backdrop.position.copy(cam.position);
    cam.updateMatrixWorld();

    this.guardianStep(f, dt, time, active);

    // ---- the guardian's gate: light between the trees before it emerges
    const gate = f.phase === 'surge' ? Math.max(0, (f.pt - SURGE_S * 0.45) / (SURGE_S * 0.55)) : f.phase === 'emerge' ? 1 : f.phase === 'flight' ? Math.max(0, 1 - f.pt / 3) : 0;
    const flick = 0.9 + 0.1 * Math.sin(time * 5.3);
    this.gateLight.intensity = 60 * gate * flick;
    if (this.gateGlow) (this.gateGlow.material as THREE.SpriteMaterial).opacity = gate * flick;

    // ---- your hand: a light in the forest; flowers bloom where it points
    const palm = f.palm;
    this.handK += ((palm && active ? 1 : 0) - this.handK) * (1 - Math.exp(-dt * 4));
    if (palm) {
      this.ndc.set(palm.x * 2 - 1, -(palm.y * 2 - 1));
      this.ray.setFromCamera(this.ndc, cam);
      const hit = this.groundHit(this.ray.ray);
      this.handPoint = hit;
      if (hit) {
        this.handLight.position.copy(hit).add(this.tmp.set(0, 0.7, 0));
        if (active && f.k > 0.6 && g > 0.5 && time - this.flowerAt > (palm.open ? 0.07 : 0.16)) {
          this.flowerAt = time;
          this.bloomAt(hit, time);
        }
      }
    }
    this.handLight.intensity = 14 * this.handK * (palm?.open ? 1.4 : 1);

    // ---- air
    const air = 0.3 + 0.7 * e;
    for (const p of [this.pollen, this.flies]) {
      if (!p) continue;
      const u = (p.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = air;
    }
    this.sun.intensity = 3.2 * (0.35 + 0.65 * e);
  }

  /**
   * The guardian's appearance, timed from the start of the emerge phase (e, s):
   *   0–1.4   it materialises before the gate, shedding light
   *   0.9–4.3 walks toward you through the ferns, watching you
   *   4.3–5.1 turns three-quarters to you
   *   4.9–6.7 rears, wings spread wide, a burst of light
   *   6.7–8.5 stands with you: follows your hand with its eyes; an open palm lifts its
   *           wings and its glow, a closed hand makes it bow
   *   8.3–    takes off: wings beating, legs tucked, climbing away over the trees
   */
  private guardianStep(f: KingdomFrame, dt: number, time: number, active: boolean) {
    const a = this.guardian;
    if (!a) return;
    if (a.kind !== 'alicorn') {
      this.reindeerStep(f, dt, time, active, a);
      return;
    }
    if (!active) this.guardianAt = -1;
    if (active && this.guardianAt < 0 && (f.phase === 'emerge' || f.phase === 'flight' || f.phase === 'after')) {
      this.guardianAt = time - (f.phase === 'emerge' ? f.pt : f.phase === 'flight' ? EMERGE_S + f.pt : 99);
    }
    const dbg = this.debug;
    const e = dbg?.e ?? (this.guardianAt >= 0 ? time - this.guardianAt : -1);
    a.object.visible = e >= 0 && e < 16;
    if (!a.object.visible) return;
    const sm = (x: number) => {
      const t = THREE.MathUtils.clamp(x, 0, 1);
      return t * t * (3 - 2 * t);
    };
    const c = this.ctl;
    // the walk
    const w = sm((e - 0.9) / 3.4);
    const pos = new THREE.Vector2().lerpVectors(G_FROM, G_TO, w);
    const speed = e > 0.9 && e < 4.3 ? (G_TO.distanceTo(G_FROM) / 3.4) * 6 * w * (1 - w) * 1.0 : 0;
    // turning: along the path, then three-quarters to the camera, then to the sky
    const along = Math.atan2(G_TO.x - G_FROM.x, G_TO.y - G_FROM.y);
    const toYou = Math.atan2(this.camera.position.x - pos.x, this.camera.position.z - pos.y) - 0.62;
    const away = Math.atan2(1, -1.25);
    const want = e < 4.3 ? along : e < 8.3 ? toYou : away;
    let dh = want - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading = dbg?.e !== undefined ? want : this.heading + dh * Math.min(1, dt * (e < 1 ? 50 : 2.4));
    // flight
    const fly = sm((e - 8.6) / 0.8);
    const ft = Math.max(0, e - 8.6);
    const climb = ft * ft * 0.55 + ft * 0.6;
    const fwd = ft * ft * 0.6 + ft * 0.8;
    const dir = new THREE.Vector2(Math.sin(away), Math.cos(away));
    const x = pos.x + dir.x * fwd;
    const z = pos.y + dir.y * fwd;
    this.gPos.set(x, groundHeight(x, z) + climb, z);
    a.object.position.copy(this.gPos);
    a.object.rotation.y = this.heading;

    // your hand
    const palm = dbg ? (dbg.palm ?? null) : f.palm;
    const near = e > 6.4 && e < 8.4 && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const closed = near && !palm?.open ? 1 : 0;
    const k = Math.min(1, dt * 3);
    const rear = sm((e - 4.9) / 0.6) * (1 - sm((e - 6.1) / 0.6));
    c.speed = speed;
    c.rear = rear;
    c.fly = fly;
    c.wings += (Math.max(sm((e - 4.6) / 0.5) * (1 - sm((e - 6.8) / 0.7)) * 1, 0.6 * open, sm((e - 8.1) / 0.4)) - c.wings) * (dbg?.e !== undefined ? 1 : k * 1.5);
    c.flap = Math.max(rear * 0.32, sm((e - 8.3) / 0.4) * 0.95, open * 0.15);
    c.bow += (closed * (1 - fly) - c.bow) * (dbg?.e !== undefined ? 1 : k);
    const burst = Math.exp(-(((e - 5.5) / 0.5) ** 2));
    c.glow = Math.max(1 - sm((e - 0.6) / 1.6) * 0.7, 0.3 + 0.9 * burst, 0.3 + 0.6 * open, 0.55 * fly);
    c.reveal = sm(e / 1.4) * (1 - sm((e - 11) / 1.6));
    c.look = palm && this.handPoint && e > 0.5 && e < 8.6 ? this.tmp.copy(this.handPoint).add(new THREE.Vector3(0, 1.2, 0)) : e < 8.4 ? this.camera.position : null;
    if (dbg?.e !== undefined && !dbg.palm) c.look = this.camera.position;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    // the camera follows its flight up into the sky
    if (fly > 0 && !dbg) this.camera.rotation.x += Math.min(0.3, Math.atan2(climb, 9) * 0.6);
    if (dbg?.orbit !== undefined) {
      const d = dbg.dist ?? 5.5;
      const cam = this.camera;
      cam.position.set(x + Math.sin(dbg.orbit) * d, this.gPos.y + (dbg.height ?? 1.3), z + Math.cos(dbg.orbit) * d);
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * d, h.y + (dbg.height ?? 0), h.z + Math.cos(dbg.orbit) * d);
        cam.lookAt(h);
      } else cam.lookAt(x, this.gPos.y + (dbg.ty ?? 1.15), z);
      cam.updateMatrixWorld();
      if (this.backdrop) this.backdrop.position.copy(cam.position);
    }
  }

  /**
   * The reindeer's appearance, timed from the start of the emerge phase (e, s):
   *   0–1.4    it materialises in the light between the trees
   *   0.9–4.3  walks toward you through the ferns, watching you
   *   4.3–5.2  stops and turns to face you
   *   5.4–8.2  BOWS: a slow, deep reverence; at the bottom of it light bursts out
   *            and a ring of flowers blooms around it
   *   8.2–10   rises and watches you; a closed hand makes it bow again, an open
   *            palm makes it glow
   *   after    her time is up (the forest is fading): she turns and walks back into
   *            the trees, fading away as she goes
   */
  private bowed = false;
  /** when (e) she was sent home, or -1 */
  private leaveE = -1;
  private free = 1;
  private lastCyc = -1;
  private strollOff = new THREE.Vector2();
  private lookAt = new THREE.Vector3();
  private reindeerStep(f: KingdomFrame, dt: number, time: number, active: boolean, a: Alicorn) {
    if (!active) {
      this.guardianAt = -1;
      this.bowed = false;
      this.leaveE = -1;
    }
    if (active && this.guardianAt < 0 && (f.phase === 'emerge' || f.phase === 'flight' || f.phase === 'after')) {
      this.guardianAt = time - (f.phase === 'emerge' ? f.pt : f.phase === 'flight' ? EMERGE_S + f.pt : 99);
    }
    const dbg = this.debug;
    const e = dbg?.e ?? (this.guardianAt >= 0 ? time - this.guardianAt : -1);
    // her time is up: she goes home into the forest
    if (e < 0 || (this.leaveE >= 0 && e < this.leaveE - 0.5)) this.leaveE = -1;
    if (f.phase === 'after' && this.leaveE < 0 && dbg?.e === undefined) this.leaveE = e;
    a.object.visible = e >= 0;
    if (!a.object.visible) {
      this.grow.uGuard.value.w = 0;
      this.butterflies?.update(time, this.gPos, 0);
      return;
    }
    const sm = (x: number) => {
      const t = THREE.MathUtils.clamp(x, 0, 1);
      return t * t * (3 - 2 * t);
    };
    const c = this.ctl;
    const LEAVE = dbg?.leave ?? (this.leaveE >= 0 ? this.leaveE : Infinity);
    const palmNow = dbg ? (dbg.palm ?? null) : f.palm;
    // ---- after her first bow she performs, in a 32-second cycle of moves (your hand comes first):
    //   0.3–3.4 rears up, her antlers blazing, a burst of light, lands in flowers
    //   3.6–8.4 surveys her forest, ears turning     9.5–16.5 strolls a loop through the ferns
    //   17.5–21.5 grazes; flowers open under her muzzle   22.5–25 lifts her head and calls
    //   26.5–30  bows to you
    // (she is on stage for about fifteen seconds: the rear comes straight after her bow,
    // the rest plays only while the stage is held for inspection)
    const PERF = 8.4;
    const cyc = e > PERF ? (e - PERF) % 32 : -1;
    const lap = e > PERF ? Math.floor((e - PERF) / 32) : -1;
    const free = palmNow ? 0 : 1;
    const beat = (a: number, b: number, ease = 0.8) => (cyc < 0 ? 0 : sm((cyc - a) / ease) * (1 - sm((cyc - b) / ease)));
    this.free += (free - this.free) * Math.min(1, dt * 2);
    const fk = dbg?.e !== undefined ? 1 : this.free;
    const rearK = fk * beat(0.3, 2.9, 0.75);
    const grazeK = fk * beat(17.5, 21.5, 1.1);
    const callK = fk * beat(22.5, 25.2, 0.6);
    const bowK = fk * beat(26.5, 29.8, 1.1);
    const surveyK = fk * beat(3.6, 8.4, 0.8);
    // the stroll: a loop out to the side and back, turning gracefully (mirrored every other lap)
    const sp = cyc >= 9.5 && cyc < 16.5 ? (cyc - 9.5) / 7 : -1;
    const side = lap % 2 === 0 ? 1 : -1;
    const loop = (u: number, out: THREE.Vector2) => out.set(Math.sin(u * Math.PI * 2) * 1.25 * side, -(1 - Math.cos(u * Math.PI * 2)) * 0.75);
    const su = sp >= 0 ? sm(sp) : 0;
    const off = loop(su, this.strollOff);
    // walking in, and later away (a few unhurried strides toward the trees as she fades)
    const w = sm((e - 0.9) / 3.4);
    const w2 = sm((e - LEAVE - 0.45) / 2.6);
    const pos = new THREE.Vector2().lerpVectors(R_FROM, R_TO, w).lerp(G_AWAY, w2 * 0.32).addScaledVector(off, fk);
    const inSpeed = e > 0.9 && e < 4.3 ? (R_TO.distanceTo(R_FROM) / 3.4) * 6 * w * (1 - w) : 0;
    const outSpeed = e > LEAVE + 0.45 ? ((G_AWAY.distanceTo(R_TO) * 0.32) / 2.6) * 6 * w2 * (1 - w2) : 0;
    let strollSpeed = 0;
    let strollDir = 0;
    if (sp >= 0 && sp < 1) {
      const ahead = loop(sm(Math.min(1, sp + 0.02)), new THREE.Vector2());
      const behind = loop(sm(Math.max(0, sp - 0.02)), new THREE.Vector2());
      strollSpeed = (ahead.distanceTo(behind) / (0.04 * 7)) * fk;
      strollDir = Math.atan2(ahead.x - behind.x, ahead.y - behind.y);
    }
    const along = Math.atan2(R_TO.x - R_FROM.x, R_TO.y - R_FROM.y);
    // facing you, turned a little so the antlers show their full spread
    const toYou = Math.atan2(this.camera.position.x - pos.x, this.camera.position.z - pos.y) - 0.3 * side;
    const away = Math.atan2(G_AWAY.x - R_TO.x, G_AWAY.y - R_TO.y);
    const want = e < 4.3 ? along : strollSpeed > 0.15 ? strollDir : e < LEAVE ? toYou : away;
    let dh = want - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading = dbg?.e !== undefined ? want : this.heading + dh * Math.min(1, dt * (e < 1 ? 50 : strollSpeed > 0.15 ? 3.2 : 2.2));
    this.gPos.set(pos.x, groundHeight(pos.x, pos.y), pos.y);
    a.object.position.copy(this.gPos);
    a.object.rotation.y = this.heading;

    // the bow, and your hand afterwards
    const palm = dbg ? (dbg.palm ?? null) : f.palm;
    const near = e > 8.6 && e < LEAVE && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const closed = near && !palm?.open ? 1 : 0;
    const bow = sm((e - 5.4) / 1.1) * (1 - sm((e - 7.4) / 0.9));
    const k = Math.min(1, dt * 2.5);
    c.speed = inSpeed + outSpeed + strollSpeed;
    c.rear = rearK * 0.82;
    c.graze = grazeK;
    c.fly = 0;
    c.wings = 0;
    c.flap = 0;
    const wantBow = Math.max(bow, closed * 0.85, bowK);
    c.bow = dbg?.e !== undefined ? wantBow : c.bow + (wantBow - c.bow) * (bow > 0 ? 1 : k);
    if (!this.bowed && e > 6.4 && e < 8) {
      // at the bottom of the bow: light, and a ring of flowers blooming around it
      this.bowed = true;
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const r = 1.1 + Math.random() * 0.5;
        this.bloomAt(new THREE.Vector3(pos.x + Math.cos(ang) * r, 0, pos.y + Math.sin(ang) * r), time + i * 0.03);
      }
    }
    const burst = Math.exp(-(((e - 6.6) / 0.7) ** 2));
    const rearBurst = cyc < 0 ? 0 : Math.exp(-(((cyc - 1.7) / 0.6) ** 2)) * fk;
    c.glow = Math.max(1 - sm((e - 0.6) / 1.6) * 0.75, 0.25 + 0.9 * burst, 0.25 + 0.6 * open, 0.25 + 0.95 * rearBurst, 0.25 + 0.7 * callK, 0.25 + 0.5 * bowK);
    // landing from the rear, and the bottom of her bow: a ring of flowers
    if (cyc >= 0 && ((this.lastCyc < 3.3 && cyc >= 3.3) || (this.lastCyc < 28.2 && cyc >= 28.2)) && fk > 0.5) {
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const r = 1.0 + Math.random() * 0.6;
        this.bloomAt(new THREE.Vector3(pos.x + Math.cos(ang) * r, 0, pos.y + Math.sin(ang) * r), time + i * 0.025);
      }
    }
    // grazing: flowers open under her muzzle
    if (grazeK > 0.6 && time - this.flowerAt > 0.3) {
      this.flowerAt = time;
      const hx = pos.x + Math.sin(this.heading) * 0.95;
      const hz = pos.y + Math.cos(this.heading) * 0.95;
      this.bloomAt(new THREE.Vector3(hx, 0, hz), time);
    }
    // (Pip reacts to each part of her performance, a breath after it begins)
    if (cyc >= 0 && fk > 0.5 && dbg?.e === undefined) {
      for (const [at, beat] of PIP_BEATS) if (this.lastCyc < at && cyc >= at) guardianBeat('nature', beat);
    }
    this.lastCyc = cyc;
    c.reveal = sm(e / 1.4) * (1 - sm((e - LEAVE - 0.7) / 1.5));
    c.leaving = e > LEAVE ? 1 : 0;
    if (a.kind !== 'reindeer') {
      // her wings: open as she appears, folded over her back while she walks,
      // spread wide in the light of her bow and when you open your palm to her
      const appearW = 1 - sm((e - 1.2) / 1.6);
      const bowW = sm((e - 5.0) / 0.8) * (1 - sm((e - 8.4) / 1.0));
      const leaveW = sm((e - LEAVE - 1.5) / 1.2);
      c.wings = Math.max(0.5, appearW, bowW, open, leaveW * 0.8);
      c.flap = Math.max(0.12, appearW * 0.6, bowW * (0.35 + 0.5 * burst), open * 0.8, leaveW * 0.7);
      // the forest answers her: plants lean and lift around her, butterflies dance about her
      this.grow.uGuard.value.set(pos.x, this.gPos.y, pos.y, c.reveal);
      const bAt = this.tmp.set(pos.x, this.gPos.y + 0.4, pos.y);
      this.butterflies?.update(time, bAt, c.reveal * Math.min(1, e / 2));
      // flowers spring up in her hoofprints
      if (c.speed > 0.25 && time - this.lastHoofBloom > 0.22) {
        this.lastHoofBloom = time;
        this.bloomAt(new THREE.Vector3(pos.x, 0, pos.y), time);
      }
    }
    c.look = palm && this.handPoint && e > 0.5 && e < LEAVE ? this.tmp.copy(this.handPoint).add(new THREE.Vector3(0, 1.2, 0)) : e < LEAVE ? this.camera.position : null;
    if (dbg?.e !== undefined && !dbg.palm) c.look = this.camera.position;
    if (!palm && cyc >= 0) {
      // surveying: her gaze sweeps slowly across the forest; calling: her head lifts to the sky
      if (surveyK > 0.05) {
        const sw = -1.1 + 2.2 * sm((cyc - 0.4) / 4.2);
        c.look = this.lookAt.set(pos.x + Math.sin(this.heading + sw) * 6, 1.9, pos.y + Math.cos(this.heading + sw) * 6);
      } else if (callK > 0.05) c.look = this.lookAt.set(pos.x + Math.sin(this.heading) * 2.5, 7.5, pos.y + Math.cos(this.heading) * 2.5);
      else if (strollSpeed > 0.15) c.look = null;
    }
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);
    if (dbg?.orbit !== undefined) {
      const d = dbg.dist ?? 5.5;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * d, h.y + (dbg.height ?? 0), h.z + Math.cos(dbg.orbit) * d);
        cam.lookAt(h);
      } else {
        cam.position.set(pos.x + Math.sin(dbg.orbit) * d, this.gPos.y + (dbg.height ?? 1.3), pos.y + Math.cos(dbg.orbit) * d);
        cam.lookAt(pos.x, this.gPos.y + (dbg.ty ?? 1.15), pos.y);
      }
      cam.updateMatrixWorld();
      if (this.backdrop) this.backdrop.position.copy(cam.position);
    }
  }

  /** where a ray from the camera meets the forest floor (marched; the floor is gentle) */
  private groundHit(r: THREE.Ray) {
    const p = new THREE.Vector3();
    let prev = 0;
    for (let s = 0.5; s < 40; s += 0.5) {
      r.at(s, p);
      if (p.y <= groundHeight(p.x, p.z)) {
        // refine between the last two steps
        for (let i = 0; i < 5; i++) {
          const mid = (prev + s) / 2;
          r.at(mid, p);
          if (p.y <= groundHeight(p.x, p.z)) s = mid;
          else prev = mid;
        }
        return r.at(s, p);
      }
      prev = s;
    }
    return null;
  }

  private bloomAt(at: THREE.Vector3, time: number) {
    const i = this.flowerNext++ % this.flowerPool;
    const im = this.flowers[i % this.flowers.length];
    const j = Math.floor(i / this.flowers.length) % this.flowerPer;
    im.count = Math.max(im.count, j + 1);
    const a = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * 0.55;
    const x = at.x + Math.cos(a) * rr;
    const z = at.z + Math.sin(a) * rr;
    const s = 2.4 + Math.random() * 1.2;
    this.mtx.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.02, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28), new THREE.Vector3(s, s, s));
    im.setMatrixAt(j, this.mtx);
    im.instanceMatrix.needsUpdate = true;
    const d = im.geometry.attributes.aDelay as THREE.InstancedBufferAttribute;
    d.setX(j, time);
    d.needsUpdate = true;
  }

  dispose(assets: AssetManager) {
    this.guardian?.dispose();
    this.guardian = null;
    this.butterflies?.dispose();
    this.butterflies = null;
    // the cached glTF/texture originals are released; our clones are freed here
    const env = this.scene.environment;
    this.scene.environment = null;
    disposeObject3D(this.scene);
    void env;
    for (const u of this.urls) assets.release(u);
    this.urls = [];
  }
}
