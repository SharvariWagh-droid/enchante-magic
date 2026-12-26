/**
 * THE SUNKEN TEMPLE: the Water kingdom, painted in code.
 *
 *   - far:  deep water fading to blue-black; overhead the surface, a shimmering
 *           net of light with the sun burning through it; slow light rays;
 *   - mid:  the columns and broken arch of a drowned temple, kelp forests swaying;
 *   - near: rippled sand under moving caustic light, rocks, glowing anemones;
 *   - air:  rising bubbles and bioluminescent plankton.
 *
 * Choreography (NERATHYS): the water darkens and the plankton wake; a ring of
 * light opens in the sand; out of it the sea dragon rises, pearl scales catching
 * the caustics, fins glowing; she lifts her head and roars a column of bubbles
 * to the surface; then she stays as guardian, watching your hand. Your palm is
 * a light in the water: the caustics ripple out from where it points.
 */
import * as THREE from 'three';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import { guardianBeat, waterGuardian, type KingdomFrame } from '../../worldHost';
import { Pyrathos, dragonControl } from '../../creatures/eastern/Pyrathos';
import { frameCamera, GuardianClock, heightHit, NOISE_GLSL, skyDome, skyEnvironment, skyMaterial, sm } from '../elemental';
import { SerpentFlight, type FlightBeat, type FlightStage } from '../../creatures/eastern/flight';
import { motes } from '../shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAPITAL_H, columnBase, columnCapital, columnShaft, kelpGeometry, voussoirArch } from './temple';
import { boulderGeometry } from '../rocks';

/** the 3D water scene's emerge phase (the Guardian3DScene spec's emergeS) */
const EMERGE_S = 2.4;
const SURGE_S = 3.6;
const SCALE = 1.6;
/** how long her light takes to fade out of her as she leaves (s) */
const LEAVE_S = 2.2;
const AT = new THREE.Vector2(-0.6, -6.2);
const TRENCH_R = 2.6;
const WATER = new THREE.Color(0.012, 0.075, 0.105);

export function sandHeight(x: number, z: number) {
  const sides = Math.max(0, Math.abs(x) - 8) ** 1.25 * 0.12;
  const back = Math.max(0, -z - 15) * 0.05;
  const dunes = Math.sin(x * 0.35 + 1.2) * Math.cos(z * 0.28) * 0.25;
  const ripples = Math.sin(x * 2.1 + z * 0.9) * 0.025;
  return sides + back + dunes + ripples;
}

const SKY = /* glsl */ `
float h = d.y;
vec3 deep = vec3(0.004, 0.025, 0.05);
vec3 mid = vec3(0.02, 0.14, 0.21);
vec3 surf = vec3(0.32, 0.66, 0.78);
col = mix(deep, mid, smoothstep(-0.35, 0.12, h));
col = mix(col, surf, smoothstep(0.18, 0.9, h));
// the surface seen from below: a moving net of light
vec2 sp = d.xz / max(h, 0.06) * 1.4;
float w1 = eN(sp * 2.6 + vec2(uTime * 0.22, uTime * 0.1));
float w2 = eN(sp * 4.1 - vec2(uTime * 0.17, -uTime * 0.21) + 5.);
float net = pow(1. - abs(w1 - w2), 9.);
col += vec3(0.55, 0.9, 1.0) * net * smoothstep(0.35, 0.92, h) * (0.5 + 0.6 * uK);
// the sun burning through the surface
col += vec3(1.0, 0.95, 0.82) * pow(max(dot(d, normalize(vec3(0.25, 1., -0.35))), 0.), 28.) * 1.8;
// slow rays falling through the water
float az = atan(d.x, -d.z);
float rays = pow(eN(vec2(az * 13., uTime * 0.04)), 3.) * smoothstep(-0.15, 0.5, h) * (1. - smoothstep(0.55, 0.95, h));
col += vec3(0.2, 0.45, 0.55) * rays * (0.4 + 0.6 * uK);
`;

