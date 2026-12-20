/**
 * Shared building blocks for the kingdoms: model parts from glTF files, instanced
 * vegetation with wind and growth on the GPU, drifting motes, glow sprites.
 */
import * as THREE from 'three';
import type { AssetManager } from '../../gl/assets/AssetManager';

/** one mesh of a model, with its node's rotation and scale baked in, standing at the origin */
export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** size of the part (metres) */
  size: THREE.Vector3;
}

/** the meshes of a glTF model (the model is shared: geometry is cloned, materials too) */
export async function modelParts(assets: AssetManager, url: string, recentre = true): Promise<ModelPart[]> {
  const gltf = await assets.gltf(url);
  gltf.scene.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.matrixWorld.decompose(pos, quat, scl);
    m.compose(new THREE.Vector3(), quat, scl);
    const g = mesh.geometry.clone();
    g.applyMatrix4(m);
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    if (recentre) {
      const c = bb.getCenter(new THREE.Vector3());
      g.translate(-c.x, -bb.min.y, -c.z);
      g.computeBoundingBox();
    }
    g.computeBoundingSphere();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone();
    parts.push({ geometry: g, material: mat, size });
  });
  return parts;
}

export interface GrowUniforms {
  uTime: { value: number };
  /** growth clock: 0..1 for the world growing in, or seconds for things born at a time */
  uGrow: { value: number };
  /** how long one instance takes to grow, in uGrow units */
  uGrowSpan: { value: number };
  uWind: { value: number };
  /** a creature walking among the plants (xyz, w = strength): they lean away from it and perk up */
  uGuard?: { value: THREE.Vector4 };
}

export function growUniforms(span = 0.3): GrowUniforms {
  return { uTime: { value: 0 }, uGrow: { value: 0 }, uGrowSpan: { value: span }, uWind: { value: 1 } };
}

/**
 * Vegetation on the GPU: every instance grows from nothing (aDelay = when it starts,
 * on the uGrow clock) with a small overshoot, and sways in the wind more the higher
 * the vertex (aSeed = its own phase).
 */
