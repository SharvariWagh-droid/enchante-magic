/**
 * The phoenix (and its storm cousin, the Thunderbird), in real 3D on the WebGL layer.
 *
 * - A wing rig: shoulder → elbow → wrist → tip, three bones per wing. The flap is a
 *   wave that runs out along the wing (each joint lags the one before), and the
 *   bones fold back when the wings close.
 * - About 240 individual feathers on that rig: primaries, secondaries, two covert
 *   rows, body, neck, head and crest. Each is a solid feather in GOLDEN FLAME
 *   FILIGREE: a dim amber ground, fine gold strands and scroll curls, a glowing edge
 *   and wisps of flame curling off the tip. They are sorted back to front every
 *   frame, so the wings read as wings and the bird as a bird. Only the wisps, the
 *   embers and a soft halo are added light.
 * - A body and head with the same flowing gold lines, a hooked beak and an amber eye.
 * - Eleven tail plumes of flame strands on a rope that trails the bird with inertia.
 * - It is born upright, facing the viewer with its wings raised, then turns to fly.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { NOISE_GLSL } from '../shaders/fireGlsl';

export type PhoenixPalette = 'fire' | 'storm' | 'inferno';

const TAILS = 11;
/** upright, facing the viewer: bird forward → up and a little toward us, its left wing → screen right */
const DISPLAY_Q = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0.78, 0.63), new THREE.Vector3(0, 0.63, -0.78), new THREE.Vector3(-1, 0, 0)),
);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

/** premultiplied "over" blending: solid where alpha is 1, pure added light where alpha is 0 */
function premulBlend<M extends THREE.Material>(m: M): M {
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.transparent = true;
  m.premultipliedAlpha = true;
  return m;
}

// ---------------------------------------------------------------- palettes (GLSL)
const PALETTE_GLSL = /* glsl */ `
// 0 = deepest feather colour … 1 = palest highlight (linear RGB)
vec3 plumage(float t) {
  t = clamp(t, 0.0, 1.0);
#ifdef STORM
  vec3 c = mix(vec3(0.05, 0.06, 0.22), vec3(0.16, 0.22, 0.6), smoothstep(0.0, 0.35, t));
  c = mix(c, vec3(0.32, 0.52, 0.92), smoothstep(0.3, 0.62, t));
  c = mix(c, vec3(0.62, 0.84, 1.0), smoothstep(0.6, 0.86, t));
  c = mix(c, vec3(0.9, 0.97, 1.0), smoothstep(0.85, 1.0, t));
#elif defined(INFERNO)
  // the volcano's own phoenix: soot-black → blood crimson → scarlet → molten orange → white-hot
  vec3 c = mix(vec3(0.09, 0.01, 0.01), vec3(0.55, 0.03, 0.04), smoothstep(0.0, 0.3, t));
  c = mix(c, vec3(0.92, 0.12, 0.05), smoothstep(0.28, 0.55, t));
  c = mix(c, vec3(1.0, 0.45, 0.08), smoothstep(0.52, 0.8, t));
  c = mix(c, vec3(1.0, 0.88, 0.55), smoothstep(0.8, 1.0, t));
#else
  // ember → orange → amber → gold → pale gold: a golden fire bird
  vec3 c = mix(vec3(0.3, 0.07, 0.01), vec3(0.86, 0.3, 0.04), smoothstep(0.0, 0.35, t));
  c = mix(c, vec3(1.0, 0.56, 0.12), smoothstep(0.3, 0.62, t));
  c = mix(c, vec3(1.0, 0.76, 0.34), smoothstep(0.6, 0.86, t));
  c = mix(c, vec3(1.0, 0.93, 0.7), smoothstep(0.85, 1.0, t));
#endif
  return pow(c, vec3(2.2));
}
`;

