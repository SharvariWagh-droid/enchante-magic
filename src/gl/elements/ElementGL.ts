/**
 * Elemental Magic in real 3D (WebGL): the heart of each element, held in the
 * casting palm, stamped into the spell's 2D drawing (`drawInto`) so it sits at
 * the right depth among the 2D sparks, vines and bolts.
 * - FIRE: a volumetric flame (ray-marched through a noisy flame volume, black-body
 *   colours, licks tearing off the top), rooted in the palm and leaning with it.
 * - ICE: a fan of faceted ice crystals (hexagonal prisms with pointed tips) growing
 *   out of the palm: see-through, bright facet edges, inner cracks, a glint running
 *   up each one.
 * - WATER: a floating orb of water whose surface ripples, with reflections, a deep
 *   transparent body and caustic light inside; three streams wind around the hand
 *   in 3D.
 * - NATURE: a whirl of real leaves and petals spiralling up around the hand,
 *   turning over in the air (veins, a glossy top, light shining through).
 * - LIGHTNING: a plasma orb charging in the palm, electric filaments crawling over
 *   it, brighter and bigger as the charge builds.
 * Units: stage CSS px (world 1:1), +z toward the camera.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { FIRE_GLSL, NOISE_GLSL } from '../shaders/fireGlsl';

export type ElementId = 'fire' | 'ice' | 'water' | 'nature' | 'lightning';

export interface ElementShard {
  /** direction on stage (rad, y down) */
  ang: number;
  len: number;
  w: number;
  /** 0..1 grown */
  grow: number;
  seed: number;
}

