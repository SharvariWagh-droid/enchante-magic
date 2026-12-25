/**
 * KERAVYN's smaller parts, each built once as ONE merged geometry in body space
 * (so each is a single draw call): the ears (thick, closed and furred-looking:
 * storm-charcoal backs, dark inner ears with a faint storm-light deep inside),
 * the teeth and claws (skinned to the head, the jaw and the paws), the glowing
 * eyes (a pair in one mesh, with their own small shader: a dark round pupil in an
 * electric-blue iris with fine streaks and a dark rim, burning brighter with the
 * storm; lids that blink), and the skinned geometry of the lower jaw.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BodyMesh, V3 } from '../sdfMesh';
import { EAR_AT, WOLF_EYE, wolfCoat } from './anatomy';

/** paints the coat pattern over a body's material colours (the coat channel is white); `shade` darkens it (the bald lower jaw) */
export function paintCoat(geo: THREE.BufferGeometry, shade = 1) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const c = geo.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = wolfCoat([p.getX(i), p.getY(i), p.getZ(i)]);
    c.setXYZ(i, c.getX(i) * k[0] * shade, c.getY(i) * k[1] * shade, c.getZ(i) * k[2] * shade);
  }
  c.needsUpdate = true;
}

/** a skinned body's geometry from a meshed field (as the shared rig builds it); every vertex on `bone` */
export function bodyGeometry(m: BodyMesh, bone?: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  const n = m.color.length / 4;
  const col = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    col.set([m.color[i * 4], m.color[i * 4 + 1], m.color[i * 4 + 2]], i * 3);
    ao[i] = m.color[i * 4 + 3];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
  geo.setAttribute('aBreath', new THREE.BufferAttribute(m.breath, 1));
  if (bone === undefined) {
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4));
  } else rigid(geo, bone);
  geo.setIndex(new THREE.BufferAttribute(m.index, 1));
  return geo;
}

/** every vertex of `geo` follows one bone */
export function rigid(geo: THREE.BufferGeometry, bone: number) {
  const n = geo.attributes.position.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    si[i * 4] = bone;
    sw[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}

/** a flat colour (and light) on every vertex */
function paint(geo: THREE.BufferGeometry, c: THREE.Color | ((y: number, i: number) => THREE.Color), glow = 0) {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const gl = new Float32Array(p.count).fill(glow);
  for (let i = 0; i < p.count; i++) {
    const k = typeof c === 'function' ? c(p.getY(i), i) : c;
    col.set([k.r, k.g, k.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  return geo;
}

/**
 * The ears: tall, wide-set, pointed, and solid (a closed, thick ear with a rounded
 * back, never a paper cone): storm-charcoal backs, slate at the base, black at the
 * tips; the inner ears dark, with a faint storm-light deep inside that wakes with
 * the glow. In body space, skinned to the ear bones.
 */
export function earGeometry(B: Record<string, number>) {
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1] as const) {
    const outer = new THREE.ConeGeometry(0.05, 0.13, 22, 8, false);
    outer.translate(0, 0.065, 0);
    const p = outer.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      const y = p.getY(i);
      // flattened front to back, the front cupped, the back rounded and full at the middle
      const bulge = Math.sin(Math.min(1, Math.max(0, y / 0.13)) * Math.PI);
      p.setZ(i, z * (z > 0 ? 0.34 : 0.78) - 0.005 * bulge);
      p.setX(i, p.getX(i) * (1 + 0.1 * bulge));
    }
    paint(outer, (y) => {
      const t = THREE.MathUtils.smoothstep(y, 0.06, 0.13);
      return new THREE.Color(0.05 - 0.04 * t, 0.062 - 0.05 * t, 0.11 - 0.09 * t);
    });
    const inner = new THREE.ConeGeometry(0.034, 0.1, 14, 3, true);
    inner.translate(0, 0.053, 0.012);
    const ip = inner.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ip.count; i++) ip.setZ(i, ip.getZ(i) * 0.28 + 0.01);
    paint(inner, (y) => {
      const t = THREE.MathUtils.smoothstep(y, 0.0, 0.09);
      return new THREE.Color(0.085 - 0.05 * t, 0.08 - 0.045 * t, 0.13 - 0.06 * t);
    }, 0.35);
    for (const g of [outer, inner]) {
      g.deleteAttribute('uv');
      g.rotateZ(sx * -0.2);
      g.rotateX(-0.12);
      g.translate(EAR_AT[0] * sx, EAR_AT[1] - 0.012, EAR_AT[2]);
      g.computeVertexNormals();
      rigid(g, B[sx < 0 ? 'earL' : 'earR']);
      parts.push(g.toNonIndexed());
    }
  }
  return mergeGeometries(parts)!;
}

