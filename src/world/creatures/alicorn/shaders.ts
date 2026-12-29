/**
 * Shader additions shared by every part of the alicorn (coat, horn, hair,
 * feathers): the magical materialisation (a noisy dissolve with a glowing edge),
 * breathing, hair sway, baked ambient occlusion and the horn's spiralling light.
 */
import * as THREE from 'three';

export interface CreatureUniforms {
  [k: string]: THREE.IUniform;
  uTime: { value: number };
  uReveal: { value: number };
  uGlow: { value: number };
  uBreath: { value: number };
  /** hair streaming (body space): flight, rearing, wind */
  uStream: { value: THREE.Vector3 };
  /** how bright the dissolve's edge burns (1 = the materialisation's white-hot edge) */
  uEdge: { value: number };
}

export const creatureUniforms = (): CreatureUniforms => ({
  uTime: { value: 0 },
  uReveal: { value: 1 },
  uGlow: { value: 0 },
  uBreath: { value: 0 },
  uStream: { value: new THREE.Vector3() },
  uEdge: { value: 1 },
});

const NOISE = /* glsl */ `
float crH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float crN(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(crH(i), crH(i + vec3(1, 0, 0)), f.x), mix(crH(i + vec3(0, 1, 0)), crH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(crH(i + vec3(0, 0, 1)), crH(i + vec3(1, 0, 1)), f.x), mix(crH(i + vec3(0, 1, 1)), crH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

export interface PatchOptions {
  key: string;
  /** per-vertex baked occlusion (attribute aAO) */
  ao?: boolean;
  /** ribcage breathing (attribute aBreath) */
  breath?: boolean;
  /** the dissolve is measured in instance space */
  instanced?: boolean;
  /** hair sway (attribute aHair: along, seed) */
  hair?: boolean;
  /** the horn's spiral light (uv: around, along) */
  horn?: boolean;
  /** the coat's pale blue-lavender stockings */
  stockings?: boolean;
  /** offset of this mesh's local space from body space (for the dissolve) */
  revealOff?: THREE.Vector3;
  /** a soft inner luminosity while the creature glows */
  inner?: number;
  /** a pearly blue-lavender light along the silhouette (strength) */
  rim?: number;
  /** colour of its magic light (inner glow, rim, the materialising edge); pale blue by default */
  tint?: [number, number, number];
  /** a fine hair-grain and pearl mottling in the coat */
  grain?: boolean;
  /** the forest god's markings: glowing spots along its back and flanks, breathing with its light */
  markings?: boolean;
  /** AURELIA's golden filigree: fine gold vines over chest, shoulders, haunches and legs, and golden hooves */
  filigree?: boolean;
  /** SYLVARA's coat: pale cream dapples along the back and upper flanks (colour, not light) */
  dapples?: boolean;
  /** living wood: soft green moss in patches over the bark (antlers) */
  moss?: boolean;
  /** pale vertex colours glow (antler tips, blossoms) */
  veins?: number;
  /** where the materialising light starts (body space) and how far it has to travel (m) */
  revealAt?: [number, number, number];
  revealSpan?: number;
  /** NIVARA: fine crystalline frost tracery on the brow, chest and legs, lit by her glow */
  frost?: boolean;
  /**
   * PYRATHOS: overlapping scales in rows along the body (the rest pose lies along
   * the z axis, so (angle around it, z) are the scale grid's coordinates); the
   * gaps between scales glow with molten light, belly plates underneath
   */
  scales?: {
    axisY: number;
    size: number;
    /** light in the seams and belly (linear); default molten ember */
    seam?: [number, number, number];
    belly?: [number, number, number];
    /** colour along the back and of the belly plates (linear); default obsidian and molten gold */
    back?: [number, number, number];
    plate?: [number, number, number];
    /** how strongly each scale stands out (shading, dark seams, relief); default 1 */
    contrast?: number;
    /**
     * NERATHYS: each scale tucks under the two of the row ahead and shows only its
     * rounded free edge, like a fish's (default: separate shields, each a raised disc
     * ringed by a seam, which up close read as bubble wrap on a pale coat)
     */
    overlap?: boolean;
  };
  /** KAELUM: thin branching lightning veins that crawl over the body with its glow */
  storm?: boolean;
}

/**
 * PYRATHOS's scales: shields in staggered rows, each a raised disc ringed by a seam.
 * Sets sh (0 at a scale's centre), crId (the scale), crSeam and crH (relief, height `relief`).
 */
function shieldScales(relief: number) {
  return `  q.x += step(1., mod(floor(q.y), 2.)) * 0.5;
  vec2 c = fract(q) - 0.5;
  vec2 crId = floor(q);
  // each scale: a rounded shield, its free edge toward the tail (overlapping the next)
  float sh = length(c * vec2(1.0, 1.25));
  crSeam = smoothstep(0.54, 0.62, sh) * smoothstep(0.08, -0.12, vRP.z);
  // the heat shows through some seams more than others (scattered embers, not rings)
  crSeam *= 0.18 + 0.82 * smoothstep(0.42, 0.78, crN(vec3(crId * 0.37, 3.1)));
  // each scale a raised shield, thickest at its free edge (for the relief below)
  crH = ${relief.toFixed(4)} * (1. - smoothstep(0.35, 0.6, sh)) * (0.6 + 0.4 * (0.5 - c.y));`;
}

/**
 * Overlapping scales (NERATHYS): discs in staggered rows, each tucked under the two of
 * the row ahead (+y), so only its rounded free edge shows, toward the tail (-y). From
 * the row ahead back, the first disc that holds the point is the one on top (radius
 * 0.66 of the spacing: the rows leave no gap, which needs more than 0.625). Same
 * outputs as shieldScales; sh runs from 1 where the scale tucks under to 0 at its edge.
 */
function overlapScales(relief: number) {
  return `  vec2 crSv = vec2(0., -1.);
  vec2 crId = floor(q);
  float crHit = 0.;
  for (int crK = 0; crK < 3; crK++) {
    float crRow = floor(q.y) + 1. - float(crK);
    float crOff = 0.5 * mod(crRow, 2.);
    vec2 crC = vec2(floor(q.x - crOff) + 0.5 + crOff, crRow + 0.5);
    vec2 crW = (q - crC) / 0.66;
    if (crHit < 0.5 && dot(crW, crW) < 1.) { crSv = crW; crId = crC; crHit = 1.; }
  }
  float crSd = length(crSv);
  // 0 where it slips under the scales ahead, 1 at its free edge
  float crSt = clamp(0.5 - 0.5 * crSv.y, 0., 1.);
  float sh = 1. - crSt;
  // a fine line where each free edge lies on the scale behind it
  crSeam = smoothstep(0.9, 0.99, crSd) * smoothstep(0.08, -0.12, vRP.z);
  crSeam *= 0.18 + 0.82 * smoothstep(0.42, 0.78, crN(vec3(crId * 0.37, 3.1)));
  // relief: a gentle rise toward the free edge, then the lip drops onto the scale behind
  crH = ${relief.toFixed(4)} * (0.2 + 0.8 * crSt) * (1. - smoothstep(0.84, 1.0, crSd));`;
}

/** the magic light's colour as a GLSL vec3, scaled */
function tint(o: PatchOptions, k: number, fallback: string) {
  if (!o.tint) return fallback;
  const [r, g, b] = o.tint;
  return `vec3(${(r * k).toFixed(3)}, ${(g * k).toFixed(3)}, ${(b * k).toFixed(3)})`;
}

export function patchCreature(mat: THREE.Material, u: CreatureUniforms, o: PatchOptions) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uRevealOff: { value: o.revealOff ?? new THREE.Vector3() } });
    let vs = sh.vertexShader;
    let fs = sh.fragmentShader;
    vs = vs.replace(
      '#include <common>',
      `#include <common>