// ---------------------------------------------------------------- shaders
const FEATHER_VS = /* glsl */ `
attribute float aSeed;
attribute float aHeat;
attribute float aCurl;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vHeat;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vSeed = aSeed;
  vHeat = aHeat;
  // feathers curve like flame filigree, more toward the tip, and sway a little
  vec3 p = position;
  p.x += (aCurl + sin(uTime * 3.0 + aSeed * 5.0) * 0.05) * p.y * p.y;
  mat4 mv = modelViewMatrix * instanceMatrix;
  vNormal = normalize(mat3(mv) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * mv * vec4(p, 1.0);
}
`;
const LINE_GLSL = /* glsl */ `
// a thin line wherever fract(v) is 0.5; w is its half-width in v units
float lineAt(float v, float w) { return 1.0 - smoothstep(0.0, w, abs(fract(v) - 0.5)); }
`;
const FEATHER_FS = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
varying float vSeed;
varying float vHeat;
varying vec3 vNormal;
${NOISE_GLSL}
${PALETTE_GLSL}
${LINE_GLSL}
void main() {
  float x = vUv.x - 0.5;
  float y = vUv.y;
  float ax = abs(x);
  float sx = x < 0.0 ? -1.0 : 1.0;
  // vane outline: a real feather's shape, asymmetric, rounded-pointed tip
  float yy = clamp(y / 0.86, 0.0, 1.0);
  float prof = 0.33 * pow(sin(3.14159 * yy), 0.55) * (1.0 - 0.25 * yy);
  prof *= x > 0.0 ? 1.0 : 0.8;
  float n = fbm(vec2(x * 5.0 + vSeed * 13.0, y * 4.0 - uTime * 1.6 + vSeed * 7.0));
  float edge = prof + (n - 0.5) * 0.05 * (0.3 + y);
  float d = edge - ax; // distance inside the edge
  float inside = smoothstep(0.0, 0.01, d);
  // FLAME FILIGREE: fine strands run along the feather and sweep outward toward
  // the tip like tongues of fire; a scroll curls near the root of most feathers
  float s = x / max(prof, 0.03);
  float sw = s * 2.2 + sx * y * y * 1.1 + (n - 0.5) * 0.5 + sin(y * 7.0 - uTime * 2.2 + vSeed * 5.0) * 0.12;
  float strand = lineAt(sw, 0.16) * smoothstep(0.02, 0.05, d);
  vec2 q = (vec2(x, y) - vec2(0.0, 0.3)) * vec2(1.0, 1.5);
  float r = length(q);
  float th = atan(q.y, q.x);
  float curl = lineAt(th / 6.2832 + r * 10.0 - uTime * 0.25 + vSeed, 0.13) * smoothstep(0.17, 0.05, r) * step(0.35, fract(vSeed * 3.7));
  float rachis = smoothstep(0.014 * (1.0 - y) + 0.004, 0.0, ax) * step(y, 0.86);
  float outline = smoothstep(0.028, 0.0, abs(d - 0.012)); // the glowing edge line
  float pattern = max(strand, curl);
  // colour: a dim amber ground, gold strands, a pale-gold edge
  float h = vHeat - y * 0.4 + (n - 0.5) * 0.18;
  float lit = 0.6 + 0.4 * abs(dot(normalize(vNormal), normalize(vec3(-0.45, 0.75, 0.5))));
  vec3 ground = plumage(h * 0.62) * 0.85 * lit;
  vec3 gold = plumage(h + 0.26) * (1.05 + 0.2 * lit);
  vec3 col = mix(ground, gold, pattern * 0.9);
  col = mix(col, plumage(0.95) * 1.3, outline);
  col += plumage(0.92) * rachis * 0.6;
  float a = max(inside * (0.6 + 0.4 * pattern), outline * 0.95) * smoothstep(0.0, 0.05, y) * uAlpha;
  // wisps of flame curling off the tip: added light
  float wv = x * 8.0 + sin(y * 9.0 - uTime * 3.2 + vSeed * 4.0) * 0.7 + sx * y * y * 3.0;
  float wisp = lineAt(wv, 0.18) * (1.0 - inside) * smoothstep(edge + 0.2, edge, ax) * smoothstep(0.55, 0.9, y) * smoothstep(1.0, 0.9, y);
  vec3 add = plumage(0.7 + 0.25 * n) * wisp * 0.9 * uAlpha;
  // the strands glow a little: the fire inside the bird
  add += gold * pattern * inside * 0.18 * uAlpha + plumage(0.9) * outline * 0.12 * uAlpha;
  gl_FragColor = vec4(col * a + add, a);
}
`;

const RIBBON_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const RIBBON_FS = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uSeed;
uniform float uHeat;
varying vec2 vUv;
${NOISE_GLSL}
${PALETTE_GLSL}
${LINE_GLSL}
void main() {
  float x = vUv.x - 0.5;
  float y = vUv.y; // 0 at the bird, 1 at the end
  float ax = abs(x);
  float n = fbm(vec2(x * 3.0 + uSeed, y * 6.0 - uTime * 2.2 + uSeed * 2.0));
  // a long plume of flame strands: they weave, part and gather again, and fray
  // into curling wisps at the end
  float vane = 0.2 + 0.25 * smoothstep(0.5, 0.85, y);
  float d = vane * (0.85 + 0.3 * n) - ax;
  float inside = smoothstep(0.0, 0.03, d);
  float sw = x * 7.0 + sin(y * 9.0 - uTime * 2.4 + uSeed) * (0.3 + 0.6 * y) + (n - 0.5) * 0.8;
  float strands = lineAt(sw, 0.17);
  float shaft = smoothstep(0.025, 0.0, ax) * (1.0 - smoothstep(0.7, 0.95, y));
  float h = uHeat - y * 0.45 + (n - 0.5) * 0.2;
  vec3 col = mix(plumage(h * 0.5) * 0.6, plumage(h + 0.15) * 1.15, strands);
  col = mix(col, plumage(0.95) * 1.2, shaft * 0.7);
  float a = inside * (0.2 + 0.75 * max(strands, shaft));
  a = min(a, 1.0) * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.9, y) * uAlpha;
  vec3 add = plumage(0.85) * strands * inside * smoothstep(0.45, 0.75, n) * 0.35 * uAlpha;
  gl_FragColor = vec4(col * a + add, a);
}
`;

const CORE_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = position;
  gl_Position = projectionMatrix * mv;
}
`;
const CORE_FS = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uHeat;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${NOISE_GLSL}
${PALETTE_GLSL}
${LINE_GLSL}
void main() {
  vec3 n = normalize(vN);
  float lit = 0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.45, 0.75, 0.5))));
  float rim = pow(1.0 - abs(dot(n, normalize(vV))), 2.5);
  float f = fbm(vec2(vP.x * 6.0 - uTime * 0.8, vP.y * 6.0 + vP.z * 4.0));
#ifdef FILIGREE
  // flowing gold lines over a deep ember ground, like the feathers
  float g = fbm(vec2(vP.x * 9.0 + vP.z * 5.0, vP.y * 9.0 - uTime * 0.5));
  float ln = lineAt(g * 5.0 + vP.y * 4.0 - uTime * 0.3, 0.14);
  vec3 col = mix(plumage(uHeat * 0.6) * 0.85, plumage(uHeat + 0.15) * 1.1, ln) * lit + plumage(0.95) * rim * 0.7;
#else
  vec3 col = plumage(uHeat + (f - 0.5) * 0.2) * lit + plumage(1.0) * rim * 0.5;
#endif
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}
`;

