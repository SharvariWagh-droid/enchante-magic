/**
 * Branching lightning in 3D: a bolt is a jagged main channel (midpoint
 * displacement) with forks that split off and fade, drawn as camera-facing
 * ribbons with a white-hot core and a violet-blue glow. A small pool of bolts is
 * reused (no geometry is created per strike after load).
 */
import * as THREE from 'three';

const MAX_SEG = 220;

const VS = /* glsl */ `
attribute float aSide;
attribute float aW;
varying float vSide;
varying float vW;
void main() {
  vSide = aSide; vW = aW;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FS = /* glsl */ `
uniform float uK;
uniform vec3 uColor;
varying float vSide;
varying float vW;
void main() {
  float d = abs(vSide);
  float core = smoothstep(0.35, 0.0, d);
  float glow = pow(max(1. - d, 0.), 2.2); // (|side| can pass 1 at MSAA samples: no NaN)
  vec3 c = uColor * glow * 1.6 + vec3(1.0, 0.98, 1.1) * core * 5.;
  gl_FragColor = vec4(c * uK * vW, 1.0);
}`;

export class Bolt {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_SEG * 4 * 3);
  private side = new Float32Array(MAX_SEG * 4);
  private wgt = new Float32Array(MAX_SEG * 4);
  private segs: { a: THREE.Vector3; b: THREE.Vector3; w: number; k: number }[] = [];
  private mat: THREE.ShaderMaterial;
  private born = -100;
  private life = 0.5;
  /** the strike's brightness now (0 … 1), for flashes */
  k = 0;
  readonly hit = new THREE.Vector3();

  constructor(color: THREE.Color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aW', new THREE.BufferAttribute(this.wgt, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array(MAX_SEG * 6);
    for (let i = 0; i < MAX_SEG; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { uK: { value: 0 }, uColor: { value: color } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  /** a new strike from `from` to `to` with a channel `width` (m) */
  strike(from: THREE.Vector3, to: THREE.Vector3, width: number, time: number, life = 0.55, forks = 5) {
    this.segs.length = 0;
    this.hit.copy(to);
    const r = Math.random;
    const chan = (a: THREE.Vector3, b: THREE.Vector3, w: number, depth: number, kk: number) => {
      const pts = [a.clone(), b.clone()];
      const len = a.distanceTo(b);
      let amp = len * 0.18;
      for (let it = 0; it < (depth === 0 ? 6 : 4); it++) {
        for (let i = pts.length - 1; i > 0; i--) {
          const m = pts[i - 1].clone().lerp(pts[i], 0.4 + r() * 0.2);
          m.x += (r() - 0.5) * amp;
          m.y += (r() - 0.5) * amp * 0.4;
          m.z += (r() - 0.5) * amp;
          pts.splice(i, 0, m);
        }
        amp *= 0.5;
      }
      for (let i = 0; i < pts.length - 1 && this.segs.length < MAX_SEG; i++) {
        const t = i / (pts.length - 1);
        this.segs.push({ a: pts[i], b: pts[i + 1], w: w * (1 - t * (depth ? 0.8 : 0.3)), k: kk * (depth ? 1 - t * 0.7 : 1) });
      }
      return pts;
    };
    const main = chan(from, to, width, 0, 1);
    for (let f = 0; f < forks; f++) {
      const i = Math.floor(main.length * (0.1 + r() * 0.6));
      const a = main[i];
      const dir = to.clone().sub(from).normalize();
      const end = a.clone().addScaledVector(dir, from.distanceTo(to) * (0.15 + r() * 0.25));
      end.x += (r() - 0.5) * from.distanceTo(to) * 0.4;
      end.z += (r() - 0.5) * from.distanceTo(to) * 0.3;
      const sub = chan(a, end, width * 0.45, 1, 0.6);
      if (r() < 0.5) {
        const j = Math.floor(sub.length * (0.3 + r() * 0.4));
        const e2 = sub[j].clone().addScaledVector(dir, from.distanceTo(to) * 0.08);
        e2.x += (r() - 0.5) * 1.5;
        chan(sub[j], e2, width * 0.25, 2, 0.4);
      }
    }
    this.born = time;
    this.life = life;
  }

  /** re-faces the ribbons to the camera and fades the strike (with its re-strokes) */
  update(time: number, cam: THREE.Camera) {
    const age = time - this.born;
    if (age > this.life || age < 0) {
      this.k = 0;
      this.mat.uniforms.uK.value = 0;
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    // a real stroke flickers: a bright return stroke, a dip, a re-stroke, a fade
    const x = age / this.life;
    const flick = x < 0.12 ? 1 : x < 0.22 ? 0.35 : x < 0.32 ? 0.9 : (1 - x) * 0.9;
    this.k = flick;
    this.mat.uniforms.uK.value = flick;
    const cp = cam.position;
    const d = new THREE.Vector3();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    this.segs.forEach((s, i) => {
      d.subVectors(s.b, s.a);
      v.subVectors(cp, s.a);
      n.crossVectors(d, v).normalize().multiplyScalar(s.w * 3);
      const o = i * 12;
      const P = this.pos;
      P[o] = s.a.x - n.x; P[o + 1] = s.a.y - n.y; P[o + 2] = s.a.z - n.z;
      P[o + 3] = s.a.x + n.x; P[o + 4] = s.a.y + n.y; P[o + 5] = s.a.z + n.z;
      P[o + 6] = s.b.x - n.x; P[o + 7] = s.b.y - n.y; P[o + 8] = s.b.z - n.z;
      P[o + 9] = s.b.x + n.x; P[o + 10] = s.b.y + n.y; P[o + 11] = s.b.z + n.z;
      this.side.set([-1, 1, -1, 1], i * 4);
      this.wgt.set([s.k, s.k, s.k, s.k], i * 4);
    });
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSide.needsUpdate = true;
    g.attributes.aW.needsUpdate = true;
    g.setDrawRange(0, this.segs.length * 6);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
