/**
 * THE FROZEN NORTH: the Ice kingdom, painted in code (no photographs needed).
 *
 *   - far:  a twilight sky (deep blue overhead, pale ice at the horizon), stars,
 *           slow aurora curtains and a low moon; it also lights the world (its
 *           own prefiltered environment); snow ridges fading into the haze;
 *   - mid:  clusters of tall ice crystals (hexagonal prisms) framing the clearing,
 *           lit from within, brighter when NIVARA awakens;
 *   - near: soft snow drifts that glint, frozen crystal flowers that bloom, small
 *           crystals scattered in the snow;
 *   - air:  falling snow, fine frost motes and a low frozen mist.
 *
 * NIVARA walks in out of a swirl of snow; frost spreads under every paw; when she
 * awakens her three great tails fan wide, a ring of frost runs out over the snow and
 * every crystal answers with light; she howls at the aurora, and when her time is up
 * she bounds away into the snow, fading as she goes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import { guardianBeat, iceGuardian, type GuardianBeat, type KingdomFrame } from '../../worldHost';
import { IceFox } from '../../creatures/fox/IceFox';
import { SnowLeopard, leopardControl } from '../../creatures/leopard/SnowLeopard';
import { motes } from '../shared';
import { IceShards } from './iceShards';
import { frameCamera, GuardianClock, heightHit, mistSheet, NOISE_GLSL, skyDome, skyEnvironment, skyMaterial, sm } from '../elemental';

/** when (s into her 30-second cycle) Pip remarks on what NIVARA is doing: the prance, the
 *  crouch before her pounce, the howl, the dance of her tails, her bow */
const PIP_BEATS: [number, GuardianBeat][] = [
  [4.5, 'prance'],
  [11.0, 'hunt'],
  [16.0, 'howl'],
  [21.0, 'dance'],
  [25.5, 'bow'],
];
/** the snow leopard's beats: its roar (and its ice) comes as the roar begins */
const LEOPARD_BEATS: [number, GuardianBeat][] = [
  [4.5, 'prance'],
  [11.0, 'hunt'],
  [14.6, 'howl'],
  [21.0, 'dance'],
  [25.5, 'bow'],
];

/** the ice scene's emerge phase (iceScene.emergeS) */
const EMERGE_S = 2.2;
const SURGE_S = 3.4;
const SCALE = 2.0;
const FROM = new THREE.Vector2(1.6, -10.5);
/** where she stops (close and large in front of you: a guardian, not a pet) */
const TO = new THREE.Vector2(-0.2, -3.6);
/** the crystal flowers bloom round where she awakens (kept where they were) */
const BLOOM_AT = new THREE.Vector2(-0.2, -4.6);
// (a deep polar blue: crisp air under the aurora, not a milky haze)
const HAZE = new THREE.Color(0.075, 0.11, 0.21);
const PRINTS = 24;

export function snowHeight(x: number, z: number) {
  const sides = Math.max(0, Math.abs(x) - 5) ** 1.4 * 0.06;
  const back = Math.max(0, -z - 16) * 0.05;
  return sides + back + Math.sin(x * 0.31 + 1.1) * Math.cos(z * 0.23) * 0.22 + Math.sin(x * 0.83 - z * 0.61) * 0.06;
}

const SKY = /* glsl */ `
float h = d.y;
// twilight: deep blue overhead, pale ice-blue at the horizon, a faint violet band
col = mix(vec3(0.1, 0.17, 0.3), vec3(0.008, 0.016, 0.05), smoothstep(-0.02, 0.5, h));
col += vec3(0.1, 0.06, 0.16) * exp(-pow((h - 0.12) / 0.08, 2.)) * 0.5;
col = mix(col, vec3(0.13, 0.18, 0.27), smoothstep(0.02, -0.12, h));
// stars
// (small round points placed inside the cells of a fine grid, so none reads as a square)
for (int L = 0; L < 2; L++) {
  float n = 140. + float(L) * 120.;
  vec2 sp = vec2(atan(d.x, d.z) * n / 3.14159, asin(clamp(h, -1., 1.)) * n / 3.14159);
  vec2 id = floor(sp);
  float hs = eH(id + float(L) * 17.);
  vec2 c = vec2(eH(id + 3.7), eH(id + 9.1)) * 0.6 + 0.2;
  float r = length(fract(sp) - c);
  float st = step(0.93, hs) * smoothstep(0.16, 0.0, r) * smoothstep(0.05, 0.3, h);
  col += vec3(0.8, 0.9, 1.15) * st * (0.55 + 0.45 * sin(uTime * (1.5 + hs * 2.) + hs * 40.)) * (1.1 - float(L) * 0.5);
}
// aurora: soft curtains hanging from high up, slowly folding
float az = atan(d.x, -d.z);
float band = eFbm(vec2(az * 2.2 + uTime * 0.025, 0.5)) ;
float curtain = smoothstep(0.18, 0.32, h - band * 0.12) * smoothstep(0.75, 0.4, h - band * 0.1);
float rays = 0.55 + 0.45 * eN(vec2(az * 40. + uTime * 0.3, h * 2.));
float aur = curtain * rays * smoothstep(0.35, 0.65, eFbm(vec2(az * 1.3 - uTime * 0.02, 3.1))) * uAurora;
col += mix(vec3(0.1, 0.9, 0.7), vec3(0.5, 0.35, 1.0), smoothstep(0.3, 0.6, h)) * aur * 0.55;
// the moon, low over the ridges, with a wide soft halo
vec3 md = normalize(vec3(-0.45, 0.22, -0.86));
float mdot = dot(d, md);
col += vec3(1.4, 1.5, 1.7) * smoothstep(0.9993, 0.9996, mdot) * 6.;
col += vec3(0.25, 0.35, 0.55) * pow(max(mdot, 0.), 60.) * 1.5 + vec3(0.12, 0.18, 0.3) * pow(max(mdot, 0.), 8.) * 0.6;
`;

