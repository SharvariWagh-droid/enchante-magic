/**
 * The legendary beasts in real 3D (WebGL): procedural four-legged creatures,
 * built from tubes swept along a skeleton every frame (no models, no images).
 *
 They are SPIRITS, not animals with skin: each is a body of its own element,
 * seen through. A dark translucent core gives the shape its volume; a bright
 * rim of light outlines it; energy currents (domain-warped 3D noise) stream
 * through it; tails and mane dissolve into wisps; a soft halo surrounds it
 * (two pushed-out "aura" passes, a cheap bloom) and it sheds motes of its
 * element from its whole surface (GPU points riding the body's own vertices).
 *
 * - WOLF (lightning): a storm-dark body crackling with blue-white lightning
 *   filaments, crystals on its back, sparks flickering off it. It breathes lightning.
 * - FOX (ice): a nine-tailed fox of frost and pale light, drifting frost mist
 *   inside, nine great tails fading into ice-fire, snow rising off her.
 * - ICEWOLF (the ice kingdom): the wolf's build with frost instead of storm:
 *   a deep glacier-blue body with drifting frost mist and glittering rime,
 *   pale ice crystals along its spine, ice-blue eyes, snow rising off it.
 * - GRIFFIN (the lightning kingdom): a lion's body and an eagle's head and
 *   wings, of storm-night violet with electric-blue lightning filaments
 *   running through it, a hooked silver beak, a ruff of feathers round the
 *   neck and great feathered wings that beat as it flies.
 * - UNICORN (nature): a winged unicorn of living gold light, emerald currents
 *   running through it like sap, feathered wings of light, a crystal horn,
 *   golden pollen falling from it.
 *
 * Local frame (before the group's transform): +x forward, +y up, +z the
 * creature's left side; one unit = the body length S (nose to rump ≈ 1).
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { NOISE_GLSL } from '../shaders/fireGlsl';
import { Tube, hornGeometry, premulBlend, spikeGeometry } from '../dragon/DragonGL';

export type BeastKind = 'wolf' | 'fox' | 'unicorn' | 'icewolf' | 'griffin';

export interface BeastPose {
  /** stage px: the middle of the body */
  x: number;
  y: number;
  /** body length in px */
  S: number;
  /** turn about the vertical: 0 side-on facing right, π facing left, −π/2 straight at you */
  yaw: number;
  /** gallop cycle (radians) */
  gait: number;
  /** 0 standing … 1 full gallop */
  run: number;
  /** 0 … 1 stretched mid-leap */
  leap: number;
  /** −1 head low … 1 head thrown back */
  head: number;
  /** 0 … 1 jaws open */
  jaw: number;
  /** 0 … 1 rearing up on the hind legs */
  rear?: number;
  /** wing beat phase (unicorn) */
  flap?: number;
  /** 0 folded … 1 wings spread */
  wings?: number;
  /** 0 … 1 extra light (magic) */
  glow: number;
  t: number;
  dt: number;
  alpha: number;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lin = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ shaders
const VS = /* glsl */ `
uniform float uShell;
uniform float uFur;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
varying vec3 vObj;
void main() {
  vUv = uv;
  vObj = position;
  vec3 p = position;
#ifdef AURA
  // the halo: the skin pushed straight out
  p += normal * uFur;
#endif
#ifdef SHELL
  // fur: each shell is the skin pushed out along the normal, combed back and down
  vec3 comb = vec3(-0.6, -0.35, 0.0) * uShell * uShell;
  p += (normal + comb) * uShell * uFur;
#endif
#ifdef USE_INSTANCING
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
#else
  vec4 w = modelMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal);
#endif
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const COMMON = /* glsl */ `
uniform float uAlpha;
uniform float uTime;
uniform float uGlowK;
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
const vec3 KEY = vec3(-0.38, 0.74, 0.56);
vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
float vn3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash3(i).x, b = hash3(i + vec3(1, 0, 0)).x, c = hash3(i + vec3(0, 1, 0)).x, d = hash3(i + vec3(1, 1, 0)).x;
  float e = hash3(i + vec3(0, 0, 1)).x, g = hash3(i + vec3(1, 0, 1)).x, h = hash3(i + vec3(0, 1, 1)).x, k = hash3(i + vec3(1, 1, 1)).x;
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
float fb3(vec3 p) { return (0.5 * vn3(p) + 0.25 * vn3(p * 2.03 + 1.7) + 0.125 * vn3(p * 4.07 + 3.1)) / 0.875; }
`;

/**
 * The spirit body (body, head, legs, tails, mane). Premultiplied: rgb = the
 * dark core × its alpha + emitted light (added on top, any brightness).
 */
const SPIRIT_FS = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uGlow;
uniform vec3 uTip;
uniform float uPart;
uniform float uShell;
uniform float uCore;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  vec3 L = normalize(KEY);
  float ndv = max(0.0, dot(N, Vd));
  float fres = pow(1.0 - ndv, 3.2);
#ifdef AURA
  // the halo: brightest where it overlaps the body, fading to nothing at its edge
  float h = pow(ndv, 2.0) * 0.045 * (0.7 + 0.6 * uGlowK);
  gl_FragColor = vec4(toSRGB(uGlow * h) * uAlpha, 0.0);
  return;
#endif
  float t = uTime;
#ifdef WOLF
  vec3 q = vObj * 10.0 + vec3(t * 1.6, t * 0.4, 0.0);
#elif defined(FOX)
  vec3 q = vObj * 7.0 + vec3(t * 0.35, t * 0.25, 0.0);
#else
  vec3 q = vObj * 6.0 + vec3(t * 0.5, -t * 0.2, 0.0);
#endif
  float n = fb3(q);
  float m = fb3(q * 1.7 + n * 2.2 + vec3(0.0, t * 0.6, 0.0));
  float ridge = 1.0 - abs(m * 2.0 - 1.0);
  vec3 emit;
  float core = uCore;
#ifdef WOLF
  // lightning filaments crackling through a storm-dark body
  float fil = pow(ridge, 30.0);
  float flick = 0.55 + 0.45 * step(0.35, fract(sin(floor(t * 18.0) * 12.9 + n * 7.0) * 43.1));
  float fine = pow(1.0 - abs(fb3(vObj * 26.0 - vec3(t * 3.0)) * 2.0 - 1.0), 22.0);
  emit = uTip * fil * 1.5 * flick + uGlow * fine * 0.14 + uGlow * fres * 0.45;
#elif defined(FOX)
  // frost mist drifting inside pale light; glittering frost
  float mist = smoothstep(0.42, 0.9, m);
  float glint = pow(hash3(floor(vObj * 190.0)).x, 60.0) * (0.5 + 0.5 * sin(t * 6.0 + n * 30.0));
  emit = uGlow * (mist * 0.1 + fres * 0.42) + uTip * (glint * 1.2 + pow(ridge, 12.0) * 0.22);
#else
  // living light: gold, with emerald sap running through it
  float sap = pow(ridge, 7.0);
  emit = uGlow * (fres * 0.42 + smoothstep(0.55, 0.95, n) * 0.08) + uTip * sap * 0.35;
#endif
  emit *= 0.75 + 0.4 * uGlowK;
#ifdef SOLID
  // a living animal, not a spirit: an opaque body of fur (fine grain, darker
  // roots), lit by a key light wrapped round the form, a sky fill from above
  // and a cool rim; the magic (frost glints, lightning in the feathers) stays
  // as accents on the surface
  float grain = fb3(vObj * vec3(70.0, 14.0, 70.0));
  float clump = fb3(vObj * 18.0);
  vec3 alb = uBase * (0.5 + 0.9 * grain) * (0.75 + 0.5 * clump);
  float wrap = max(0.0, (dot(N, L) + 0.4) / 1.4);
  float occl = 0.55 + 0.45 * smoothstep(-0.6, 0.6, N.y);
  vec3 body = alb * (0.18 + 1.05 * wrap) * occl + alb * 0.3 * (0.5 + 0.5 * N.y) + uGlow * fres * 0.22;
  emit *= 0.22;
  float a = 1.0;
#else
  // the core, softly lit so the volume reads
  vec3 body = uBase * (0.35 + 0.65 * max(0.0, dot(N, L))) + uBase * 0.4 * (0.5 + 0.5 * N.y);
  float a = core * (0.55 + 0.45 * fres);
#endif
  // tails and mane dissolve into wisps toward their ends, glowing at the frayed edge
  if (uPart > 0.5) {
    float edge = vUv.x + (n - 0.5) * 0.45;
    float keep = smoothstep(1.02, 0.62, edge);
    float band = smoothstep(0.7, 0.85, edge) * keep;
    a *= keep;
    emit = emit * keep + uTip * band * 0.3;
  }
#ifdef SHELL
#ifdef SOLID
  // fur shells: strands thinning out toward the tips
  a *= step(0.35 + 0.6 * uShell, grain + 0.25) * (1.0 - uShell) * 0.9;
  emit *= (1.0 - uShell) * 0.3;
#else
  a *= (1.0 - uShell) * 0.4;
  emit *= (1.0 - uShell) * 0.5;
#endif
#endif
  gl_FragColor = vec4((toSRGB(body) * a + toSRGB(emit)) * uAlpha, a * uAlpha);
}
`;

