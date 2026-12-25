// Dev tool: one guardian alone in a lit studio, for shaping bodies and moves quickly.
//
//   /creatures.html?c=sylvan|aurelia|fire|sea|fox|griffin[&e=12][&orbit=0.6&dist=5&h=1.3&ty=1.1][&spin]
//
// `e` freezes the guardian's timeline (seconds into its show); without it the moves play.
// window.__studio.set({ orbit, dist, h, ty, e }) re-frames without reloading (screenshot tool).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { qualityFor } from '../src/world/Kingdom';
import { Alicorn, restControl } from '../src/world/creatures/alicorn/Alicorn';
import { Pyrathos, dragonControl } from '../src/world/creatures/eastern/Pyrathos';
import { SerpentFlight } from '../src/world/creatures/eastern/flight';
import { IceFox, foxControl } from '../src/world/creatures/fox/IceFox';
import { Griffin, griffinControl } from '../src/world/creatures/griffin/Griffin';

const q = new URLSearchParams(location.search);
const kind = q.get('c') ?? 'sylvan';
const view = {
  orbit: +(q.get('orbit') ?? 0.6),
  dist: +(q.get('dist') ?? 5),
  h: +(q.get('h') ?? 1.3),
  ty: +(q.get('ty') ?? 1.1),
  e: q.has('e') ? +q.get('e')! : (null as number | null),
  spin: q.has('spin'),
};

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0.05, 0.035, 0.08);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 200);
scene.add(new THREE.HemisphereLight(0xcfc4ff, 0x2a1d18, 0.6));
const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
key.position.set(4, 7, 5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 40 });
scene.add(key);
const rim = new THREE.DirectionalLight(0xb9a4ff, 2.2);
rim.position.set(-5, 4, -6);
scene.add(rim);
const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x241a2e, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

type Creature = { object: THREE.Object3D; build(q: ReturnType<typeof qualityFor>): Promise<void>; step(dt: number, t: number, e: number): void };

function make(): Creature {
  if (kind === 'fire' || kind === 'sea') {
    const d = new Pyrathos(kind);
    const c = dragonControl();
    const fly = q.has('fly')
      ? new SerpentFlight({ eye: camera.position, from: new THREE.Vector3(0, 0, 0), centre: new THREE.Vector3(0, 3.2, -2.5), rx: 5.2, rz: 3.2, ry: 1.1, speed: 2.4, rise: 3.6 })
      : null;
    let lastE = 0;
    return {
      object: d.object,
      build: (qq) => d.build(qq),
      step: (dt, t, e) => {
        c.reveal = 1;
        c.glow = 0.6;
        if (fly) {
          // replay the flight up to e when frozen (the trail needs the path behind it)
          if (view.e !== null && Math.abs(e - lastE) > 0.01) {
            for (let k = 0, steps = Math.ceil(e / (1 / 30)); k <= steps; k++) {
              c.flight = fly.step(k / 30, 1 / 30);
              c.jaw = c.flight.roar;
              c.eye = camera.position;
              d.update(1 / 30, k / 30, c);
            }
            lastE = e;
            return;
          }
          if (view.e !== null) return;
          c.flight = fly.step(e, dt);
          c.jaw = c.flight.roar;
          c.eye = camera.position;
          d.update(dt, t, c);
          return;
        }
        c.rear = Math.max(0, Math.sin(e * 0.4)) * 0.5;
        c.jaw = Math.max(0, Math.sin(e * 0.9)) * 0.6;
        c.look = camera.position;
        d.update(dt, t, c);
      },
    };
  }
  if (kind === 'fox') {
    const f = new IceFox();
    const c = foxControl();
    return {
      object: f.object,
      build: (qq) => f.build(qq),
      step: (dt, t) => {
        c.reveal = 1;
        c.glow = 0.6;
        c.fan = view.e !== null && view.e > 5 ? 1 : 0.7;
        c.look = camera.position;
        f.update(dt, t, c);
      },
    };
  }
  if (kind === 'griffin') {
    const g = new Griffin();
    const c = griffinControl();
    return {
      object: g.object,
      build: (qq) => g.build(qq),
      step: (dt, t) => {
        c.reveal = 1;
        // (&glow=: 0.3 at rest … 1 when it calls the storm)
        c.glow = +(new URLSearchParams(location.search).get('glow') ?? 0.5);
        c.spread = 0.6;
        c.flap = 0.1;
        c.look = camera.position;
        g.update(dt, t, c);
      },
    };
  }
  const a = new Alicorn(kind as 'sylvan' | 'aurelia' | 'reindeer' | 'alicorn');
  const c = restControl();
  return {
    object: a.object,
    build: (qq) => a.build(qq),
    step: (dt, t) => {
      c.reveal = 1;
      c.glow = 0.35;
      c.look = camera.position;
      a.update(dt, t, c);
    },
  };
}

const creature = make();
scene.add(creature.object);
const status = { ready: false, error: '' };
(window as unknown as { __studio: unknown }).__studio = {
  status,
  set(v: Partial<typeof view>) {
    Object.assign(view, v);
  },
};
creature
  .build(qualityFor(+(q.get('tier') ?? 2)))
  .then(() => (status.ready = true))
  .catch((e) => (status.error = String(e?.stack ?? e)));

let last = performance.now();
let t = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  if (status.ready) creature.step(view.e !== null ? 1 / 30 : dt, view.e ?? t, view.e ?? t);
  const orbit = view.orbit + (view.spin ? t * 0.3 : 0);
  camera.position.set(Math.sin(orbit) * view.dist, view.h, Math.cos(orbit) * view.dist);
  camera.lookAt(0, view.ty, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