/** a tall ray of light falling through the water (additive, soft-edged, flickering) */
const RAY_FS = /* glsl */ `
uniform float uT; uniform float uK; uniform float uSeed;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main() {
  float side = pow(abs(dot(normalize(vN), normalize(vV))), 2.);
  float fall = smoothstep(0., 0.45, vUv.y) * smoothstep(1., 0.7, vUv.y);
  float flick = 0.55 + 0.45 * eN(vec2(vUv.x * 6. + uSeed, uT * 0.35 + uSeed));
  float a = side * fall * flick * 0.11 * uK;
  gl_FragColor = vec4(vec3(0.55, 0.85, 0.95) * a, a);
}`;

export class WaterKingdom implements Kingdom {
  readonly id = 'water' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  private sky = skyMaterial(SKY, { uK: { value: 0 } });
  /** the sun through the water: from above, a little behind */
  private key = new THREE.DirectionalLight(0xbfe8ff, 2.2);
  private hemi = new THREE.HemisphereLight(0x5fb8d8, 0x02101a, 0.55);
  private trenchLight = new THREE.PointLight(0x40d0ff, 0, 18, 1.4);
  private handLight = new THREE.PointLight(0x80e8ff, 0, 8, 1.6);
  private groundU = {
    uT: { value: 0 },
    uCaus: { value: 0.3 },
    uTrench: { value: new THREE.Vector4(AT.x, AT.y, TRENCH_R, 0) },
    uHand: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  private kelpU = { uT: { value: 0 } };
  private rayMats: THREE.ShaderMaterial[] = [];
  private bubbles: THREE.Points | null = null;
  private plankton: THREE.Points | null = null;
  private roar: THREE.Points | null = null;
  private flight!: SerpentFlight;
  private flownTo = -1;
  private flightStage: FlightStage | null = null;
  private aim = new THREE.Vector2(0, 0.15);
  private followK = 0;
  private tmp3 = new THREE.Vector3();
  /** her swim's stage, in her body space (SCALE times the world) */
  private stage() {
    if (this.flightStage) return this.flightStage;
    const g = sandHeight(AT.x, AT.y);
    const toBody = (x: number, y: number, z: number) => new THREE.Vector3((x - AT.x) / SCALE, (y - g) / SCALE, (z - AT.y) / SCALE);
    this.flightStage = {
      eye: toBody(0, 1.7, 2.8),
      from: new THREE.Vector3(0, 0, 0),
      centre: toBody(-0.3, 3.3, -7.2),
      rx: 4.6 / SCALE,
      rz: 2.6 / SCALE,
      ry: 0.8 / SCALE,
      speed: 3.3 / SCALE,
      rise: 4.0 / SCALE,
      near: 4.4 / SCALE,
    };
    this.flight = new SerpentFlight(this.flightStage);
    return this.flightStage;
  }
  private dragon: Pyrathos | null = null;
  private ctl = dragonControl();
  private clock = new GuardianClock();
  private pos = new THREE.Vector3();
  private surgeAt = -1;
  private wasIdle = true;
  private growK = 0;
  private yaw = 0;
  private handPoint: THREE.Vector3 | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private env: THREE.Texture | null = null;
  /** (inspection) `leave`: the moment (e, s) she is sent home, for a still frame of her departure */
  debug: { e?: number; orbit?: number; dist?: number; height?: number; head?: boolean; leave?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(WATER.clone(), 0.06);
    s.background = WATER.clone();
    this.camera.rotation.order = 'YXZ';
    const R = rng(83);
    const d = q.density;

    s.add(skyDome(this.sky));
    this.env = await skyEnvironment(assets, this.sky);
    s.environment = this.env;
    s.environmentIntensity = 0.6;
    s.add(this.hemi);
    this.key.position.set(3, 14, -2);
    this.key.target.position.set(AT.x, 0, AT.y);
    s.add(this.key, this.key.target);
    if (q.shadows) {
      this.key.castShadow = true;
      this.key.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const sc = this.key.shadow.camera;
      sc.left = -9;
      sc.right = 9;
      sc.top = 9;
      sc.bottom = -9;
      sc.near = 1;
      sc.far = 40;
      this.key.shadow.bias = -0.0006;
    }
    this.trenchLight.position.set(AT.x, 0.4, AT.y);
    s.add(this.trenchLight, this.handLight);

    // ---- the seabed: rippled sand under moving caustics; a ring of light where she rises
    const gGeo = new THREE.PlaneGeometry(80, 80, 200, 200);
    gGeo.rotateX(-Math.PI / 2);
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, sandHeight(gp.getX(i), gp.getZ(i)));
    gGeo.computeVertexNormals();
    const gMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.42, 0.4, 0.33), roughness: 0.95 });
    gMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uT; uniform float uCaus; uniform vec4 uTrench; uniform vec4 uHand;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
