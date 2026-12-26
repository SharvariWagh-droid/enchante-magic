/**
 * THE ETERNAL VOLCANO: the Fire kingdom, painted in code.
 *
 *   - far:  a night of smouldering ash cloud lit red from below, a volcano on the
 *           horizon with lava glowing in its crater and down its flanks;
 *   - mid:  black basalt crags and spires;
 *   - near: cracked basalt whose cracks glow with molten light, brighter as the
 *           dragon wakes, and a slow lava river;
 *   - air:  embers rising everywhere, heat shimmer, a circle of fire.
 *
 * Choreography (PYRATHOS): darkness, then embers; the cracks begin to glow; a
 * circle of fire ignites; out of it the dragon rises from the earth head first,
 * its eyes igniting, the light running down its scales; it lifts its head to the
 * sky and breathes a column of fire; then it settles into its guardian pose and
 * stays, watching you, the mane burning, the body coiling slowly behind it.
 */
import * as THREE from 'three';
import type { AssetManager } from '../../../gl/assets/AssetManager';
import { disposeObject3D } from '../../../gl/assets/AssetManager';
import { rng, type Kingdom, type KingdomQuality } from '../../Kingdom';
import { fireGuardian, guardianBeat, type KingdomFrame } from '../../worldHost';
import { Pyrathos, dragonControl } from '../../creatures/eastern/Pyrathos';
import { frameCamera, GuardianClock, heightHit, NOISE_GLSL, skyDome, skyEnvironment, skyMaterial, sm } from '../elemental';
import { SerpentFlight, type FlightBeat, type FlightStage } from '../../creatures/eastern/flight';
import { basaltField } from './basalt';
import { FireParticles } from './fireParticles';

/** the fire scene's emerge phase (the 3D fire scene's emergeS) */
const EMERGE_S = 2.6;
const SURGE_S = 3.4;
const SCALE = 2.4;
/** how long its fire takes to fade out of it as it leaves (s) */
const LEAVE_S = 2.2;
// (deep in the plain: it rises in the middle of the sky it will fly through)
const AT = new THREE.Vector2(-0.8, -9.2);
const RING_R = 3.0;
const HAZE = new THREE.Color(0.07, 0.025, 0.02);

export function basaltHeight(x: number, z: number) {
  const sides = Math.max(0, Math.abs(x) - 7) ** 1.3 * 0.1;
  const back = Math.max(0, -z - 16) * 0.06;
  return sides + back + Math.sin(x * 0.6 + 0.4) * Math.cos(z * 0.45) * 0.1 + Math.sin(x * 1.7 - z * 1.1) * 0.035;
}

const SKY = /* glsl */ `
float h = d.y;
float az = atan(d.x, -d.z);
// ash cloud, lit red from below, darker above
vec2 cp = vec2(az * 2.4, 1. / max(h + 0.1, 0.05));
float n = eFbm(cp * vec2(1., 0.6) + vec2(uTime * 0.012, uTime * 0.006));
col = mix(vec3(0.16, 0.035, 0.015), vec3(0.015, 0.008, 0.01), smoothstep(-0.02, 0.45, h));
col += vec3(0.22, 0.05, 0.015) * smoothstep(0.35, 0.8, n) * (1. - smoothstep(0., 0.5, h)) * (0.4 + 0.6 * uHeat);
// the volcano on the horizon: a cone with a glowing crater and lava down its flanks
float vx = az - 0.42;
float cone = 0.2 - abs(vx) * 0.55;
float inV = step(h, cone) * step(-0.05, h);
col = mix(col, vec3(0.02, 0.01, 0.01), inV);
float lava = inV * smoothstep(0.08, 0.0, abs(vx + sin(h * 40.) * 0.01)) * smoothstep(0.0, 0.18, h);
col += vec3(2.2, 0.5, 0.05) * lava * (0.5 + 0.5 * eN(vec2(h * 30. - uTime * 0.6, 0.)));
float crater = exp(-pow(vx / 0.06, 2.) - pow((h - 0.2) / 0.03, 2.));
col += vec3(3., 0.8, 0.1) * crater * (0.8 + 0.4 * uHeat);
// its plume, lit from inside
float plume = exp(-pow((vx - (h - 0.2) * 0.4) / (0.05 + (h - 0.2) * 0.4), 2.)) * step(0.2, h) * smoothstep(0.75, 0.25, h);
col += vec3(0.5, 0.12, 0.03) * plume * eFbm(vec2(vx * 8., h * 6. - uTime * 0.05)) * 1.4;
`;

