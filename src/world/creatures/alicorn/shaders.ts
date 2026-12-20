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
}

export const creatureUniforms = (): CreatureUniforms => ({
  uTime: { value: 0 },
  uReveal: { value: 1 },
  uGlow: { value: 0 },
  uBreath: { value: 0 },
  uStream: { value: new THREE.Vector3() },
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
uniform float uReveal; uniform float uGlow; uniform float uTime;
varying vec3 vRP;
${o.ao ? 'varying float vAO;' : ''}
${o.hair ? 'varying float vAlong;' : ''}
${o.horn ? 'varying vec2 vHorn;' : ''}
${NOISE}`,
    );
    fs = fs.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
float crV = length(vRP - vec3(0., 2.05, 1.2)) / 3.1 + (crN(vRP * 9.) * 0.6 + crN(vRP * 23.) * 0.4 - 0.5) * 0.3;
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
totalEmissiveRadiance += ${tint(o, 2.6, 'vec3(0.65, 0.82, 1.7)')} * 7. * (1. - smoothstep(0., 0.07, crEdge)) * (1. - step(0.999, uReveal));
${o.inner ? `totalEmissiveRadiance += ${tint(o, 1, 'vec3(0.62, 0.7, 1.0)')} * uGlow * ${o.inner.toFixed(3)};` : ''}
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
