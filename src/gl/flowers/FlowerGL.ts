/**
 * Real 3D flowers on the WebGL layer, built from the same species data as the 2D
 * flowers (`effects/flowers/species.ts`), so every species carries over.
 *
 * - Every petal is a curved, cupped surface (a 13 × 9 vertex grid) that follows the
 *   species' ring: elevation and curl open from bud to bloom, outer rings first, the
 *   whole flower breathing a little. Positions and normals are rebuilt on the CPU
 *   each frame (a few thousand vertices).
 * - The petal shader: the inner face shades from the base colour to the tip colour,
 *   the outer face has the petal's back colour; fine veins fanning from the base and
 *   a midrib; light glowing THROUGH the petal where it is lit from behind; a soft
 *   sheen at grazing angles (velvet on roses); occlusion deep in the flower;
 *   the species' stripes, spots and coloured edges.
 * - Real centres: lily stamens (filaments + anthers + pistil), a sunflower disk with
 *   florets in a golden-angle spiral, a lotus seed pod, peony and orchid centres,
 *   a tulip pistil.
 * - A stem with a leaf, when asked for.
 * Lavender (a custom 2D drawing) is not built here; the caller keeps the 2D version.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { NOISE_GLSL } from '../shaders/fireGlsl';
import { dropOrder, hash, profile } from '../../effects/flowers/FlowerRenderer';
import type { FlowerSpecies, PetalLayer } from '../../effects/flowers/species';

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** a CSS colour → linear RGB */
const lin = (c: string) => new THREE.Color(c);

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

// ---------------------------------------------------------------- shaders
const LIGHT_GLSL = /* glsl */ `
// key light from the upper left, in front (as the 2D flowers are lit)
vec3 keyLight() { return normalize(vec3(-0.35, 0.75, 0.6)); }
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
`;

/** the petal outlines of effects/flowers/FlowerRenderer.ts profile(), in GLSL */
const PROFILE_GLSL = /* glsl */ `
float sePow(float u, float e) { return pow(max(1.0 - pow(abs(2.0 * u - 1.0), e), 0.0), 1.0 / e); }
float profileOf(float shape, float t, float ruf) {
  t = clamp(t, 0.0, 1.0);
  if (shape < 0.5) { float u = pow(t, 0.62); return sePow(u, 2.4) * (0.35 + 0.65 * min(t * 3.0, 1.0)); }
  if (shape < 1.5) { float u = pow(t, 0.6); return sePow(u, 2.2) * (1.0 + 0.09 * sin(t * 26.0 + ruf * 10.0) * t) * (0.3 + 0.7 * min(t * 3.0, 1.0)); }
  if (shape < 2.5) return pow(sin(3.14159 * pow(t, 0.85)), 0.85) * (1.0 - 0.25 * t);
  if (shape < 3.5) return pow(sin(3.14159 * pow(t, 0.72)), 1.1) * (1.0 - 0.15 * t);
  if (shape < 4.5) return pow(min(t * 5.0, 1.0), 0.5) * pow(max(1.0 - pow(t, 5.0), 0.0), 0.5);
  if (shape < 5.5) { float u = pow(t, 0.55); return sePow(u, 2.6) * (0.2 + 0.8 * min(t * 2.5, 1.0)); }
  if (shape < 6.5) return pow(sin(3.14159 * pow(t, 0.7)), 0.55) * (1.0 - 0.1 * t);
  if (shape < 7.5) { float u = pow(t, 0.8); return (0.35 + 0.65 * pow(sin(3.14159 * u), 0.7)) * (t < 0.92 ? 1.0 : 1.0 - (t - 0.92) * 8.0); }
  return pow(sin(3.14159 * pow(t, 0.6)), 1.2) * (1.0 - 0.5 * t);
}
`;
const SHAPES = ['round', 'ruffle', 'pointed', 'lance', 'ray', 'wide', 'cup', 'lip', 'sepal'];

const PETAL_VS = /* glsl */ `
attribute vec4 aPetal;   // ruffle seed ×10, ring depth (0 inner … 1 outer), velvet, shape id
attribute float aAcross; // offset from the midrib in half-widths (the mesh is a wider envelope)
attribute vec3 aBase;
attribute vec3 aTip;
attribute vec3 aBack;
attribute vec4 aEdge;    // rgb, on
attribute vec4 aStripe;  // rgb, on
attribute vec4 aSpot;    // rgb, density
varying vec2 vUv;
varying float vAcross;
varying vec3 vN;
varying vec3 vV;
varying vec4 vPetal;
varying vec3 vBase;
varying vec3 vTip;
varying vec3 vBack;
varying vec4 vEdge;
varying vec4 vStripe;
varying vec4 vSpot;
void main() {
  vUv = uv;
  vAcross = aAcross;
  vPetal = aPetal;
  vBase = aBase;
  vTip = aTip;
  vBack = aBack;
  vEdge = aEdge;
  vStripe = aStripe;
  vSpot = aSpot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const PETAL_FS = /* glsl */ `
