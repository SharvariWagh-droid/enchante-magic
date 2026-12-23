/**
 * Real 3D butterflies on the WebGL layer: each one a pair of hinged wings and a
 * body, all of a swarm drawn in two instanced batches.
 *
 * - The wings carry the painted species art (`show/butterfly/butterflyArt.ts`,
 *   wings only) from one texture atlas. They turn about the body axis: open flat,
 *   or raised toward each other, in perspective; each wing bends a little more
 *   toward its tip.
 * - Light: the top of a wing is lit by its angle to the light; the underside is
 *   duller, as on real butterflies; a fine sheen of scales; the Blue Morpho's
 *   structural colour shifts toward violet at grazing angles.
 * - A 3D body: furry thorax, segmented abdomen, head and clubbed antennae.
 * - Inline mode (own scene + drawInto) so far butterflies can be stamped into a
 *   background, behind the person.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLLayer } from '../GLLayer';
import { butterflyWings, SPECIES_IDS, type SpeciesId } from '../../show/butterfly/butterflyArt';

export interface ButterflyPose {
  /** stage CSS px */
  x: number;
  y: number;
  /** full wingspan, px (as the 2D sprite's size) */
  size: number;
  species: SpeciesId;
  /** in-picture rotation (radians, as the 2D canvas rotate) */
  rot: number;
  /** wing hinge angle (rad): 0 spread flat, + raised over the back (≈1.5 closed), − below the body (see show/butterfly/flight.ts) */
  angle: number;
  /** wing twist this instant (rad, + on the downstroke) */
  twist: number;
  /** tilt of the body away from the viewer (radians): 0 seen from straight above */
  pitch: number;
  /** roll about the body's long axis (banking into a turn), radians */
  roll: number;
  alpha: number;
}

function premulBlend<M extends THREE.Material>(m: M): M {
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.transparent = true;
  m.premultipliedAlpha = true;
  return m;
}

const N_SPECIES = SPECIES_IDS.length;

const COMMON_GLSL = /* glsl */ `
vec3 keyLight() { return normalize(vec3(-0.35, 0.75, 0.6)); }
vec3 toSRGB(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
`;

const WING_VS = /* glsl */ `
attribute float aSide;
attribute float aFlap;
attribute float aTwist;
attribute float aSpecies;
attribute float aAlpha;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying float vSpecies;
varying float vAlpha;
varying float vX;
void main() {
  float x = position.x;              // 0 at the body … 1 at the wing tip
  float y = position.y;              // -1 tail … 1 head (sprite half-sizes)
  // the hinge angle, a little more toward the tip (the wing is not rigid); the
  // wing twists through the stroke: the front edge leads, the hindwing trails
  float th = clamp(aFlap * (1.0 + 0.12 * x) - aTwist * x * y * 0.6, -0.75, 1.56);
  vX = x;
  float c = cos(th);
  float s = sin(th);
  vec3 p = vec3(aSide * x * c, y, x * s);
  vec3 n = vec3(-aSide * s, 0.0, c);
  vUv = vec2((aSpecies + 0.5 + aSide * x * 0.5) / ${N_SPECIES.toFixed(1)}, 0.5 + 0.5 * y);
  vSpecies = aSpecies;
  vAlpha = aAlpha;
  mat4 m = modelViewMatrix * instanceMatrix;
  vN = normalize(mat3(m) * n);
  vec4 mv = m * vec4(p, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const WING_FS = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying float vSpecies;
varying float vAlpha;
varying float vX;
${COMMON_GLSL}
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a * vAlpha;
  if (a < 0.02) discard;
  vec3 col = pow(tex.rgb, vec3(2.2));
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  bool top = dot(N, V) > 0.0;
  vec3 Nf = top ? N : -N;
  // the underside of a wing is duller and paler
  if (!top) col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), 0.35) * 0.78;
  vec3 L = keyLight();
  float diff = max(0.0, dot(Nf, L));
  float graze = 1.0 - abs(dot(Nf, V));
  vec3 base = col;
  col *= 0.55 + 0.65 * diff;
  // sunlight through the thin wing when it is lit from the other side
  col += base * 0.5 * max(0.0, -dot(Nf, L)) * (1.0 - 0.6 * tex.a);
  // the furry wing roots are darker
  col *= 0.68 + 0.32 * smoothstep(0.0, 0.22, vX);
  // Blue Morpho: structural blue that slides toward violet as the wing tilts
  if (abs(vSpecies - 1.0) < 0.5 && top) col = mix(col, col * vec3(0.75, 0.6, 1.5) + vec3(0.04, 0.0, 0.12), graze);
  // scales: a soft sheen toward the light
  vec3 H = normalize(L + V);
  float spec = pow(max(0.0, dot(Nf, H)), 40.0);
  col += (col * 0.8 + vec3(0.006)) * spec;
  gl_FragColor = vec4(toSRGB(col) * a, a);
}
`;