/** a curved, tapering point (a fang or a claw) from `a` along `dir`, bending toward `bend` */
function point(a: THREE.Vector3, dir: THREE.Vector3, bend: THREE.Vector3, len: number, r: number, color: THREE.Color, bone: number) {
  const SEG = 4;
  const SIDES = 5;
  const pos: number[] = [];
  const idx: number[] = [];
  const pts: THREE.Vector3[] = [];
  const d = dir.clone().normalize();
  const p = a.clone();
  for (let i = 0; i <= SEG; i++) {
    pts.push(p.clone());
    d.addScaledVector(bend, 0.35).normalize();
    p.addScaledVector(d, len / SEG);
  }
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= SEG; i++) {
    const t = pts[Math.min(SEG, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const u = new THREE.Vector3().crossVectors(up, t).normalize();
    const v = new THREE.Vector3().crossVectors(t, u);
    const rr = r * (1 - i / SEG) ** 0.9;
    for (let s = 0; s < SIDES; s++) {
      const ang = (s / SIDES) * Math.PI * 2;
      const q = pts[i].clone().addScaledVector(u, Math.cos(ang) * rr).addScaledVector(v, Math.sin(ang) * rr * 0.8);
      pos.push(q.x, q.y, q.z);
    }
  }
  for (let i = 0; i < SEG; i++)
    for (let s = 0; s < SIDES; s++) {
      const a0 = i * SIDES + s;
      const a1 = i * SIDES + ((s + 1) % SIDES);
      idx.push(a0, a1, a0 + SIDES, a1, a1 + SIDES, a0 + SIDES);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  paint(g, color);
  rigid(g, bone);
  return g.toNonIndexed();
}

/** teeth (upper on the head, lower on the jaw) and claws (on the paws) */
export function fangGeometry(B: Record<string, number>) {
  const ivory = new THREE.Color(0.86, 0.84, 0.76);
  const claw = new THREE.Color(0.018, 0.02, 0.028);
  const parts: THREE.BufferGeometry[] = [];
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  for (const sx of [-1, 1] as const) {
    // upper: incisors in front, a long fang, a row of shearing teeth behind
    for (const [x, z, len, r] of [
      [0.006, 0.99, 0.011, 0.0035],
      [0.013, 0.987, 0.012, 0.0038],
      [0.021, 0.962, 0.034, 0.0068],
      [0.026, 0.935, 0.012, 0.004],
      [0.029, 0.905, 0.015, 0.0048],
      [0.032, 0.872, 0.019, 0.0058],
      [0.035, 0.84, 0.014, 0.0048],
    ] as const)
      parts.push(point(new THREE.Vector3(x * sx, 1.046, z), down, new THREE.Vector3(0, 0, len > 0.03 ? -0.12 : 0.02), len, r, ivory, B.head));
    // lower: incisors, a fang just behind the upper one, shearing teeth
    for (const [x, z, len, r] of [
      [0.005, 0.978, 0.01, 0.003],
      [0.011, 0.975, 0.011, 0.0033],
      [0.018, 0.945, 0.03, 0.006],
      [0.022, 0.915, 0.011, 0.0038],
      [0.025, 0.885, 0.014, 0.0045],
      [0.028, 0.85, 0.016, 0.005],
    ] as const)
      parts.push(point(new THREE.Vector3(x * sx, 1.042, z), up, new THREE.Vector3(0, 0, len > 0.025 ? -0.1 : 0.03), len, r, ivory, B.jaw));
  }
  // claws: four on each paw, curving down over the toes
  for (const [pw, x0, z0] of [
    ['pwL', -0.118, 0.435],
    ['pwR', 0.118, 0.435],
    ['hfL', -0.13, -0.437],
    ['hfR', 0.13, -0.437],
  ] as const) {
    const front = pw.startsWith('pw');
    for (let i = 0; i < 4; i++) {
      const c = i - 1.5;
      const x = x0 + c * (front ? 0.024 : 0.022);
      const z = z0 - Math.abs(c) * (front ? 0.014 : 0.013) + 0.016;
      parts.push(point(new THREE.Vector3(x, 0.032, z), new THREE.Vector3(c * 0.15, -0.15, 1), new THREE.Vector3(0, -0.6, 0.1), front ? 0.04 : 0.034, front ? 0.0065 : 0.006, claw, B[pw]));
    }
  }
  return mergeGeometries(parts)!;
}

const EYE_VS = /* glsl */ `
attribute vec3 aCenter;
attribute vec2 aIris;
uniform float uBlink;
varying vec2 vIris;
varying vec3 vN;
varying vec3 vV;
void main() {
  vIris = aIris;
  // the lids close: the eye flattens toward its middle line
  vec3 p = aCenter + (position - aCenter) * vec3(1., 1. - 0.94 * uBlink, 1.);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const EYE_FS = /* glsl */ `
uniform float uGlow;
uniform float uVein;
uniform float uShow;
varying vec2 vIris;
varying vec3 vN;
varying vec3 vV;
void main() {
  if (uShow < 0.5) discard;
  float d = length(vIris);
  // an electric-blue iris, palest round the pupil, deepening outward, with fine
  // streaks; a dark rim; a dark round pupil that the surge floods with light
  float a = atan(vIris.y, vIris.x);
  vec3 iris = mix(vec3(0.62, 1.0, 1.9), vec3(0.1, 0.38, 1.45), smoothstep(0.2, 0.62, d));
  iris *= 0.82 + 0.18 * sin(a * 23. + d * 11.) * sin(a * 7. - 1.3);
  vec3 col = mix(iris, vec3(0.012, 0.03, 0.16), smoothstep(0.64, 0.9, d));
  float pupil = 1. - smoothstep(0.15, 0.21, d);
  col = mix(col, vec3(0.004, 0.006, 0.02), pupil * (1. - 0.65 * uVein));
  float k = 0.5 + 0.9 * uGlow + 1.6 * uVein;
  // a wet glint
  vec3 n = normalize(vN);
  float spec = pow(max(dot(reflect(-normalize(vV), n), normalize(vec3(0.3, 0.8, 0.5))), 0.), 40.);
  gl_FragColor = vec4(col * k + vec3(1.1) * spec, 1.);
}`;

/** both glowing eyes in one mesh (head-bone space comes from the caller's offset); uniforms to drive them */
export function eyeMesh() {
  const u = { uBlink: { value: 0 }, uGlow: { value: 0 }, uVein: { value: 0 }, uShow: { value: 0 } };
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1] as const) {
    const g = new THREE.SphereGeometry(0.0165, 24, 14);
    // an almond: wide, low, shallow; slanted, the outer corner up
    g.scale(1.42, 0.72, 0.62);
    const p = g.attributes.position as THREE.BufferAttribute;
    const iris = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) iris.set([p.getX(i) / (0.0165 * 1.1), p.getY(i) / (0.0165 * 0.62)], i * 2);
    g.setAttribute('aIris', new THREE.BufferAttribute(iris, 2));
    g.rotateZ(-sx * 0.28);
    // facing forward and a little outward
    g.rotateY(sx * 0.48);
    g.rotateX(-0.05);
    const c: V3 = [WOLF_EYE[0] * sx, WOLF_EYE[1], WOLF_EYE[2]];
    g.translate(c[0] - sx * 0.002, c[1], c[2] - 0.003);
    const centre = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) centre.set(c, i * 3);
    g.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  const geo = mergeGeometries(parts)!;
  const mat = new THREE.ShaderMaterial({ vertexShader: EYE_VS, fragmentShader: EYE_FS, uniforms: u });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, u };
}