const GLOW_FS = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uBall;
varying vec2 vUv;
${NOISE_GLSL}
${PALETTE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  // a soft halo of warm light around the bird (added light)
  vec3 col = plumage(0.7) * exp(-r * r * 6.0) * uGlow * 0.45;
  // the birth fireball: a swirling ball of flame
  if (uBall > 0.001) {
    float ang = atan(p.y, p.x);
    float n = fbm(vec2(ang * 1.6 + uTime * 2.6 + r * 3.0, r * 5.0 - uTime * 4.0));
    float R = 0.42 * uBall;
    float ball = smoothstep(R * (1.0 + 0.55 * n), R * 0.2, r);
    col += plumage(1.05 - r / max(R, 0.01) * 0.7 + n * 0.3) * ball * 1.3;
  }
  gl_FragColor = vec4(col, 0.0);
}
`;

const EMBER_VS = /* glsl */ `
attribute float aAge;
attribute float aSize;
uniform float uScale;
varying float vAge;
void main() {
  vAge = aAge;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const EMBER_FS = /* glsl */ `
varying float vAge;
${PALETTE_GLSL}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float core = exp(-r * r * 6.0);
  float fade = smoothstep(1.0, 0.6, vAge) * smoothstep(0.0, 0.05, vAge);
  gl_FragColor = vec4(plumage(1.0 - vAge * 0.7) * core * fade * 1.2, 0.0);
}
`;

// ---------------------------------------------------------------- feather layout
interface Feather {
  /** -1 / 1 wing side; 0 body */
  side: number;
  /** wing bone 0..2, or 3 body, 4 neck, 5 crest, 6 head */
  seg: number;
  t: number;
  len: number;
  wid: number;
  heat: number;
  seed: number;
  /** wing feathers: angle from the chord toward the bone (fanning) */
  fan: number;
  /** offset toward the viewer, for layering */
  lift: number;
  /** body: angle around the body axis */
  theta: number;
  curl: number;
}

function layout(): Feather[] {
  const out: Feather[] = [];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const add = (f: Partial<Feather>) => out.push({ side: 0, seg: 0, t: 0, len: 0.3, wid: 0.2, heat: 0.8, seed: rnd() * 10, fan: 0, lift: 0, theta: 0, curl: 0, ...f });
  for (const side of [-1, 1]) {
    // primaries: the long fingered feathers of the hand, fanning out to the tip
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      add({ side, seg: 2, t: 0.05 + t * 0.9, len: 0.62 + 0.18 * Math.sin(t * 2.4) - 0.12 * t * t, wid: 0.2, heat: 0.72, fan: 0.12 + t * 1.05, curl: -0.3 - rnd() * 0.15 });
    }
    // secondaries along the forearm, tertials near the body
    for (let i = 0; i < 13; i++) add({ side, seg: 1, t: i / 12, len: 0.5 - 0.04 * Math.abs(i / 12 - 0.5), wid: 0.22, heat: 0.78, fan: -0.05, lift: 0.004, curl: -0.15 - rnd() * 0.1 });
    for (let i = 0; i < 5; i++) add({ side, seg: 0, t: 0.25 + (i / 4) * 0.75, len: 0.36 + i * 0.02, wid: 0.22, heat: 0.8, fan: -0.25, lift: 0.004, curl: -0.1 });
    // greater coverts over the flight feathers
    for (let i = 0; i < 12; i++) add({ side, seg: 1, t: (i + 0.5) / 12, len: 0.27, wid: 0.21, heat: 0.92, fan: -0.02, lift: 0.014, curl: (rnd() - 0.5) * 0.3 });
    for (let i = 0; i < 8; i++) add({ side, seg: 2, t: ((i + 0.5) / 8) * 0.85, len: 0.25, wid: 0.19, heat: 0.9, fan: 0.1 + i * 0.09, lift: 0.014, curl: (rnd() - 0.5) * 0.3 });
    // lesser coverts: small scale-like feathers along the leading edge
    for (let sg = 0; sg < 3; sg++) for (let i = 0; i < 6; i++) add({ side, seg: sg, t: (i + 0.5) / 6, len: 0.13, wid: 0.16, heat: 1.0, lift: 0.024, curl: (rnd() - 0.5) * 0.4 });
  }
  // body contour feathers
  for (let u = 0; u < 9; u++)
    for (let k = 0; k < 6; k++) add({ seg: 3, t: u / 8, theta: -2.2 + (k / 5) * 4.4 + (u % 2) * 0.35, len: 0.2 + 0.08 * Math.sin((u / 8) * Math.PI), wid: 0.17, heat: 0.95 - (u / 8) * 0.15, curl: (rnd() - 0.5) * 0.5 });
  // neck
  for (let u = 0; u < 4; u++) for (let k = 0; k < 4; k++) add({ seg: 4, t: u / 4, theta: -1.9 + (k / 3) * 3.8, len: 0.13 - u * 0.012, wid: 0.14, heat: 1.0, curl: (rnd() - 0.5) * 0.4 });
  // small feathers over the back and top of the head
  for (let u = 0; u < 3; u++) for (let k = 0; k < 5; k++) add({ seg: 6, t: u / 2, theta: -1.5 + (k / 4) * 3.0, len: 0.085 - u * 0.012, wid: 0.11, heat: 1.0, curl: (rnd() - 0.5) * 0.4 });
  // crest: swept back over the head, curling
  for (let i = 0; i < 9; i++) add({ seg: 5, t: i / 8, len: 0.26 + 0.26 * Math.sin((i / 8) * Math.PI * 0.9), wid: 0.12, heat: 0.97, curl: -0.7 - 0.2 * (i % 2) });
  return out;
}

/** a few passes of neighbour averaging: a path recorded frame by frame has corners */
function smoothPath(pts: THREE.Vector3[], passes: number) {
  let a = pts;
  for (let k = 0; k < passes; k++) {
    const b = a.map((p) => p.clone());
    for (let i = 1; i < a.length - 1; i++) b[i].set((a[i - 1].x + 2 * a[i].x + a[i + 1].x) / 4, (a[i - 1].y + 2 * a[i].y + a[i + 1].y) / 4, 0);
    a = b;
  }
  return a;
}