const BODY_VS = /* glsl */ `
attribute float aAlpha;
varying vec3 vN;
varying vec3 vV;
varying float vAlpha;
varying float vY;
void main() {
  vAlpha = aAlpha;
  vY = position.y;
  mat4 m = modelViewMatrix * instanceMatrix;
  vN = normalize(mat3(m) * normal);
  vec4 mv = m * vec4(position, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const BODY_FS = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vAlpha;
varying float vY;
${COMMON_GLSL}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  if (dot(N, V) < 0.0) N = -N;
  vec3 col = vec3(0.008, 0.0065, 0.006);
  // the abdomen is ringed with segments
  col *= 0.8 + 0.4 * smoothstep(0.3, 0.7, fract(-vY * 22.0)) * step(vY, -0.02);
  float diff = max(0.0, dot(N, keyLight()));
  float rim = pow(1.0 - abs(dot(N, V)), 2.0); // fur catches the light at the edges
  vec3 lit = col * (0.5 + 0.9 * diff) + vec3(0.32, 0.27, 0.22) * rim * 0.35;
  gl_FragColor = vec4(toSRGB(lit) * vAlpha, vAlpha);
}
`;

function bodyGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    parts.push(g.toNonIndexed());
  };
  add(new THREE.CapsuleGeometry(0.034, 0.34, 4, 8), 0, -0.22, 0.01); // abdomen
  add(new THREE.SphereGeometry(1, 12, 8), 0, 0.04, 0.015, 0.055, 0.095, 0.05); // thorax
  add(new THREE.SphereGeometry(0.04, 10, 8), 0, 0.15, 0.015); // head
  for (const sd of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(sd * 0.015, 0.18, 0.02), new THREE.Vector3(sd * 0.06, 0.33, 0.05), new THREE.Vector3(sd * 0.13, 0.41, 0.06)]);
    add(new THREE.TubeGeometry(curve, 6, 0.006, 4), 0, 0, 0);
    add(new THREE.SphereGeometry(0.014, 6, 5), sd * 0.135, 0.415, 0.06, 1, 1.5, 1);
  }
  for (const p of parts) {
    p.deleteAttribute('uv');
  }
  return mergeGeometries(parts)!;
}

let atlas: THREE.CanvasTexture | null = null;
let atlasUsers = 0;
function wingAtlas() {
  if (atlas) return atlas;
  const S = 200;
  const c = document.createElement('canvas');
  c.width = S * N_SPECIES;
  c.height = S;
  const g = c.getContext('2d')!;
  SPECIES_IDS.forEach((id, i) => g.drawImage(butterflyWings(id), i * S, 0));
  atlas = new THREE.CanvasTexture(c);
  atlas.anisotropy = 4;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  return atlas;
}

export class ButterflyGL {
  private wings: THREE.InstancedMesh;
  private body: THREE.InstancedMesh;
  private scene: THREE.Scene | null = null;
  private group = new THREE.Group();
  private aFlap: Float32Array;
  private aTwist: Float32Array;
  private aSide: Float32Array;
  private w = new THREE.Vector3();
  private aSpecies: Float32Array;
  private aAlpha: Float32Array;
  private aBodyAlpha: Float32Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private qx = new THREE.Quaternion();
  private qy = new THREE.Quaternion();
  private ay = new THREE.Vector3(0, 1, 0);
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private ax = new THREE.Vector3(1, 0, 0);
  private az = new THREE.Vector3(0, 0, 1);

