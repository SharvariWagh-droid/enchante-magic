/**
 * The baby dragon of the Dragon Egg spell, in real 3D (WebGL), stamped into the
 * spell's 2D drawing at the right depth: its body, head and wings between the
 * inside of the shell and the shell's front (`drawBack`), then its arms gripping
 * the rim and its tail curling over the shell in front of it (`drawFront`).
 *
 * It takes the same pose as the painted 2D hatchling (rise, wings, flap, head
 * tilt / turn / nod, blink, gaze, pupil, mouth, breathing, tail sway, hop), so all
 * of the spell's behaviour (boops, yawns, sneezes, looking at your finger) drives
 * it unchanged. Model units are the egg sprite's units (the egg is 400 tall), y up,
 * +z toward the camera; the spell gives the egg's place, turn and scale on stage.
 *
 * The look: a chubby hatchling, a big round head with chubby cheeks and a short
 * muzzle, large glossy reptile eyes with slit pupils and real eyelids, little
 * curved horns, ear frills, small bat wings with a membrane the light shines
 * through, fine domed scales (3D cellular pattern), soft belly plates, a pearly
 * sheen and the colour of its own magic glowing up from the shell.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';

export interface BabyDragonColors {
  /** sRGB 0..255 */
  dark: [number, number, number];
  mid: [number, number, number];
  light: [number, number, number];
  accent: [number, number, number];
  belly: [number, number, number];
  horn: [number, number, number];
  iris: [number, number, number];
  /** its magic (css colour) */
  glow: string;
}

