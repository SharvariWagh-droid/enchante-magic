/**
 * NIVARA's constellation trail: little stars of lavender and white left behind by the
 * tips of her tails, twinkling and fading over a couple of seconds. One small point
 * cloud (a fixed ring buffer, no allocation per frame) drawn as added light, so it
 * never covers her and costs one draw.
 */
import * as THREE from 'three';

const N = 160;
const LIFE = 2.2;

const VS = /* glsl */ `
attribute float aBorn;
attribute float aSeed;
uniform float uTime;
uniform float uScale;
varying float vA;
varying float vSeed;
void main() {
  float age = uTime - aBorn;
  float life = clamp(1.0 - age / ${LIFE.toFixed(1)}, 0.0, 1.0);
  vA = life * life * step(0.0, age);
  vSeed = aSeed;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uScale * (0.6 + 0.8 * aSeed) * (0.5 + 0.5 * life) / max(0.1, -mv.z);
}`;

const FS = /* glsl */ `
uniform float uTime;
varying float vA;
varying float vSeed;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  // a four-pointed star: a soft core and two thin crossed rays
  float core = exp(-r * r * 9.0);
  float rays = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 2.4) + exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 2.4);
  float tw = 0.65 + 0.35 * sin(uTime * (6.0 + 5.0 * vSeed) + vSeed * 40.0);
  float a = (core + 0.55 * rays) * vA * tw;
  if (a < 0.004) discard;
  vec3 col = mix(vec3(0.78, 0.66, 1.25), vec3(1.15, 1.12, 1.25), vSeed);
  gl_FragColor = vec4(col * a, a);
}`;

export class StarTrail {
  readonly points: THREE.Points;
  private pos = new Float32Array(N * 3);
  private born = new Float32Array(N).fill(-1e4);
  private next = 0;
  private acc = 0;
  private tmp = new THREE.Vector3();
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.BufferGeometry();

  constructor(private readonly tips: number) {
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = Math.abs(Math.sin(i * 91.7) * 43758.5453);
      seed[i] = x - Math.floor(x);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aBorn', new THREE.BufferAttribute(this.born, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { uTime: { value: 0 }, uScale: { value: 60 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    // the trail lives in world space: its parent must not move it
    this.points.matrixAutoUpdate = false;
  }

  /** `k` 0 … 1 how strongly the tails shed stars; `tip(i, out)` = tail tip i in world space */
  update(t: number, dt: number, k: number, tip: (i: number, out: THREE.Vector3) => THREE.Vector3) {
    this.mat.uniforms.uTime.value = t;
    this.acc += dt * 30 * k;
    let changed = false;
    while (this.acc > 1) {
      this.acc--;
      const i = this.next % N;
      const p = tip(this.next % this.tips, this.tmp);
      this.pos[i * 3] = p.x + (Math.random() - 0.5) * 0.06;
      this.pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.06;
      this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.06;
      this.born[i] = t;
      this.next++;
      changed = true;
    }
    if (changed) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aBorn.needsUpdate = true;
    }
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
