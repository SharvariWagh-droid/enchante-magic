/**
 * The cinematic compositor: the final picture of the show is assembled here, in
 * one WebGL frame, instead of the 2D stage showing through a transparent 3D layer.
 *
 *   1. the 2D stage (camera, scenes, the person cut-out, every 2D effect, Pip) is
 *      drawn as a texture onto the GL canvas;
 *   2. the 3D scene (creatures, flowers, butterflies) is drawn over it exactly as
 *      before (same tone mapping, same blending);
 *   3. that picture is copied, and a bloom pyramid is built from its bright,
 *      COLOURED parts (magic, not white walls);
 *   4. the final pass adds:
 *      - LIGHT SPILL: the widest level of the bloom (a very soft map of where the
 *        magic light is) multiplies the picture, so fire tints you and the room
 *        orange, ice blue-white, a nebula violet. Every spell gets this for free;
 *      - the bloom itself (glow around bright magic);
 *      - one colour grade for everything (royal-purple shadows, warm highlights,
 *        a gentle contrast curve, highlight roll-off), so photos, paintings and 3D
 *        read as one world;
 *      - a vignette toward obsidian, fine film grain, dithering.
 *
 * Everything is display-referred (the 2D stage is already in display colours), so
 * with the effects turned to zero the picture is the original stage.
 * Cost: one stage-sized texture upload, one copy, two full-screen passes, and a
 * bloom pyramid at ½ (high) or ¼ (medium) resolution. The low tier does not use it.
 */
import * as THREE from 'three';
import { queueCompile, whenLinked } from './programs';
import { atmosphereFor, type Atmosphere } from './atmosphere';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLIT_FS = /* glsl */ `
uniform sampler2D tMap;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0);
}`;

/** the 2D stage over a kingdom: premultiplied alpha (clear where the kingdom shows) */
const OVER_FS = /* glsl */ `
uniform sampler2D tMap;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(tMap, vUv);
}`;

/** a kingdom's linear HDR picture → display colours (ACES filmic, like the 3D layer) */
const WORLD_FS = /* glsl */ `
uniform sampler2D tMap;
uniform float uExposure;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 color) {
  const mat3 ACESInputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACESOutputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color *= uExposure / 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  gl_FragColor = vec4(toSRGB(aces(texture2D(tMap, vUv).rgb)), 1.0);
}`;

