import { css, hex, mix, shade, type RGB } from '../color';
import { smoothstep } from '../../core/math';
import type { FlowerSpecies, PetalLayer, PetalShape } from './species';

type V3 = [number, number, number];

export interface FlowerPose {
  /** 0 = closed bud, 1 = full bloom */
  bloom: number;
  /** spin around the stem (radians) */
  spin: number;
  /** in-plane roll (radians) */
  roll: number;
  time: number;
  /** draw a short stem + leaf */
  stem: boolean;
  seed?: number;
  /** petals that have fallen off, counted from the outermost ring inward (the Enchanted Rose) */
  fallen?: number;
  /** hero close-up: velvet grain, fine veins, cupped shading, rolled lit edges and soft
   *  petal-on-petal shadows (costlier: for one large flower, e.g. the Enchanted Rose) */
  detail?: boolean;
}

let grainCanvas: HTMLCanvasElement | null = null;
/** a small tileable velvet grain (soft mottling + fine streaks) */
function grain(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const N = 96;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lo: number[] = [];
  for (let i = 0; i < 64; i++) lo.push(rnd());
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // low-frequency mottling (tileable 8x8 bilinear) + fine noise + vertical streaks
      const fx = (x / N) * 8;
      const fy = (y / N) * 8;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const at = (a: number, b: number) => lo[(b & 7) * 8 + (a & 7)];
      const m = at(x0, y0) * (1 - tx) * (1 - ty) + at(x0 + 1, y0) * tx * (1 - ty) + at(x0, y0 + 1) * (1 - tx) * ty + at(x0 + 1, y0 + 1) * tx * ty;
      const v = 128 + (m - 0.5) * 60 + (rnd() - 0.5) * 30;
      const o = (y * N + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.max(0, Math.min(255, v));
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

/**
 * The order petals fall in: outermost ring first, spread around the flower
 * (never two neighbours in a row). Returns, for ring `li` and petal `i`,
 * its place in that order (0 = falls first).
 */
export function dropOrder(species: FlowerSpecies): (li: number, i: number) => number {
  const start: number[] = [];
  let n = 0;
  for (let li = species.layers.length - 1; li >= 0; li--) {
    start[li] = n;
    n += species.layers[li].count;
  }
  return (li, i) => {
    const c = species.layers[li].count;
    // a stride coprime with the ring size walks around it without neighbours
    const stride = c % 3 === 0 ? (c % 2 === 0 ? 5 : 2) : 3;
    let k = 0;
    for (let j = 0, p = 0; j < c; j++, p = (p + stride) % c) {
      if (p === i) {
        k = j;
        break;
      }
    }
    return start[li] + k;
  };
}

const LIGHT: V3 = (() => {
  const v: V3 = [-0.35, 0.75, 0.6];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

export function hash(a: number, b: number, c: number) {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** half-width profile along the petal (t = 0 base … 1 tip), 0..1 */
export function profile(shape: PetalShape, t: number, ruffleSeed: number): number {
  switch (shape) {
    case 'round': {
      const u = Math.pow(t, 0.62);
      return Math.pow(Math.max(1 - Math.pow(Math.abs(2 * u - 1), 2.4), 0), 1 / 2.4) * (0.35 + 0.65 * Math.min(t * 3, 1));
    }
    case 'ruffle': {
      const u = Math.pow(t, 0.6);
      const base = Math.pow(Math.max(1 - Math.pow(Math.abs(2 * u - 1), 2.2), 0), 1 / 2.2);
      return base * (1 + 0.09 * Math.sin(t * 26 + ruffleSeed * 10) * t) * (0.3 + 0.7 * Math.min(t * 3, 1));
    }
    case 'pointed':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.85) * (1 - 0.25 * t);
    case 'lance':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 1.1) * (1 - 0.15 * t);
    case 'ray':
      return Math.min(t * 5, 1) ** 0.5 * Math.pow(Math.max(1 - Math.pow(t, 5), 0), 0.5);
    case 'wide': {
      const u = Math.pow(t, 0.55);
      return Math.pow(Math.max(1 - Math.pow(Math.abs(2 * u - 1), 2.6), 0), 1 / 2.6) * (0.2 + 0.8 * Math.min(t * 2.5, 1));
    }
    case 'cup':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.55) * (1 - 0.1 * t);
    case 'lip': {
      const u = Math.pow(t, 0.8);
      return (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * u), 0.7)) * (t < 0.92 ? 1 : 1 - (t - 0.92) * 8);
    }
    case 'sepal':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 1.2) * (1 - 0.5 * t);
  }
}