uniform float uAlpha;
uniform float uTime;
varying vec2 vUv;
varying float vAcross;
varying vec3 vN;
varying vec3 vV;
varying vec4 vPetal;
varying vec3 vBase;
varying vec3 vTip;
varying vec3 vBack;
varying vec4 vEdge;
varying vec4 vStripe;
varying vec4 vSpot;
${NOISE_GLSL}
${LIGHT_GLSL}
${PROFILE_GLSL}
void main() {
  float t = vUv.y;           // 0 base … 1 tip
  // the true outline, exact per pixel: smooth rounded or pointed tips at any size
  float prof = max(profileOf(vPetal.w, max(t, 0.02), vPetal.x * 0.1), 0.0);
  float d = prof - abs(vAcross);
  float aa = fwidth(vAcross) * 1.2 + 1e-4;
  // solid petals, cut exactly at the outline (no half-transparent fringe: without
  // MSAA that fringe blended with the bright room and showed as white seams)
  if (d < 0.0) discard;
  // the edge itself is a touch darker and more saturated, as a real petal's is,
  // which also hides the hard pixel step of the cut
  float edgeK = smoothstep(0.0, aa * 2.5, d);
  float s = clamp(vAcross / max(prof, 1e-3), -1.0, 1.0); // -1 … 1 across the true petal
  float as = abs(s);
  vec3 V = normalize(vV);
  vec3 N = normalize(vN);    // points out of the INNER face
  float facing = dot(N, V);
  bool inner = facing > 0.0;
  vec3 Nf = inner ? N : -N;
  // fine relief: veins fan out from the base; the midrib is a shallow groove
  float fan = s / (0.25 + t);
  float vein = 1.0 - smoothstep(0.0, 0.32, abs(fract(fan * 4.5 + vPetal.x) - 0.5) * 2.0);
  float rib = smoothstep(0.1, 0.0, as) * (1.0 - smoothstep(0.55, 0.85, t));
  float grain = vnoise(vec2(s * 14.0 + vPetal.x * 9.0, t * 30.0));

  vec3 col;
  if (inner) {
    col = mix(vBase * 0.82, mix(vBase, vTip, 0.55), smoothstep(0.0, 0.45, t));
    col = mix(col, vTip, smoothstep(0.45, 1.0, t));
    if (vStripe.a > 0.5) col = mix(col, vStripe.rgb, smoothstep(0.24, 0.08, as) * (1.0 - smoothstep(0.6, 0.78, t)) * 0.6);
    if (vSpot.a > 0.0) {
      vec2 g = vec2(s * 3.2, t * 11.0);
      vec2 cell = floor(g);
      vec2 f = fract(g) - 0.5;
      float h = fract(sin(dot(cell + vPetal.x, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 o = vec2(fract(h * 7.1) - 0.5, fract(h * 3.3) - 0.5) * 0.5;
      float spot = smoothstep(0.24, 0.16, length((f - o) * vec2(1.0, 1.4)));
      spot *= step(1.0 - vSpot.a, h) * smoothstep(0.1, 0.16, t) * (1.0 - smoothstep(0.55, 0.65, t)) * step(as, 0.75);
      col = mix(col, vSpot.rgb, spot * 0.9);
    }
    if (vEdge.a > 0.5) col = mix(col, vEdge.rgb, smoothstep(0.62, 0.92, as + t * t * 0.25) * smoothstep(0.15, 0.4, t) * 0.85);
  } else {
    col = mix(vBack * 0.78, mix(vBack, vTip, 0.3), smoothstep(0.0, 0.6, t));
    col = mix(col, mix(vBack, vTip, 0.5), smoothstep(0.6, 1.0, t));
  }
  col *= 1.0 + (vein - 0.5) * 0.08 - rib * 0.08 + (grain - 0.5) * 0.06;
  col *= mix(0.72, 1.0, edgeK);

  // light: wrapped diffuse, light passing through the thin petal, a soft sheen
  vec3 L = keyLight();
  float diff = dot(Nf, L);
  float wrap = 0.32 + 0.78 * max(0.0, diff * 0.8 + 0.2);
  float through = max(0.0, -diff) * 0.5 * (0.6 + 0.4 * t);
  float graze = pow(1.0 - abs(facing), 2.2);
  // deep inside the flower (near the base, inner rings) less light arrives
  // (and the inner rings sit in the shade of the outer ones: real depth in a rose)
  float occ = mix(0.3, 1.0, smoothstep(0.0, 0.55, t)) * mix(0.55, 1.0, vPetal.y);
  // a petal's own rim catches the light where it rolls back
  float rim = smoothstep(0.86, 0.98, as) * smoothstep(0.35, 0.8, t);
  vec3 lit = col * wrap * occ + mix(col, vTip, 0.5) * through * 1.1;
  // velvet (roses): bright sheen along the rolled edges and grazing surfaces
  lit += mix(col, vec3(1.0), 0.2) * graze * (0.06 + 0.16 * vPetal.z);
  lit += mix(col, vTip, 0.6) * rim * (0.25 + 0.25 * vPetal.z) * max(0.3, diff);
  // a faint dewy highlight
  vec3 H = normalize(L + V);
  lit += vec3(1.0) * pow(max(0.0, dot(Nf, H)), 40.0) * 0.08 * (1.0 - vPetal.z);
  float a = uAlpha;
  gl_FragColor = vec4(toSRGB(lit) * a, a);
}
`;

const CENTER_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
#ifdef USE_INSTANCING
  vec4 lp = instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
#else
  vec4 lp = vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
#endif
  vP = position;
  vec4 mv = modelViewMatrix * lp;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const CENTER_FS = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
${NOISE_GLSL}
${LIGHT_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  vec3 col = uColor;
#ifdef DISK
  // sunflower: florets packed along the two crossing families of spirals
  // (21 one way, 34 the other), growing toward the rim
  vec2 p = vP.xz;
  float r = length(p);
  float th = atan(p.y, p.x) / 6.2832;
  float lr = log(max(r, 0.03));
  vec2 g = vec2(th * 21.0 + lr * 5.5, th * 34.0 - lr * 9.0);
  float floret = smoothstep(0.44, 0.22, length(fract(g) - 0.5));
  vec3 ring = mix(uColor, uColor2, smoothstep(0.55, 0.95, r));
  col = mix(ring * 0.45, ring * 1.25, floret);
  col = mix(col, vec3(1.0, 0.78, 0.2), smoothstep(0.78, 0.98, r) * floret * 0.7); // open florets: pollen ring
#endif
#ifdef POD
  // lotus seed pod: a flat top with sunken seeds
  vec2 p = vP.xz;
  float a = atan(p.y, p.x);
  float r = length(p);
  vec2 q = vec2(mod(a + 0.45, 1.0472) - 0.5236, r - 0.62) * vec2(r * 1.6 + 0.2, 1.0);
  float seed = max(smoothstep(0.15, 0.1, length(q)), smoothstep(0.2, 0.14, length(p)));
  col = mix(uColor, uColor2 * 0.55, seed * step(0.6, vP.y));
#endif
  vec3 L = keyLight();
  float diff = max(0.0, dot(N, L));
  float rim = pow(1.0 - abs(dot(N, V)), 2.0);
  vec3 lit = col * (0.4 + 0.75 * diff) + col * rim * 0.25;
  gl_FragColor = vec4(toSRGB(lit) * uAlpha, uAlpha);
}
`;

// ---------------------------------------------------------------- petal sets
const SEG_T = 18;
const SEG_S = 10;
const VPP = (SEG_T + 1) * (SEG_S + 1);

interface PetalSpec {
  layer: PetalLayer;
  li: number;
  i: number;
  az: number;
  jitter: number;
  ruffle: number;
  depth: number;
  /** per row: the true half-width profile and the (wider, never narrowing) envelope the mesh follows */
  prof?: Float32Array;
  env?: Float32Array;
}

/** a set of petals in one merged mesh; positions and normals rebuilt per frame */
class PetalSet {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private nrm: Float32Array;
  constructor(
    readonly specs: PetalSpec[],
    mat: THREE.ShaderMaterial,
    velvet: number,
  ) {
    const n = specs.length;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * VPP * 3);
    this.nrm = new Float32Array(n * VPP * 3);
    const uv = new Float32Array(n * VPP * 2);
    const petal = new Float32Array(n * VPP * 4);
    const base = new Float32Array(n * VPP * 3);
    const tip = new Float32Array(n * VPP * 3);
    const back = new Float32Array(n * VPP * 3);
    const edge = new Float32Array(n * VPP * 4);
    const stripe = new Float32Array(n * VPP * 4);
    const spot = new Float32Array(n * VPP * 4);
    const across = new Float32Array(n * VPP);
    const idx: number[] = [];
    specs.forEach((sp, p) => {
      // the mesh follows a running maximum of the outline (so a rounded tip is not
      // cut off by the last row); the shader trims it to the exact outline
      sp.prof = new Float32Array(SEG_T + 1);
      sp.env = new Float32Array(SEG_T + 1);
      let mx = 0;
      for (let a = 0; a <= SEG_T; a++) {
        const pr = profile(sp.layer.shape, Math.max(a / SEG_T, 0.02), sp.ruffle);
        mx = Math.max(mx, pr);
        sp.prof[a] = pr;
        sp.env[a] = Math.max(mx * 1.06, 0.03);
      }
      const L = sp.layer;
      const cb = lin(L.base);
      const ct = lin(L.tip);
      const ck = lin(L.back ?? L.base);
      const ce = L.edge ? lin(L.edge) : null;
      const cs = L.stripe ? lin(L.stripe) : null;
      const cp = L.spots ? lin(L.spots.color) : null;
      const density = L.spots ? Math.min(0.9, L.spots.count / 14) : 0;
      for (let a = 0; a <= SEG_T; a++)
        for (let b = 0; b <= SEG_S; b++) {
          const v = p * VPP + a * (SEG_S + 1) + b;
          uv.set([(b / SEG_S) * 2 - 1, a / SEG_T], v * 2);
          petal.set([sp.ruffle * 10, sp.depth, velvet, Math.max(0, SHAPES.indexOf(L.shape))], v * 4);
          across[v] = ((b / SEG_S) * 2 - 1) * sp.env![a];
          base.set([cb.r, cb.g, cb.b], v * 3);
          tip.set([ct.r, ct.g, ct.b], v * 3);
          back.set([ck.r, ck.g, ck.b], v * 3);
          if (ce) edge.set([ce.r, ce.g, ce.b, 1], v * 4);
          if (cs) stripe.set([cs.r, cs.g, cs.b, 1], v * 4);
          if (cp) spot.set([cp.r, cp.g, cp.b, density], v * 4);
        }
      for (let a = 0; a < SEG_T; a++)
        for (let b = 0; b < SEG_S; b++) {
          const v = p * VPP + a * (SEG_S + 1) + b;
          idx.push(v, v + 1, v + SEG_S + 1, v + 1, v + SEG_S + 2, v + SEG_S + 1);
        }
    });
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aPetal', new THREE.BufferAttribute(petal, 4));
    geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    geo.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('aTip', new THREE.BufferAttribute(tip, 3));
    geo.setAttribute('aBack', new THREE.BufferAttribute(back, 3));
    geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
    geo.setAttribute('aStripe', new THREE.BufferAttribute(stripe, 4));
    geo.setAttribute('aSpot', new THREE.BufferAttribute(spot, 4));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
  }

  /** rebuild every petal for this bloom (0 bud … 1 open); `gone` petals (fallen) collapse to nothing */
  update(bloom: number, time: number, gone?: (sp: PetalSpec) => boolean) {
    const P = this.pos;
    const spine: number[] = [];
    const inner: number[] = [];
    this.specs.forEach((sp, p) => {
      if (gone?.(sp)) {
        P.fill(0, p * VPP * 3, (p + 1) * VPP * 3);
        return;
      }
      const layer = sp.layer;
      const stg = layer.stagger ?? 0;
      // each ring unfolds over most of the bloom, outer rings first
      const lb = smooth(stg * 0.55, Math.min(stg * 0.55 + 0.7, 1), bloom);
      const breathe = Math.sin(time * 1.3 + sp.li) * 0.025 * (0.3 + lb) + Math.sin(time * 2.1 + sp.i * 1.7) * 0.01;
      const rX = Math.cos(sp.az);
      const rZ = Math.sin(sp.az);
      const wX = -rZ;
      const wZ = rX;
      const Lh = layer.length * (0.86 + 0.14 * lb) * (1 + sp.jitter * 0.25);
      const W = layer.width * (0.8 + 0.2 * lb) * (1 + sp.jitter * 0.2);
      const phi0 = layer.open[0] + (layer.open[1] - layer.open[0]) * lb + breathe;
      const curl = layer.curl[0] + (layer.curl[1] - layer.curl[0]) * lb;
      const ring = (layer.ring ?? 0.05) * (0.6 + 0.4 * lb);
      // the spine: it rises from the ring, leaning out by phi, bending by the curl
      let px = rX * ring;
      let py = 0.02;
      let pz = rZ * ring;
      spine.length = 0;
      inner.length = 0;
      for (let k = 0; k <= SEG_T; k++) {
        const t = k / SEG_T;
        const phi = phi0 + curl * Math.pow(t, 1.4);
        const s = Math.sin(phi);
        const c = Math.cos(phi);
        spine.push(px, py, pz);
        inner.push(-rX * c, s, -rZ * c);
        const step = Lh / SEG_T;
        px += rX * s * step;
        py += c * step;
        pz += rZ * s * step;
      }
      const ruf = layer.shape === 'ruffle' ? 1 : layer.shape === 'round' ? 0.35 : 0;
      for (let a = 0; a <= SEG_T; a++) {
        const t = a / SEG_T;
        const hw = (W / 2) * sp.env![a]; // the envelope (mesh) half-width
        const hwT = Math.max((W / 2) * sp.prof![a], W * 0.012); // the true one
        const sx = spine[a * 3];
        const sy = spine[a * 3 + 1];
        const sz = spine[a * 3 + 2];
        const nx = inner[a * 3];
        const ny = inner[a * 3 + 1];
        const nz = inner[a * 3 + 2];
        for (let b = 0; b <= SEG_S; b++) {
          const s = (b / SEG_S) * 2 - 1;
          // cupped across (the edges rise toward the inside), ruffled at the rim
          const st = Math.min(1.3, Math.abs((s * hw) / hwT));
          const cup = layer.cup * hwT * 0.9 * st * st + ruf * hwT * 0.12 * Math.sin(s * 7 + sp.ruffle * 20 + t * 5) * st * st * t;
          const v = (p * VPP + a * (SEG_S + 1) + b) * 3;
          P[v] = sx + wX * hw * s + nx * cup;
          P[v + 1] = sy + ny * cup;
          P[v + 2] = sz + wZ * hw * s + nz * cup;
        }
      }
    });
    // normals from the grid (central differences), oriented to the inner side
    const N = this.nrm;
    const at = (p: number, a: number, b: number) => (p * VPP + Math.min(SEG_T, Math.max(0, a)) * (SEG_S + 1) + Math.min(SEG_S, Math.max(0, b))) * 3;
    for (let p = 0; p < this.specs.length; p++)
      for (let a = 0; a <= SEG_T; a++)
        for (let b = 0; b <= SEG_S; b++) {
          const t0 = at(p, a - 1, b);
          const t1 = at(p, a + 1, b);
          const s0 = at(p, a, b - 1);
          const s1 = at(p, a, b + 1);
          const tx = P[t1] - P[t0];
          const ty = P[t1 + 1] - P[t0 + 1];
          const tz = P[t1 + 2] - P[t0 + 2];
          const ux = P[s1] - P[s0];
          const uy = P[s1 + 1] - P[s0 + 1];
          const uz = P[s1 + 2] - P[s0 + 2];
          // (along the petal) × (across, toward -w) points to the inner side
          let nx = ty * uz - tz * uy;
          let ny = tz * ux - tx * uz;
          let nz = tx * uy - ty * ux;
          const l = Math.hypot(nx, ny, nz) || 1;
          nx /= -l;
          ny /= -l;
          nz /= -l;
          const v = at(p, a, b);
          N[v] = nx;
          N[v + 1] = ny;
          N[v + 2] = nz;
        }
    const g = this.mesh.geometry;
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}

function petalSpecs(species: FlowerSpecies, seed: number): PetalSpec[] {
  const out: PetalSpec[] = [];
  const layers: { layer: PetalLayer; li: number }[] = species.layers.map((layer, li) => ({ layer, li }));
  if (species.sepals) layers.unshift({ layer: species.sepals, li: -1 });
  const nl = Math.max(1, species.layers.length - 1);
  for (const { layer, li } of layers) {
    for (let i = 0; i < layer.count; i++) {
      const j = (layer.jitter ?? 0) * (hash(li, i, seed) - 0.5);
      const az = layer.azimuths ? layer.azimuths[i] : (i / layer.count) * Math.PI * 2 + (layer.offset ?? 0) + j * 0.3;
      out.push({ layer, li, i, az, jitter: j, ruffle: hash(li, i, seed + 3), depth: li < 0 ? 1 : li / nl });
    }
  }
  return out;
}

// ---------------------------------------------------------------- the flower
export interface FlowerGLPose {
  /** stage CSS px */
  x: number;
  y: number;
  /** flower radius, CSS px */
  R: number;
  bloom: number;
  spin: number;
  roll: number;
  time: number;
  stem: boolean;
  alpha: number;
  /** petal layout seed (as the 2D flower's `seed`) */
  seed?: number;
  /** petals that have fallen off, outermost ring first (the Enchanted Rose) */
  fallen?: number;
}

/** a petal that has come loose: stage px position, rotation in the picture plane,
 *  tumble (turning over as it falls), size in px */
export interface LoosePetal {
  x: number;
  y: number;
  rot: number;
  tumble: number;
  size: number;
}

export class FlowerGL {
  private root = new THREE.Group();
  private tilt = new THREE.Group();
  private spin = new THREE.Group();
  private centre = new THREE.Group();
  private stemGroup = new THREE.Group();
  private petals: PetalSet | null = null;
  private leaf: PetalSet | null = null;
  private petalMat: THREE.ShaderMaterial;
  private mats: THREE.ShaderMaterial[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private species: FlowerSpecies | null = null;

  /** set in inline mode: the flower lives in its own scene and is stamped into a 2D picture with drawInto() */
  private scene: THREE.Scene | null = null;
  private seed = 1;
  private loose: THREE.Mesh[] = [];
  private looseSet: PetalSet | null = null;
  private looseGroup = new THREE.Group();
  /**
   * Stand-ins for every kind of material a flower is built from (its petals, a plain
   * centre, the DISK and POD centres, an instanced centre), never drawn. The flower
   * itself is built only when the spell first shows a species, after the shaders were
   * compiled ahead: they compiled nothing then, and the first drawn rose froze the show
   * ~0.3-0.4 s while its shaders compiled. These compile with the rest, and stay (their
   * programs then stay in three.js's cache, which the real materials reuse).
   */
  private warm = new THREE.Group();
  private warmMats: THREE.Material[] = [];
  private warmGeo = new THREE.PlaneGeometry(0.001, 0.001);

  constructor(
    private layer: GLLayer,
    inline = false,
  ) {
    this.petalMat = premulBlend(
      new THREE.ShaderMaterial({ vertexShader: PETAL_VS, fragmentShader: PETAL_FS, uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 } }, side: THREE.DoubleSide, depthWrite: true, depthTest: true }),
    );
    this.root.add(this.stemGroup);
    this.root.add(this.tilt);
    this.tilt.add(this.spin);
    this.spin.add(this.centre);
    this.root.visible = false;
    this.warm.add(new THREE.Mesh(this.warmGeo, this.petalMat));
    for (const d of [{}, { DISK: '1' }, { POD: '1' }] as Record<string, string>[]) {
      const m = this.centerMat('#ffffff', '#ffffff', d);
      this.warmMats.push(m);
      this.warm.add(new THREE.Mesh(this.warmGeo, m));
    }
    const im = this.centerMat('#ffffff', '#ffffff');
    this.warmMats.push(im);
    this.warm.add(new THREE.InstancedMesh(this.warmGeo, im, 1));
    // (centerMat() lists its materials for clear() to dispose: these are kept)
    this.mats = [];
    this.warm.visible = false;
    this.root.add(this.warm);
    if (inline) {
      this.scene = new THREE.Scene();
      this.scene.add(this.root);
      this.scene.add(this.looseGroup);
    } else {
      layer.add(this.root);
      layer.add(this.looseGroup);
    }
    layer.prewarm(this.scene ?? this.root);
  }

  /**
   * Inline mode: render the flower (and its loose petals) now and stamp the region
   * (stage CSS px) into `g`, whose current transform must map stage CSS px.
   */
  drawInto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (!this.scene) return false;
    const r = this.layer.renderRegion(this.scene, x, y, w, h);
    if (!r) return false;
    g.drawImage(this.layer.canvas, r.sx, r.sy, r.sw, r.sh, r.x, r.y, r.w, r.h);
    return true;
  }

  /** the loose petals (the Enchanted Rose's falling petals), in 3D */
  setLoose(sp: FlowerSpecies, petals: LoosePetal[], alpha: number) {
    if (sp !== this.species) this.build(sp);
    if (!this.looseSet) {
      const outer = sp.layers[sp.layers.length - 1];
      this.looseSet = new PetalSet([{ layer: outer, li: 0, i: 0, az: 0, jitter: 0, ruffle: 0.4, depth: 1 }], this.petalMat, sp.id.includes('rose') ? 1 : 0);
      this.looseSet.update(1, 0);
      // centre the petal on its own middle so it tumbles about it
      const geo = this.looseSet.mesh.geometry;
      geo.computeBoundingBox();
      const c = new THREE.Vector3();
      geo.boundingBox!.getCenter(c);
      geo.translate(-c.x, -c.y, -c.z);
    }
    while (this.loose.length < petals.length) {
      const m = new THREE.Mesh(this.looseSet.mesh.geometry, this.petalMat);
      m.frustumCulled = false;
      this.loose.push(m);
      this.looseGroup.add(m);
    }
    this.loose.forEach((m, i) => {
      const p = petals[i];
      m.visible = !!p && alpha > 0.003;
      if (!p) return;
      this.layer.toWorld(p.x, p.y, m.position);
      m.position.z = 4;
      m.rotation.set(1.1 + Math.sin(p.tumble) * 0.9, p.tumble * 0.5, -p.rot, 'XYZ');
      m.scale.setScalar(p.size);
    });
    this.petalMat.uniforms.uAlpha.value = alpha;
  }

  private centerMat(c1: string, c2: string, defines: Record<string, string> = {}) {
    const m = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: CENTER_VS,
        fragmentShader: CENTER_FS,
        defines,
        uniforms: { uColor: { value: lin(c1) }, uColor2: { value: lin(c2) }, uAlpha: { value: 1 } },
        depthWrite: true,
        depthTest: true,
      }),
    );
    this.mats.push(m);
    return m;
  }
  private geo<G extends THREE.BufferGeometry>(g: G): G {
    this.geos.push(g);
    return g;
  }

  /** (re)build the meshes for a species */
  private build(sp: FlowerSpecies) {
    this.clear();
    this.species = sp;
    const velvet = sp.id.includes('rose') ? 1 : sp.id === 'peony' ? 0.6 : 0;
    this.petals = new PetalSet(petalSpecs(sp, this.seed), this.petalMat, velvet);
    this.spin.add(this.petals.mesh);
    const c1 = sp.centerColor ?? '#f2c94c';
    const c2 = sp.centerColor2 ?? c1;
    const C = this.centre;
    if (sp.center === 'stamens') {
      // six filaments arching out of the throat, each tipped with a swinging anther
      const fil = this.centerMat(c1, c1);
      const anth = this.centerMat(c2, c2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const curve = new THREE.CatmullRomCurve3([V(0, 0.02, 0), V(Math.cos(a) * 0.12, 0.35, Math.sin(a) * 0.12), V(Math.cos(a) * 0.3, 0.62, Math.sin(a) * 0.3)]);
        C.add(new THREE.Mesh(this.geo(new THREE.TubeGeometry(curve, 12, 0.012, 5)), fil));
        const an = new THREE.Mesh(this.geo(new THREE.CapsuleGeometry(0.022, 0.09, 3, 6)), anth);
        an.position.set(Math.cos(a) * 0.31, 0.64, Math.sin(a) * 0.31);
        an.rotation.set(0, -a, Math.PI / 2);
        C.add(an);
      }
      const pc = new THREE.CatmullRomCurve3([V(0, 0.02, 0), V(0.02, 0.4, 0.0), V(0.08, 0.7, 0.02)]);
      C.add(new THREE.Mesh(this.geo(new THREE.TubeGeometry(pc, 12, 0.016, 6)), fil));
      const st = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.035, 10, 8)), this.centerMat(c1, c1));
      st.position.set(0.08, 0.71, 0.02);
      C.add(st);
    } else if (sp.center === 'disk') {
      const d = new THREE.Mesh(this.geo(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2)), this.centerMat(c1, c2, { DISK: '1' }));
      d.scale.set(0.38, 0.1, 0.38);
      d.position.y = 0.04;
      C.add(d);
    } else if (sp.center === 'pod') {
      const pod = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.18, 0.1, 0.16, 32)), this.centerMat(c1, c2, { POD: '1' }));
      C.add(pod);
      this.podFix(pod);
      const ring = new THREE.InstancedMesh(this.geo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4)), this.centerMat(c1, c1), 36);
      const m = new THREE.Matrix4();
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const lean = new THREE.Quaternion().setFromAxisAngle(V(-Math.sin(a), 0, Math.cos(a)), -0.5);
        m.compose(V(Math.cos(a) * 0.22, 0.09, Math.sin(a) * 0.22), lean, V(1, 1, 1));
        ring.setMatrixAt(i, m);
      }
      C.add(ring);
    } else if (sp.center === 'peony' || sp.center === 'tulip') {
      // a tuft of stamens (peony) / a pistil with dark anthers (tulip)
      const n = sp.center === 'peony' ? 28 : 6;
      const inst = new THREE.InstancedMesh(this.geo(new THREE.CapsuleGeometry(0.018, 0.05, 2, 5)), this.centerMat(sp.center === 'tulip' ? c1 : c1, c1), n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996;
        const r = sp.center === 'peony' ? 0.03 + 0.08 * Math.sqrt(i / n) : 0.07;
        const q = new THREE.Quaternion().setFromAxisAngle(V(-Math.sin(a), 0, Math.cos(a)), sp.center === 'peony' ? -0.6 * (r / 0.11) : -0.35);
        m.compose(V(Math.cos(a) * r, sp.center === 'peony' ? 0.12 : 0.2, Math.sin(a) * r), q, V(1, 1, 1));
        inst.setMatrixAt(i, m);
      }
      C.add(inst);
      if (sp.center === 'tulip') {
        const pist = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 10)), this.centerMat(c2, c2));
        pist.position.y = 0.16;
        C.add(pist);
        const top = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.055, 10, 8)), this.centerMat(c2, c2));
        top.position.y = 0.32;
        top.scale.set(1, 0.6, 1);
        C.add(top);
      }
    } else if (sp.center === 'orchid') {
      const col = new THREE.Mesh(this.geo(new THREE.CapsuleGeometry(0.05, 0.12, 4, 8)), this.centerMat(c1, c1));
      col.position.set(0, 0.12, -0.04);
      col.rotation.x = 0.5;
      C.add(col);
      const cal = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.05, 10, 8)), this.centerMat(c2, c2));
      cal.position.set(0, 0.06, 0.08);
      cal.scale.set(1, 0.6, 1);
      C.add(cal);
    }
    // stem and leaf (in screen space below the flower, not tilted with it)
    const stemCurve = new THREE.CatmullRomCurve3([V(0, -0.05, -0.05), V(0.1, -0.6, -0.05), V(-0.05, -1.35, -0.05)]);
    this.stemGroup.add(new THREE.Mesh(this.geo(new THREE.TubeGeometry(stemCurve, 20, 0.045, 8)), this.centerMat('#4f9a55', '#4f9a55')));
    const leafLayer: PetalLayer = { count: 1, length: 0.62, width: 0.28, open: [1.2, 1.2], curl: [0.25, 0.25], cup: 0.35, shape: 'lance', base: '#2f6e3a', tip: '#8fd08f', back: '#3d7d45' };
    this.leaf = new PetalSet([{ layer: leafLayer, li: 0, i: 0, az: 0, jitter: 0, ruffle: 0.3, depth: 1 }], this.petalMat, 0);
    this.leaf.mesh.position.set(0.07, -0.6, 0);
    this.leaf.mesh.rotation.set(0.35, 0, -0.35);
    this.leaf.update(1, 0);
    this.stemGroup.add(this.leaf.mesh);
  }

  /** the pod shader reads the top face in unit coordinates */
  private podFix(pod: THREE.Mesh) {
    const g = pod.geometry as THREE.BufferGeometry;
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) / 0.18, p.getY(i) / 0.16 + 0.5, p.getZ(i) / 0.18);
    p.needsUpdate = true;
    g.computeVertexNormals();
    pod.scale.set(0.18, 0.16, 0.18);
    pod.position.y = 0.02;
  }

  private clear() {
    for (const m of this.loose) this.looseGroup.remove(m);
    this.loose = [];
    this.looseSet?.dispose();
    this.looseSet = null;
    for (const c of [...this.centre.children]) this.centre.remove(c);
    for (const c of [...this.stemGroup.children]) this.stemGroup.remove(c);
    if (this.petals) {
      this.spin.remove(this.petals.mesh);
      this.petals.dispose();
    }
    this.leaf?.dispose();
    this.petals = null;
    this.leaf = null;
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
    this.mats = [];
    this.geos = [];
  }

  update(sp: FlowerSpecies, p: FlowerGLPose) {
    if (sp !== this.species || (p.seed ?? 1) !== this.seed) {
      this.seed = p.seed ?? 1;
      this.build(sp);
    }
    const L = this.layer;
    this.root.visible = p.alpha > 0.003 && p.R > 1;
    if (!this.root.visible) return;
    L.toWorld(p.x, p.y, this.root.position);
    this.root.scale.setScalar(p.R);
    this.root.rotation.z = -p.roll;
    this.tilt.rotation.x = sp.tilt;
    this.spin.rotation.y = -p.spin;
    this.stemGroup.visible = p.stem;
    this.stemGroup.rotation.z = Math.sin(p.time * 1.1) * 0.05;
    const fallen = p.fallen ?? 0;
    const order = fallen > 0 ? dropOrder(sp) : null;
    this.petals?.update(p.bloom, p.time, order ? (q) => q.li >= 0 && order(q.li, q.i) < fallen : undefined);
    // the centre grows as the flower opens
    const c = smooth(0.15, 0.85, p.bloom);
    this.centre.scale.set(0.5 + 0.5 * c, 0.3 + 0.7 * c, 0.5 + 0.5 * c);
    this.petalMat.uniforms.uAlpha.value = p.alpha;
    this.petalMat.uniforms.uTime.value = p.time;
    for (const m of this.mats) m.uniforms.uAlpha.value = p.alpha;
  }

  hide() {
    this.root.visible = false;
    for (const m of this.loose) m.visible = false;
  }

  dispose() {
    this.clear();
    this.petalMat.dispose();
    for (const m of this.warmMats) m.dispose();
    this.warmGeo.dispose();
    this.layer.remove(this.root);
    this.layer.remove(this.looseGroup);
    this.looseSet?.dispose();
  }
}