/** motes shed from the body: each point rides a vertex of the body and drifts off it */
const MOTE_VS = /* glsl */ `
uniform float uTime;
uniform float uRate;
uniform float uDensity;
uniform float uPx;
uniform vec3 uDrift;
uniform float uSpread;
uniform float uFlicker;
varying float vA;
varying float vR;
void main() {
  float r = fract(sin(dot(uv, vec2(12.9898, 78.233)) * 1.3 + position.x * 3.1) * 43758.5453);
  float r2 = fract(r * 91.7 + 0.31);
  float ph = fract(uTime * uRate * (0.6 + 0.8 * r2) + r);
  vec3 wob = vec3(sin(ph * 6.0 + r * 20.0), cos(ph * 5.0 + r * 13.0), sin(ph * 4.0 + r2 * 9.0));
  vec3 p = position + normal * (0.004 + ph * uSpread) + uDrift * ph + wob * 0.012;
  vA = sin(ph * 3.14159) * step(r2, uDensity);
  vA *= mix(1.0, step(0.5, fract(r * 7.0 + uTime * 11.0)), uFlicker);
  vR = r;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (0.45 + 0.9 * r) * (1.0 - 0.4 * ph);
}
`;
const MOTE_FS = /* glsl */ `
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uAlpha;
varying float vA;
varying float vR;
void main() {
  if (vA <= 0.01) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float k = pow(max(0.0, 1.0 - d), 2.2) * vA * uAlpha;
  vec3 c = mix(uColA, uColB, vR);
  gl_FragColor = vec4(c * k, 0.0);
}
`;

/** horns, hooves, claws, crystals */
const HARD_FS = /* glsl */ `
uniform vec3 uRoot;
uniform vec3 uTipC;
uniform vec3 uGlow;
uniform float uCrystal;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  vec3 L = normalize(KEY);
  float ndv = max(0.0, dot(N, Vd));
  vec3 base = mix(uRoot, uTipC, vUv.x);
  // a spiral ridge (the unicorn's horn)
  float ridge = 0.5 + 0.5 * sin(vUv.x * 60.0 + vUv.y * 6.283);
  base *= 0.85 + 0.25 * ridge * (1.0 - uCrystal);
  vec3 col = base * (0.25 + 0.85 * max(0.0, dot(N, L)));
  vec3 H = normalize(L + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 60.0) * 0.8;
  float fres = pow(1.0 - ndv, 2.5);
  // crystal: lit from inside, see-through at the middle
  col += uGlow * (uCrystal * (0.5 + 0.9 * vUv.x) + fres * 0.6) * (0.7 + 0.5 * uGlowK);
  float a = uAlpha * mix(1.0, 0.55 + 0.45 * fres, uCrystal);
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

const GLOW_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  float c = pow(max(0.0, dot(N, Vd)), 1.5);
  vec3 col = uColor * (0.4 + 1.6 * c) * uPower + vec3(1.0) * pow(c, 30.0) * 0.8;
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

/** a feather: a vane round a white shaft, barbs, soft edge */
const FEATHER_FS = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uGlow;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
varying vec3 vObj;
${NOISE_GLSL}
${COMMON}
void main() {
  float u = vUv.x;
  float v = vUv.y * 2.0 - 1.0;
  float w = 0.9 * pow(sin(3.14159 * pow(u, 0.75)), 0.7);
  float off = v - 0.12 * u;
  if (abs(off) > w) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 Vd = normalize(vV);
  vec3 L = normalize(KEY);
  float barbs = 0.85 + 0.15 * sin((u * 70.0 + abs(off) * 22.0));
  float rachis = smoothstep(0.06, 0.0, abs(off));
  vec3 base = uBase * barbs * (0.9 + 0.1 * vnoise(vUv * vec2(40.0, 8.0)));
  float wrap = max(0.0, (abs(dot(N, L)) + 0.4) / 1.4);
  vec3 col = base * (0.3 + 0.8 * wrap);
  float fres = pow(1.0 - abs(dot(N, Vd)), 2.0);
  // a feather of light: glowing shaft and edge, see-through vane, brighter to the tip
  float edgeK = smoothstep(w * 0.55, w, abs(off));
  float a = uAlpha * smoothstep(w, w * 0.8, abs(off)) * (0.32 + 0.25 * (1.0 - u));
  vec3 emit = uGlow * (rachis * 0.35 + edgeK * 0.2 + fres * 0.1 + 0.03) * (0.6 + 0.6 * u) * (0.8 + 0.4 * uGlowK);
  gl_FragColor = vec4((toSRGB(col) * a + toSRGB(emit) * uAlpha * smoothstep(w, w * 0.8, abs(off))), a);
}
`;

