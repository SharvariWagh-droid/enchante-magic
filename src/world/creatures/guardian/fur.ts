/**
 * Shell fur: the body drawn again as a few thin shells pushed out along its
 * normals; each shell keeps only the cross-sections of individual strands (a
 * hashed strand grid, thinner toward the tips), so together they read as layered
 * fur with real depth and a soft silhouette. Strands lean with gravity and the
 * wind, are darker at the roots (self-shadowing) and paler at the tips. The fur
 * length per vertex (aFur) shapes it: long ruff and tails, short muzzle and paws.
 *
 * Cost scales with the shell count (quality tier): every shell is one more draw
 * of a coarser copy of the body.
 */
import * as THREE from 'three';
import type { CreatureUniforms } from '../alicorn/shaders';

export interface FurOptions {
  key: string;
  shells: number;
  /** strand density (strands per metre) */
  density: number;
  /** root and tip colour multipliers (linear) */
  root: THREE.Color;
  tip: THREE.Color;
  /** sheen colour of the fur */
  sheen: THREE.Color;
  /** gravity droop and wind response */
  droop: number;
  /** magic rim light along the silhouette (linear colour; strength scales with uGlow) */
  rim: THREE.Color;
  /** where the materialising light starts and how far it travels (matches the body) */
  revealAt: [number, number, number];
  revealSpan: number;
  /** light the strands give off toward their tips (a fiery mane), scaled by 0.4 + uGlow */
  emitTip?: THREE.Color;
  /** the guardian's wind (body space), shared uniform */
  wind?: { value: THREE.Vector3 };
}

/** materials for one fur coat: one per shell (they differ only in their layer) */
export function furMaterials(u: CreatureUniforms, o: FurOptions) {
  const mats: THREE.MeshStandardMaterial[] = [];
  const wind = o.wind ?? { value: new THREE.Vector3() };
  for (let i = 0; i < o.shells; i++) {
    const layer = (i + 1) / o.shells;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, transparent: false, side: THREE.FrontSide });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uLayer: { value: layer }, uWind: wind });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uLayer; uniform float uTime; uniform vec3 uWind;
attribute float aFur;
varying vec3 vRP; varying float vFur;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  float L = aFur * uLayer;
  vec3 dir = normalize(objectNormal + vec3(0., -(${o.droop.toFixed(3)}), 0.) * uLayer + uWind * uLayer * 0.6
    + vec3(sin(uTime * 1.7 + position.y * 9.), 0., cos(uTime * 1.3 + position.x * 7.)) * 0.08 * uLayer);
  transformed += dir * L;
}
vRP = position; vFur = aFur;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uLayer; uniform float uReveal; uniform float uGlow; uniform float uTime;
varying vec3 vRP; varying float vFur;
float fH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fN(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(fH(i), fH(i + vec3(1, 0, 0)), f.x), mix(fH(i + vec3(0, 1, 0)), fH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fH(i + vec3(0, 0, 1)), fH(i + vec3(1, 0, 1)), f.x), mix(fH(i + vec3(0, 1, 1)), fH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
{
  // the strand grid: one strand per cell, a random thickness; thinner toward the tip
  vec3 q = vRP * ${o.density.toFixed(1)};
  vec3 cell = floor(q);
  vec3 f = fract(q) - 0.5;
  float h = fH(cell);
  float thick = (0.44 + 0.2 * h) * (1. - uLayer * (0.5 + 0.3 * h));
  // far off, a strand is smaller than a pixel: drawn thin it only speckles (white
  // noise that crawls as the creature moves), so the strands widen into soft fur
  thick += smoothstep(0.35, 1.2, length(fwidth(q))) * 0.3;
  // clumps: neighbouring strands gather into locks
  float clump = fN(vRP * ${(o.density * 0.12).toFixed(2)});
  if (length(f) > thick + clump * 0.1) discard;
  if (h < uLayer * 0.55) discard;
  if (vFur < 0.002) discard;
  float crV = length(vRP - vec3(${o.revealAt.map((v) => v.toFixed(3)).join(', ')})) / ${o.revealSpan.toFixed(3)} + (fN(vRP * 9.) - 0.5) * 0.18;
  if (uReveal * 1.32 - crV < 0.) discard;
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
diffuseColor.rgb *= mix(vec3(${o.root.r.toFixed(3)}, ${o.root.g.toFixed(3)}, ${o.root.b.toFixed(3)}), vec3(${o.tip.r.toFixed(3)}, ${o.tip.g.toFixed(3)}, ${o.tip.b.toFixed(3)}), uLayer);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5);
  totalEmissiveRadiance += vec3(${o.rim.r.toFixed(3)}, ${o.rim.g.toFixed(3)}, ${o.rim.b.toFixed(3)}) * fr * uLayer * (0.25 + 0.9 * uGlow);
  totalEmissiveRadiance += vec3(${o.sheen.r.toFixed(3)}, ${o.sheen.g.toFixed(3)}, ${o.sheen.b.toFixed(3)}) * pow(uLayer, 3.) * 0.04;
  ${o.emitTip ? `totalEmissiveRadiance += vec3(${o.emitTip.r.toFixed(3)}, ${o.emitTip.g.toFixed(3)}, ${o.emitTip.b.toFixed(3)}) * pow(uLayer, 1.5) * smoothstep(0.004, 0.03, vFur) * (0.4 + uGlow) * (0.75 + 0.25 * sin(uTime * 9. + vRP.z * 14. + uLayer * 6.));` : ''}
}`,
        );
    };
    // every shell of a coat runs the same shader (only the uLayer uniform differs, and
    // three.js keeps uniforms per material): ONE program per coat instead of one per
    // shell, so a dragon's mane and beard compile 2 programs instead of 14
    m.customProgramCacheKey = () => `fur-${o.key}`;
    mats.push(m);
  }
  return mats;
}

/** the shells themselves: copies of `base` (same geometry and skeleton), one per material */
export function furShells(base: THREE.SkinnedMesh, mats: THREE.Material[], shadows: boolean) {
  return mats.map((m, i) => {
    const s = new THREE.SkinnedMesh(base.geometry, m);
    s.bind(base.skeleton, base.bindMatrix);
    s.frustumCulled = false;
    s.castShadow = shadows && i === 0;
    s.receiveShadow = shadows;
    s.renderOrder = i + 1;
    return s;
  });
}
