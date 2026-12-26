/**
 * Shared pieces of the elemental kingdoms (Fire, Ice, Lightning) that are painted
 * in code rather than photographed: GLSL noise, a sky dome that also lights the
 * world (its own prefiltered environment), low drifting mist, and the camera's
 * framing rule (the same as the forest's: wide screens keep 42°, tall ones widen).
 */
import * as THREE from 'three';
import type { AssetManager } from '../../gl/assets/AssetManager';

export const NOISE_GLSL = /* glsl */ `
float eH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float eH3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float eN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eH(i), eH(i + vec2(1, 0)), f.x), mix(eH(i + vec2(0, 1)), eH(i + vec2(1, 1)), f.x), f.y); }
float eN3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(eH3(i), eH3(i + vec3(1, 0, 0)), f.x), mix(eH3(i + vec3(0, 1, 0)), eH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(eH3(i + vec3(0, 0, 1)), eH3(i + vec3(1, 0, 1)), f.x), mix(eH3(i + vec3(0, 1, 1)), eH3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float eFbm(vec2 p) { float a = 0.5, s = 0.; for (int i = 0; i < 5; i++) { s += a * eN(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float eFbm3(vec3 p) { float a = 0.5, s = 0.; for (int i = 0; i < 4; i++) { s += a * eN3(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

/** a sky dome: `body` writes `vec3 col` from `vec3 d` (unit view direction, y up) and uTime */
export function skyMaterial(body: string, uniforms: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: SKY_VS,
    fragmentShader: /* glsl */ `
uniform float uTime;
varying vec3 vDir;
${Object.entries(uniforms)
  .filter(([k]) => k !== 'uTime')
  .map(([k, u]) => `uniform ${glslType(u.value)} ${k};`)
  .join('\n')}
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = vec3(0.);
  ${body}
  gl_FragColor = vec4(col, 1.0);
}`,
    uniforms: { uTime: { value: 0 }, ...uniforms },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

function glslType(v: unknown) {
  if (typeof v === 'number') return 'float';
  if (v instanceof THREE.Vector2) return 'vec2';
  if (v instanceof THREE.Vector3 || v instanceof THREE.Color) return 'vec3';
  if (v instanceof THREE.Vector4) return 'vec4';
  return 'float';
}

export function skyDome(mat: THREE.ShaderMaterial) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/** the sky (and anything glowing added to `extra`) prefiltered as the world's light */
export async function skyEnvironment(assets: AssetManager, mat: THREE.ShaderMaterial, extra: THREE.Object3D[] = []) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat);
  s.add(dome, ...extra);
  try {
    return await assets.environmentFromScene(s);
  } finally {
    dome.geometry.dispose();
  }
}

const MIST_FS = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uK;
varying vec2 vUv;
varying vec3 vWp;
${NOISE_GLSL}
void main() {
  vec2 p = vWp.xz * 0.09 + vec2(uTime * 0.03, uTime * 0.012);
  float n = eFbm(p) * 0.7 + eFbm(p * 2.7 - uTime * 0.02) * 0.3;
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
  float a = smoothstep(0.35, 0.85, n) * edge * uK;
  gl_FragColor = vec4(uColor * a, a * 0.55);
}`;

/** a low, slowly drifting mist lying on the ground (a horizontal sheet of noise) */
export function mistSheet(w: number, d: number, y: number, z: number, color: THREE.Color) {
  const g = new THREE.PlaneGeometry(w, d, 1, 1);
  g.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
varying vec2 vUv; varying vec3 vWp;
void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: MIST_FS,
    uniforms: { uTime: { value: 0 }, uColor: { value: color }, uK: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const m = new THREE.Mesh(g, mat);
  m.position.set(0, y, z);
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}

/** keeps the camera's lens right for the stage's shape */
export function frameCamera(cam: THREE.PerspectiveCamera, aspect: number, fov = 42) {
  const vfov = aspect >= 1.5 ? fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad((fov * 1.57) / 2)) / aspect));
  const want = Math.min(80, vfov);
  if (Math.abs(cam.fov - want) > 0.01 || Math.abs(cam.aspect - aspect) > 0.001) {
    cam.fov = want;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
}

export const sm = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * The guardian's timeline from the awakening's phases: seconds since it began to
 * emerge (or −1 before). `emergeS` = the 2D scene's emerge phase length.
 */
export class GuardianClock {
  private at = -1;
  step(phase: string, pt: number, time: number, emergeS: number) {
    const active = phase !== 'idle' && phase !== 'tease';
    // before the creature appears (and whenever the stage is quiet) the clock starts over,
    // so a second casting never begins with the guardian already standing there
    if (!active || phase === 'surge' || phase === 'cut' || phase === 'split') this.at = -1;
    if (active && this.at < 0 && (phase === 'emerge' || phase === 'flight' || phase === 'after')) {
      this.at = time - (phase === 'emerge' ? pt : phase === 'flight' ? emergeS + pt : 40);
    }
    return this.at >= 0 ? time - this.at : -1;
  }
}

/** where a ray meets a height field (marched, then refined) */
export function heightHit(r: THREE.Ray, h: (x: number, z: number) => number, out: THREE.Vector3) {
  let prev = 0;
  for (let s = 0.5; s < 40; s += 0.5) {
    r.at(s, out);
    if (out.y <= h(out.x, out.z)) {
      for (let i = 0; i < 5; i++) {
        const mid = (prev + s) / 2;
        r.at(mid, out);
        if (out.y <= h(out.x, out.z)) s = mid;
        else prev = mid;
      }
      return r.at(s, out);
    }
    prev = s;
  }
  return null;
}