// ---------------------------------------------------------------- ribbons
class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private pos: Float32Array;
  constructor(
    readonly n: number,
    seed: number,
    heat: number,
    defines: Record<string, string>,
  ) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4);
      if (i < n - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mat = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: RIBBON_VS,
        fragmentShader: RIBBON_FS,
        defines,
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uSeed: { value: seed }, uHeat: { value: heat } },
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
  }
  /** centre line points and half-widths → strip */
  set(points: THREE.Vector3[], half: (u: number) => number) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const q = points[Math.min(n - 1, i + 1)];
      const o = points[Math.max(0, i - 1)];
      let tx = q.x - o.x;
      let ty = q.y - o.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const w = half(i / (n - 1));
      this.pos.set([p.x - ty * w, p.y + tx * w, p.z, p.x + ty * w, p.y - tx * w, p.z], i * 6);
    }
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}

// ---------------------------------------------------------------- embers
class Embers {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private sizeBase: Float32Array;
  private next = 0;
  readonly mat: THREE.ShaderMaterial;
  constructor(
    readonly max: number,
    defines: Record<string, string>,
  ) {
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1);
    this.life = new Float32Array(max).fill(1);
    this.size = new Float32Array(max);
    this.sizeBase = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = premulBlend(new THREE.ShaderMaterial({ vertexShader: EMBER_VS, fragmentShader: EMBER_FS, defines, uniforms: { uScale: { value: 1 } }, depthWrite: false, depthTest: false }));
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }
  spawn(p: THREE.Vector3, vx: number, vy: number, life: number, size: number) {
    const i = this.next;
    this.next = (i + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([vx, vy, 0], i * 3);
    this.age[i] = 0;
    this.life[i] = life;
    this.sizeBase[i] = size;
  }
  update(dt: number, t: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= 1) {
        this.size[i] = 0;
        continue;
      }
      this.age[i] = Math.min(1, this.age[i] + dt / this.life[i]);
      const j = i * 3;
      // buoyant, drag, a little turbulence
      this.vel[j] *= 1 - dt * 1.2;
      this.vel[j + 1] = this.vel[j + 1] * (1 - dt * 1.2) + dt * 60;
      this.vel[j] += Math.sin(t * 3 + i) * dt * 40;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.size[i] = this.sizeBase[i] * (1 - this.age[i] * 0.6);
    }
    const g = this.points.geometry;
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aAge') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

// ---------------------------------------------------------------- the bird
export interface PhoenixPose {
  /** stage px (y down) */
  x: number;
  y: number;
  /** direction of travel on stage (radians, y down) */
  heading: number;
  /** body scale: world px per bird unit */
  size: number;
  /** seconds since it was summoned */
  e: number;
  /** show time, seconds  */
  t: number;
  dt: number;
  /** overall fade 0..1 (for the exit) */
  alpha: number;
  /** 0..1: stand up in the air facing the viewer, wings raised (as at its birth), later in its show */
  display?: number;
}

export class PhoenixGL {
  private root = new THREE.Group(); // world position + yaw / pitch / roll
  private world = new THREE.Group(); // world-space things: ribbons, embers, glow
  private feathers: Feather[] = layout();
  private order: number[];
  private depth: Float32Array;
  private mats: THREE.Matrix4[];
  private seedA: Float32Array;
  private heatA: Float32Array;
  private curlA: Float32Array;
  private mesh: THREE.InstancedMesh;
  private featherMat: THREE.ShaderMaterial;
  private cores: THREE.Mesh[] = [];
  private coreMat: THREE.ShaderMaterial;
  private headMat: THREE.ShaderMaterial;
  private beak: THREE.Mesh;
  private jaw: THREE.Mesh;
  private beakMat: THREE.ShaderMaterial;
  private pupil: THREE.Mesh;
  private eyeRing: THREE.Mesh;
  private eye: THREE.Mesh;
  private tails: Ribbon[] = [];
  private embers: Embers;
  private glow: THREE.Mesh;
  private glowMat: THREE.ShaderMaterial;
  private history: THREE.Vector3[] = [];
  /** the tail's spine: a rope that trails the bird with inertia (verlet) */
  private rope: THREE.Vector3[] = [];
  private ropePrev: THREE.Vector3[] = [];
  private yaw = 0;
  private tmpQ = new THREE.Quaternion();
  private phase = 0;
  private burst = false;
  private tipLocal: THREE.Vector3[] = [];
  private tmp = V();

  /** the second eye (on the far side of the head), when the bird has two (PYRATHOS) */
  private eyes2: THREE.Mesh[] = [];