diffuseColor.rgb *= 0.75 + 0.45 * eFbm(vWp.xz * 0.7);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  // caustics: where two moving noises cross, light gathers in bright threads
  vec2 p = vWp.xz * 0.75;
  float a = eN(p * 1.9 + vec2(uT * 0.21, uT * 0.07));
  float b = eN(p * 2.4 - vec2(uT * 0.16, -uT * 0.19) + 7.);
  float c = pow(1. - abs(a - b), 14.);
  float a2 = eN(p * 3.7 + vec2(-uT * 0.25, uT * 0.12) + 3.);
  float c2 = pow(1. - abs(a2 - b), 16.);
  // your hand: rings of light spreading out from where it points
  float dh = length(vWp.xz - uHand.xy);
  float ring = (0.5 + 0.5 * sin(dh * 6. - uT * 5.)) * exp(-dh * 0.9) * uHand.w;
  float caus = (c + c2 * 0.6) * (uCaus + ring * 1.5);
  totalEmissiveRadiance += vec3(0.55, 0.9, 1.0) * caus * 0.55;
  // the trench of light she rises from
  float dr = length(vWp.xz - uTrench.xy);
  totalEmissiveRadiance += vec3(0.25, 0.85, 1.2) * exp(-pow((dr - uTrench.z) / 0.3, 2.)) * uTrench.w;
  totalEmissiveRadiance += vec3(0.05, 0.3, 0.45) * exp(-dr * 0.6) * uTrench.w;
}`,
        );
    };
    gMat.customProgramCacheKey = () => 'water-sand';
    const ground = new THREE.Mesh(gGeo, gMat);
    ground.receiveShadow = q.shadows;
    s.add(ground);

    // ---- the drowned temple: fluted columns (some broken), a fallen drum, an arch
    const stone = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.34, 0.4, 0.42), roughness: 0.88 });
    stone.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// weathered stone, green with sea-growth toward the top of each surface
float grow = smoothstep(0.45, 0.8, eFbm(vWp.xz * 1.3 + vWp.y * 0.8)) * smoothstep(-0.2, 0.6, vNormal.y);
diffuseColor.rgb *= 0.7 + 0.5 * eFbm(vWp.xy * 2.2 + vWp.z);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.3, 0.22), grow * 0.7);`,
        );
    };
    stone.customProgramCacheKey = () => 'water-stone';
    // whole shafts carry a capital; broken ones end in a splintered slant; every one
    // stands on a moulded base (the arch's two legs too)
    const one = new THREE.Vector3(1, 1, 1);
    const whole: THREE.Matrix4[] = [];
    const broken: THREE.Matrix4[] = [];
    const bases: THREE.Matrix4[] = [];
    const caps: THREE.Matrix4[] = [];
    const ringR = 7.5;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.85 + (i / 8) * Math.PI * 0.7 - Math.PI / 2;
      const x = AT.x + Math.cos(a) * ringR;
      const z = AT.y - 2.5 + Math.sin(a) * ringR * 0.6;
      if (i === 4) continue; // a gap: the way in
      const h = [5.5, 6.2, 2.4, 6.5, 0, 3.1, 6.4, 1.6, 5.8][i];
      const at = new THREE.Vector3(x, sandHeight(x, z) - 0.3, z);
      const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.06, R() * 6, (R() - 0.5) * 0.06));
      const foot = new THREE.Matrix4().compose(at, rot, one);
      (h >= 5 ? whole : broken).push(new THREE.Matrix4().compose(at, rot, new THREE.Vector3(1, h, 1)));
      bases.push(foot.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.14, 0)));
      if (h >= 5) caps.push(foot.clone().multiply(new THREE.Matrix4().makeTranslation(0, h, 0)));
    }
    // a fallen drum lying in the sand
    broken.push(new THREE.Matrix4().compose(new THREE.Vector3(3.6, sandHeight(3.6, -2.5) + 0.25, -2.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.6, Math.PI / 2)), new THREE.Vector3(1, 2.2, 1)));
    // the arch: wedge stones springing from the capitals of two columns
    const archX = AT.x + 0.4;
    const archZ = AT.y - 9;
    const legH = 4.5;
    let spring = -Infinity;
    for (const sx of [-1, 1]) {
      const x = archX + sx * 3.2;
      const at = new THREE.Vector3(x, sandHeight(x, archZ) - 0.3, archZ);
      const q0 = new THREE.Quaternion();
      const k = new THREE.Vector3(0.9, 0.9, 0.9);
      whole.push(new THREE.Matrix4().compose(at, q0, new THREE.Vector3(0.9, legH, 0.9)));
      const foot = new THREE.Matrix4().compose(at, q0, k);
      bases.push(foot.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.14, 0)));
      caps.push(new THREE.Matrix4().compose(new THREE.Vector3(x, at.y + legH, archZ), q0, k));
      spring = Math.max(spring, at.y + legH + CAPITAL_H * 0.9);
    }
    const shaftGeo = columnShaft(false);
    const brokenGeo = columnShaft(true, 3);
    const baseGeo = columnBase();
    const capGeo = columnCapital();
    for (const [geo, list] of [
      [shaftGeo, whole],
      [brokenGeo, broken],
      [baseGeo, bases],
      [capGeo, caps],
    ] as const) {
      const im = new THREE.InstancedMesh(geo, stone, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = q.shadows;
      im.receiveShadow = q.shadows;
      s.add(im);
    }
    const arch = new THREE.Mesh(voussoirArch(3.2, 0.7, 0.8, 13), stone);
    arch.position.set(archX, spring, archZ);
    arch.castShadow = q.shadows;
    arch.receiveShadow = q.shadows;
    s.add(arch);

    // ---- rocks
    const rockGeo = boulderGeometry(2);
    const rocks: THREE.Matrix4[] = [];
    for (let i = 0; i < Math.round(46 * Math.max(0.5, d)); i++) {
      const x = (R() - 0.5) * 26;
      const z = 1 - R() * 22;
      if (Math.hypot(x - AT.x, z - AT.y) < TRENCH_R + 1 || Math.abs(x) < 1.2) continue;
      const sc = 0.15 + R() ** 2 * 0.8;
      rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, sandHeight(x, z) - sc * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), new THREE.Vector3(sc, sc, sc)));
    }
    const rockMesh = new THREE.InstancedMesh(rockGeo, stone, rocks.length);
    rocks.forEach((m, i) => rockMesh.setMatrixAt(i, m));
    rockMesh.castShadow = q.shadows;
    rockMesh.receiveShadow = q.shadows;
    s.add(rockMesh);

    // ---- giant kelp: stems with leaf blades that float up from them, swaying in the
    // swell; olive at the holdfast, golden-green where the light comes through
    const kelpGeo = kelpGeometry();
    const kelpMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 1, 1), roughness: 0.55, side: THREE.DoubleSide });
    kelpMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.kelpU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;\nvarying float vH;\nvarying float vKU;\nvarying float vKV;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.45;
  float y = position.y;
  transformed.x += (sin(uT * 0.7 + ph + y * 1.6) * 0.18 + sin(uT * 1.3 + ph * 2. + y * 3.) * 0.05) * y * y;
  transformed.z += cos(uT * 0.55 + ph + y * 1.2) * 0.1 * y * y;
  vH = y;
  vKU = uv.x;
  vKV = fract(ph * 3.7);
}`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH;\nvarying float vKU;\nvarying float vKV;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float rib = 1. - smoothstep(0.0, 0.16, abs(vKU - 0.5));
  vec3 lo = vec3(0.045, 0.07, 0.02);
  vec3 hi = mix(vec3(0.19, 0.25, 0.05), vec3(0.24, 0.22, 0.05), vKV);
  diffuseColor.rgb = mix(lo, hi, smoothstep(0.0, 0.85, vH)) * (0.82 + 0.4 * rib);
}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.06, 0.11, 0.025) * smoothstep(0.15, 1., vH) * (0.7 + 0.3 * (1. - abs(vKU - 0.5) * 2.)) + vec3(0.1, 0.55, 0.45) * smoothstep(0.85, 1., vH) * 0.3;',
        );
    };
    kelpMat.customProgramCacheKey = () => 'water-kelp';
    const kelps: THREE.Matrix4[] = [];
    for (let i = 0; i < Math.round(170 * Math.max(0.5, d)); i++) {
      // in clumps at the sides and behind, leaving the middle open
      const side = R() < 0.5 ? -1 : 1;
      const x = side * (3 + R() * 9);
      const z = 1 - R() * 20;
      const h = 2.5 + R() * 5;
      kelps.push(new THREE.Matrix4().compose(new THREE.Vector3(x, sandHeight(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), new THREE.Vector3(1, h, 1)));
    }
    const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, kelps.length);
    kelps.forEach((m, i) => kelp.setMatrixAt(i, m));
    s.add(kelp);

    // ---- anemones and sea-flowers: soft glowing tufts in violet, rose and aqua
    // a sea-lily: six petals opening from a glowing heart on a short stem (one merged geometry)
    const parts: THREE.BufferGeometry[] = [];
    const stem = new THREE.CylinderGeometry(0.012, 0.018, 0.3, 5);
    stem.translate(0, 0.15, 0);
    parts.push(stem.toNonIndexed());
    for (let i = 0; i < 6; i++) {
      const petal = new THREE.SphereGeometry(1, 8, 5);
      petal.scale(0.045, 0.012, 0.13);
      petal.translate(0, 0, 0.11);
      petal.rotateX(-0.75 - (i % 2) * 0.25);
      petal.rotateY((i / 6) * Math.PI * 2 + (i % 2) * 0.3);
      petal.translate(0, 0.3, 0);
      parts.push(petal.toNonIndexed());
    }
    const heart = new THREE.SphereGeometry(0.03, 8, 6);
    heart.translate(0, 0.32, 0);
    parts.push(heart.toNonIndexed());
    const anGeo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }))!;
    for (const g of parts) g.dispose();
    anGeo.computeVertexNormals();
    const anMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, emissive: new THREE.Color(0.32, 0.2, 0.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const anCount = Math.round(90 * Math.max(0.5, d));
    const anem = new THREE.InstancedMesh(anGeo, anMat, anCount);
    const palette = [new THREE.Color(0.75, 0.45, 1.0), new THREE.Color(1.0, 0.5, 0.75), new THREE.Color(0.4, 0.95, 1.0)];
    const mm = new THREE.Matrix4();
    for (let i = 0; i < anCount; i++) {
      const a = R() * Math.PI * 2;
      const r = 3.2 + R() * 7;
      const x = AT.x + Math.cos(a) * r;
      const z = AT.y + Math.sin(a) * r * 0.8;
      const sc = 0.6 + R() * 1.2;
      mm.compose(new THREE.Vector3(x, sandHeight(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4)), new THREE.Vector3(sc, sc, sc));
      anem.setMatrixAt(i, mm);
      anem.setColorAt(i, palette[Math.floor(R() * 3)]);
    }
    s.add(anem);

    // ---- rays of light falling through the water
    const rayGeo = new THREE.CylinderGeometry(0.5, 1.8, 26, 20, 1, true);
    rayGeo.translate(0, 13, 0);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: RAY_FS,
        uniforms: { uT: this.groundU.uT, uK: { value: 0 }, uSeed: { value: i * 3.7 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      this.rayMats.push(m);
      const rm = new THREE.Mesh(rayGeo, m);
      rm.position.set(-9 + i * 3 + (R() - 0.5) * 2, -1, -6 - R() * 10);
      rm.rotation.set(-0.22, 0, 0.12 - R() * 0.1);
      rm.frustumCulled = false;
      s.add(rm);
    }

    // ---- the water itself: bubbles rising, plankton drifting
    this.bubbles = motes(Math.round(240 * Math.max(0.5, d)), new THREE.Vector3(0, 4, -7), new THREE.Vector3(11, 5, 10), new THREE.Color(0.7, 1.0, 1.1), 0.045, 0.55, 41);
    this.plankton = motes(Math.round(620 * Math.max(0.5, d)), new THREE.Vector3(0, 2.5, -5), new THREE.Vector3(10, 3, 10), new THREE.Color(0.35, 1.3, 1.5), 0.028, 0.03, 43);
    // her roar: a column of bubbles from her mouth up to the surface (kept near her)
    this.roar = motes(Math.round(380 * Math.max(0.6, d)), new THREE.Vector3(AT.x, 6, AT.y), new THREE.Vector3(0.9, 6, 0.9), new THREE.Color(0.85, 1.1, 1.2), 0.07, 2.4, 47);
    s.add(this.bubbles, this.plankton, this.roar);

    // ---- the sculpted eastern sea dragon (?seaserpent): by default NERATHYS is the Dragon
    // Egg's dragon, drawn on the WebGL layer over this world, and no dragon is built here
    if (waterGuardian() !== 'serpent') return;
    const dr = new Pyrathos('sea');
    await dr.build(q);
    dr.object.visible = false;
    dr.object.scale.setScalar(SCALE);
    s.add(dr.object);
    this.dragon = dr;
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const active = f.phase !== 'idle' && f.phase !== 'tease';
    if (f.phase === 'surge' && (this.surgeAt < 0 || this.wasIdle)) this.surgeAt = time;
    this.wasIdle = !active;
    const want = !active ? 0 : f.phase === 'surge' ? Math.min(1, (time - this.surgeAt) / (SURGE_S * 0.95)) : 1;
    this.growK = !active && f.k < 0.01 ? 0 : Math.max(this.growK, want);
    const g = sm(this.growK);
    // the water clears as the kingdom wakes
    (this.scene.fog as THREE.FogExp2).density = 0.2 + (0.05 - 0.2) * g;
    this.sky.uniforms.uTime.value = time;
    this.sky.uniforms.uK.value = g;
    this.groundU.uT.value = time;
    this.groundU.uCaus.value = 0.15 + 0.55 * g;
    this.kelpU.uT.value = time;
    for (const m of this.rayMats) m.uniforms.uK.value = g;
    for (const p of [this.bubbles, this.plankton, this.roar]) {
      if (!p) continue;
      (p.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    }
    if (this.bubbles) (this.bubbles.material as THREE.ShaderMaterial).uniforms.uK.value = 0.3 + 0.7 * g;
    if (this.plankton) (this.plankton.material as THREE.ShaderMaterial).uniforms.uK.value = 0.4 + 0.6 * g;

    const cam = this.camera;
    frameCamera(cam, aspect);
    const wantYaw = f.palm ? -(f.palm.x - 0.5) * 0.14 : 0;
    this.yaw += (wantYaw - this.yaw) * (1 - Math.exp(-dt * 1.2));
    // underwater the camera drifts gently in the swell
    const z = 5 - 2.2 * g;
    // low on the temple floor: you look up at her
    cam.position.set(Math.sin(time * 0.23) * 0.18, 1.25 + Math.sin(time * 0.41) * 0.07, z);
    // the lens follows her as she swims, leading toward her head (and tilts right up
    // to her when she rears to roar at the light: you look up at something enormous)
    const dr = this.dragon;
    let pitch = 0.04 + 0.06 * g;
    let yaw = this.yaw;
    if (dr && dr.object.visible && this.debug?.orbit === undefined) {
      const h = dr.headPoint(this.tmp);
      const m = dr.centrePoint(this.tmp3);
      const fx = m.x + (h.x - m.x) * 0.75 - cam.position.x;
      const fy = m.y + (h.y - m.y) * 0.75 - cam.position.y;
      const fz = m.z + (h.z - m.z) * 0.75 - cam.position.z;
      const ty = THREE.MathUtils.clamp(Math.atan2(-fx, -fz), -0.55, 0.55);
      const tp = THREE.MathUtils.clamp(Math.atan2(fy, Math.hypot(fx, fz)) - 0.05, 0.0, 0.85);
      const k = 1 - Math.exp(-dt * 1.2);
      this.aim.x += (ty - this.aim.x) * k;
      this.aim.y += (tp - this.aim.y) * k;
      this.followK += (1 - this.followK) * (1 - Math.exp(-dt * 0.8));
    } else this.followK += (0 - this.followK) * (1 - Math.exp(-dt * 2));
    pitch += (this.aim.y - pitch) * this.followK;
    yaw += (this.aim.x + this.yaw * 0.5 - yaw) * this.followK;
    cam.rotation.set(pitch + Math.sin(time * 0.31) * 0.01, yaw + Math.sin(time * 0.19) * 0.015, Math.sin(time * 0.27) * 0.012);
    cam.updateMatrixWorld();

    this.dragonStep(f, dt, time, active, g);

    if (f.palm) {
      this.ndc.set(f.palm.x * 2 - 1, -(f.palm.y * 2 - 1));
      this.ray.setFromCamera(this.ndc, cam);
      this.handPoint = heightHit(this.ray.ray, sandHeight, new THREE.Vector3());
      if (this.handPoint) {
        this.handLight.position.copy(this.handPoint).add(this.tmp.set(0, 0.6, 0));
        this.groundU.uHand.value.x = this.handPoint.x;
        this.groundU.uHand.value.y = this.handPoint.z;
      }
    } else this.handPoint = null;
    const hk = f.palm && this.handPoint && active ? 1 : 0;
    this.groundU.uHand.value.w += (hk * (f.palm?.open ? 1 : 0.6) - this.groundU.uHand.value.w) * Math.min(1, dt * 3);
    this.handLight.intensity += ((hk ? 9 : 0) - this.handLight.intensity) * Math.min(1, dt * 4);
  }

  /**
   * NERATHYS, timed from the start of the emerge phase (e, s):
   *   surge   the water darkens, the plankton wake, the caustics brighten
   *   0–1.2   a ring of light opens in the sand
   *   0.6–3.4 she rises out of it, head first, materialising
   *   2.4     her eyes light
   *   4.0–5.0 lifts her head toward the surface
   *   4.6–6.6 roars a column of bubbles up to the light
   *   7.0–    slow figure-eights through the temple, gliding in close to you
   *   after   her time is up: she rises away toward the light, gathering speed,
   *           fading as she goes (2.2 s)
   */
  private dragonStep(f: KingdomFrame, dt: number, time: number, active: boolean, g: number) {
    const a = this.dragon;
    const dbg = this.debug;
    const e = dbg?.e ?? this.clock.step(f.phase, f.pt, time, EMERGE_S);
    const ringK = !active ? 0 : e < 0 ? 0.2 * g : sm(e / 1.2) * (1 - 0.6 * sm((e - 8) / 3));
    this.groundU.uTrench.value.w = ringK;
    this.trenchLight.intensity = 10 * ringK;
    // (the Dragon Egg's NERATHYS roars at 8.8 s: the sea rises toward her then)
    const roarK = a ? (e > 4.6 && e < 6.6 ? sm((e - 4.6) / 0.3) * (1 - sm((e - 6.1) / 0.5)) : 0) : e > 8.5 && e < 10.6 ? sm((e - 8.5) / 0.3) * (1 - sm((e - 10.1) / 0.5)) : 0;
    if (this.roar) (this.roar.material as THREE.ShaderMaterial).uniforms.uK.value = roarK;
    if (!a) return;
    a.object.visible = active && e >= 0;
    if (!a.object.visible) return;

    // ---- NERATHYS swims: up out of the trench in a spiral, lifting her head to roar a
    // column of bubbles at the light, then slow figure-eights through the temple,
    // gliding in close every second lap to look at you
    this.pos.set(AT.x, sandHeight(AT.x, AT.y), AT.y);
    a.object.position.copy(this.pos);
    a.object.rotation.y = 0;
    const st = this.stage();
    const c = this.ctl;
    const palm = dbg ? null : f.palm;
    const near = e > 7 && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const fe = Math.max(0, e - 0.6);
    const steer = (beat: FlightBeat, de: number) => {
      c.flight = beat;
      c.eye = this.camera.position;
      // she materialises as she rises, and fades as she swims away
      c.reveal = sm((de + 0.6 - 0.4) / 3.0) * (1 - sm(this.flight.leftFor(de) / LEAVE_S));
      c.jaw = Math.max(beat.roar, beat.breath);
      c.leaving = this.flight.leftFor(de) < 0 ? 0 : 1;
    };
    const leaveAt = dbg?.leave !== undefined ? Math.max(0, dbg.leave - 0.6) : -1;
    if (dbg?.e !== undefined) {
      if (Math.abs(this.flownTo - fe) > 0.01) {
        this.flight = new SerpentFlight(st);
        for (let k = 0, n = Math.ceil(fe * 30); k <= n; k++) {
          if (leaveAt >= 0 && k / 30 >= leaveAt) this.flight.leave(k / 30);
          steer(this.flight.step(k / 30, 1 / 30), k / 30);
          c.glow = 0.6;
          a.update(1 / 30, time - (n - k) / 30, c);
        }
        this.flownTo = fe;
      }
    }
    const prevFe = this.flownTo;
    if (dbg?.e === undefined) {
      if (fe < this.flownTo - 0.5) this.flight = new SerpentFlight(st);
      this.flownTo = fe;
      // her time is up: she goes home, up toward the light
      if (f.phase === 'after') this.flight.leave(fe);
    }
    const beat = this.flight.step(fe, dbg?.e !== undefined ? 0 : dt);
    steer(beat, fe);
    // (Pip reacts: her roar at the light, her first lap, each time she glides in to you)
    if (dbg?.e === undefined && this.flight.leftFor(fe) < 0) {
      if (beat.roarStart) guardianBeat('water', fe < 7.2 ? 'breath' : 'swoop');
      if (prevFe < 9.5 && fe >= 9.5) guardianBeat('water', 'cruise');
    }
    const roar2 = Math.max(roarK, beat.breath, beat.roar * (e > 8 ? 0.8 : 0));
    if (this.roar) (this.roar.material as THREE.ShaderMaterial).uniforms.uK.value = roar2;
    c.glow = Math.max(sm((e - 2.4) / 1.6) * 0.7, 0.3) * (e < 2.2 ? sm(e / 2.2) : 1) + 0.3 * roar2 + 0.35 * open;
    c.rear = beat.rear;
    c.bow = 0;
    c.look = null;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    // the roar's bubble column rises from her mouth
    if (this.roar && a.mouth(this.tmp, this.tmp2)) {
      const u = (this.roar.material as THREE.ShaderMaterial).uniforms;
      (u.uCentre.value as THREE.Vector3).set(this.tmp.x, this.tmp.y + 6, this.tmp.z);
    }

    if (dbg?.orbit !== undefined) {
      const dd = dbg.dist ?? 8;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * dd, h.y + (dbg.height ?? 0.1), h.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(h);
      } else {
        cam.position.set(this.pos.x + Math.sin(dbg.orbit) * dd, this.pos.y + (dbg.height ?? 2), this.pos.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(this.pos.x, this.pos.y + 1.8, this.pos.z);
      }
      cam.updateMatrixWorld();
    }
  }

  dispose(assets: AssetManager) {
    this.dragon?.dispose();
    this.dragon = null;
    this.rayMats = [];
    this.bubbles = this.plankton = this.roar = null;
    this.scene.environment = null;
    this.env?.dispose();
    this.env = null;
    disposeObject3D(this.scene);
    void assets;
  }
}
