/**
 * Living eyes for the guardians: not glowing spheres, but an eyeball whose front
 * carries an iris painted in code (radial fibres, crypts, a darker limbal ring,
 * a collarette, a real pupil: round, or a vertical slit), under a clear glossy
 * cornea that reflects the world, with a bright catchlight, set in a dark rim of
 * lid and lashes, and lids that blink. The iris has a soft inner light that the
 * creature's magic raises (uGlow), never enough to wash out the pupil.
 */
import * as THREE from 'three';
import { rng } from '../../Kingdom';

export interface IrisStyle {
  /** iris colours from the pupil outward (CSS colours) */
  inner: string;
  mid: string;
  outer: string;
  /** the fibres' highlight colour */
  fibre: string;
  /** the limbal ring and the white of the eye ('dark' for animals whose eye is all iris) */
  limbal: string;
  sclera: string;
  /** pupil: 'round' radius, or a vertical/horizontal slit (half-width, half-height) as fractions of the iris radius */
  pupil: { kind: 'round'; r: number } | { kind: 'slit'; w: number; h: number; horizontal?: boolean };
  /** iris radius as a fraction of the visible eye (0.5 fills it) */
  size: number;
  seed: number;
}

const cache = new Map<string, THREE.CanvasTexture>();

/** the painted front of the eye (planar projected onto the eyeball's front) */
export function irisTexture(s: IrisStyle): THREE.CanvasTexture {
  const key = JSON.stringify(s);
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  const r = rng(s.seed);
  const cx = W / 2;
  const R = W * s.size;
  g.fillStyle = s.sclera;
  g.fillRect(0, 0, W, W);
  // iris body
  const grd = g.createRadialGradient(cx, cx, R * 0.12, cx, cx, R);
  grd.addColorStop(0, s.inner);
  grd.addColorStop(0.45, s.mid);
  grd.addColorStop(0.86, s.outer);
  grd.addColorStop(1, s.limbal);
  g.fillStyle = grd;
  g.beginPath();
  g.arc(cx, cx, R, 0, Math.PI * 2);
  g.fill();
  // radial fibres: light strands and dark furrows, wavy
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2;
    const r0 = R * (0.2 + r() * 0.25);
    const r1 = r0 + R * (0.25 + r() * 0.5);
    const light = r() < 0.55;
    g.strokeStyle = light ? s.fibre : 'rgba(0,0,0,0.5)';
    g.globalAlpha = light ? 0.08 + r() * 0.18 : 0.08 + r() * 0.2;
    g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath();
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const rr = r0 + ((r1 - r0) * k) / steps;
      const aa = a + Math.sin(k * 1.3 + i) * 0.03;
      const x = cx + Math.cos(aa) * Math.min(rr, R * 0.98);
      const y = cx + Math.sin(aa) * Math.min(rr, R * 0.98);
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  // crypts: small dark lacunae in a ring
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const rr = R * (0.45 + r() * 0.35);
    g.fillStyle = `rgba(0,0,0,${0.12 + r() * 0.18})`;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr, R * (0.02 + r() * 0.03), R * (0.05 + r() * 0.05), a, 0, Math.PI * 2);
    g.fill();
  }
  // collarette: a bright, slightly irregular ring round the pupil
  g.strokeStyle = s.fibre;
  g.globalAlpha = 0.35;
  g.lineWidth = R * 0.035;
  g.beginPath();
  for (let k = 0; k <= 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const rr = R * (0.4 + 0.03 * Math.sin(a * 7 + 1));
    const x = cx + Math.cos(a) * rr;
    const y = cx + Math.sin(a) * rr;
    if (k === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.globalAlpha = 1;
  // limbal ring: a soft dark border
  const lim = g.createRadialGradient(cx, cx, R * 0.84, cx, cx, R * 1.04);
  lim.addColorStop(0, 'rgba(0,0,0,0)');
  lim.addColorStop(0.7, 'rgba(0,0,0,0.55)');
  lim.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lim;
  g.beginPath();
  g.arc(cx, cx, R * 1.05, 0, Math.PI * 2);
  g.fill();
  // the pupil, with a soft edge
  g.fillStyle = 'rgb(2,2,3)';
  g.shadowColor = 'rgba(0,0,0,0.9)';
  g.shadowBlur = R * 0.05;
  g.beginPath();
  if (s.pupil.kind === 'round') g.arc(cx, cx, R * s.pupil.r, 0, Math.PI * 2);
  else if (s.pupil.horizontal) g.ellipse(cx, cx, R * s.pupil.h, R * s.pupil.w, 0, 0, Math.PI * 2);
  else g.ellipse(cx, cx, R * s.pupil.w, R * s.pupil.h, 0, 0, Math.PI * 2);
  g.fill();
  g.shadowBlur = 0;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** a sphere whose front (+z) is planar-mapped: the painted iris faces forward */
function eyeballGeometry(r: number) {
  const geo = new THREE.SphereGeometry(r, 40, 28);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / r) * 0.5, 0.5 + (p.getY(i) / r) * 0.5);
  // (the back half shows the sclera: the planar map's edge colour)
  return geo;
}