/** bright, coloured parts of the picture → the first bloom level */
const PREFILTER_FS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;      // source texel size
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = texture2D(tMap, uv).rgb;
  float m = max(c.r, max(c.g, c.b));
  float n = min(c.r, min(c.g, c.b));
  float sat = m > 1e-3 ? (m - n) / m : 0.0;
  // soft threshold on the brightest channel
  float soft = clamp(m - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, m - uThreshold) / max(m, 1e-4);
  // magic is coloured; a white wall or a lamp glows far less
  w *= mix(0.03, 1.0, smoothstep(0.18, 0.62, sat));
  return c * w;
}
void main() {
  vec2 o = uTexel;
  // 4 bilinear taps = a 4x4 box: no shimmering on small bright sparks
  vec3 c = pick(vUv + vec2(-o.x, -o.y)) + pick(vUv + vec2(o.x, -o.y)) + pick(vUv + vec2(-o.x, o.y)) + pick(vUv + vec2(o.x, o.y));
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;

/** dual-filter downsample (centre + 4 diagonals) */
const DOWN_FS = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += texture2D(tMap, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(o.x, -o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(-o.x, o.y)).rgb;
  c += texture2D(tMap, vUv + vec2(o.x, o.y)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;

/** tent upsample of the coarser level + this level */
const UP_FS = /* glsl */ `
uniform sampler2D tCoarse;
uniform sampler2D tFine;
uniform vec2 uTexel;      // coarse texel size
uniform float uScatter;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tCoarse, vUv).rgb * 4.0;
  c += (texture2D(tCoarse, vUv + vec2(-o.x, 0.0)).rgb + texture2D(tCoarse, vUv + vec2(o.x, 0.0)).rgb
      + texture2D(tCoarse, vUv + vec2(0.0, -o.y)).rgb + texture2D(tCoarse, vUv + vec2(0.0, o.y)).rgb) * 2.0;
  c += texture2D(tCoarse, vUv + vec2(-o.x, -o.y)).rgb + texture2D(tCoarse, vUv + vec2(o.x, -o.y)).rgb
     + texture2D(tCoarse, vUv + vec2(-o.x, o.y)).rgb + texture2D(tCoarse, vUv + vec2(o.x, o.y)).rgb;
  gl_FragColor = vec4(texture2D(tFine, vUv).rgb + c / 16.0 * uScatter, 1.0);
}`;

/**
 * The air of the world behind the magician (½ or ¼ resolution):
 * rgb = light added (motes, aurora), a = mist coverage.
 */
const ATMOS_FS = /* glsl */ `
uniform float uTime;
uniform float uAspect;
uniform float uFullH;
uniform float uMistAmt;
uniform float uMistH;
uniform float uMistSpd;
uniform vec3 uMoteCol;
uniform float uMoteAmt;
uniform float uMoteSize;
uniform float uMoteRise;
uniform float uMoteSway;
uniform float uAurora;
uniform vec3 uAurA;
uniform vec3 uAurB;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);

  // ---- mist: two slow, domain-warped layers, densest near the ground
  float mist = 0.0;
  if (uMistAmt > 0.0) {
    vec2 q = p * vec2(1.4, 2.6) + vec2(uTime * uMistSpd, 0.0);
    float w = fbm(q * 0.7 - vec2(uTime * uMistSpd * 0.5, 0.0));
    float n = fbm(q + vec2(w * 1.2, w * 0.4));
    float n2 = fbm(q * 1.9 + vec2(-uTime * uMistSpd * 1.3, 3.7));
    float h = 1.0 - smoothstep(0.0, max(uMistH, 0.05), vUv.y);
    h = max(h, smoothstep(0.75, 1.0, uMistH) * 0.75);
    mist = uMistAmt * h * smoothstep(0.38, 0.85, n * 0.65 + n2 * 0.45);
  }

  // ---- motes: three depth layers of drifting points (embers, snow, pollen, plankton)
  float motes = 0.0;
  if (uMoteAmt > 0.0) {
    for (int L = 0; L < 3; L++) {
      float fl = float(L);
      float cells = 7.0 + fl * 6.0;
      vec2 gq = p * cells;
      gq.y -= uTime * uMoteRise * (0.55 + fl * 0.4) * cells;
      vec2 id = floor(gq);
      vec2 f = fract(gq);
      float h = hash12(id + fl * 13.7);
      if (h > uMoteAmt * 0.8) continue;
      float sway = min(0.2, uMoteSway * 4.0);
      vec2 c = vec2(0.2 + 0.6 * hash12(id + 3.1) + sin(uTime * (0.6 + h * 1.4) + h * 31.0) * sway, 0.2 + 0.6 * hash12(id + 7.7));
      float r = uMoteSize / uFullH * cells * (0.55 + fl * 0.45) * (0.6 + h);
      float d = length(f - c);
      float tw = 0.55 + 0.45 * sin(uTime * (1.3 + h * 3.0) + h * 40.0);
      motes += (smoothstep(r, 0.0, d) + 0.25 * smoothstep(r * 3.0, 0.0, d)) * tw * (0.45 + fl * 0.3);
    }
  }

  // ---- aurora: curtains rising from a bright, wavering lower edge
  vec3 aur = vec3(0.0);
  if (uAurora > 0.0) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float t = uTime;
      // a curving lower edge high in the sky
      float wave = (fbm(vec2(p.x * 0.8 + fi * 3.1, t * 0.03 + fi * 1.7)) - 0.5) * 0.3 + sin(p.x * 2.2 + t * 0.12 + fi * 2.0) * 0.04;
      float edge = 0.7 + fi * 0.06 + wave;
      float d = vUv.y - edge;
      float body = smoothstep(-0.008, 0.002, d) * exp(-max(d, 0.0) * (11.0 + fi * 3.0));
      // fine vertical rays that drift, and whole sections that brighten and fade
      float fold = fbm(vec2(p.x * 3.0 + fi * 5.0, t * 0.05));
      float rays = pow(vnoise(vec2(p.x * 26.0 + fold * 6.0 + fi * 11.0, t * 0.15)), 1.6);
      float section = smoothstep(0.35, 0.75, vnoise(vec2(p.x * 1.4 + fi * 4.0, t * 0.04 + fi)));
      vec3 col = mix(uAurA, uAurB, smoothstep(0.0, 0.1, d));
      aur += col * body * (0.25 + 0.75 * rays) * section * (0.8 - fi * 0.2);
    }
    aur *= uAurora * 1.4 * smoothstep(0.45, 0.7, vUv.y);
  }

  gl_FragColor = vec4(uMoteCol * motes + aur, clamp(mist, 0.0, 1.0));
}`;

/** light shafts: the picture's own bright light (and a sky light) smeared toward its source */
const RAYS_FS = /* glsl */ `
uniform sampler2D tBright;
uniform vec2 uSource;
uniform float uSun;
uniform float uAspect;
uniform float uTime;
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}

void main() {
  const int N = 28;
  vec2 delta = (vUv - uSource) * (0.92 / float(N));
  vec2 c = vUv;
  float decay = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    c -= delta;
    vec3 s = texture2D(tBright, clamp(c, 0.0, 1.0)).rgb;
    // the sky light: a soft disc at the source, broken into shafts by a slowly
    // turning pattern of gaps (leaves, clouds, waves)
    vec2 to = (c - uSource) * vec2(uAspect, 1.0);
    float ang = atan(to.x, to.y);
    float gaps = smoothstep(0.35, 0.85, vnoise(vec2(ang * 9.0, uTime * 0.07)) * 0.7 + vnoise(vec2(ang * 23.0, uTime * 0.11 + 4.0)) * 0.5);
    float sun = uSun * smoothstep(0.55, 0.0, length(to)) * gaps;
    acc += (s + vec3(sun)) * decay;
    decay *= 0.94;
  }
  gl_FragColor = vec4(acc / float(N), 1.0);
}`;

const FINAL_FS = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tSpill;
uniform float uBloom;
uniform float uSpill;
uniform float uGrade;
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
uniform float uTime;
uniform vec2 uRes;
// the world's atmosphere (uAtmosK = 0: none)
uniform sampler2D tAtmos;
uniform sampler2D tRays;
uniform float uAtmosK;
uniform vec3 uMistCol;
uniform vec3 uRayCol;
uniform float uRays;
uniform vec3 uHaze;
uniform float uHazeAmt;
uniform vec4 uPerson;   // the magician's corner (uv, y up): x0, y0, x1, y1
varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec3 spill = texture2D(tSpill, vUv).rgb;

  // magic light falls on the room and on you: each surface takes the light's colour
  // in proportion to its own (a dark coat stays dark, a face lights up)
  // (the light falls on surfaces, not on the light itself: bright coloured pixels are
  // the magic, and lighting them by their own glow would flatten a flame to one colour)
  float lc0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float c0m = max(c.r, max(c.g, c.b));
  float c0sat = c0m > 1e-3 ? (c0m - min(c.r, min(c.g, c.b))) / c0m : 0.0;
  float emitter = smoothstep(0.35, 0.8, c0m) * smoothstep(0.3, 0.75, c0sat);
  vec3 col = c + c * min(spill * uSpill, vec3(1.6)) * (1.0 - emitter);
  // the glow surrounds bright magic rather than covering it (keeps the licks of a flame)
  col += bloom * uBloom * (1.0 - 0.65 * clamp(lc0, 0.0, 1.0));

  // ---- the world's air, behind the magician (their corner keeps clear)
  // the magician's own corner (their live camera picture): 1 inside, 0 elsewhere
  vec2 inP = smoothstep(uPerson.xy - 0.03, uPerson.xy + 0.03, vUv) * (1.0 - smoothstep(uPerson.zw - 0.03, uPerson.zw + 0.03, vUv));
  float camK = inP.x * inP.y;
  if (uAtmosK > 0.0) {
    float pm = uAtmosK * (1.0 - 0.88 * camK);
    float lum = clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    vec4 at = texture2D(tAtmos, vUv);
    // far air lifts the dark tones (more toward the sky)
    col += uHaze * uHazeAmt * pm * (1.0 - smoothstep(0.0, 0.55, lum)) * (0.45 + 0.55 * vUv.y);
    // mist veils what is behind it
    col = mix(col, uMistCol, at.a * 0.85 * pm);
    // light shafts and the sky's own light (motes, aurora) show most against the dark
    col += texture2D(tRays, vUv).rgb * uRayCol * uRays * pm;
    col += at.rgb * pm * (1.0 - 0.6 * lum);
  }

  // ---- one grade for the whole world
  // a cool violet night everywhere; warmed back where the magic's light falls,
  // so the light of a spell is what brings colour to the room
  float magic = clamp(dot(spill, vec3(0.3333)) * uSpill * 2.5, 0.0, 1.0);
  // (saturated pixels are the magic itself: they keep their colour and brightness)
  float cm = max(col.r, max(col.g, col.b));
  float csat = cm > 1e-3 ? (cm - min(col.r, min(col.g, col.b))) / cm : 0.0;
  float keep = max(magic, smoothstep(0.25, 0.7, csat));
  // (the moonlit exposure is for the world: the camera picture of you keeps its own brightness)
  vec3 g = col * mix(uExposure, 1.0, max(keep * 0.7, camK));
  g *= mix(vec3(0.95, 0.9, 1.06), vec3(1.0), keep);
  // gentle S-curve
  vec3 s = clamp(g, 0.0, 1.0);
  g = mix(g, s * s * (3.0 - 2.0 * s), 0.25);
  // shadows lean to deep royal purple
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  float sh = pow(1.0 - clamp(l, 0.0, 1.0), 3.0) * (1.0 - 0.7 * camK);
  g = g * mix(vec3(1.0), vec3(0.93, 0.86, 1.04), sh) + vec3(0.028, 0.008, 0.048) * sh;
  // highlights roll off in brightness only: fire stays orange instead of bleaching
  float lb = dot(g, vec3(0.2126, 0.7152, 0.0722));
  float lc = lb < 0.88 ? lb : 0.88 + 0.12 * (1.0 - exp(-(lb - 0.88) * 6.0));
  g *= lc / max(lb, 1e-4);
  col = mix(col, g, uGrade);

  // ---- vignette toward obsidian
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float v = smoothstep(0.32, 1.0, length(q));
  col = mix(col, col * vec3(0.2, 0.13, 0.27), v * uVignette * (1.0 - camK));

  // ---- film grain (stronger in the shadows) and dithering against banding
  float n = hash(vUv * uRes + fract(uTime) * 61.7) - 0.5;
  col += n * uGrain * (1.0 - 0.6 * clamp(l, 0.0, 1.0));
  col += (hash(vUv * uRes * 1.37 + 3.1) - 0.5) / 255.0;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export interface CompositorSettings {
  /** 0 = off (the compositor is not used), 1 = medium, 2 = high */
  tier: number;
  /** seconds, for the grain */
  time: number;
  /** reduced motion: the grain stops moving */
  still: boolean;
  /** the world behind the magician; person = their corner in stage px */
  world?: { id: string; k: number; person: { x0: number; y0: number; x1: number; y1: number } | null } | null;
  /** stage size in CSS px (to place the person's corner) */
  stageW?: number;
  stageH?: number;
  /** a 3D kingdom behind the stage: draws its linear HDR picture into `target`; false = not drawn */
  kingdom?: ((target: THREE.WebGLRenderTarget) => boolean) | null;
  /** exposure for the kingdom's tone mapping */
  kingdomExposure?: number;
}

function makeMat(fs: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
}

export class Compositor {
  /** the look; exposed so a later phase (or a spell) can tune it */
  readonly look = { bloom: 0.7, spill: 3.2, grade: 1, vignette: 0.8, grain: 0.026, exposure: 0.84, threshold: 0.55, knee: 0.25, scatter: 0.85 };

  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh;
  private stageTex: THREE.CanvasTexture;
  private stageW = 0;
  private stageH = 0;
  private readonly stage: HTMLCanvasElement;
  private frameTex: THREE.FramebufferTexture | null = null;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private sizeKey = '';
  private readonly size = new THREE.Vector2();
  private readonly origin = new THREE.Vector2(0, 0);
  private readonly rtType: THREE.TextureDataType;

  private readonly blit = makeMat(BLIT_FS, { tMap: { value: null } });
  private readonly over = (() => {
    const m = makeMat(OVER_FS, { tMap: { value: null } });
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.transparent = true;
    return m;
  })();
  private readonly worldMat = makeMat(WORLD_FS, { tMap: { value: null }, uExposure: { value: 1 } });
  private worldRT: THREE.WebGLRenderTarget | null = null;
  private worldKey = '';
  private readonly prefilter = makeMat(PREFILTER_FS, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.6 }, uKnee: { value: 0.2 } });
  private readonly downMat = makeMat(DOWN_FS, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
  private readonly upMat = makeMat(UP_FS, { tCoarse: { value: null }, tFine: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 0.9 } });
  private readonly final = makeMat(FINAL_FS, {
    tScene: { value: null },
    tBloom: { value: null },
    tSpill: { value: null },
    uBloom: { value: 0 },
    uSpill: { value: 0 },
    uGrade: { value: 1 },
    uExposure: { value: 1 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    tAtmos: { value: null },
    tRays: { value: null },
    uAtmosK: { value: 0 },
    uMistCol: { value: new THREE.Color() },
    uRayCol: { value: new THREE.Color() },
    uRays: { value: 0 },
    uHaze: { value: new THREE.Color() },
    uHazeAmt: { value: 0 },
    uPerson: { value: new THREE.Vector4(0, 0, 0, 0) },
  });
  private readonly atmosMat = makeMat(ATMOS_FS, {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uFullH: { value: 720 },
    uMistAmt: { value: 0 },
    uMistH: { value: 0.3 },
    uMistSpd: { value: 0.02 },
    uMoteCol: { value: new THREE.Color() },
    uMoteAmt: { value: 0 },
    uMoteSize: { value: 2 },
    uMoteRise: { value: 0 },
    uMoteSway: { value: 0 },
    uAurora: { value: 0 },
    uAurA: { value: new THREE.Color() },
    uAurB: { value: new THREE.Color() },
  });
  private readonly raysMat = makeMat(RAYS_FS, {
    tBright: { value: null },
    uSource: { value: new THREE.Vector2(0.5, 1) },
    uSun: { value: 0 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
  });
  private atmosRT: THREE.WebGLRenderTarget | null = null;
  private raysRT: THREE.WebGLRenderTarget | null = null;
  /** the world's atmosphere, faded in and out (kept while it fades) */
  private atmos: Atmosphere | null = null;
  /** set when freed: passes still waiting to compile ahead are left */
  private disposed = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    stage: HTMLCanvasElement,
  ) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blit);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.stage = stage;
    this.stageTex = this.makeStageTex();
    const ext = renderer.extensions;
    this.rtType = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.compileAhead();
  }

  /**
   * Hands every pass's shader to the driver now, each for the target it draws into (the
   * screen or a float target: their variants differ), to compile beside the show, in turn
   * with everything else compiled ahead (see ./programs). The kingdom's two passes and the
   * air's were compiled on their first use, on the frame a guardian's world appeared: ~0.6 s
   * frozen on Direct3D.
   */
  private compileAhead() {
    const r = this.renderer;
    if (typeof r.compile !== 'function') return;
    const probe = new THREE.WebGLRenderTarget(4, 4, { type: this.rtType, depthBuffer: false, stencilBuffer: false });
    const passes: [THREE.ShaderMaterial, THREE.WebGLRenderTarget | null][] = [
      [this.blit, null], [this.over, null], [this.worldMat, null], [this.final, null],
      [this.prefilter, probe], [this.downMat, probe], [this.upMat, probe], [this.atmosMat, probe], [this.raysMat, probe],
    ];
    const compiled = passes.map(([mat, target]) =>
      queueCompile(r, () => {
        // (freed meanwhile: its materials went with it)
        if (this.disposed) return;
        const prevTarget = r.getRenderTarget();
        const prevTone = r.toneMapping;
        const prevMat = this.quad.material;
        try {
          // (every pass draws with tone mapping off: see render())
          r.toneMapping = THREE.NoToneMapping;
          r.setRenderTarget(target);
          this.quad.material = mat;
          r.compile(this.quadScene, this.quadCam);
        } finally {
          this.quad.material = prevMat;
          r.setRenderTarget(prevTarget);
          r.toneMapping = prevTone;
        }
      }),
    );
    void Promise.allSettled(compiled).then(() => probe.dispose());
    // (each looked over as soon as it is linked, not on its first use; a pass that could
    // not be compiled ahead compiles on its first use)
    for (const c of compiled) c.then((made) => whenLinked(r, made)).catch(() => undefined);
  }

  private makeStageTex() {
    const t = new THREE.CanvasTexture(this.stage);
    t.colorSpace = THREE.NoColorSpace;
    // the stage is clear where a 3D kingdom shows through: blend it premultiplied
    t.premultiplyAlpha = true;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    this.stageW = this.stage.width;
    this.stageH = this.stage.height;
    return t;
  }

  private ensure(tier: number) {
    // three allocates a texture's storage once and later only overwrites it:
    // when the adaptive render scale resizes the stage canvas, a new texture
    // is needed or the smaller picture lands in a corner of the old one
    if (this.stage.width !== this.stageW || this.stage.height !== this.stageH) {
      this.stageTex.dispose();
      this.stageTex = this.makeStageTex();
    }
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(2, Math.floor(this.size.x));
    const h = Math.max(2, Math.floor(this.size.y));
    const key = `${w}x${h}/${tier}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    this.frameTex?.dispose();
    this.frameTex = new THREE.FramebufferTexture(w, h);
    this.frameTex.minFilter = THREE.LinearFilter;
    this.frameTex.magFilter = THREE.LinearFilter;
    for (const rt of [...this.down, ...this.up]) rt.dispose();
    this.atmosRT?.dispose();
    this.raysRT?.dispose();
    this.atmosRT = null;
    this.raysRT = null;
    this.down = [];
    this.up = [];
    // high: ½ res and 6 levels (down to 1/64); medium: ¼ res and 5 levels
    const levels = tier >= 2 ? 6 : 5;
    let lw = Math.max(1, Math.round(w / (tier >= 2 ? 2 : 4)));
    let lh = Math.max(1, Math.round(h / (tier >= 2 ? 2 : 4)));
    for (let i = 0; i < levels; i++) {
      const opts = { type: this.rtType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      this.down.push(new THREE.WebGLRenderTarget(lw, lh, opts));
      if (i < levels - 1) this.up.push(new THREE.WebGLRenderTarget(lw, lh, opts));
      lw = Math.max(1, Math.round(lw / 2));
      lh = Math.max(1, Math.round(lh / 2));
    }
  }

  /** the kingdom's own HDR target: below stage resolution on the lower tiers, multisampled */
  private ensureWorldRT(tier: number) {
    // (measured on an Intel Iris Xe: below ~0.8 the kingdoms turn to visible stair-steps
    // while frames barely get faster, so the low tier keeps 80 % and some antialiasing)
    const sc = tier >= 2 ? 1 : tier === 1 ? 0.9 : 0.8;
    const w = Math.max(2, Math.round(this.size.x * sc));
    const h = Math.max(2, Math.round(this.size.y * sc));
    const key = `${w}x${h}/${tier}`;
    if (key !== this.worldKey || !this.worldRT) {
      this.worldKey = key;
      this.worldRT?.dispose();
      this.worldRT = new THREE.WebGLRenderTarget(w, h, {
        type: this.rtType,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 2,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
      });
    }
    return this.worldRT;
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  /** draws the whole frame onto the GL canvas */
  render(scene: THREE.Scene, camera: THREE.Camera, opts: CompositorSettings) {
    const r = this.renderer;
    this.ensure(opts.tier);
    const L = this.look;
    const prevAutoClear = r.autoClear;
    const prevTone = r.toneMapping;

    // 1. the 2D stage
    this.stageTex.needsUpdate = true;
    let picture: THREE.Texture = this.stageTex;
    r.toneMapping = THREE.NoToneMapping;
    // 0. a 3D kingdom first, the stage over it
    const worldRT = opts.kingdom ? this.ensureWorldRT(opts.tier) : null;
    let world = false;
    if (worldRT && opts.kingdom) {
      r.toneMapping = prevTone;
      world = opts.kingdom(worldRT);
      r.toneMapping = THREE.NoToneMapping;
    }
    if (world && worldRT) {
      this.worldMat.uniforms.tMap.value = worldRT.texture;
      this.worldMat.uniforms.uExposure.value = opts.kingdomExposure ?? 1;
      this.pass(this.worldMat, null);
      r.autoClear = false;
      this.over.uniforms.tMap.value = this.stageTex;
      this.pass(this.over, null);
      if (scene.children.length) {
        r.toneMapping = prevTone;
        r.render(scene, camera);
        r.toneMapping = THREE.NoToneMapping;
      }
      r.autoClear = prevAutoClear;
      r.copyFramebufferToTexture(this.frameTex!, this.origin);
      picture = this.frameTex!;
    } else if (scene.children.length) {
      this.blit.uniforms.tMap.value = this.stageTex;
      this.pass(this.blit, null);
      // 2. the 3D scene over it, exactly as the transparent layer drew it
      r.toneMapping = prevTone;
      r.autoClear = false;
      r.render(scene, camera);
      r.autoClear = prevAutoClear;
      // 3. copy the combined picture
      r.copyFramebufferToTexture(this.frameTex!, this.origin);
      picture = this.frameTex!;
      r.toneMapping = THREE.NoToneMapping;
    }
    // (no 3D object on stage: the passes read the 2D stage directly)

    // the bloom pyramid
    const d = this.down;
    const pf = this.prefilter.uniforms;
    pf.tMap.value = picture;
    pf.uTexel.value.set(1 / this.size.x, 1 / this.size.y);
    pf.uThreshold.value = L.threshold;
    pf.uKnee.value = L.knee;
    this.pass(this.prefilter, d[0]);
    for (let i = 1; i < d.length; i++) {
      this.downMat.uniforms.tMap.value = d[i - 1].texture;
      this.downMat.uniforms.uTexel.value.set(1 / d[i - 1].width, 1 / d[i - 1].height);
      this.pass(this.downMat, d[i]);
    }
    let coarse = d[d.length - 1];
    this.upMat.uniforms.uScatter.value = L.scatter;
    for (let i = d.length - 2; i >= 0; i--) {
      this.upMat.uniforms.tCoarse.value = coarse.texture;
      this.upMat.uniforms.tFine.value = d[i].texture;
      this.upMat.uniforms.uTexel.value.set(1 / coarse.width, 1 / coarse.height);
      this.pass(this.upMat, this.up[i]);
      coarse = this.up[i];
    }

    // the world's air
    // (a 3D kingdom has its own mist, light and motes: the 2D world's air steps back)
    // (the magician's corner is set by the atmosphere below, when there is one)
    (this.final.uniforms.uPerson.value as THREE.Vector4).set(-1, -1, -1, -1);
    const atK = this.renderAtmosphere(opts, d) * (world ? 0.3 : 1);

    // 4. the final picture
    const f = this.final.uniforms;
    f.uAtmosK.value = atK;
    f.tScene.value = picture;
    f.tBloom.value = this.up[0].texture;
    // the widest light: a level that has gathered the coarse ones (≈ 1/16 of the stage)
    f.tSpill.value = this.up[Math.min(this.up.length - 1, 3)].texture;
    // the pyramid sums ~levels × scatter: normalise so the look holds across tiers
    const norm = 1 / (1 + L.scatter * (d.length - 1) * 0.55);
    f.uBloom.value = L.bloom * norm * 2.2;
    f.uSpill.value = L.spill * norm * 2.2;
    // a kingdom keeps its own colours: the moonlit grade only tints it
    f.uGrade.value = L.grade * (world ? 0.35 : 1);
    // Over the camera picture (the cinematic setting outside a kingdom) the moonlit
    // exposure and the heavy vignette made the room look dark: the camera keeps
    // nearly its own brightness and only a light vignette. In a kingdom the
    // world is moonlit, and your corner is kept out of it (camK in the shader).
    f.uExposure.value = world ? L.exposure : L.exposure + (1 - L.exposure) * 0.8;
    // (in a 3D kingdom you stand in its bottom corner: a heavy vignette darkened you there,
    // and film grain made the camera picture look dirty: a light vignette and no grain)
    f.uVignette.value = L.vignette * (world ? 0.3 : 0.4);
    f.uGrain.value = world ? 0 : L.grain;
    f.uTime.value = opts.still ? 0 : opts.time;
    f.uRes.value.set(this.size.x, this.size.y);
    this.pass(this.final, null);
    r.toneMapping = prevTone;
  }

  /** mist, motes, aurora and light shafts of the world behind the magician; returns its strength */
  private renderAtmosphere(opts: CompositorSettings, d: THREE.WebGLRenderTarget[]) {
    const w = opts.world;
    const next = w && w.k > 0.004 ? atmosphereFor(w.id) : null;
    if (next) this.atmos = next;
    const a = this.atmos;
    const k = next ? w!.k : 0;
    if (!a || k <= 0.004) return 0;
    const opt = { type: this.rtType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.atmosRT ??= new THREE.WebGLRenderTarget(d[0].width, d[0].height, opt);
    this.raysRT ??= new THREE.WebGLRenderTarget(d[1].width, d[1].height, opt);
    const aspect = this.size.x / this.size.y;
    const t = opts.still ? 0 : opts.time;
    const u = this.atmosMat.uniforms;
    u.uTime.value = t;
    u.uAspect.value = aspect;
    u.uFullH.value = 720; // mote sizes are given for a 720-px-high stage, and scale with it
    u.uMistAmt.value = a.mistAmount;
    u.uMistH.value = a.mistHeight;
    u.uMistSpd.value = opts.still ? 0 : a.mistSpeed;
    (u.uMoteCol.value as THREE.Color).setRGB(...a.motes);
    u.uMoteAmt.value = a.moteAmount;
    u.uMoteSize.value = a.moteSize;
    u.uMoteRise.value = a.moteRise;
    u.uMoteSway.value = a.moteSway;
    u.uAurora.value = a.aurora;
    (u.uAurA.value as THREE.Color).setRGB(...a.auroraA);
    (u.uAurB.value as THREE.Color).setRGB(...a.auroraB);
    this.pass(this.atmosMat, this.atmosRT);
    const r = this.raysMat.uniforms;
    if (a.rays > 0) {
      r.tBright.value = d[0].texture;
      (r.uSource.value as THREE.Vector2).set(a.raySource[0], a.raySource[1]);
      r.uSun.value = a.raySun;
      r.uAspect.value = aspect;
      r.uTime.value = t;
      this.pass(this.raysMat, this.raysRT);
    }
    const f = this.final.uniforms;
    f.tAtmos.value = this.atmosRT.texture;
    f.tRays.value = this.raysRT.texture;
    (f.uMistCol.value as THREE.Color).setRGB(...a.mist);
    (f.uRayCol.value as THREE.Color).setRGB(...a.rayColor);
    f.uRays.value = a.rays * 2.2;
    (f.uHaze.value as THREE.Color).setRGB(...a.haze);
    f.uHazeAmt.value = a.hazeAmount;
    const pr = w!.person;
    const W = opts.stageW ?? 1;
    const H = opts.stageH ?? 1;
    if (pr) (f.uPerson.value as THREE.Vector4).set(pr.x0 / W, 1 - pr.y1 / H, pr.x1 / W, 1 - pr.y0 / H);
    else (f.uPerson.value as THREE.Vector4).set(-1, -1, -1, -1);
    return k;
  }

  /**
   * frees the GPU memory (every render target, the frame copy, the stage upload)
   * but keeps the compiled passes: rebuilding the compositor after the 2D stage had
   * been shown alone meant compiling its nine shaders again, which on Direct3D froze
   * the page for ~1 s at the moment a guardian appeared, on every cast
   */
  releaseTargets() {
    this.atmosRT?.dispose();
    this.raysRT?.dispose();
    this.atmosRT = null;
    this.raysRT = null;
    for (const rt of [...this.down, ...this.up]) rt.dispose();
    this.down = [];
    this.up = [];
    this.frameTex?.dispose();
    this.frameTex = null;
    this.worldRT?.dispose();
    this.worldRT = null;
    this.sizeKey = '';
    this.worldKey = '';
    // (three uploads the stage canvas again on its next use)
    this.stageTex.dispose();
  }

  dispose() {
    this.disposed = true;
    this.atmosRT?.dispose();
    this.raysRT?.dispose();
    for (const rt of [...this.down, ...this.up]) rt.dispose();
    this.frameTex?.dispose();
    this.worldRT?.dispose();
    this.stageTex.dispose();
    this.quad.geometry.dispose();
    for (const m of [this.blit, this.over, this.worldMat, this.prefilter, this.downMat, this.upMat, this.final, this.atmosMat, this.raysMat]) m.dispose();
  }
}