uniform float uTime; uniform float uBreath; uniform vec3 uStream; uniform vec3 uRevealOff;
varying vec3 vRP;
${o.ao ? 'attribute float aAO; varying float vAO;' : ''}
${o.breath ? 'attribute float aBreath;' : ''}
${o.hair ? 'attribute vec2 aHair; varying float vAlong;' : ''}
${o.horn ? 'varying vec2 vHorn;' : ''}`,
    );
    vs = vs.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
${o.breath ? 'transformed += objectNormal * aBreath * uBreath;' : ''}
${
  o.hair
    ? `{
  float w = aHair.x * aHair.x;
  float ph = uTime * 1.5 + aHair.y * 6.2831;
  float st = length(uStream);
  vec3 sway = vec3(sin(ph + position.y * 2.3) * 0.03, sin(ph * 0.8) * 0.01, sin(ph * 0.67 + 1.3) * 0.022) * (1. + st * 3.);
  transformed += w * (sway + uStream * (0.75 + 0.5 * aHair.y));
  vAlong = aHair.x;
}`
    : ''
}
vRP = ${o.instanced ? '(instanceMatrix * vec4(position, 1.)).xyz' : 'position'} + uRevealOff;
${o.ao ? 'vAO = aAO;' : ''}
${o.horn ? 'vHorn = uv;' : ''}`,
    );
    fs = fs.replace(
      '#include <common>',
      `#include <common>
uniform float uReveal; uniform float uGlow; uniform float uTime; uniform float uEdge;
varying vec3 vRP;
${o.ao ? 'varying float vAO;' : ''}
${o.hair ? 'varying float vAlong;' : ''}
${o.horn ? 'varying vec2 vHorn;' : ''}
${NOISE}`,
    );
    fs = fs.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