export class FireKingdom implements Kingdom {
  readonly id = 'fire' as const;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
  private sky = skyMaterial(SKY, { uHeat: { value: 0 } });
  private key = new THREE.DirectionalLight(0xffd2aa, 2.0);
  /** hot backlight from the volcano: carves the dragon's silhouette out of the dark */
  private rim = new THREE.DirectionalLight(0xff6a20, 3.2);
  private cool = new THREE.DirectionalLight(0x6070a0, 0.35);
  private hemi = new THREE.HemisphereLight(0x5a2010, 0x100404, 0.4);
  private lava = new THREE.PointLight(0xff5a1a, 0, 30, 1.4);
  private breathLight = new THREE.PointLight(0xffa040, 0, 20, 1.5);
  private handLight = new THREE.PointLight(0xff9040, 0, 8, 1.6);
  private groundU = { uHeat: { value: 0 }, uT: { value: 0 }, uRing: { value: new THREE.Vector4(AT.x, AT.y, RING_R, 0) } };
  private fire: FireParticles | null = null;
  private dragon: Pyrathos | null = null;
  private ctl = dragonControl();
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
  private readonly tmp2 = new THREE.Vector3();
  private env: THREE.Texture | null = null;
  private emitAcc = { ember: 0, ring: 0, body: 0, breath: 0 };
  private flight!: SerpentFlight;
  private flownTo = -1;
  private flightStage: FlightStage | null = null;
  private shake = 0;
  private aim = new THREE.Vector2(0, 0.2);
  private followK = 0;
  private tmp3 = new THREE.Vector3();
  /** the flight's stage, in the dragon's body space (it is SCALE times larger than the world) */
  private stage() {
    if (this.flightStage) return this.flightStage;
    const g = basaltHeight(AT.x, AT.y);
    const toBody = (x: number, y: number, z: number) => new THREE.Vector3((x - AT.x) / SCALE, (y - g) / SCALE, (z - AT.y) / SCALE);
    this.flightStage = {
      eye: toBody(0, 1.6, 2.4),
      from: new THREE.Vector3(0, 0, 0),
      centre: toBody(-0.4, 3.6, -9.4),
      rx: 5.4 / SCALE,
      rz: 3.0 / SCALE,
      ry: 0.9 / SCALE,
      speed: 4.4 / SCALE,
      rise: 4.4 / SCALE,
      near: 5.4 / SCALE,
    };
    this.flight = new SerpentFlight(this.flightStage);
    return this.flightStage;
  }
  private density = 1;
  /** (inspection) `leave`: the moment (e, s) it is sent home, for a still frame of its departure */
  debug: { e?: number; orbit?: number; dist?: number; height?: number; head?: boolean; leave?: number } | null = null;

  async load(assets: AssetManager, q: KingdomQuality) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(HAZE.clone(), 0.035);
    s.background = HAZE.clone();
    this.camera.rotation.order = 'YXZ';
    const R = rng(67);
    const d = (this.density = q.density);

    s.add(skyDome(this.sky));
    this.env = await skyEnvironment(assets, this.sky);
    s.environment = this.env;
    s.environmentIntensity = 0.5;
    s.add(this.hemi);
    this.key.position.set(5, 7, 5);
    this.key.target.position.set(AT.x, 1.5, AT.y);
    s.add(this.key, this.key.target);
    this.cool.position.set(-8, 6, -10);
    s.add(this.cool);
    this.rim.position.set(AT.x - 4, 5, AT.y - 9);
    this.rim.target.position.set(AT.x, 2, AT.y);
    s.add(this.rim, this.rim.target);
    if (q.shadows) {
      this.key.castShadow = true;
      this.key.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      const sc = this.key.shadow.camera;
      sc.left = -9;
      sc.right = 9;
      sc.top = 9;
      sc.bottom = -9;
      sc.near = 1;
      sc.far = 40;
      this.key.shadow.bias = -0.0006;
    }
    this.lava.position.set(AT.x, 0.25, AT.y + RING_R * 0.8);
    s.add(this.lava, this.breathLight, this.handLight);