  constructor(
    private layer: GLLayer,
    readonly max = 256,
    inline = false,
  ) {
    const plane = new THREE.PlaneGeometry(1, 2, 6, 6);
    plane.translate(0.5, 0, 0);
    const n = max * 2;
    this.aFlap = new Float32Array(n);
    this.aSpecies = new Float32Array(n);
    this.aAlpha = new Float32Array(n);
    this.aSide = new Float32Array(n);
    for (let i = 0; i < n; i++) this.aSide[i] = i % 2 ? 1 : -1;
    plane.setAttribute('aSide', new THREE.InstancedBufferAttribute(this.aSide, 1).setUsage(THREE.DynamicDrawUsage));
    this.aTwist = new Float32Array(n);
    plane.setAttribute('aTwist', new THREE.InstancedBufferAttribute(this.aTwist, 1).setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('aFlap', new THREE.InstancedBufferAttribute(this.aFlap, 1).setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('aSpecies', new THREE.InstancedBufferAttribute(this.aSpecies, 1).setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(this.aAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    atlasUsers++;
    const wingMat = premulBlend(
      new THREE.ShaderMaterial({ vertexShader: WING_VS, fragmentShader: WING_FS, uniforms: { uMap: { value: wingAtlas() } }, side: THREE.DoubleSide, depthWrite: false, depthTest: true }),
    );
    // no alpha-to-coverage: with MSAA it would dither the glasswing's clear panes; the
    // wings are blended in painter's order (small, far ones first) instead
    this.wings = new THREE.InstancedMesh(plane, wingMat, n);
    this.wings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wings.frustumCulled = false;
    this.wings.count = 0;

    const bg = bodyGeometry();
    this.aBodyAlpha = new Float32Array(max);
    bg.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(this.aBodyAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const bodyMat = premulBlend(new THREE.ShaderMaterial({ vertexShader: BODY_VS, fragmentShader: BODY_FS, depthWrite: true, depthTest: true }));
    this.body = new THREE.InstancedMesh(bg, bodyMat, max);
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.frustumCulled = false;
    this.body.count = 0;

    this.wings.renderOrder = 0;
    this.body.renderOrder = 1;
    this.group.add(this.wings, this.body);
    if (inline) {
      this.scene = new THREE.Scene();
      this.scene.add(this.group);
    } else layer.add(this.group);
    layer.prewarm(this.scene ?? this.group);
  }

  /** this frame's butterflies (at most `max`; drawn smallest first) */
  set(poses: ButterflyPose[]) {
    const list = poses.length > 1 ? [...poses].sort((a, b) => a.size - b.size) : poses;
    const n = Math.min(list.length, this.max);
    for (let i = 0; i < n; i++) {
      const b = list[i];
      this.layer.toWorld(b.x, b.y, this.v);
      // turn in the picture, then tip the body away from the viewer
      this.q.setFromAxisAngle(this.az, -b.rot);
      this.qx.setFromAxisAngle(this.ax, -b.pitch);
      this.q.multiply(this.qx);
      this.qy.setFromAxisAngle(this.ay, b.roll);
      this.q.multiply(this.qy);
      const sc = b.size / 2;
      this.s.set(sc, sc, sc);
      this.m.compose(this.v, this.q, this.s);
      this.body.setMatrixAt(i, this.m);
      this.wings.setMatrixAt(i * 2, this.m);
      this.wings.setMatrixAt(i * 2 + 1, this.m);
      const th = b.angle;
      const sp = Math.max(0, SPECIES_IDS.indexOf(b.species));
      // the wing farther from the viewer is drawn first (the wings are blended, not depth-sorted)
      const c = Math.cos(th) * 0.5;
      const sn = Math.sin(th) * 0.5;
      const zr = this.w.set(c, 0, sn).applyQuaternion(this.q).z;
      const zl = this.w.set(-c, 0, sn).applyQuaternion(this.q).z;
      this.aSide[i * 2] = zr < zl ? 1 : -1;
      this.aSide[i * 2 + 1] = -this.aSide[i * 2];
      for (const k of [i * 2, i * 2 + 1]) {
        this.aFlap[k] = th;
        this.aTwist[k] = b.twist;
        this.aSpecies[k] = sp;
        this.aAlpha[k] = b.alpha;
      }
      this.aBodyAlpha[i] = b.alpha;
    }
    this.wings.count = n * 2;
    this.body.count = n;
    this.wings.instanceMatrix.needsUpdate = true;
    this.body.instanceMatrix.needsUpdate = true;
    for (const name of ['aSide', 'aFlap', 'aTwist', 'aSpecies', 'aAlpha']) (this.wings.geometry.getAttribute(name) as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.body.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute).needsUpdate = true;
    this.group.visible = n > 0;
  }

  /** inline mode: render now and stamp the region (stage CSS px) into g */
  drawInto(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    if (!this.scene || !this.group.visible) return false;
    const r = this.layer.renderRegion(this.scene, x, y, w, h);
    if (!r) return false;
    g.drawImage(this.layer.canvas, r.sx, r.sy, r.sw, r.sh, r.x, r.y, r.w, r.h);
    return true;
  }

  hide() {
    this.group.visible = false;
  }

  dispose() {
    if (!this.scene) this.layer.remove(this.group);
    this.wings.geometry.dispose();
    (this.wings.material as THREE.Material).dispose();
    this.body.geometry.dispose();
    (this.body.material as THREE.Material).dispose();
    if (--atlasUsers <= 0 && atlas) {
      atlas.dispose();
      atlas = null;
      atlasUsers = 0;
    }
  }
}