// ------------------------------------------------------------------ helpers
/** sweep a tube along a polyline with radius functions (dorsal ry, side rx) of u 0..1 */
function sweep(t: Tube, P: THREE.Vector3[], ry: (u: number) => number, rx: (u: number) => number, up: THREE.Vector3) {
  const n = t.n;
  const C: THREE.Vector3[] = [];
  const D: THREE.Vector3[] = [];
  const B: THREE.Vector3[] = [];
  const RY: number[] = [];
  const RX: number[] = [];
  // arc length along P
  const acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + P[i].distanceTo(P[i - 1]));
  const total = acc[acc.length - 1] || 1;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const want = u * total;
    while (s < P.length - 2 && acc[s + 1] < want) s++;
    const segLen = acc[s + 1] - acc[s] || 1;
    const f = Math.min(1, Math.max(0, (want - acc[s]) / segLen));
    const c = P[s].clone().lerp(P[s + 1], f);
    const T = P[s + 1].clone().sub(P[s]).normalize();
    const d = up.clone().addScaledVector(T, -up.dot(T));
    if (d.lengthSq() < 1e-6) d.set(0, 0, 1).addScaledVector(T, -T.z);
    d.normalize();
    C.push(c);
    D.push(d);
    B.push(V().crossVectors(d, T));
    RY.push(ry(u));
    RX.push(rx(u));
  }
  t.set(C, RY, RX, D, B);
}

/** a smooth curve through control points, sampled to m points */
function curve(ctrl: THREE.Vector3[], m: number) {
  if (ctrl.length < 3) return ctrl;
  return new THREE.CatmullRomCurve3(ctrl, false, 'centripetal').getPoints(m - 1);
}

const rot2 = (a: number) => V(Math.cos(a), Math.sin(a), 0);

// ------------------------------------------------------------------ the beast
interface Leg {
  tube: Tube;
  shells: THREE.Mesh[];
  paw: THREE.Mesh;
  front: boolean;
  side: number;
  phase: number;
}