export function patchFoliage(mat: THREE.Material, u: GrowUniforms, sway: number, key: string) {
  const m = mat as THREE.MeshStandardMaterial;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime; uniform float uGrow; uniform float uGrowSpan; uniform float uWind;
${u.uGuard ? 'uniform vec4 uGuard;' : ''}
attribute float aDelay; attribute float aSeed;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float gk = clamp((uGrow - aDelay) / uGrowSpan, 0.0, 1.0);
gk = gk * gk * (3.0 - 2.0 * gk);
gk *= 1.0 + 0.14 * sin(gk * 3.14159);
transformed *= max(gk, 1e-4);
float hh = max(transformed.y, 0.0);
float sw = sin(uTime * 1.5 + aSeed * 6.283) * 0.7 + sin(uTime * 2.7 + aSeed * 17.0) * 0.3;
transformed.x += sw * uWind * ${sway.toFixed(4)} * hh * hh;
transformed.z += cos(uTime * 1.1 + aSeed * 9.0) * uWind * ${(sway * 0.6).toFixed(4)} * hh * hh;
${
  u.uGuard
    ? `#ifdef USE_INSTANCING
{
  // plants near the guardian lean away from her and lift a little, as if greeting her
  vec3 ip = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec2 away = ip.xz - uGuard.xz;
  float dd = length(away);
  float k = uGuard.w * (1. - smoothstep(0.35, 1.7, dd));
  vec3 dirW = vec3(away / max(dd, 1e-3), 0.);
  vec3 dirL = transpose(mat3(instanceMatrix)) * vec3(dirW.x, 0., dirW.y);
  float sc = max(length(instanceMatrix[0].xyz), 1e-3);
  transformed += dirL / (sc * sc) * k * 0.22 * hh;
  transformed.y += k * 0.12 * hh;
}
#endif`
    : ''
}`,
      );
  };
  m.customProgramCacheKey = () => `foliage-${key}-${sway}-${u.uGuard ? 'g' : ''}`;
  m.needsUpdate = true;
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  rot: number;
  scale: number;
  delay: number;
  seed: number;
}

/** an instanced copy of every part of a model, one instance per placement */
export function instanced(parts: ModelPart[], places: Placement[][], u: GrowUniforms, sway: number, key: string, opts: { cast?: boolean } = {}) {
  const group = new THREE.Group();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const mtx = new THREE.Matrix4();
  parts.forEach((p, i) => {
    const list = places[i % places.length];
    if (!list.length) return;
    const g = p.geometry;
    g.setAttribute('aDelay', new THREE.InstancedBufferAttribute(new Float32Array(list.map((l) => l.delay)), 1));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(list.map((l) => l.seed)), 1));
    patchFoliage(p.material, u, sway, key);
    const im = new THREE.InstancedMesh(g, p.material, list.length);
    list.forEach((l, j) => {
      q.setFromAxisAngle(up, l.rot);
      mtx.compose(new THREE.Vector3(l.x, l.y, l.z), q, new THREE.Vector3(l.scale, l.scale, l.scale));
      im.setMatrixAt(j, mtx);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = !!opts.cast;
    im.receiveShadow = true;
    // instances spread over the whole kingdom: never cull the batch as one box
    im.frustumCulled = false;
    group.add(im);
  });
  return group;
}

/** a soft round glow (additive sprite texture) */
export function glowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const MOTE_VS = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uRise;
uniform float uK;
uniform vec3 uBox;     // half extents of the drift volume
uniform vec3 uCentre;
attribute vec4 aRnd;   // per mote: phase, speed, blink, size
varying float vA;
void main() {
  vec3 p = position;
  float t = uTime * (0.25 + aRnd.y * 0.5);
  p += vec3(sin(t + aRnd.x * 6.28) * 0.6, uRise * uTime * (0.4 + aRnd.y), cos(t * 0.8 + aRnd.x * 4.0) * 0.6);
  // wrap inside the box around the centre
  p = uCentre + mod(p - uCentre + uBox, 2.0 * uBox) - uBox;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float blink = mix(1.0, 0.5 + 0.5 * sin(uTime * (1.5 + aRnd.z * 3.0) + aRnd.x * 20.0), step(0.5, aRnd.z));
  float far = smoothstep(28.0, 6.0, -mv.z);
  vA = blink * far * uK;
  gl_PointSize = uSize * (0.5 + aRnd.w) * (300.0 / max(-mv.z, 0.5));
}`;

const MOTE_FS = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float a = smoothstep(1.0, 0.0, r);
  a = a * a;
  gl_FragColor = vec4(uColor * a * vA, 0.0);
}`;

/** drifting points of light (pollen, fireflies, embers, snow sparkle): additive, GPU-animated */
export function motes(count: number, centre: THREE.Vector3, box: THREE.Vector3, color: THREE.Color, size: number, rise: number, seed = 1) {
  let a = seed;
  const rnd = () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646;
  const pos = new Float32Array(count * 3);
  const r4 = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = centre.x + (rnd() * 2 - 1) * box.x;
    pos[i * 3 + 1] = centre.y + (rnd() * 2 - 1) * box.y;
    pos[i * 3 + 2] = centre.z + (rnd() * 2 - 1) * box.z;
    r4.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(r4, 4));
  const mat = new THREE.ShaderMaterial({
    vertexShader: MOTE_VS,
    fragmentShader: MOTE_FS,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size },
      uRise: { value: rise },
      uK: { value: 1 },
      uBox: { value: box.clone() },
      uCentre: { value: centre.clone() },
      uColor: { value: color.clone() },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/** loads a texture set (colour, normal, AO/rough/metal) for a tiled PBR surface */
export async function pbrSet(assets: AssetManager, base: string, repeat: THREE.Vector2) {
  const [map, normalMap, arm] = await Promise.all([assets.texture(`${base}_diff.webp`, true), assets.texture(`${base}_nor_gl.webp`, false), assets.texture(`${base}_arm.webp`, false)]);
  for (const t of [map, normalMap, arm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.copy(repeat);
  }
  return { map, normalMap, arm, urls: [`${base}_diff.webp`, `${base}_nor_gl.webp`, `${base}_arm.webp`] };
}