export interface ElementGLState {
  element: ElementId;
  /** 0..1: the effect fades in while casting and out after */
  amount: number;
  /** palm centre (stage px) and size (px) */
  x: number;
  y: number;
  size: number;
  /** hand velocity (px/s), the fire and the leaves lean with it */
  vx: number;
  vy: number;
  t: number;
  dt: number;
  /** lightning charge 0..1 */
  charge: number;
  shards: ElementShard[];
  /** the camera picture, seen (bent) through the water: the video and where its
   *  corners land on stage — [x of video x=0, y of video y=0, Δx, Δy] for the whole frame */
  video?: HTMLVideoElement | null;
  videoMap?: [number, number, number, number];
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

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

const SRGB = /* glsl */ `vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
const vec3 KEY = vec3(-0.45, 0.62, 0.64);`;

// ------------------------------------------------------------------ fire
const FIRE_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FIRE_FS = /* glsl */ `
uniform float uTime;
uniform float uAmt;
uniform float uLean;
varying vec2 vUv;
${NOISE_GLSL}
${FIRE_GLSL}
${SRGB}
float fbm3(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.07 + 13.3; a *= 0.5; }
  return s / 0.875;
}
void main() {
  // flame space: x −1..1 across, y 0 (palm) … 1 (top), marched through z
  vec2 q = vec2(vUv.x * 2.0 - 1.0, vUv.y);
  vec3 col = vec3(0.0);
  float acc = 0.0;
  float t = uTime;
  for (int i = 0; i < 10; i++) {
    float z = -0.85 + float(i) * (1.7 / 9.0);
    float y = q.y;
    // it leans with the hand and sways more toward the top
    float x = q.x - uLean * y * y * 0.6;
    float n = fbm3(vec2(x * 2.0 + z * 1.7, y * 2.4 - t * 2.6) + z * 4.3);
    float n2 = fbm3(vec2(x * 4.6 - z * 2.1, y * 6.0 - t * 4.4) + 11.0);
    x += (n - 0.5) * 0.7 * y;
    // a teardrop: wide at the root, tearing into separate licks higher up
    float r = 0.56 * pow(max(0.0, 1.0 - y), 0.6) * smoothstep(-0.04, 0.1, y) * uAmt;
    float d = length(vec2(x, z * 0.9)) / max(r, 1e-3);
    float lick = (n2 - 0.5) * (0.6 + 1.4 * y);
    float dens = smoothstep(1.0, 0.3, d + lick - (n - 0.5) * 0.5);
    dens *= smoothstep(1.0, 0.45, y + (n2 - 0.5) * 0.6);
    // hottest low in the core; orange body, red edges and tips
    float heat = (1.15 - y * 1.05) * (1.0 - d * 0.75) + (n - 0.5) * 0.3;
    float w = dens * 0.22;
    col += fireColor(heat) * w * (1.0 - acc) * 2.2;
    acc += w * (1.0 - acc);
  }
  // a flame hides what is behind it only where it is bright (so it keeps its shape over
  // a bright room); its dim red top is light alone, not a dark smudge over the wall
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  float a = clamp(acc * 0.9, 0.0, 0.8) * smoothstep(0.03, 0.42, lum) * (1.0 - 0.45 * smoothstep(0.5, 1.0, q.y));
  gl_FragColor = vec4(toSRGB(col), a);
}
`;

// ------------------------------------------------------------------ ice
const ICE_VS = /* glsl */ `
attribute float aSeed;
attribute float aGrow;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying float vSeed;
varying float vGrow;
void main() {
  vObj = position;
  vSeed = aSeed;
  vGrow = aGrow;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const ICE_FS = /* glsl */ `
uniform float uTime;
uniform float uAmt;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying float vSeed;
varying float vGrow;
${NOISE_GLSL}
${SRGB}
void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  float ndv = max(0.0, dot(N, Vd));
  float fres = pow(1.0 - ndv, 2.5);
  // the body: deep cold blue looking into it, white where light skims the facets
  float inner = fbm(vObj.xy * vec2(6.0, 3.0) + vSeed * 13.0);
  vec3 deep = mix(vec3(0.02, 0.1, 0.24), vec3(0.12, 0.38, 0.62), inner);
  vec3 col = mix(deep, vec3(0.62, 0.86, 1.0), fres * 0.8);
  // cracks and cloudy veils inside
  float crack = smoothstep(0.93, 0.99, abs(sin((vObj.y * 9.0 + vObj.x * 14.0) + inner * 6.0 + vSeed * 20.0)));
  col += vec3(0.6, 0.85, 1.0) * crack * 0.4;
  // the key light glancing off the flat faces
  vec3 L = normalize(KEY);
  vec3 H = normalize(L + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 90.0) * 2.2;
  col += vec3(0.35, 0.6, 0.85) * max(0.0, dot(N, L)) * 0.35;
  // a glint running up the crystal
  float g = fract(uTime * 0.7 + vSeed);
  col += vec3(1.0) * exp(-pow((vObj.y - g) * 14.0, 2.0)) * 0.9 * fres;
  // brighter at the tip, frosted at the root
  col = mix(col, vec3(0.8, 0.93, 1.0), smoothstep(0.2, 0.0, vObj.y) * 0.35);
  float a = (0.62 + 0.33 * fres + crack * 0.1) * uAmt * smoothstep(0.0, 0.15, vGrow);
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

// ------------------------------------------------------------------ water
const WATER_VS = /* glsl */ `
uniform float uTime;
uniform float uWave;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying vec3 vW;
vec3 disp(vec3 p) {
  float w = sin(p.x * 5.0 + uTime * 3.1) * 0.5 + sin(p.y * 6.0 - uTime * 2.6) * 0.3 + sin(p.z * 7.0 + uTime * 3.7) * 0.25;
  return p * (1.0 + w * 0.045 * uWave);
}
void main() {
  vObj = position;
  vec3 p = disp(position);
  // normals of the rippling surface by finite differences
  vec3 t1 = normalize(cross(normal, abs(normal.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 t2 = cross(normal, t1);
  vec3 a = disp(normalize(position + t1 * 0.02)) - p;
  vec3 b = disp(normalize(position + t2 * 0.02)) - p;
  vec3 n = normalize(cross(a, b));
  if (dot(n, normal) < 0.0) n = -n;
  if (uWave < 0.001) n = normal;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(normalMatrix * n);
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const WATER_FS = /* glsl */ `
uniform float uTime;
uniform float uAmt;
uniform vec3 uC;
uniform float uR;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying vec3 vW;
${NOISE_GLSL}
${SRGB}
uniform sampler2D uVid;
uniform float uHasVid;
uniform vec4 uVMap;
uniform vec2 uHalf;
/** the camera picture at a world point (stage centre origin, y up) */
vec3 camAt(vec2 wp) {
  vec2 st = vec2(wp.x + uHalf.x, uHalf.y - wp.y);
  vec2 uv = (st - uVMap.xy) / uVMap.zw;
  uv = clamp(uv, 0.001, 0.999);
  return texture2D(uVid, vec2(uv.x, 1.0 - uv.y)).rgb;
}

void main() {
  vec3 N = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) N = -N;
  vec3 Vd = normalize(vV);
  float ndv = max(0.0, dot(N, Vd));
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  // a ball of water is a lens: the room behind it is seen shrunk and upside down,
  // bent further by the ripples on its skin
  vec2 local = (vW.xy - uC.xy) / uR;
  vec2 lens = uC.xy - local * uR * 1.15 + N.xy * uR * 0.35;
  vec3 seen = uHasVid > 0.5 ? camAt(lens) : vec3(0.35, 0.5, 0.6);
  // light is lost toward the rim (it bounces inside instead of coming out)
  float r2 = dot(local, local);
  float tir = smoothstep(0.55, 1.0, r2);
  // water drinks the red out of the light passing through it: the room seen through
  // the ball turns aquamarine, deep sea-blue toward the rim
  vec3 tint = mix(vec3(0.46, 0.84, 1.0), vec3(0.16, 0.46, 0.9), smoothstep(0.05, 0.85, r2));
  vec3 body = seen * tint * (1.0 - 0.6 * tir) + vec3(0.0, 0.08, 0.2) * tir;
  // the magic holding it together: a soft light at its heart, and caustics (bright
  // threads where the light is focused) drifting through it
  float c1 = vnoise(local * 4.0 + vec2(uTime * 0.6, -uTime * 0.45) + N.xy * 0.6);
  float c2 = vnoise(local * 6.8 - vec2(uTime * 0.8, uTime * 0.55) + 7.3);
  float caust = pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 7.0);
  body += vec3(0.22, 0.78, 1.0) * (0.22 * exp(-r2 * 2.6) * (0.85 + 0.15 * sin(uTime * 2.1)) + 0.55 * caust * (1.0 - r2));
  // reflections: a soft room above, a bright window, a little sky colour
  vec3 R = reflect(-Vd, N);
  vec3 env = mix(vec3(0.03, 0.07, 0.1), vec3(0.6, 0.75, 0.85), smoothstep(-0.2, 0.9, R.y));
  env += vec3(1.6) * smoothstep(0.93, 0.985, dot(R, normalize(vec3(-0.4, 0.7, 0.5))));
  vec3 col = mix(body, env, fres * 0.75);
  // light caught all along its rim
  col += vec3(0.3, 0.82, 1.0) * pow(1.0 - ndv, 3.0) * 0.4;
  // focused light: a bright caustic spot on the far side, opposite the key light
  vec2 cs = local - vec2(0.32, -0.38);
  col += vec3(0.9, 1.0, 1.0) * exp(-dot(cs, cs) * 18.0) * 0.5 * (0.8 + 0.2 * sin(uTime * 3.0));
  vec3 H = normalize(normalize(KEY) + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 220.0) * 3.0;
  col += vec3(1.0) * pow(max(0.0, dot(N, normalize(vec3(0.5, -0.2, 0.8) + Vd))), 120.0) * 0.6;
  float a = (back ? 0.0 : 0.97) * uAmt;
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;
const STREAM_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying vec2 vUv;
varying vec3 vW;
void main() {
  vObj = position;
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(normalMatrix * normal);
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const STREAM_FS = /* glsl */ `
uniform float uTime;
uniform float uAmt;
uniform float uBend;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying vec2 vUv;
varying vec3 vW;
${NOISE_GLSL}
${SRGB}
uniform sampler2D uVid;
uniform float uHasVid;
uniform vec4 uVMap;
uniform vec2 uHalf;
/** the camera picture at a world point (stage centre origin, y up) */
vec3 camAt(vec2 wp) {
  vec2 st = vec2(wp.x + uHalf.x, uHalf.y - wp.y);
  vec2 uv = (st - uVMap.xy) / uVMap.zw;
  uv = clamp(uv, 0.001, 0.999);
  return texture2D(uVid, vec2(uv.x, 1.0 - uv.y)).rgb;
}

void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  float ndv = max(0.0, dot(N, Vd));
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  // a rope of clear running water: the room seen through it, bent sideways
  float flow = vnoise(vec2(vUv.x * 22.0 - uTime * 9.0, vUv.y * 5.0));
  vec2 off = N.xy * uBend * (1.0 + 0.6 * flow);
  vec3 seen = uHasVid > 0.5 ? camAt(vW.xy - off) : vec3(0.35, 0.5, 0.6);
  // (sea-green where it is thick, like the orb it winds around)
  vec3 body = seen * vec3(0.44, 0.8, 1.0) * (1.0 - 0.3 * smoothstep(0.3, 0.0, ndv)) + vec3(0.02, 0.1, 0.2);
  vec3 R = reflect(-Vd, N);
  vec3 env = mix(vec3(0.05, 0.1, 0.14), vec3(0.6, 0.75, 0.85), smoothstep(-0.2, 0.9, R.y));
  vec3 col = mix(body, env, fres * 0.6);
  col += vec3(0.3, 0.82, 1.0) * pow(1.0 - ndv, 2.0) * 0.35;
  vec3 H = normalize(normalize(KEY) + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 160.0) * 2.4 * (0.6 + 0.8 * flow);
  // white water where it churns
  col += vec3(0.85, 0.95, 1.0) * smoothstep(0.74, 0.95, flow) * 0.5;
  float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
  float a = 0.95 * uAmt * ends;
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

// ------------------------------------------------------------------ nature
const LEAF_VS = /* glsl */ `
attribute float aKind;
attribute float aAlpha;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying float vKind;
varying float vAlpha;
void main() {
  vUv = uv;
  vKind = aKind;
  vAlpha = aAlpha;
  // the leaf curls along its length and cups across
  vec3 p = position;
  p.z += (p.y * p.y) * 0.5 + p.x * p.x * 0.6;
  vec3 n = normalize(vec3(-p.x * 1.2, -p.y, 1.0));
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * n);
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const LEAF_FS = /* glsl */ `
uniform float uAmt;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying float vKind;
varying float vAlpha;
${SRGB}
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  bool petal = vKind > 0.5;
  // outline: a pointed leaf, or a rounded heart-notched petal
  float half_ = petal ? 0.95 * sqrt(max(0.0, 1.0 - pow((q.y + 0.1) / 1.05, 2.0))) * (1.0 - 0.18 * smoothstep(0.7, 1.0, q.y) * (1.0 - abs(q.x) * 3.0))
                      : 0.62 * pow(max(0.0, 1.0 - q.y * q.y), 0.85) * (1.0 - 0.25 * max(0.0, q.y));
  float edge = half_ - abs(q.x);
  if (edge < 0.0) discard;
  vec3 N = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) N = -N;
  vec3 Vd = normalize(vV);
  vec3 base;
  if (!petal) {
    float rib = 1.0 - smoothstep(0.0, 0.05, abs(q.x));
    float veins = smoothstep(0.85, 1.0, sin((q.y - abs(q.x) * 1.4) * 22.0)) * (1.0 - rib);
    vec3 green = vKind < -0.5 ? vec3(0.06, 0.2, 0.05) : vec3(0.1, 0.3, 0.06);
    base = back ? green * 1.6 + vec3(0.04, 0.05, 0.0) : green;
    base = mix(base, vec3(0.32, 0.5, 0.18), rib * 0.6 + veins * 0.25);
  } else {
    vec3 c = vKind > 2.5 ? vec3(1.0, 0.72, 0.3) : vKind > 1.5 ? vec3(1.0, 0.92, 0.95) : vec3(0.95, 0.42, 0.6);
    base = mix(c * 0.75, c, smoothstep(-1.0, 0.6, q.y));
  }
  vec3 L = normalize(KEY);
  float d = dot(N, L);
  vec3 col = base * (0.3 + 0.8 * max(0.0, d));
  // light through the thin blade when lit from behind
  col += base * max(0.0, -d) * (petal ? 0.9 : 1.2);
  vec3 H = normalize(L + Vd);
  col += vec3(1.0) * pow(max(0.0, dot(N, H)), 40.0) * (petal ? 0.15 : 0.35);
  float a = vAlpha * uAmt * smoothstep(0.0, 0.04, edge);
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

// ------------------------------------------------------------------ lightning
const PLASMA_VS = STREAM_VS;
const PLASMA_FS = /* glsl */ `
uniform float uTime;
uniform float uAmt;
uniform float uCharge;
uniform float uShell;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
varying vec2 vUv;
${SRGB}
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 N = normalize(vN);
  vec3 Vd = normalize(vV);
  float ndv = max(0.0, dot(N, Vd));
  vec3 d = normalize(vObj);
  float t = uTime;
  // ridged noise: thin bright filaments crawling over the sphere
  float f1 = 1.0 - abs(n3(d * 3.2 + vec3(0.0, t * 1.7, t * 0.9)) * 2.0 - 1.0);
  float f2 = 1.0 - abs(n3(d * 6.5 - vec3(t * 2.3, 0.0, t * 1.3)) * 2.0 - 1.0);
  float fil = pow(f1, 14.0) + pow(f2, 18.0) * 0.7;
  vec3 violet = vec3(0.45, 0.25, 1.0);
  vec3 col;
  float a;
  if (uShell > 0.5) {
    // the outer glow: a fresnel halo
    float fres = pow(1.0 - ndv, 2.0);
    col = violet * fres * (0.35 + 0.5 * uCharge);
    a = 0.0;
  } else {
    float core = pow(ndv, 4.0);
    col = mix(violet * 0.12, violet * 0.55 + vec3(0.12, 0.1, 0.25), core * (0.3 + 0.7 * uCharge));
    col += vec3(0.75, 0.8, 1.0) * fil * (0.55 + 0.6 * uCharge);
    a = 0.55 + 0.25 * core;
  }
  col *= uAmt;
  gl_FragColor = vec4(toSRGB(col), a * uAmt);
}
`;

// ------------------------------------------------------------------ helpers
function crystalGeometry() {
  // a hexagonal prism with a pointed tip, base at y = 0, tip at y = 1, flat facets
  const g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.85, 0.02), new THREE.Vector2(1, 0.12), new THREE.Vector2(1, 0.76), new THREE.Vector2(0, 1)], 6);
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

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
    const T = V();
    const B = V();
    let N = V(0, 0, 1);
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) N = Math.abs(T.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1);
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const r = radius(i / (n - 1));
      for (let j = 0; j <= m; j++) {
        const th = (j / m) * Math.PI * 2;
        const c = Math.cos(th);
        const s = Math.sin(th);
        const k = (i * (m + 1) + j) * 3;
        const nx = N.x * c + B.x * s;
        const ny = N.y * c + B.y * s;
        const nz = N.z * c + B.z * s;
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

interface Leaf {
  a: number;
  r: number;
  y: number;
  vy: number;
  w: number;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  size: number;
  kind: number;
  age: number;
  life: number;
}

const MAX_SHARDS = 16;
const MAX_LEAVES = 56;

// ------------------------------------------------------------------ the effect
export class ElementGL {
  private scene = new THREE.Scene();
  private materials: THREE.ShaderMaterial[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private fire: THREE.Mesh;
  private fireMat: THREE.ShaderMaterial;
  private ice: THREE.InstancedMesh;
  private iceMat: THREE.ShaderMaterial;
  private iceSeed: THREE.InstancedBufferAttribute;
  private iceGrow: THREE.InstancedBufferAttribute;
  private orb: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private streams: Rope[] = [];
  private streamMeshes: THREE.Mesh[] = [];
  private streamMat: THREE.ShaderMaterial;
  private leaves: THREE.InstancedMesh;
  private leafMat: THREE.ShaderMaterial;
  private leafKind: THREE.InstancedBufferAttribute;
  private leafAlpha: THREE.InstancedBufferAttribute;
  private leafList: Leaf[] = [];
  private leafSpawn = 0;
  private plasma: THREE.Mesh;
  private plasmaShell: THREE.Mesh;
  private plasmaMat: THREE.ShaderMaterial;
  private plasmaShellMat: THREE.ShaderMaterial;
  private any = false;
  private dummy = new THREE.Object3D();
  private lastPalm = V();
  /** the camera picture for the water to bend (shared uniforms) */
  private vidTex: THREE.VideoTexture | null = null;
  private vidU: THREE.IUniform<THREE.Texture | null> = { value: null };
  private hasVidU = { value: 0 };
  private vmapU = { value: new THREE.Vector4(0, 0, 1, 1) };
  private halfU = { value: new THREE.Vector2(1, 1) };

  constructor(private layer: GLLayer) {
    const mat = (vs: string, fs: string, uniforms: Record<string, THREE.IUniform>, side: THREE.Side = THREE.FrontSide) => {
      const m = premulBlend(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, side, depthWrite: false, depthTest: true }));
      this.materials.push(m);
      return m;
    };
    // fire
    this.fireMat = mat(FIRE_VS, FIRE_FS, { uTime: { value: 0 }, uAmt: { value: 1 }, uLean: { value: 0 } }, THREE.DoubleSide);
    const fg = new THREE.PlaneGeometry(1, 1);
    fg.translate(0, 0.5, 0);
    this.geometries.push(fg);
    this.fire = new THREE.Mesh(fg, this.fireMat);
    // ice
    const cg = crystalGeometry();
    this.iceSeed = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHARDS), 1);
    this.iceGrow = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHARDS), 1);
    cg.setAttribute('aSeed', this.iceSeed);
    cg.setAttribute('aGrow', this.iceGrow);
    this.geometries.push(cg);
    this.iceMat = mat(ICE_VS, ICE_FS, { uTime: { value: 0 }, uAmt: { value: 1 } }, THREE.DoubleSide);
    this.ice = new THREE.InstancedMesh(cg, this.iceMat, MAX_SHARDS);
    this.ice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // water
    const sg = new THREE.SphereGeometry(1, 56, 40);
    this.geometries.push(sg);
    const vid = () => ({ uVid: this.vidU, uHasVid: this.hasVidU, uVMap: this.vmapU, uHalf: this.halfU });
    this.waterMat = mat(WATER_VS, WATER_FS, { uTime: { value: 0 }, uAmt: { value: 1 }, uWave: { value: 1 }, uC: { value: V() }, uR: { value: 1 }, ...vid() }, THREE.DoubleSide);
    this.orb = new THREE.Mesh(sg, this.waterMat);
    this.streamMat = mat(STREAM_VS, STREAM_FS, { uTime: { value: 0 }, uAmt: { value: 1 }, uBend: { value: 10 }, ...vid() });
    for (let i = 0; i < 3; i++) {
      const r = new Rope(40, 10);
      this.streams.push(r);
      this.geometries.push(r.geometry);
      const m = new THREE.Mesh(r.geometry, this.streamMat);
      m.frustumCulled = false;
      this.streamMeshes.push(m);
    }
    // nature
    const lg = new THREE.PlaneGeometry(1, 1, 4, 6);
    this.leafKind = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES), 1);
    this.leafAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LEAVES), 1);
    this.leafKind.setUsage(THREE.DynamicDrawUsage);
    this.leafAlpha.setUsage(THREE.DynamicDrawUsage);
    lg.setAttribute('aKind', this.leafKind);
    lg.setAttribute('aAlpha', this.leafAlpha);
    this.geometries.push(lg);
    this.leafMat = mat(LEAF_VS, LEAF_FS, { uAmt: { value: 1 } }, THREE.DoubleSide);
    this.leafMat.depthWrite = true;
    this.leaves = new THREE.InstancedMesh(lg, this.leafMat, MAX_LEAVES);
    this.leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leaves.frustumCulled = false;
    // lightning
    const pg = new THREE.SphereGeometry(1, 48, 36);
    this.geometries.push(pg);
    const pu = { uTime: { value: 0 }, uAmt: { value: 1 }, uCharge: { value: 0 } };
    this.plasmaMat = mat(PLASMA_VS, PLASMA_FS, { ...pu, uShell: { value: 0 } });
    this.plasmaShellMat = mat(PLASMA_VS, PLASMA_FS, { uTime: pu.uTime, uAmt: pu.uAmt, uCharge: pu.uCharge, uShell: { value: 1 } });
    this.plasma = new THREE.Mesh(pg, this.plasmaMat);
    this.plasmaShell = new THREE.Mesh(pg, this.plasmaShellMat);

    for (const o of [this.fire, this.ice, this.orb, ...this.streamMeshes, this.leaves, this.plasma, this.plasmaShell]) {
      o.frustumCulled = false;
      o.visible = false;
      this.scene.add(o);
    }
    layer.prewarm(this.scene);
  }

  update(s: ElementGLState) {
    const amt = s.amount;
    const P = this.layer.toWorld(s.x, s.y, V());
    this.lastPalm.copy(P);
    const S = s.size;
    const el = s.element;
    for (const o of [this.fire, this.ice, this.orb, ...this.streamMeshes, this.plasma, this.plasmaShell]) o.visible = false;
    this.any = amt > 0.003 || this.leafList.length > 0;

    // ---- fire
    if (el === 'fire' && amt > 0.003) {
      this.fire.visible = true;
      const h = S * 3.8;
      this.fire.position.set(P.x, P.y - S * 0.3, P.z + S * 0.2);
      this.fire.scale.set(S * 2.3, h, 1);
      const u = this.fireMat.uniforms;
      u.uTime.value = s.t;
      u.uAmt.value = 0.35 + 0.65 * amt;
      // the flame trails behind a moving hand
      const lean = THREE.MathUtils.clamp(-s.vx / 900, -0.8, 0.8);
      u.uLean.value += (lean - u.uLean.value) * Math.min(1, s.dt * 6);
    }

    // ---- ice
    if (el === 'ice' && s.shards.length) {
      this.ice.visible = true;
      const n = Math.min(MAX_SHARDS, s.shards.length);
      const sorted = [...s.shards].sort((a, b) => a.w - b.w);
      for (let i = 0; i < n; i++) {
        const sh = sorted[i];
        const d = this.dummy;
        // stage angle (y down) → world (y up); a little toward or away from you
        const a = -sh.ang;
        const dir = V(Math.cos(a), Math.sin(a), (sh.seed - 0.5) * 0.9).normalize();
        d.position.set(P.x + Math.cos(a) * S * 0.2, P.y + Math.sin(a) * S * 0.2, P.z + (sh.seed - 0.5) * S * 0.3);
        d.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
        d.rotateY(sh.seed * 6.28);
        const len = sh.len * (1 - Math.pow(1 - sh.grow, 3));
        d.scale.set(sh.w * 0.55, Math.max(0.01, len), sh.w * 0.55);
        d.updateMatrix();
        this.ice.setMatrixAt(i, d.matrix);
        this.iceSeed.setX(i, sh.seed);
        this.iceGrow.setX(i, sh.grow);
      }
      this.ice.count = n;
      this.ice.instanceMatrix.needsUpdate = true;
      this.iceSeed.needsUpdate = true;
      this.iceGrow.needsUpdate = true;
      this.iceMat.uniforms.uTime.value = s.t;
      this.iceMat.uniforms.uAmt.value = Math.max(amt, 0.6);
      this.any = true;
    }

    // ---- water
    if (el === 'water' && amt > 0.003) {
      const R = S * 0.5 * (0.5 + 0.5 * amt);
      this.orb.visible = true;
      this.orb.position.set(P.x, P.y + S * 1.05, P.z + S * 0.4);
      this.orb.scale.setScalar(R);
      this.orb.rotation.y = s.t * 0.6;
      const wu = this.waterMat.uniforms;
      wu.uTime.value = s.t;
      wu.uAmt.value = amt;
      (wu.uC.value as THREE.Vector3).copy(this.orb.position);
      wu.uR.value = R;
      this.streamMat.uniforms.uBend.value = S * 0.1;
      this.useVideo(s);
      this.streamMat.uniforms.uTime.value = s.t;
      this.streamMat.uniforms.uAmt.value = amt;
      this.streams.forEach((rope, r) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < 40; i++) {
          const u = i / 39;
          const a = s.t * (2.4 + r * 0.4) + u * Math.PI * 2.4 + (r * Math.PI * 2) / 3;
          const rad = S * (0.7 + 0.55 * u);
          pts.push(V(P.x + Math.cos(a) * rad, P.y + S * (0.1 + u * 1.9) - Math.sin(a) * rad * 0.18, P.z + Math.sin(a) * rad));
        }
        rope.set(pts, (u) => S * 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.05)) + 0.5);
        this.streamMeshes[r].visible = true;
      });
    }

    // ---- nature: a whirl of leaves and petals
    if (el === 'nature' && amt > 0.2) {
      this.leafSpawn += s.dt * 26 * amt;
      while (this.leafSpawn >= 1 && this.leafList.length < MAX_LEAVES) {
        this.leafSpawn -= 1;
        const petal = Math.random() < 0.32;
        this.leafList.push({
          a: Math.random() * Math.PI * 2,
          r: S * (0.25 + Math.random() * 0.3),
          y: S * (Math.random() * 0.3 - 0.2),
          vy: S * (0.9 + Math.random() * 0.8),
          w: 2.2 + Math.random() * 1.6,
          spin: V(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 4 - 2),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          size: S * (petal ? 0.18 + Math.random() * 0.1 : 0.26 + Math.random() * 0.16),
          kind: petal ? [1, 2, 3][Math.floor(Math.random() * 3)] : Math.random() < 0.5 ? 0 : -1,
          age: 0,
          life: 2.2 + Math.random() * 1.2,
        });
      }
      if (this.leafSpawn > 1) this.leafSpawn = 1;
    }
    if (this.leafList.length) {
      const sway = THREE.MathUtils.clamp(s.vx / 1400, -0.6, 0.6);
      this.leafList = this.leafList.filter((l) => (l.age += s.dt) < l.life);
      this.leafList.forEach((l, i) => {
        l.a += l.w * s.dt;
        l.r += S * 0.35 * s.dt;
        l.y += l.vy * s.dt;
        l.rot.x += l.spin.x * s.dt;
        l.rot.y += l.spin.y * s.dt;
        l.rot.z += l.spin.z * s.dt;
        const d = this.dummy;
        d.position.set(P.x + Math.cos(l.a) * l.r + sway * l.y, P.y + l.y, P.z + Math.sin(l.a) * l.r);
        d.rotation.copy(l.rot);
        const grow = Math.min(1, l.age / 0.35);
        d.scale.set(l.size * (l.kind > 0 ? 0.8 : 0.55) * grow, l.size * grow, l.size * grow);
        d.updateMatrix();
        this.leaves.setMatrixAt(i, d.matrix);
        this.leafKind.setX(i, l.kind);
        this.leafAlpha.setX(i, 1 - Math.max(0, (l.age - l.life + 0.6) / 0.6));
      });
      this.leaves.count = this.leafList.length;
      this.leaves.instanceMatrix.needsUpdate = true;
      this.leafKind.needsUpdate = true;
      this.leafAlpha.needsUpdate = true;
      this.leaves.visible = true;
      this.any = true;
    } else this.leaves.visible = false;

    // ---- lightning
    if (el === 'lightning' && amt > 0.003) {
      const c = s.charge;
      const R = S * (0.22 + 0.22 * c) * (0.6 + 0.4 * amt);
      for (const o of [this.plasma, this.plasmaShell]) {
        o.visible = true;
        o.position.set(P.x, P.y + S * 0.15, P.z + S * 0.5);
      }
      this.plasma.scale.setScalar(R);
      this.plasmaShell.scale.setScalar(R * 1.35);
      const u = this.plasmaMat.uniforms;
      u.uTime.value = s.t;
      u.uAmt.value = amt;
      u.uCharge.value = c;
    }
  }

  /** hand the camera picture to the water shaders (a texture made once, refreshed each video frame) */
  private useVideo(s: ElementGLState) {
    const v = s.video;
    if (!v || !s.videoMap || v.readyState < 2) {
      this.hasVidU.value = 0;
      return;
    }
    if (!this.vidTex || this.vidTex.image !== v) {
      this.vidTex?.dispose();
      this.vidTex = new THREE.VideoTexture(v);
      this.vidTex.colorSpace = THREE.SRGBColorSpace;
      this.vidTex.minFilter = THREE.LinearFilter;
      this.vidTex.generateMipmaps = false;
      this.vidU.value = this.vidTex;
    }
    this.hasVidU.value = 1;
    this.vmapU.value.set(...s.videoMap);
    this.halfU.value.set(this.layer.w / 2, this.layer.h / 2);
  }

  /** stamp the current effect into g, around the palm */
  drawInto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (!this.any) return true;
    const r = this.layer.renderRegion(this.scene, x, y, w, h);
    if (!r) return false;
    g.drawImage(this.layer.canvas, r.sx, r.sy, r.sw, r.sh, r.x, r.y, r.w, r.h);
    return true;
  }

  dispose() {
    this.vidTex?.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.scene.clear();
  }
}