    // ---- cracked basalt; the cracks glow, brightest round the flame circle
    const gGeo = new THREE.PlaneGeometry(80, 80, 200, 200);
    gGeo.rotateX(-Math.PI / 2);
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) gp.setY(i, basaltHeight(gp.getX(i), gp.getZ(i)));
    gGeo.computeVertexNormals();
    const gMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.07, 0.06, 0.06), roughness: 0.85 });
    gMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nuniform float uHeat; uniform float uT; uniform vec4 uRing;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float rough = eFbm(vWp.xz * 0.5);
diffuseColor.rgb *= 0.6 + 0.8 * rough;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  // cracks: thin ridges of two noises (a cell-like web), pulsing slowly
  float c1 = 1. - smoothstep(0.0, 0.016, abs(eN(vWp.xz * 0.9) - 0.5));
  float c2 = 1. - smoothstep(0.0, 0.013, abs(eN(vWp.xz * 2.3 + 7.) - 0.5));
  float crack = max(c1, c2 * 0.7);
  float dr = length(vWp.xz - uRing.xy);
  float nearRing = exp(-pow((dr - uRing.z) / 2.5, 2.)) + exp(-dr * 0.25) * 0.6;
  float pulse = 0.75 + 0.25 * sin(uT * 1.7 + vWp.x * 0.6 + vWp.z * 0.4);
  vec3 hot = mix(vec3(1.4, 0.18, 0.02), vec3(3.0, 1.1, 0.2), c1 * nearRing);
  totalEmissiveRadiance += hot * crack * (0.05 + uHeat * (0.2 + 0.7 * nearRing)) * pulse;
  // a ring of scorched glow under the flame circle
  totalEmissiveRadiance += vec3(1.5, 0.3, 0.04) * exp(-pow((dr - uRing.z) / 0.35, 2.)) * uRing.w * 0.6;
}`,
        );
    };
    gMat.customProgramCacheKey = () => 'fire-basalt';
    const ground = new THREE.Mesh(gGeo, gMat);
    ground.receiveShadow = q.shadows;
    s.add(ground);

    // ---- a lava river winding across the back of the plain
    const rv = new THREE.PlaneGeometry(70, 3.2, 140, 4);
    rv.rotateX(-Math.PI / 2);
    const rp = rv.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i);
      const z = rp.getZ(i) - 17 + Math.sin(x * 0.12) * 3;
      rp.setZ(i, z);
      rp.setY(i, basaltHeight(x, z) + 0.03);
    }
    const rMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vWp; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform float uT; varying vec3 vWp; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  // crust plates drift on the melt; it shows white-hot only in the cracks between them,
  // orange where the crust is thin, and the banks are cooled rock
  vec2 fp = vec2(vWp.x * 0.3 - uT * 0.15, vWp.z * 0.8);
  float n = eFbm(fp);
  float cells = eN(fp * 3.1 + 4.);
  float crust = smoothstep(0.42, 0.6, n) * (0.55 + 0.45 * smoothstep(0.3, 0.7, cells));
  float crack = 1. - smoothstep(0., 0.05, abs(cells - 0.5));
  float edge = smoothstep(0., 0.22, vUv.y) * smoothstep(1., 0.78, vUv.y);
  vec3 melt = mix(vec3(1.5, 0.28, 0.03), vec3(2.6, 0.9, 0.14), smoothstep(0.25, 0.0, abs(vUv.y - 0.5)));
  vec3 c = mix(melt, vec3(0.05, 0.016, 0.012), crust * 0.92);
  c += vec3(1.8, 0.5, 0.07) * crack * crust * 0.5;
  c *= 0.85 + 0.15 * sin(uT * 1.3 + vWp.x * 0.7);
  gl_FragColor = vec4(mix(vec3(0.04, 0.012, 0.01), c, edge), 1.);
}`,
      uniforms: { uT: this.groundU.uT },
      fog: false,
    });
    s.add(new THREE.Mesh(rv, rMat));

    // ---- black basalt spires and crags: weathered rock, each its own shape, their feet
    // warm from the plain's heat and split by glowing fissures (one mesh per size)
    const spireMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.06, 0.052, 0.05), roughness: 0.93 });
    spireMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWn = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;\nuniform float uHeat; uniform float uT;\n${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// streaked by weather down its faces, pitted, grey ash settled on every ledge
float streak = eFbm(vec2(vWp.x * 1.9 + vWp.z * 1.4, vWp.y * 0.22));
diffuseColor.rgb *= 0.5 + 0.85 * streak + 0.2 * eN(vWp.xz * 11. + vWp.y * 9.);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.17), smoothstep(0.55, 0.95, vWn.y) * 0.55);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // rough rock relief: knobs and hollows, horizontal strata (a screen-space bump, as three's bumpMap)
  float rh = 0.07 * eFbm3(vWp * 1.7) + 0.018 * eN3(vWp * 8.)
           + 0.03 * abs(fract(vWp.y * 1.4 + eN(vWp.xz * 0.7) * 0.8) - 0.5);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(rh) * r1 + dFdy(rh) * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  // the plain's heat on its foot, and a few fissures glowing low down
  float foot = exp(-max(vWp.y, 0.) * 1.9);
  float fis = 1. - smoothstep(0., 0.03, abs(eN(vec2(vWp.x * 1.4 + vWp.z * 1.1, vWp.y * 1.9)) - 0.5));
  fis *= smoothstep(0.45, 0.65, eN(vWp.xz * 0.9 + 3.));
  float pulse = 0.8 + 0.2 * sin(uT * 1.7 + vWp.y * 2. + vWp.x);
  totalEmissiveRadiance += vec3(1.6, 0.3, 0.04) * (0.06 * foot + 0.9 * fis * foot) * (0.3 + 0.7 * uHeat) * pulse;
}`,
        );
    };
    spireMat.customProgramCacheKey = () => 'fire-basalt-spire';
    const bigM: THREE.Matrix4[] = [];
    const smallM: THREE.Matrix4[] = [];
    for (const [x, z, h, w] of [
      [-5.5, -8, 5.5, 1.1],
      [6.2, -9.5, 6.5, 1.3],
      [-8.5, -13, 8, 1.6],
      [9, -15, 7, 1.4],
      [-3.5, -16, 4.5, 0.9],
      [3.8, -14, 3.6, 0.8],
    ] as const)
      bigM.push(new THREE.Matrix4().compose(new THREE.Vector3(x, basaltHeight(x, z) - 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.12, R() * 6, (R() - 0.5) * 0.12)), new THREE.Vector3(w, h, w)));
    for (let i = 0; i < Math.round(60 * d); i++) {
      const x = (R() - 0.5) * 28;
      const z = -1 - R() * 24;
      if (Math.hypot(x - AT.x, z - AT.y) < RING_R + 1.2 || Math.abs(x) < 1.6) continue;
      const sc = 0.2 + R() ** 2 * 0.9;
      smallM.push(new THREE.Matrix4().compose(new THREE.Vector3(x, basaltHeight(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5)), new THREE.Vector3(sc, sc * (0.5 + R()), sc)));
    }
    for (const [mats, big] of [[bigM, true], [smallM, false]] as const) {
      if (!mats.length) continue;
      const spires = new THREE.Mesh(basaltField(mats, big, big ? 1 : 100), spireMat);
      spires.castShadow = q.shadows;
      spires.receiveShadow = q.shadows;
      s.add(spires);
    }

    // ---- fire: one particle pool for embers, the circle, the body and the breath
    this.fire = new FireParticles(Math.round(5200 * Math.max(0.45, d)));
    s.add(this.fire.points);

    // ---- the eastern fire dragon (?firedragon): by default PYRATHOS is the Hat's phoenix,
    // drawn on the WebGL layer over this world, and no dragon is built here at all
    if (fireGuardian() !== 'dragon') return;
    const dr = new Pyrathos();
    await dr.build(q);
    dr.object.visible = false;
    dr.object.scale.setScalar(SCALE);
    s.add(dr.object);
    this.dragon = dr;
  }

  update(f: KingdomFrame, dt: number, time: number, aspect: number) {
    const active = f.phase !== 'idle' && f.phase !== 'tease';
    if (f.phase === 'surge' && (this.surgeAt < 0 || this.wasIdle)) this.surgeAt = time;
    this.wasIdle = !active;
    const want = !active ? 0 : f.phase === 'surge' ? Math.min(1, (time - this.surgeAt) / (SURGE_S * 0.95)) : 1;
    this.growK = !active && f.k < 0.01 ? 0 : Math.max(this.growK, want);
    const g = sm(this.growK);
    (this.scene.fog as THREE.FogExp2).density = 0.14 + (0.03 - 0.14) * g;
    this.sky.uniforms.uTime.value = time;
    this.groundU.uT.value = time;

    const cam = this.camera;
    frameCamera(cam, aspect);
    const wantYaw = f.palm ? -(f.palm.x - 0.5) * 0.14 : 0;
    this.yaw += (wantYaw - this.yaw) * (1 - Math.exp(-dt * 1.2));
    const z = 4.6 - 2.2 * g;
    // low, close to the ground: you look up at it (it towers over you)
    cam.position.set(Math.sin(time * 0.17) * 0.12, 1.15 + Math.sin(time * 0.37) * 0.03, z);
    // a cinematographer's camera: once PYRATHOS is in the sky the lens follows it,
    // leading toward its head, never so far that the world swings away
    const dr = this.dragon;
    let pitch = 0.09 + 0.12 * g;
    let yaw = this.yaw;
    if (dr && dr.object.visible && this.debug?.orbit === undefined) {
      const h = dr.headPoint(this.tmp);
      const m = dr.centrePoint(this.tmp3);
      // (aimed near its head: PYRATHOS towers 2.4× life size and its head is what you meet)
      const fx = m.x + (h.x - m.x) * 0.82 - cam.position.x;
      const fy = m.y + (h.y - m.y) * 0.82 - cam.position.y;
      const fz = m.z + (h.z - m.z) * 0.82 - cam.position.z;
      const ty = THREE.MathUtils.clamp(Math.atan2(-fx, -fz), -0.55, 0.55);
      const tp = THREE.MathUtils.clamp(Math.atan2(fy, Math.hypot(fx, fz)) - 0.05, 0.04, 0.82);
      const k = 1 - Math.exp(-dt * 1.8);
      this.aim.x += (ty - this.aim.x) * k;
      this.aim.y += (tp - this.aim.y) * k;
      this.followK += (1 - this.followK) * (1 - Math.exp(-dt * 0.8));
    } else this.followK += (0 - this.followK) * (1 - Math.exp(-dt * 2));
    pitch += (this.aim.y - pitch) * this.followK;
    yaw += (this.aim.x + this.yaw * 0.5 - yaw) * this.followK;
    // the roar shakes the ground under you
    this.shake *= Math.exp(-dt * 2.6);
    const sh = this.shake * 0.014;
    cam.rotation.set(pitch + Math.sin(time * 0.29) * 0.006 + Math.sin(time * 37) * sh, yaw + Math.sin(time * 0.13) * 0.01 + Math.sin(time * 29 + 1) * sh, Math.sin(time * 23) * sh * 0.5);
    cam.updateMatrixWorld();
    this.fire?.setViewport(720, cam.fov);

    this.dragonStep(f, dt, time, active, g);

    // ---- embers rising everywhere, more as the fire wakes
    const fp = this.fire;
    if (fp && active) {
      this.emitAcc.ember += dt * (25 + 140 * g) * this.density;
      while (this.emitAcc.ember > 1) {
        this.emitAcc.ember--;
        const x = (Math.random() - 0.5) * 18;
        const zz = 2 - Math.random() * 18;
        fp.emit(x, basaltHeight(x, zz) + 0.05, zz, (Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.3, 3 + Math.random() * 3, 0.035 + Math.random() * 0.04, 0.55 + Math.random() * 0.35, 0.25);
      }
    }
    fp?.update(dt, time);

    if (f.palm) {
      this.ndc.set(f.palm.x * 2 - 1, -(f.palm.y * 2 - 1));
      this.ray.setFromCamera(this.ndc, cam);
      this.handPoint = heightHit(this.ray.ray, basaltHeight, new THREE.Vector3());
      if (this.handPoint) this.handLight.position.copy(this.handPoint).add(this.tmp.set(0, 0.6, 0));
    } else this.handPoint = null;
    this.handLight.intensity += ((f.palm && active ? 10 : 0) - this.handLight.intensity) * Math.min(1, dt * 4);
  }

  /**
   * PYRATHOS, timed from the start of the emerge phase (e, s):
   *   surge   darkness, embers, the cracks begin to glow
   *   0–1.2   the circle of fire ignites round the place it will rise
   *   0.8–3.4 it rises out of the earth, head first, inside the circle
   *   2.6     its eyes ignite
   *   2.8–4.2 the light runs down its scales
   *   4.2–5.0 lifts its head to the sky
   *   5.0–6.8 breathes a column of fire
   *   7.2–    a slow figure-eight across the sky, swooping in to roar at you
   *   after   its time is up: it climbs away into the sky, gathering speed, and its
   *           fire fades out of it as it goes (2.2 s)
   */
  private dragonStep(f: KingdomFrame, dt: number, time: number, active: boolean, g: number) {
    const a = this.dragon;
    const fp = this.fire;
    if (!fp) return;
    const dbg = this.debug;
    const e = dbg?.e ?? this.clock.step(f.phase, f.pt, time, EMERGE_S);
    this.groundU.uHeat.value = 0.25 * g + 0.75 * sm((e - 0.2) / 3);
    this.sky.uniforms.uHeat.value = this.groundU.uHeat.value;
    const ringK = !active || e < 0 ? 0 : sm(e / 1.2) * (1 - 0.6 * sm((e - 8) / 3));
    this.groundU.uRing.value.w = ringK;
    this.lava.intensity = 3 * this.groundU.uHeat.value + 5 * ringK;
    if (!a) {
      // the phoenix is born out of this circle of fire (it flies on the WebGL layer)
      this.ringFire(dt, ringK, fp);
      this.breathLight.intensity = 0;
      return;
    }
    a.object.visible = active && e >= 0;
    if (!a.object.visible) {
      this.breathLight.intensity = 0;
      return;
    }

    // ---- PYRATHOS flies: out of the circle of fire in a spiral, rearing to breathe a
    // column of fire at the sky, then a slow figure-eight across the sky in front of
    // you, swooping in close every second lap to look you in the eye and roar
    this.pos.set(AT.x, basaltHeight(AT.x, AT.y), AT.y);
    a.object.position.copy(this.pos);
    a.object.rotation.y = 0;
    const st = this.stage();
    const c = this.ctl;
    const palm = dbg ? null : f.palm;
    const near = e > 7.2 && palm ? 1 : 0;
    const open = near && palm?.open ? 1 : 0;
    const fe = Math.max(0, e - 0.8);
    const steer = (beat: FlightBeat, de: number) => {
      c.flight = beat;
      c.eye = this.camera.position;
      // it materialises as it rises, and fades as it climbs away
      c.reveal = sm((de + 0.8 - 0.6) / 3.0) * (1 - sm(this.flight.leftFor(de) / LEAVE_S));
      c.jaw = Math.max(beat.roar, beat.breath);
      c.leaving = this.flight.leftFor(de) < 0 ? 0 : 1;
    };
    const leaveAt = dbg?.leave !== undefined ? Math.max(0, dbg.leave - 0.8) : -1;
    if (dbg?.e !== undefined) {
      // a still frame: fly the whole path up to it (the body follows the path behind it)
      if (Math.abs(this.flownTo - fe) > 0.01) {
        this.flight = new SerpentFlight(st);
        for (let k = 0, n = Math.ceil(fe * 30); k <= n; k++) {
          if (leaveAt >= 0 && k / 30 >= leaveAt) this.flight.leave(k / 30);
          steer(this.flight.step(k / 30, 1 / 30), k / 30);
          c.glow = 0.6;
          a.update(1 / 30, time - (n - k) / 30, c);
        }
        this.flownTo = fe;
      }
    }
    const prevFe = this.flownTo;
    if (dbg?.e === undefined) {
      if (fe < this.flownTo - 0.5) this.flight = new SerpentFlight(st);
      this.flownTo = fe;
      // its time is up: it goes home, up into the sky
      if (f.phase === 'after') this.flight.leave(fe);
    }
    const beat = this.flight.step(fe, dbg?.e !== undefined ? 0 : dt);
    steer(beat, fe);
    // (Pip reacts: its fire at the sky, its first lap, each swoop and roar at you)
    if (dbg?.e === undefined && this.flight.leftFor(fe) < 0) {
      if (beat.roarStart) guardianBeat('fire', fe < 7.2 ? 'breath' : 'swoop');
      if (prevFe < 9.5 && fe >= 9.5) guardianBeat('fire', 'cruise');
    }
    // the display's breath at the sky, and a burst of fire over your head when it roars at you
    const breath = Math.max(beat.breath, beat.roar * (e > 8 ? 0.7 : 0), open && Math.sin(time * 0.7) > 0.6 ? 0.45 : 0);
    c.glow = Math.max(sm((e - 2.6) / 1.6) * 0.75, 0.35) * (e < 2.4 ? sm(e / 2.4) : 1) + 0.35 * breath + 0.3 * open;
    c.rear = beat.rear;
    c.bow = 0;
    c.look = null;
    if (beat.roarStart && dbg?.e === undefined) this.shake = 1;
    a.update(dbg?.e !== undefined ? 1 / 30 : dt, time, c);

    this.ringFire(dt, ringK, fp);
    // ---- flames flowing along its body and from its mane
    this.emitAcc.body += dt * 40 * c.glow * c.reveal * this.density;
    while (this.emitAcc.body > 1) {
      this.emitAcc.body--;
      const p = a.spinePoint(this.tmp, this.tmp2);
      fp.emit(p.x, p.y, p.z, this.tmp2.x * 0.4, 0.3 + this.tmp2.y * 0.4, this.tmp2.z * 0.4, 0.35 + Math.random() * 0.3, 0.05 + Math.random() * 0.05, 0.65 + Math.random() * 0.3, 3.5);
    }
    // ---- the breath: a controlled column of fire up into the sky
    if (breath > 0 && dbg?.e === undefined) {
      const m = this.tmp;
      const dir = this.tmp2;
      if (a.mouth(m, dir)) {
        if (e > 8) dir.lerp(this.tmp3.set(0, 1, 0), 0.5).normalize();
        this.emitAcc.breath += dt * 240 * breath * this.density;
        while (this.emitAcc.breath > 1) {
          this.emitAcc.breath--;
          // a thin white-hot core inside a billowing column of orange flame that cools to red
          const core = Math.random() < 0.15;
          const sp = core ? 11 + Math.random() * 3 : 7 + Math.random() * 4;
          const j = core ? 0.06 : 0.3;
          const T = core ? 0.8 + Math.random() * 0.1 : 0.35 + Math.random() * 0.35;
          const size = core ? 0.12 + Math.random() * 0.08 : 0.22 + Math.random() * 0.3;
          fp.emit(m.x, m.y, m.z, (dir.x + (Math.random() - 0.5) * j) * sp, (dir.y + (Math.random() - 0.5) * j) * sp, (dir.z + (Math.random() - 0.5) * j) * sp, core ? 0.35 + Math.random() * 0.2 : 0.6 + Math.random() * 0.5, size, T, 3);
        }
        this.breathLight.position.copy(m).addScaledVector(dir, 2);
      }
    }
    this.breathLight.intensity += ((breath > 0 ? 40 * breath : 0) - this.breathLight.intensity) * Math.min(1, dt * 8);

    if (dbg?.orbit !== undefined) {
      const dd = dbg.dist ?? 8;
      const cam = this.camera;
      if (dbg.head) {
        const h = a.headPoint(new THREE.Vector3());
        cam.position.set(h.x + Math.sin(dbg.orbit) * dd, h.y + (dbg.height ?? 0.1), h.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(h);
      } else {
        cam.position.set(this.pos.x + Math.sin(dbg.orbit) * dd, this.pos.y + (dbg.height ?? 2), this.pos.z + Math.cos(dbg.orbit) * dd);
        cam.lookAt(this.pos.x, this.pos.y + 1.8, this.pos.z);
      }
      cam.updateMatrixWorld();
    }
  }

  /** the circle of fire on the ground where the guardian is born */
  private ringFire(dt: number, ringK: number, fp: FireParticles) {
    this.emitAcc.ring += dt * 200 * ringK * this.density;
    while (this.emitAcc.ring > 1) {
      this.emitAcc.ring--;
      const ang = Math.random() * Math.PI * 2;
      const x = AT.x + Math.cos(ang) * RING_R;
      const zz = AT.y + Math.sin(ang) * RING_R;
      fp.emit(x, basaltHeight(x, zz) + 0.05, zz, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.5, 0.12 + Math.random() * 0.1, 0.7 + Math.random() * 0.25, 3);
    }
  }

  dispose(assets: AssetManager) {
    this.dragon?.dispose();
    this.dragon = null;
    this.fire?.dispose();
    this.fire = null;
    this.scene.environment = null;
    this.env?.dispose();
    this.env = null;
    disposeObject3D(this.scene);
    void assets;
  }
}