const GROUND_FS_COMMON = /* glsl */ `
uniform vec4 uPrints[${PRINTS}];
uniform vec4 uWave;
uniform float uT;
varying vec3 vWp;
${NOISE_GLSL}
float frostAt(vec2 p, float age, float r) {
  // dendrites: ridges of a stretched noise, inside a ring that grows with age
  float grow = 1. - exp(-age * 2.2);
  float d = length(p) / (r * grow + 0.001);
  float n = eN(p * 26.) * 0.6 + eN(p * 63.) * 0.4;
  float line = 1. - smoothstep(0.02, 0.09, abs(n - 0.5));
  return line * smoothstep(1.0, 0.55, d);
}`;

export class IceKingdom implements Kingdom {
  readonly id = 'ice' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  private sky = skyMaterial(SKY, { uAurora: { value: 1 } });
  private moon = new THREE.DirectionalLight(0xcfe0ff, 1.7);
  /** a soft cold key from the viewer's side, so her white coat reads white, not slate */
  private key = new THREE.DirectionalLight(0xe4eeff, 1.15);
  private hemi = new THREE.HemisphereLight(0x8fb0e0, 0x2a3450, 0.22);
  private handLight = new THREE.PointLight(0xbfe6ff, 0, 8, 1.6);
  private groundU = {
    uPrints: { value: Array.from({ length: PRINTS }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uWave: { value: new THREE.Vector4(0, 0, -100, 0) },
    uT: { value: 0 },
  };
  private printNext = 0;
  private crystalU = { uGlow: { value: 0.15 }, uT: { value: 0 }, uWave: this.groundU.uWave };
  private flowerU = { uBloom: { value: 0 }, uT: { value: 0 } };
  private snow: THREE.Points | null = null;
  private frostMotes: THREE.Points | null = null;
  private mists: THREE.Mesh[] = [];
  /** NIVARA: the snow leopard (or, with ?icefox, the earlier fox) */
  private fox: SnowLeopard | IceFox | null = null;
  private ctl = leopardControl();
  /** the ice it throws when it roars */
  private shards: IceShards | null = null;
  private clock = new GuardianClock();
  private heading = 0;
  private pos = new THREE.Vector3();
  private surgeAt = -1;
  private wasIdle = true;
  private growK = 0;
  private yaw = 0;
  private handPoint: THREE.Vector3 | null = null;
  private waveAt = -1;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmp = new THREE.Vector3();
  private env: THREE.Texture | null = null;
  /** inspection (?debug): pin the timeline and orbit the camera round her */
  /** (inspection) `leave`: the moment (e, s) she is sent home, for a still frame of her going */
  debug: { e?: number; orbit?: number; dist?: number; height?: number; head?: boolean; leave?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(HAZE.clone(), 0.028);
    s.background = HAZE.clone();
    this.camera.rotation.order = 'YXZ';
    const R = rng(23);
    const d = q.density;

    // ---- sky and its light
    s.add(skyDome(this.sky));
    this.env = await skyEnvironment(assets, this.sky);
    s.environment = this.env;
    s.environmentIntensity = 0.5;
    s.add(this.hemi);
    this.moon.position.set(-14, 9, -26);
    this.moon.target.position.set(0, 0, -5);
    s.add(this.moon, this.moon.target);
    this.key.position.set(3.5, 5, 3);
    this.key.target.position.set(TO.x, 0.6, TO.y);
    s.add(this.key, this.key.target);
    if (q.shadows) {
      this.moon.castShadow = true;
      this.moon.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const sc = this.moon.shadow.camera;
      sc.left = -14;
      sc.right = 14;
      sc.top = 14;
      sc.bottom = -14;
      sc.near = 5;
      sc.far = 70;
      this.moon.shadow.bias = -0.0005;
      this.moon.shadow.normalBias = 0.03;
    }

    // ---- snow: soft drifts that glint; frost spreading from paw prints
    const gGeo = new THREE.PlaneGeometry(120, 120, 140, 140);
    gGeo.rotateX(-Math.PI / 2);
    gGeo.translate(0, 0, -25);
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, snowHeight(gp.getX(i), gp.getZ(i)));
    gGeo.computeVertexNormals();
    const gMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.7, 0.75, 0.84), roughness: 0.62, metalness: 0 });
    gMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${GROUND_FS_COMMON}`)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // wind-carved ripples in the snow
  vec2 q = vWp.xz;
  float e = 0.04;
  float h0 = eFbm(q * 1.3) * 0.6 + eN(q * vec2(5., 1.2)) * 0.4;
  float hx = eFbm((q + vec2(e, 0.)) * 1.3) * 0.6 + eN((q + vec2(e, 0.)) * vec2(5., 1.2)) * 0.4;
  float hz = eFbm((q + vec2(0., e)) * 1.3) * 0.6 + eN((q + vec2(0., e)) * vec2(5., 1.2)) * 0.4;
  vec3 bump = vec3(hx - h0, 0., hz - h0) / e * 0.05;
  normal = normalize(normal - (viewMatrix * vec4(bump, 0.)).xyz);
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float frost = 0.;
for (int i = 0; i < ${PRINTS}; i++) {
  vec4 pr = uPrints[i];
  float age = uT - pr.z;
  if (age < 0. || age > 14.) continue;
  frost = max(frost, frostAt(vWp.xz - pr.xy, age, 0.55 * pr.w) * (1. - smoothstep(9., 14., age)));
}
{
  // the awakening's ring of frost, running out over the snow
  float age = uT - uWave.z;
  if (age > 0. && age < 12.) {
    float r = age * 3.2;
    float dd = length(vWp.xz - uWave.xy);
    float ring = exp(-pow((dd - r) / 0.6, 2.)) * (1. - smoothstep(6., 12., age));
    float n = eN(vWp.xz * 22.) * 0.6 + eN(vWp.xz * 55.) * 0.4;
    float inside = smoothstep(r, r - 3., dd) * (1. - smoothstep(4., 12., age));
    frost = max(frost, max(ring, inside * (1. - smoothstep(0.02, 0.08, abs(n - 0.5)))));
  }
}
diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + 0.08 * eN(vWp.xz * 0.4)), vec3(0.75, 0.9, 1.1), frost * 0.6);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  // glints: tiny ice facets that catch the light as you move
  vec2 cell = floor(vWp.xz * 38.);
  float g = eH(cell);
  vec3 fn = normalize(vec3(eH(cell + 3.1) - 0.5, 1.2, eH(cell + 7.7) - 0.5));
  vec3 v = normalize(cameraPosition - vWp);
  float spark = pow(max(dot(reflect(-v, fn), normalize(vec3(-0.45, 0.22, -0.86) * -1. + vec3(0., 1., 0.) )), 0.), 60.);
  totalEmissiveRadiance += vec3(0.8, 0.9, 1.2) * step(0.92, g) * spark * 2.5 * smoothstep(25., 4., length(cameraPosition - vWp));
  totalEmissiveRadiance += vec3(0.35, 0.7, 1.3) * frost * 0.9;
}`,
        );
    };
    gMat.customProgramCacheKey = () => 'ice-snow';
    const ground = new THREE.Mesh(gGeo, gMat);
    ground.receiveShadow = q.shadows;
    s.add(ground);

    // ---- far ridges: three layers of snowy mountains fading into the haze
    const ridgeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.56, 0.68), roughness: 0.8, flatShading: false });
    ridgeMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp2;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp2;\n${NOISE_GLSL}`).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float rock = smoothstep(0.5, 0.78, eFbm(vWp2.xy * vec2(0.05, 0.12))) * smoothstep(2., 14., vWp2.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.16, 0.24), rock * 0.7);`,
      );
    };
    ridgeMat.customProgramCacheKey = () => 'ice-ridge';
    for (const [z, hgt, seed, w] of [
      [-70, 26, 1, 260],
      [-95, 40, 2, 320],
      [-130, 55, 3, 400],
    ] as const) {
      const g = new THREE.PlaneGeometry(w, hgt * 2, 160, 24);
      const p = g.attributes.position as THREE.BufferAttribute;
      const Rr = rng(seed * 101);
      const ph = [Rr() * 6, Rr() * 6, Rr() * 6];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const yy = p.getY(i);
        const top = hgt * (0.45 + 0.3 * Math.sin(x * 0.021 + ph[0]) + 0.18 * Math.sin(x * 0.057 + ph[1]) + 0.08 * Math.abs(Math.sin(x * 0.13 + ph[2])));
        const k = (yy + hgt) / (2 * hgt);
        p.setY(i, k * top - 2);
        p.setZ(i, (1 - k) * 6 - Math.max(0, Math.sin(x * 0.04 + ph[1])) * 4 * k);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, ridgeMat);
      m.position.set(0, 0, z);
      s.add(m);
    }

    // ---- ice crystals: hexagonal prisms with pointed tips, in clusters, glowing from within
    const prism = (() => {
      const body = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
      body.translate(0, 0.5, 0);
      const tip = new THREE.ConeGeometry(1, 0.55, 6, 1, true);
      tip.translate(0, 1.275, 0);
      const cap = new THREE.CircleGeometry(1, 6);
      cap.rotateX(Math.PI / 2);
      const m = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed(), cap.toNonIndexed()])!;
      m.computeVertexNormals();
      return m;
    })();
    const cMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.55, 0.75, 0.98),
      roughness: 0.06,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 0.35,
      iridescenceIOR: 1.35,
      envMapIntensity: 2.2,
      flatShading: true,
      emissive: new THREE.Color(0.25, 0.55, 1.1),
    });
    cMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.crystalU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vCw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform float uT; uniform vec4 uWave; varying float vH; varying vec3 vCw;').replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // light inside the ice: brightest in the core, rising toward the tip; a pulse when the frost wave passes
  float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
  float core = (0.35 + 0.65 * smoothstep(0., 1.3, vH)) * (0.8 + 0.2 * sin(uT * 1.3 + vCw.x * 0.7));
  float age = uT - uWave.z;
  float pass = age > 0. ? exp(-pow((length(vCw.xz - uWave.xy) - age * 3.2) / 1.2, 2.)) : 0.;
  totalEmissiveRadiance *= (core * uGlow * 0.9 + fr * 0.25 * (0.4 + uGlow) + pass * 1.6);
}`,
      );
    };
    cMat.customProgramCacheKey = () => 'ice-crystal';
    const clusters: [number, number, number][] = [
      [-4.6, -6.5, 1.5],
      [4.4, -7.8, 1.7],
      [-7.5, -12, 2.2],
      [8, -13, 2.4],
      [-2.8, -16, 1.6],
      [3.2, -19, 2.0],
      [-11, -18, 2.8],
      [12, -20, 3.0],
      [-6, -24, 2.4],
      [0.5, -27, 2.2],
      [6.5, -28, 2.6],
      [-15, -9, 2.6],
      [15.5, -8, 2.6],
      [-3.6, -2.2, 0.75],
      [3.4, -1.0, 0.65],
    ];
    const spikes: THREE.Matrix4[] = [];
    const mtx = new THREE.Matrix4();
    for (const [cx, cz, sc] of clusters) {
      const n = 4 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2;
        const rr = i === 0 ? 0 : 0.3 + R() * 0.7;
        const x = cx + Math.cos(a) * rr * sc * 0.6;
        const z = cz + Math.sin(a) * rr * sc * 0.6;
        const hgt = sc * (i === 0 ? 2.6 : 0.9 + R() * 1.4);
        const rad = sc * (i === 0 ? 0.32 : 0.12 + R() * 0.16);
        const tilt = new THREE.Euler((R() - 0.5) * 0.7 * (i ? 1 : 0.3), R() * 6.28, (R() - 0.5) * 0.7 * (i ? 1 : 0.3));
        mtx.compose(new THREE.Vector3(x, snowHeight(x, z) - 0.15, z), new THREE.Quaternion().setFromEuler(tilt), new THREE.Vector3(rad, hgt, rad));
        spikes.push(mtx.clone());
      }
    }
    // small crystals scattered through the snow near you
    for (let i = 0; i < Math.round(46 * d); i++) {
      const x = (R() * 2 - 1) * 9;
      const z = 3 - R() * 16;
      if (Math.abs(x) < 1.6 && z < -2 && z > -11) continue;
      const hgt = 0.15 + R() * 0.35;
      mtx.compose(new THREE.Vector3(x, snowHeight(x, z) - 0.04, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 1.1, R() * 6.28, (R() - 0.5) * 1.1)), new THREE.Vector3(hgt * 0.18, hgt, hgt * 0.18));
      spikes.push(mtx.clone());
    }
    const crystals = new THREE.InstancedMesh(prism, cMat, spikes.length);
    spikes.forEach((m, i) => crystals.setMatrixAt(i, m));
    crystals.castShadow = q.shadows;
    crystals.receiveShadow = q.shadows;
    crystals.frustumCulled = false;
    s.add(crystals);

    // ---- frozen flowers: crystal lotuses that bloom open around her
    const petal = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    petal.scale(0.035, 0.012, 0.075);
    petal.rotateX(-0.6);
    petal.translate(0, 0.02, 0.06);
    const parts: THREE.BufferGeometry[] = [];
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 7; i++) {
        const g = petal.clone();
        g.rotateX(-0.35 - ring * 0.45);
        g.rotateY((i / 7) * Math.PI * 2 + ring * 0.45);
        g.scale(1 - ring * 0.3, 1 + ring * 0.6, 1 - ring * 0.3);
        parts.push(g.toNonIndexed());
      }
    const heart = new THREE.IcosahedronGeometry(0.018, 0);
    heart.translate(0, 0.035, 0);
    // (an icosahedron is built without an index already: asked again, three.js only warns)
    parts.push(heart.index ? heart.toNonIndexed() : heart);
    const flowerGeo = mergeGeometries(parts)!;
    flowerGeo.computeVertexNormals();
    const fn = Math.round(40 * Math.max(0.6, d));
    const delays = new Float32Array(fn);
    const fMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.75, 0.88, 1.0),
      roughness: 0.1,
      clearcoat: 1,
      iridescence: 0.6,
      emissive: new THREE.Color(0.35, 0.65, 1.3),
      emissiveIntensity: 0.4,
      envMapIntensity: 2,
      side: THREE.DoubleSide,
    });
    fMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.flowerU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBloom; attribute float aDelay;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float b = smoothstep(aDelay, aDelay + 0.35, uBloom);
transformed.xz *= mix(0.25, 1.0, b);
transformed.y *= mix(1.6, 1.0, b);
transformed *= mix(0.0, 1.0, smoothstep(aDelay - 0.05, aDelay + 0.1, uBloom));`,
      );
    };
    fMat.customProgramCacheKey = () => 'ice-flower';
    const flowers = new THREE.InstancedMesh(flowerGeo, fMat, fn);
    for (let i = 0; i < fn; i++) {
      const a = R() * Math.PI * 2;
      const rr = 0.9 + R() * 3.6;
      const x = BLOOM_AT.x + Math.cos(a) * rr;
      const z = BLOOM_AT.y + Math.sin(a) * rr * 0.8 + 1;
      const sc = 1.6 + R() * 1.8;
      mtx.compose(new THREE.Vector3(x, snowHeight(x, z) - 0.01, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.28, 0)), new THREE.Vector3(sc, sc, sc));
      flowers.setMatrixAt(i, mtx);
      delays[i] = rr / 4.6 * 0.6 + R() * 0.2;
    }
    flowerGeo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));
    flowers.frustumCulled = false;
    s.add(flowers);

    // ---- air: falling snow, frost motes near the ground, frozen mist
    this.snow = motes(Math.round(900 * d), new THREE.Vector3(0, 4, -6), new THREE.Vector3(12, 4, 12), new THREE.Color(0.9, 0.95, 1.15), 0.045, -0.35, 5);
    this.frostMotes = motes(Math.round(220 * d), new THREE.Vector3(0, 0.7, -5), new THREE.Vector3(7, 0.6, 7), new THREE.Color(0.6, 0.9, 1.6), 0.03, 0.05, 9);
    s.add(this.snow, this.frostMotes);
    for (const [y, z, w, dd] of [
      [0.35, -8, 40, 22],
      [0.9, -18, 70, 26],
      [1.8, -34, 120, 30],
    ] as const) {
      const m = mistSheet(w, dd, y, z, new THREE.Color(0.16, 0.22, 0.36));
      this.mists.push(m);
      s.add(m);
    }
    s.add(this.handLight);

    // ---- NIVARA
    const fox = iceGuardian() === 'fox' ? new IceFox() : new SnowLeopard();
    await fox.build(q);
    this.shards = new IceShards();
    s.add(this.shards.mesh);
    fox.object.visible = false;
    fox.object.scale.setScalar(SCALE);
    s.add(fox.object);
    // her constellation trail lives in the world, not on her
    if (fox.trail) s.add(fox.trail.points);
    this.fox = fox;
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const active = f.phase !== 'idle' && f.phase !== 'tease';
    if (f.phase === 'surge' && (this.surgeAt < 0 || this.wasIdle)) this.surgeAt = time;
    this.wasIdle = !active;
    const want = !active ? 0 : f.phase === 'surge' ? Math.min(1, (time - this.surgeAt) / (SURGE_S * 0.95)) : 1;
    this.growK = !active && f.k < 0.01 ? 0 : Math.max(this.growK, want);
    const g = sm(this.growK);
    (this.scene.fog as THREE.FogExp2).density = 0.12 + (0.017 - 0.12) * g;
    this.sky.uniforms.uTime.value = time;
    this.groundU.uT.value = this.crystalU.uT.value = this.flowerU.uT.value = time;

    // ---- the camera: a slow drift toward her, breathing; your hand turns it a little
    const cam = this.camera;
    frameCamera(cam, aspect);
    const wantYaw = f.palm ? -(f.palm.x - 0.5) * 0.14 : 0;
    this.yaw += (wantYaw - this.yaw) * (1 - Math.exp(-dt * 1.2));
    const z = 6.2 - 3.4 * g;
    // (low, so you look up at her)
    cam.position.set(Math.sin(time * 0.19) * 0.12, 1.2 + Math.sin(time * 0.41) * 0.03, z);
    // the lens keeps her in frame as she prances and pounces (gently: the world stays still)
    let yaw = this.yaw;
    let pitch = -0.02;
    if (this.fox?.object.visible && this.debug?.orbit === undefined) {
      const ty = THREE.MathUtils.clamp(Math.atan2(-(this.pos.x - cam.position.x), -(this.pos.z - cam.position.z)), -0.5, 0.5);
      const tp = THREE.MathUtils.clamp(Math.atan2(this.pos.y + 1.4 - cam.position.y, Math.hypot(this.pos.x - cam.position.x, this.pos.z - cam.position.z)), -0.12, 0.28);
      const k = 1 - Math.exp(-dt * 1.3);
      this.aim.x += (ty - this.aim.x) * k;
      this.aim.y += (tp - this.aim.y) * k;
      this.followK += (0.85 - this.followK) * (1 - Math.exp(-dt * 0.8));
    } else this.followK += (0 - this.followK) * (1 - Math.exp(-dt * 2));
    yaw += (this.aim.x + this.yaw * 0.5 - yaw) * this.followK;
    pitch += (this.aim.y - pitch) * this.followK;
    cam.rotation.set(pitch + Math.sin(time * 0.33) * 0.005, yaw + Math.sin(time * 0.15) * 0.01, 0);
    cam.updateMatrixWorld();

    this.foxStep(f, dt, time, active);

    // ---- your hand: a cold light over the snow
    if (f.palm) {
      this.ndc.set(f.palm.x * 2 - 1, -(f.palm.y * 2 - 1));
      this.ray.setFromCamera(this.ndc, cam);
      this.handPoint = heightHit(this.ray.ray, snowHeight, new THREE.Vector3());
      if (this.handPoint) this.handLight.position.copy(this.handPoint).add(this.tmp.set(0, 0.6, 0));
    } else this.handPoint = null;
    this.handLight.intensity += ((f.palm && active ? 10 : 0) - this.handLight.intensity) * Math.min(1, dt * 4);

    const air = 0.3 + 0.7 * g;
    for (const p of [this.snow, this.frostMotes]) {
      if (!p) continue;
      const u = (p.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = air;
    }
    for (const m of this.mists) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = 0.4 + 0.6 * g;
    }
  }

  /**
   * NIVARA's appearance, timed from the start of the emerge phase (e, s):
   *   0–1.6   she forms out of a swirl of snow, far off between the crystals
   *   1.2–5.6 trots toward you, frost blooming under every paw
   *   5.6–6.4 stops and turns three-quarters to you
   *   6.4–8.4 AWAKENS: her three tails fan wide, her crystals and eyes light, a ring
   *           of frost runs out over the snow, every crystal answers, flowers bloom
   *   8.9–11.8 sits back and howls at the aurora, every tail fanned
   *   after   her time is up: she turns and bounds away into the snow, fading as she
   *           goes (your hand still comes first: an open palm raises her light, a
   *           closed hand and she bows her head to you)
   */
  private free = 1;
  /** when (e) she was sent home, or -1 */
  private leaveE = -1;
  private leaveFrom = new THREE.Vector2();
  private aim = new THREE.Vector2();
  private followK = 0;
  private lastCyc = -1;
  private flare = 0;
  private lookAt = new THREE.Vector3();
  private threwAt = -1;
  private foxStep(f: KingdomFrame, dt: number, time: number, active: boolean) {
    const a = this.fox;
    this.shards?.update(dt);
    if (!a) return;
    const dbg = this.debug;
    const e = dbg?.e ?? this.clock.step(f.phase, f.pt, time, EMERGE_S);
    a.object.visible = active && e >= 0;
    if (!a.object.visible) {
      this.crystalU.uGlow.value += (0.15 - this.crystalU.uGlow.value) * Math.min(1, dt * 2);
      this.flowerU.uBloom.value = 0;
      this.waveAt = -1;
      return;
    }
    const c = this.ctl;
    const palm = dbg ? null : f.palm;
    // ---- after her awakening NIVARA performs, in a 30-second cycle (your hand comes first):
    //   0–4 looks about her      4.5–10.5 prances a circle through the snow, tails streaming
    //   11–11.6 crouches, 11.6–12.6 POUNCES, diving nose-first into the snow: a burst of frost
    //   14.5–17.4 sits back and howls at the aurora, every tail fanned, the crystals answering
    //   20–24 her tails dance      25–28.5 bows to you
    // It opens with the howl (straight after her awakening, within her ten seconds on stage);
    // the rest plays only while the stage is held for inspection.
    const PERF = 8.6;
    const OPEN = 14.2;
    const cyc = e > PERF ? (e - PERF + OPEN) % 30 : -1;
    const lap = e > PERF ? Math.floor((e - PERF + OPEN) / 30) : 0;
    // (a beat is crossed once, never on the cycle's first frame)
    const crossed = (at: number) => this.lastCyc >= 0 && this.lastCyc < at && cyc >= at;
    // ---- her time is up: she goes home
    if (e < 0 || (this.leaveE >= 0 && e < this.leaveE - 0.5)) this.leaveE = -1;
    if (f.phase === 'after' && this.leaveE < 0 && dbg?.e === undefined) {
      this.leaveE = e;
      this.leaveFrom.set(this.pos.x, this.pos.z);
      // a swirl of frost as she turns to go
      this.groundU.uWave.value.set(this.pos.x, this.pos.z, time, 1);
    }
    const LEAVE = dbg?.leave ?? (this.leaveE >= 0 ? this.leaveE : Infinity);
    this.free += ((palm ? 0 : 1) - this.free) * Math.min(1, dt * 2);
    const fk = dbg?.e !== undefined ? 1 : this.free;
    const span = (a0: number, b0: number, ease = 0.6) => (cyc < 0 ? 0 : sm((cyc - a0) / ease) * (1 - sm((cyc - b0) / ease)));
    const w = sm((e - 1.2) / 4.4);
    const p2 = new THREE.Vector2().lerpVectors(FROM, TO, w);
    let speed = e > 1.2 && e < 5.6 ? (TO.distanceTo(FROM) / 4.4 / SCALE) * 6 * w * (1 - w) : 0;
    const along = Math.atan2(TO.x - FROM.x, TO.y - FROM.y);
    // the prance: a circle out to one side and back (mirrored every other lap)
    const side = lap % 2 === 0 ? 1 : -1;
    const ring = (u: number, out: THREE.Vector2) => out.set(Math.sin(u * Math.PI * 2) * 1.4 * side, -(1 - Math.cos(u * Math.PI * 2)) * 0.9);
    const pu = cyc >= 4.5 && cyc < 10.5 ? (cyc - 4.5) / 6 : -1;
    let ringDir = 0;
    if (pu >= 0 && pu < 1) {
      const a1 = ring(sm(Math.min(1, pu + 0.02)), new THREE.Vector2());
      const b1 = ring(sm(Math.max(0, pu - 0.02)), new THREE.Vector2());
      speed += ((a1.distanceTo(b1) / (0.04 * 6)) / SCALE) * fk;
      ringDir = Math.atan2(a1.x - b1.x, a1.y - b1.y);
      p2.addScaledVector(ring(sm(pu), new THREE.Vector2()), fk);
    }
    // the pounce: a leap toward you and a little to the side, landing nose first
    const jt = cyc >= 11.6 && cyc < 12.6 ? (cyc - 11.6) / 1.0 : -1;
    const jumpDir = Math.atan2(this.camera.position.x - TO.x, this.camera.position.z - TO.y) - 0.9 * side;
    const leapK = cyc >= 11.6 ? Math.min(1, (cyc - 11.6) / 1.0) : 0;
    const back = cyc >= 13 ? sm((cyc - 13) / 1.2) : 0;
    const hop = 1.2 * sm(leapK) * (1 - back) * fk;
    p2.x += Math.sin(jumpDir) * hop;
    p2.y += Math.cos(jumpDir) * hop;
    if (back > 0 && back < 1) speed += (1.2 / 1.2 / SCALE) * 1.5 * fk;
    // going home: she turns away and bounds off toward where she came from, into the snow
    const leaving = e >= LEAVE;
    if (leaving) {
      const from = this.leaveE >= 0 ? this.leaveFrom : TO;
      const lt = sm((e - LEAVE - 0.35) / 2.0);
      p2.copy(from).addScaledVector(new THREE.Vector2(FROM.x - from.x, FROM.y - from.y).normalize(), 3.2 * lt);
      speed = 0.3 + (e > LEAVE + 0.35 ? (3.2 / 2.0 / SCALE) * 6 * lt * (1 - lt) : 0);
    }
    const toYou = Math.atan2(this.camera.position.x - p2.x, this.camera.position.z - p2.y) - 0.5;
    const awayH = Math.atan2(FROM.x - p2.x, FROM.y - p2.y);
    const wantH = leaving ? awayH : e < 5.6 ? along : pu >= 0 && pu < 1 ? ringDir : jt >= 0 || (cyc >= 11 && cyc < 13) ? jumpDir : toYou;
    let dh = wantH - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading = dbg?.e !== undefined ? wantH : this.heading + dh * Math.min(1, dt * (e < 1 ? 50 : 3));
    const arc = jt >= 0 ? Math.sin(jt * Math.PI) * 0.75 * fk : 0;
    this.pos.set(p2.x, snowHeight(p2.x, p2.y) + arc, p2.y);
    a.object.position.copy(this.pos);
    // nose up as she springs, nose down as she dives
    a.object.rotation.set(jt >= 0 ? (-0.45 + 1.1 * jt) * fk : 0, this.heading, 0, 'YXZ');
    if (crossed(12.6) && fk > 0.5) {
      // the dive: frost bursts out over the snow and the crystals flare
      this.groundU.uWave.value.set(this.pos.x, this.pos.z, time, 1);
      this.flare = 1;
    }
    this.flare *= Math.exp(-dt * 1.8);
    const crouchK = fk * span(11.0, 11.6, 0.3);
    const howlK = fk * span(14.5, 17.4, 0.7);
    const danceK = fk * span(20, 24, 0.8);
    const bowK = fk * span(25, 28.5, 0.9);
    if (crossed(15.2) && fk > 0.5) {
      this.groundU.uWave.value.set(this.pos.x, this.pos.z, time, 1);
      this.throwIce();
    }
    // (Pip reacts to each part of her dance, a breath after it begins)
    if (cyc >= 0 && fk > 0.5 && dbg?.e === undefined && e < LEAVE) {
      for (const [at, beat] of a instanceof SnowLeopard ? LEOPARD_BEATS : PIP_BEATS) if (crossed(at)) guardianBeat('ice', beat);
    }
    this.lastCyc = cyc;

    const near = e > 8.4 && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const closed = near && !palm?.open ? 1 : 0;
    const awaken = sm((e - 6.4) / 1.2);
    const burst = Math.exp(-(((e - 7.0) / 0.7) ** 2));
    // the snow leopard ROARS as it awakens (throwing ice at you) and again at its signature
    // (its fangs bared, the ice on its back blazing); the fox howls instead
    const leopard = a instanceof SnowLeopard;
    const wakeRoar = sm((e - 6.6) / 0.35) * (1 - sm((e - 8.0) / 0.5));
    c.roar = leopard ? Math.max(wakeRoar, howlK) : 0;
    if (leopard && e > 7.05 && this.threwAt < 0 && dbg?.e === undefined) {
      this.threwAt = e;
      this.throwIce();
      guardianBeat('ice', 'call');
    }
    if (e < 6) this.threwAt = -1;
    c.speed = speed;
    c.reveal = sm(e / 1.6) * (1 - sm((e - LEAVE - 0.6) / 1.4));
    c.leaving = leaving ? 1 : 0;
    c.fan = Math.max(0.15, awaken * 0.82, howlK, danceK * (0.75 + 0.25 * Math.sin(time * 2.4))) + burst * 0.1;
    c.glow = Math.max(1 - sm((e - 0.4) / 1.6) * 0.8, 0.3 + 0.55 * awaken + 0.6 * burst, 0.45 + 0.5 * open, 0.5 + 0.5 * howlK, 0.45 + 0.55 * this.flare);
    const k = Math.min(1, dt * 2.5);
    const wantBow = Math.max(closed * 0.8, bowK * 0.85, crouchK);
    c.bow += (wantBow - c.bow) * (dbg?.e !== undefined ? 1 : Math.max(k, crouchK > 0 ? Math.min(1, dt * 8) : 0));
    c.look = palm && this.handPoint && e > 8.4 ? this.tmp.copy(this.handPoint).add(new THREE.Vector3(0, 1.2, 0)) : e > 4.5 ? this.camera.position : null;
    if (!palm && cyc >= 0) {
      if (cyc < 4.2) {
        const sw = -1.0 + 2.0 * sm((cyc - 0.3) / 3.6);
        c.look = this.lookAt.set(this.pos.x + Math.sin(this.heading + sw) * 6, 1.4, this.pos.z + Math.cos(this.heading + sw) * 6);
      } else if (howlK > 0.05) c.look = leopard ? this.camera.position : this.lookAt.set(this.pos.x + Math.sin(this.heading) * 1.5, 9, this.pos.z + Math.cos(this.heading) * 1.5);
      else if ((pu >= 0 && pu < 1) || jt >= 0) c.look = null;
    }
    if (leaving) c.look = null;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    // frost under every paw
    for (const st of a.steps) {
      this.groundU.uPrints.value[this.printNext++ % PRINTS].set(st.x, st.z, time, 1);
    }
    // the awakening's frost wave, the crystals' answer and the flowers
    if (this.waveAt < 0 && e > 6.9) {
      this.waveAt = time;
      this.groundU.uWave.value.set(this.pos.x, this.pos.z, time, 1);
    }
    const wantGlow = 0.18 + 0.55 * awaken + 0.4 * burst + 0.3 * open + 0.5 * howlK + 0.6 * this.flare;
    this.crystalU.uGlow.value += (wantGlow - this.crystalU.uGlow.value) * Math.min(1, dt * 3);
    this.flowerU.uBloom.value = Math.max(0, (e - 6.8) / 3.5);

    if (dbg?.orbit !== undefined) {
      const dd = dbg.dist ?? 4.5;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * dd, h.y + (dbg.height ?? 0.1), h.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(h);
      } else {
        cam.position.set(this.pos.x + Math.sin(dbg.orbit) * dd, this.pos.y + (dbg.height ?? 1.3), this.pos.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(this.pos.x, this.pos.y + 1.1, this.pos.z);
      }
      cam.updateMatrixWorld();
    }
  }

  /** a volley of ice shards out of the snow leopard's roar, toward you */
  private throwIce() {
    const a = this.fox;
    if (!(a instanceof SnowLeopard) || !this.shards) return;
    const from = a.mouthPoint(new THREE.Vector3());
    const to = this.camera.position.clone().add(new THREE.Vector3(0, -0.3, 0));
    this.shards.throw(from, to, 16);
  }

  dispose(assets: AssetManager) {
    this.fox?.dispose();
    this.fox = null;
    this.shards?.dispose();
    this.shards = null;
    this.scene.environment = null;
    this.env?.dispose();
    this.env = null;
    disposeObject3D(this.scene);
    void assets;
  }
}