export interface BabyDragonPose {
  t: number;
  rise: number;
  wing: number;
  flap: number;
  tilt: number;
  yaw: number;
  nod: number;
  blink: number;
  gaze: { x: number; y: number };
  pupil: number;
  mouth: number;
  breathe: number;
  tailSway: number;
  hop: number;
  /** stage px of the egg's centre (after any flight offset) */
  x: number;
  y: number;
  /** turn on stage (rad, clockwise as on the 2D canvas) */
  angle: number;
  /** stage px per egg unit */
  scale: number;
  /** egg-space y (down) of the shell's rim at x = −50 and x = +50 */
  rimL: number;
  rimR: number;
  /** 0..1: arms and tail over the rim */
  front: number;
  /** 0..1 how strongly its magic glows */
  glowK: number;
  alpha: number;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NECK_Y = -150;
const RIM_Y = -34.2;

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

const toLin = (c: [number, number, number]) => new THREE.Color(Math.pow(c[0] / 255, 2.2), Math.pow(c[1] / 255, 2.2), Math.pow(c[2] / 255, 2.2));

// ------------------------------------------------------------------ shaders
const VS = /* glsl */ `
uniform mat4 uRootInv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vR;
varying vec3 vRN;
varying vec2 vUv;
varying vec3 vObj;
void main() {
  vUv = uv;
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vR = (uRootInv * w).xyz;
  vRN = normalize(mat3(uRootInv) * mat3(modelMatrix) * normal);
  vN = normalize(normalMatrix * normal);
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const COMMON = /* glsl */ `
uniform float uAlpha;
uniform vec3 uGlow;
uniform float uGlowK;
uniform vec4 uAO;
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
const vec3 KEY = vec3(-0.45, 0.62, 0.64);
vec3 shade(vec3 base, vec3 N, vec3 V, float specK, float gloss) {
  vec3 L = normalize(KEY);
  float d = dot(N, L);
  float wrap = max(0.0, (d + 0.45) / 1.45);
  float sky = 0.5 + 0.5 * N.y;
  vec3 col = base * (0.2 + 0.22 * sky + 0.95 * wrap);
  vec3 H = normalize(L + V);
  col += vec3(1.0, 0.97, 0.92) * pow(max(0.0, dot(N, H)), gloss) * specK;
  float fres = pow(1.0 - max(0.0, dot(N, V)), 3.0);
  // its own magic glowing up from the shell, and a soft rim of it
  col += uGlow * base * (max(0.0, -N.y) * 0.9 + fres * 1.2) * uGlowK;
  col += uGlow * fres * 0.08 * uGlowK;
  return col;
}
float aoAt(vec3 R) {
  float d = length(R - uAO.xyz);
  return 1.0 - 0.45 * (1.0 - smoothstep(uAO.w * 0.55, uAO.w * 1.25, d));
}
`;

const SKIN_FS = /* glsl */ `
uniform vec3 uDark;
uniform vec3 uMid;
uniform vec3 uLight;
uniform vec3 uBellyCol;
uniform float uBelly;
uniform float uTint;
uniform float uCell;
varying vec3 vN;
varying vec3 vV;
varying vec3 vR;
varying vec3 vRN;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
vec3 h33(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
// cellular scales: distance to the nearest and second-nearest cell, and the cell's id
vec3 cells(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int l = -1; l <= 1; l++) {
    vec3 g = vec3(float(l), float(j), float(k));
    vec3 o = h33(i + g);
    vec3 r = g + o * 0.8 + 0.1 - f;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; id = o.x; } else if (d < f2) { f2 = d; }
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 Vd = normalize(vV);
  vec3 c = cells(vR / uCell);
  float edge = c.y - c.x;
  float groove = 1.0 - smoothstep(0.02, 0.2, edge);
  float dome = clamp(1.0 - c.x * 1.1, 0.0, 1.0);
  // darker along the back and up top, lighter low on the sides
  float up = vRN.y * 0.5 + 0.5;
  vec3 base = mix(uMid, uDark, 0.25 + 0.3 * up * (1.0 - vRN.z * 0.5));
  base = mix(base, uLight, 0.18 * dome + uTint);
  base *= 0.95 + 0.1 * c.z;
  base = mix(base, uDark * 0.7, groove * 0.55);
  // belly plates down the front
  float bm = uBelly * smoothstep(0.3, 0.62, vRN.z) * (1.0 - smoothstep(30.0, 54.0, abs(vR.x)));
  float band = fract(vR.y / 21.0);
  float plateG = smoothstep(0.0, 0.14, band) * smoothstep(1.0, 0.82, band);
  vec3 plate = mix(uBellyCol, uMid, 0.38);
  plate = mix(mix(plate, uDark, 0.55), mix(plate, uBellyCol, 0.35), plateG);
  base = mix(base, plate, bm);
  float specK = mix(0.22 + 0.18 * dome, 0.12, bm) * (1.0 - groove * 0.7);
  vec3 col = shade(base, N, Vd, specK, 36.0);
  // pearly sheen
  float fres = pow(1.0 - max(0.0, dot(N, Vd)), 2.0);
  col += fres * (0.5 + 0.5 * cos(6.2831 * (fres * 1.3 + vec3(0.0, 0.33, 0.67)))) * 0.07 * (1.0 - bm);
  col *= aoAt(vR);
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

const PLAIN_FS = /* glsl */ `
uniform vec3 uCol;
uniform float uSpec;
uniform float uRidge;
varying vec3 vN;
varying vec3 vV;
varying vec3 vR;
varying vec3 vRN;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 base = uCol;
  // horns and claws: darker at the root, growth ridges
  if (uRidge > 0.0) {
    base *= mix(0.45, 1.1, smoothstep(0.0, 0.9, vUv.x));
    base *= 0.88 + 0.12 * sin(vUv.x * 60.0);
  }
  vec3 col = shade(base, N, normalize(vV), uSpec, 48.0);
  col *= aoAt(vR);
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

const MEM_FS = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uDark;
varying vec3 vN;
varying vec3 vV;
varying vec3 vR;
varying vec3 vRN;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
void main() {
  vec3 N = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) N = -N;
  // fine veins fanning out from the wrist
  float vein = smoothstep(0.9, 1.0, abs(sin(vUv.y * 38.0 + vUv.x * 3.0)));
  vec3 base = mix(uCol, uDark, 0.35 + 0.25 * vein);
  base = mix(base * 0.7, base, smoothstep(0.0, 0.8, vUv.x));
  vec3 col = shade(base, N, normalize(vV), 0.12, 20.0);
  // light through the thin skin (the key light from behind, the glow from below)
  vec3 L = normalize(KEY);
  float through = max(0.0, -dot(N, L));
  col += uCol * through * 0.5 * (1.0 - vein * 0.6) + uGlow * uGlowK * 0.25 * uCol;
  float a = uAlpha * 0.94;
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

const EYE_FS = /* glsl */ `
uniform vec3 uIris;
uniform vec3 uLid;
uniform vec3 uLidDark;
uniform vec2 uGaze;
uniform float uPupil;
uniform float uBlink;
varying vec3 vN;
varying vec3 vV;
varying vec3 vR;
varying vec3 vRN;
varying vec2 vUv;
varying vec3 vObj;
${COMMON}
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec3 d = normalize(vObj);
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  // the eyelids: the upper one comes down as it blinks, a lower one always covers a little
  float lidEdge = mix(1.05, -0.62, uBlink) - 0.22 * d.x * d.x;
  float lowEdge = -0.62 + 0.16 * d.x * d.x;
  if (d.y > lidEdge || d.y < lowEdge) {
    float k = d.y > lidEdge ? smoothstep(0.0, 0.12, d.y - lidEdge) : smoothstep(0.0, 0.1, lowEdge - d.y);
    vec3 base = mix(uLidDark, uLid, k);
    vec3 col = shade(base, N, Vd, 0.15, 30.0);
    gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
    return;
  }
  vec3 c = normalize(vec3(uGaze.x * 0.42, -uGaze.y * 0.34, 1.0));
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), c));
  vec3 up = cross(c, right);
  vec3 p = d - c * dot(d, c);
  float px = dot(p, right);
  float py = dot(p, up);
  float r = length(vec2(px, py));
  float ang = atan(py, px);
  // a golden reptile iris: fibres, a darker ring at the edge, lighter around the pupil
  float fib = 0.75 + 0.25 * sin(ang * 23.0 + sin(ang * 7.0) * 2.0) * (0.6 + 0.4 * hash(floor(ang * 9.0)));
  vec3 iris = uIris * fib * mix(1.35, 0.55, smoothstep(0.25, 0.8, r));
  iris = mix(iris, uIris * 0.12, smoothstep(0.72, 0.86, r));
  // the slit pupil (wider when it is excited)
  float w = (0.06 + 0.2 * uPupil) * sqrt(max(0.0, 1.0 - py * py / 0.42));
  float pup = 1.0 - smoothstep(w - 0.025, w + 0.02, abs(px));
  pup *= step(dot(d, c), 2.0) * (1.0 - smoothstep(0.6, 0.66, abs(py)));
  vec3 base = mix(iris, vec3(0.004, 0.002, 0.003), pup);
  // shade the top under the lid
  base *= mix(1.0, 0.35, smoothstep(lidEdge - 0.35, lidEdge, d.y));
  vec3 col = base * (0.35 + 0.65 * max(0.0, dot(N, normalize(KEY)) * 0.5 + 0.5));
  // wet, glassy: a sharp key highlight and a soft window reflection
  vec3 H = normalize(normalize(KEY) + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 160.0) * 1.6;
  col += vec3(1.0) * smoothstep(0.93, 0.97, dot(d, normalize(vec3(-0.35, 0.42, 0.84)))) * 0.9;
  col += vec3(0.9) * smoothstep(0.985, 0.995, dot(d, normalize(vec3(0.28, -0.3, 0.91)))) * 0.5;
  float fres = pow(1.0 - max(0.0, dot(N, Vd)), 3.0);
  col += uGlow * fres * 0.4 * uGlowK + vec3(0.06) * fres;
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

