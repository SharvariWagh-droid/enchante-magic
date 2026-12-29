/**
 * A real 3D dragon on the WebGL layer (the Never-Ending Hat's finale dragon and,
 * with the frost palette, the Awakening's Frost Dragon).
 *
 * It follows the spine the 2D spell already computes from its flight path (head
 * first, stage px), so the choreography stays the spell's own; this module only
 * gives it a body:
 * - a scaled body tube (rebuilt each frame along the spine): overlapping scales of
 *   an even size along the whole body, belly plates, a darker dorsal ridge, glowing
 *   crevices between the scales (embers / frost light), glossy highlights;
 * - raked dorsal spikes and a spade at the tail tip;
 * - a head: skull, brow ridges, long snout, hinged lower jaw with teeth, a glowing
 *   mouth, two pairs of swept horns, cheek spikes, eyes with slit pupils;
 * - two bat-like wings on a bone rig (arm, forearm, four fingers) with a leathery
 *   membrane between the bones, a scalloped trailing edge, veins, and light shining
 *   through it when it is lit from behind; a wave runs out along the wing as it beats;
 * - legs tucked under it in flight, with claws;
 * - a fire jet (or a frost breath) from the jaws, lighting the head from below.
 * The body rolls smoothly through a turn: half-way it shows its back to you.
 */
import * as THREE from 'three';
import type { GLLayer } from '../GLLayer';
import { FIRE_GLSL, NOISE_GLSL } from '../shaders/fireGlsl';

export type DragonPalette = 'fire' | 'frost' | 'obsidian' | 'ember' | 'tide' | 'shadow' | 'solar' | 'crystal' | 'venom' | 'sapphire' | 'seawing';

