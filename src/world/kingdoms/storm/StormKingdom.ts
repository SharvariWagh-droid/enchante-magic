/**
 * THE STORM PEAKS: the Lightning kingdom, painted in code.
 *
 *   - far:  a sky of churning storm clouds (layers of noise drifting at different
 *           speeds, darker underneath) whose undersides light up from inside when
 *           lightning runs through them; jagged peaks in silhouette;
 *   - mid:  a high plateau of dark wet rock, standing stones and broken slabs;
 *   - near: rock with rain puddles that mirror the flashes;
 *   - air:  slanting rain, driven spray and a low cloud scud.
 *
 * Its guardian is KERAVYN, the storm wolf (?kaelum, or ?griffin, shows the earlier
 * design, KAELUM the storm griffin, exactly as it was).
 *
 * Choreography (KERAVYN): the clouds gather and the wind rises; lightning flickers
 * far off; a strike lands on the plateau and the wolf is there in its light,
 * crouched; it rises and snarls at you, eyes burning; it strikes the rock with a
 * forepaw and calls lightning down in front of you; it throws back its head and
 * HOWLS, and the storm answers with strikes all round it; it stands over you,
 * watching; when its time is up a last bolt takes it and it is gone in the flash.
 *
 * Choreography (KAELUM): the clouds gather and the wind rises; lightning flickers
 * far off; a strike lands on the plateau and KAELUM is there in its light, crouched,
 * wings folded; the wings open with lightning running through the feathers; it
 * rears and lifts its head, gives one great wingbeat, and calls a strike down in
 * front of you; then it stands guard, wings half-open, watching you, while the storm
 * goes on around it.
 */
import * as THREE from 'three';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import { guardianBeat, stormGuardian, type GuardianBeat, type KingdomFrame } from '../../worldHost';
import { Griffin, griffinControl } from '../../creatures/griffin/Griffin';
import { StormWolf, wolfControl } from '../../creatures/wolf/StormWolf';
import { frameCamera, GuardianClock, heightHit, mistSheet, NOISE_GLSL, skyDome, skyEnvironment, skyMaterial, sm } from '../elemental';
import { boulderGeometry } from '../rocks';
import { Bolt } from './lightning';

/** when (s into its 30-second cycle) Pip remarks on what KAELUM is doing */
const PIP_BEATS: [number, GuardianBeat][] = [
  [0.6, 'call'],
  [5.0, 'flight'],
  [15.4, 'land'],
  [23.8, 'display'],
];

/** the lightning scene's emerge phase (lightningScene.emergeS) */
const EMERGE_S = 1.9;
const SURGE_S = 3.6;
const SCALE = 1.5;
/** KERAVYN is huge: a wolf whose shoulder stands higher than you */
const WOLF_SCALE = 2.2;
const AT = new THREE.Vector2(0, -4.4);
const HAZE = new THREE.Color(0.05, 0.06, 0.09);

export function rockHeight(x: number, z: number) {
  const sides = Math.max(0, Math.abs(x) - 6) ** 1.3 * 0.12;
  const back = Math.max(0, -z - 14) * 0.08;
  const rough = Math.sin(x * 0.7 + 0.3) * Math.cos(z * 0.5) * 0.12 + Math.sin(x * 1.9 - z * 1.3) * 0.04;
  return sides + back + rough;
}

const SKY = /* glsl */ `
float h = d.y;
float az = atan(d.x, -d.z);
// churning cloud deck: two layers drifting at different speeds, darker underneath
vec2 cp = vec2(az * 2.2, 1. / max(h + 0.12, 0.06));
float n1 = eFbm(cp * vec2(1., 0.55) + vec2(uTime * 0.025, uTime * 0.01));
float n2 = eFbm(cp * vec2(2.3, 1.2) - vec2(uTime * 0.05, 0.));
float cl = smoothstep(0.3, 0.8, n1 * 0.7 + n2 * 0.4);
vec3 base = mix(vec3(0.05, 0.06, 0.09), vec3(0.02, 0.025, 0.04), smoothstep(0., 0.6, h));
col = base + vec3(0.05, 0.055, 0.075) * cl * uStorm;
// the horizon glow behind the far peaks
col += vec3(0.08, 0.08, 0.14) * exp(-pow(h / 0.07, 2.));
// lightning lighting the clouds from within, strongest round the strike
float fl = uFlash.w * (0.25 + 0.75 * pow(max(dot(d, normalize(uFlash.xyz)), 0.), 6.));
col += vec3(0.55, 0.6, 1.0) * fl * (0.25 + cl * 1.3) * smoothstep(-0.05, 0.1, h);
`;