  constructor(
    private layer: GLLayer,
    readonly palette: PhoenixPalette = 'fire',
    /** twoEyes: an eye on both sides of the head, each shown when its side faces us
     *  (the Never-Ending Hat's phoenix keeps its one, as it always had) */
    opts: { twoEyes?: boolean } = {},
  ) {
    const defines: Record<string, string> = palette === 'storm' ? { STORM: '1' } : palette === 'inferno' ? { INFERNO: '1' } : {};
    const geo = new THREE.PlaneGeometry(1, 1, 1, 6);
    geo.translate(0, 0.5, 0);
    const n = this.feathers.length;
    this.order = this.feathers.map((_, i) => i);
    this.depth = new Float32Array(n);
    this.mats = this.feathers.map(() => new THREE.Matrix4());
    this.seedA = new Float32Array(n);
    this.heatA = new Float32Array(n);
    this.curlA = new Float32Array(n);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(this.seedA, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aHeat', new THREE.InstancedBufferAttribute(this.heatA, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aCurl', new THREE.InstancedBufferAttribute(this.curlA, 1).setUsage(THREE.DynamicDrawUsage));
    this.featherMat = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: FEATHER_VS,
        fragmentShader: FEATHER_FS,
        defines,
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh = new THREE.InstancedMesh(geo, this.featherMat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.root.add(this.mesh);

    // the shaded body and head under the feathers (they write depth, so the far
    // wing passes behind the body)
    const coreMat = (heat: number, filigree = true) =>
      premulBlend(
        new THREE.ShaderMaterial({ vertexShader: CORE_VS, fragmentShader: CORE_FS, defines: filigree ? { ...defines, FILIGREE: '1' } : defines, uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uHeat: { value: heat } }, depthWrite: true, depthTest: true }),
      );
    this.coreMat = coreMat(0.72);
    this.headMat = coreMat(0.86);
    const sphere = new THREE.SphereGeometry(1, 24, 16);
    const body = new THREE.Mesh(sphere, this.coreMat);
    body.position.set(-0.04, 0.02, 0);
    body.scale.set(0.4, 0.12, 0.12);
    const neck = new THREE.Mesh(sphere, this.coreMat);
    neck.position.set(0.34, 0.09, 0);
    neck.scale.set(0.15, 0.065, 0.065);
    neck.rotation.z = 0.55;
    // a long, raptor-like head
    const head = new THREE.Mesh(sphere, this.headMat);
    head.position.set(0.53, 0.175, 0);
    head.scale.set(0.12, 0.072, 0.066);
    head.rotation.z = -0.12;
    this.cores.push(body, neck, head);
    for (const c of this.cores) this.root.add(c);
    // a hooked, shaded beak: upper bill curving down over a smaller lower bill
    this.beakMat = coreMat(0.97, false);
    const upper = new THREE.ConeGeometry(0.03, 0.15, 14);
    upper.rotateZ(-Math.PI / 2);
    upper.translate(0.075, 0, 0);
    this.beak = new THREE.Mesh(upper, this.beakMat);
    this.beak.position.set(0.615, 0.17, 0);
    this.beak.rotation.z = -0.42;
    this.beak.scale.set(1, 0.85, 0.8);
    this.root.add(this.beak);
    this.jaw = new THREE.Mesh(upper, this.beakMat);
    this.jaw.position.set(0.61, 0.155, 0);
    this.jaw.rotation.z = -0.2;
    this.jaw.scale.set(0.6, 0.5, 0.65);
    this.root.add(this.jaw);
    // eye: a dark eye-line, an amber iris and a pupil
    this.eyeRing = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), premulBlend(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.015, 0.01) })));
    this.eyeRing.position.set(0.565, 0.188, 0.05);
    this.eyeRing.scale.set(1.45, 0.62, 0.4);
    this.eyeRing.rotation.z = -0.15;
    this.eyeRing.renderOrder = 4;
    this.root.add(this.eyeRing);
    this.eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 14, 10),
      premulBlend(new THREE.MeshBasicMaterial({ color: palette === 'storm' ? new THREE.Color(1.6, 2.6, 4.0) : palette === 'inferno' ? new THREE.Color(1.8, 0.35, 0.05) : new THREE.Color(1.5, 0.7, 0.08) })),
    );
    this.eye.position.set(0.568, 0.19, 0.062);
    this.eye.renderOrder = 5;
    this.root.add(this.eye);
    this.pupil = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), premulBlend(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.01, 0.01) })));
    this.pupil.position.set(0.572, 0.19, 0.075);
    this.pupil.renderOrder = 6;
    this.root.add(this.pupil);
    if (opts.twoEyes) {
      // the same eye mirrored onto the other side of the head
      for (const o of [this.eyeRing, this.eye, this.pupil]) {
        const m = new THREE.Mesh(o.geometry, (o.material as THREE.Material).clone());
        m.position.copy(o.position).setZ(-o.position.z);
        m.rotation.copy(o.rotation);
        m.scale.copy(o.scale);
        m.renderOrder = o.renderOrder;
        this.root.add(m);
        this.eyes2.push(m);
      }
    }
    this.root.rotation.order = 'YZX';

    for (let i = 0; i < TAILS; i++) {
      const r = new Ribbon(34, i * 1.7, 0.92 - Math.abs(i - (TAILS - 1) / 2) * 0.03, defines);
      this.tails.push(r);
      this.world.add(r.mesh);
    }
    this.embers = new Embers(layer.tier >= 2 ? 900 : layer.tier === 1 ? 600 : 300, defines);
    this.world.add(this.embers.points);
    this.glowMat = premulBlend(
      new THREE.ShaderMaterial({ vertexShader: RIBBON_VS, fragmentShader: GLOW_FS, defines, uniforms: { uTime: { value: 0 }, uGlow: { value: 0 }, uBall: { value: 0 } }, depthWrite: false, depthTest: false }),
    );
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.glowMat);
    this.glow.renderOrder = -3;
    this.world.add(this.glow);
    layer.add(this.world);
    layer.add(this.root);
    layer.prewarm(this.world);
    layer.prewarm(this.root);
    // unseen until its first pose: a spell can make it ahead of time, so its shaders link
    // beside the show and its first frame never waits for them
    this.world.visible = false;
    this.root.visible = false;
  }

  // ---- the wing rig, in bird units (x forward, y up, z toward the near side)
  private wing(side: number, flap: number, spread: number, display = 0) {
    // while it displays (upright, facing us) the beat is slow and shallow and the
    // wings are swept forward, which raises them high above its head
    const amp = 1 - 0.65 * display;
    const e0 = spread * (0.62 * amp * Math.sin(flap) + 0.18) + (1 - spread) * 0.15;
    const e1 = e0 + spread * 0.38 * amp * Math.sin(flap - 0.7);
    const e2 = e1 + spread * 0.45 * amp * Math.sin(flap - 1.4);
    const sw = [
      THREE.MathUtils.lerp(1.25, 0.12, spread) - 0.85 * display * spread,
      THREE.MathUtils.lerp(2.75, -0.12, spread) - 0.35 * display * spread,
      THREE.MathUtils.lerp(0.9, 0.42, spread) + 0.1 * Math.sin(flap - 1.2) + 0.25 * display * spread,
    ];
    const el = [e0, e1, e2];
    const L = [0.3, 0.42, 0.36];
    const J = [V(0.12, 0.07, 0.06 * side)];
    const d: THREE.Vector3[] = [];
    let swAcc = 0;
    for (let i = 0; i < 3; i++) {
      swAcc = i === 0 ? sw[0] : i === 1 ? sw[0] * 0.2 + sw[1] * 0.8 - 0.9 * (1 - spread) : swAcc * 0.35 + sw[2];
      const dir = V(-Math.sin(swAcc) * Math.cos(el[i]), Math.sin(el[i]), side * Math.cos(swAcc) * Math.cos(el[i])).normalize();
      d.push(dir);
      J.push(J[i].clone().addScaledVector(dir, L[i]));
    }
    // chord (where the feathers trail) and the wing's normal, per bone
    const back = V(-1, -0.12, 0);
    const f = d.map((di) => {
      const c = back.clone().addScaledVector(di, -back.dot(di));
      if (c.lengthSq() < 0.04) c.set(0, -1, 0).addScaledVector(di, -di.y);
      return c.normalize();
    });
    const n = d.map((di, i) => V().crossVectors(di, f[i]).normalize());
    return { J, d, f, n };
  }

  /** the tip of the beak on stage (px), for a breath or a strike from it */
  beakTip() {
    this.root.updateMatrixWorld(true);
    const w = V(0.7, 0.13, 0).applyMatrix4(this.root.matrixWorld);
    w.project(this.layer.camera);
    return { x: ((w.x + 1) / 2) * this.layer.w, y: ((1 - w.y) / 2) * this.layer.h };
  }

  update(p: PhoenixPose) {
    this.world.visible = true;
    this.root.visible = true;
    const L = this.layer;
    const S = p.size;
    const e = p.e;
    const t = p.t;
    // choreography: a fireball, a burst, wings unfolding, flight
    const ball = e < 0.75 ? smooth(0, 0.45, e) * (1 - smooth(0.5, 0.75, e)) : 0;
    const shown = smooth(0.42, 0.72, e);
    const spread = clamp(easeOutBack(clamp((e - 0.5) / 0.8)), 0, 1.08);
    this.phase += p.dt * (e < 1.3 ? 5.0 : 6.4);
    const flap = this.phase;
    const alpha = p.alpha * shown;

    // ---- place the bird: position, a real turn (yaw), pitch into the climb, roll toward us
    const facing = Math.cos(p.heading) < -0.05 ? -1 : 1;
    // it is born facing us, wings raised wide, then turns into its flight
    const display = Math.max(1 - smooth(1.35, 1.9, e), clamp(p.display ?? 0));
    const yawTo = facing > 0 ? 0 : -Math.PI; // turns always swing through facing us
    this.yaw = e < 0.6 ? yawTo : this.yaw + (yawTo - this.yaw) * clamp(p.dt * 3.5);
    L.toWorld(p.x, p.y, this.root.position);
    this.root.position.y += -Math.sin(flap) * 0.05 * S * clamp(spread);
    this.root.rotation.set(0.5 * Math.cos(this.yaw), this.yaw, clamp(-Math.sin(p.heading), -0.6, 0.6) * 0.75, 'YZX');
    // the display pose: standing up in the air, breast toward us, head high
    if (display > 0.001) {
      this.tmpQ.setFromEuler(this.root.rotation);
      this.root.quaternion.copy(DISPLAY_Q).slerp(this.tmpQ, 1 - display);
    }
    this.root.scale.setScalar(S);
    this.root.updateMatrixWorld(true);
    const mw = this.root.matrixWorld.elements;

    // ---- feathers on the rig
    const wings: Record<number, ReturnType<PhoenixGL['wing']>> = { [-1]: this.wing(-1, flap, clamp(spread), display), [1]: this.wing(1, flap, clamp(spread), display) };
    const over = Math.max(0, spread - 1); // the overshoot of the unfolding flares the feathers
    this.tipLocal.length = 0;
    const neckA = V(0.28, 0.06, 0);
    const neckB = V(0.46, 0.15, 0);
    this.feathers.forEach((f, i) => {
      let root: THREE.Vector3;
      let dir: THREE.Vector3;
      let nrm: THREE.Vector3;
      if (f.seg <= 2) {
        const w = wings[f.side];
        root = w.J[f.seg].clone().lerp(w.J[f.seg + 1], f.t);
        const fan = f.fan * (0.35 + 0.65 * clamp(spread)) + over * 0.6;
        dir = w.f[f.seg].clone().multiplyScalar(Math.cos(fan)).addScaledVector(w.d[f.seg], Math.sin(fan));
        nrm = w.n[f.seg].clone();
        dir.addScaledVector(nrm, Math.sin(t * 9 + f.seed * 20) * 0.035).normalize();
        root.addScaledVector(nrm, f.lift * f.side);
        if (f.seg === 2 && f.fan > 0.6) this.tipLocal.push(root.clone().addScaledVector(dir, f.len * 0.85));
      } else if (f.seg === 3) {
        const x = THREE.MathUtils.lerp(0.26, -0.42, f.t);
        const r = 0.12 * Math.sin(Math.PI * (0.12 + 0.88 * f.t)) + 0.02;
        const c = Math.cos(f.theta);
        const s = Math.sin(f.theta);
        root = V(x, 0.02 + r * c, r * s);
        nrm = V(0, c, s);
        dir = V(-1, 0.25 * c - 0.05, 0.25 * s).normalize();
      } else if (f.seg === 4) {
        const pnt = neckA.clone().lerp(neckB, f.t);
        const r = 0.065 - f.t * 0.01;
        const c = Math.cos(f.theta);
        const s = Math.sin(f.theta);
        root = V(pnt.x, pnt.y + r * c, r * s);
        nrm = V(0, c, s);
        dir = V(-1, -0.3 + 0.2 * c, 0.2 * s).normalize();
      } else if (f.seg === 6) {
        // head: from the crown back toward the nape
        const hx = 0.54 - f.t * 0.09;
        const c = Math.cos(f.theta);
        const s = Math.sin(f.theta);
        root = V(hx, 0.175 + 0.06 * c, 0.055 * s);
        nrm = V(0.2, c, s).normalize();
        dir = V(-1, 0.1 * c - 0.15, 0.25 * s).normalize();
      } else {
        root = V(0.5 - f.t * 0.06, 0.23, (f.t - 0.5) * 0.05);
        nrm = V(0, 0, 1);
        const a = 2.6 - f.t * 0.6 + Math.sin(t * 4 + f.seed) * 0.05;
        dir = V(Math.cos(a), Math.sin(a), 0);
      }
      const x = V().crossVectors(dir, nrm).normalize();
      this.mats[i].set(x.x * f.wid, dir.x * f.len, nrm.x, root.x, x.y * f.wid, dir.y * f.len, nrm.y, root.y, x.z * f.wid, dir.z * f.len, nrm.z, root.z, 0, 0, 0, 1);
      // depth of the feather's middle, toward the camera (world z)
      const mx = root.x + dir.x * f.len * 0.5;
      const my = root.y + dir.y * f.len * 0.5;
      const mz = root.z + dir.z * f.len * 0.5;
      this.depth[i] = mw[2] * mx + mw[6] * my + mw[10] * mz;
    });
    // back to front, so near feathers cover far ones and coverts sit on the flight feathers
    this.order.sort((a, b) => this.depth[a] - this.depth[b]);
    for (let k = 0; k < this.order.length; k++) {
      const i = this.order[k];
      const f = this.feathers[i];
      this.mesh.setMatrixAt(k, this.mats[i]);
      this.seedA[k] = f.seed;
      this.heatA[k] = f.heat;
      this.curlA[k] = f.curl;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const name of ['aSeed', 'aHeat', 'aCurl']) (this.mesh.geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    this.featherMat.uniforms.uTime.value = t;
    this.featherMat.uniforms.uAlpha.value = alpha;
    for (const m of [this.coreMat, this.headMat, this.beakMat]) {
      m.uniforms.uTime.value = t;
      m.uniforms.uAlpha.value = alpha;
    }
    for (const o of [this.eyeRing, this.eye, this.pupil]) (o.material as THREE.MeshBasicMaterial).opacity = alpha;
    if (this.eyes2.length) {
      // each eye shows unless its side of the head is turned away from us (facing us in
      // the display pose both are seen; in profile only the near one)
      const side = this.tmp.set(0, 0, 1).transformDirection(this.root.matrixWorld).z;
      const near = THREE.MathUtils.smoothstep(side, -0.45, -0.15);
      const far = THREE.MathUtils.smoothstep(-side, -0.45, -0.15);
      for (const o of [this.eyeRing, this.eye, this.pupil]) (o.material as THREE.MeshBasicMaterial).opacity = alpha * near;
      for (const o of this.eyes2) (o.material as THREE.MeshBasicMaterial).opacity = alpha * far;
    }

    // ---- the tail follows the bird's real path through the air
    const tailRoot = this.root.localToWorld(V(-0.4, 0.0, 0));
    const backDir = this.root.localToWorld(V(-1.4, -0.15, 0)).sub(tailRoot);
    backDir.z = 0;
    backDir.normalize();
    this.history.unshift(tailRoot.clone().setZ(0));
    if (this.history.length > 90) this.history.pop();
    this.stepRope(tailRoot.setZ(0), backDir, S, p.dt, e < 0.8);
    const tailA = alpha * smooth(0.6, 0.9, e);
    for (let k = 0; k < this.tails.length; k++) {
      const r = this.tails[k];
      const mid = (TAILS - 1) / 2;
      const len = S * (1.3 + 0.5 * (1 - Math.abs(k - mid) / mid) + 0.12 * Math.sin(k * 2.3));
      const base = this.ropeAlong(len, r.n);
      const spreadK = (k - mid) / mid;
      const pts = base.map((q, j) => {
        const u = j / (base.length - 1);
        const nxt = base[Math.min(base.length - 1, j + 1)];
        const prv = base[Math.max(0, j - 1)];
        const tx = nxt.x - prv.x;
        const ty = nxt.y - prv.y;
        const l = Math.hypot(tx, ty) || 1;
        // fan out, sway, and curl at the ends like wisps of flame
        const off = spreadK * S * (0.03 + 0.34 * Math.pow(u, 1.3)) + Math.sin(u * 6 - t * 4 + k * 1.3) * S * 0.05 * u + Math.sin(u * 11 - t * 3 + k * 2.1) * S * 0.07 * u * u * u;
        return V(q.x + (-ty / l) * off, q.y + (tx / l) * off - u * u * S * 0.1, 0);
      });
      r.set(pts, (u) => S * (0.035 + 0.045 * smooth(0.5, 0.85, u)));
      r.mat.uniforms.uTime.value = t;
      r.mat.uniforms.uAlpha.value = tailA;
    }

    // ---- embers: shed from the wing tips and the tail; a burst when it is born
    const tierK = L.tier >= 2 ? 1 : L.tier === 1 ? 0.6 : 0.35;
    if (!this.burst && e > 0.5) {
      this.burst = true;
      const c = this.root.position;
      for (let i = 0; i < 120 * tierK; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 120 + Math.random() * 480;
        this.embers.spawn(c, Math.cos(a) * v, Math.sin(a) * v, 0.6 + Math.random() * 0.9, 5 + Math.random() * 8);
      }
    }
    if (alpha > 0.05) {
      const count = Math.floor(70 * tierK * p.dt + Math.random());
      for (let i = 0; i < count; i++) {
        if (this.tipLocal.length && Math.random() < 0.5) {
          const tl = this.tipLocal[(Math.random() * this.tipLocal.length) | 0];
          this.embers.spawn(this.root.localToWorld(tl.clone()).setZ(0), (Math.random() - 0.5) * 60, (Math.random() - 0.3) * 60, 0.5 + Math.random() * 0.8, 3 + Math.random() * 5);
        } else {
          const h = this.history[Math.min(this.history.length - 1, (Math.random() * 30) | 0)];
          if (h) this.embers.spawn(h.clone().add(this.tmp.set((Math.random() - 0.5) * S * 0.4, (Math.random() - 0.5) * S * 0.4, 0)), (Math.random() - 0.5) * 50, -Math.random() * 30, 0.6 + Math.random() * 1.0, 3 + Math.random() * 5);
        }
      }
    }
    if (ball > 0.02) {
      // the fireball draws sparks inward, spiralling
      const c = this.root.position;
      for (let i = 0; i < 3 * tierK + 1; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = S * (0.6 + Math.random() * 0.5);
        this.embers.spawn(this.tmp.set(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 0), -Math.cos(a) * r * 2 - Math.sin(a) * 120, -Math.sin(a) * r * 2 + Math.cos(a) * 120, 0.45, 4 + Math.random() * 4);
      }
    }
    this.embers.mat.uniforms.uScale.value = L.dist * L.pixelRatio;
    this.embers.update(p.dt, t);

    // ---- a soft halo and the birth fireball, in world space around the bird
    L.toWorld(p.x, p.y, this.glow.position);
    this.glow.position.z = -S;
    const gs = S * (ball > 0.02 ? 2.6 : 3.4);
    this.glow.scale.set(gs, gs, 1);
    this.glowMat.uniforms.uTime.value = t;
    this.glowMat.uniforms.uGlow.value = p.alpha * (0.6 * shown + ball * 0.5 + Math.max(0, 1 - Math.abs(e - 0.55) * 6) * 0.8);
    this.glowMat.uniforms.uBall.value = ball;
  }

  /**
   * The tail spine as a rope: its first point is pinned to the bird; the rest keep
   * their momentum, are held at a fixed spacing and are pulled gently back behind
   * the bird. It swings and trails like a real long tail, without the corners of a
   * recorded path.
   */
  private stepRope(anchor: THREE.Vector3, back: THREE.Vector3, S: number, dt: number, settle = false) {
    const N = 26;
    const seg = (S * 1.85) / (N - 1);
    // while the bird is still growing out of the fireball the tail just hangs behind it
    if (this.rope.length !== N || settle) {
      this.rope = [];
      this.ropePrev = [];
      for (let i = 0; i < N; i++) {
        const q = anchor.clone().addScaledVector(back, seg * i);
        this.rope.push(q);
        this.ropePrev.push(q.clone());
      }
    }
    const h = Math.min(dt, 1 / 30);
    for (let i = 1; i < N; i++) {
      const q = this.rope[i];
      const v = q.clone().sub(this.ropePrev[i]).multiplyScalar(0.9);
      this.ropePrev[i].copy(q);
      // a pull toward its rest place behind the bird, and a little sag
      const rest = anchor.clone().addScaledVector(back, seg * i);
      q.add(v).addScaledVector(rest.sub(q), Math.min(1, h * (2.2 + 4 / i))).add(this.tmp.set(0, -S * 0.25 * h * h * 60, 0));
    }
    this.rope[0].copy(anchor);
    this.ropePrev[0].copy(anchor);
    for (let it = 0; it < 3; it++)
      for (let i = 1; i < N; i++) {
        const a = this.rope[i - 1];
        const b = this.rope[i];
        const d = b.clone().sub(a);
        const l = d.length() || 1;
        b.copy(a).addScaledVector(d, seg / l);
      }
  }

  /** n points spaced along the first `len` of the rope */
  private ropeAlong(len: number, n: number) {
    const total = this.along(this.rope, V(-1, 0, 0), len, n);
    return smoothPath(total, 3);
  }

  /** points every `len / (n-1)` along a recorded path, continued straight back past its end */
  private along(hist: THREE.Vector3[], back: THREE.Vector3, len: number, n: number) {
    const out: THREE.Vector3[] = [];
    const step = len / (n - 1);
    let seg = 0;
    let segPos = 0;
    let cur = hist[0] ? hist[0].clone() : this.root.position.clone();
    out.push(cur.clone());
    for (let i = 1; i < n; i++) {
      let need = step;
      while (need > 0) {
        if (seg < hist.length - 1) {
          const a = hist[seg];
          const b = hist[seg + 1];
          const sl = a.distanceTo(b);
          const left = sl - segPos;
          if (left >= need) {
            segPos += need;
            cur = a.clone().lerp(b, sl > 0 ? segPos / sl : 0);
            need = 0;
          } else {
            need -= left;
            seg++;
            segPos = 0;
            cur = b.clone();
          }
        } else {
          cur = cur.clone().addScaledVector(back, need);
          need = 0;
        }
      }
      out.push(cur.clone());
    }
    return out;
  }

  dispose() {
    this.layer.remove(this.root);
    this.layer.remove(this.world);
    this.mesh.geometry.dispose();
    this.featherMat.dispose();
    this.cores[0].geometry.dispose();
    this.coreMat.dispose();
    this.headMat.dispose();
    this.beak.geometry.dispose();
    this.beakMat.dispose();
    for (const o of [this.eyeRing, this.eye, this.pupil]) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    for (const o of this.eyes2) (o.material as THREE.Material).dispose();
    for (const r of this.tails) r.dispose();
    this.embers.dispose();
    this.glow.geometry.dispose();
    this.glowMat.dispose();
  }
}
