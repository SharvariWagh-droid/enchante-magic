/**
 * THE ETERNAL REALM: the Grand Finale's 3D world. The magician stands in its centre
 * (their own cut-out picture is laid over it by the show), on a ring of golden light,
 * and the guardians gather round them at different depths and heights:
 *
 *   KAELUM   high on a crag behind, on the right: the sky darkens, a strike hits the
 *            crag and it is there; it howls and the storm answers
 *   NIVARA   walks out of a frozen portal on the right, frost under every paw, ice
 *            crystals rising behind it; it roars a frost wave, and in the finale it
 *            leaps and circles round behind the magician
 *   AURELIA  golden roots run over the ground from the old trees on the left; she walks
 *            out of them toward the magician, her antlers light, flowers bloom where she
 *            stands, and in the finale she rears in a burst of light
 *
 * (PYRATHOS and NERATHYS fly over it all on the WebGL layer: see EternalAwakening.)
 *
 * The creatures are the very same ones as in Element Magic (Alicorn 'sylvan',
 * SnowLeopard, StormWolf), at the same scale as in their own kingdoms. No shadow
 * map (three creatures at once): each has a soft contact shadow instead.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import type { KingdomFrame } from '../../worldHost';
import { Alicorn, restControl } from '../../creatures/alicorn/Alicorn';
import { SnowLeopard, leopardControl } from '../../creatures/leopard/SnowLeopard';
import { StormWolf, wolfControl } from '../../creatures/wolf/StormWolf';
import { boulderGeometry } from '../rocks';
import { motes, pbrSet } from '../shared';
import { Bolt } from '../storm/lightning';
import { frameCamera, mistSheet, NOISE_GLSL, skyDome, skyEnvironment, skyMaterial, sm } from '../elemental';
import { FINALE, POWER_AFTER } from './finaleTimeline';

/** where the magician stands in the realm (the ring of light is round it) */
const USER = new THREE.Vector2(0, 2.4);
/** AURELIA: out of the trees on the left, to her place beside the magician */
const DEER_FROM = new THREE.Vector2(-7.6, -5.8);
const DEER_TO = new THREE.Vector2(-3.05, -0.4);
/** NIVARA: out of the frozen portal on the right */
const CAT_FROM = new THREE.Vector2(6.4, 2.2);
const CAT_TO = new THREE.Vector2(2.55, 1.15);
const CAT_SCALE = 2.0;
/** KAELUM's crag, behind on the right */
const CRAG = new THREE.Vector2(7.0, -7.4);
const WOLF_SCALE = 2.2;
const CRYSTALS_AT = new THREE.Vector2(6.4, -1.6);
const PRINTS = 10;
const HAZE = new THREE.Color(0.05, 0.035, 0.09);

const SKY = /* glsl */ `
float h = d.y;
// a violet night over the realm: deep indigo above, a band of magenta and gold at the horizon
col = mix(vec3(0.16, 0.08, 0.22), vec3(0.012, 0.008, 0.04), smoothstep(-0.02, 0.55, h));
col += vec3(0.45, 0.18, 0.32) * exp(-pow((h - 0.05) / 0.07, 2.)) * 0.35;
col += vec3(0.6, 0.42, 0.2) * exp(-pow((h - 0.0) / 0.035, 2.)) * 0.25;
col = mix(col, vec3(0.08, 0.05, 0.11), smoothstep(0.02, -0.12, h));
// each guardian's light on the horizon: forest gold on the left, ice on the right, storm behind
float az = atan(d.x, -d.z);
col += vec3(0.55, 0.42, 0.12) * exp(-pow((az + 0.75) / 0.35, 2.)) * exp(-pow(h / 0.12, 2.)) * uDeer;
col += vec3(0.2, 0.45, 0.8) * exp(-pow((az - 0.85) / 0.35, 2.)) * exp(-pow(h / 0.12, 2.)) * uIce;
col += vec3(0.3, 0.32, 0.7) * exp(-pow((az - 0.4) / 0.4, 2.)) * exp(-pow((h - 0.15) / 0.2, 2.)) * uStorm;
// stars
for (int L = 0; L < 2; L++) {
  float n = 140. + float(L) * 120.;
  vec2 sp = vec2(az * n / 3.14159, asin(clamp(h, -1., 1.)) * n / 3.14159);
  vec2 id = floor(sp);
  float hs = eH(id + float(L) * 17.);
  vec2 c = vec2(eH(id + 3.7), eH(id + 9.1)) * 0.6 + 0.2;
  float r = length(fract(sp) - c);
  float st = step(0.93, hs) * smoothstep(0.16, 0.0, r) * smoothstep(0.05, 0.3, h);
  col += vec3(0.9, 0.85, 1.15) * st * (0.55 + 0.45 * sin(uTime * (1.5 + hs * 2.) + hs * 40.)) * (1.1 - float(L) * 0.5) * (1. - uDark * 0.7);
}
// a slow aurora of every element's colour
float band = eFbm(vec2(az * 2.2 + uTime * 0.025, 0.5));
float curtain = smoothstep(0.2, 0.34, h - band * 0.12) * smoothstep(0.78, 0.42, h - band * 0.1);
float rays = 0.55 + 0.45 * eN(vec2(az * 40. + uTime * 0.3, h * 2.));
float aur = curtain * rays * smoothstep(0.35, 0.65, eFbm(vec2(az * 1.3 - uTime * 0.02, 3.1)));
vec3 ac = mix(vec3(0.9, 0.55, 0.2), vec3(0.2, 0.8, 0.9), 0.5 + 0.5 * sin(az * 1.7 + uTime * 0.05));
ac = mix(ac, vec3(0.6, 0.35, 1.0), smoothstep(0.35, 0.65, h));
col += ac * aur * 0.42 * uAurora;
// storm clouds rolling in behind (KAELUM), lit from inside by its lightning
float cl = smoothstep(0.45, 0.75, eFbm(vec2(az * 1.6 + uTime * 0.04, h * 3. - uTime * 0.02))) * smoothstep(0.02, 0.2, h) * smoothstep(0.75, 0.3, h);
col = mix(col, vec3(0.05, 0.05, 0.09), cl * uDark * 0.8);
col += vec3(0.55, 0.6, 1.2) * cl * uFlash * 1.4;
col *= 1. - uDark * 0.35;
`;