const RAIN_VS = /* glsl */ `
uniform float uTime;
uniform float uK;
uniform vec3 uWind;
attribute vec4 aRnd;
attribute float aEnd;
varying float vA;
void main() {
  vec3 p = position;
  float fall = 14. + aRnd.y * 6.;
  float y = mod(p.y - uTime * fall, 18.) - 2.;
  vec3 q = vec3(p.x + uWind.x * (16. - y) * 0.25, y, p.z + uWind.z * (16. - y) * 0.25);
  // each drop is a short streak along its motion
  q += normalize(vec3(uWind.x * 0.25, 1., uWind.z * 0.25)) * aEnd * (0.35 + 0.25 * aRnd.z);
  vA = uK * (0.15 + 0.2 * aRnd.w) * (1. - aEnd * 0.6);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`;
const RAIN_FS = /* glsl */ `
uniform float uFlashK;
varying float vA;
void main() { gl_FragColor = vec4(vec3(0.55, 0.6, 0.75) * vA * (1. + 4. * uFlashK), 1.); }`;

export class StormKingdom implements Kingdom {
  readonly id = 'lightning' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  private sky = skyMaterial(SKY, { uStorm: { value: 0.3 }, uFlash: { value: new THREE.Vector4(0, 0.5, -1, 0) } });
  private moonish = new THREE.DirectionalLight(0x8090c0, 0.5);
  private key = new THREE.DirectionalLight(0xc8d2ff, 1.1);
  private hemi = new THREE.HemisphereLight(0x5a6688, 0x141620, 0.35);
  private flash = new THREE.PointLight(0xb8c4ff, 0, 60, 1.2);
  private clawLight = new THREE.PointLight(0x9fb0ff, 0, 5, 1.8);
  private handLight = new THREE.PointLight(0xb8c4ff, 0, 8, 1.6);
  private rain: THREE.LineSegments | null = null;
  private rainU = { uTime: { value: 0 }, uK: { value: 0 }, uWind: { value: new THREE.Vector3(0.6, 0, 0.15) }, uFlashK: { value: 0 } };
  private groundU = { uFlashK: { value: 0 }, uT: { value: 0 } };
  private mists: THREE.Mesh[] = [];
  private bolts: Bolt[] = [];
  private arcs: Bolt[] = [];
  private nextFar = 2;
  private nextArc = 0;
  private struck = { appear: false, call: false };
  private griffin: Griffin | null = null;
  private ctl = griffinControl();
  /** the storm wolf (the default guardian) */
  private wolf: StormWolf | null = null;
  private wctl = wolfControl();
  private readonly guardian = stormGuardian();
  /** when (e) the wolf was sent home, or -1; and whether its last bolt has struck */
  private leaveE = -1;
  private gone = false;
  private clock = new GuardianClock();
  private pos = new THREE.Vector3();
  private surgeAt = -1;
  private wasIdle = true;
  private growK = 0;
  private yaw = 0;
  private handPoint: THREE.Vector3 | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmp = new THREE.Vector3();
  private env: THREE.Texture | null = null;
  /** (inspection) `leave`: the moment (e, s) the wolf is sent home, for a still frame of its going */
  debug: { e?: number; orbit?: number; dist?: number; height?: number; head?: boolean; leave?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(HAZE.clone(), 0.03);
    s.background = HAZE.clone();
    this.camera.rotation.order = 'YXZ';
    const R = rng(41);
    const d = q.density;

    // ---- sky and its light
    s.add(skyDome(this.sky));
    this.env = await skyEnvironment(assets, this.sky);
    s.environment = this.env;
    s.environmentIntensity = 0.6;
    s.add(this.hemi);
    this.moonish.position.set(-10, 14, -20);
    this.moonish.target.position.set(0, 0, -5);
    s.add(this.moonish, this.moonish.target);
    if (q.shadows) {
      this.moonish.castShadow = true;
      this.moonish.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const sc = this.moonish.shadow.camera;
      sc.left = -8;
      sc.right = 8;
      sc.top = 8;
      sc.bottom = -8;
      sc.near = 1;
      sc.far = 60;
      this.moonish.shadow.bias = -0.0005;
    }
    this.key.position.set(4, 6, 4);
    this.key.target.position.set(AT.x, 1, AT.y);
    s.add(this.key, this.key.target);
    s.add(this.flash, this.clawLight, this.handLight);

    // ---- the plateau: dark wet rock, rain puddles that mirror the flashes
    const gGeo = new THREE.PlaneGeometry(80, 80, 200, 200);
    gGeo.rotateX(-Math.PI / 2);
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, rockHeight(gp.getX(i), gp.getZ(i)));
    gGeo.computeVertexNormals();
    const gMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.16, 0.17, 0.2), roughness: 0.75, metalness: 0 });
    gMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uFlashK; uniform float uT;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float strata = eFbm(vWp.xz * 0.35);