// ------------------------------------------------------------------ geometry helpers
function ellipsoid(seg = 32) {
  return new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
}

/** a pear-shaped torso, wider at the bottom */
function torsoGeometry() {
  const g = new THREE.SphereGeometry(1, 40, 30);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const w = 1 + 0.16 * -y;
    p.setXYZ(i, p.getX(i) * w, y, p.getZ(i) * w);
  }
  g.computeVertexNormals();
  return g;
}

/** a tapered curved tube (horns) */
function hornGeometry(points: THREE.Vector3[], r0: number, r1: number) {
  const curve = new THREE.CatmullRomCurve3(points);
  const T = 16;
  const R = 10;
  const g = new THREE.TubeGeometry(curve, T, 1, R, false);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i <= T; i++) {
    const u = i / T;
    const c = curve.getPointAt(u);
    const r = r0 + (r1 - r0) * Math.pow(u, 0.8);
    for (let j = 0; j <= R; j++) {
      const k = i * (R + 1) + j;
      const v = V(p.getX(k), p.getY(k), p.getZ(k)).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** a cone with its base at the origin, pointing along +y */
function spikeGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 10);
  g.translate(0, 0.5, 0);
  return g;
}

/** a membrane fanned out from `w` over the boundary (uv.x = distance from w, uv.y = along the boundary) */
function fanGeometry(w: THREE.Vector3, boundary: THREE.Vector3[]) {
  const pos: number[] = [];
  const uv: number[] = [];
  const n = boundary.length;
  let far = 1;
  for (const b of boundary) far = Math.max(far, b.distanceTo(w));
  // two rings: half-way and the edge, so the membrane can bow a little
  const ring = (k: number, i: number) => {
    const b = boundary[i];
    const p = w.clone().lerp(b, k);
    p.z -= Math.sin(k * Math.PI) * b.distanceTo(w) * 0.08;
    return p;
  };
  for (let i = 0; i < n - 1; i++) {
    for (let r = 0; r < 2; r++) {
      const k0 = r / 2;
      const k1 = (r + 1) / 2;
      const a = ring(k0, i);
      const b = ring(k0, i + 1);
      const c = ring(k1, i + 1);
      const d = ring(k1, i);
      const push = (q: THREE.Vector3, k: number, j: number) => {
        pos.push(q.x, q.y, q.z);
        uv.push((boundary[j].distanceTo(w) * k) / far, j / (n - 1));
      };
      if (r === 0) {
        push(w, 0, i);
        push(c, k1, i + 1);
        push(d, k1, i);
      } else {
        push(a, k0, i);
        push(b, k0, i + 1);
        push(c, k1, i + 1);
        push(a, k0, i);
        push(c, k1, i + 1);
        push(d, k1, i);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** a scalloped edge from a to b: the membrane sags in toward w between the bones */
function scallop(a: THREE.Vector3, b: THREE.Vector3, w: THREE.Vector3, sag: number, steps = 6) {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const p = a.clone().lerp(b, t);
    out.push(p.lerp(w, Math.sin(t * Math.PI) * sag));
  }
  return out;
}

/** a tube rebuilt every frame along a path (arms, tail) */
class Rope {
  readonly geometry = new THREE.BufferGeometry();
  private pos: Float32Array;
  private nor: Float32Array;
  constructor(
    private n: number,
    private m: number,
  ) {
    const verts = n * (m + 1);
    this.pos = new Float32Array(verts * 3);
    this.nor = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const idx: number[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= m; j++) {
        uv[(i * (m + 1) + j) * 2] = i / (n - 1);
        uv[(i * (m + 1) + j) * 2 + 1] = j / m;
        if (i < n - 1 && j < m) {
          const a = i * (m + 1) + j;
          const b = a + m + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setIndex(idx);
  }
  set(pts: THREE.Vector3[], radius: (u: number) => number) {
    const { n, m } = this;
    let N = V(0, 0, 1);
    const T = V();
    const B = V();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (i === 0) {
        N = Math.abs(T.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1);
      }
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const r = radius(i / (n - 1));
      for (let j = 0; j <= m; j++) {
        const th = (j / m) * Math.PI * 2;
        const cx = Math.cos(th);
        const sy = Math.sin(th);
        const nx = N.x * cx + B.x * sy;
        const ny = N.y * cx + B.y * sy;
        const nz = N.z * cx + B.z * sy;
        const k = (i * (m + 1) + j) * 3;
        this.pos[k] = pts[i].x + nx * r;
        this.pos[k + 1] = pts[i].y + ny * r;
        this.pos[k + 2] = pts[i].z + nz * r;
        this.nor[k] = nx;
        this.nor[k + 1] = ny;
        this.nor[k + 2] = nz;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }
}

function bezier(p: THREE.Vector3[], t: number) {
  const u = 1 - t;
  return V(
    u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
    u * u * u * p[0].z + 3 * u * u * t * p[1].z + 3 * u * t * t * p[2].z + t * t * t * p[3].z,
  );
}

// ------------------------------------------------------------------ the dragon
export class BabyDragonGL {
  private backScene = new THREE.Scene();
  private frontScene = new THREE.Scene();
  private root = new THREE.Group();
  private frontRoot = new THREE.Group();
  private shared: Record<string, THREE.IUniform>;
  private frontAlpha = { value: 1 };
  private materials: THREE.ShaderMaterial[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private torso: THREE.Mesh;
  private neck: THREE.Mesh;
  private headPivot = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private eyeMat: THREE.ShaderMaterial;
  private wings: THREE.Group[] = [];
  private arms: Rope[] = [];
  private hands: THREE.Group[] = [];
  private tail = new Rope(28, 12);
  private spade: THREE.Mesh;
  /** hind legs (under the shell while it sits; seen when it flies away) */
  private legs: THREE.Group[] = [];
  /** the tail hanging down in flight (when it no longer curls over the shell) */
  private flyTail = new Rope(22, 10);
  private flyTailMesh: THREE.Mesh;
  private flySpade: THREE.Mesh;
  private visible = false;

  constructor(
    private layer: GLLayer,
    colors: BabyDragonColors,
  ) {
    const dark = toLin(colors.dark);
    const mid = toLin(colors.mid);
    const light = toLin(colors.light);
    const accent = toLin(colors.accent);
    const belly = toLin(colors.belly);
    const horn = toLin(colors.horn);
    const glow = new THREE.Color(colors.glow);
    this.shared = {
      uRootInv: { value: new THREE.Matrix4() },
      uAlpha: { value: 1 },
      uGlow: { value: glow },
      uGlowK: { value: 0.5 },
      uAO: { value: new THREE.Vector4(0, 0, 0, 1) },
    };
    const skin = (belly0: number, tint: number, cell: number, alpha = this.shared.uAlpha) =>
      this.mat(SKIN_FS, { uDark: { value: dark }, uMid: { value: mid }, uLight: { value: light }, uBellyCol: { value: belly }, uBelly: { value: belly0 }, uTint: { value: tint }, uCell: { value: cell }, uAlpha: alpha });
    const plain = (col: THREE.Color, spec: number, ridge = 0, alpha = this.shared.uAlpha) => this.mat(PLAIN_FS, { uCol: { value: col }, uSpec: { value: spec }, uRidge: { value: ridge }, uAlpha: alpha });
    const body = skin(0, 0, 15);
    const headSkin = skin(0, 0, 10);
    const muzzleSkin = skin(0, 0.12, 7.5);
    const hornMat = plain(horn, 0.35, 1);
    const memMat = this.mat(MEM_FS, { uCol: { value: accent }, uDark: { value: mid } });
    memMat.side = THREE.DoubleSide;
    const mouthMat = plain(new THREE.Color(0.09, 0.006, 0.012), 0.05);
    const tongueMat = plain(new THREE.Color(0.62, 0.11, 0.2), 0.3);
    const nostrilMat = plain(dark.clone().multiplyScalar(0.25), 0);
    this.eyeMat = this.mat(EYE_FS, {
      uIris: { value: toLin(colors.iris) },
      uLid: { value: mid.clone().lerp(light, 0.15) },
      uLidDark: { value: dark.clone().multiplyScalar(0.5) },
      uGaze: { value: new THREE.Vector2() },
      uPupil: { value: 0.5 },
      uBlink: { value: 0 },
    });
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, p: THREE.Vector3, s: THREE.Vector3, r?: THREE.Euler) => {
      this.geometries.push(g);
      const o = new THREE.Mesh(g, m);
      o.position.copy(p);
      o.scale.copy(s);
      if (r) o.rotation.copy(r);
      o.frustumCulled = false;
      parent.add(o);
      return o;
    };
    const sphere = ellipsoid(36);
    const small = ellipsoid(18);
    const spike = spikeGeometry();
    this.geometries.push(sphere, small, spike);

    // ---- body
    this.torso = mesh(torsoGeometry(), skin(1, 0, 15), this.root, V(), V(88, 105, 70));
    this.neck = mesh(sphere, skin(0.8, 0, 13), this.root, V(), V(48, 52, 46));

    // ---- head
    this.root.add(this.headPivot);
    this.headPivot.add(this.head);
    const H = this.head;
    mesh(sphere, headSkin, H, V(0, 14, -6), V(80, 72, 70));
    for (const s of [-1, 1]) mesh(sphere, headSkin, H, V(s * 44, -20, 16), V(37, 32, 34));
    mesh(sphere, muzzleSkin, H, V(0, -44, 40), V(47, 33, 46));
    mesh(sphere, mouthMat, H, V(0, -62, 34), V(37, 17, 38));
    for (const s of [-1, 1]) {
      // nostrils, brows, eyes, horns, ear frills
      mesh(small, nostrilMat, H, V(s * 12, -32, 82), V(5.5, 3.6, 3.5), new THREE.Euler(0.5, 0, s * 0.5));
      mesh(sphere, headSkin, H, V(s * 40, 30, 44), V(31, 10, 17), new THREE.Euler(0.2, 0, -s * 0.24));
      mesh(sphere, this.eyeMat, H, V(s * 40, 2, 43), V(25, 25, 25), new THREE.Euler(0, s * 0.32, 0));
      const hg = hornGeometry([V(s * 30, 62, -14), V(s * 42, 96, -34), V(s * 46, 122, -66), V(s * 38, 134, -98)], 12.5, 1.6);
      mesh(hg, hornMat, H, V(), V(1, 1, 1));
      const W = V(0, 0, 0);
      const frill = fanGeometry(W, [...scallop(V(s * 44, 36, -6), V(s * 50, 4, -14), W, 0.2, 5), ...scallop(V(s * 50, 4, -14), V(s * 38, -22, -14), W, 0.2, 5), V(s * 38, -22, -14)]);
      mesh(frill, memMat, H, V(s * 70, 20, -22), V(1, 1, 1));
      // fangs
      mesh(spike, hornMat, H, V(s * 16, -66, 72), V(3, 9, 3), new THREE.Euler(0, 0, Math.PI));
    }
    // little spikes along the top of the head
    for (const [y, z, sz, rx] of [
      [84, -12, 13, -0.5],
      [76, -42, 11, -0.9],
      [60, -66, 9, -1.2],
    ] as const)
      mesh(spike, hornMat, H, V(0, y, z), V(sz * 0.42, sz, sz * 0.42), new THREE.Euler(rx, 0, 0));
    // the jaw, hinged, with the tongue
    H.add(this.jaw);
    this.jaw.position.set(0, -52, 6);
    mesh(sphere, muzzleSkin, this.jaw, V(0, -16, 32), V(41, 15, 42));
    mesh(sphere, tongueMat, this.jaw, V(0, -6, 36), V(18, 5, 24));

    // ---- wings (behind the body)
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      const R = V(0, 0, 0);
      const Wr = V(s * 70, 58, -8);
      const F = [V(s * 122, 128, -18), V(s * 156, 56, -24), V(s * 132, -12, -20)];
      const B = V(s * 24, -46, -8);
      const edge = [...scallop(F[0], F[1], Wr, 0.2), ...scallop(F[1], F[2], Wr, 0.2), ...scallop(F[2], B, Wr, 0.16), B, R];
      mesh(fanGeometry(Wr, edge), memMat, wg, V(), V(1, 1, 1));
      const bone = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => mesh(hornGeometry([a, a.clone().lerp(b, 0.5).add(V(0, 4, 0)), b], r0, r1), body, wg, V(), V(1, 1, 1));
      bone(R, Wr, 8, 5.5);
      for (const f of F) bone(Wr, f, 4.2, 1.2);
      // a little thumb claw at the wrist
      mesh(spike, hornMat, wg, Wr.clone().add(V(0, 4, 2)), V(3.4, 12, 3.4), new THREE.Euler(0, 0, -s * 0.5));
      this.root.add(wg);
      this.wings.push(wg);
    }

    // ---- hind legs and the hanging tail (for flight)
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      mesh(sphere, body, leg, V(0, 0, 0), V(30, 38, 34), new THREE.Euler(0.3, 0, s * 0.25));
      mesh(sphere, body, leg, V(s * 4, -34, 16), V(15, 10, 20));
      for (const k of [-1, 0, 1]) mesh(spike, hornMat, leg, V(s * 4 + k * 8, -40, 32), V(2.6, 9, 2.6), new THREE.Euler(-1.2, 0, Math.PI + k * 0.2));
      this.root.add(leg);
      this.legs.push(leg);
    }
    this.geometries.push(this.flyTail.geometry);
    this.flyTailMesh = mesh(this.flyTail.geometry, body, this.root, V(), V(1, 1, 1));
    this.flySpade = mesh(sphere, memMat, this.root, V(), V(15, 9, 3));

    // ---- in front of the shell: arms gripping the rim, and the tail
    const fa = { value: 1 };
    this.frontAlpha = fa;
    const frontSkin = skin(0, 0, 11, fa);
    const frontHorn = plain(horn, 0.35, 1, fa);
    for (let i = 0; i < 2; i++) {
      const rope = new Rope(14, 12);
      this.arms.push(rope);
      mesh(rope.geometry, frontSkin, this.frontRoot, V(), V(1, 1, 1));
      const hand = new THREE.Group();
      mesh(sphere, frontSkin, hand, V(0, 2, 0), V(14, 9, 12));
      for (const k of [-1, 0, 1]) {
        mesh(sphere, frontSkin, hand, V(k * 8, -4, 6), V(5.5, 7, 5.5));
        mesh(spike, frontHorn, hand, V(k * 8.6, -10, 9), V(2.4, 9, 2.4), new THREE.Euler(-0.4, 0, Math.PI + k * 0.15));
      }
      this.frontRoot.add(hand);
      this.hands.push(hand);
    }
    this.geometries.push(this.tail.geometry);
    mesh(this.tail.geometry, frontSkin, this.frontRoot, V(), V(1, 1, 1));
    this.spade = mesh(sphere, this.mat(MEM_FS, { uCol: { value: accent }, uDark: { value: mid }, uAlpha: fa }), this.frontRoot, V(), V(15, 9, 3));
    (this.spade.material as THREE.ShaderMaterial).side = THREE.DoubleSide;

    this.backScene.add(this.root);
    this.frontScene.add(this.frontRoot);
    layer.prewarm(this.backScene);
    layer.prewarm(this.frontScene);
  }

  private mat(fs: string, own: Record<string, THREE.IUniform>) {
    const m = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: fs,
        uniforms: { ...this.shared, ...own },
        depthWrite: true,
        depthTest: true,
      }),
    );
    this.materials.push(m);
    return m;
  }

  update(p: BabyDragonPose) {
    this.visible = p.alpha > 0.002;
    // place the egg on stage (the 2D egg's transform; egg units, y flipped)
    for (const r of [this.root, this.frontRoot]) {
      this.layer.toWorld(p.x, p.y, r.position);
      r.rotation.set(0, 0, -p.angle);
      r.scale.setScalar(p.scale);
      r.updateMatrixWorld(true);
    }
    (this.shared.uRootInv.value as THREE.Matrix4).copy(this.root.matrixWorld).invert();
    this.shared.uAlpha.value = p.alpha;
    this.shared.uGlowK.value = p.glowK;
    this.frontAlpha.value = p.alpha * p.front;

    // ---- body
    const ny = -(NECK_Y + (1 - p.rise) * 235 - p.hop + p.breathe * 1.5);
    const br = p.breathe;
    this.torso.position.set(0, ny - 78, -6);
    this.torso.scale.set(88 * (1 + br * 0.012), 105 * (1 + br * 0.018), 70 * (1 + br * 0.015));
    this.neck.position.set(0, ny - 6, 2);

    // ---- head (same frame as the 2D one: roll about the neck, then turn and nod)
    this.headPivot.position.set(0, ny, 0);
    this.headPivot.rotation.set(0, 0, -p.tilt);
    this.head.position.set(p.yaw * 10, 92 - p.nod * 8, 8);
    this.head.rotation.set(p.nod * 0.3, p.yaw * 0.55, 0);
    this.jaw.rotation.set(p.mouth * 0.55, 0, 0);
    const eu = this.eyeMat.uniforms;
    (eu.uGaze.value as THREE.Vector2).set(p.gaze.x, p.gaze.y);
    eu.uPupil.value = p.pupil;
    eu.uBlink.value = p.blink;
    // the head's shadow on the chest
    this.head.updateMatrixWorld(true);
    const hc = V(0, -40, 20).applyMatrix4(this.head.matrixWorld).applyMatrix4(this.shared.uRootInv.value as THREE.Matrix4);
    (this.shared.uAO.value as THREE.Vector4).set(hc.x, hc.y - 30, hc.z, 80);

    // ---- wings: folded along the back … spread; raised by the flap
    const a = (1 - p.wing) * 0.55 + p.flap * (0.6 + 0.4 * p.wing) - 0.05;
    this.wings.forEach((w, i) => {
      const s = i === 0 ? -1 : 1;
      w.position.set(s * 44, ny - 28, -34);
      w.rotation.set(0.1, s * (0.32 + 0.6 * (1 - p.wing)), s * a);
      const k = 0.62 + 0.52 * p.wing;
      w.scale.set(k, k * (0.9 + 0.1 * p.wing), k);
    });

    // ---- hind legs, and the tail hanging down while it flies
    this.legs.forEach((l, i) => l.position.set((i === 0 ? -1 : 1) * 54, ny - 150, 18));
    const flying = p.front < 0.5;
    this.flyTailMesh.visible = flying;
    this.flySpade.visible = flying;
    if (flying) {
      const sw = Math.sin(p.t * 3.1) * 0.5 + p.tailSway * 0.5;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 22; i++) {
        const u = i / 21;
        pts.push(V(Math.sin(u * 2.4 + p.t * 2.2) * 26 * u + sw * 40 * u * u, ny - 160 - u * 150 + u * u * 40, -30 - u * 20));
      }
      this.flyTail.set(pts, (u) => 22 * (1 - u) + 4.5 * u);
      const e = pts[21];
      const d = pts[19];
      this.flySpade.position.copy(e).add(e.clone().sub(d).normalize().multiplyScalar(10));
      this.flySpade.rotation.set(0, 0, Math.atan2(e.y - d.y, e.x - d.x));
    }

    // ---- arms over the rim
    const rim = [p.rimL, p.rimR];
    this.arms.forEach((rope, i) => {
      const s = i === 0 ? -1 : 1;
      const sh = V(s * 58, ny - 34, 34);
      const hand = V(s * 50, -rim[i] + 2, 62);
      const el = sh.clone().add(hand).multiplyScalar(0.5).add(V(s * 22, 0, 22));
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 14; k++) {
        const t = k / 13;
        const u = 1 - t;
        pts.push(V(u * u * sh.x + 2 * u * t * el.x + t * t * hand.x, u * u * sh.y + 2 * u * t * el.y + t * t * hand.y, u * u * sh.z + 2 * u * t * el.z + t * t * hand.z));
      }
      rope.set(pts, (u) => 15 - 5 * u);
      this.hands[i].position.copy(hand);
      this.hands[i].rotation.set(0.25, 0, s * 0.1);
    });
    // ---- the tail: out over the rim on the right and down the shell
    const sw = p.tailSway;
    const P = [V(64, -(RIM_Y + 4), 20), V(150, -(RIM_Y - 10), 46), V(172 + sw * 12, -70, 64), V(116 + sw * 22, -126, 70)];
    const tp: THREE.Vector3[] = [];
    for (let i = 0; i < 28; i++) tp.push(bezier(P, i / 27));
    this.tail.set(tp, (u) => 19 * (1 - u) + 4.5 * u);
    const e = tp[27];
    const d = tp[25];
    this.spade.position.copy(e).add(e.clone().sub(d).normalize().multiplyScalar(10));
    this.spade.rotation.set(0, 0, Math.atan2(e.y - d.y, e.x - d.x));
  }

  /** stamp the body, head and wings into g (stage CSS px region) */
  drawBack(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    return this.stamp(this.backScene, g, x, y, w, h);
  }

  /** stamp the arms and the tail (in front of the shell) */
  drawFront(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (this.frontAlpha.value <= 0.002) return true;
    return this.stamp(this.frontScene, g, x, y, w, h);
  }

  private stamp(scene: THREE.Scene, g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (!this.visible) return true;
    const r = this.layer.renderRegion(scene, x, y, w, h);
    if (!r) return false;
    g.drawImage(this.layer.canvas, r.sx, r.sy, r.sw, r.sh, r.x, r.y, r.w, r.h);
    return true;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.backScene.clear();
    this.frontScene.clear();
  }
}