export interface EyeOptions {
  /** eyeball radius (m) */
  r: number;
  iris: IrisStyle;
  /** inner light colour of the iris (linear), and how strong at full glow */
  glow: THREE.Color;
  glowK: number;
  /** almond shape: x, y scale of the visible eye */
  shape: [number, number];
  /** lid (skin/fur) colour */
  lid: THREE.Color;
  /** how open the lids rest: 0 closed … 1 wide */
  open: number;
  /** how deep the eye sits in its socket (fraction of r, along the gaze) */
  inset?: number;
  /** thickness of the dark rim of lid and lashes round the eye (fraction of r; default 0.11) */
  rimW?: number;
  /** size of the catchlight (fraction of r; default 0.13) */
  glint?: number;
  /** long dark lashes curling up from the upper lid (count; default none) */
  lashes?: number;
}

/**
 * A pair of eyes on a head bone. Each eye is placed at `at` (head-bone space)
 * looking along `gaze`; call update() every frame with the blink amount.
 */
export class LivingEyes {
  readonly group = new THREE.Group();
  private eyes: { root: THREE.Object3D; ball: THREE.Object3D; lidU: THREE.Mesh; lidL: THREE.Mesh }[] = [];
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private irisMat: THREE.MeshPhysicalMaterial;
  private blinkAt = 1.5 + Math.random() * 2;
  private blinkStart = -10;
  private open: number;