export class BeastGL {
  private group = new THREE.Group();
  private root = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private torso: Tube;
  private neck: Tube;
  private head: Tube;
  private jaw: Tube | null = null;
  private legs: Leg[] = [];
  private tails: Tube[] = [];
  private mane: Tube[] = [];
  private ruff: Tube | null = null;
  private cheeks: Tube[] = [];
  private tips: { at: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  private shellMeshes: { mesh: THREE.Mesh; level: number }[] = [];
  private eyes: THREE.Mesh[] = [];
  private ears: THREE.Mesh[] = [];
  private nose: THREE.Mesh | null = null;
  private horn: THREE.Mesh | null = null;
  private beak: THREE.Mesh | null = null;
  private crystals: THREE.InstancedMesh | null = null;
  private feathers: THREE.InstancedMesh | null = null;
  private dummy = new THREE.Object3D();
  private mouthL = V();
  private hornTipL = V();
  private eyeMat: THREE.ShaderMaterial;
  private shellCount: number;
  private moteGeos: THREE.BufferGeometry[] = [];

  constructor(
    private layer: GLLayer,
    readonly kind: BeastKind,
  ) {
    // the ice wolf has the wolf's build (geometry) and frost's look (shading)
    const ice = kind === 'icewolf';
    const grif = kind === 'griffin';
    const wolf = kind === 'wolf' || ice || grif;
    const fox = kind === 'fox';
    const uni = kind === 'unicorn';
    const storm = kind === 'wolf' || grif;
    const frost = fox || ice;
    this.shellCount = 0;
    const define: Record<string, string> = storm ? { WOLF: '1' } : frost ? { FOX: '1' } : { UNI: '1' };
    // the ice wolf and the storm griffin are living animals (opaque fur and feathers), not spirits
    if (ice || grif) define.SOLID = '1';
    // the core (dark, seen through), the main light and the second light of each spirit
    const base = grif ? lin(0.2, 0.19, 0.28) : ice ? lin(0.3, 0.35, 0.44) : storm ? lin(0.012, 0.018, 0.05) : frost ? lin(0.1, 0.16, 0.26) : lin(0.12, 0.1, 0.05);
    const tip = grif ? lin(0.75, 0.85, 2.0) : ice ? lin(0.8, 0.95, 1.45) : storm ? lin(0.85, 0.92, 1.8) : frost ? lin(0.85, 0.97, 1.3) : lin(0.35, 1.25, 0.5);
    const glow = grif ? lin(0.62, 0.42, 2.2) : ice ? lin(0.42, 0.78, 1.9) : storm ? lin(0.35, 0.62, 2.4) : frost ? lin(0.5, 0.88, 1.8) : lin(1.45, 1.1, 0.45);
    const core = grif ? 0.75 : ice ? 0.66 : storm ? 0.72 : frost ? 0.5 : 0.5;
    const hide = (part: number, shell = -1, aura = 0) => {
      const defs: Record<string, string> = { ...define };
      if (shell >= 0) defs.SHELL = '1';
      if (aura > 0) defs.AURA = '1';
      const m = premulBlend(
        new THREE.ShaderMaterial({
          vertexShader: VS,
          fragmentShader: SPIRIT_FS,
          defines: defs,
          uniforms: {
            uAlpha: { value: 1 },
            uTime: { value: 0 },
            uGlowK: { value: 0 },
            uBase: { value: base },
            uTip: { value: tip },
            uGlow: { value: glow },
            uPart: { value: part },
            uCore: { value: core },
            uShell: { value: Math.max(0, shell) },
            uFur: { value: aura > 0 ? aura : part > 0.5 ? 0.016 : part > 0.2 ? 0.024 : 0.01 },
          },
          side: THREE.FrontSide,
          depthWrite: shell < 0 && aura === 0,
        }),
      );
      this.mats.push(m);
      return m;
    };
    // motes shed from the body
    const moteCol = storm ? [lin(0.55, 0.8, 2.6), lin(1.4, 1.5, 2.2)] : frost ? [lin(0.7, 0.95, 1.6), lin(1.3, 1.4, 1.5)] : [lin(1.6, 1.25, 0.45), lin(0.45, 1.3, 0.5)];
    const moteMat = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: MOTE_VS,
        fragmentShader: MOTE_FS,
        uniforms: {
          uAlpha: { value: 1 },
          uTime: { value: 0 },
          uGlowK: { value: 0 },
          uRate: { value: storm ? 1.6 : frost ? 0.35 : 0.45 },
          uDensity: { value: (storm ? 0.5 : 0.4) * (layer.tier >= 2 ? 1 : 0.55) },
          uPx: { value: (storm ? 4 : frost ? 5 : 5) * layer.pixelRatio },
          uDrift: { value: storm ? V(-0.1, 0.06, 0) : frost ? V(-0.06, 0.16, 0) : V(-0.04, -0.12, 0) },
          uSpread: { value: storm ? 0.05 : 0.03 },
          uFlicker: { value: storm ? 1 : 0 },
          uColA: { value: moteCol[0] },
          uColB: { value: moteCol[1] },
        },
        depthWrite: false,
      }),
    );
    this.mats.push(moteMat);
    // the solid animals keep only a faint halo (their magic, not a blur)
    const auraK = ice || grif ? (layer.tier >= 1 ? [0.02] : []) : layer.tier >= 1 ? [0.022, 0.055] : [0.04];
    const auraMats = auraK.map((k) => hide(0, -1, k));
    const motes = (t: Tube) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', t.geo.getAttribute('position'));
      g.setAttribute('normal', t.geo.getAttribute('normal'));
      g.setAttribute('uv', t.geo.getAttribute('uv'));
      const pts = new THREE.Points(g, moteMat);
      pts.frustumCulled = false;
      pts.renderOrder = 20;
      this.root.add(pts);
      this.moteGeos.push(g);
    };
    const glowAround = (t: Tube) => {
      for (const m of auraMats) {
        const a = new THREE.Mesh(t.geo, m);
        a.frustumCulled = false;
        a.renderOrder = 10;
        this.root.add(a);
      }
    };
    const hard = (root: THREE.Color, tipC: THREE.Color, crystal: number) => {
      const m = premulBlend(
        new THREE.ShaderMaterial({
          vertexShader: VS,
          fragmentShader: HARD_FS,
          uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 }, uGlowK: { value: 0 }, uRoot: { value: root }, uTipC: { value: tipC }, uGlow: { value: glow }, uCrystal: { value: crystal }, uShell: { value: 0 }, uFur: { value: 0 } },
          depthWrite: crystal < 0.5,
        }),
      );
      this.mats.push(m);
      return m;
    };
    const bodyMat = hide(0);
    const tailMat = hide(1);
    const add = (t: Tube, mat: THREE.Material, shells: boolean, part = 0) => {
      const m = new THREE.Mesh(t.geo, mat);
      m.frustumCulled = false;
      this.root.add(m);
      const out: THREE.Mesh[] = [];
      if (shells)
        for (let i = 1; i <= this.shellCount; i++) {
          const level = i / this.shellCount;
          const sm = new THREE.Mesh(t.geo, hide(part, level));
          sm.frustumCulled = false;
          sm.renderOrder = i;
          this.root.add(sm);
          this.shellMeshes.push({ mesh: sm, level });
          out.push(sm);
        }
      return out;
    };
    this.torso = new Tube(26, 18);
    this.neck = new Tube(12, 16);
    this.head = new Tube(16, 16);
    add(this.torso, bodyMat, true);
    add(this.neck, bodyMat, true);
    add(this.head, bodyMat, true);
    for (const t of [this.torso, this.neck, this.head]) {
      glowAround(t);
      motes(t);
    }
    if (fox) {
      // a deep ruff of long fur over the chest and round the neck
      this.ruff = new Tube(12, 16);
      add(this.ruff, hide(0.3), true, 0.3);
      for (let i = 0; i < 2; i++) {
        const t = new Tube(8, 10);
        this.cheeks.push(t);
        add(t, hide(0.3), true, 0.3);
      }
    }
    if (!uni) {
      this.jaw = new Tube(8, 10);
      add(this.jaw, bodyMat, false);
    }
    // legs (front-left, front-right, hind-left, hind-right) and paws / hooves
    const pawMat = uni ? hard(lin(0.6, 0.45, 0.15), lin(0.95, 0.8, 0.4), 0.5) : bodyMat;
    const pawGeo = uni ? new THREE.CylinderGeometry(0.5, 0.62, 1, 12) : new THREE.SphereGeometry(0.5, 12, 8);
    const specs: [boolean, number, number][] = [
      [true, 1, 0],
      [true, -1, 0.12],
      [false, 1, 0.52],
      [false, -1, 0.64],
    ];
    for (const [front, side, phase] of specs) {
      const tube = new Tube(18, 12);
      const shells = add(tube, bodyMat, true);
      motes(tube);
      const paw = new THREE.Mesh(pawGeo, pawMat);
      this.root.add(paw);
      this.legs.push({ tube, shells, paw, front, side, phase });
    }
    // tails / mane
    const nTails = fox ? 9 : uni ? 9 : 1;
    for (let i = 0; i < nTails; i++) {
      const t = new Tube(fox ? 20 : 16, fox ? 14 : uni ? 6 : 12);
      this.tails.push(t);
      add(t, tailMat, fox, 1);
      motes(t);
    }
    if (uni || grif)
      for (let i = 0; i < 13; i++) {
        const t = new Tube(12, 6);
        this.mane.push(t);
        add(t, tailMat, false, 1);
      }
    // eyes, nose, ears
    const eyeCol = storm ? lin(1.2, 1.8, 4.0) : frost ? lin(0.9, 2.4, 4.0) : lin(2.0, 1.7, 0.8);
    this.eyeMat = premulBlend(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: GLOW_FS, uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 }, uGlowK: { value: 0 }, uColor: { value: eyeCol }, uPower: { value: 1 }, uShell: { value: 0 }, uFur: { value: 0 } } }));
    this.mats.push(this.eyeMat);
    const eg = new THREE.SphereGeometry(1, 12, 10);
    for (let i = 0; i < 2; i++) {
      const e = new THREE.Mesh(eg, this.eyeMat);
      this.root.add(e);
      this.eyes.push(e);
    }
    if (grif) {
      // the eagle's hooked beak: silver-violet, curving down at the tip
      const pts = [V(0, 0, 0), V(0.06, 0.004, 0), V(0.11, -0.012, 0), V(0.135, -0.045, 0)];
      this.beak = new THREE.Mesh(hornGeometry(pts, 0.034, 0.003, 14, 10), hard(lin(0.35, 0.32, 0.55), lin(0.95, 0.95, 1.2), 0.4));
      this.root.add(this.beak);
    } else if (!uni) {
      this.nose = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), bodyMat);
      this.root.add(this.nose);
    }
    const earGeo = spikeGeometry();
    const earMat = storm ? hard(lin(0.01, 0.012, 0.02), lin(0.2, 0.35, 0.9), 0.7) : bodyMat;
    for (let i = 0; i < 2; i++) {
      const e = new THREE.Mesh(earGeo, earMat);
      this.root.add(e);
      this.ears.push(e);
    }
    // the unicorn's horn and wings, the griffin's wings; the wolf's crystals
    if (uni) {
      const pts = [V(0, 0, 0), V(0.02, 0.09, 0), V(0.05, 0.19, 0), V(0.09, 0.28, 0)];
      this.horn = new THREE.Mesh(hornGeometry(pts, 0.022, 0.002, 16, 10), hard(lin(0.9, 0.75, 0.35), lin(1.0, 0.95, 0.8), 0.8));
      this.root.add(this.horn);
      this.hornTipL.set(0.09, 0.28, 0);
    }
    if (uni || grif) {
      const fg = new THREE.PlaneGeometry(1, 1);
      fg.translate(0.5, 0, 0);
      const fm = premulBlend(
        new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FEATHER_FS, uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 }, uGlowK: { value: 0 }, uBase: { value: grif ? lin(0.1, 0.07, 0.25) : lin(0.5, 0.45, 0.3) }, uGlow: { value: grif ? lin(0.55, 0.65, 2.0) : lin(1.4, 1.1, 0.5) }, uShell: { value: 0 }, uFur: { value: 0 } }, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.mats.push(fm);
      this.feathers = new THREE.InstancedMesh(fg, fm, 2 * FEATHERS);
      this.feathers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.feathers.frustumCulled = false;
      this.root.add(this.feathers);
    }
    if ((wolf && !grif) || fox) {
      const cg = new THREE.CylinderGeometry(0, 0.5, 1, 6, 1).toNonIndexed();
      cg.translate(0, 0.5, 0);
      const uv = cg.attributes.uv as THREE.BufferAttribute;
      const pos = cg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) uv.setX(i, pos.getY(i));
      cg.computeVertexNormals();
      this.crystals = new THREE.InstancedMesh(cg, frost ? hard(lin(0.3, 0.55, 0.9), lin(0.85, 0.95, 1.0), 1) : hard(lin(0.05, 0.08, 0.2), lin(0.6, 0.8, 1.0), 1), CRYSTALS);
      this.crystals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.crystals.frustumCulled = false;
      this.root.add(this.crystals);
    }
    this.group.add(this.root);
    this.group.visible = false;
    layer.add(this.group);
    layer.prewarm(this.group);
  }

  update(p: BeastPose) {
    if (p.alpha <= 0.001) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const k = this.kind;
    const grif = k === 'griffin';
    const wolf = k === 'wolf' || k === 'icewolf' || grif;
    const fox = k === 'fox';
    const uni = k === 'unicorn';
    const L = this.layer;
    L.toWorld(p.x, p.y, this.group.position);
    this.group.scale.setScalar(p.S);
    this.group.rotation.set(0, p.yaw, 0);
    const run = p.run;
    const g = p.gait;
    const rear = p.rear ?? 0;
    // the body bobs and rocks with the gallop, stretches in a leap, rears up
    const bob = run * 0.025 * Math.sin(g * 2) + p.leap * 0.02;
    const rock = run * 0.06 * Math.sin(g + 0.6) + p.leap * 0.05 + rear * 0.75;
    this.root.position.set(0, bob, 0);
    this.root.rotation.set(0, 0, 0);
    const hip = V(-0.34, 0, 0);
    const pitch = (v: THREE.Vector3) => v.sub(hip).applyAxisAngle(V(0, 0, 1), rock).add(hip);

    // ---- torso: rump → chest
    const legLen = uni ? 0.62 : fox ? 0.3 : 0.56;
    const tor = (fox ? [V(-0.32, 0.03, 0), V(-0.15, 0.035, 0), V(0.03, 0.01, 0), V(0.17, 0.0, 0), V(0.25, 0.03, 0)] : [V(-0.38, 0.03, 0), V(-0.18, 0.035, 0), V(0.04, 0.0, 0), V(0.2, -0.015, 0), V(0.3, 0.02, 0)]).map(pitch);
    const deep = uni ? [0.13, 0.16] : fox ? [0.095, 0.125] : [0.11, 0.2];
    const wide = uni ? [0.11, 0.125] : fox ? [0.08, 0.09] : [0.085, 0.105];
    const ends = (u: number) => Math.pow(Math.sin(Math.PI * (0.004 + 0.992 * u)), 0.42);
    sweep(
      this.torso,
      curve(tor, 12),
      (u) => (deep[0] + (deep[1] - deep[0]) * smooth(0.25, 0.85, u)) * ends(u),
      (u) => (wide[0] + (wide[1] - wide[0]) * smooth(0.3, 0.9, u)) * ends(u),
      V(-Math.sin(rock), Math.cos(rock), 0),
    );

    // ---- neck and head
    const look = p.head;
    const withers = tor[3].clone().add(V(0, uni ? 0.06 : 0.04, 0));
    const neckAng = (uni ? 1.05 : grif ? 0.95 : fox ? 0.75 : 0.55) + look * 0.55 - rock * 0.6;
    const neckLen = uni ? 0.36 : grif ? 0.24 : fox ? 0.2 : 0.2;
    const headBase = withers.clone().add(rot2(neckAng + rock).multiplyScalar(neckLen));
    const nk = [withers.clone().add(V(-0.06, -0.02, 0)), withers.clone().lerp(headBase, 0.5).add(V(0.015, 0.01, 0)), headBase];
    const nr = uni ? [0.1, 0.06] : grif ? [0.12, 0.075] : fox ? [0.095, 0.06] : [0.12, 0.08];
    sweep(this.neck, curve(nk, 8), (u) => nr[0] + (nr[1] - nr[0]) * u, (u) => (nr[0] + (nr[1] - nr[0]) * u) * 0.82, V(-1, 0.3, 0));
    if (this.ruff) {
      const chest = tor[3].clone().add(V(0.06, -0.06, 0));
      const rf = [chest, withers.clone().lerp(headBase, 0.25).add(V(0.04, 0, 0)), withers.clone().lerp(headBase, 0.75).add(V(0.0, 0.0, 0))];
      const rr = (u: number) => 0.095 * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * u)), 0.5);
      sweep(this.ruff, curve(rf, 8), rr, (u) => rr(u) * 1.15, V(-1, 0.3, 0));
    }
    // the head points forward and down (a horse's more down), up when howling
    const headAng = (uni ? -0.9 : grif ? -0.15 : fox ? -0.25 : -0.35) + look * 1.1;
    const hd = rot2(headAng + rock * 0.4);
    const hup = V(-hd.y, hd.x, 0);
    const headLen = uni ? 0.34 : grif ? 0.17 : fox ? 0.22 : 0.32;
    const H0 = headBase.clone().addScaledVector(hd, -0.03);
    const H1 = H0.clone().addScaledVector(hd, headLen);
    const hy = uni ? [0.075, 0.042] : grif ? [0.08, 0.05] : fox ? [0.095, 0.022] : [0.085, 0.032];
    const hx = uni ? [0.055, 0.04] : grif ? [0.07, 0.04] : fox ? [0.095, 0.02] : [0.08, 0.03];
    const skull = uni ? 0.3 : 0.38;
    const prof = (a: number, b: number) => (u: number) => {
      const r = u < skull ? a * (0.75 + 0.25 * Math.sin((u / skull) * Math.PI * 0.5)) : a + (b - a) * smooth(skull, 1, u);
      return r * Math.pow(Math.sin(Math.PI * (0.004 + 0.992 * u)), 0.3);
    };
    sweep(this.head, [H0, H0.clone().lerp(H1, 0.5).addScaledVector(hup, uni ? -0.01 : 0.005), H1], prof(hy[0], hy[1]), prof(hx[0], hx[1]), hup);
    // the lower jaw hinges open
    if (this.jaw) {
      const jo = p.jaw * 0.7;
      const J0 = H0.clone().addScaledVector(hd, headLen * 0.3).addScaledVector(hup, -hy[0] * 0.45);
      const jd = hd.clone().applyAxisAngle(V(0, 0, 1), -jo);
      const J1 = J0.clone().addScaledVector(jd, headLen * 0.64);
      sweep(this.jaw, [J0, J0.clone().lerp(J1, 0.5), J1], (u) => hy[1] * (1 - u * 0.4) * 0.9, (u) => hx[1] * 1.1 * (1 - u * 0.3), V(-jd.y, jd.x, 0));
      this.mouthL.copy(H1).addScaledVector(hd, 0.01).addScaledVector(hup, -hy[1] * 0.6 - jo * 0.03);
    } else this.mouthL.copy(H1);
    if (this.nose) {
      this.nose.position.copy(H1).addScaledVector(hup, hy[1] * 0.25);
      this.nose.scale.setScalar(hy[1] * (fox ? 0.55 : 0.85));
    }
    if (this.beak) {
      // the upper beak from the face, hooking down; the jaw below it is the lower beak
      this.beak.position.copy(H1).addScaledVector(hd, -0.035).addScaledVector(hup, hy[1] * 0.2);
      this.beak.quaternion.setFromUnitVectors(V(1, 0, 0), hd.clone().addScaledVector(hup, -0.05).normalize());
      this.beak.scale.setScalar(1);
      this.mouthL.copy(H1).addScaledVector(hd, 0.09).addScaledVector(hup, -0.03);
    }
    // the fox's cheek fur: two soft tufts flaring out and back, a heart-shaped face
    this.cheeks.forEach((t, i) => {
      const sd = i ? -1 : 1;
      const a = H0.clone().addScaledVector(hd, headLen * 0.3).addScaledVector(hup, -hy[0] * 0.25);
      const pts = [a, a.clone().add(V(0, 0, sd * hx[0] * 0.9)).addScaledVector(hd, -0.03), a.clone().add(V(0, 0, sd * hx[0] * 1.6)).addScaledVector(hd, -0.08).addScaledVector(hup, -0.04)];
      const r = (u: number) => 0.045 * (1 - u * 0.75) + 0.004;
      sweep(t, pts, r, r, hup);
    });
    // eyes on both sides of the skull
    const eyeAt = H0.clone().addScaledVector(hd, headLen * (uni ? 0.28 : 0.36)).addScaledVector(hup, hy[0] * 0.45);
    this.eyes.forEach((e, i) => {
      const sd = i ? -1 : 1;
      if (fox) {
        // on the surface of the face, where the skull meets the muzzle (outside the fur)
        const ue = 0.4;
        const ry = prof(hy[0], hy[1])(ue);
        const rx = prof(hx[0], hx[1])(ue);
        e.position.copy(H0).addScaledVector(hd, headLen * ue).addScaledVector(hup, ry * 0.42).add(V(0, 0, sd * (rx * 0.93 + 0.008)));
      } else e.position.copy(eyeAt).add(V(0, 0, sd * hx[0] * 0.82));
      e.scale.set(fox ? 0.028 : uni ? 0.016 : 0.014, fox ? 0.016 : uni ? 0.016 : 0.014, fox ? 0.024 : uni ? 0.016 : 0.014);
    });
    // ears: up and back
    this.ears.forEach((e, i) => {
      const sd = i ? -1 : 1;
      e.position.copy(H0).addScaledVector(hd, headLen * 0.12).addScaledVector(hup, hy[0] * 0.75).add(V(0, 0, sd * hx[0] * 0.55));
      const dir = hup.clone().addScaledVector(hd, -0.45).add(V(0, 0, sd * 0.25)).normalize();
      e.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      const s = uni ? 0.07 : fox ? 0.13 : 0.09;
      e.scale.set(s * 0.5, s, s * 0.28);
    });
    if (this.horn) {
      this.horn.position.copy(H0).addScaledVector(hd, headLen * 0.22).addScaledVector(hup, hy[0] * 0.8);
      this.horn.quaternion.setFromUnitVectors(V(0, 1, 0), hup.clone().addScaledVector(hd, 0.55).normalize());
      this.horn.scale.setScalar(1.2);
    }

    // ---- legs
    const tilt = (a: number) => a - rock;
    for (const leg of this.legs) {
      const ph = g + leg.phase * Math.PI * 2;
      const swing = run * 0.75 * Math.sin(ph);
      const lift = run * Math.max(0, Math.sin(ph + 1.3));
      const z = leg.side * (uni ? 0.075 : fox ? 0.045 : 0.06);
      let J: THREE.Vector3;
      const segs: number[] = [];
      let angs: number[];
      if (leg.front) {
        J = tor[3].clone().add(V(0.02, 0.02, z * 0.85));
        segs.push(legLen * 0.46, legLen * 0.44, legLen * 0.13);
        const reach = p.leap * 0.95;
        const tuck = rear * 1.4;
        const a1 = tilt(-Math.PI / 2 + swing * 0.9 + reach + tuck * 0.6) * 1;
        const a2 = a1 + (rear > 0 ? -tuck * 1.6 : -lift * 1.4 + 0.05);
        angs = [a1, a2, a2 + 0.6 + lift * 0.4];
        if (rear > 0) angs[0] = a1 + rock;
      } else {
        J = tor[0].clone().add(V(0.1, 0.03, z * 0.8));
        segs.push(legLen * 0.4, legLen * 0.38, legLen * 0.32, legLen * 0.1);
        const push = -p.leap * 0.9;
        const a1 = -Math.PI / 2 + 0.35 + swing * 0.7 + push - rock + rear * 0.2;
        const a2 = a1 - 0.95 - lift * 0.7;
        const a3 = a2 + 0.85 + lift * 0.3;
        angs = [a1, a2, a3, a3 + 0.55];
      }
      const pts = [J];
      let cur = J.clone();
      for (let i = 0; i < segs.length; i++) {
        cur = cur.clone().add(rot2(angs[i]).multiplyScalar(segs[i]));
        pts.push(cur);
      }
      // leg radius: thick at the top, slim at the ankle
      const r0 = (uni ? 0.06 : fox ? 0.055 : 0.058) * (leg.front ? 1 : 1.25);
      const r1 = uni ? 0.022 : fox ? 0.024 : 0.025;
      // muscle at the top of the leg (shoulder / thigh), slim below the knee
      // (the top is rounded off inside the body, so no cut edge ever shows)
      const lr = (u: number) => (r1 + (r0 - r1) * Math.pow(1 - u, leg.front ? 2.2 : 2.8) + (leg.front ? 0 : r0 * 0.25 * Math.max(0, 1 - u * 3.2))) * Math.pow(Math.min(1, u * 12 + 0.05), 0.5);
      sweep(leg.tube, curve(pts, 10), lr, (u) => lr(u) * 0.8, V(1, 0, 0));
      const end = pts[pts.length - 1];
      leg.paw.position.copy(end);
      if (uni) {
        leg.paw.scale.set(0.05, 0.045, 0.05);
        leg.paw.position.add(V(0, -0.01, 0));
      } else leg.paw.scale.set(fox ? 0.045 : 0.055, fox ? 0.028 : 0.032, fox ? 0.04 : 0.05);
    }

    // ---- tails and mane
    const tailRoot = tor[0].clone().add(V(0.01, uni ? 0.06 : 0.04, 0));
    this.tails.forEach((tt, i) => {
      const n = this.tails.length;
      const sp = n > 1 ? i / (n - 1) - 0.5 : 0; // −0.5 … 0.5 across the fan
      const sway = Math.sin(p.t * (fox ? 1.6 : 2.4) + i * 0.7) * 0.12;
      if (fox) {
        // nine great tails sweeping out to both sides and up behind her, each
        // curling outward at the tip (a crown of white fire around her)
        const phi = sp * 2; // −1 … 1 across the fan
        const dir = V(-0.5 + 0.15 * Math.abs(phi), 0.5 + 0.45 * Math.cos(phi * 1.25) + sway * 0.4, Math.sin(phi * 1.35) * 1.05).normalize();
        const out = V(0, -0.25, phi >= 0 ? 1 : -1).normalize();
        const len = 0.78 - Math.abs(phi) * 0.06;
        const curl = 0.12 + 0.05 * Math.sin(p.t * 1.3 + i);
        const pts = [
          tailRoot.clone(),
          tailRoot.clone().addScaledVector(dir, len * 0.3).add(V(-0.08, -0.03, 0)),
          tailRoot.clone().addScaledVector(dir, len * 0.65).addScaledVector(out, curl * 0.3).add(V(0, sway * 0.2, 0)),
          tailRoot.clone().addScaledVector(dir, len * 0.92).addScaledVector(out, curl),
          tailRoot.clone().addScaledVector(dir, len).addScaledVector(out, curl * 1.9).add(V(0, -0.04, 0)),
        ];
        const fat = (u: number) => 0.082 * Math.pow(Math.sin(Math.PI * (0.06 + 0.9 * u)), 0.55) * (0.3 + 0.7 * smooth(0, 0.3, u)) + 0.003;
        sweep(tt, curve(pts, 16), fat, fat, V(0, 0, 1));
        this.tips[i] = { at: pts[3].clone().lerp(pts[4], 0.4), dir: pts[4].clone().sub(pts[2]).normalize() };
      } else if (wolf) {
        const a = Math.PI + 0.45 + sway + rock * 0.5 + run * 0.25;
        const pts = [tailRoot.clone(), tailRoot.clone().add(rot2(a).multiplyScalar(0.18)), tailRoot.clone().add(rot2(a - 0.25).multiplyScalar(0.36)), tailRoot.clone().add(rot2(a - 0.4).multiplyScalar(0.5))];
        const fat = (u: number) => 0.065 * Math.pow(Math.sin(Math.PI * (0.1 + 0.85 * u)), 0.7) + 0.006;
        sweep(tt, curve(pts, 12), fat, fat, V(0, 0, 1));
      } else {
        // a horse's tail: strands falling and streaming back
        const a = Math.PI + 0.9 + sway * 0.6 + rock * 0.4 - run * 0.5;
        const dz = sp * 0.08;
        const pts = [tailRoot.clone().add(V(0, 0, dz * 0.3)), tailRoot.clone().add(rot2(a).multiplyScalar(0.18)).add(V(0, 0, dz)), tailRoot.clone().add(rot2(a + 0.25 + sp * 0.3).multiplyScalar(0.4)).add(V(sway * 0.2, 0, dz * 1.6)), tailRoot.clone().add(rot2(a + 0.4 + sp * 0.4).multiplyScalar(0.62)).add(V(sway * 0.4, 0, dz * 2))];
        const th = (u: number) => 0.022 * (1 - u * 0.75) + 0.003;
        sweep(tt, curve(pts, 12), th, th, V(0, 0, 1));
      }
    });
    if (uni || grif) {
      this.mane.forEach((m, i) => {
        const n = this.mane.length;
        const u = i / (n - 1); // withers → poll
        const root = nk[0].clone().lerp(headBase, 0.1 + 0.9 * u).addScaledVector(V(-Math.sin(neckAng + rock), Math.cos(neckAng + rock), 0), nr[0] * (1 - u * 0.35) * 0.9);
        const side = i % 2 ? 1 : -1;
        const wave = Math.sin(p.t * 3 + i * 0.9) * 0.03 + run * 0.05;
        const len = grif ? 0.1 + 0.04 * Math.sin(i * 2.3) : 0.22 + 0.08 * Math.sin(i * 2.3);
        const pts = [root, root.clone().add(V(-0.06 - wave, -0.02, side * 0.03)), root.clone().add(V(-0.12 - wave * 2, -len * 0.55, side * 0.05)), root.clone().add(V(-0.16 - wave * 3, -len, side * 0.06))];
        const th = (q: number) => 0.016 * (1 - q * 0.8) + 0.002;
        sweep(m, curve(pts, 10), th, th, V(0, 0, 1));
      });
      this.layFeathers(p, withers, rock);
    }
    if (this.crystals && wolf) this.layCrystals(tor, H0, hd, hup, rock);
    if (this.crystals && fox) this.layIce();

    // ---- shared uniforms
    for (const m of this.mats) {
      m.uniforms.uAlpha.value = p.alpha;
      m.uniforms.uTime.value = p.t;
      m.uniforms.uGlowK.value = p.glow;
    }
    this.eyeMat.uniforms.uPower.value = 0.8 + 0.8 * p.glow;
    for (const s of this.shellMeshes) s.mesh.visible = true;
  }

  /** feathered wings: arm (shoulder → elbow → wrist → tip) with secondaries, primaries and coverts */
  private layFeathers(p: BeastPose, withers: THREE.Vector3, rock: number) {
    const fm = this.feathers!;
    const open = p.wings ?? 0;
    const beat = Math.sin(p.flap ?? 0);
    let n = 0;
    const d = this.dummy;
    for (const side of [1, -1]) {
      // elevation: folded along the back … spread and beating
      const elev = (open > 0.05 ? 0.35 + beat * 0.85 : 1.25) * open + (1 - open) * 0.15;
      const spanDir = V(-0.35 + (1 - open) * -0.6, Math.sin(elev), side * Math.cos(elev) * (0.3 + 0.7 * open)).normalize();
      spanDir.applyAxisAngle(V(0, 0, 1), rock * 0.5);
      // feathers trail back and, when spread, hang down: the open wing shows its face
      const trail = V(-1, -1.1 * open, 0).addScaledVector(spanDir, 0.3).normalize();
      trail.addScaledVector(spanDir, -trail.dot(spanDir)).normalize();
      const root = withers.clone().add(V(-0.04, 0.03, side * 0.07));
      const reach = 0.45 + 0.55 * open;
      const place = (pos: THREE.Vector3, dir: THREE.Vector3, len: number, wid: number) => {
        if (n >= fm.count) return;
        const x = dir.clone().normalize();
        const y = spanDir.clone().addScaledVector(x, -spanDir.dot(x)).normalize();
        const z = V().crossVectors(x, y);
        const m = new THREE.Matrix4().makeBasis(x.multiplyScalar(len), y.multiplyScalar(wid), z);
        m.setPosition(pos);
        fm.setMatrixAt(n++, m);
      };
      // secondaries along the forearm, primaries fanning from the hand, coverts on top
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        place(root.clone().addScaledVector(spanDir, reach * 0.55 * u), trail, 0.3 + 0.08 * u, 0.09);
      }
      for (let i = 0; i < 10; i++) {
        const u = i / 9;
        const dir = trail.clone().lerp(spanDir, 0.25 + 0.7 * u * open);
        place(root.clone().addScaledVector(spanDir, reach * (0.55 + 0.42 * u)), dir, 0.4 + 0.18 * u * open, 0.09);
      }
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        place(root.clone().addScaledVector(spanDir, reach * 0.95 * u).add(V(0, 0.005, side * 0.004)), trail, 0.15 + 0.04 * Math.sin(u * 3), 0.07);
      }
    }
    for (; n < fm.count; n++) {
      d.scale.setScalar(0);
      d.updateMatrix();
      fm.setMatrixAt(n, d.matrix);
    }
    fm.instanceMatrix.needsUpdate = true;
  }

  /** jagged crystals along the wolf's spine, shoulders and haunches */
  private layCrystals(tor: THREE.Vector3[], H0: THREE.Vector3, hd: THREE.Vector3, hup: THREE.Vector3, rock: number) {
    const cm = this.crystals!;
    const d = this.dummy;
    let n = 0;
    const put = (pos: THREE.Vector3, dir: THREE.Vector3, len: number, w: number, spin: number) => {
      d.position.copy(pos);
      d.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      d.rotateY(spin);
      d.scale.set(w, len, w);
      d.updateMatrix();
      cm.setMatrixAt(n++, d.matrix);
    };
    const up = V(-Math.sin(rock), Math.cos(rock), 0);
    // along the back: tallest over the shoulders
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      const at = tor[0].clone().lerp(tor[3], u);
      const h = 0.05 + 0.07 * Math.sin(Math.PI * (0.2 + 0.8 * u));
      put(at.clone().addScaledVector(up, 0.09 + 0.04 * u), up.clone().add(V(-0.7, 0, (i % 2 ? 1 : -1) * 0.15)), h, 0.035, i * 1.7);
    }
    // shoulders and haunches, both sides
    for (const side of [1, -1]) {
      for (let i = 0; i < 3; i++) put(tor[3].clone().add(V(-0.03 * i, 0.03 - 0.03 * i, side * 0.09)), V(-0.6, 0.6, side * 0.8), 0.05 - i * 0.01, 0.025, i + side);
      for (let i = 0; i < 2; i++) put(tor[0].clone().add(V(0.05 + 0.03 * i, 0.03, side * 0.08)), V(-0.8, 0.4, side * 0.7), 0.045, 0.022, i * 2 + side);
    }
    // a crest at the back of the head
    for (let i = 0; i < 3; i++) put(H0.clone().addScaledVector(hd, 0.02 * i).addScaledVector(hup, 0.05), hup.clone().addScaledVector(hd, -1.2), 0.07 - i * 0.015, 0.02, i);
    for (; n < cm.count; n++) {
      d.scale.setScalar(0);
      d.updateMatrix();
      cm.setMatrixAt(n, d.matrix);
    }
    cm.instanceMatrix.needsUpdate = true;
  }

  /** a cluster of ice crystals frozen onto the tip of each tail */
  private layIce() {
    const cm = this.crystals!;
    const d = this.dummy;
    let n = 0;
    this.tips.forEach((tip, i) => {
      // a flame of ice: long shards flaring out of the tip, shorter ones around them
      for (let j = 0; j < 4 && n < cm.count; j++) {
        const spread = V(Math.sin(i * 3.1 + j * 2.3), Math.cos(i * 1.7 + j * 2.9), Math.sin(i + j * 4.1)).multiplyScalar(j === 0 ? 0.15 : 0.7);
        const dir = tip.dir.clone().add(spread).normalize();
        d.position.copy(tip.at).addScaledVector(tip.dir, 0.03);
        d.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
        d.rotateY(i + j);
        const len = j === 0 ? 0.2 : 0.09 + 0.06 * (((i * 7 + j * 3) % 5) / 4);
        d.scale.set(j === 0 ? 0.04 : 0.028, len, j === 0 ? 0.04 : 0.028);
        d.updateMatrix();
        cm.setMatrixAt(n++, d.matrix);
      }
    });
    for (; n < cm.count; n++) {
      d.scale.setScalar(0);
      d.updateMatrix();
      cm.setMatrixAt(n, d.matrix);
    }
    cm.instanceMatrix.needsUpdate = true;
  }

  private stage(local: THREE.Vector3) {
    this.group.updateMatrixWorld(true);
    const w = local.clone().applyMatrix4(this.root.matrixWorld);
    w.project(this.layer.camera);
    return { x: ((w.x + 1) / 2) * this.layer.w, y: ((1 - w.y) / 2) * this.layer.h };
  }

  /** where its open mouth is on stage (for the breath) */
  mouth() {
    return this.stage(this.mouthL);
  }

  /** the frozen tips of the fox's tails on stage */
  tailTips() {
    return this.tips.map((t) => this.stage(t.at));
  }

  /** the tip of the unicorn's horn on stage */
  hornTip() {
    if (!this.horn) return this.mouth();
    this.horn.updateMatrix();
    return this.stage(this.hornTipL.clone().applyMatrix4(this.horn.matrix));
  }

  hide() {
    this.group.visible = false;
  }

  dispose() {
    this.layer.remove(this.group);
    const tubes = [this.torso, this.neck, this.head, ...(this.jaw ? [this.jaw] : []), ...(this.ruff ? [this.ruff] : []), ...this.cheeks, ...this.legs.map((l) => l.tube), ...this.tails, ...this.mane];
    const own = new Set(tubes.map((t) => t.geo));
    for (const t of tubes) t.dispose();
    const done = new Set<THREE.BufferGeometry>();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && !own.has(m.geometry) && !done.has(m.geometry)) {
        done.add(m.geometry);
        m.geometry.dispose();
      }
    });
    for (const g of this.moteGeos) {
      // the attributes belong to the tubes; only drop this geometry's own GPU state
      g.dispose();
    }
    for (const m of this.mats) m.dispose();
  }
}

const FEATHERS = 34;
const CRYSTALS = 36;
