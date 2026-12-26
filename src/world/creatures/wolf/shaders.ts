/**
 * KERAVYN's own light, added on top of the shared creature and fur shaders (they
 * are wrapped here, never changed): LIGHTNING VEINS that run under the coat (a
 * network of thin bright lines, the ridges of a slowly crawling noise, stretched
 * along the legs, with finer branches forking off them and pulses racing along
 * them), strongest on the legs, the shoulders and along the back, faint on the
 * white chest and face. In the fur shells the veins glow through the roots and
 * fade toward the tips, so the light seems to come from under the fur.
 *
 * Everything is measured in body space (the rest pose), so the veins stay on the
 * body as it moves. `uVein` is the wolf's surge (the howl, a strike): the veins
 * blaze white-blue.
 */
import * as THREE from 'three';

export interface WolfUniforms {
  [k: string]: THREE.IUniform;
  /** the surge of the howl or a strike (0 … 1) */
  uVein: { value: number };
}
export const wolfUniforms = (): WolfUniforms => ({ uVein: { value: 0 } });

export const VEIN_GLSL = /* glsl */ `
uniform float uVein;
float kvH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float kvN(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(kvH(i), kvH(i + vec3(1, 0, 0)), f.x), mix(kvH(i + vec3(0, 1, 0)), kvH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(kvH(i + vec3(0, 0, 1)), kvH(i + vec3(1, 0, 1)), f.x), mix(kvH(i + vec3(0, 1, 1)), kvH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// the network: thin ridges of a noise stretched along the limbs, crawling upward;
// finer branches fork off close to the main veins
float kvVein(vec3 p, float t) {
  vec3 q = p * vec3(10., 4.6, 10.) + vec3(0., t * 0.22, 0.);
  float n = kvN(q) * 0.62 + kvN(q * 2.03 + 4.1) * 0.38;
  float d = abs(n - 0.5);
  float main = 1. - smoothstep(0.005, 0.028, d);
  float n2 = kvN(p * vec3(27., 15., 27.) - vec3(t * 0.15, 0., 0.));
  float branch = (1. - smoothstep(0.008, 0.045, abs(n2 - 0.5))) * (1. - smoothstep(0.03, 0.1, d));
  return max(main, branch * 0.65);
}
// where the veins show: the legs, the shoulders and haunches, along the back and the tail
float kvMask(vec3 p) {
  float legs = 1. - smoothstep(0.48, 0.66, p.y);
  float back = smoothstep(0.84, 0.99, p.y) * (1. - smoothstep(0.62, 0.78, p.z));
  vec3 sh = (p - vec3(sign(p.x) * 0.12, 0.72, 0.33)) * vec3(1.5, 0.75, 1.2);
  vec3 hp = (p - vec3(sign(p.x) * 0.12, 0.7, -0.42)) * vec3(1.5, 0.75, 1.2);
  float limbs = max(exp(-dot(sh, sh) / 0.026), exp(-dot(hp, hp) / 0.026));
  float tail = smoothstep(-0.62, -0.78, p.z) * 0.7;
  float neck = exp(-pow((p.z - 0.55) / 0.12, 2.) - pow((p.y - 1.0) / 0.1, 2.)) * 0.6;
  return clamp(max(max(legs, back * 0.85), max(max(limbs, tail), neck)), 0., 1.);
}
// pulses running along the veins
float kvPulse(vec3 p, float t) {
  return 0.3 + 0.7 * pow(0.5 + 0.5 * sin(t * 5.5 - p.y * 16. - p.z * 7. + kvN(p * 3.) * 6.), 4.);
}
vec3 kvLight(vec3 p, float t, float glow) {
  float v = kvVein(p, t) * kvMask(p);
  // (thin lines at rest, never a blanket of light over the coat; they blaze in a surge)
  // (KAELUM is solid fur: the storm shows as thin electric-blue lines on it, never as a glow
  // that washes the coat out or lets the body read as see-through)
  return vec3(0.3, 0.62, 1.9) * v * kvPulse(p, t) * (0.02 + 0.28 * glow + 0.9 * uVein);
}`;

/** wraps a material's onBeforeCompile (keeps what it did) and renames its program */
function wrap(mat: THREE.Material, key: string, extra: (sh: THREE.WebGLProgramParametersWithUniforms) => void) {
  const prev = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    extra(sh);
  };
  mat.customProgramCacheKey = () => key;
}

/** the coat (and the jaw): veins in the skin, `glowAttr` = a per-vertex light (inner ears) */
export function patchWolfCoat(mat: THREE.Material, wu: WolfUniforms, key: string, opts: { veins?: boolean; glowAttr?: boolean; tipGlow?: boolean } = {}) {
  wrap(mat, key, (sh) => {
    Object.assign(sh.uniforms, wu);
    if (opts.glowAttr || opts.tipGlow) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${opts.glowAttr ? 'attribute float aGlow; varying float vGlow;' : ''}${opts.tipGlow ? 'attribute float aAlong; varying float vAlong2;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opts.glowAttr ? 'vGlow = aGlow;' : ''}${opts.tipGlow ? 'vAlong2 = aAlong;' : ''}`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${VEIN_GLSL}\n${opts.glowAttr ? 'varying float vGlow;' : ''}${opts.tipGlow ? 'varying float vAlong2;' : ''}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${opts.veins === false ? '' : 'totalEmissiveRadiance += kvLight(vRP, uTime, uGlow);'}
${opts.glowAttr ? 'totalEmissiveRadiance += vec3(0.28, 0.72, 1.7) * vGlow * (0.18 + 1.3 * uGlow + 1.5 * uVein) * (0.85 + 0.15 * sin(uTime * 7. + vRP.y * 40.));' : ''}
${opts.tipGlow ? 'totalEmissiveRadiance += vec3(0.2, 0.5, 1.5) * pow(vAlong2, 2.5) * (0.004 + 0.06 * uGlow + 0.25 * uVein);' : ''}`,
      );
  });
}

/**
 * The fur shells: the veins glow through the roots, fading toward the tips;
 * electric-blue tips. Every shell runs the same shader (only its uLayer uniform
 * differs, and three.js keeps uniforms per material), so they share ONE program.
 */
export function patchWolfFur(mats: THREE.Material[], wu: WolfUniforms, key: string) {
  mats.forEach((m) =>
    wrap(m, key, (sh) => {
      Object.assign(sh.uniforms, wu);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${VEIN_GLSL}`).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uLayer < 0.75) totalEmissiveRadiance += kvLight(vRP, uTime, uGlow) * (1. - uLayer) * 0.3;
totalEmissiveRadiance += vec3(0.16, 0.42, 1.3) * pow(uLayer, 3.) * smoothstep(0.015, 0.05, vFur) * (0.004 + 0.045 * uGlow + 0.14 * uVein);`,
      );
    }),
  );
}