const GROUND_COMMON = /* glsl */ `
uniform float uT;
uniform vec2 uUser;
uniform float uCircle;
uniform vec4 uRoots;
uniform vec4 uFrost;
uniform float uUnite;
uniform vec4 uPrints[${PRINTS}];
varying vec3 vWp;
${NOISE_GLSL}
float frostAt(vec2 p, float age, float r) {
  float grow = 1. - exp(-age * 2.2);
  float d = length(p) / (r * grow + 0.001);
  float n = eN(p * 12.) * 0.6 + eN(p * 26.) * 0.4;
  float line = 1. - smoothstep(0.02, 0.09, abs(n - 0.5));
  return line * smoothstep(1.0, 0.55, d);
}`;

const GROUND_EMISSIVE = /* glsl */ `
{
  vec2 q = vWp.xz;
  // the ring of light under the magician, turning slowly
  float r = length(q - uUser);
  float a = atan(q.y - uUser.y, q.x - uUser.x);
  float ring = exp(-pow((r - 1.6) / 0.04, 2.)) + 0.7 * exp(-pow((r - 1.32) / 0.025, 2.)) + 0.45 * exp(-pow((r - 0.62) / 0.02, 2.));
  float runes = step(0.55, eN(vec2(floor((a + uT * 0.06) * 18.), 3.))) * smoothstep(1.36, 1.39, r) * smoothstep(1.56, 1.53, r)
              * step(0.25, fract((a + uT * 0.06) * 18. / 6.2832 * 6.2832));
  float spokes = exp(-pow(sin(a * 4. - uT * 0.25) * r / 0.025, 2.)) * smoothstep(1.32, 0.66, r) * 0.6;
  float pulse = 0.85 + 0.15 * sin(uT * 1.7);
  totalEmissiveRadiance += vec3(1.0, 0.72, 0.32) * (ring + runes * 0.6 + spokes) * uCircle * 1.5 * pulse;
  totalEmissiveRadiance += vec3(0.55, 0.3, 0.9) * exp(-r * 1.1) * uCircle * 0.35;

  // AURELIA's golden roots, branching out from the trees toward the magician
  float age = uT - uRoots.z;
  if (age > 0. && uRoots.w > 0.) {
    float d = length(q - uRoots.xy);
    float grow = smoothstep(age * 3.6, age * 3.6 - 2.5, d);
    float v1 = abs(eN(q * 1.15 + 7.) - 0.5);
    float v2 = abs(eN(q * 2.9 - 3.) - 0.5);
    float vein = max(1. - smoothstep(0.0, 0.028, v1), 0.55 * (1. - smoothstep(0.0, 0.018, v2)));
    float flow = 0.65 + 0.35 * sin(uT * 3. - d * 2.2);
    totalEmissiveRadiance += vec3(1.0, 0.7, 0.22) * vein * grow * flow * uRoots.w * 1.3 * smoothstep(16., 6., d);
  }
  // NIVARA's frost: a frozen ring where it walks out, a wave when it roars, frost under its paws
  float frost = 0.;
  float fa = uT - uFrost.z;
  if (fa > 0. && uFrost.w > 0.) {
    float d = length(q - uFrost.xy);
    float rr = fa * 3.4;
    // the wave runs out and fades; the frozen crackle stays near NIVARA (coarse enough
    // not to shimmer into specks across the far floor)
    frost = max(frost, exp(-pow((d - rr) / 0.5, 2.)) * (1. - smoothstep(2., 4.5, fa)));
    float n = eN(q * 6.) * 0.6 + eN(q * 14.) * 0.4;
    float near = smoothstep(min(rr, 3.2), min(rr, 3.2) - 1.6, d);
    frost = max(frost, near * (1. - smoothstep(0.03, 0.1, abs(n - 0.5))) * 0.8 * (1. - smoothstep(6., 13., fa)));
  }
  for (int i = 0; i < ${PRINTS}; i++) {
    vec4 pr = uPrints[i];
    float pa = uT - pr.z;
    if (pa < 0. || pa > 12.) continue;
    frost = max(frost, frostAt(q - pr.xy, pa, 0.5 * pr.w) * (1. - smoothstep(8., 12., pa)));
  }
  totalEmissiveRadiance += vec3(0.35, 0.7, 1.3) * frost * 0.9;
  // all five as one: a ring of white-gold light runs out from the magician
  float ua = uT - uUnite;
  if (ua > 0. && ua < 4.) {
    float ur = ua * 7.;
    totalEmissiveRadiance += vec3(1.2, 1.0, 0.8) * exp(-pow((r - ur) / 0.6, 2.)) * (1. - ua / 4.) * 1.6;
  }
}`;

