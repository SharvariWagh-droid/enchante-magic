/**
 * AURELIA's wings: two pairs of translucent fairy wings (a large forewing and a
 * smaller hindwing on each side), built in code.
 *
 *   membrane  a thin iridescent film (pearl, rose, lilac and gold shifting with
 *             the angle you see it from), almost clear in the middle
 *   veins     golden veins radiating from the root, joined by a lace of small
 *             cells, glowing more as AURELIA's light rises; a twinkle in the cells
 *   rim       a fine golden tube along the outline
 *
 * They fold flat over the back while she walks, spread wide when her light rises,
 * and beat slowly. Everything is one shader material and two meshes per wing
 * (membrane + rim): 8 draw calls for all four wings.
 */
import * as THREE from 'three';
import type { CreatureUniforms } from '../alicorn/shaders';

export interface FairyWingPose {
  spread: number;
  flap: number;
  rate: number;
}

const VS = /* glsl */ `
varying vec2 vW;
varying vec3 vN;
varying vec3 vV;
void main() {
  vW = position.xy;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */ `
uniform float uTime; uniform float uGlow; uniform float uReveal; uniform float uSpan; uniform float uSeed;
varying vec2 vW;
varying vec3 vN;
varying vec3 vV;
vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
void main() {
  vec2 p = vW / uSpan;
  float r = length(p);
  // golden veins radiating from the root, gently curving
  float a = atan(p.y, p.x) + 0.18 * sin(r * 5.5 + uSeed);
  float rad = abs(fract(a * 3.4) - 0.5) * r;
  float veins = 1. - smoothstep(0.002, 0.007, rad);
  // a lace of small cells between them (voronoi edges)
  vec2 q = p * 17.;
  vec2 iq = floor(q);
  float f1 = 9., f2 = 9.;
  vec2 cell = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = h2(iq + g + uSeed);
    float d = length(g + o - fract(q));
    if (d < f1) { f2 = f1; f1 = d; cell = iq + g; } else if (d < f2) f2 = d;
  }
  float lace = 1. - smoothstep(0.012, 0.04, f2 - f1);
  lace *= smoothstep(0.12, 0.3, r);
  // (fine, faint lace: a film with a whisper of veining, not a net)
  float v = max(veins, lace * 0.32);
  // the film: iridescent, clearer face-on, brighter at grazing angles
  float fres = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
  float h = fres * 1.4 + r * 0.9 + uTime * 0.04 + uSeed;
  vec3 film = 0.62 + 0.38 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67)));
  film = mix(film, vec3(1.0, 0.93, 0.88), 0.3);
  float tw = step(0.93, h2(cell + floor(uTime * 2.)).x) * (1. - smoothstep(0., 0.2, f1));
  vec3 gold = vec3(1.0, 0.78, 0.38);
  // a soft light held in the film, brightest near the body
  vec3 col = film * (0.55 + 0.8 * fres) + vec3(1.0, 0.86, 0.95) * 0.22 * (1. - r) * (0.6 + uGlow)
    + gold * v * (1.0 + 1.8 * uGlow) + vec3(1.0, 0.95, 0.85) * tw * 1.5;
  float alpha = 0.2 + 0.38 * fres + v * 0.5 + tw * 0.6;
  // fades in with her (the dissolve), and softly toward the root
  alpha *= smoothstep(0.0, 0.08, r) * clamp(uReveal * 1.6 - 0.4, 0., 1.);
  gl_FragColor = vec4(col, clamp(alpha, 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** a wing outline (u: out along the span, v: forward along the body), root at 0 */
function outline(span: number, chord: number, sweep: number) {
  const pts: THREE.Vector2[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    // a teardrop: narrow at the root, a broad rounded tip swept back
    const u = (0.5 - 0.5 * Math.cos(t)) * span;
    const k = u / span;
    const w = chord * Math.sin(Math.PI * Math.pow(k, 0.7)) * (0.45 + 0.55 * k);
    const v = Math.sin(t) * w - sweep * k * k * span;
    pts.push(new THREE.Vector2(u, v));
  }
  return pts;
}

class Wing {
  readonly pivot = new THREE.Group();
  readonly tipLocal: THREE.Vector3;
  constructor(
    mat: THREE.ShaderMaterial,
    rimMat: THREE.Material,
    span: number,
    chord: number,
    sweep: number,
    disposables: { dispose(): void }[],
  ) {
    const pts = outline(span, chord, sweep);
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts), 2);
    const membrane = new THREE.Mesh(geo, mat);
    membrane.renderOrder = 2;
    const curve = new THREE.CatmullRomCurve3(
      pts.slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0)),
      true,
    );
    const rimGeo = new THREE.TubeGeometry(curve, 90, span * 0.004, 5, true);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    this.pivot.add(membrane, rim);
    this.tipLocal = new THREE.Vector3(span * 0.97, -sweep * span * 0.9, 0);
    disposables.push(geo, rimGeo);
  }
}