  constructor(
    private o: EyeOptions,
    places: { at: THREE.Vector3; gaze: THREE.Vector3; tilt?: number }[],
  ) {
    this.open = o.open;
    const tex = irisTexture(o.iris);
    this.irisMat = new THREE.MeshPhysicalMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: o.glow.clone(),
      emissiveIntensity: 0.4 * o.glowK,
      roughness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.2,
    });
    // the cornea: a clear dome over the iris that catches the sky and the lights
    const cornea = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0,
      transparent: true,
      opacity: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0,
      envMapIntensity: 3,
      depthWrite: false,
    });
    const catchMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), transparent: true, opacity: 0.9, depthWrite: false });
    const lidMat = new THREE.MeshStandardMaterial({ color: o.lid, roughness: 0.8 });
    const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.012, 0.01, 0.012), roughness: 0.6 });
    const r = o.r;
    const ball = eyeballGeometry(r);
    const corneaGeo = new THREE.SphereGeometry(r * 1.04, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.42);
    corneaGeo.rotateX(Math.PI / 2);
    corneaGeo.translate(0, 0, r * 0.06);
    const catchGeo = new THREE.CircleGeometry(r * (o.glint ?? 0.13), 16);
    const lidGeo = new THREE.SphereGeometry(r * 1.12, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const rimGeo = new THREE.TorusGeometry(r * 0.98, r * (o.rimW ?? 0.11), 8, 36);
    // lashes: fine dark curves along the upper rim, longest at the middle, curling up
    let lashGeo: THREE.BufferGeometry | null = null;
    let lashMat: THREE.LineBasicMaterial | null = null;
    if (o.lashes) {
      const pts: number[] = [];
      for (let k = 0; k < o.lashes; k++) {
        const u = (k + 0.5) / o.lashes;
        const a = Math.PI * (0.12 + 0.76 * u);
        const L = r * (0.45 + 0.35 * Math.sin(u * Math.PI));
        const bx = Math.cos(a) * r * 1.0;
        const by = Math.sin(a) * r * 0.98;
        const bz = r * 0.38;
        const ox = Math.cos(a);
        const oy = Math.sin(a);
        const m1 = [bx + ox * L * 0.5, by + oy * L * 0.5, bz + L * 0.45];
        const m2 = [bx + ox * L * 0.9, by + oy * L * 0.9 + L * 0.35, bz + L * 0.5];
        pts.push(bx, by, bz, ...m1, ...m1, ...m2);
      }
      lashGeo = new THREE.BufferGeometry();
      lashGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      lashMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.02, 0.015, 0.01) });
      this.geos.push(lashGeo);
      this.mats.push(lashMat);
    }
    this.mats.push(this.irisMat, cornea, catchMat, lidMat, rimMat);
    this.geos.push(ball, corneaGeo, catchGeo, lidGeo, rimGeo);
    for (const pl of places) {
      const root = new THREE.Group();
      const z = pl.gaze.clone().normalize();
      root.position.copy(pl.at).addScaledVector(z, -(o.inset ?? 0) * o.r);
      const up = new THREE.Vector3(0, 1, 0).sub(z.clone().multiplyScalar(z.y)).normalize();
      root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, z), up, z));
      const shape = new THREE.Group();
      shape.scale.set(o.shape[0], o.shape[1], 1);
      // the almond's slant (outer corner up for a fox, level for a deer)
      if (pl.tilt) {
        const tilt = new THREE.Group();
        tilt.rotation.z = pl.tilt;
        root.add(tilt);
        tilt.add(shape);
      }
      if (!pl.tilt) root.add(shape);
      const eyeball = new THREE.Group();
      const m = new THREE.Mesh(ball, this.irisMat);
      const c = new THREE.Mesh(corneaGeo, cornea);
      const glint = new THREE.Mesh(catchGeo, catchMat);
      glint.position.set(r * 0.3, r * 0.32, r * 1.07);
      eyeball.add(m, c, glint);
      shape.add(eyeball);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.z = r * 0.32;
      rim.scale.set(1, 1, 0.6);
      shape.add(rim);
      if (lashGeo) {
        const l = new THREE.LineSegments(lashGeo, lashMat!);
        l.frustumCulled = false;
        shape.add(l);
      }
      const lidU = new THREE.Mesh(lidGeo, lidMat);
      const lidL = new THREE.Mesh(lidGeo, lidMat);
      shape.add(lidU, lidL);
      this.group.add(root);
      this.eyes.push({ root, ball: eyeball, lidU, lidL });
    }
  }

  /** `look`: small eye turn (radians, x = right, y = up); glow 0…1 */
  update(t: number, glow: number, look: THREE.Vector2 | null, extraClose = 0) {
    if (t > this.blinkAt) {
      this.blinkStart = t;
      this.blinkAt = t + 2.4 + Math.random() * 4.2;
    }
    const bk = (t - this.blinkStart) / 0.24;
    const blink = bk < 0 || bk > 1 ? 0 : bk < 0.35 ? bk / 0.35 : 1 - (bk - 0.35) / 0.65;
    const close = Math.min(1, Math.max(blink, extraClose));
    const openA = -0.35 - 1.1 * this.open;
    for (const e of this.eyes) {
      e.lidU.rotation.x = openA + close * (Math.PI / 2 + 0.35 + 1.1 * this.open - 0.05);
      e.lidL.rotation.x = Math.PI - openA * 0.55 - close * 0.4;
      if (look) {
        e.ball.rotation.y = THREE.MathUtils.clamp(look.x, -0.35, 0.35);
        e.ball.rotation.x = THREE.MathUtils.clamp(-look.y, -0.25, 0.25);
      }
    }
    // (a living inner light even at rest: a guardian's eyes always hold some magic)
    this.irisMat.emissiveIntensity = this.o.glowK * (0.4 + 0.6 * glow);
  }

  dispose() {
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
  }
}