float crack = 1. - smoothstep(0.0, 0.04, abs(eN(vWp.xz * 2.1) - 0.5));
diffuseColor.rgb *= 0.65 + 0.7 * strata;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.06), crack * 0.7);
float puddle = smoothstep(0.58, 0.64, eFbm(vWp.xz * 0.22 + 3.1));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = mix(0.55, 0.06, puddle);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
// rain rings in the puddles and the sky's flashes mirrored in them
vec2 rc = floor(vWp.xz * 3.);
float ph = fract(uT * 1.3 + eH(rc) * 7.);
float ring = smoothstep(0.06, 0., abs(length(fract(vWp.xz * 3.) - 0.5) - ph * 0.45)) * (1. - ph);
totalEmissiveRadiance += vec3(0.4, 0.45, 0.6) * ring * puddle * 0.25 + vec3(0.6, 0.65, 1.1) * puddle * uFlashK * 0.8;`,
        );
    };
    gMat.customProgramCacheKey = () => 'storm-rock';
    const ground = new THREE.Mesh(gGeo, gMat);
    ground.receiveShadow = q.shadows;
    s.add(ground);

    // ---- far peaks: jagged silhouettes in three layers
    const peakMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.08, 0.09, 0.12), roughness: 0.9 });
    for (const [z, hgt, seed, w] of [
      [-60, 30, 1, 240],
      [-85, 48, 2, 300],
      [-120, 64, 3, 400],
    ] as const) {
      const g = new THREE.PlaneGeometry(w, hgt * 2, 200, 16);
      const p = g.attributes.position as THREE.BufferAttribute;
      const Rr = rng(seed * 77);
      const ph = [Rr() * 6, Rr() * 6, Rr() * 6];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const yy = p.getY(i);
        const saw = Math.abs(((x * 0.045 + ph[2]) % 2) - 1);
        const top = hgt * (0.35 + 0.35 * saw + 0.2 * Math.sin(x * 0.02 + ph[0]) + 0.1 * Math.abs(Math.sin(x * 0.17 + ph[1])));
        const k = (yy + hgt) / (2 * hgt);
        p.setY(i, k * top - 2);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, peakMat);
      m.position.set(0, 0, z);
      s.add(m);
    }

    // ---- standing stones and broken slabs round the plateau (instanced, deformed)
    // (smooth weathered stone: they were faceted, flat-shaded icosahedra)
    const stoneGeo = boulderGeometry(7, 1);
    const stoneMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.13, 0.14, 0.17), roughness: 0.55 });
    stoneMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// lichen-grey patches, darker streaks where the rain runs down
diffuseColor.rgb *= 0.65 + 0.6 * eFbm(vWp.xz * 1.7 + vWp.y * 0.6);
diffuseColor.rgb *= 0.8 + 0.25 * eN(vec2(vWp.x * 3. + vWp.z * 2., vWp.y * 0.4));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          // wet: glossier in the runnels
          '#include <roughnessmap_fragment>\nroughnessFactor *= 0.7 + 0.5 * eN(vec2(vWp.x * 3. + vWp.z * 2., vWp.y * 0.4));',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  float rh = 0.05 * eFbm3(vWp * 2.1) + 0.014 * eN3(vWp * 9.);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(rh) * r1 + dFdy(rh) * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
        );
    };
    stoneMat.customProgramCacheKey = () => 'storm-stone';
    const stones: THREE.Matrix4[] = [];
    const m4 = (x: number, z: number, sx: number, sy: number, sz: number, ry: number, tilt: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, rockHeight(x, z) + sy * 0.35, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, tilt * 0.5)), new THREE.Vector3(sx, sy, sz));
    // the tall stones framing the clearing
    for (const [x, z, hh] of [
      [-4.6, -6.5, 3.6],
      [4.2, -7.5, 4.4],
      [-6.8, -11, 5.2],
      [6.5, -12.5, 3.8],
      [-2.8, -14, 2.8],
    ] as const)
      stones.push(m4(x, z, 0.6 + R() * 0.3, hh, 0.5 + R() * 0.3, R() * 3, (R() - 0.5) * 0.15));
    for (let i = 0; i < Math.round(70 * d); i++) {
      const x = (R() - 0.5) * 26;
      const z = -1 - R() * 22;
      if (Math.hypot(x - AT.x, z - AT.y) < 2.6 || Math.abs(x) < 1.4) continue;
      const sc = 0.15 + R() ** 2 * 0.9;
      stones.push(m4(x, z, sc * (1 + R()), sc * (0.4 + R() * 0.5), sc * (1 + R()), R() * 6, (R() - 0.5) * 0.4));
    }
    // KAELUM's perch: a low flat slab
    stones.push(new THREE.Matrix4().compose(new THREE.Vector3(AT.x, rockHeight(AT.x, AT.y) - 0.42, AT.y), new THREE.Quaternion(), new THREE.Vector3(2.2, 0.5, 1.8)));
    const st = new THREE.InstancedMesh(stoneGeo, stoneMat, stones.length);
    stones.forEach((mm, i) => st.setMatrixAt(i, mm));
    st.castShadow = q.shadows;
    st.receiveShadow = q.shadows;
    s.add(st);

    // ---- rain: short streaks falling on the slant of the wind
    const N = Math.round(2600 * d);
    const pos = new Float32Array(N * 2 * 3);
    const rnd = new Float32Array(N * 2 * 4);
    const end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = (R() - 0.5) * 22;
      const y = R() * 18;
      const z = 3 - R() * 20;
      const r4 = [R(), R(), R(), R()];
      for (let k = 0; k < 2; k++) {
        pos.set([x, y, z], (i * 2 + k) * 3);
        rnd.set(r4, (i * 2 + k) * 4);
        end[i * 2 + k] = k;
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rg.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    rg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(
      rg,
      new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, uniforms: this.rainU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.rain.frustumCulled = false;
    s.add(this.rain);
    for (const [y, z, w, dd] of [
      [0.4, -8, 40, 24],
      [1.4, -20, 80, 28],
    ] as const) {
      const m = mistSheet(w, dd, y, z, new THREE.Color(0.12, 0.13, 0.18));
      this.mists.push(m);
      s.add(m);
    }

    // ---- lightning: a few bolts for the sky, small arcs for the wings
    for (let i = 0; i < 3; i++) {
      const b = new Bolt(new THREE.Color(0.55, 0.5, 1.2));
      this.bolts.push(b);
      s.add(b.mesh);
    }
    for (let i = 0; i < 3; i++) {
      const b = new Bolt(new THREE.Color(0.45, 0.6, 1.3));
      this.arcs.push(b);
      s.add(b.mesh);
    }

    if (this.guardian === 'wolf') {
      // ---- KERAVYN
      const w = new StormWolf();
      await w.build(q);
      w.object.visible = false;
      w.object.scale.setScalar(WOLF_SCALE);
      s.add(w.object);
      this.wolf = w;
      return;
    }
    // ---- KAELUM
    const gr = new Griffin();
    await gr.build(q);
    gr.object.visible = false;
    gr.object.scale.setScalar(SCALE);
    s.add(gr.object);
    this.griffin = gr;
  }

  /** a strike from the clouds to `to` */
  private free = 1;
  private aim = new THREE.Vector2(0, 0.04);
  private followK = 0;
  private camTmp = new THREE.Vector3();
  private lastCyc = -1;
  private lastHeading = 0;
  private turn = 0;
  private loop: THREE.CatmullRomCurve3 | null = null;
  private tmp2 = new THREE.Vector3();
  /** KAELUM's flight: up off the perch, a wide banking loop through the storm passing near you, back down */
  private loopCurve(perch: THREE.Vector3) {
    if (this.loop) return this.loop;
    const P = (x: number, y: number, z: number) => new THREE.Vector3(perch.x + x, perch.y + y, perch.z + z);
    this.loop = new THREE.CatmullRomCurve3(
      [P(0, 0, 0), P(-0.8, 1.2, -1.0), P(-3.6, 3.0, -3.2), P(-3.2, 4.4, -7.0), P(1.2, 4.8, -8.2), P(4.6, 3.8, -4.6), P(4.2, 2.4, 0.4), P(1.6, 1.4, 1.6), P(0.4, 0.5, 0.6), P(0, 0, 0)],
      false,
      'centripetal',
    );
    return this.loop;
  }

  private strike(to: THREE.Vector3, time: number, width = 0.05, life = 0.6) {
    const b = this.bolts.find((x) => x.k === 0) ?? this.bolts[0];
    const from = to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 26 + Math.random() * 6, -6 - Math.random() * 6));
    b.strike(from, to, width, time, life, 6);
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const active = f.phase !== 'idle' && f.phase !== 'tease';
    if (f.phase === 'surge' && (this.surgeAt < 0 || this.wasIdle)) this.surgeAt = time;
    this.wasIdle = !active;
    const want = !active ? 0 : f.phase === 'surge' ? Math.min(1, (time - this.surgeAt) / (SURGE_S * 0.95)) : 1;
    this.growK = !active && f.k < 0.01 ? 0 : Math.max(this.growK, want);
    const g = sm(this.growK);
    (this.scene.fog as THREE.FogExp2).density = 0.1 + (0.028 - 0.1) * g;
    this.sky.uniforms.uTime.value = time;
    this.sky.uniforms.uStorm.value = 0.3 + 0.7 * g;
    this.groundU.uT.value = this.rainU.uTime.value = time;

    // ---- the camera: low, looking up a little at the perch; your hand turns it
    const cam = this.camera;
    frameCamera(cam, aspect);
    const wantYaw = f.palm ? -(f.palm.x - 0.5) * 0.14 : 0;
    this.yaw += (wantYaw - this.yaw) * (1 - Math.exp(-dt * 1.2));
    const z = 5.4 - 2.0 * g;
    // (the wolf: lower still, so you look up at it)
    cam.position.set(Math.sin(time * 0.17) * 0.12, (this.wolf ? 1.15 : 1.45) + Math.sin(time * 0.39) * 0.03, z);
    // the lens follows KAELUM when it takes to the air (and settles back on the perch)
    const gr = this.wolf ?? this.griffin;
    let pitch = 0.04;
    let yaw = this.yaw;
    if (gr && gr.object.visible && this.debug?.orbit === undefined) {
      const h = gr.headPoint(this.camTmp);
      const fx = (this.pos.x + h.x) * 0.5 - cam.position.x;
      const fy = (this.pos.y + h.y) * 0.5 + 0.3 - cam.position.y;
      const fz = (this.pos.z + h.z) * 0.5 - cam.position.z;
      const ty = THREE.MathUtils.clamp(Math.atan2(-fx, -fz), -0.6, 0.6);
      const tp = THREE.MathUtils.clamp(Math.atan2(fy, Math.hypot(fx, fz)), -0.05, 0.45);
      const k = 1 - Math.exp(-dt * 1.8);
      this.aim.x += (ty - this.aim.x) * k;
      this.aim.y += (tp - this.aim.y) * k;
      this.followK += (1 - this.followK) * (1 - Math.exp(-dt * 0.8));
    } else this.followK += (0 - this.followK) * (1 - Math.exp(-dt * 2));
    pitch += (this.aim.y - pitch) * this.followK;
    yaw += (this.aim.x + this.yaw * 0.5 - yaw) * this.followK;
    cam.rotation.set(pitch + Math.sin(time * 0.31) * 0.006, yaw + Math.sin(time * 0.13) * 0.01, 0);
    cam.updateMatrixWorld();

    // ---- distant lightning while the storm builds and goes on
    if (active && time > this.nextFar) {
      this.nextFar = time + 2.5 + Math.random() * 4.5;
      const a = (Math.random() - 0.5) * 1.6;
      this.strike(new THREE.Vector3(Math.sin(a) * 40, -1, -50 - Math.random() * 30), time, 0.25, 0.5);
    }

    if (this.wolf) this.wolfStep(f, dt, time, active);
    else this.griffinStep(f, dt, time, active);

    // ---- flashes: the brightest bolt lights the sky, the rock, the puddles and the rain
    let fk = 0;
    let fb: Bolt | null = null;
    for (const b of this.bolts) {
      b.update(time, cam);
      if (b.k > fk) {
        fk = b.k;
        fb = b;
      }
    }
    for (const b of this.arcs) b.update(time, cam);
    const near = fb ? Math.max(0.15, 1 - fb.hit.distanceTo(this.pos) / 60) : 0;
    const flashK = fk * near;
    this.flash.intensity = flashK * 900;
    if (fb) this.flash.position.copy(fb.hit).add(this.tmp.set(0, 6, 0));
    const fu = this.sky.uniforms.uFlash.value as THREE.Vector4;
    if (fb) fu.set(fb.hit.x - cam.position.x, 20, fb.hit.z - cam.position.z, fk);
    else fu.w = 0;
    this.groundU.uFlashK.value = this.rainU.uFlashK.value = flashK;
    this.rainU.uK.value = 0.2 + 0.8 * g;

    // ---- your hand: a cold blue light over the rock
    if (f.palm) {
      this.ndc.set(f.palm.x * 2 - 1, -(f.palm.y * 2 - 1));
      this.ray.setFromCamera(this.ndc, cam);
      this.handPoint = heightHit(this.ray.ray, rockHeight, new THREE.Vector3());
      if (this.handPoint) this.handLight.position.copy(this.handPoint).add(this.tmp.set(0, 0.6, 0));
    } else this.handPoint = null;
    this.handLight.intensity += ((f.palm && active ? 10 : 0) - this.handLight.intensity) * Math.min(1, dt * 4);
    for (const m of this.mists) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time;
      u.uK.value = 0.4 + 0.6 * g;
    }
  }

  /**
   * KAELUM, timed from the start of the emerge phase (e, s):
   *   0       a strike lands on the perch: it is there in the flash, crouched
   *   0–1.8   forms out of the storm light, wings folded
   *   2.0–3.2 the wings open, lightning running through the feathers
   *   3.2–4.2 rears and lifts its head
   *   4.4–5.5 one great wingbeat
   *   5.4     calls a strike down in front of you
   *   6.0–    stands guard, wings half-open, watching you; an open palm and it
   *           spreads its wings and the storm answers; a closed hand and it crouches
   */
  private griffinStep(f: KingdomFrame, dt: number, time: number, active: boolean) {
    const a = this.griffin;
    if (!a) return;
    const dbg = this.debug;
    const e = dbg?.e ?? this.clock.step(f.phase, f.pt, time, EMERGE_S);
    a.object.visible = active && e >= 0;
    if (!active || e < 0) {
      this.struck.appear = this.struck.call = false;
      this.clawLight.intensity = 0;
      return;
    }
    if (!a.object.visible) return;
    // ---- after its entrance KAELUM performs, in a 30-second cycle (your hand comes first):
    //   0–3.5   rears, wings wide, and calls lightning down around itself
    //   4–4.6   crouches   4.6–14.6 launches and flies a banking loop through the storm,
    //           passing close by you   14.6–15.6 flares its wings and lands: a thunderclap
    //   17–23   watches you, crouched, wings half open   23.5–28 three great wingbeats
    const palm0 = dbg ? null : f.palm;
    const PERF = 7.6;
    const cyc = e > PERF ? (e - PERF) % 30 : -1;
    const free = palm0 ? 0 : 1;
    this.free += (free - this.free) * Math.min(1, dt * 2);
    const fk = dbg?.e !== undefined ? 1 : this.free;
    const span = (a0: number, b0: number, ease = 0.6) => (cyc < 0 ? 0 : sm((cyc - a0) / ease) * (1 - sm((cyc - b0) / ease)));
    const perch = this.tmp2.set(AT.x, rockHeight(AT.x, AT.y) + 0.06, AT.y);
    const toYou = Math.atan2(this.camera.position.x - AT.x, this.camera.position.z - AT.y) + 0.75;
    let heading = toYou;
    let pitch = 0;
    let roll = 0;
    let flyK = 0;
    let flapF = 0;
    const tau = cyc < 0 ? -1 : (cyc - 4.6) / 10;
    if (tau > 0 && tau < 1 && fk > 0.5) {
      // the loop: an eased glide along a smooth curve from the perch back to the perch
      const curve = this.loopCurve(perch);
      const u = tau < 0.5 ? 2 * tau * tau : 1 - 2 * (1 - tau) * (1 - tau);
      const uu = THREE.MathUtils.clamp(u * 0.94 + tau * 0.06, 0, 1);
      curve.getPointAt(uu, this.pos);
      const tan = curve.getTangentAt(Math.min(0.999, Math.max(0.001, uu)), this.tmp);
      heading = Math.atan2(tan.x, tan.z);
      pitch = -Math.asin(THREE.MathUtils.clamp(tan.y, -1, 1)) * 0.7;
      let dh = heading - this.lastHeading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      this.turn += (dh / Math.max(dt, 1 / 60) - this.turn) * Math.min(1, dt * 3);
      roll = THREE.MathUtils.clamp(-this.turn * 0.32, -0.65, 0.65);
      flyK = sm(tau / 0.06) * (1 - sm((tau - 0.93) / 0.07));
      // strong beats to climb, then long glides with a beat now and then, then the flare
      flapF = tau < 0.18 ? 1 : tau > 0.88 ? 0.85 : 0.3 + 0.35 * Math.max(0, Math.sin(cyc * 1.7)) ** 2;
    } else this.pos.copy(perch);
    this.lastHeading = heading;
    a.object.position.copy(this.pos);
    a.object.rotation.set(pitch, heading, roll, 'YXZ');

    if (!this.struck.appear && dbg?.e === undefined) {
      this.struck.appear = true;
      this.strike(this.pos.clone().add(this.tmp.set(0, 1.6, 0)), time, 0.08, 0.7);
    }
    if (!this.struck.call && e > 5.4 && dbg?.e === undefined) {
      this.struck.call = true;
      const front = this.pos.clone().add(new THREE.Vector3(Math.sin(toYou) * 2.4, 0, Math.cos(toYou) * 2.4));
      front.y = rockHeight(front.x, front.z);
      this.strike(front, time, 0.09, 0.8);
    }
    // the storm call, and the thunderclap of its landing
    if (cyc >= 0 && fk > 0.5 && dbg?.e === undefined) {
      const cross = (at: number) => this.lastCyc < at && cyc >= at;
      for (const [at, dx, dz] of [
        [1.0, -3.2, 1.2],
        [1.7, 3.4, 0.6],
        [2.3, 0.4, -2.5],
      ] as const) {
        if (cross(at)) {
          const p = new THREE.Vector3(AT.x + dx, 0, AT.y + dz);
          p.y = rockHeight(p.x, p.z);
          this.strike(p, time, 0.09, 0.7);
        }
      }
      if (cross(15.3)) this.strike(perch.clone(), time, 0.12, 0.8);
      // (Pip reacts: the storm call, the launch, the thunderclap landing, the great wingbeats)
      for (const [at, beat] of PIP_BEATS) if (cross(at)) guardianBeat('lightning', beat);
    }
    this.lastCyc = cyc;

    const c = this.ctl;
    const palm = palm0;
    const near = e > 6 && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const closed = near && !palm?.open ? 1 : 0;
    const wingsOpen = sm((e - 2.0) / 1.2);
    const rearK = sm((e - 3.2) / 1.0) * (1 - sm((e - 5.6) / 1.2));
    const beat = e > 4.4 && e < 5.5 ? Math.sin(((e - 4.4) / 1.1) * Math.PI) : 0;
    const settle = sm((e - 5.8) / 1.4);
    const callK = fk * span(0.3, 2.9, 0.5);
    const prep = fk * span(4.0, 4.7, 0.3);
    const flare = fk * span(14.0, 15.4, 0.4);
    const watch = fk * span(16.8, 23.2, 0.8);
    const display = fk * span(23.5, 28.2, 0.6);
    const displayBeat = display > 0.3 ? Math.max(0, Math.sin((cyc - 23.8) * 2.2)) : 0;
    c.reveal = sm(e / 1.8);
    c.crouch = Math.max((1 - sm((e - 1.6) / 1.2)) * 0.8, closed * 0.7, prep * 0.9, watch * 0.45);
    c.spread = Math.max(wingsOpen * (1 - settle * 0.45), open, 0.12, callK, flyK, flare, watch * 0.55, display);
    c.flap = Math.max(beat, open * 0.25, 0.04 * Math.max(0, Math.sin(time * 0.4)) ** 8, flapF * flyK, flare * 0.8, displayBeat);
    c.rear = Math.max(rearK, callK * 0.9, flare * 0.6);
    c.fly = flyK;
    const burst = Math.exp(-(((e - 2.6) / 0.6) ** 2)) + Math.exp(-(((e - 5.4) / 0.5) ** 2));
    const landBurst = cyc < 0 ? 0 : Math.exp(-(((cyc - 15.4) / 0.4) ** 2));
    c.glow = Math.max(1 - sm((e - 0.3) / 1.4) * 0.8, 0.3 + 0.8 * burst, 0.35 + 0.5 * open, 0.35 + 0.6 * callK, 0.3 + 0.8 * landBurst, 0.35 + 0.5 * display);
    c.look = palm && this.handPoint && e > 6 ? this.tmp.copy(this.handPoint).add(new THREE.Vector3(0, 1.2, 0)) : flyK > 0.5 ? null : e > 3.6 ? this.camera.position : null;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    // lightning running through the feathers and crackling at the claws
    if (time > this.nextArc && c.glow > 0.45 && c.spread > 0.4 && dbg?.e === undefined) {
      this.nextArc = time + 0.15 + Math.random() * (0.9 - c.glow * 0.6);
      const b = this.arcs.find((x) => x.k === 0) ?? this.arcs[0];
      const side = Math.random() < 0.5 ? 0 : 1;
      const tip = a.tips[side];
      const root = a.headPoint(new THREE.Vector3()).lerp(this.pos, 0.45);
      b.strike(tip.clone(), root.lerp(tip, 0.15 + Math.random() * 0.3), 0.012, time, 0.22, 2);
    }
    this.clawLight.position.copy(this.pos).add(this.tmp.set(0, 0.25, 0.5));
    this.clawLight.intensity = 8 * Math.max(0, c.glow - 0.3);

    if (dbg?.orbit !== undefined) {
      const dd = dbg.dist ?? 6;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * dd, h.y + (dbg.height ?? 0.1), h.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(h);
      } else {
        cam.position.set(this.pos.x + Math.sin(dbg.orbit) * dd, this.pos.y + (dbg.height ?? 1.5), this.pos.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(this.pos.x, this.pos.y + 1.4, this.pos.z);
      }
      cam.updateMatrixWorld();
    }
  }

  /**
   * KERAVYN, timed from the start of the emerge phase (e, s):
   *   0        a strike lands on the plateau: the wolf is there in its flash, crouched
   *   0–1.6    forms out of the storm light
   *   1.2–2.6  rises, its eyes igniting
   *   2.6–4.4  snarls at you, head low, eyes up under its brow
   *   4.0–4.7  strikes the rock with a forepaw: lightning lands in front of you
   *   5.2–8.4  THE HOWL: head thrown back, the storm in its veins blazing, strikes
   *            landing all round it
   *   8.6–     stands over you, watching (an open palm and the storm in it rises; a
   *            closed hand and it crouches)
   *   after    its time is up: it crouches, a last bolt takes it, and it is gone
   */
  private wolfStep(f: KingdomFrame, dt: number, time: number, active: boolean) {
    const a = this.wolf;
    if (!a) return;
    const dbg = this.debug;
    const e = dbg?.e ?? this.clock.step(f.phase, f.pt, time, EMERGE_S);
    if (!active || e < 0) {
      this.struck.appear = this.struck.call = false;
      this.leaveE = -1;
      this.gone = false;
      this.lastCyc = -1;
    }
    if (this.leaveE >= 0 && e < this.leaveE - 0.5) {
      this.leaveE = -1;
      this.gone = false;
    }
    if (f.phase === 'after' && this.leaveE < 0 && dbg?.e === undefined) this.leaveE = e;
    const LEAVE = dbg?.leave ?? (this.leaveE >= 0 ? this.leaveE : Infinity);
    // the last bolt strikes half a second after it is sent home; it is gone in the flash
    const goneK = sm((e - LEAVE - 0.55) / 0.35);
    a.object.visible = active && e >= 0 && goneK < 1;
    if (!a.object.visible) {
      this.clawLight.intensity = 0;
      return;
    }
    const perch = this.tmp2.set(AT.x, rockHeight(AT.x, AT.y) + 0.02, AT.y);
    this.pos.copy(perch);
    a.object.position.copy(perch);
    // three-quarters to you, so its whole length shows
    const toYou = Math.atan2(this.camera.position.x - AT.x, this.camera.position.z - AT.y);
    a.object.rotation.set(0, toYou + 0.42, 0);

    const front = (d: number, side = 0) => {
      const p = new THREE.Vector3(AT.x + Math.sin(toYou + side) * d, 0, AT.y + Math.cos(toYou + side) * d);
      p.y = rockHeight(p.x, p.z);
      return p;
    };
    const live = dbg?.e === undefined;
    if (!this.struck.appear && live) {
      this.struck.appear = true;
      this.strike(perch.clone().add(this.tmp.set(0, 1.4, 0)), time, 0.1, 0.75);
    }
    if (!this.struck.call && e > 4.35 && e < LEAVE && live) {
      this.struck.call = true;
      this.strike(front(2.6), time, 0.1, 0.8);
      guardianBeat('lightning', 'call');
    }
    // the howl's strikes (and Pip's), and the last bolt
    const cross = (at: number) => this.lastCyc >= 0 && this.lastCyc < at && e >= at;
    if (live) {
      if (cross(5.7)) guardianBeat('lightning', 'howl');
      for (const [at, d, side] of [
        [5.6, 3.4, 1.4],
        [6.2, 3.8, -1.3],
        [6.9, 4.6, 2.6],
        [7.5, 3.0, -2.4],
      ] as const)
        if (cross(at) && e < LEAVE) this.strike(front(d, side), time, 0.09, 0.7);
      if (!this.gone && e >= LEAVE + 0.55) {
        this.gone = true;
        this.strike(perch.clone().add(this.tmp.set(0, 1.2, 0)), time, 0.16, 0.9);
      }
    }
    this.lastCyc = e;

    const c = this.wctl;
    const palm = dbg ? null : f.palm;
    const near = e > 8.6 && e < LEAVE && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const closed = near && !palm?.open ? 1 : 0;
    const snarl = sm((e - 2.6) / 0.5) * (1 - sm((e - 4.4) / 0.6));
    const howl = sm((e - 5.2) / 0.6) * (1 - sm((e - 8.0) / 0.7));
    const burst = Math.exp(-(((e - 0.4) / 0.6) ** 2));
    const leaving = e >= LEAVE ? sm((e - LEAVE) / 0.4) : 0;
    c.reveal = sm(e / 1.6) * (1 - goneK);
    c.crouch = Math.max((1 - sm((e - 1.2) / 1.4)) * 0.9, closed * 0.6, leaving * 0.55);
    c.snarl = Math.max(snarl, leaving * 0.6);
    c.howl = howl;
    c.stamp = e > 4.0 && e < 4.7 ? (e - 4.0) / 0.7 : 0;
    c.surge = Math.max(howl, burst, leaving, 0.5 * Math.exp(-(((e - 4.4) / 0.25) ** 2)));
    c.glow = Math.max(sm((e - 1.2) / 1.4) * 0.55, 0.3 + 0.5 * open, 0.55 + 0.45 * howl, leaving);
    c.look = palm && this.handPoint && e > 8.6 && e < LEAVE ? this.tmp.copy(this.handPoint).add(new THREE.Vector3(0, 1.2, 0)) : this.camera.position;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    // lightning crawling over it: from paw to shoulder, flank to flank (more as it howls)
    // (KAELUM: lightning crackles over it all the time, as in its portrait)
    if (live && time > this.nextArc && c.glow > 0.3) {
      this.nextArc = time + 0.06 + Math.random() * (0.42 - c.glow * 0.25);
      const b = this.arcs.find((x) => x.k === 0) ?? this.arcs[0];
      const from = a.legPoint(Math.floor(Math.random() * 4), 0.95, new THREE.Vector3());
      const to = a.skinPoint(new THREE.Vector3(), 0.08);
      b.strike(from, to, 0.012, time, 0.2, 2);
    }
    this.clawLight.position.copy(a.paws[1]).add(this.tmp.set(0, 0.3, 0));
    this.clawLight.intensity = 4 * Math.max(0, c.glow - 0.3) + 26 * (c.stamp > 0 ? Math.sin(c.stamp * Math.PI) : 0);

    if (dbg?.orbit !== undefined) {
      const dd = dbg.dist ?? 7;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * dd, h.y + (dbg.height ?? 0.1), h.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(h);
      } else {
        cam.position.set(this.pos.x + Math.sin(dbg.orbit) * dd, this.pos.y + (dbg.height ?? 1.5), this.pos.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(this.pos.x, this.pos.y + 1.6, this.pos.z);
      }
      cam.updateMatrixWorld();
    }
  }

  dispose(assets: AssetManager) {
    this.griffin?.dispose();
    this.griffin = null;
    this.wolf?.dispose();
    this.wolf = null;
    for (const b of [...this.bolts, ...this.arcs]) b.dispose();
    this.bolts = [];
    this.arcs = [];
    this.scene.environment = null;
    this.env?.dispose();
    this.env = null;
    disposeObject3D(this.scene);
    void assets;
  }
}