/** a rotation that takes the wing's (span, chord) axes to the given directions */
function frame(span: THREE.Vector3, chord: THREE.Vector3) {
  const s = span.clone().normalize();
  const c = chord.clone().addScaledVector(s, -chord.dot(s)).normalize();
  const n = new THREE.Vector3().crossVectors(s, c);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, c, n));
}

export class FairyWings {
  readonly group = new THREE.Group();
  /** wing tips in body space (for the sparkles they shed) */
  readonly tips = [new THREE.Vector3(), new THREE.Vector3()];
  private sides: { root: THREE.Group; fore: Wing; hind: Wing }[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private rimMat: THREE.MeshStandardMaterial;
  private disposables: { dispose(): void }[] = [];
  private phase = 0;
  private q = new THREE.Quaternion();
  private qf = new THREE.Quaternion();
  private readonly fore = {
    spread: frame(new THREE.Vector3(1, 0.62, -0.28), new THREE.Vector3(0, 0.25, 1)),
    folded: frame(new THREE.Vector3(0.16, 0.1, -1), new THREE.Vector3(-1, 0.25, 0)),
  };
  private readonly hind = {
    spread: frame(new THREE.Vector3(1, 0.05, -0.62), new THREE.Vector3(0, 0.1, 1)),
    folded: frame(new THREE.Vector3(0.2, 0.02, -1), new THREE.Vector3(-1, 0.2, 0)),
  };

  /** `root`: where the wings join the back (right side, body space) */
  constructor(u: CreatureUniforms, root: THREE.Vector3, scale = 1) {
    this.rimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(1, 0.8, 0.42),
      emissive: new THREE.Color(1, 0.72, 0.3),
      emissiveIntensity: 0.6,
      metalness: 0.9,
      roughness: 0.3,
    });
    this.disposables.push(this.rimMat);
    for (const sx of [1, -1]) {
      const mk = (span: number, seed: number) => {
        const m = new THREE.ShaderMaterial({
          uniforms: { uTime: u.uTime, uGlow: u.uGlow, uReveal: u.uReveal, uSpan: { value: span }, uSeed: { value: seed } },
          vertexShader: VS,
          fragmentShader: FS,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        this.mats.push(m);
        this.disposables.push(m);
        return m;
      };
      const fs = 1.15 * scale;
      const hs = 0.78 * scale;
      const fore = new Wing(mk(fs, sx > 0 ? 1.3 : 4.1), this.rimMat, fs, 0.3 * scale, 0.18, this.disposables);
      const hind = new Wing(mk(hs, sx > 0 ? 2.7 : 6.3), this.rimMat, hs, 0.22 * scale, 0.1, this.disposables);
      const side = new THREE.Group();
      side.scale.x = sx;
      side.position.set(root.x * sx, root.y, root.z);
      hind.pivot.position.set(0, -0.03, -0.12);
      side.add(fore.pivot, hind.pivot);
      this.group.add(side);
      this.sides.push({ root: side, fore, hind });
    }
  }

  update(dt: number, p: FairyWingPose) {
    const sp = THREE.MathUtils.clamp(p.spread, 0, 1);
    const e = sp * sp * (3 - 2 * sp);
    this.phase += dt * p.rate * Math.PI * 2;
    // a slow beat: the forewing leads, the hindwing follows a little behind
    const beat = (lag: number) => p.flap * e * (0.1 + 0.42 * Math.sin(this.phase - lag)) + (1 - e) * 0.02 * Math.sin(this.phase * 0.5);
    const axis = new THREE.Vector3(0, 0, 1);
    this.sides.forEach((s, i) => {
      for (const [w, pose, lag] of [
        [s.fore, this.fore, 0],
        [s.hind, this.hind, 0.6],
      ] as const) {
        this.q.slerpQuaternions(pose.folded, pose.spread, e);
        this.qf.setFromAxisAngle(axis, beat(lag));
        w.pivot.quaternion.copy(this.qf).multiply(this.q);
        // folded, they lie just above the back, each pair a little apart
        w.pivot.position.y = (w === s.hind ? -0.03 : 0) + (1 - e) * (w === s.hind ? 0.035 : 0.06);
      }
      s.root.updateMatrix();
      s.fore.pivot.updateMatrix();
      this.tips[i].copy(s.fore.tipLocal).applyMatrix4(s.fore.pivot.matrix).applyMatrix4(s.root.matrix);
    });
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
