/**
 * The phoenix, in real 3D on the WebGL layer.
 *
 * - A wing rig: shoulder → elbow → wrist → tip, three bones per wing. The flap is a
 *   wave that runs out along the wing (each joint lags the one before), and the
 *   bones fold back when the wings close.
 * - About 230 individual flame feathers on that rig (primaries, secondaries,
 *   two covert rows, body, neck, head and crest). They are instanced quads, each
 *   with a procedural feather shader: rachis, barbs, split vanes and flame licking
 *   off the edges.
 * - Seven long tail plumes and two wing-tip trails. These are ribbons that follow
 *   the bird's real path through the air.
 * - Embers shed from the feathers, a glowing body core, a birth fireball and bloom.
 *
 * Everything is additive light on a black, screen-blended layer, so it adds to the
 * camera image like real fire.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { FIRE_GLSL, NOISE_GLSL } from '../shaders/fireGlsl';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

// ---------------------------------------------------------------- shaders
const FEATHER_VS = /* glsl */ `
attribute float aSeed;
attribute float aHeat;
attribute float aCurl;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vHeat;
void main() {
  vUv = uv;
  vSeed = aSeed;
  vHeat = aHeat;
  // feathers curve like flame filigree, more toward the tip, and sway
  vec3 p = position;
  float y = p.y;
  p.x += (aCurl + sin(uTime * 3.0 + aSeed * 5.0) * 0.06) * y * y;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}
`;
const FEATHER_FS = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uGain;
varying vec2 vUv;
varying float vSeed;
varying float vHeat;
${NOISE_GLSL}
${FIRE_GLSL}
void main() {
  float x = vUv.x - 0.5;
  float y = vUv.y;
  float ax = abs(x);
  float t = uTime;
  // vane outline: a real feather's shape, asymmetric, pointed tip
  float yy = clamp(y / 0.84, 0.0, 1.0);
  float prof = 0.33 * pow(sin(3.14159 * yy), 0.5) * (1.0 - 0.3 * yy);
  prof *= x > 0.0 ? 1.0 : 0.78;
  float n = fbm(vec2(x * 5.0 + vSeed * 13.0, y * 4.0 - t * 2.4 + vSeed * 7.0));
  float edge = prof + (n - 0.5) * 0.1 * (0.35 + y);
  float inside = smoothstep(edge, edge - 0.05, ax);
  // barbs: fine lines angled toward the tip, and gaps where the vane splits
  float barbs = 0.8 + 0.2 * sin((y - ax * 0.85) * 95.0 + vSeed * 6.0);
  float split = smoothstep(0.62, 0.7, vnoise(vec2((y - ax * 0.85) * 13.0 + vSeed * 3.0, vSeed * 9.0)));
  float rachis = smoothstep(0.02 * (1.0 - y) + 0.005, 0.0, ax) * step(y, 0.88);
  // flame licking off the edge and the tip
  float lick = fbm(vec2(x * 3.5 + vSeed * 4.0, y * 2.6 - t * 3.6));
  float outside = (1.0 - inside) * smoothstep(edge + 0.04 + 0.16 * lick, edge, ax) * (0.25 + 0.75 * y);
  float tip = smoothstep(1.0, 0.74, y + (lick - 0.5) * 0.35);
  float rim = smoothstep(edge - 0.09, edge - 0.02, ax) * inside;
  float body = inside * barbs * (1.0 - split * 0.4) * (0.75 + 0.25 * vnoise(vec2(y * 9.0, vSeed))) + rim * 0.5;
  float a = (body + outside * 0.6 + rachis * 0.8) * tip * smoothstep(0.0, 0.08, y);
  float heat = vHeat * 0.88 - 0.08 - y * 0.75 + rachis * 0.45 + (n - 0.5) * 0.35 - ax * 0.9 - outside * 0.35 + rim * 0.15;
  vec3 col = fireColor(heat);
  float I = a * (0.55 + 0.6 * clamp(heat, 0.0, 1.3)) * uAlpha * uGain;
  gl_FragColor = vec4(col * I, 1.0);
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
uniform float uStyle; // 0 tail plume, 1 wing-tip trail
varying vec2 vUv;
${NOISE_GLSL}
${FIRE_GLSL}
void main() {
  float x = vUv.x - 0.5;
  float y = vUv.y; // 0 at the bird, 1 at the end
  float ax = abs(x);
  float t = uTime;
  float n = fbm(vec2(x * 3.0 + uSeed, y * 7.0 - t * 3.2 + uSeed * 2.0));
  float spine = smoothstep(0.07, 0.0, ax);
  float inside = smoothstep(0.5, 0.18 + 0.25 * n, ax);
  float fringe = 0.55 + 0.45 * sin((y * 1.0 - ax * 0.5) * 140.0 + uSeed * 4.0);
  float a;
  float heat = uHeat * 0.9 - 0.05 - y * 0.75 + spine * 0.35 + (n - 0.5) * 0.45;
  if (uStyle < 0.5) {
    // a plume: spine + fringed vanes, and an "eye" near the end like a tail feather
    vec2 q = vec2(x, (y - 0.9) * 2.4);
    float d = length(q);
    float eye = smoothstep(0.26, 0.17, d) * smoothstep(0.06, 0.13, d) + smoothstep(0.08, 0.0, d) * 0.9;
    a = inside * fringe * (0.45 + spine) * (1.0 - smoothstep(0.75, 0.86, y) * 0.6) + eye * 1.1;
    heat += eye * 0.3;
    a *= smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.95, y);
  } else {
    a = inside * (0.5 + 0.5 * n) * pow(1.0 - y, 1.6) * smoothstep(0.0, 0.05, y);
  }
  float I = a * (0.4 + 0.7 * clamp(heat, 0.0, 1.3)) * uAlpha;
  gl_FragColor = vec4(fireColor(heat) * I, 1.0);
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
${FIRE_GLSL}
void main() {
  float rim = 1.0 - abs(dot(vN, vV));
  float n = fbm(vec2(vP.x * 3.0 - uTime * 1.8, vP.y * 3.0 + vP.z * 2.0 + uTime * 0.7));
  float heat = uHeat + 0.25 * n - rim * 0.35;
  float I = (0.12 + 0.7 * pow(rim, 2.0)) * (0.6 + 0.6 * n) * uAlpha;
  gl_FragColor = vec4(fireColor(heat) * I, 1.0);
}
`;

const GLOW_VS = RIBBON_VS;
const GLOW_FS = /* glsl */ `
uniform float uTime;
uniform float uGlow;
uniform float uBall;
varying vec2 vUv;
${NOISE_GLSL}
${FIRE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  // a soft halo of light around the bird
  vec3 col = fireColor(0.75) * exp(-r * r * 7.0) * uGlow * 0.55;
  // the birth fireball: a swirling ball of flame
  if (uBall > 0.001) {
    float ang = atan(p.y, p.x);
    float n = fbm(vec2(ang * 1.6 + uTime * 2.6 + r * 3.0, r * 5.0 - uTime * 4.0));
    float R = 0.42 * uBall;
    float ball = smoothstep(R * (1.0 + 0.55 * n), R * 0.2, r);
    col += fireColor(1.25 - r / max(R, 0.01) * 0.8 + n * 0.3) * ball * 1.6;
  }
  gl_FragColor = vec4(col, 1.0);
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
${FIRE_GLSL}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float core = exp(-r * r * 5.0);
  float heat = 1.2 - vAge * 1.1;
  float fade = smoothstep(1.0, 0.6, vAge) * smoothstep(0.0, 0.05, vAge);
  gl_FragColor = vec4(fireColor(heat) * core * fade * 1.4, 1.0);
}
`;

// ---------------------------------------------------------------- feather layout
interface Feather {
  /** -1 / 1 wing side; 0 body */
  side: number;
  /** wing bone 0..2, or 3 body, 4 neck/head, 5 crest */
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
}

function layout(): Feather[] {
  const out: Feather[] = [];
  const rnd = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  })();
  const add = (f: Partial<Feather>) =>
    out.push({ side: 0, seg: 0, t: 0, len: 0.3, wid: 0.2, heat: 1, seed: rnd() * 10, fan: 0, lift: 0, theta: 0, ...f });
  for (const side of [-1, 1]) {
    // primaries: the long fingered feathers of the hand, fanning out to the tip
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      add({ side, seg: 2, t: 0.05 + t * 0.9, len: 0.62 + 0.18 * Math.sin(t * 2.4) - 0.12 * t * t, wid: 0.2, heat: 0.95, fan: 0.12 + t * 1.05, lift: 0 });
    }
    // secondaries along the forearm, tertials near the body
    for (let i = 0; i < 13; i++) add({ side, seg: 1, t: i / 12, len: 0.5 - 0.04 * Math.abs(i / 12 - 0.5), wid: 0.22, heat: 1.0, fan: -0.05, lift: 0.004 });
    for (let i = 0; i < 5; i++) add({ side, seg: 0, t: 0.25 + (i / 4) * 0.75, len: 0.36 + i * 0.02, wid: 0.22, heat: 1.02, fan: -0.25, lift: 0.004 });
    // greater coverts over the flight feathers
    for (let i = 0; i < 12; i++) add({ side, seg: 1, t: (i + 0.5) / 12, len: 0.27, wid: 0.2, heat: 1.12, fan: -0.02, lift: 0.012 });
    for (let i = 0; i < 8; i++) add({ side, seg: 2, t: (i + 0.5) / 8 * 0.85, len: 0.25, wid: 0.18, heat: 1.1, fan: 0.1 + i * 0.09, lift: 0.012 });
    // lesser coverts: small, hottest, along the leading edge
    for (let s = 0; s < 3; s++) for (let i = 0; i < 6; i++) add({ side, seg: s, t: (i + 0.5) / 6, len: 0.13, wid: 0.15, heat: 1.22, fan: 0.0, lift: 0.02 });
  }
  // body contour feathers
  for (let u = 0; u < 9; u++)
    for (let k = 0; k < 6; k++) add({ seg: 3, t: u / 8, theta: -2.2 + (k / 5) * 4.4 + (u % 2) * 0.35, len: 0.2 + 0.08 * Math.sin((u / 8) * Math.PI), wid: 0.17, heat: 0.98 + 0.12 * (1 - u / 8) });
  // neck and head
  for (let u = 0; u < 5; u++) for (let k = 0; k < 4; k++) add({ seg: 4, t: u / 4, theta: -1.9 + (k / 3) * 3.8, len: 0.12 - u * 0.012, wid: 0.13, heat: 1.2 });
  // crest: swept back over the head
  for (let i = 0; i < 6; i++) add({ seg: 5, t: i / 5, len: 0.2 + 0.18 * Math.sin((i / 5) * Math.PI * 0.9), wid: 0.12, heat: 1.05 });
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
    style: number,
    seed: number,
    heat: number,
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
    this.mat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VS,
      fragmentShader: RIBBON_FS,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uSeed: { value: seed }, uHeat: { value: heat }, uStyle: { value: style } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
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
  constructor(readonly max: number) {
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
    this.mat = new THREE.ShaderMaterial({
      vertexShader: EMBER_VS,
      fragmentShader: EMBER_FS,
      uniforms: { uScale: { value: 1 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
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
  /** show time, seconds (frozen while time is frozen) */
  t: number;
  dt: number;
  /** overall fade 0..1 (for the exit) */
  alpha: number;
}

export class PhoenixGL {
  private root = new THREE.Group(); // world position + yaw / pitch / roll
  private world = new THREE.Group(); // world-space things: ribbons, embers, glow
  private feathers: Feather[] = layout();
  private mesh: THREE.InstancedMesh;
  private featherMat: THREE.ShaderMaterial;
  private cores: THREE.Mesh[] = [];
  private coreMat: THREE.ShaderMaterial;
  private beak: THREE.Mesh;
  private eye: THREE.Mesh;
  private tails: Ribbon[] = [];
  private tips: Ribbon[] = [];
  private embers: Embers;
  private glow: THREE.Mesh;
  private glowMat: THREE.ShaderMaterial;
  private history: THREE.Vector3[] = [];
  private tipHist: THREE.Vector3[][] = [[], []];
  private yaw = 0;
  private phase = 0;
  private burst = false;
  private tipLocal: THREE.Vector3[] = [];
  private m = new THREE.Matrix4();
  private tmp = V();

  constructor(private layer: GLLayer) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 6);
    geo.translate(0, 0.5, 0);
    const n = this.feathers.length;
    const seed = new Float32Array(n);
    const heat = new Float32Array(n);
    const curl = new Float32Array(n);
    this.feathers.forEach((f, i) => {
      seed[i] = f.seed;
      heat[i] = f.heat;
      // flight feathers sweep back in a long curve; small ones curl either way
      const r = (f.seed % 1) - 0.5;
      curl[i] = f.seg <= 2 ? (f.len > 0.45 ? -0.35 - r * 0.25 : r * 0.5) : f.seg === 5 ? -0.5 : r * 0.6;
    });
    geo.setAttribute('aCurl', new THREE.InstancedBufferAttribute(curl, 1));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.setAttribute('aHeat', new THREE.InstancedBufferAttribute(heat, 1));
    this.featherMat = new THREE.ShaderMaterial({
      vertexShader: FEATHER_VS,
      fragmentShader: FEATHER_FS,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uGain: { value: 0.6 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.featherMat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);

    // the glowing body and head under the feathers
    this.coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VS,
      fragmentShader: CORE_FS,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uHeat: { value: 0.82 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const body = new THREE.Mesh(sphere, this.coreMat);
    body.position.set(-0.04, 0.02, 0);
    body.scale.set(0.42, 0.12, 0.12);
    const neck = new THREE.Mesh(sphere, this.coreMat);
    neck.position.set(0.36, 0.09, 0);
    neck.scale.set(0.14, 0.06, 0.06);
    neck.rotation.z = 0.5;
    const head = new THREE.Mesh(sphere, this.coreMat);
    head.position.set(0.5, 0.16, 0);
    head.scale.set(0.085, 0.065, 0.06);
    this.cores.push(body, neck, head);
    for (const c of this.cores) this.root.add(c);
    // beak and eye
    const beakGeo = new THREE.ConeGeometry(0.03, 0.11, 10);
    beakGeo.rotateZ(-Math.PI / 2);
    this.beak = new THREE.Mesh(beakGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.beak.position.set(0.6, 0.145, 0);
    this.beak.rotation.z = -0.25;
    this.root.add(this.beak);
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.2, 2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.eye.position.set(0.535, 0.18, 0.045);
    this.root.add(this.eye);
    this.root.rotation.order = 'YZX';

    for (let i = 0; i < 7; i++) {
      const r = new Ribbon(34, 0, i * 1.7, 1.0 - Math.abs(i - 3) * 0.05);
      this.tails.push(r);
      this.world.add(r.mesh);
    }
    for (let i = 0; i < 2; i++) {
      const r = new Ribbon(26, 1, 5 + i, 1.05);
      this.tips.push(r);
      this.world.add(r.mesh);
    }
    this.embers = new Embers(layer.tier >= 2 ? 1400 : layer.tier === 1 ? 800 : 400);
    this.world.add(this.embers.points);
    this.glowMat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VS,
      fragmentShader: GLOW_FS,
      uniforms: { uTime: { value: 0 }, uGlow: { value: 0 }, uBall: { value: 0 } },
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.glowMat);
    this.glow.renderOrder = -1;
    this.world.add(this.glow);
    layer.add(this.world);
    layer.add(this.root);
  }

  // ---- the wing rig, in bird units (x forward, y up, z toward the near side)
  private wing(side: number, flap: number, spread: number) {
    const e0 = spread * (0.62 * Math.sin(flap) + 0.18) + (1 - spread) * 0.15;
    const e1 = e0 + spread * 0.38 * Math.sin(flap - 0.7);
    const e2 = e1 + spread * 0.45 * Math.sin(flap - 1.4);
    // sweep back: folded wings lie along the body
    const sw = [THREE.MathUtils.lerp(1.25, 0.12, spread), THREE.MathUtils.lerp(2.75, -0.12, spread), THREE.MathUtils.lerp(0.9, 0.42, spread) + 0.1 * Math.sin(flap - 1.2)];
    const el = [e0, e1, e2];
    const L = [0.3, 0.42, 0.36];
    const J = [V(0.12, 0.07, 0.06 * side)];
    const d: THREE.Vector3[] = [];
    let swAcc = 0;
    for (let i = 0; i < 3; i++) {
      swAcc = i === 0 ? sw[0] : i === 1 ? sw[0] * 0.2 + sw[1] * 0.8 - 0.9 * (1 - spread) : swAcc * 0.35 + sw[2];
      const s = swAcc;
      const dir = V(-Math.sin(s) * Math.cos(el[i]), Math.sin(el[i]), side * Math.cos(s) * Math.cos(el[i])).normalize();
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

  update(p: PhoenixPose) {
    const L = this.layer;
    const S = p.size;
    const e = p.e;
    const t = p.t;
    // choreography: a fireball, a burst, wings unfolding, flight
    const ball = e < 0.75 ? smooth(0, 0.45, e) * (1 - smooth(0.5, 0.75, e)) : 0;
    const shown = smooth(0.42, 0.72, e);
    const spread = clamp(easeOutBack(clamp((e - 0.5) / 0.8)), 0, 1.08);
    const flapRate = e < 1.3 ? 5.2 : 6.8;
    this.phase += p.dt * flapRate;
    const flap = this.phase;
    const alpha = p.alpha * shown;

    // ---- place the bird: position, a real turn (yaw), pitch into the climb, roll toward us
    const facing = Math.cos(p.heading) < -0.05 ? -1 : 1;
    const targetYaw = facing > 0 ? 0 : Math.PI;
    this.yaw += (targetYaw - this.yaw) * clamp(p.dt * 3.5);
    const bob = -Math.sin(flap) * 0.05 * S * spread;
    L.toWorld(p.x, p.y, this.root.position);
    this.root.position.y += bob;
    this.root.rotation.y = this.yaw;
    this.root.rotation.z = clamp(-Math.sin(p.heading), -0.6, 0.6) * 0.75;
    this.root.rotation.x = 0.5 * Math.cos(this.yaw);
    this.root.scale.setScalar(S);
    this.root.updateMatrixWorld(true);

    // ---- feathers on the rig
    const wings = { [-1]: this.wing(-1, flap, clamp(spread)), [1]: this.wing(1, flap, clamp(spread)) } as Record<number, ReturnType<PhoenixGL['wing']>>;
    const over = Math.max(0, spread - 1); // the overshoot of the unfolding, flares the feathers
    this.tipLocal.length = 0;
    const neckA = V(0.3, 0.06, 0);
    const headC = V(0.5, 0.16, 0);
    this.feathers.forEach((f, i) => {
      let root: THREE.Vector3;
      let dir: THREE.Vector3;
      let nrm: THREE.Vector3;
      if (f.seg <= 2) {
        const w = wings[f.side];
        const a = w.J[f.seg];
        const b = w.J[f.seg + 1];
        root = a.clone().lerp(b, f.t);
        const fan = f.fan * (0.35 + 0.65 * clamp(spread)) + over * 0.6;
        dir = w.f[f.seg].clone().multiplyScalar(Math.cos(fan)).addScaledVector(w.d[f.seg], Math.sin(fan));
        nrm = w.n[f.seg].clone();
        // each feather flutters in the air on its own
        dir.addScaledVector(nrm, Math.sin(t * 11 + f.seed * 20) * 0.05).normalize();
        root.addScaledVector(nrm, f.lift * f.side);
        if (f.seg === 2 && f.fan > 0.6) this.tipLocal.push(root.clone().addScaledVector(dir, f.len * 0.85));
      } else if (f.seg === 3) {
        const x = THREE.MathUtils.lerp(0.28, -0.42, f.t);
        const r = 0.12 * Math.sin(Math.PI * (0.12 + 0.88 * f.t)) + 0.02;
        const c = Math.cos(f.theta);
        const s = Math.sin(f.theta);
        root = V(x, 0.02 + r * c, r * s);
        nrm = V(0, c, s);
        dir = V(-1, 0.25 * c - 0.05, 0.25 * s).normalize();
      } else if (f.seg === 4) {
        const pnt = neckA.clone().lerp(headC, f.t);
        const r = 0.06 - f.t * 0.01;
        const c = Math.cos(f.theta);
        const s = Math.sin(f.theta);
        root = V(pnt.x, pnt.y + r * c, r * s);
        nrm = V(0, c, s);
        dir = V(-1, -0.35 + 0.2 * c, 0.2 * s).normalize();
      } else {
        root = V(0.49 - f.t * 0.05, 0.21, (f.t - 0.5) * 0.04);
        nrm = V(0, 0, 1);
        const a = 2.55 - f.t * 0.55 + Math.sin(t * 4 + f.seed) * 0.06;
        dir = V(Math.cos(a), Math.sin(a), 0);
      }
      const x = V().crossVectors(dir, nrm).normalize();
      const len = f.len;
      const wid = f.wid;
      this.m.set(x.x * wid, dir.x * len, nrm.x, root.x, x.y * wid, dir.y * len, nrm.y, root.y, x.z * wid, dir.z * len, nrm.z, root.z, 0, 0, 0, 1);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.featherMat.uniforms.uTime.value = t;
    this.featherMat.uniforms.uAlpha.value = alpha;
    this.coreMat.uniforms.uTime.value = t;
    this.coreMat.uniforms.uAlpha.value = alpha;
    (this.beak.material as THREE.MeshBasicMaterial).opacity = alpha;
    (this.eye.material as THREE.MeshBasicMaterial).opacity = alpha;

    // ---- the tail follows the bird's real path through the air
    const tailRoot = this.root.localToWorld(V(-0.4, 0.0, 0));
    const backDir = this.root.localToWorld(V(-1.4, -0.15, 0)).sub(tailRoot).normalize();
    backDir.z = 0;
    backDir.normalize();
    this.history.unshift(tailRoot.clone().setZ(0));
    if (this.history.length > 90) this.history.pop();
    for (let k = 0; k < this.tails.length; k++) {
      const r = this.tails[k];
      const len = S * (1.45 + 0.4 * (1 - Math.abs(k - 3) / 3));
      const base = smoothPath(this.along(this.history, backDir, len, r.n), 3);
      const spreadK = (k - 3) / 3;
      const pts = base.map((q, j) => {
        const u = j / (base.length - 1);
        const nxt = base[Math.min(base.length - 1, j + 1)];
        const prv = base[Math.max(0, j - 1)];
        const tx = nxt.x - prv.x;
        const ty = nxt.y - prv.y;
        const l = Math.hypot(tx, ty) || 1;
        const off = spreadK * S * (0.03 + 0.28 * Math.pow(u, 1.3)) + Math.sin(u * 6 - t * 4 + k * 1.3) * S * 0.06 * u;
        return V(q.x + (-ty / l) * off, q.y + (tx / l) * off - u * u * S * 0.1, 0);
      });
      r.set(pts, (u) => S * (0.03 + 0.025 * smooth(0.78, 0.92, u) * (1 - smooth(0.95, 1, u))) * (0.7 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1))));
      r.mat.uniforms.uTime.value = t;
      r.mat.uniforms.uAlpha.value = alpha * 0.9;
    }
    // ---- wing-tip trails
    const tipIdx = [this.tipLocal.length > 0 ? 0 : -1, this.tipLocal.length - 1];
    for (let s = 0; s < 2; s++) {
      const hist = this.tipHist[s];
      const tl = tipIdx[s] >= 0 ? this.tipLocal[tipIdx[s]] : null;
      if (tl) hist.unshift(this.root.localToWorld(tl.clone()).setZ(0));
      if (hist.length > 22) hist.pop();
      const pts = smoothPath(this.along(hist, backDir, S * 0.55, this.tips[s].n), 2);
      this.tips[s].set(pts, (u) => S * 0.045 * (1 - u));
      this.tips[s].mat.uniforms.uTime.value = t;
      this.tips[s].mat.uniforms.uAlpha.value = alpha * 0.8;
    }

    // ---- embers: shed from the feathers and the tail; a burst when it is born
    const tierK = L.tier >= 2 ? 1 : L.tier === 1 ? 0.6 : 0.35;
    if (!this.burst && e > 0.5) {
      this.burst = true;
      const c = this.root.position;
      for (let i = 0; i < 160 * tierK; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 120 + Math.random() * 520;
        this.embers.spawn(c, Math.cos(a) * v, Math.sin(a) * v, 0.6 + Math.random() * 1.0, 6 + Math.random() * 10);
      }
    }
    if (alpha > 0.05) {
      const count = Math.floor(70 * tierK * p.dt + Math.random());
      for (let i = 0; i < count; i++) {
        if (this.tipLocal.length && Math.random() < 0.55) {
          const tl = this.tipLocal[(Math.random() * this.tipLocal.length) | 0];
          this.embers.spawn(this.root.localToWorld(tl.clone()).setZ(0), (Math.random() - 0.5) * 60, (Math.random() - 0.3) * 60, 0.5 + Math.random() * 0.9, 3 + Math.random() * 6);
        } else {
          const h = this.history[Math.min(this.history.length - 1, (Math.random() * 30) | 0)];
          if (h) this.embers.spawn(h.clone().add(this.tmp.set((Math.random() - 0.5) * S * 0.4, (Math.random() - 0.5) * S * 0.4, 0)), (Math.random() - 0.5) * 50, -Math.random() * 30, 0.6 + Math.random() * 1.2, 3 + Math.random() * 7);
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

    // ---- glow and birth fireball, in world space around the bird
    L.toWorld(p.x, p.y, this.glow.position);
    this.glow.position.z = -1;
    const gs = S * (ball > 0.02 ? 2.6 : 3.6);
    this.glow.scale.set(gs, gs, 1);
    this.glowMat.uniforms.uTime.value = t;
    this.glowMat.uniforms.uGlow.value = p.alpha * (0.45 * shown + ball * 0.5 + Math.max(0, 1 - Math.abs(e - 0.55) * 6) * 0.7);
    this.glowMat.uniforms.uBall.value = ball;
  }

  /** points every `len / (n-1)` along a recorded path, continued straight back past its end */
  private along(hist: THREE.Vector3[], back: THREE.Vector3, len: number, n: number) {
    const out: THREE.Vector3[] = [];
    const step = len / (n - 1);
    let seg = 0;
    let segPos = 0; // distance already walked inside the current segment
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
    this.beak.geometry.dispose();
    (this.beak.material as THREE.Material).dispose();
    this.eye.geometry.dispose();
    (this.eye.material as THREE.Material).dispose();
    for (const r of [...this.tails, ...this.tips]) r.dispose();
    this.embers.dispose();
    this.glow.geometry.dispose();
    this.glowMat.dispose();
  }
}