/** a little five-petalled flower (petals, centre), y up, ~0.16 m across */
function flowerGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new THREE.SphereGeometry(1, 8, 5);
    p.scale(0.045, 0.012, 0.028);
    p.translate(0.045, 0, 0);
    p.rotateZ(0.35);
    p.rotateY((i / 5) * Math.PI * 2);
    p.translate(0, 0.07, 0);
    parts.push(p);
  }
  const c = new THREE.SphereGeometry(0.02, 8, 6);
  c.translate(0, 0.08, 0);
  parts.push(c);
  const stem = new THREE.CylinderGeometry(0.004, 0.005, 0.07, 4);
  stem.translate(0, 0.035, 0);
  parts.push(stem);
  for (const p of parts) {
    p.deleteAttribute('uv');
  }
  const col: number[] = [];
  parts.forEach((p, i) => {
    const n = p.attributes.position.count;
    const rgb = i < 5 ? [1, 1, 1] : i === 5 ? [1.0, 0.75, 0.2] : [0.18, 0.4, 0.12];
    for (let k = 0; k < n; k++) col.push(rgb[0], rgb[1], rgb[2]);
  });
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** a soft round contact shadow */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FinaleKingdom implements Kingdom {
  readonly id = 'finale' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 400);
  private sky = skyMaterial(SKY, {
    uAurora: { value: 0 },
    uDeer: { value: 0 },
    uIce: { value: 0 },
    uStorm: { value: 0 },
    uDark: { value: 0 },
    uFlash: { value: 0 },
  });
  private env: THREE.Texture | null = null;
  private urls: string[] = [];
  private hemi = new THREE.HemisphereLight(0x9a88cc, 0x1a1326, 0.4);
  /** a soft moon from in front, so faces and coats read */
  private key = new THREE.DirectionalLight(0xe2dcff, 1.5);
  /** a cool rim from behind that lifts every silhouette off the night */
  private rim = new THREE.DirectionalLight(0x9fb4ff, 1.25);
  // (few lights on purpose: Direct3D compiles every lit shader with one unrolled loop per
  // light, and three fur guardians share this realm. AURELIA's and NIVARA's own glow is
  // in their materials; PYRATHOS's warmth from above tints the sky light instead)
  private stormLight = new THREE.PointLight(0xa8b4ff, 0, 12, 1.4);
  private readonly hemiSky = new THREE.Color(0x9a88cc);
  private readonly fireSky = new THREE.Color(0xffa060);
  private groundU = {
    uT: { value: 0 },
    uUser: { value: USER.clone() },
    uCircle: { value: 0 },
    uRoots: { value: new THREE.Vector4(DEER_FROM.x, DEER_FROM.y, -100, 0) },
    uFrost: { value: new THREE.Vector4(CAT_FROM.x, CAT_FROM.y, -100, 0) },
    uUnite: { value: -100 },
    uPrints: { value: Array.from({ length: PRINTS }, () => new THREE.Vector4(0, 0, -100, 0)) },
  };
  private printNext = 0;
  private crystalU = { uGrow: { value: 0 }, uGlow: { value: 0.2 } };
  private trunkU = { uGrow: { value: 0 } };
  private flowers: THREE.InstancedMesh | null = null;
  private flowerU = { uT: { value: 0 } };
  private flowerNext = 0;
  private bolts: Bolt[] = [];
  private arcs: Bolt[] = [];
  private pollen: THREE.Points | null = null;
  private snow: THREE.Points | null = null;
  private mists: THREE.Mesh[] = [];
  private shadows: THREE.Mesh[] = [];
  private deer: Alicorn | null = null;
  private cat: SnowLeopard | null = null;
  private wolf: StormWolf | null = null;
  private dctl = restControl();
  private cctl = leopardControl();
  private wctl = wolfControl();
  private perch = new THREE.Vector3(CRAG.x, 2, CRAG.y);
  private deerPos = new THREE.Vector3();
  private catPos = new THREE.Vector3();
  private deerHeading = 0;
  private catHeading = 0;
  private lastS = -1;
  private flash = 0;
  private nextArc = 0;
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  /** inspection (?debug): pin the finale's clock at `s` */
  debug: { s?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(HAZE.clone(), 0.035);
    s.background = HAZE.clone();
    this.camera.rotation.order = 'YXZ';
    const R = rng(51);
    const d = q.density;
    // (shadow-free creatures, three at once: each stands smaller in the picture than in
    // its own kingdom, so the cat and the wolf are meshed one step coarser, and the deer,
    // whose coat needs the middle step, carries a little less hair)
    const cq: KingdomQuality = { ...q, shadows: false, density: q.density * 0.75 };
    const coarse: KingdomQuality = { ...cq, tier: Math.max(0, q.tier - 1) };

    // ---- sky and its light
    this.sky.uniforms.uAurora.value = 1;
    s.add(skyDome(this.sky));
    this.env = await skyEnvironment(assets, this.sky);
    this.sky.uniforms.uAurora.value = 0;
    s.environment = this.env;
    s.environmentIntensity = 0.6;
    s.add(this.hemi);
    this.key.position.set(-3, 6, 9);
    this.key.target.position.set(0, 0.8, 0);
    this.rim.position.set(2, 5, -12);
    this.rim.target.position.set(0, 0.8, 0);
    s.add(this.key, this.key.target, this.rim, this.rim.target);
    this.stormLight.position.set(CRAG.x - 1, 4.5, CRAG.y + 2.5);
    s.add(this.stormLight);

    // ---- the ground: dark stone and moss, the ring of light, roots and frost
    const gGeo = new THREE.PlaneGeometry(140, 140, 60, 60);
    gGeo.rotateX(-Math.PI / 2);
    gGeo.translate(0, 0, -30);
    const gMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.11, 0.09, 0.14), roughness: 0.82, metalness: 0 });
    gMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${GROUND_COMMON}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float mossN = eFbm(vWp.xz * 0.35);