interface DrawItem {
  depth: number;
  draw: (g: CanvasRenderingContext2D) => void;
}

/**
 * Renders procedural flowers. Each petal is a curved, cupped strip built
 * along a bending spine, projected with a viewing tilt, depth-sorted and lit.
 * Rendering happens into an offscreen canvas so the whole flower can be
 * cross-faded and glowed as one image.
 */
export class FlowerRenderer {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d')!;
  }

  /**
   * Renders the flower centred in the internal canvas.
   * @param R flower radius in device pixels
   * @returns the internal canvas (size ≈ 3.4R, flower centre in the middle)
   */
  render(species: FlowerSpecies, R: number, pose: FlowerPose): HTMLCanvasElement {
    // the canvas grows in steps (resizing a canvas reallocates it: never per frame);
    // the flower is always drawn in its middle, at its true size
    const need = Math.ceil(R * 3.6);
    if (this.canvas.width < need || this.canvas.width > need * 1.5) {
      this.canvas.width = this.canvas.height = Math.ceil((need * 1.15) / 32) * 32;
      this.last = null;
    }
    // a slowly turning flower looks the same redrawn 30 times a second as 60
    // (the detailed one, with its soft petal shadows, is not cheap)
    const now = performance.now();
    const l = this.last;
    if (l && l.species === species && now - l.at < 30 && Math.abs(l.R - R) < R * 0.02 && Math.abs(l.bloom - pose.bloom) < 0.01 && l.fallen === (pose.fallen ?? 0)) return this.canvas;
    this.last = { species, R, bloom: pose.bloom, fallen: pose.fallen ?? 0, at: now };
    const size = this.canvas.width;
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    drawFlowerAt(g, species, R, pose);
    return this.canvas;
  }
  private last: { species: FlowerSpecies; R: number; bloom: number; fallen: number; at: number } | null = null;
}

/** Draws a flower centred at the current origin of `g`. */
export function drawFlowerAt(g: CanvasRenderingContext2D, species: FlowerSpecies, R: number, pose: FlowerPose) {
  g.save();
  g.rotate(pose.roll);
  if (species.custom === 'lavender') {
    drawLavender(g, R, pose);
    g.restore();
    return;
  }
  const tilt = species.tilt;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const proj = (v: V3): [number, number, number] => {
    const y2 = v[1] * ct - v[2] * st;
    const z2 = v[1] * st + v[2] * ct;
    return [v[0] * R, -y2 * R, z2];
  };
  const toView = (v: V3): V3 => [v[0], v[1] * ct - v[2] * st, v[1] * st + v[2] * ct];

  if (pose.stem) drawStem(g, R, pose);

  const items: DrawItem[] = [];
  const seed = pose.seed ?? 1;
  const layers: { layer: PetalLayer; li: number }[] = species.layers.map((layer, li) => ({ layer, li }));
  if (species.sepals) layers.unshift({ layer: species.sepals, li: -1 });

  const order = pose.fallen ? dropOrder(species) : null;
  for (const { layer, li } of layers) {
    const stg = layer.stagger ?? 0;
    // each ring unfolds over most of the bloom, outer rings first and inner ones
    // later, so the flower opens gradually (a rose spirals open layer by layer)
    const lb = smoothstep(stg * 0.55, Math.min(stg * 0.55 + 0.7, 1), pose.bloom);
    const breathe = Math.sin(pose.time * 1.3 + li) * 0.025 * (0.3 + lb);
    for (let i = 0; i < layer.count; i++) {
      if (order && li >= 0 && order(li, i) < pose.fallen!) continue;
      const j = (layer.jitter ?? 0) * (hash(li, i, seed) - 0.5);
      const az = (layer.azimuths ? layer.azimuths[i] : (i / layer.count) * Math.PI * 2 + (layer.offset ?? 0) + j * 0.3) + pose.spin;
      const item = buildPetal(layer, li, i, az, lb, breathe, j, proj, toView, R, seed, pose.detail === true);
      if (item) items.push(item);
    }
  }

  if (species.center !== 'none') items.push(buildCenter(species, R, pose, proj));

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw(g);
  g.restore();
}