export interface DragonPose {
  /** body spine, head first, in stage px */
  spine: { x: number; y: number }[];
  /** the 2D body scale (px): the body is about 1.15·S long */
  S: number;
  /** wingbeat phase (rad) */
  flap: number;
  /** 0 … 1 how strongly it breathes fire */
  breath: number;
  /** 0 … 1 how far the jaw is open */
  jaw: number;
  /** seconds */
  t: number;
  dt: number;
  alpha: number;
  /** aim the breath at this stage point (it still leaves the jaws) */
  aim?: { x: number; y: number } | null;
  /** 0 … 1: turn its head to show you its face (a three-quarter view, eyes and jaws
   *  toward you) instead of the top of its head; its orientation eases, never snaps */
  face?: number;
  /** 0 … 1: roll its body to show you its belly (0: its back toward you, as it swims;
   *  0.5: in profile; 1: chest and belly plates toward you, wings spread behind it) */
  show?: number;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function premulBlend<M extends THREE.Material>(m: M): M {
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.transparent = true;
  m.premultipliedAlpha = true;
  return m;
}

// ------------------------------------------------------------------ palettes
interface Pal {
  back: THREE.Color;
  side: THREE.Color;
  belly: THREE.Color;
  crev: THREE.Color; // glow between the scales
  horn0: THREE.Color;
  horn1: THREE.Color;
  memTop: THREE.Color;
  memLit: THREE.Color; // membrane with light through it
  eye: THREE.Color;
  mouth: THREE.Color;
  spec: number;
  /** glow between the scales at rest */
  heat?: number;
  /** breath colours (cool edge, hot core) for a tinted breath; none = fire */
  jet?: [THREE.Color, THREE.Color];
  frostJet?: boolean;
  /** a body of living water instead of scales */
  liquid?: boolean;
  wings?: boolean;
  /** head size relative to the default */
  head?: number;
  /** an eastern dragon's long whiskers, a flowing mane behind the head, and four strong
   *  limbs reaching out with spread claws as it swims (instead of tucked under it) */
  eastern?: boolean;
  /** false: a legless sea serpent (no limbs, no claws) */
  legs?: boolean;
  /** pearlescent scales: a thin-film sheen (lilac, blue, rose) that shifts with the angle */
  pearl?: boolean;
  /** (liquid) dense water: foam streaks rolling along it, and barely see-through */
  dense?: boolean;
  /** translucent fin frills: down the back, a flowing tail fin, fans either side of the
   *  head and a pair of pectoral fins (instead of dorsal spikes) */
  fins?: boolean;
  /** (pearl) a sea sheen instead: teal, aqua and sea-green, no rose or lilac */
  seaSheen?: boolean;
  /** a stouter body: chest and belly this many times as deep (the neck and the tail's
   *  whip stay slim) */
  girth?: number;
  /** the long horns rise as antlers (up and back, each with two tines) instead of
   *  sweeping straight back */
  antlers?: boolean;
  /** wingspan relative to the default */
  wingSpan?: number;
  /** (eastern) its flowing mane of strands behind the head; by default only without fins */
  mane?: boolean;
}
const lin = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const PALETTES: Record<DragonPalette, Pal> = {
  fire: {
    back: lin(0.03, 0.007, 0.006),
    side: lin(0.17, 0.022, 0.012),
    belly: lin(0.42, 0.2, 0.07),
    crev: lin(1.4, 0.34, 0.04),
    horn0: lin(0.06, 0.035, 0.025),
    horn1: lin(0.62, 0.5, 0.34),
    memTop: lin(0.06, 0.012, 0.008),
    memLit: lin(0.9, 0.16, 0.02),
    eye: lin(2.4, 1.2, 0.12),
    mouth: lin(2.2, 0.6, 0.06),
    spec: 0.45,
  },
  frost: {
    back: lin(0.26, 0.45, 0.62),
    side: lin(0.5, 0.72, 0.86),
    belly: lin(0.82, 0.92, 0.98),
    crev: lin(0.35, 0.9, 1.6),
    horn0: lin(0.6, 0.8, 0.95),
    horn1: lin(0.95, 0.99, 1.0),
    memTop: lin(0.34, 0.55, 0.72),
    memLit: lin(0.55, 0.9, 1.3),
    eye: lin(0.9, 2.2, 3.0),
    mouth: lin(0.6, 1.4, 2.2),
    spec: 0.9,
    frostJet: true,
  },
  // the fire kingdom's VORKHAL: deep crimson scales, molten gold underneath,
  // embers glowing in every seam, bone-gold horns, fire through the wings
  ember: {
    back: lin(0.11, 0.012, 0.008),
    side: lin(0.32, 0.05, 0.018),
    belly: lin(0.62, 0.32, 0.08),
    crev: lin(2.4, 0.75, 0.08),
    horn0: lin(0.2, 0.12, 0.06),
    horn1: lin(0.9, 0.72, 0.42),
    memTop: lin(0.14, 0.02, 0.01),
    memLit: lin(1.35, 0.34, 0.04),
    eye: lin(3.4, 1.9, 0.2),
    mouth: lin(2.8, 0.9, 0.08),
    spec: 0.6,
    heat: 0.75,
    head: 1.2,
  },
  // black volcanic glass with lava burning in every crack, bone-white horns
  obsidian: {
    back: lin(0.012, 0.01, 0.012),
    side: lin(0.05, 0.042, 0.042),
    belly: lin(0.11, 0.05, 0.03),
    crev: lin(2.6, 0.62, 0.06),
    horn0: lin(0.16, 0.13, 0.1),
    horn1: lin(0.86, 0.8, 0.68),
    memTop: lin(0.03, 0.02, 0.02),
    memLit: lin(1.2, 0.25, 0.02),
    eye: lin(3.2, 1.3, 0.08),
    mouth: lin(2.8, 0.8, 0.06),
    spec: 0.55,
    heat: 0.95,
    head: 1.35,
  },
  // a sea dragon made of water
  tide: {
    back: lin(0.02, 0.12, 0.2),
    side: lin(0.08, 0.32, 0.46),
    belly: lin(0.55, 0.82, 0.92),
    crev: lin(0.5, 1.2, 1.6),
    horn0: lin(0.3, 0.6, 0.75),
    horn1: lin(0.85, 0.97, 1.0),
    memTop: lin(0.1, 0.3, 0.45),
    memLit: lin(0.4, 0.9, 1.2),
    eye: lin(1.2, 2.6, 3.4),
    mouth: lin(0.5, 1.3, 2.0),
    spec: 1.2,
    heat: 0.3,
    jet: [lin(0.2, 0.55, 0.85), lin(0.85, 0.98, 1.0)],
    liquid: true,
    wings: false,
    head: 1.2,
  },
  // NERATHYS, the water guardian (the owner's brief): a majestic eastern water dragon, the
  // Dragon Egg dragon's own head, horns and teeth on a long serpent body: deep sapphire
  // along the back, royal ocean blue down the sides with a turquoise and aquamarine sheen,
  // pearl-white belly plates, antler horns, long whiskers, a flowing mane, fins down its
  // back and by its head, four clawed legs, glowing aqua eyes; solid (not see-through),
  // with a soft water light round its edges
  sapphire: {
    back: lin(0.006, 0.03, 0.16),
    side: lin(0.02, 0.16, 0.46),
    belly: lin(0.66, 0.74, 0.78),
    crev: lin(0.25, 1.1, 1.3),
    horn0: lin(0.3, 0.5, 0.62),
    horn1: lin(0.86, 0.94, 0.97),
    memTop: lin(0.1, 0.42, 0.55),
    memLit: lin(0.5, 1.3, 1.25),
    eye: lin(0.6, 2.8, 2.6),
    mouth: lin(0.5, 1.3, 2.0),
    spec: 1.2,
    heat: 0.4,
    jet: [lin(0.2, 0.6, 0.95), lin(0.85, 0.99, 1.05)],
    pearl: true,
    seaSheen: true,
    girth: 1.2,
    antlers: true,
    wings: false,
    head: 1.15,
    eastern: true,
    fins: true,
    mane: true,
  },
  // NERATHYS with wings (?wingeddragon: the owner's character sheet, "Nerathys · The Water
  // Dragon"): iridescent sea-blue scales shimmering teal, a cream belly of broad plates,
  // translucent aqua wings glowing where the light comes through, pale antler horns, fin
  // fans either side of the head, whiskers, four clawed legs, a fin-tipped tail and
  // glowing aqua eyes
  seawing: {
    back: lin(0.012, 0.06, 0.2),
    side: lin(0.05, 0.27, 0.52),
    belly: lin(0.5, 0.52, 0.36),
    crev: lin(0.3, 1.25, 1.35),
    horn0: lin(0.32, 0.55, 0.68),
    horn1: lin(0.88, 0.95, 0.98),
    memTop: lin(0.12, 0.5, 0.58),
    memLit: lin(0.6, 1.5, 1.3),
    eye: lin(0.6, 2.8, 2.6),
    mouth: lin(0.5, 1.3, 2.0),
    spec: 1.1,
    heat: 0.45,
    jet: [lin(0.2, 0.55, 0.85), lin(0.85, 0.98, 1.0)],
    pearl: true,
    seaSheen: true,
    girth: 1.45,
    antlers: true,
    wingSpan: 1.3,
    head: 1.1,
    eastern: true,
    fins: true,
  },
  shadow: {
    back: lin(0.01, 0.005, 0.02),
    side: lin(0.045, 0.02, 0.075),
    belly: lin(0.09, 0.05, 0.13),
    crev: lin(0.8, 0.15, 2.0),
    horn0: lin(0.04, 0.02, 0.06),
    horn1: lin(0.35, 0.25, 0.45),
    memTop: lin(0.02, 0.01, 0.04),
    memLit: lin(0.6, 0.15, 1.3),
    eye: lin(2.2, 0.6, 3.4),
    mouth: lin(1.4, 0.3, 2.6),
    spec: 0.5,
    heat: 0.7,
    jet: [lin(0.05, 0.0, 0.12), lin(0.9, 0.35, 2.2)],
    head: 1.2,
  },
  solar: {
    back: lin(0.42, 0.24, 0.03),
    side: lin(0.85, 0.56, 0.12),
    belly: lin(1.0, 0.85, 0.5),
    crev: lin(3.0, 2.0, 0.6),
    horn0: lin(0.5, 0.32, 0.08),
    horn1: lin(1.0, 0.95, 0.8),
    memTop: lin(0.5, 0.3, 0.05),
    memLit: lin(2.0, 1.4, 0.4),
    eye: lin(3.4, 2.8, 1.4),
    mouth: lin(3.0, 2.2, 0.8),
    spec: 1.4,
    heat: 0.8,
    jet: [lin(1.4, 0.7, 0.1), lin(3.0, 2.9, 2.4)],
    head: 1.15,
  },
  crystal: {
    back: lin(0.12, 0.03, 0.24),
    side: lin(0.36, 0.14, 0.6),
    belly: lin(0.7, 0.55, 0.9),
    crev: lin(1.6, 0.7, 2.4),
    horn0: lin(0.5, 0.3, 0.8),
    horn1: lin(0.95, 0.9, 1.0),
    memTop: lin(0.2, 0.06, 0.34),
    memLit: lin(1.2, 0.6, 1.9),
    eye: lin(2.6, 1.6, 3.4),
    mouth: lin(1.8, 0.9, 2.6),
    spec: 1.6,
    heat: 0.55,
    jet: [lin(0.5, 0.2, 0.9), lin(1.6, 1.3, 2.4)],
    head: 1.15,
  },
  venom: {
    back: lin(0.005, 0.03, 0.015),
    side: lin(0.03, 0.13, 0.05),
    belly: lin(0.2, 0.3, 0.08),
    crev: lin(0.6, 2.2, 0.2),
    horn0: lin(0.04, 0.06, 0.03),
    horn1: lin(0.55, 0.62, 0.3),
    memTop: lin(0.02, 0.06, 0.02),
    memLit: lin(0.4, 1.3, 0.15),
    eye: lin(1.6, 3.2, 0.3),
    mouth: lin(0.9, 2.6, 0.2),
    spec: 0.8,
    heat: 0.6,
    jet: [lin(0.15, 0.6, 0.05), lin(0.8, 2.2, 0.3)],
    head: 1.2,
  },
};

// ------------------------------------------------------------------ shaders
const COMMON_GLSL = /* glsl */ `
uniform float uAlpha;
uniform float uTime;
uniform float uBreath;
uniform vec3 uMouth;
uniform vec3 uMouthCol;
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
const vec3 KEY = vec3(-0.38, 0.74, 0.56);
// key light, sky fill, rim, and the warm light of its own breath
vec3 lightUp(vec3 base, vec3 N, vec3 V, vec3 W, float specK, float gloss) {
  vec3 L = normalize(KEY);
  float diff = max(0.0, dot(N, L));
  float wrap = max(0.0, (dot(N, L) + 0.4) / 1.4);
  float sky = 0.5 + 0.5 * N.y;
  vec3 col = base * (0.18 + 0.25 * sky + 0.85 * mix(diff, wrap, 0.35));
  vec3 H = normalize(L + V);
  col += vec3(1.0, 0.95, 0.88) * pow(max(0.0, dot(N, H)), gloss) * specK;
  float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0);
  col += base * rim * 0.6 + vec3(0.04) * rim;
  vec3 toM = uMouth - W;
  float dm = length(toM);
  col += uMouthCol * base * uBreath * max(0.0, dot(N, toM / max(dm, 1e-3))) * 3.0 / (1.0 + dm * dm * 0.0002);
  return col;
}
`;

const HIDE_VS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vUv;
varying vec3 vObj;
void main() {
  vUv = uv;
  vObj = position;
#ifdef USE_INSTANCING
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
#else
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
#endif
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

/** the scaled hide: BODY uses the tube's (arc, around) coordinates; otherwise object-space noise */
const HIDE_FS = /* glsl */ `
uniform vec3 uBack;
uniform vec3 uSide;
uniform vec3 uBelly;
uniform vec3 uCrev;
uniform float uSpec;
uniform float uHeat;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vUv;
varying vec3 vObj;
${NOISE_GLSL}
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  vec3 base;
  float crev = 0.0;
  float gloss = 1.0;
#ifdef BODY
  // around: 0 the spine (dorsal) … 0.5 the belly … 1 the spine again
  float ar = vUv.y;
  float belly = 1.0 - smoothstep(0.13, 0.22, abs(ar - 0.5));
  float dors = 1.0 - smoothstep(0.0, 0.12, min(ar, 1.0 - ar));
  // overlapping scales, an even size all along the body (arc is in scale rows)
  vec2 q = vec2(vUv.x, ar * 14.0);
  float row = floor(q.x);
  q.y += 0.5 * mod(row, 2.0);
  vec2 c = fract(q);
  // each scale's free edge is an arc on its tail side; the next row overlaps the rest
  float d = length((c - vec2(-0.1, 0.5)) * vec2(1.0, 1.35));
  float edge = abs(d - 0.98);
  float side = min(c.y, 1.0 - c.y);
  float scale = smoothstep(0.0, 0.07, edge) * smoothstep(0.0, 0.05, side + 0.02);
  // a raised keel down the middle of each scale catches the light
  float shade = 0.7 + 0.35 * (1.0 - smoothstep(0.0, 0.35, abs(c.y - 0.5))) * (1.0 - c.x * 0.6);
  // belly plates: wide transverse bands
  float plate = smoothstep(0.0, 0.12, fract(vUv.x * 0.5)) * (1.0 - smoothstep(0.85, 1.0, fract(vUv.x * 0.5)));
  base = mix(uSide, uBack, dors);
  base = mix(base, uBack, smoothstep(0.35, 0.0, abs(ar - 0.5) - 0.15) * 0.0);
  vec3 scl = base * shade * (0.82 + 0.3 * hash12(vec2(row, floor(q.y))));
  base = mix(base * 0.3, scl, scale);
  base = mix(base, uBelly * (0.55 + 0.45 * plate), belly);
  crev = (1.0 - scale) * (1.0 - belly) + (1.0 - plate) * belly * 0.5;
  gloss = mix(40.0, 18.0, belly);
#ifdef LIQUID
  // living water: currents racing along the body, foam on the crests, glassy and see-through
  float fl = fbm(vec2(vUv.x * 0.35 - uTime * 2.2, ar * 5.0 + uTime * 0.4));
  float fl2 = vnoise(vec2(vUv.x * 1.3 - uTime * 3.5, ar * 12.0));
  float foam = smoothstep(0.62, 0.8, fl + 0.25 * fl2) + dors * smoothstep(0.4, 0.7, fl2) * 0.8;
  base = mix(uBack, uSide, 0.4 + 0.6 * fl);
  base = mix(base, uBelly, foam * 0.85);
  crev = 0.15 * fl2;
  gloss = 90.0;
#ifdef DENSE
  // deep moving water, its currents streaming along it in long thin lines of white foam
  // (swept back from the head, rolling round the body), whitest along the crest of its back
  base = mix(uBack, uSide, 0.25 + 0.75 * fl);
  float lane = sin(ar * 6.2832 * 5.0 + vUv.x * 0.22 - uTime * 1.6 + fl * 3.5);
  float streak = smoothstep(0.86, 0.985, lane) * (0.5 + 0.5 * fl2);
  float crestK = dors * smoothstep(0.45, 0.8, fl2);
  base = mix(base, uBelly, clamp(streak * 0.85 + crestK * 0.8, 0.0, 1.0));
  base *= 0.8 + 0.35 * smoothstep(-0.6, 0.9, lane);
  crev = 0.2 * streak + 0.08 * fl2;
#endif
#endif
#else
  float n = vnoise(vObj.xy * 9.0 + vObj.z * 5.0);
  float n2 = vnoise(vObj.zy * 14.0 + 3.1);
  base = uSide * (0.7 + 0.5 * n) * (0.85 + 0.25 * n2);
  base = mix(base, uBack, smoothstep(0.1, 0.5, vObj.y));
  crev = smoothstep(0.55, 0.3, n) * 0.5;
  gloss = 30.0;
#ifdef LIQUID
  float hf = fbm(vObj.xy * 3.0 + vec2(0.0, -uTime * 1.5));
#ifdef DENSE
  // the head: deep water, thin foam lines running back over it
  float hl = sin(vObj.y * 40.0 + vObj.x * 8.0 - uTime * 2.0 + hf * 4.0);
  base = mix(mix(uBack, uSide, 0.35 + 0.65 * hf), uBelly, smoothstep(0.88, 0.99, hl) * 0.8);
#else
  base = mix(uSide, uBelly, smoothstep(0.55, 0.85, hf) * 0.7);
#endif
  crev = 0.0;
  gloss = 90.0;
#endif
#endif
  vec3 col = lightUp(base, N, V, vW, uSpec * (1.0 - crev * 0.7), gloss);
#ifdef PEARL
  // mother-of-pearl: a thin-film sheen sliding through lilac, blue and rose with the angle
  float fp = 1.0 - max(0.0, dot(N, V));
  vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fp * 1.3 + vUv.y * 0.6 + vUv.x * 0.015 + vec3(0.0, 0.33, 0.67)));
  irid *= vec3(0.92, 0.86, 1.12);
#ifdef SEA_SHEEN
  // (a sea sheen: teal sliding to aqua and sea-green)
  irid = mix(vec3(0.25, 0.75, 1.05), vec3(0.55, 1.05, 0.8), 0.5 + 0.5 * cos(6.2831 * (fp * 1.3 + vUv.y * 0.6 + vUv.x * 0.015)));
#endif
  col = mix(col, col * (0.6 + 0.8 * irid), 0.5) + irid * pow(fp, 2.0) * 0.35;
#endif
  // the glow between the scales: embers that breathe, or frost light
  float pulse = 0.55 + 0.45 * vnoise(vec2(vUv.x * 0.7 - uTime * 0.9, vUv.y * 6.0));
  col += uCrev * pow(crev, 3.0) * uHeat * pulse * 0.6;
#ifdef LIQUID
  // a glassy fresnel sheen; the middle of the body lets the room show through
  float fr = pow(1.0 - max(0.0, dot(N, V)), 2.0);
  col += vec3(0.55, 0.85, 1.0) * fr * 0.7;
#ifdef DENSE
  float a = uAlpha * (0.9 + 0.1 * fr);
#else
  float a = uAlpha * (0.62 + 0.38 * fr);
#endif
  gl_FragColor = vec4(toSRGB(col) * a, a);
#else
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
#endif
}
`;

/** fin frills: thin translucent membrane between fine rays, pearl-sheened, glowing at the edge */
const FIN_FS = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uLit;
uniform float uRibs;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vUv;
varying vec3 vObj;
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  float d = abs(fract(vUv.x * uRibs) - 0.5);
  float rib = 1.0 - smoothstep(0.04, 0.12, d);
  float fr = pow(1.0 - max(0.0, dot(N, V)), 2.0);
  vec3 irid = 0.5 + 0.5 * cos(6.2831 * (fr * 1.1 + vUv.x * 1.7 + vUv.y * 0.5 + uTime * 0.05 + vec3(0.0, 0.33, 0.67)));
  irid *= vec3(0.92, 0.86, 1.12);
#ifdef SEA_SHEEN
  irid = mix(vec3(0.35, 0.8, 1.0), vec3(0.6, 1.05, 0.8), 0.5 + 0.5 * cos(6.2831 * (fr * 1.1 + vUv.x * 1.7 + vUv.y * 0.5 + uTime * 0.05)));
#endif
  vec3 base = mix(uTop, uLit, vUv.y);
  vec3 col = base * (0.55 + 0.6 * irid) + uLit * rib * 0.35 + vec3(0.6, 0.7, 1.0) * fr * 0.45;
  float edge = smoothstep(0.82, 1.0, vUv.y);
  col += uLit * edge * 0.5;
  float a = uAlpha * clamp(0.34 + 0.4 * rib + 0.35 * edge + 0.2 * fr, 0.0, 0.92);
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

/** a ribbon of fin membrane: pairs of (base, tip) points set every frame */
class FinStrip {
  readonly geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  constructor(readonly n: number) {
    this.pos = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
      if (i < n - 1) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    this.geo.setIndex(idx);
  }
  set(i: number, base: THREE.Vector3, tip: THREE.Vector3) {
    this.pos.set([base.x, base.y, base.z, tip.x, tip.y, tip.z], i * 6);
  }
  commit() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
}

/** horns, teeth, spikes, claws, bones: smooth, glossy, darker at the root */
const HORN_FS = /* glsl */ `
uniform vec3 uRoot;
uniform vec3 uTip;
uniform float uSpec;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vUv;
varying vec3 vObj;
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  float k = clamp(vUv.x, 0.0, 1.0);
  vec3 base = mix(uRoot, uTip, smoothstep(0.1, 1.0, k));
  // fine growth ridges
  base *= 0.86 + 0.14 * sin(k * 60.0);
  vec3 col = lightUp(base, N, V, vW, uSpec, 50.0);
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

/** a plain emissive part (eyes, mouth, nostrils), optionally with a slit pupil */
const GLOW_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying vec2 vUv;
varying vec3 vObj;
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float f = max(0.0, dot(N, V));
  vec3 col = uColor * uPower * (0.55 + 0.6 * f);
#ifdef PUPIL
  // a vertical slit across the front of the eye
  float slit = smoothstep(0.16, 0.08, abs(vObj.x) / max(0.0001, length(vObj))) * smoothstep(0.0, 0.5, vObj.z / max(0.0001, length(vObj)));
  col = mix(col, vec3(0.01), slit);
  col += vec3(1.0) * pow(max(0.0, dot(N, normalize(normalize(KEY) + V))), 80.0) * 1.5;
#endif
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

const MEM_VS = /* glsl */ `
attribute float aEdge;
attribute float aRad;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying float vEdge;
varying float vRad;
varying vec2 vUv;
void main() {
  vEdge = aEdge;
  vRad = aRad;
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mv = viewMatrix * w;
  vV = -mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;
const MEM_FS = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uLit;
uniform float uSpec;
uniform float uThin;
varying vec3 vN;
varying vec3 vV;
varying vec3 vW;
varying float vEdge;
varying float vRad;
varying vec2 vUv;
${NOISE_GLSL}
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(KEY);
  // veins branching out from the bones, and the leathery grain
  float vein = smoothstep(0.05, 0.0, abs(fract(vUv.x * 5.0 + 0.6 * vnoise(vUv * 6.0)) - 0.5) - 0.44);
  float grain = vnoise(vUv * 60.0);
  // thicker, darker leather along the bones
  float thick = 1.0 - smoothstep(0.0, 0.18, vEdge);
  vec3 base = uTop * (0.75 + 0.3 * grain) * (1.0 + 0.6 * thick);
  base = mix(base, base * 0.55, vein * 0.6);
  vec3 col = lightUp(base, N, V, vW, uSpec * 0.08, 70.0);
  // light shining through the membrane when it is lit from behind
  float back = max(0.0, -dot(N, L));
  float through = (back * 0.85 + 0.04) * (1.0 - thick * 0.8) * uThin;
  col += uLit * through * (0.6 + 0.4 * grain) * (1.0 - vein * 0.5);
  col += uMouthCol * uBreath * 0.08 * (1.0 - thick);
  gl_FragColor = vec4(toSRGB(col) * uAlpha, uAlpha);
}
`;

const JET_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const JET_FS = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uLen;
uniform vec3 uJetA;
uniform vec3 uJetB;
varying vec2 vUv;
${NOISE_GLSL}
${FIRE_GLSL}
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
void main() {
  float x = vUv.x;               // 0 at the jaws … 1 at the far end
  float y = vUv.y - 0.5;         // across
  float w = mix(0.1, 0.5, pow(x, 0.7));
  float n = fbm(vec2(x * 4.0 - uTime * 7.0, y * 3.0 / max(w, 0.05) + uTime * 1.3));
  float n2 = fbm(vec2(x * 9.0 - uTime * 11.0, y * 7.0 - uTime * 2.0));
  float across = abs(y) / w + 0.45 * (n - 0.5);
  float dens = (1.0 - smoothstep(0.35, 1.0, across)) * smoothstep(0.0, 0.04, x) * (1.0 - smoothstep(0.55, 1.0, x / max(uLen, 0.01) + 0.35 * (n2 - 0.5)));
  if (dens < 0.003) discard;
#ifdef FROST
  float heat = (1.2 - x) * (0.7 + 0.5 * n2);
  vec3 col = mix(vec3(0.25, 0.55, 0.9), vec3(0.85, 0.97, 1.0), clamp(heat, 0.0, 1.0)) * (0.5 + 0.8 * n);
  float a = dens * 0.55 * uAlpha;
  gl_FragColor = vec4(toSRGB(col) * dens * uAlpha * 0.9, a);
#elif defined(TINT)
  float heat = (1.2 - x) * (0.55 + 0.7 * n) * (1.0 - 0.35 * min(1.0, abs(y) / w));
  vec3 col = mix(uJetA, uJetB, clamp(heat, 0.0, 1.0)) * (0.6 + 0.9 * n2);
  float a = dens * 0.5 * uAlpha;
  gl_FragColor = vec4(toSRGB(col) * dens * uAlpha, a);
#else
  float heat = (1.25 - x * 1.05) * (0.55 + 0.7 * n) * (1.0 - 0.35 * min(1.0, abs(y) / w));
  vec3 col = fireColor(heat) * 2.2;
  float a = dens * 0.25 * uAlpha;
  gl_FragColor = vec4(toSRGB(col) * dens * uAlpha, a);
#endif
}
`;

// ------------------------------------------------------------------ geometry helpers
/** a tube whose rings are placed every frame (body, bones, legs) */
export class Tube {
  readonly geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private nor: Float32Array;
  private uvA: Float32Array;
  constructor(
    readonly n: number,
    readonly m: number,
  ) {
    const count = n * (m + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    this.uvA = new Float32Array(count * 2);
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= m; j++) {
        const k = i * (m + 1) + j;
        this.uvA[k * 2] = i / (n - 1);
        this.uvA[k * 2 + 1] = j / m;
      }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m; j++) {
        const a = i * (m + 1) + j;
        const b = a + m + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uvA, 2).setUsage(THREE.DynamicDrawUsage));
  }