diffuseColor.rgb *= 0.75 + 0.5 * mossN;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.11, 0.06), smoothstep(0.55, 0.75, mossN) * 0.6);`,
        )
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GROUND_EMISSIVE}`);
    };
    gMat.customProgramCacheKey = () => 'finale-ground';
    s.add(new THREE.Mesh(gGeo, gMat));

    // ---- AURELIA's ancient trees on the left (the forest's own bark)
    const bark = await pbrSet(assets, '/worlds/nature/pine_bark', new THREE.Vector2(2, 10));
    this.urls.push(...bark.urls);
    const tGeo = new THREE.CylinderGeometry(0.42, 0.62, 30, 16, 12, true);
    tGeo.translate(0, 15, 0);
    const tMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughnessMap: bark.arm, aoMap: bark.arm, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4) });
    tMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.trunkU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y *= max(0.001, uGrow);');
    };
    tMat.customProgramCacheKey = () => 'finale-trunk';
    const trunkSpots: [number, number, number][] = [
      [-6.2, -4.2, 1.25],
      [-9.0, -7.5, 1.4],
      [-5.0, -9.5, 1.0],
      [-11.5, -3.0, 1.5],
      [-8.2, -13.0, 1.2],
      [-3.4, -14.5, 0.9],
    ];
    const trunks = new THREE.InstancedMesh(tGeo, tMat, trunkSpots.length);
    const m4 = new THREE.Matrix4();
    trunkSpots.forEach(([x, z, sc], i) => {
      m4.compose(new THREE.Vector3(x, -0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.05, R() * 6.28, (R() - 0.5) * 0.05)), new THREE.Vector3(sc, 1, sc));
      trunks.setMatrixAt(i, m4);
    });
    trunks.frustumCulled = false;
    s.add(trunks);

    // ---- KAELUM's crag behind on the right
    const rockMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.16, 0.15, 0.2), roughness: 0.9 });
    const crag = new THREE.Group();
    for (const [x, y, z, sx, sy, sz, seed] of [
      [0, 0.5, 0, 2.6, 2.6, 2.3, 3],
      [-1.9, 0.1, 0.8, 1.5, 1.2, 1.4, 5],
      [1.6, 0.0, -0.6, 1.8, 1.6, 1.6, 8],
    ] as const) {
      const m = new THREE.Mesh(boulderGeometry(seed, 0.72), rockMat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      crag.add(m);
    }
    crag.position.set(CRAG.x, 0, CRAG.y);
    s.add(crag);
    crag.updateMatrixWorld(true);
    // KAELUM stands on its top
    const ray = new THREE.Raycaster(new THREE.Vector3(CRAG.x, 20, CRAG.y + 0.2), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(crag, true)[0];
    this.perch.set(CRAG.x, hit ? hit.point.y - 0.03 : 2.2, CRAG.y + 0.2);

    // ---- NIVARA's crystals, rising out of the ground behind it
    const prism = (() => {
      const body = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
      body.translate(0, 0.5, 0);
      const tip = new THREE.ConeGeometry(1, 0.6, 6, 1, true);
      tip.translate(0, 1.3, 0);
      const g = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()])!;
      body.dispose();
      tip.dispose();
      g.computeVertexNormals();
      return g;
    })();
    const cMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.6, 0.78, 0.95), roughness: 0.18, metalness: 0.05, emissive: new THREE.Color(0.2, 0.5, 1.0), emissiveIntensity: 0.4, transparent: true, opacity: 0.92, flatShading: true });
    cMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.crystalU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y *= max(0.001, uGrow);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.4 + 2.2 * uGlow;');
    };
    cMat.customProgramCacheKey = () => 'finale-crystal';
    const cn = 9;
    const crystals = new THREE.InstancedMesh(prism, cMat, cn);
    for (let i = 0; i < cn; i++) {
      const a = R() * Math.PI * 2;
      const r = 0.3 + R() * 1.6;
      const h = 1.2 + R() * 2.6 * (1 - r / 2.2);
      const w = 0.12 + R() * 0.2;
      m4.compose(
        new THREE.Vector3(CRYSTALS_AT.x + Math.cos(a) * r, -0.05, CRYSTALS_AT.y + Math.sin(a) * r * 0.7),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.5)),
        new THREE.Vector3(w, h, w),
      );
      crystals.setMatrixAt(i, m4);
    }
    crystals.frustumCulled = false;
    s.add(crystals);

    // ---- flowers that bloom round AURELIA (a pool, each born when asked)
    const fGeo = flowerGeometry();
    const fn = 110;
    const delays = new Float32Array(fn).fill(1e9);
    fGeo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));
    const fMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new THREE.Color(0.35, 0.28, 0.12), emissiveIntensity: 0.6 });
    fMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.flowerU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;\nattribute float aDelay;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat bl = clamp((uT - aDelay) / 0.8, 0., 1.);\ntransformed *= bl * bl * (3. - 2. * bl);');
    };
    fMat.customProgramCacheKey = () => 'finale-flower';
    const flowers = new THREE.InstancedMesh(fGeo, fMat, fn);
    const pal = [new THREE.Color(1, 0.95, 0.85), new THREE.Color(1, 0.75, 0.82), new THREE.Color(1, 0.86, 0.4), new THREE.Color(0.8, 0.7, 1)];
    for (let i = 0; i < fn; i++) {
      m4.makeTranslation(0, -10, 0);
      flowers.setMatrixAt(i, m4);
      flowers.setColorAt(i, pal[i % pal.length]);
    }
    flowers.frustumCulled = false;
    s.add(flowers);
    this.flowers = flowers;

    // ---- the storm's lightning (sky strikes, and arcs crawling over KAELUM)
    for (let i = 0; i < 4; i++) {
      const b = new Bolt(new THREE.Color(0.55, 0.55, 1.2));
      this.bolts.push(b);
      s.add(b.mesh);
    }
    for (let i = 0; i < 3; i++) {
      const b = new Bolt(new THREE.Color(0.45, 0.62, 1.3));
      this.arcs.push(b);
      s.add(b.mesh);
    }

    // ---- air: golden pollen on the left, snow on the right, a low violet mist
    this.pollen = motes(Math.round(260 * d), new THREE.Vector3(-4, 1.6, -2), new THREE.Vector3(3.5, 1.6, 4), new THREE.Color(1.5, 1.15, 0.5), 0.05, 0.04, 7);
    this.snow = motes(Math.round(320 * d), new THREE.Vector3(4, 2.5, -1), new THREE.Vector3(4, 2.5, 5), new THREE.Color(1.1, 1.25, 1.5), 0.045, -0.12, 13);
    s.add(this.pollen, this.snow);
    for (const [y, z, w, dd] of [
      [0.25, -4, 40, 20],
      [0.9, -16, 70, 24],
    ] as const) {
      const m = mistSheet(w, dd, y, z, new THREE.Color(0.2, 0.14, 0.3));
      this.mists.push(m);
      s.add(m);
    }

    // ---- contact shadows
    const shTex = shadowTexture();
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, fog: false }));
      p.rotation.x = -Math.PI / 2;
      p.renderOrder = 2;
      p.visible = false;
      this.shadows.push(p);
      s.add(p);
    }

    // ---- the three guardians (the very same as in Element Magic)
    const deer = new Alicorn('sylvan');
    const cat = new SnowLeopard();
    const wolf = new StormWolf();
    await Promise.all([deer.build(cq), cat.build(coarse), wolf.build(coarse)]);
    // (each guardian carries a glow light for its own kingdom; here, three more lights would
    // be compiled into every lit shader of the realm, so they are taken off: their glow stays
    // in their materials, and the key, rim and storm lights light them)
    for (const o of [deer.object, cat.object, wolf.object]) {
      const own: THREE.Object3D[] = [];
      o.traverse((x) => {
        if ((x as THREE.Light).isLight) own.push(x);
        // three.js sorts what it draws by each mesh's bounding sphere, and a skinned mesh works
        // its sphere out on the frame it is first drawn: every vertex through its bones, on the
        // main thread, for each layer of its fur again (a tenth of a second, just as each
        // guardian arrived). Each takes its body's resting sphere now, while the realm loads;
        // none is culled by it (every guardian here stays in view)
        const m = x as THREE.SkinnedMesh;
        if (m.isSkinnedMesh) {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          m.boundingSphere ??= m.geometry.boundingSphere!.clone();
          m.frustumCulled = false;
        }
      });
      for (const l of own) l.removeFromParent();
    }
    for (const o of [deer.object, cat.object, wolf.object]) {
      o.visible = false;
      s.add(o);
    }
    if (deer.particles) s.add(deer.particles);
    if (cat.trail) s.add(cat.trail.points);
    cat.object.scale.setScalar(CAT_SCALE);
    wolf.object.scale.setScalar(WOLF_SCALE);
    this.deer = deer;
    this.cat = cat;
    this.wolf = wolf;
  }

  /** a flower born at (x, z) at `time` */
  private bloomAt(x: number, z: number, time: number) {
    const f = this.flowers;
    if (!f) return;
    const i = this.flowerNext++ % f.count;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28), new THREE.Vector3().setScalar(0.9 + Math.random() * 0.9));
    f.setMatrixAt(i, m);
    f.instanceMatrix.needsUpdate = true;
    const a = f.geometry.attributes.aDelay as THREE.InstancedBufferAttribute;
    (a.array as Float32Array)[i] = time;
    a.needsUpdate = true;
  }
  private bloomRing(x: number, z: number, n: number, r0: number, r1: number, time: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const r = r0 + Math.random() * (r1 - r0);
      this.bloomAt(x + Math.cos(a) * r, z + Math.sin(a) * r, time + i * 0.025);
    }
  }

  private strike(to: THREE.Vector3, time: number, width = 0.1, life = 0.7) {
    const b = this.bolts.find((x) => x.k < 0.02) ?? this.bolts[0];
    b.strike(this.tmp2.set(to.x + (Math.random() - 0.5) * 6, 26, to.z - 8), to, width, time, life, 6);
    this.flash = 1;
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const on = f.phase !== 'idle';
    const s = this.debug?.s ?? (on ? f.pt : -1);
    const crossed = (at: number) => this.lastS >= 0 && this.lastS < at && s >= at;
    const ink = sm(s / FINALE.realmIn) * (1 - sm((s - (FINALE.end - 2.2)) / 2.2));
    const sk = this.sky.uniforms;
    sk.uTime.value = time;
    this.groundU.uT.value = this.flowerU.uT.value = time;

    // ---- the camera: eye height, looking out over the ring at the guardians;
    // a person far from the webcam (small in the picture) sees the realm a little wider
    const cam = this.camera;
    frameCamera(cam, aspect, 46);
    const far = f.subject ? THREE.MathUtils.clamp((0.62 - f.subject.h) * 2.2, -0.4, 0.8) : 0;
    cam.position.set(Math.sin(time * 0.13) * 0.1, 1.55 + Math.sin(time * 0.37) * 0.03, 8.2 + far * 1.6);
    cam.lookAt(0, 1.35, -1.2);
    cam.updateMatrixWorld();

    // ---- where the guardians look: at the magician, following them as they lean
    const sx = f.subject ? (f.subject.lean ?? 0) : 0;
    this.look.set(USER.x + sx * 1.6, 1.65, USER.y + 0.4);

    // ---- the realm's light, by who is here
    const kIn = sm((s - FINALE.kaelum) / 1.2);
    const nIn = sm((s - FINALE.nivara) / 1.4);
    const aIn = sm((s - FINALE.aurelia) / 1.4);
    const pIn = sm((s - FINALE.pyrathos) / 1.5);
    // (they bow at the farewell and stay, bowing, under the title; then they are gone)
    const fade = 1 - sm((s - (FINALE.end - 3.4)) / 2.6);
    sk.uAurora.value = ink * (0.35 + 0.65 * sm((s - FINALE.unite) / 1.5)) * fade + 0.2 * ink;
    sk.uDeer.value = aIn * fade;
    sk.uIce.value = nIn * fade;
    sk.uStorm.value = kIn * fade;
    sk.uDark.value = sm((s - FINALE.kaelum + 1.2) / 1.2) * (1 - sm((s - FINALE.kaelum - 3) / 2)) * 0.9;
    this.flash *= Math.exp(-dt * 7);
    sk.uFlash.value = this.flash;
    this.groundU.uCircle.value = ink * (0.6 + 0.4 * sm((s - FINALE.unite) / 1.0)) * (1 - sm((s - FINALE.end + 2) / 1.5));
    // PYRATHOS's warm light from the sky above (strongest as it pours out its fire)
    const fire = Math.min(1, pIn * fade * (1 + 0.6 * Math.exp(-(((s - FINALE.unite - 0.6) / 0.8) ** 2))));
    this.hemi.color.copy(this.hemiSky).lerp(this.fireSky, 0.55 * fire);
    this.hemi.intensity = 0.4 + 0.45 * fire;
    this.stormLight.intensity = 6 * kIn * fade + 60 * this.flash;
    if (crossed(FINALE.unite)) this.groundU.uUnite.value = time;

    for (const p of [this.pollen, this.snow]) {
      if (!p) continue;
      const u = (p.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = (p === this.pollen ? aIn : nIn) * fade;
    }
    for (const m of this.mists) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = ink;
    }
    for (const b of [...this.bolts, ...this.arcs]) b.update(time, cam);

    this.kaelumStep(s, dt, time, crossed, fade);
    this.nivaraStep(s, dt, time, crossed, fade);
    this.aureliaStep(s, dt, time, crossed, fade);
    this.lastS = s;
  }

  /** KAELUM: the strike on the crag, the howl, the storm under its command */
  private kaelumStep(s: number, dt: number, time: number, crossed: (at: number) => boolean, fade: number) {
    const a = this.wolf;
    if (!a) return;
    const e = s - FINALE.kaelum;
    const live = this.debug?.s === undefined;
    a.object.visible = e >= 0 && fade > 0.01;
    this.shadows[2].visible = false;
    if (!a.object.visible) return;
    a.object.position.copy(this.perch);
    const toYou = Math.atan2(this.look.x - this.perch.x, this.look.z - this.perch.z);
    a.object.rotation.set(0, toYou + 0.42, 0);
    if (live && crossed(FINALE.kaelum)) this.strike(this.tmp.copy(this.perch).add(new THREE.Vector3(0, 1.2, 0)), time, 0.14, 0.8);
    const power = FINALE.kaelum + POWER_AFTER.kaelum;
    if (live) {
      for (const [at, dx, dz] of [
        [power + 0.1, -3, 2],
        [power + 0.6, 2.5, 1],
        [power + 1.2, -1.5, 4],
        [FINALE.unite, -4, 3],
        [FINALE.unite + 0.35, 3, 2.5],
        [FINALE.unite + 0.8, 0.5, 4.5],
      ] as const)
        if (crossed(at)) this.strike(this.tmp.set(this.perch.x + dx, 0, this.perch.z + dz), time, 0.1, 0.7);
    }
    const c = this.wctl;
    const howl = sm((e - POWER_AFTER.kaelum + 0.5) / 0.6) * (1 - sm((e - POWER_AFTER.kaelum - 2.2) / 0.7));
    const ue = s - FINALE.unite;
    const uniteHowl = sm((ue + 0.3) / 0.5) * (1 - sm((ue - 2.2) / 0.6));
    const snarl = sm((e - 1.0) / 0.4) * (1 - sm((e - 2.0) / 0.5));
    c.reveal = sm(e / 1.4) * fade;
    c.crouch = (1 - sm((e - 0.6) / 1.2)) * 0.9;
    c.snarl = snarl;
    c.howl = Math.max(howl, uniteHowl);
    c.stamp = 0;
    c.surge = Math.max(howl, uniteHowl, Math.exp(-(((e - 0.3) / 0.5) ** 2)));
    c.glow = Math.max(sm((e - 0.8) / 1.2) * 0.6, 0.55 + 0.45 * Math.max(howl, uniteHowl));
    c.look = this.look;
    a.update(this.debug?.s !== undefined ? 1 / 30 : dt, time, c);
    // lightning crawling over it
    if (live && time > this.nextArc && c.glow > 0.3) {
      this.nextArc = time + 0.08 + Math.random() * (0.45 - c.glow * 0.25);
      const b = this.arcs.find((x) => x.k === 0) ?? this.arcs[0];
      b.strike(a.legPoint(Math.floor(Math.random() * 4), 0.95, new THREE.Vector3()), a.skinPoint(new THREE.Vector3(), 0.08), 0.012, time, 0.2, 2);
    }
  }

  /** NIVARA: out of the frozen portal, the frost wave, the leap and the circle behind you */
  private nivaraStep(s: number, dt: number, time: number, crossed: (at: number) => boolean, fade: number) {
    const a = this.cat;
    if (!a) return;
    const e = s - FINALE.nivara;
    a.object.visible = e >= 0 && fade > 0.01;
    this.shadows[1].visible = a.object.visible;
    this.crystalU.uGrow.value = sm((e - 0.2) / 2.2) * (1 - sm((s - FINALE.end + 2.5) / 2));
    if (!a.object.visible) return;
    const live = this.debug?.s === undefined;
    if (live && crossed(FINALE.nivara)) this.groundU.uFrost.value.set(CAT_FROM.x, CAT_FROM.y, time, 1);
    const c = this.cctl;
    // the walk in
    const w = sm((e - 0.4) / 2.6);
    const pos = new THREE.Vector2().lerpVectors(CAT_FROM, CAT_TO, w);
    let speed = e > 0.4 && e < 3.0 ? (CAT_TO.distanceTo(CAT_FROM) / 2.6 / CAT_SCALE) * 6 * w * (1 - w) : 0;
    let heading = Math.atan2(CAT_TO.x - CAT_FROM.x, CAT_TO.y - CAT_FROM.y);
    // the finale: a leap, then a circle round behind the magician and back to its place
    const ue = s - FINALE.unite;
    const leap = ue >= 0 && ue < 0.9 ? ue / 0.9 : -1;
    const loopU = ue >= 1.0 && ue < 5.6 ? (ue - 1.0) / 4.6 : -1;
    const R0 = Math.hypot(CAT_TO.x - USER.x, CAT_TO.y - (USER.y - 1.2));
    const th0 = Math.atan2(CAT_TO.x - USER.x, CAT_TO.y - (USER.y - 1.2));
    const around = (u: number, out: THREE.Vector2) => {
      // out to behind you (θ0 → π + 0.5) and back: the leopard passes behind your picture
      const th = th0 + (Math.PI + 0.5 - th0) * Math.sin(u * Math.PI);
      return out.set(USER.x + Math.sin(th) * R0 * 1.05, USER.y - 1.2 + Math.cos(th) * R0 * 1.05);
    };
    if (loopU >= 0) {
      const p = around(sm(loopU), new THREE.Vector2());
      const ahead = around(sm(Math.min(1, loopU + 0.02)), new THREE.Vector2());
      const back = around(sm(Math.max(0, loopU - 0.02)), new THREE.Vector2());
      pos.copy(p);
      speed = ahead.distanceTo(back) / (0.04 * 4.6) / CAT_SCALE;
      heading = Math.atan2(ahead.x - back.x, ahead.y - back.y);
    }
    const toYou = Math.atan2(this.look.x - pos.x, this.look.z - pos.y) - 0.35;
    const want = e < 3.0 || loopU >= 0 ? heading : toYou;
    let dh = want - this.catHeading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.catHeading = this.debug?.s !== undefined ? want : this.catHeading + dh * Math.min(1, dt * (e < 0.3 ? 60 : 3.2));
    const hop = leap >= 0 ? Math.sin(leap * Math.PI) * 0.9 : 0;
    this.catPos.set(pos.x, hop, pos.y);
    a.object.position.copy(this.catPos);
    a.object.rotation.set(leap >= 0 ? -0.4 + 0.8 * leap : 0, this.catHeading, 0, 'YXZ');
    // the frost wave: when it roars, and when it lands from its leap
    const power = FINALE.nivara + POWER_AFTER.nivara;
    if (live && (crossed(power) || crossed(FINALE.unite + 0.9))) this.groundU.uFrost.value.set(this.catPos.x, this.catPos.z, time, 1);
    const roar = sm((e - POWER_AFTER.nivara + 0.3) / 0.35) * (1 - sm((e - POWER_AFTER.nivara - 1.4) / 0.5));
    c.roar = Math.max(roar, leap >= 0 ? Math.sin(leap * Math.PI) : 0);
    c.speed = speed;
    c.reveal = sm(e / 1.4) * fade;
    c.leaving = 0;
    c.fan = 0.3 + 0.5 * roar;
    c.glow = Math.max(1 - sm((e - 0.3) / 1.4) * 0.7, 0.4 + 0.6 * roar, 0.4 + 0.5 * Math.exp(-(((ue - 0.9) / 0.6) ** 2)));
    c.bow = sm((s - FINALE.farewell) / 0.8) * 0.7;
    c.look = loopU >= 0 ? null : this.look;
    a.update(this.debug?.s !== undefined ? 1 / 30 : dt, time, c);
    for (const st of a.steps) this.groundU.uPrints.value[this.printNext++ % PRINTS].set(st.x, st.z, time, 1);
    this.crystalU.uGlow.value = 0.2 + 0.8 * c.glow;
    const sh = this.shadows[1];
    sh.position.set(this.catPos.x, 0.012, this.catPos.z);
    sh.scale.set(2.2, 2.2, 1);
    (sh.material as THREE.MeshBasicMaterial).opacity = c.reveal * (1 - hop * 0.6);
  }

  /** AURELIA: the golden roots, her walk out of the trees, her light, her flowers */
  private aureliaStep(s: number, dt: number, time: number, crossed: (at: number) => boolean, fade: number) {
    const a = this.deer;
    if (!a) return;
    const e = s - FINALE.aurelia;
    // the roots begin a breath before she comes, and the trees rise out of the dark
    this.trunkU.uGrow.value = sm((s - FINALE.aurelia + 1.4) / 2.2) * (1 - sm((s - FINALE.end + 2.5) / 2));
    const live = this.debug?.s === undefined;
    if (crossed(FINALE.aurelia - 1.0) || (!live && this.groundU.uRoots.value.z < -50)) this.groundU.uRoots.value.set(DEER_FROM.x + 1.2, DEER_FROM.y + 1.0, live ? time : time - Math.max(0, e + 1), 1);
    this.groundU.uRoots.value.w = fade;
    a.object.visible = e >= 0 && fade > 0.01;
    this.shadows[0].visible = a.object.visible;
    if (!a.object.visible) return;
    const c = this.dctl;
    const w = sm((e - 0.5) / 3.4);
    const pos = new THREE.Vector2().lerpVectors(DEER_FROM, DEER_TO, w);
    const speed = e > 0.5 && e < 3.9 ? (DEER_TO.distanceTo(DEER_FROM) / 3.4) * 6 * w * (1 - w) : 0;
    const along = Math.atan2(DEER_TO.x - DEER_FROM.x, DEER_TO.y - DEER_FROM.y);
    // facing the magician, a little turned so her antlers show their full spread
    const toYou = Math.atan2(this.look.x - pos.x, this.look.z - pos.y) + 0.35;
    const want = e < 3.9 ? along : toYou;
    let dh = want - this.deerHeading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.deerHeading = this.debug?.s !== undefined ? want : this.deerHeading + dh * Math.min(1, dt * (e < 0.3 ? 60 : 2.4));
    this.deerPos.set(pos.x, 0, pos.y);
    a.object.position.copy(this.deerPos);
    a.object.rotation.y = this.deerHeading;
    // flowers under her hooves as she walks, a ring when her antlers light, a ring in the finale
    if (live && speed > 0.3 && Math.random() < dt * 9) this.bloomAt(pos.x + (Math.random() - 0.5) * 0.9, pos.y + (Math.random() - 0.5) * 0.9, time);
    const power = FINALE.aurelia + POWER_AFTER.aurelia;
    if (live && crossed(power)) this.bloomRing(pos.x, pos.y, 22, 0.9, 1.9, time);
    if (live && crossed(FINALE.unite + 1.4)) {
      this.bloomRing(pos.x, pos.y, 26, 1.0, 2.6, time);
      this.bloomRing(USER.x, USER.y - 0.6, 24, 1.9, 2.6, time + 0.4);
    }
    const ue = s - FINALE.unite;
    const rear = sm((ue - 0.2) / 0.6) * (1 - sm((ue - 2.4) / 0.7));
    const raise = Math.exp(-(((e - POWER_AFTER.aurelia) / 0.9) ** 2));
    c.speed = speed;
    c.rear = rear * 0.8;
    c.graze = 0;
    c.fly = c.wings = c.flap = 0;
    c.bow = sm((s - FINALE.farewell) / 0.9) * 0.8;
    c.glow = Math.max(1 - sm((e - 0.5) / 1.4) * 0.7, 0.3 + 0.9 * raise, 0.3 + 0.9 * Math.exp(-(((ue - 1.4) / 0.7) ** 2)), 0.35);
    c.reveal = sm(e / 1.4) * fade;
    c.leaving = 0;
    c.look = this.look;
    a.update(this.debug?.s !== undefined ? 1 / 30 : dt, time, c);
    const sh = this.shadows[0];
    sh.position.set(pos.x, 0.012, pos.y);
    sh.scale.set(2.4, 2.4, 1);
    (sh.material as THREE.MeshBasicMaterial).opacity = c.reveal;
  }

  dispose(assets: AssetManager) {
    this.deer?.dispose();
    this.cat?.dispose();
    this.wolf?.dispose();
    this.deer = this.cat = this.wolf = null;
    this.scene.environment = null;
    this.env?.dispose();
    this.env = null;
    disposeObject3D(this.scene);
    for (const u of this.urls) assets.release(u);
    this.urls = [];
  }
}