function buildPetal(
  layer: PetalLayer,
  li: number,
  i: number,
  az: number,
  lb: number,
  breathe: number,
  jitter: number,
  proj: (v: V3) => [number, number, number],
  toView: (v: V3) => V3,
  R: number,
  seed: number,
  detail = false,
): DrawItem | null {
  const S = 10;
  const rX = Math.cos(az);
  const rZ = Math.sin(az);
  const wX = -rZ;
  const wZ = rX;
  const L = layer.length * (0.86 + 0.14 * lb) * (1 + jitter * 0.25);
  const W = layer.width * (0.8 + 0.2 * lb) * (1 + jitter * 0.2);
  const phi0 = layer.open[0] + (layer.open[1] - layer.open[0]) * lb + breathe;
  const curl = layer.curl[0] + (layer.curl[1] - layer.curl[0]) * lb;
  const ring = (layer.ring ?? 0.05) * (0.6 + 0.4 * lb);

  const spine: V3[] = [];
  const inner: V3[] = [];
  let px = rX * ring;
  let py = 0.02;
  let pz = rZ * ring;
  for (let k = 0; k <= S; k++) {
    const t = k / S;
    const phi = phi0 + curl * Math.pow(t, 1.4);
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    spine.push([px, py, pz]);
    // inner normal: in the (up, radial) plane, perpendicular to the spine
    inner.push([-rX * cp, sp, -rZ * cp]);
    const step = L / S;
    px += rX * sp * step;
    py += cp * step;
    pz += rZ * sp * step;
  }

  const left: [number, number, number][] = [];
  const right: [number, number, number][] = [];
  const ruffle = hash(li, i, seed + 3);
  for (let k = 0; k <= S; k++) {
    const t = k / S;
    const hw = (W / 2) * profile(layer.shape, t, ruffle);
    const c = layer.cup * hw * 0.9;
    const P = spine[k];
    const n = inner[k];
    left.push(proj([P[0] + wX * hw + n[0] * c, P[1] + n[1] * c, P[2] + wZ * hw + n[2] * c]));
    right.push(proj([P[0] - wX * hw + n[0] * c, P[1] + n[1] * c, P[2] - wZ * hw + n[2] * c]));
  }

  const midK = Math.round(S * 0.4);
  const depth = proj(spine[midK])[2] + (layer.bias ?? 0) * 0.08;
  const nView = toView(inner[Math.round(S * 0.5)]);
  const front = nView[2] > -0.05;
  const nf: V3 = front ? nView : [-nView[0], -nView[1], -nView[2]];
  const diff = Math.max(0, nf[0] * LIGHT[0] + nf[1] * LIGHT[1] + nf[2] * LIGHT[2]);
  const light = 0.7 + 0.48 * diff;

  const base = hex(layer.base);
  const tip = hex(layer.tip);
  const back = hex(layer.back ?? layer.base);
  const b0 = proj(spine[0]);
  const b1 = proj(spine[S]);

  return {
    depth,
    draw: (g) => {
      const path = new Path2D();
      path.moveTo(left[0][0], left[0][1]);
      for (let k = 1; k <= S; k++) {
        const a = left[k - 1];
        const b = left[k];
        path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      const tipX = (left[S][0] + right[S][0]) / 2;
      const tipY = (left[S][1] + right[S][1]) / 2;
      path.quadraticCurveTo(left[S][0], left[S][1], tipX, tipY);
      path.quadraticCurveTo(right[S][0], right[S][1], right[S][0], right[S][1]);
      for (let k = S - 1; k >= 0; k--) {
        const a = right[k + 1];
        const b = right[k];
        path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      path.closePath();

      const grad = g.createLinearGradient(b0[0], b0[1], b1[0], b1[1]);
      if (front) {
        grad.addColorStop(0, css(shade(base, light * 0.8)));
        grad.addColorStop(0.45, css(shade(mix(base, tip, 0.55), light)));
        grad.addColorStop(1, css(shade(tip, light * 1.06)));
      } else {
        // the outside of a petal: its own colour, slightly darker at the base (not grey)
        grad.addColorStop(0, css(shade(back, light * 0.78)));
        grad.addColorStop(0.6, css(shade(mix(back, tip, 0.3), light * 0.95)));
        grad.addColorStop(1, css(shade(mix(back, tip, 0.5), light * 1.02)));
      }
      g.fillStyle = grad;
      if (detail) {
        // a soft shadow cast on the petals behind this one: real depth between layers
        g.save();
        const lum = (0.3 * base[0] + 0.59 * base[1] + 0.11 * base[2]) / 255;
        g.shadowColor = css(shade(base, lum > 0.72 ? 0.45 : 0.12), lum > 0.72 ? 0.35 : 0.55);
        g.shadowBlur = R * 0.07;
        g.shadowOffsetX = -R * 0.012;
        g.shadowOffsetY = R * 0.025;
        g.fill(path);
        g.restore();
        drawDetail(g, path, left, right, b0, b1, base, tip, front, light, R, W, S, li, i);
      } else g.fill(path);

      if (layer.stripe && front) {
        g.save();
        g.clip(path);
        g.strokeStyle = css(hex(layer.stripe), 0.55);
        g.lineWidth = W * R * 0.18;
        g.lineCap = 'round';
        g.beginPath();
        for (let k = 0; k <= Math.round(S * 0.75); k++) {
          const p = proj(spine[k]);
          if (k === 0) g.moveTo(p[0], p[1]);
          else g.lineTo(p[0], p[1]);
        }
        g.stroke();
        g.restore();
      }
      if (layer.spots && front) {
        g.fillStyle = css(hex(layer.spots.color), 0.85);
        for (let s = 0; s < layer.spots.count; s++) {
          const kt = 0.12 + hash(i, s, 7) * 0.5;
          const k = Math.round(kt * S);
          const side = hash(s, i, 9) * 1.2 - 0.6;
          const a = left[k];
          const b = right[k];
          const x = a[0] + (b[0] - a[0]) * (0.5 + side * 0.5);
          const y = a[1] + (b[1] - a[1]) * (0.5 + side * 0.5);
          g.beginPath();
          g.ellipse(x, y, layer.spots.size * R, layer.spots.size * R * 0.7, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (detail) return;
      // rim light / edge definition
      g.strokeStyle = css(layer.edge ? hex(layer.edge) : shade(front ? tip : back, 1.25), layer.edge ? 0.7 : 0.35);
      g.lineWidth = Math.max(0.6, R * (layer.edge ? 0.018 : 0.008));
      g.stroke(path);
      // midrib vein
      g.strokeStyle = css(shade(base, 0.6), 0.16);
      g.lineWidth = Math.max(0.5, R * 0.006);
      g.beginPath();
      for (let k = 0; k <= Math.round(S * 0.7); k++) {
        const p = proj(spine[k]);
        if (k === 0) g.moveTo(p[0], p[1]);
        else g.lineTo(p[0], p[1]);
      }
      g.stroke();
    },
  };
}

/** the hero-petal finish: cupped shading, base occlusion, veins, velvet grain, rolled edge */
function drawDetail(
  g: CanvasRenderingContext2D,
  path: Path2D,
  left: [number, number, number][],
  right: [number, number, number][],
  b0: [number, number, number],
  b1: [number, number, number],
  base: RGB,
  tip: RGB,
  front: boolean,
  light: number,
  R: number,
  W: number,
  S: number,
  li: number,
  i: number,
) {
  const mk = Math.round(S * 0.55);
  const L0 = left[mk];
  const R0 = right[mk];
  g.save();
  g.clip(path);
  // shadows and rims take the petal's own colour (a dark crimson for a red rose,
  // a soft rose-grey for a white one): pale flowers get lighter shadows, or
  // white petals turn dirty grey
  const lum = (0.3 * base[0] + 0.59 * base[1] + 0.11 * base[2]) / 255;
  const k = lum > 0.72 ? 0.45 : lum > 0.55 ? 0.7 : 1;
  const dark = shade(mix(base, tip, 0.3), lum > 0.72 ? 0.55 : 0.18);
  const rim = shade(tip, 1.35);
  // across the width: a cupped petal is deep in the middle and catches light on its rims
  const wg = g.createLinearGradient(L0[0], L0[1], R0[0], R0[1]);
  if (front) {
    wg.addColorStop(0, css(rim, 0.18));
    wg.addColorStop(0.22, css(rim, 0));
    wg.addColorStop(0.5, css(dark, 0.34 * k));
    wg.addColorStop(0.78, css(rim, 0));
    wg.addColorStop(1, css(rim, 0.14));
  } else {
    // the outside bulges toward us: lit across the middle, falling off at the sides
    wg.addColorStop(0, css(dark, 0.38 * k));
    wg.addColorStop(0.45, css(rim, 0.1));
    wg.addColorStop(1, css(dark, 0.42 * k));
  }
  g.fillStyle = wg;
  g.fill(path);
  // ambient occlusion where the petal tucks into the flower
  const ox = b0[0] + (b1[0] - b0[0]) * 0.55;
  const oy = b0[1] + (b1[1] - b0[1]) * 0.55;
  const ag = g.createLinearGradient(b0[0], b0[1], ox, oy);
  const deep = shade(base, lum > 0.72 ? 0.4 : 0.1);
  ag.addColorStop(0, css(deep, 0.75 * k));
  ag.addColorStop(0.5, css(deep, 0.3 * k));
  ag.addColorStop(1, css(deep, 0));
  g.fillStyle = ag;
  g.fill(path);
  // fine veins fanning from the base toward the upper edge
  g.strokeStyle = css(shade(base, 0.45), 0.13);
  g.lineWidth = Math.max(0.4, R * 0.0045);
  g.beginPath();
  const nv = 7;
  for (let v = 1; v < nv; v++) {
    const f = v / nv;
    const sway = (hash(li, i, v) - 0.5) * 0.06;
    for (let k = 0; k <= Math.round(S * 0.86); k++) {
      const t = k / S;
      // veins start bundled at the base and spread toward the edge
      const ff = 0.5 + (f - 0.5) * Math.min(1, 0.25 + t * 1.1) + sway * t;
      const a = left[k];
      const b = right[k];
      const x = a[0] + (b[0] - a[0]) * ff;
      const y = a[1] + (b[1] - a[1]) * ff;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
  g.stroke();
  // velvet grain
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = 0.5;
  const pat = g.createPattern(grain(), 'repeat');
  if (pat) {
    const sc = Math.max(0.2, (R * W) / 140);
    pat.setTransform(new DOMMatrix().rotate((Math.atan2(b1[1] - b0[1], b1[0] - b0[0]) * 180) / Math.PI + 90).scale(sc));
    g.fillStyle = pat;
    g.fill(path);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.restore();
  // the rolled upper lip: a thin bright edge where the petal turns over and catches light
  const lip = new Path2D();
  const k0 = Math.round(S * 0.5);
  lip.moveTo(left[k0][0], left[k0][1]);
  for (let k = k0 + 1; k <= S; k++) lip.lineTo(left[k][0], left[k][1]);
  const tx = (left[S][0] + right[S][0]) / 2;
  const ty = (left[S][1] + right[S][1]) / 2;
  lip.quadraticCurveTo(left[S][0], left[S][1], tx, ty);
  lip.quadraticCurveTo(right[S][0], right[S][1], right[S][0], right[S][1]);
  for (let k = S - 1; k >= k0; k--) lip.lineTo(right[k][0], right[k][1]);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = css(shade(base, 0.35), 0.55);
  g.lineWidth = Math.max(0.6, R * 0.012);
  g.stroke(path);
  g.strokeStyle = css(shade(mix(tip, [255, 90, 110], 0.3), light * 1.2), front ? 0.55 : 0.4);
  g.lineWidth = Math.max(0.7, R * 0.016);
  g.stroke(lip);
}

function buildCenter(species: FlowerSpecies, R: number, pose: FlowerPose, proj: (v: V3) => [number, number, number]): DrawItem {
  const c1 = hex(species.centerColor ?? '#f2c94c');
  const c2 = hex(species.centerColor2 ?? '#c9a227');
  const b = pose.bloom;
  switch (species.center) {
    case 'disk': {
      return {
        depth: proj([0, 0.06, 0])[2] + 0.06,
        draw: (g) => {
          const rad = 0.36 * (0.75 + 0.25 * b);
          const ring: [number, number][] = [];
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            const p = proj([Math.cos(a) * rad, 0.06, Math.sin(a) * rad]);
            ring.push([p[0], p[1]]);
          }
          const cc = proj([0, 0.1, 0]);
          const grd = g.createRadialGradient(cc[0], cc[1], 0, cc[0], cc[1], rad * R);
          grd.addColorStop(0, css(shade(c1, 0.6)));
          grd.addColorStop(0.7, css(c1));
          grd.addColorStop(1, css(c2));
          g.fillStyle = grd;
          g.beginPath();
          ring.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          g.fill();
          // phyllotaxis seeds
          const N = 150;
          for (let i = 1; i < N; i++) {
            const r = rad * 0.95 * Math.sqrt(i / N);
            const a = i * 2.39996 + pose.spin;
            const p = proj([Math.cos(a) * r, 0.065 + (1 - r / rad) * 0.04, Math.sin(a) * r]);
            g.fillStyle = css(i % 3 ? shade(c2, 1.1) : shade(c1, 0.5), 0.9);
            g.beginPath();
            g.arc(p[0], p[1], Math.max(0.6, R * 0.012 * (0.6 + r / rad)), 0, Math.PI * 2);
            g.fill();
          }
          // golden pollen ring
          g.strokeStyle = css([243, 201, 105], 0.55);
          g.lineWidth = R * 0.02;
          g.beginPath();
          ring.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          g.stroke();
        },
      };
    }
    case 'stamens': {
      return {
        depth: 2,
        draw: (g) => {
          if (b < 0.25) return;
          const a = Math.min((b - 0.25) / 0.4, 1);
          g.globalAlpha *= a;
          const base = proj([0, 0.05, 0]);
          for (let i = 0; i < 7; i++) {
            const pistil = i === 6;
            const az = (i / 6) * Math.PI * 2 + pose.spin + 0.3;
            const el = pistil ? 0.15 : 0.55;
            const len = (pistil ? 0.62 : 0.58) * a;
            const end = proj([Math.cos(az) * Math.sin(el) * len, Math.cos(el) * len + 0.05, Math.sin(az) * Math.sin(el) * len]);
            const midp = proj([Math.cos(az) * Math.sin(el) * len * 0.4, Math.cos(el) * len * 0.62 + 0.05, Math.sin(az) * Math.sin(el) * len * 0.4]);
            g.strokeStyle = css(pistil ? shade(c1, 0.85) : c1, 0.95);
            g.lineWidth = Math.max(0.8, R * (pistil ? 0.022 : 0.014));
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(base[0], base[1]);
            g.quadraticCurveTo(midp[0], midp[1], end[0], end[1]);
            g.stroke();
            g.fillStyle = css(pistil ? shade(c1, 1.2) : c2);
            g.beginPath();
            if (pistil) g.arc(end[0], end[1], R * 0.035, 0, Math.PI * 2);
            else g.ellipse(end[0], end[1], R * 0.05, R * 0.022, az, 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        },
      };
    }
    case 'pod': {
      return {
        depth: proj([0, 0.15, 0])[2] + 0.05,
        draw: (g) => {
          if (b < 0.2) return;
          g.globalAlpha *= Math.min((b - 0.2) / 0.3, 1);
          const rad = 0.2;
          // stamens ring
          for (let i = 0; i < 28; i++) {
            const az = (i / 28) * Math.PI * 2 + pose.spin;
            const p0 = proj([Math.cos(az) * rad, 0.1, Math.sin(az) * rad]);
            const p1 = proj([Math.cos(az) * rad * 1.5, 0.22 * (0.4 + 0.6 * b), Math.sin(az) * rad * 1.5]);
            g.strokeStyle = css(shade(c1, 1.1), 0.9);
            g.lineWidth = Math.max(0.6, R * 0.01);
            g.beginPath();
            g.moveTo(p0[0], p0[1]);
            g.lineTo(p1[0], p1[1]);
            g.stroke();
          }
          const top: [number, number][] = [];
          for (let i = 0; i < 32; i++) {
            const a = (i / 32) * Math.PI * 2;
            const p = proj([Math.cos(a) * rad, 0.2, Math.sin(a) * rad]);
            top.push([p[0], p[1]]);
          }
          const cc = proj([0, 0.2, 0]);
          const grd = g.createRadialGradient(cc[0], cc[1], 0, cc[0], cc[1], rad * R * 1.2);
          grd.addColorStop(0, css(shade(c1, 1.15)));
          grd.addColorStop(1, css(c2));
          g.fillStyle = grd;
          g.beginPath();
          top.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          g.fill();
          g.fillStyle = css(shade(c2, 0.6), 0.7);
          for (let i = 0; i < 9; i++) {
            const r = i === 0 ? 0 : rad * 0.6;
            const a = (i / 8) * Math.PI * 2 + pose.spin;
            const p = proj([Math.cos(a) * r, 0.205, Math.sin(a) * r]);
            g.beginPath();
            g.arc(p[0], p[1], R * 0.022, 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        },
      };
    }
    case 'peony':
    case 'tulip':
    case 'orchid':
    default: {
      return {
        depth: proj([0, 0.1, 0])[2] + (species.center === 'orchid' ? 1 : -0.02),
        draw: (g) => {
          const p = proj([0, 0.1, 0.05]);
          const rr = R * (species.center === 'orchid' ? 0.09 : 0.12) * (0.5 + 0.5 * b);
          const grd = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr);
          grd.addColorStop(0, css(shade(c1, 1.2)));
          grd.addColorStop(1, css(c2 ?? c1, 0.9));
          g.fillStyle = grd;
          g.beginPath();
          g.arc(p[0], p[1], rr, 0, Math.PI * 2);
          g.fill();
          if (species.center === 'peony' || species.center === 'tulip') {
            g.fillStyle = css(species.center === 'tulip' ? c2 : shade(c1, 1.2));
            for (let i = 0; i < 10; i++) {
              const a = i * 2.4;
              g.beginPath();
              g.arc(p[0] + Math.cos(a) * rr * 0.6, p[1] + Math.sin(a) * rr * 0.4, R * 0.018, 0, Math.PI * 2);
              g.fill();
            }
          }
        },
      };
    }
  }
}

function drawStem(g: CanvasRenderingContext2D, R: number, pose: FlowerPose) {
  const sway = Math.sin(pose.time * 1.1) * 0.06;
  g.save();
  g.lineCap = 'round';
  const grd = g.createLinearGradient(0, 0, 0, R * 1.3);
  grd.addColorStop(0, '#5aa35f');
  grd.addColorStop(1, 'rgba(47,110,58,0)');
  g.strokeStyle = grd;
  g.lineWidth = R * 0.09;
  g.beginPath();
  g.moveTo(0, R * 0.05);
  g.quadraticCurveTo(R * (0.12 + sway), R * 0.6, R * (-0.05 + sway), R * 1.3);
  g.stroke();
  // leaf
  g.translate(R * (0.07 + sway * 0.5), R * 0.6);
  g.rotate(-0.9 + sway);
  const leaf = new Path2D();
  leaf.moveTo(0, 0);
  leaf.quadraticCurveTo(R * 0.25, -R * 0.15, R * 0.5, 0);
  leaf.quadraticCurveTo(R * 0.25, R * 0.12, 0, 0);
  const lg = g.createLinearGradient(0, -R * 0.1, 0, R * 0.1);
  lg.addColorStop(0, '#8fd08f');
  lg.addColorStop(1, '#2f6e3a');
  g.fillStyle = lg;
  g.fill(leaf);
  g.restore();
}

function drawLavender(g: CanvasRenderingContext2D, R: number, pose: FlowerPose) {
  const b = pose.bloom;
  const stalks = 9;
  const purple = hex('#7b4fd6');
  const light: RGB = hex('#cdb4ff');
  const spread = 0.12 + 0.12 * b;
  // stems first
  for (let s = 0; s < stalks; s++) {
    const k = s - (stalks - 1) / 2;
    const ang = k * spread + Math.sin(pose.time * 1.2 + s) * 0.02;
    const len = R * (1.9 - Math.abs(k) * 0.08);
    const baseY = R * 1.05;
    const tx = Math.sin(ang) * len;
    const ty = baseY - Math.cos(ang) * len;
    g.strokeStyle = css(hex('#5c8f5a'));
    g.lineWidth = Math.max(1, R * 0.025);
    g.beginPath();
    g.moveTo(0, baseY);
    g.quadraticCurveTo(tx * 0.4, baseY - len * 0.5, tx, ty);
    g.stroke();
    // bud whorls along the top 45%
    const whorls = 9;
    for (let w = 0; w < whorls; w++) {
      const u = 0.55 + (w / whorls) * 0.45;
      const x = tx * (u * u * 0.6 + u * 0.4);
      const y = baseY - len * u;
      const sz = R * 0.055 * (0.55 + 0.45 * b) * (1 - (w / whorls) * 0.45);
      for (const side of [-1, 0, 1]) {
        const bx = x + side * sz * 0.9;
        const by = y + Math.abs(side) * sz * 0.3;
        const col = mix(purple, light, (w / whorls) * 0.6 + 0.2 * b);
        const grd = g.createRadialGradient(bx - sz * 0.3, by - sz * 0.3, 0, bx, by, sz);
        grd.addColorStop(0, css(shade(col, 1.25)));
        grd.addColorStop(1, css(shade(col, 0.7)));
        g.fillStyle = grd;
        g.beginPath();
        g.ellipse(bx, by, sz * 0.62, sz, side * 0.35 + ang, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // satin ribbon bow
  const y = R * 0.95;
  g.fillStyle = '#e9d8ff';
  g.strokeStyle = 'rgba(243,201,105,0.9)';
  g.lineWidth = Math.max(1, R * 0.015);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(s * R * 0.35, y - R * 0.25, s * R * 0.45, y + R * 0.15, 0, y);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0, y);
    g.quadraticCurveTo(s * R * 0.12, y + R * 0.3, s * R * 0.22, y + R * 0.5);
    g.stroke();
  }
  g.fillStyle = '#f3c969';
  g.beginPath();
  g.arc(0, y, R * 0.05, 0, Math.PI * 2);
  g.fill();
}
