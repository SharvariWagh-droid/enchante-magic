/**
 * Fire as particles: one pooled, CPU-simulated system drawn as a single additive
 * Points draw. Each particle is a soft blob whose colour follows its temperature
 * as it ages (white-yellow core → orange → deep red → gone), rising on its own
 * heat, slowed by drag and stirred by a little turbulence. Used for the flames
 * running along PYRATHOS's body, the flame circle, its breath and the embers.
 * No allocation per frame; the pool's oldest particle is reused when it is full.
 */
import * as THREE from 'three';

const VS = /* glsl */ `
attribute float aAge;
attribute float aSize;
attribute float aTemp;
varying float vAge;
varying float vTemp;
uniform float uScale;
void main() {
  vAge = aAge; vTemp = aTemp;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // grows as it cools, shrinks to nothing at the end
  float s = aSize * (0.6 + 1.1 * aAge) * (1. - smoothstep(0.75, 1., aAge));
  gl_PointSize = s * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */ `
varying float vAge;
varying float vTemp;
uniform float uK;
void main() {
  if (vAge >= 1.) discard;
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) * 2.;
  float a = pow(max(0., 1. - d), 1.6);
  // temperature: hot at birth, cooling with age
  float T = vTemp * (1. - vAge * 0.85);
  vec3 c = mix(vec3(0.5, 0.04, 0.01), vec3(1.6, 0.42, 0.06), smoothstep(0.1, 0.45, T));
  c = mix(c, vec3(2.4, 1.6, 0.6), smoothstep(0.45, 0.85, T));
  c = mix(c, vec3(3.0, 2.7, 2.0), smoothstep(0.85, 1.0, T));
  gl_FragColor = vec4(c * a * uK * (1. - smoothstep(0.6, 1., vAge)), 1.);
}`;

export class FireParticles {
  readonly points: THREE.Points;
  private n: number;
  private next = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private temp: Float32Array;
  private rise: Float32Array;
  private ageN: Float32Array;
  readonly uniforms = { uScale: { value: 600 }, uK: { value: 0.55 } };

  constructor(count: number) {
    this.n = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.age = new Float32Array(count).fill(1e9);
    this.life = new Float32Array(count).fill(1);
    this.size = new Float32Array(count);
    this.temp = new Float32Array(count);
    this.rise = new Float32Array(count);
    this.ageN = new Float32Array(count).fill(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.ageN, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aTemp', new THREE.BufferAttribute(this.temp, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  /** a particle at p with velocity v (m/s); life (s), size (m-ish), temperature 0 … 1, buoyancy (m/s²) */
  emit(px: number, py: number, pz: number, vx: number, vy: number, vz: number, life: number, size: number, temp: number, rise = 2.5) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = px;
    this.pos[i * 3 + 1] = py;
    this.pos[i * 3 + 2] = pz;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.temp[i] = temp;
    this.rise[i] = rise;
  }

  update(dt: number, time: number) {
    const P = this.pos;
    const V = this.vel;
    const drag = Math.exp(-dt * 1.6);
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] >= this.life[i]) {
        this.ageN[i] = 1;
        continue;
      }
      this.age[i] += dt;
      const o = i * 3;
      // turbulence: a cheap curl-ish stir from sines of position and time
      const tx = Math.sin(P[o + 1] * 2.1 + time * 3.1 + i) * 0.9;
      const tz = Math.cos(P[o + 1] * 1.7 - time * 2.7 + i * 0.7) * 0.9;
      V[o] = V[o] * drag + tx * dt;
      V[o + 1] = V[o + 1] * drag + this.rise[i] * dt;
      V[o + 2] = V[o + 2] * drag + tz * dt;
      P[o] += V[o] * dt;
      P[o + 1] += V[o + 1] * dt;
      P[o + 2] += V[o + 2] * dt;
      this.ageN[i] = Math.min(1, this.age[i] / this.life[i]);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aAge.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aTemp.needsUpdate = true;
  }

  /** points are sized for this viewport height (px) */
  setViewport(h: number, fovDeg: number) {
    this.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