  /** rings at C[i] with radii (dorsal ry, side rx) in the frame (D up, B side) */
  set(C: THREE.Vector3[], ry: number[], rx: number[], D: THREE.Vector3[], B: THREE.Vector3[], arc?: number[]) {
    const { n, m } = this;
    for (let i = 0; i < n; i++) {
      const c = C[i];
      const d = D[i];
      const b = B[i];
      const a = Math.max(ry[i], 1e-4);
      const r = Math.max(rx[i], 1e-4);
      for (let j = 0; j <= m; j++) {
        const ph = (j / m) * Math.PI * 2;
        const cs = Math.cos(ph);
        const sn = Math.sin(ph);
        const k = (i * (m + 1) + j) * 3;
        this.pos[k] = c.x + d.x * a * cs + b.x * r * sn;
        this.pos[k + 1] = c.y + d.y * a * cs + b.y * r * sn;
        this.pos[k + 2] = c.z + d.z * a * cs + b.z * r * sn;
        let nx = (d.x * cs) / a + (b.x * sn) / r;
        let ny = (d.y * cs) / a + (b.y * sn) / r;
        let nz = (d.z * cs) / a + (b.z * sn) / r;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l;
        ny /= l;
        nz /= l;
        this.nor[k] = nx;
        this.nor[k + 1] = ny;
        this.nor[k + 2] = nz;
        if (arc) this.uvA[(i * (m + 1) + j) * 2] = arc[i];
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
    if (arc) this.geo.attributes.uv.needsUpdate = true;
  }

  /** a tapered round rod through points P (radius r0 → r1), up-hint U */
  rod(P: THREE.Vector3[], r0: number, r1: number, U: THREE.Vector3) {
    const n = this.n;
    const C: THREE.Vector3[] = [];
    const D: THREE.Vector3[] = [];
    const Bv: THREE.Vector3[] = [];
    const R: number[] = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const f = u * (P.length - 1);
      const s = Math.min(P.length - 2, Math.floor(f));
      const c = P[s].clone().lerp(P[s + 1], f - s);
      const T = P[s + 1].clone().sub(P[s]).normalize();
      const d = U.clone().addScaledVector(T, -U.dot(T));
      if (d.lengthSq() < 1e-6) d.set(0, 0, 1).addScaledVector(T, -T.z);
      d.normalize();
      C.push(c);
      D.push(d);
      Bv.push(V().crossVectors(T, d));
      R.push(r0 + (r1 - r0) * u);
    }
    this.set(C, R, R, D, Bv);
  }

  dispose() {
    this.geo.dispose();
  }
}

/** a static tapered horn along a curve, uv.x = 0 root … 1 tip */
export function hornGeometry(points: THREE.Vector3[], r0: number, r1: number, seg = 10, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const c = curve.getPointAt(u);
    const r = r0 + (r1 - r0) * Math.pow(u, 0.8);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      const p = V(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, p.x, p.y, p.z);
      uv.setX(k, u);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** a cone with its base at the origin pointing along +y, uv.x 0 base … 1 tip */
export function spikeGeometry() {
  const g = new THREE.ConeGeometry(0.5, 1, 7, 2, false);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setX(i, pos.getY(i));
  return g;
}

// ------------------------------------------------------------------ wing
const FINGERS = 4;
const GT = 8; // along a finger
const GS = 6; // across a sector

class Wing {
  readonly mesh: THREE.Mesh;
  readonly bones: Tube[] = [];
  readonly boneMeshes: THREE.Mesh[] = [];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private sectors: number;
  private innerA = 12;
  private innerB = 8;
  constructor(
    readonly side: number,
    memMat: THREE.Material,
    boneMat: THREE.Material,
  ) {
    this.sectors = FINGERS - 1;
    const outer = this.sectors * (GT + 1) * (GS + 1);
    const inner = (this.innerA + 1) * (this.innerB + 1);
    const count = outer + inner;
    this.pos = new Float32Array(count * 3);
    const edge = new Float32Array(count);
    const rad = new Float32Array(count);
    const uv = new Float32Array(count * 2);
    const idx: number[] = [];
    let base = 0;
    for (let s = 0; s < this.sectors; s++) {
      for (let i = 0; i <= GT; i++)
        for (let j = 0; j <= GS; j++) {
          const k = base + i * (GS + 1) + j;
          const sj = j / GS;
          edge[k] = Math.min(sj, 1 - sj) * 2 * Math.max(0.25, i / GT);
          rad[k] = i / GT;
          uv[k * 2] = s + sj;
          uv[k * 2 + 1] = i / GT;
        }
      for (let i = 0; i < GT; i++)
        for (let j = 0; j < GS; j++) {
          const a = base + i * (GS + 1) + j;
          const b = a + GS + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      base += (GT + 1) * (GS + 1);
    }
    for (let i = 0; i <= this.innerA; i++)
      for (let j = 0; j <= this.innerB; j++) {
        const k = base + i * (this.innerB + 1) + j;
        const bj = j / this.innerB;
        edge[k] = Math.min(1 - bj, bj * 0.5 + 0.3);
        rad[k] = i / this.innerA;
        uv[k * 2] = this.sectors + bj;
        uv[k * 2 + 1] = i / this.innerA;
      }
    for (let i = 0; i < this.innerA; i++)
      for (let j = 0; j < this.innerB; j++) {
        const a = base + i * (this.innerB + 1) + j;
        const b = a + this.innerB + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
    this.geo.setAttribute('aRad', new THREE.BufferAttribute(rad, 1));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.mesh = new THREE.Mesh(this.geo, memMat);
    this.mesh.frustumCulled = false;
    // arm (shoulder → elbow → wrist) and four finger bones
    for (let i = 0; i < 1 + FINGERS; i++) {
      const t = new Tube(i === 0 ? 7 : 5, 6);
      const m = new THREE.Mesh(t.geo, boneMat);
      m.frustumCulled = false;
      this.bones.push(t);
      this.boneMeshes.push(m);
    }
  }

  /**
   * Pose the wing. Frame at the shoulder: F forward (to the head), U up (the back),
   * O outward (this wing's side). `hip` is where the membrane meets the body behind.
   */
  update(sh: THREE.Vector3, hip: THREE.Vector3, F: THREE.Vector3, U: THREE.Vector3, O: THREE.Vector3, span: number, flap: number, open: number, boneR: number) {
    const dir = (el: number, sw: number) =>
      V()
        .addScaledVector(O, Math.cos(el) * Math.cos(sw))
        .addScaledVector(F, -Math.cos(el) * Math.sin(sw))
        .addScaledVector(U, Math.sin(el))
        .normalize();
    // a wave runs out along the wing: the hand trails the arm
    const e0 = open * (0.72 * Math.sin(flap) + 0.2) + (1 - open) * 0.9;
    const e1 = e0 + open * 0.38 * Math.sin(flap - 0.7) - (1 - open) * 1.5;
    const e2 = e1 + open * 0.42 * Math.sin(flap - 1.4);
    const fold = 1 - open;
    const elbow = sh.clone().addScaledVector(dir(e0, -0.35 - fold * 0.6), span * 0.3);
    const wrist = elbow.clone().addScaledVector(dir(e1, 0.25 + fold * 2.2), span * 0.34);
    const sweeps = [0.0, 0.55, 1.05, 1.55];
    const lens = [1.0, 0.88, 0.74, 0.58];
    const fingers: THREE.Vector3[][] = sweeps.map((sw, k) => {
      const len = lens[k] * span * (0.35 + 0.65 * open);
      const swk = sw * (0.35 + 0.65 * open) + fold * 2.0;
      const mid = wrist.clone().addScaledVector(dir((e1 + e2) / 2, swk - 0.08), len * 0.5);
      const tip = mid.clone().addScaledVector(dir(e2 - 0.08 * k, swk + 0.12), len * 0.5);
      return [wrist.clone(), mid, tip];
    });
    const along = (pts: THREE.Vector3[], t: number) => {
      const f = t * (pts.length - 1);
      const s = Math.min(pts.length - 2, Math.floor(f));
      return pts[s].clone().lerp(pts[s + 1], f - s);
    };
    // membrane between neighbouring fingers, the trailing edge sagging in between
    let base = 0;
    const p = V();
    for (let s = 0; s < this.sectors; s++) {
      for (let i = 0; i <= GT; i++) {
        const t = i / GT;
        const a = along(fingers[s], t);
        const b = along(fingers[s + 1], t);
        for (let j = 0; j <= GS; j++) {
          const sj = j / GS;
          p.copy(a).lerp(b, sj);
          const sag = 0.3 * Math.sin(Math.PI * sj) * t * t * t;
          p.lerp(wrist, sag);
          const k = (base + i * (GS + 1) + j) * 3;
          this.pos[k] = p.x;
          this.pos[k + 1] = p.y;
          this.pos[k + 2] = p.z;
        }
      }
      base += (GT + 1) * (GS + 1);
    }
    // the inner membrane: from the body (shoulder → hip) out to the arm and last finger
    const lead = [sh, elbow, wrist, fingers[FINGERS - 1][1], fingers[FINGERS - 1][2]];
    const leadLen: number[] = [0];
    for (let i = 1; i < lead.length; i++) leadLen.push(leadLen[i - 1] + lead[i].distanceTo(lead[i - 1]));
    const at = (d: number) => {
      for (let i = 1; i < lead.length; i++)
        if (d <= leadLen[i] || i === lead.length - 1) {
          const k = (d - leadLen[i - 1]) / Math.max(1e-6, leadLen[i] - leadLen[i - 1]);
          return lead[i - 1].clone().lerp(lead[i], Math.min(1, Math.max(0, k)));
        }
      return lead[lead.length - 1].clone();
    };
    const total = leadLen[leadLen.length - 1];
    for (let i = 0; i <= this.innerA; i++) {
      const a = i / this.innerA;
      const outerP = at(a * total);
      const bodyP = sh.clone().lerp(hip, Math.min(1, a * 1.15));
      for (let j = 0; j <= this.innerB; j++) {
        const bj = j / this.innerB;
        p.copy(bodyP).lerp(outerP, bj);
        // the free trailing edge (from the last finger's tip back to the hip) sags in
        p.lerp(wrist, 0.22 * Math.sin(Math.PI * bj) * a * a * a);
        const k = (base + i * (this.innerB + 1) + j) * 3;
        this.pos[k] = p.x;
        this.pos[k + 1] = p.y;
        this.pos[k + 2] = p.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    // bones
    this.bones[0].rod([sh, elbow, wrist], boneR * 1.6, boneR, U);
    for (let k = 0; k < FINGERS; k++) this.bones[k + 1].rod(fingers[k], boneR * 0.8, boneR * 0.18, U);
    return { wrist, elbow };
  }

  dispose() {
    this.geo.dispose();
    for (const b of this.bones) b.dispose();
  }
}

// ------------------------------------------------------------------ the dragon
const BODY_RINGS = 64;
const RADIAL = 16;
const SPIKES = 30;
const LEGS = 4;
const CLAWS = LEGS * 3 + 2; // three per foot, a thumb claw on each wing

function bodyRadius(u: number) {
  // the same profile as the 2D dragon: a slim neck, a deep chest, a whip of a tail
  if (u < 0.08) return 0.03 + u * 0.3;
  if (u < 0.3) return 0.055 - (u - 0.3) * 0.02;
  return 0.055 * (1 - (u - 0.3) / 0.7) + 0.004;
}

export class DragonGL {
  private group = new THREE.Group();
  private head = new THREE.Group();
  private jawPivot = new THREE.Group();
  private body: Tube;
  private wings: Wing[];
  private legs: Tube[] = [];
  private spikes: THREE.InstancedMesh;
  private claws: THREE.InstancedMesh;
  private jet: THREE.Mesh;
  private jetMat: THREE.ShaderMaterial;
  private mats: THREE.ShaderMaterial[] = [];
  private eyeMat: THREE.ShaderMaterial;
  private mouthMat: THREE.ShaderMaterial;
  private facing = 1;
  private C: THREE.Vector3[] = [];
  private T: THREE.Vector3[] = [];
  private D: THREE.Vector3[] = [];
  private B: THREE.Vector3[] = [];
  private m4 = new THREE.Matrix4();
  private mouth = V();
  private pal: Pal;
  /** the eastern dragon's whiskers and mane strands (swaying in the water) */
  private whiskers: THREE.Mesh[] = [];
  private mane: THREE.Mesh[] = [];
  /** fin frills (pal.fins): the dorsal ribbon, the tail's lower lobe, the pectoral fins */
  private dorsal: FinStrip | null = null;
  private ventral: FinStrip | null = null;
  private pectoral: FinStrip[] = [];
  private headFins: THREE.Mesh[] = [];
  /** the head's eased frame (pose.face) */
  private headF = V();
  private headU = V();

  constructor(
    private layer: GLLayer,
    readonly palette: DragonPalette = 'fire',
  ) {
    const pal = PALETTES[palette];
    this.pal = pal;
    const mouthCol = pal.jet ? pal.jet[1].clone().multiplyScalar(0.5) : pal.frostJet ? lin(0.4, 0.7, 1.0) : lin(1.0, 0.45, 0.1);
    const common = () => ({ uAlpha: { value: 1 }, uTime: { value: 0 }, uBreath: { value: 0 }, uMouth: { value: V() }, uMouthCol: { value: mouthCol } });
    const hide = (body: boolean, back = pal.back, side = pal.side) => {
      const m = premulBlend(
        new THREE.ShaderMaterial({
          vertexShader: HIDE_VS,
          fragmentShader: HIDE_FS,
          defines: { ...(body ? { BODY: '1' } : {}), ...(pal.liquid ? { LIQUID: '1' } : {}), ...(pal.pearl ? { PEARL: '1' } : {}), ...(pal.seaSheen ? { SEA_SHEEN: '1' } : {}), ...(pal.dense ? { DENSE: '1' } : {}) },
          uniforms: { ...common(), uBack: { value: back }, uSide: { value: side }, uBelly: { value: pal.belly }, uCrev: { value: pal.crev }, uSpec: { value: pal.spec }, uHeat: { value: pal.heat ?? (palette === 'fire' ? 0.5 : 0.35) } },
          side: THREE.DoubleSide,
        }),
      );
      this.mats.push(m);
      return m;
    };
    const horn = (root: THREE.Color, tip: THREE.Color) => {
      const m = premulBlend(new THREE.ShaderMaterial({ vertexShader: HIDE_VS, fragmentShader: HORN_FS, uniforms: { ...common(), uRoot: { value: root }, uTip: { value: tip }, uSpec: { value: 0.6 } } }));
      this.mats.push(m);
      return m;
    };
    const glow = (color: THREE.Color, pupil = false) => {
      const m = premulBlend(new THREE.ShaderMaterial({ vertexShader: HIDE_VS, fragmentShader: GLOW_FS, defines: pupil ? { PUPIL: '1' } : {}, uniforms: { ...common(), uColor: { value: color }, uPower: { value: 1 } } }));
      this.mats.push(m);
      return m;
    };

    // ---- body
    this.body = new Tube(BODY_RINGS, RADIAL);
    const bodyMesh = new THREE.Mesh(this.body.geo, hide(true));
    bodyMesh.frustumCulled = false;
    this.group.add(bodyMesh);
    for (let i = 0; i < BODY_RINGS; i++) {
      this.C.push(V());
      this.T.push(V());
      this.D.push(V());
      this.B.push(V());
    }
    const hornMat = horn(pal.horn0, pal.horn1);
    this.spikes = new THREE.InstancedMesh(spikeGeometry(), hornMat, SPIKES + 1);
    this.spikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.spikes.frustumCulled = false;
    this.group.add(this.spikes);
    const clawMat = horn(pal.horn0, palette === 'fire' || palette === 'obsidian' || palette === 'ember' ? lin(0.85, 0.8, 0.7) : pal.horn1);
    this.claws = new THREE.InstancedMesh(spikeGeometry(), clawMat, CLAWS);
    this.claws.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.claws.frustumCulled = false;
    this.group.add(this.claws);

    // ---- wings
    const memMat = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: MEM_VS,
        fragmentShader: MEM_FS,
        uniforms: { ...common(), uTop: { value: pal.memTop }, uLit: { value: pal.memLit }, uSpec: { value: pal.spec }, uThin: { value: palette === 'fire' ? 1 : 1.2 } },
        side: THREE.DoubleSide,
      }),
    );
    this.mats.push(memMat);
    const boneMat = horn(pal.side, pal.horn0);
    this.wings = pal.wings === false ? [] : [-1, 1].map((sd) => new Wing(sd, memMat, boneMat));
    for (const w of this.wings) {
      this.group.add(w.mesh);
      for (const b of w.boneMeshes) this.group.add(b);
    }

    // ---- legs
    const legMat = hide(false, pal.back, pal.side);
    if (pal.legs === false) this.claws.visible = false;
    for (let i = 0; i < (pal.legs === false ? 0 : LEGS); i++) {
      const t = new Tube(6, 8);
      const m = new THREE.Mesh(t.geo, legMat);
      m.frustumCulled = false;
      this.legs.push(t);
      this.group.add(m);
    }

    // ---- head (head units: x forward, y up, z side; 1 = the 2D head scale)
    const skinMat = hide(false);
    const sphere = new THREE.SphereGeometry(1, 24, 16);
    const part = (mat: THREE.Material, p: [number, number, number], s: [number, number, number], rz = 0, parent: THREE.Object3D = this.head) => {
      const m = new THREE.Mesh(sphere, mat);
      m.position.set(...p);
      m.scale.set(...s);
      m.rotation.z = rz;
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    part(skinMat, [-0.05, 0.06, 0], [0.62, 0.42, 0.4]);
    part(skinMat, [0.62, 0.0, 0], [0.78, 0.25, 0.27], -0.07);
    part(skinMat, [1.28, 0.02, 0], [0.2, 0.17, 0.2]);
    for (const sd of [-1, 1]) {
      const brow = part(skinMat, [0.28, 0.3, 0.2 * sd], [0.34, 0.1, 0.13], -0.25);
      brow.rotation.y = 0.25 * sd;
    }
    // the open mouth glows inside
    this.mouthMat = glow(pal.mouth);
    part(this.mouthMat, [0.55, -0.15, 0], [0.52, 0.08, 0.13]);
    // the hinged lower jaw
    this.jawPivot.position.set(-0.18, -0.12, 0);
    this.head.add(this.jawPivot);
    part(skinMat, [0.74, -0.08, 0], [0.76, 0.14, 0.23], 0.02, this.jawPivot);
    // teeth
    const toothMat = horn(lin(0.55, 0.5, 0.42), lin(0.95, 0.92, 0.85));
    const tooth = spikeGeometry();
    for (const sd of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const up = new THREE.Mesh(tooth, toothMat);
        up.position.set(0.55 + i * 0.16, -0.17, 0.17 * sd * (1 - i * 0.1));
        up.rotation.z = Math.PI;
        up.scale.set(0.05, 0.13 - i * 0.012, 0.05);
        this.head.add(up);
        const lo = new THREE.Mesh(tooth, toothMat);
        lo.position.set(0.72 + i * 0.15, -0.02, 0.15 * sd * (1 - i * 0.1));
        lo.scale.set(0.045, 0.1, 0.045);
        this.jawPivot.add(lo);
      }
    // horns: a long pair swept back, a shorter pair below, cheek spikes
    for (const sd of [-1, 1]) {
      const h1 = pal.antlers
        ? new THREE.Mesh(hornGeometry([V(-0.2, 0.3, 0.17 * sd), V(-0.36, 0.78, 0.24 * sd), V(-0.5, 1.22, 0.28 * sd), V(-0.78, 1.62, 0.3 * sd)], 0.13, 0.012), hornMat)
        : new THREE.Mesh(hornGeometry([V(-0.25, 0.3, 0.2 * sd), V(-0.75, 0.62, 0.32 * sd), V(-1.25, 0.78, 0.42 * sd), V(-1.7, 0.7, 0.48 * sd)], 0.15, 0.01), hornMat);
      if (pal.antlers) {
        // two tines off each antler's beam, reaching forward and up
        for (const [a, b, c, r] of [
          [V(-0.4, 0.88, 0.25 * sd), V(-0.2, 1.08, 0.3 * sd), V(-0.08, 1.3, 0.33 * sd), 0.06],
          [V(-0.52, 1.25, 0.28 * sd), V(-0.4, 1.45, 0.33 * sd), V(-0.36, 1.62, 0.36 * sd), 0.045],
        ] as const) {
          const tine = new THREE.Mesh(hornGeometry([a, b, c], r, 0.008, 8, 6), hornMat);
          tine.frustumCulled = false;
          this.head.add(tine);
        }
      }
      const h2 = new THREE.Mesh(hornGeometry([V(-0.2, 0.12, 0.3 * sd), V(-0.65, 0.22, 0.48 * sd), V(-1.1, 0.16, 0.58 * sd)], 0.1, 0.008), hornMat);
      const ch = new THREE.Mesh(hornGeometry([V(-0.15, -0.12, 0.33 * sd), V(-0.5, -0.2, 0.45 * sd), V(-0.78, -0.18, 0.52 * sd)], 0.05, 0.004), hornMat);
      for (const h of [h1, h2, ch]) {
        h.frustumCulled = false;
        this.head.add(h);
      }
    }
    // eyes with slit pupils, set under the brow
    this.eyeMat = glow(pal.eye, true);
    for (const sd of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 12), this.eyeMat);
      eye.position.set(0.3, 0.18, 0.29 * sd);
      eye.rotation.y = sd > 0 ? -0.35 : Math.PI + 0.35;
      this.head.add(eye);
      const nostril = part(this.mouthMat, [1.36, 0.08, 0.08 * sd], [0.035, 0.025, 0.03]);
      nostril.renderOrder = 1;
    }
    if (pal.eastern) {
      // long whiskers from the snout, and a mane of silver strands flowing back from the head
      const silver = horn(pal.horn1.clone().multiplyScalar(0.7), pal.horn1);
      for (const sd of [-1, 1]) {
        const w = new THREE.Mesh(hornGeometry([V(0, 0, 0), V(-0.25, -0.22, 0.22 * sd), V(-0.85, -0.42, 0.42 * sd), V(-1.55, -0.3, 0.5 * sd), V(-2.1, -0.05, 0.48 * sd)], 0.028, 0.004, 16, 6), silver);
        w.position.set(1.22, -0.02, 0.13 * sd);
        w.frustumCulled = false;
        this.head.add(w);
        this.whiskers.push(w);
        // (no mane where the head has fin fans of its own)
        for (let i = 0; i < ((pal.mane ?? !pal.fins) ? 6 : 0); i++) {
          const z = (0.06 + i * 0.05) * sd;
          const len = 1.2 + 0.35 * Math.sin(i * 1.7);
          const m = new THREE.Mesh(hornGeometry([V(0, 0, 0), V(-0.35 * len, 0.12, z * 0.6), V(-0.8 * len, 0.02, z), V(-1.25 * len, -0.18, z * 1.2)], 0.05, 0.006, 12, 6), silver);
          m.position.set(-0.32 + i * 0.03, 0.28 - i * 0.025, 0.05 * sd);
          m.frustumCulled = false;
          this.head.add(m);
          this.mane.push(m);
        }
      }
    }
    if (pal.fins) this.buildFins();
    this.group.add(this.head);

    // ---- breath
    this.jetMat = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: JET_VS,
        fragmentShader: JET_FS,
        defines: pal.frostJet ? { FROST: '1' } : pal.jet ? { TINT: '1' } : {},
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uLen: { value: 1 }, uJetA: { value: pal.jet?.[0] ?? V() }, uJetB: { value: pal.jet?.[1] ?? V() } },
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      }),
    );
    const jg = new THREE.PlaneGeometry(1, 1);
    jg.translate(0.5, 0, 0);
    this.jet = new THREE.Mesh(jg, this.jetMat);
    this.jet.matrixAutoUpdate = false;
    this.jet.frustumCulled = false;
    this.jet.renderOrder = 10;
    this.group.add(this.jet);

    this.group.visible = false;
    layer.add(this.group);
    layer.prewarm(this.group);
  }

  update(p: DragonPose) {
    const sp = p.spine;
    if (sp.length < 4 || p.alpha <= 0.001) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const S = p.S;
    const L = this.layer;
    const n = BODY_RINGS;
    // ---- resample the spine (head first) into the body rings, in world space
    const W = sp.map((q) => L.toWorld(q.x, q.y));
    const len: number[] = [0];
    for (let i = 1; i < W.length; i++) len.push(len[i - 1] + W[i].distanceTo(W[i - 1]));
    const total = len[len.length - 1] || 1;
    let seg = 1;
    for (let i = 0; i < n; i++) {
      const d = (i / (n - 1)) * total;
      while (seg < W.length - 1 && len[seg] < d) seg++;
      const k = (d - len[seg - 1]) / Math.max(1e-6, len[seg] - len[seg - 1]);
      const u = i / (n - 1);
      this.C[i].copy(W[seg - 1]).lerp(W[seg], Math.min(1, Math.max(0, k)));
      // a little life in depth: the body sways toward and away from you
      this.C[i].z = Math.sin(u * 7 - p.t * 1.6) * S * 0.025 * u;
    }
    // ---- frames: forward (to the head), the back (up, rolled toward you in a turn), the side
    for (let i = 0; i < n; i++) {
      const a = this.C[Math.max(0, i - 1)];
      const b = this.C[Math.min(n - 1, i + 1)];
      this.T[i].copy(a).sub(b).normalize();
    }
    const T0 = this.T[3];
    const want = T0.x >= 0 ? 1 : -1;
    this.facing += (want - this.facing) * Math.min(1, p.dt * 3);
    const zk = 1 - 2 * Math.min(1, Math.max(0, p.show ?? 0));
    for (let i = 0; i < n; i++) {
      const T = this.T[i];
      const up = V(-T.y * this.facing, T.x * this.facing, 0).multiplyScalar(0.62).addScaledVector(V(0, 0, 1), (1.0 + 0.6 * (1 - Math.abs(this.facing))) * zk);
      up.addScaledVector(T, -up.dot(T)).normalize();
      this.D[i].copy(up);
      this.B[i].crossVectors(T, up).normalize();
    }
    // ---- body rings: radii, and the arc length in scale rows (so scales stay one size)
    const ry: number[] = [];
    const rx: number[] = [];
    const arc: number[] = [];
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      // (pal.girth: a deeper chest and belly, easing back to the slim neck and tail)
      const gk = this.pal.girth ? (u < 0.1 ? u / 0.1 : u < 0.4 ? 1 : Math.max(0, 1 - (u - 0.4) / 0.4)) : 0;
      const r = bodyRadius(u) * S * 1.08 * (1 + ((this.pal.girth ?? 1) - 1) * gk);
      ry.push(r * 1.08);
      rx.push(r * 0.92);
      if (i > 0) acc += this.C[i].distanceTo(this.C[i - 1]) / Math.max(r, S * 0.006) / ((Math.PI * 2) / 14);
      arc.push(acc);
    }
    this.body.set(this.C, ry, rx, this.D, this.B, arc);

    // ---- dorsal spikes, raked back, and the tail spade
    const place = (mesh: THREE.InstancedMesh, k: number, at: THREE.Vector3, axis: THREE.Vector3, side: THREE.Vector3, h: number, w: number, flat = 1) => {
      const y = axis.clone().normalize();
      const x = side.clone().addScaledVector(y, -side.dot(y)).normalize();
      const z = V().crossVectors(x, y);
      this.m4.makeBasis(x.multiplyScalar(w * flat), y.multiplyScalar(h), z.multiplyScalar(w));
      this.m4.setPosition(at);
      mesh.setMatrixAt(k, this.m4);
    };
    for (let k = 0; k < SPIKES; k++) {
      const u = 0.05 + (k / (SPIKES - 1)) * 0.88;
      const i = Math.round(u * (n - 1));
      const r = ry[i];
      const at = this.C[i].clone().addScaledVector(this.D[i], r * 0.85);
      const axis = this.D[i].clone().addScaledVector(this.T[i], -0.9);
      const h = Math.max(S * 0.006, r * (k % 2 ? 0.75 : 1.05) * (u < 0.35 ? 1.2 : 1));
      place(this.spikes, k, at, axis, this.B[i], h, h * 0.42, 0.45);
    }
    {
      const i = n - 1;
      const at = this.C[i];
      const axis = this.T[i].clone().negate();
      place(this.spikes, SPIKES, at, axis, this.D[i], S * 0.07, S * 0.06, 0.18);
    }
    this.spikes.instanceMatrix.needsUpdate = true;
    if (this.dorsal) this.updateFins(p, ry, rx);

    // ---- head
    const H = this.C[0];
    const hs = S * 0.115 * (this.pal.head ?? 1);
    const Fh = this.T[0].clone().lerp(this.T[2], 0.5).normalize();
    const Uh = this.D[0].clone().addScaledVector(Fh, -this.D[0].dot(Fh)).normalize();
    const fk = p.face ?? 0;
    if (fk > 0) {
      // its face toward you: from its raised neck it holds its head level, looking out
      // ahead and turned three-quarters toward you, its crown up (not rolled toward you
      // like its back, and not pointing at the sky)
      const hx = this.facing >= 0 ? 1 : -1;
      const ahead = V(hx * 0.8, 0.12 + 0.25 * Math.max(-0.5, Math.min(0.5, Fh.y)), 0.55).normalize();
      Fh.lerp(ahead, fk).normalize();
      const crown = V(0, 1, 0.15).addScaledVector(Fh, -V(0, 1, 0.15).dot(Fh)).normalize();
      Uh.lerp(crown, fk).addScaledVector(Fh, -Uh.dot(Fh)).normalize();
      // (eased, so the head glides instead of twitching with every step of the spine)
      if (this.headF.lengthSq() > 0) {
        const k = 1 - Math.exp(-p.dt * 7);
        Fh.copy(this.headF.lerp(Fh, k).normalize());
        Uh.copy(this.headU.lerp(Uh, k)).addScaledVector(Fh, -Uh.dot(Fh)).normalize();
      }
      this.headF.copy(Fh);
      this.headU.copy(Uh);
    }
    const Bh = V().crossVectors(Fh, Uh);
    this.m4.makeBasis(Fh.clone().multiplyScalar(hs), Uh.clone().multiplyScalar(hs), Bh.clone().multiplyScalar(hs));
    this.m4.setPosition(H.clone().addScaledVector(Fh, hs * 0.15).addScaledVector(Uh, hs * 0.05));
    this.head.matrixAutoUpdate = false;
    this.head.matrix.copy(this.m4);
    this.head.matrixWorldNeedsUpdate = true;
    this.jawPivot.rotation.z = -(0.06 + 0.55 * p.jaw);
    // the whiskers and the mane drift in the water
    this.whiskers.forEach((w, i) => {
      w.rotation.set(Math.sin(p.t * 1.7 + i * 2) * 0.12, Math.sin(p.t * 1.1 + i) * 0.15, Math.sin(p.t * 1.3 + i * 1.3) * 0.18);
    });
    this.mane.forEach((m, i) => {
      m.rotation.set(Math.sin(p.t * 2.1 + i * 0.7) * 0.1, 0, Math.sin(p.t * 1.6 + i * 0.9) * 0.14);
    });
    this.mouth.copy(H).addScaledVector(Fh, hs * 1.15).addScaledVector(Uh, -hs * 0.22);

    // ---- wings at the shoulders, the membrane meeting the body at the hips
    const si = Math.round(0.24 * (n - 1));
    const hi = Math.round(0.4 * (n - 1));
    const span = S * 0.4 * (this.pal.wingSpan ?? 1);
    const flapOpen = 1;
    const boneR = S * 0.011;
    this.wings.forEach((w, wi) => {
      const sd = wi === 0 ? -1 : 1;
      const O = this.B[si].clone().multiplyScalar(sd);
      const sh = this.C[si].clone().addScaledVector(this.D[si], ry[si] * 0.55).addScaledVector(O, rx[si] * 0.5);
      const hip = this.C[hi].clone().addScaledVector(this.D[hi], ry[hi] * 0.3).addScaledVector(O, rx[hi] * 0.6);
      const { wrist } = w.update(sh, hip, this.T[si], this.D[si], O, span, p.flap + (sd > 0 ? 0 : 0.12), flapOpen, boneR);
      // the thumb claw at the wrist, pointing forward
      place(this.claws, LEGS * 3 + wi, wrist, this.T[si].clone().addScaledVector(this.D[si], 0.5), O, S * 0.03, S * 0.012);
    });

    // ---- legs tucked under the body, claws trailing (an eastern dragon reaches out with them)
    if (this.pal.eastern) {
      this.reachLegs(p, ry, rx, place);
      this.claws.instanceMatrix.needsUpdate = true;
    }
    const legAt = [0.22, 0.22, 0.43, 0.43];
    let c = 0;
    if (!this.pal.eastern) this.legs.forEach((tube, li) => {
      const sd = li % 2 ? 1 : -1;
      const i = Math.round(legAt[li] * (n - 1));
      const O = this.B[i].clone().multiplyScalar(sd);
      const F = this.T[i];
      const Dn = this.D[i].clone().negate();
      const hind = li >= 2;
      const r = ry[i];
      const hipP = this.C[i].clone().addScaledVector(Dn, r * 0.45).addScaledVector(O, rx[i] * 0.55);
      const knee = hipP.clone().addScaledVector(Dn, S * (hind ? 0.05 : 0.032)).addScaledVector(F, S * (hind ? 0.028 : 0.02)).addScaledVector(O, S * 0.01);
      const foot = knee.clone().addScaledVector(F, -S * (hind ? 0.065 : 0.04)).addScaledVector(Dn, S * 0.01);
      tube.rod([hipP, knee, foot], S * (hind ? 0.019 : 0.013), S * 0.006, this.D[i]);
      for (let k = 0; k < 3; k++) {
        const ax = F.clone()
          .negate()
          .addScaledVector(O, (k - 1) * 0.5)
          .addScaledVector(Dn, 0.35);
        place(this.claws, c++, foot, ax, this.D[i], S * 0.016, S * 0.006);
      }
    });
    this.claws.instanceMatrix.needsUpdate = true;

    // ---- breath: a jet of fire (or frost) from the jaws
    const br = p.breath;
    this.jetMat.uniforms.uTime.value = p.t;
    this.jetMat.uniforms.uAlpha.value = br * p.alpha;
    this.jet.visible = br > 0.01;
    if (this.jet.visible) {
      const axis = Fh.clone().addScaledVector(Uh, -0.25).normalize();
      if (p.aim) {
        // turn the breath on its target (mostly: it still leaves along the jaws)
        const to = L.toWorld(p.aim.x, p.aim.y).sub(this.mouth).normalize();
        axis.lerp(to, 0.8).normalize();
      }
      const jl = S * (0.25 + 0.95 * Math.min(1, br * 1.4));
      const across = V().crossVectors(axis, V(0, 0, 1));
      if (across.lengthSq() < 1e-4) across.set(0, 1, 0);
      across.normalize();
      const zz = V().crossVectors(axis, across);
      this.m4.makeBasis(axis.clone().multiplyScalar(jl), across.multiplyScalar(jl * 0.75), zz);
      this.m4.setPosition(this.mouth);
      this.jet.matrix.copy(this.m4);
      this.jet.matrixWorldNeedsUpdate = true;
      this.jetMat.uniforms.uLen.value = 1;
    }

    // ---- shared uniforms
    const glowK = 0.75 + 0.25 * Math.sin(p.t * 3.1);
    for (const m of this.mats) {
      m.uniforms.uAlpha.value = p.alpha;
      m.uniforms.uTime.value = p.t;
      m.uniforms.uBreath.value = br;
      (m.uniforms.uMouth.value as THREE.Vector3).copy(this.mouth);
      if (m.uniforms.uHeat) m.uniforms.uHeat.value = (this.pal.heat ?? (this.palette === 'fire' ? 0.45 : 0.3)) + br * 0.9;
    }
    this.eyeMat.uniforms.uPower.value = glowK;
    this.mouthMat.uniforms.uPower.value = 0.15 + 1.4 * Math.max(br, p.jaw * 0.3);
  }

  /**
   * The eastern dragon's four strong limbs: a muscled upper leg out from the body, a
   * forearm reaching forward and down, and a foot with three long spread claws; each
   * pair paddles slowly in turn as it swims.
   */
  private reachLegs(p: DragonPose, ry: number[], rx: number[], place: (mesh: THREE.InstancedMesh, k: number, at: THREE.Vector3, axis: THREE.Vector3, side: THREE.Vector3, h: number, w: number, flat?: number) => void) {
    const n = BODY_RINGS;
    const S = p.S;
    const legAt = [0.2, 0.2, 0.46, 0.46];
    let c = 0;
    this.legs.forEach((tube, li) => {
      const sd = li % 2 ? 1 : -1;
      const hind = li >= 2;
      const i = Math.round(legAt[li] * (n - 1));
      const O = this.B[i].clone().multiplyScalar(sd);
      const F = this.T[i];
      const Dn = this.D[i].clone().negate();
      const r = ry[i];
      const ph = p.t * 2.2 + (hind ? Math.PI : 0) + (sd > 0 ? 0.5 : 0);
      const sw = Math.sin(ph);
      const L = S * (hind ? 0.13 : 0.115);
      const hipP = this.C[i].clone().addScaledVector(Dn, r * 0.35).addScaledVector(O, rx[i] * 0.7);
      const knee = hipP.clone().addScaledVector(Dn, L * 0.55).addScaledVector(O, L * 0.45).addScaledVector(F, L * (0.15 + 0.35 * sw) * (hind ? -1 : 1));
      const foot = knee.clone().addScaledVector(Dn, L * 0.5).addScaledVector(F, L * (0.45 + 0.25 * sw)).addScaledVector(O, L * 0.1);
      tube.rod([hipP, knee, foot], S * (hind ? 0.042 : 0.036), S * 0.014, this.D[i]);
      for (let k = 0; k < 3; k++) {
        const ax = F.clone()
          .addScaledVector(O, (k - 1) * 0.6)
          .addScaledVector(Dn, 0.6 + 0.2 * Math.cos(ph));
        place(this.claws, c++, foot, ax, this.D[i], S * 0.045, S * 0.012);
      }
    });
  }

  /** the fin frills' membrane */
  private finMat(ribs: number) {
    const pal = this.pal;
    const m = premulBlend(
      new THREE.ShaderMaterial({
        vertexShader: HIDE_VS,
        fragmentShader: FIN_FS,
        defines: pal.seaSheen ? { SEA_SHEEN: '1' } : {},
        uniforms: { uAlpha: { value: 1 }, uTime: { value: 0 }, uBreath: { value: 0 }, uMouth: { value: V() }, uMouthCol: { value: V() }, uTop: { value: pal.memTop }, uLit: { value: pal.memLit }, uRibs: { value: ribs } },
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.mats.push(m);
    return m;
  }

  /**
   * NERATHYS's fins (its portrait): a ribbon of translucent frill the length of its back
   * that flares into a great flowing tail fin (with a lower lobe), fans of frill either
   * side of the head, and a pair of pectoral fins behind the head that paddle as it swims.
   */
  private buildFins() {
    this.spikes.visible = false;
    const n = BODY_RINGS;
    const i0 = Math.round(0.04 * (n - 1));
    const strip = (count: number, ribs: number) => {
      const f = new FinStrip(count);
      const m = new THREE.Mesh(f.geo, this.finMat(ribs));
      m.frustumCulled = false;
      m.renderOrder = 3;
      this.group.add(m);
      return f;
    };
    this.dorsal = strip(n - i0, 34);
    this.ventral = strip(n - i0, 34);
    this.pectoral = [strip(9, 8), strip(9, 8)];
    // the head's frills: a large fan behind each cheek, sweeping back, and a smaller one below
    const fan = (sd: number, root: THREE.Vector3, th0: number, th1: number, len: number, rays: number) => {
      const K = 24;
      const f = new FinStrip(K);
      const o = V();
      for (let k = 0; k < K; k++) {
        const u = k / (K - 1);
        const th = th0 + (th1 - th0) * u;
        const l = len * (0.5 + 0.5 * Math.abs(Math.sin(u * Math.PI * rays)) ** 2) * (0.75 + 0.25 * Math.sin(u * Math.PI));
        f.set(k, o, V(Math.cos(th) * l, Math.sin(th) * l, sd * (0.12 + 0.35 * u) * l));
      }
      f.commit();
      const m = new THREE.Mesh(f.geo, this.finMat(rays));
      m.position.copy(root);
      m.frustumCulled = false;
      m.renderOrder = 3;
      this.head.add(m);
      this.headFins.push(m);
    };
    for (const sd of [-1, 1]) {
      fan(sd, V(-0.32, 0.12, 0.3 * sd), Math.PI * 0.55, Math.PI * 1.15, 1.05, 6);
      fan(sd, V(0.0, -0.12, 0.3 * sd), Math.PI * 0.95, Math.PI * 1.35, 0.8, 5);
    }
  }

  private updateFins(p: DragonPose, ry: number[], rx: number[]) {
    const n = BODY_RINGS;
    const S = p.S;
    const i0 = Math.round(0.04 * (n - 1));
    const b = V();
    const d = V();
    const tip = V();
    const up2 = V();
    const ss = (e0: number, e1: number, x: number) => {
      const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return k * k * (3 - 2 * k);
    };
    for (let i = i0; i < n; i++) {
      const u = i / (n - 1);
      const T = this.T[i];
      // the frill runs along its silhouette (its back is rolled toward you as it swims, so a
      // fin straight up its spine would be seen edge-on): "up" in the picture's plane
      const D = up2.set(-T.y * this.facing, T.x * this.facing, 0);
      if (D.lengthSq() < 1e-6) D.copy(this.D[i]);
      D.normalize().multiplyScalar(0.85).addScaledVector(this.D[i], 0.3).normalize();
      // (its belly toward you: the frill stands up its back, behind it)
      if (p.show) D.lerp(this.D[i], Math.min(1, p.show)).normalize();
      const flutter = Math.sin(u * 18 - p.t * 3) * 0.25;
      // down the back: a scalloped frill, flaring into the great tail fin
      const h = S * (0.06 * (0.45 + 0.55 * Math.abs(Math.sin(u * Math.PI * 17)) ** 3) * (1 - 0.3 * u) + 0.2 * ss(0.76, 1, u));
      b.copy(this.C[i]).addScaledVector(D, ry[i] * 0.75);
      d.copy(D).multiplyScalar(0.8).addScaledVector(T, -0.6).addScaledVector(this.B[i], flutter).normalize();
      this.dorsal!.set(i - i0, b, tip.copy(b).addScaledVector(d, h));
      // the tail fin's lower lobe
      const hv = S * 0.16 * ss(0.78, 1, u);
      b.copy(this.C[i]).addScaledVector(D, -ry[i] * 0.75);
      d.copy(D).multiplyScalar(-0.8).addScaledVector(T, -0.6).addScaledVector(this.B[i], flutter).normalize();
      this.ventral!.set(i - i0, b, tip.copy(b).addScaledVector(d, hv));
    }
    this.dorsal!.commit();
    this.ventral!.commit();
    // pectoral fins behind the head, paddling in turn
    const pi = Math.round(0.17 * (n - 1));
    this.pectoral.forEach((f, k) => {
      const sd = k ? 1 : -1;
      const O = this.B[pi].clone().multiplyScalar(sd);
      const T = this.T[pi];
      const D = this.D[pi];
      const anchor = this.C[pi].clone().addScaledVector(O, rx[pi] * 0.85).addScaledVector(D, -ry[pi] * 0.3);
      const flap = Math.sin(p.t * 2.2 + (sd > 0 ? 0 : 1.6)) * 0.35;
      for (let j = 0; j < f.n; j++) {
        const q = j / (f.n - 1);
        d.copy(O).multiplyScalar(0.75).addScaledVector(T, -(0.35 + 0.7 * q)).addScaledVector(D, -(0.15 + 0.35 * q) + flap).normalize();
        const l = S * 0.12 * (0.7 + 0.3 * Math.sin(q * Math.PI)) * (0.8 + 0.2 * Math.abs(Math.sin(q * Math.PI * 4)));
        f.set(j, anchor, tip.copy(anchor).addScaledVector(d, l));
      }
      f.commit();
    });
    // the head's frills drift
    this.headFins.forEach((m, k) => {
      m.rotation.set(Math.sin(p.t * 1.4 + k) * 0.08, Math.sin(p.t * 1.1 + k * 0.7) * 0.12, Math.sin(p.t * 1.7 + k * 1.3) * 0.06);
    });
  }

  hide() {
    this.group.visible = false;
  }

  dispose() {
    this.layer.remove(this.group);
    this.body.dispose();
    for (const w of this.wings) w.dispose();
    for (const l of this.legs) l.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry && !(m.geometry === this.body.geo)) m.geometry.dispose();
    });
    for (const m of this.mats) m.dispose();
    this.jetMat.dispose();
  }
}