float crV = length(vRP - ${o.revealAt ? `vec3(${o.revealAt.map((v) => v.toFixed(3)).join(', ')})` : 'vec3(0., 2.05, 1.2)'}) / ${(o.revealSpan ?? 3.1).toFixed(3)} + (crN(vRP * 9.) * 0.6 + crN(vRP * 23.) * 0.4 - 0.5) * 0.3;
float crEdge = uReveal * 1.32 - crV;
if (crEdge < 0.) discard;`,
    );
    if (o.grain) {
      fs = fs.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // hair grain (fine, along the body) and a soft pearl mottling
  vec3 q = vRP * vec3(140., 34., 34.);
  float gx = crN(q + vec3(0.37, 0., 0.)) - crN(q - vec3(0.37, 0., 0.));
  float gy = crN(q + vec3(0., 0.37, 0.)) - crN(q - vec3(0., 0.37, 0.));
  normal = normalize(normal + (vec3(gx, gy, 0.) * 0.06));
}`,
      );
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= 0.93 + 0.07 * crN(vRP * 7.) + 0.04 * (crN(vRP * 21.) - 0.5);`,
      );
    }
    if (o.filigree) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float crFil = 0.;
{
  // swirling vines: thin isolines of a slow noise, only where an ornament would be worn
  // (stretched along the body and legs, so the lines run as long curling vines, not rings)
  float n = crN(vRP * vec3(5.5, 2.2, 2.6)) * 0.75 + crN(vRP * vec3(13., 5., 6.)) * 0.25;
  float iso = abs(fract(n * 4.) - 0.5);
  float line = (1. - smoothstep(0.016, 0.034, iso)) * smoothstep(0.5, 0.62, crN(vRP * vec3(3., 9., 4.) + 1.7));
  float chest = 0.75 * smoothstep(0.12, 0.4, vRP.z) * smoothstep(0.95, 1.15, vRP.y) * (1. - smoothstep(1.32, 1.45, vRP.y));
  float haunch = smoothstep(-0.3, -0.5, vRP.z) * smoothstep(1.05, 1.25, vRP.y) * (1. - smoothstep(1.5, 1.62, vRP.y));
  float legs = (1. - smoothstep(0.75, 0.9, vRP.y)) * 0.8;
  float girth = smoothstep(0.2, 0.0, abs(vRP.z - 0.05)) * smoothstep(1.0, 1.2, vRP.y);
  float mask = max(max(chest, haunch * 0.85), max(legs * 0.9, girth)) * smoothstep(0.35, 0.6, crN(vRP * 2.3 + 3.1) + 0.25);
  float hoof = 1. - smoothstep(0.03, 0.13, vRP.y);
  crFil = max(line * mask, hoof);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.68, 0.26), crFil);
}`,
      );
    }
    if (o.dapples) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // golden-yellow patches (the owner's brief) scattered elegantly over the back and down
  // the flanks, thinning toward the belly; a dark line along the spine itself
  float back = smoothstep(0.98, 1.32, vRP.y) * step(-0.9, vRP.z) * (1. - step(0.46, vRP.z));
  vec3 q = vec3(abs(vRP.x) * 22., vRP.y * 22., vRP.z * 22.);
  float n = crN(q);
  float spot = smoothstep(0.62, 0.7, n) * back * smoothstep(0.3, 0.55, crN(vRP * 4. + 2.));
  float spine = (1. - smoothstep(0.01, 0.035, abs(vRP.x))) * smoothstep(1.48, 1.56, vRP.y) * step(-0.85, vRP.z) * (1. - step(0.35, vRP.z));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.6, 0.14), spot * 0.85);
  diffuseColor.rgb *= 1. - 0.35 * spine;
}`,
      );
    }
    if (o.moss) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // bark with soft moss in patches (more on the lower beam), and pale velvet at the tips
  float m = crN(vRP * 22.) * 0.7 + crN(vRP * 55.) * 0.3;
  float moss = smoothstep(0.55, 0.68, m + 0.15 * (1. - smoothstep(2.2, 2.7, vRP.y)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.24, 0.05), moss * 0.85);
  diffuseColor.rgb *= 0.85 + 0.3 * crN(vRP * 90.);
}`,
      );
    }
    if (o.frost) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float crFrost = 0.;
{
  // frost tracery: crisp branching lines (ridges of a stretched noise), only on the
  // brow, the chest and down the legs, fading into the white fur elsewhere
  float n = crN(vRP * vec3(26., 34., 26.)) * 0.6 + crN(vRP * vec3(61., 80., 61.)) * 0.4;
  float line = 1. - smoothstep(0.015, 0.05, abs(n - 0.5));
  float brow = smoothstep(0.09, 0.0, length((vRP - vec3(0., 1.11, 0.73)) * vec3(1.2, 1.6, 0.8)));
  float legs = 1. - smoothstep(0.25, 0.39, vRP.y);
  float chest = smoothstep(0.16, 0.0, length((vRP - vec3(0., 0.77, 0.5)) * vec3(1.2, 0.8, 1.)));
  crFrost = line * max(max(brow, legs * 0.8), chest * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.8, 1.0), crFrost * 0.7);
}`,
      );
    }
    if (o.scales) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float crSeam = 0.;
float crBelly = 0.;
float crH = 0.;
{
  // scales in staggered rows along the serpent body; belly plates underneath
  // (not on bone: antlers, talons and teeth keep their own colour)
  vec3 crBase = diffuseColor.rgb;
  float crBone = smoothstep(0.4, 0.5, vColor.r);
  float ang = atan(vRP.x, vRP.y - ${o.scales.axisY.toFixed(3)});
  float rr = length(vec2(vRP.x, vRP.y - ${o.scales.axisY.toFixed(3)}));
  vec2 q = vec2(ang * max(rr, 0.05) / ${o.scales.size.toFixed(4)}, vRP.z / (${o.scales.size.toFixed(4)} * 0.8));
${o.scales.overlap ? overlapScales(o.scales.size * 0.12 * (o.scales.contrast ?? 1)) : shieldScales(o.scales.size * 0.18 * (o.scales.contrast ?? 1))}
  // where a scale is only a few pixels across, the pattern settles into a smooth sheen
  // instead of shimmering as the body moves (up close every scale is there)
  float crAA = 1. - smoothstep(0.28, 0.7, max(fwidth(q.x), fwidth(q.y)));
  crSeam *= crAA;
  crH *= crAA;
  sh = mix(0.45, sh, crAA);
  crBelly = smoothstep(0.55, 0.85, abs(ang) / 3.14159);
  float plate = 1. - smoothstep(0.06, 0.16, abs(fract(vRP.z / (${o.scales.size.toFixed(4)} * 1.3)) - 0.5) * 2. - 0.75);
  vec3 scaleCol = diffuseColor.rgb * (${(1 - 0.25 * (o.scales.contrast ?? 1)).toFixed(3)} + ${(0.5 * (o.scales.contrast ?? 1)).toFixed(3)} * (1. - sh)) * (1. + (0.2 * crN(crId.xyy) - 0.1) * crAA);
  diffuseColor.rgb = mix(scaleCol, diffuseColor.rgb * (0.85 + 0.25 * plate), crBelly);
  diffuseColor.rgb *= 1. - ${(0.6 * (o.scales.contrast ?? 1)).toFixed(3)} * crSeam * (1. - crBelly);
  // obsidian along the back, molten-gold plates under the belly (NERATHYS: deep sea-blue, pearl)
  float dors = smoothstep(0.1, 0.85, cos(ang));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${(o.scales.back ?? [0.035, 0.022, 0.025]).map((v) => v.toFixed(3)).join(', ')}) * (0.8 + 0.4 * (1. - sh)), dors * 0.8 * (1. - crBelly));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${(o.scales.plate ?? [0.22, 0.06, 0.03]).map((v) => v.toFixed(3)).join(', ')}) * (0.85 + 0.25 * plate), crBelly * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, crBase * (0.85 + 0.3 * crN(vRP * 60.)), crBone);
  crSeam *= 1. - crBone;
  crBelly *= 1. - crBone;
  crH *= 1. - crBone;
}`,
      );
      // relief: every scale catches the light on its own (screen-space bump, as three's bumpMap)
      fs = fs.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dFdx(crH) * r1 + dFdy(crH) * r2);
  normal = normalize(abs(det) * normal - g);
}`,
      );
    }
    if (o.storm) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float crBolt = 0.;
{
  // lightning held in the coat and feathers: thin jagged filaments (the midline of a
  // warped noise, so they fork and kink instead of curling round), lit only in drifting
  // patches and flickering like live charge, never an even pattern drawn all over
  vec3 cw = vec3(crN(vRP * 3.1 + vec3(0., uTime * 0.25, 0.)), crN(vRP * 3.1 + 5.2), crN(vRP * 3.1 - 2.7));
  // (stretched along the span, x: the filaments race out along the wing, not round in loops)
  float n1 = crN(vRP * vec3(3.4, 7.5, 7.5) + (cw - 0.5) * 1.8 + vec3(0., uTime * 0.9, 0.));
  float line = 1. - smoothstep(0.004, 0.014 + fwidth(n1), abs(n1 - 0.5));
  float patchK = smoothstep(0.55, 0.72, crN(vRP * 2.3 + vec3(uTime * 0.3, 0., -uTime * 0.17)));
  float flick = 0.55 + 0.45 * step(0.4, fract(sin(floor(uTime * 15.) * 12.9898 + floor(vRP.x * 4. + vRP.z * 3.) * 78.233) * 43758.5453));
  crBolt = line * patchK * flick;
}`,
      );
    }
    if (o.stockings) {
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= mix(vec3(0.79, 0.82, 1.0), vec3(1.), smoothstep(0.1, 0.8, vRP.y));`,
      );
    }
    fs = fs.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
totalEmissiveRadiance += ${tint(o, 2.6, 'vec3(0.65, 0.82, 1.7)')} * 7. * uEdge * (1. - smoothstep(0., 0.07, crEdge)) * (1. - step(0.999, uReveal));
${o.inner ? `totalEmissiveRadiance += ${tint(o, 1, 'vec3(0.62, 0.7, 1.0)')} * uGlow * ${o.inner.toFixed(3)};` : ''}
${
  o.markings
    ? `{
  // spots in two rows along the back, smaller down the flanks, and a line down the spine
  float back = smoothstep(1.12, 1.4, vRP.y) * (1. - smoothstep(1.62, 1.75, vRP.y)) * step(-0.95, vRP.z) * (1. - step(0.55, vRP.z));
  float n = crN(vec3(abs(vRP.x) * 9., vRP.y * 9., vRP.z * 11.));
  float spot = smoothstep(0.76, 0.8, n) * 0.8;
  float spine = (1. - smoothstep(0.012, 0.03, abs(vRP.x))) * step(1.4, vRP.y) * smoothstep(0.4, 0.8, crN(vec3(0., 0., vRP.z * 14.)));
  float pulse = 0.75 + 0.25 * sin(uTime * 1.6 - vRP.z * 4.);
  totalEmissiveRadiance += vec3(0.45, 0.85, 0.3) * back * max(spot, spine) * pulse * (0.16 + 0.9 * uGlow);
}`
    : ''
}
${o.frost ? `totalEmissiveRadiance += ${tint(o, 1, 'vec3(0.5, 0.8, 1.4)')} * crFrost * (0.15 + 1.6 * uGlow);` : ''}
${o.scales ? `totalEmissiveRadiance += vec3(${(o.scales.seam ?? [2.4, 0.38, 0.05]).map((v) => v.toFixed(3)).join(', ')}) * crSeam * (1. - crBelly) * (1. - 0.85 * smoothstep(0.2, 0.8, cos(atan(vRP.x, vRP.y - ${o.scales.axisY.toFixed(3)})))) * (0.012 + 0.16 * uGlow) * (0.7 + 0.3 * sin(uTime * 3. - vRP.z * 2.)) + vec3(${(o.scales.belly ?? [0.9, 0.18, 0.03]).map((v) => v.toFixed(3)).join(', ')}) * crBelly * crSeam * uGlow * 0.25;` : ''}
${o.storm ? `totalEmissiveRadiance += vec3(0.55, 0.7, 1.9) * crBolt * (0.06 + 3.2 * smoothstep(0.34, 1., uGlow));` : ''}
${o.filigree ? 'totalEmissiveRadiance += vec3(1.0, 0.7, 0.28) * crFil * (0.4 + 1.6 * uGlow) * (0.8 + 0.2 * sin(uTime * 2. - vRP.y * 5.));' : ''}
${o.veins ? `totalEmissiveRadiance += ${tint(o, 1, 'vec3(1.)')} * pow(max(vColor.r, 0.), 3.) * (0.35 + 1.4 * uGlow) * ${o.veins.toFixed(3)};` : ''}
${o.rim ? `{ float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); totalEmissiveRadiance += ${tint(o, 0.95, 'vec3(0.5, 0.56, 1.0)')} * fr * (${o.rim.toFixed(3)} + uGlow * 0.35); }` : ''}
${
  o.horn
    ? `{
  float spiral = pow(0.5 + 0.5 * sin(vHorn.x * 12.566 + vHorn.y * 28. - uTime * 5.), 5.);
  totalEmissiveRadiance += vec3(0.55, 0.75, 1.6) * uGlow * (0.35 + 2.6 * spiral) * (0.25 + vHorn.y);
}`
    : ''
}`,
    );
    if (o.ao) {
      fs = fs.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= vAO;
reflectedLight.indirectSpecular *= vAO;
reflectedLight.directDiffuse *= mix(0.62, 1., vAO);`,
      );
    }
    sh.vertexShader = vs;
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => `alicorn-${o.key}`;
}
