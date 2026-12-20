/**
 * Glowing butterflies that dance around AURELIA: one instanced mesh (a single
 * draw call), each butterfly two wing quads beating on the GPU, flying a looping
 * path around her. Wings are drawn in the shader (two lobes, golden-pink with
 * a bright edge), additive, so they glow in the forest's shade.
 */
import * as THREE from 'three';

const VS = /* glsl */ `
uniform float uTime; uniform vec3 uCenter; uniform float uAmount;
attribute vec4 aSeed; // phase, radius, height, speed
attribute float aSide;
varying vec2 vUv; varying float vA; varying float vHue;
void main() {
  vUv = uv;
  float t = uTime * aSeed.w + aSeed.x * 6.2832;
  float r = aSeed.y * (1. + 0.25 * sin(t * 1.7 + aSeed.x * 9.));
  vec3 c = uCenter + vec3(cos(t) * r, aSeed.z + 0.35 * sin(t * 2.3 + aSeed.x * 4.), sin(t) * r * 0.8);
  // heading along the path, a little bob
  vec3 fwd = normalize(vec3(-sin(t), 0.35 * cos(t * 2.3), cos(t) * 0.8));
  vec3 up = vec3(0., 1., 0.);
  vec3 side = normalize(cross(up, fwd));
  // the wings beat about the body axis
  float flap = sin(uTime * 15. + aSeed.x * 40.) * 0.9 + 0.25;
  vec3 wingDir = normalize(side * aSide * cos(flap) + up * sin(flap));
  float s = 0.13 * uAmount;
  vec3 p = c + wingDir * position.x * s + fwd * position.y * s;
  vA = uAmount;
  vHue = fract(aSeed.x * 3.7);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FS = /* glsl */ `
varying vec2 vUv; varying float vA; varying float vHue;
void main() {
  // two lobes: a big forewing and a smaller hindwing
  vec2 p = vUv;
  float fw = length((p - vec2(0.55, 0.68)) * vec2(1.3, 1.6));
  float hw = length((p - vec2(0.45, 0.25)) * vec2(1.7, 2.1));
  float d = min(fw, hw);
  float shape = 1. - smoothstep(0.42, 0.5, d);
  float edge = smoothstep(0.3, 0.46, d) * shape;
  float body = 1. - smoothstep(0.0, 0.06, p.x);
  vec3 gold = vec3(1.0, 0.8, 0.4);
  vec3 pink = vec3(1.0, 0.62, 0.82);
  vec3 col = mix(gold, pink, vHue) * (0.75 + 0.35 * edge) + vec3(1.0, 0.85, 0.6) * body * 0.3;
  float a = (shape * (0.6 + 0.25 * edge) + body * 0.4) * vA * 0.75;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col * a, a);
}`;

export class GuardianButterflies {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private geo: THREE.InstancedBufferGeometry;
  readonly center: THREE.Vector3;

  constructor(n = 14) {
    // two quads: x from the body out along the wing (0..1), y along the body
    const quad = [0, -0.5, 0, 1, -0.5, 0, 1, 0.6, 0, 0, 0.6, 0];
    const pos = new Float32Array([...quad, ...quad]);
    const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
    const side = new Float32Array([1, 1, 1, 1, -1, -1, -1, -1]);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    this.geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const seeds = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seeds.set([Math.random(), 0.8 + Math.random() * 1.4, 0.6 + Math.random() * 1.9, (0.35 + Math.random() * 0.45) * (Math.random() < 0.5 ? -1 : 1)], i * 4);
    this.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.geo.instanceCount = n;
    this.center = new THREE.Vector3();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCenter: { value: this.center }, uAmount: { value: 0 } },
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `amount` 0..1 fades them in and out */
  update(time: number, at: THREE.Vector3, amount: number) {
    this.mat.uniforms.uTime.value = time;
    this.center.copy(at);
    this.mat.uniforms.uAmount.value = amount;
    this.mesh.visible = amount > 0.01;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}
