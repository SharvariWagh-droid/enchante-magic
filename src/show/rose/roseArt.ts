/**
 * The Enchanted Rose's own close-up art: a deep velvet-crimson rose (the
 * ritual's 3D rose with its hero finish turned on), a real stem (tapered,
 * shaded like a cylinder, curved thorns) with true rose leaves (serrated
 * leaflets in threes, veined, waxy), and a velvet petal for the ones that fall.
 */
import { speciesById, type FlowerSpecies } from '../../effects/flowers/species';
import { aoSprite, grain, makeCanvas, seeded } from '../dragon/texture';

let speciesCache: FlowerSpecies | null = null;

/** the red rose, recoloured to a deep velvet 'Black Baccara'-like crimson, seen from the side */
export function roseSpecies(): FlowerSpecies {
  if (speciesCache) return speciesCache;
  const base = speciesById('red-rose');
  const n = base.layers.length;
  speciesCache = {
    ...base,
    tilt: 0.72,
    layers: base.layers.map((l, li) => ({
      ...l,
      // inner petals stay darker (in shadow), the outer ones open into lit crimson
      base: '#2e0107',
      tip: li < 2 ? '#7d0619' : li < n - 1 ? '#b10d29' : '#c8172f',
      back: li < 2 ? '#5a0412' : '#8c0b20',
    })),
  };
  return speciesCache;
}

let petalCache: HTMLCanvasElement | null = null;

/** a single fallen petal: cupped, velvet, dark at its base, a lit rolled edge (128px) */
export function velvetPetal(): HTMLCanvasElement {
  if (petalCache) return petalCache;
  const N = 128;
  const [c, g] = makeCanvas(N, N);
  const shape = new Path2D();
  // a rose petal: narrow at the base, broad, with a shallow notch at the top
  shape.moveTo(64, 118);
  shape.bezierCurveTo(30, 104, 10, 70, 16, 40);
  shape.bezierCurveTo(22, 14, 48, 8, 60, 20);
  shape.quadraticCurveTo(64, 25, 68, 20);
  shape.bezierCurveTo(80, 8, 106, 14, 112, 40);
  shape.bezierCurveTo(118, 70, 98, 104, 64, 118);
  shape.closePath();
  const rg = g.createRadialGradient(64, 112, 4, 64, 60, 70);
  rg.addColorStop(0, '#22000a');
  rg.addColorStop(0.35, '#6a0618');
  rg.addColorStop(0.75, '#a90d28');
  rg.addColorStop(1, '#c61a34');
  g.fillStyle = rg;
  g.fill(shape);
  g.save();
  g.clip(shape);
  // cupped: darker down the middle, rims catch light
  const wg = g.createLinearGradient(14, 0, 114, 0);
  wg.addColorStop(0, 'rgba(255,170,185,0.22)');
  wg.addColorStop(0.25, 'rgba(0,0,0,0)');
  wg.addColorStop(0.5, 'rgba(25,0,6,0.32)');
  wg.addColorStop(0.75, 'rgba(0,0,0,0)');
  wg.addColorStop(1, 'rgba(255,170,185,0.16)');
  g.fillStyle = wg;
  g.fillRect(0, 0, N, N);
  // veins
  g.strokeStyle = 'rgba(30,0,6,0.18)';
  g.lineWidth = 0.8;
  for (let v = -4; v <= 4; v++) {
    g.beginPath();
    g.moveTo(64, 116);
    g.quadraticCurveTo(64 + v * 6, 70, 64 + v * 11, 16);
    g.stroke();
  }
  g.restore();
  grain(g, 0.35);
  g.globalCompositeOperation = 'destination-in';
  g.fill(shape);
  g.globalCompositeOperation = 'source-over';
  // rolled lit edge along the top
  g.strokeStyle = 'rgba(255,120,140,0.55)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(18, 46);
  g.bezierCurveTo(20, 16, 48, 8, 60, 20);
  g.quadraticCurveTo(64, 25, 68, 20);
  g.bezierCurveTo(80, 8, 108, 16, 110, 46);
  g.stroke();
  g.strokeStyle = 'rgba(20,0,4,0.5)';
  g.lineWidth = 1;
  g.stroke(shape);
  petalCache = c;
  return c;
}

const leafCache = new Map<string, HTMLCanvasElement>();

/** one serrated rose leaflet, pointing right, with midrib and side veins (cached per variant) */
function leaflet(variant: number): HTMLCanvasElement {
  const key = String(variant);
  const hit = leafCache.get(key);
  if (hit) return hit;
  const W = 160;
  const H = 96;
  const [c, g] = makeCanvas(W, H);
  const rnd = seeded(40 + variant);
  const cy = H / 2;
  const len = W - 16;
  const hw = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * 36 * (1 - 0.15 * t);
  const p = new Path2D();
  p.moveTo(8, cy);
  const teeth = 15;
  // upper edge with saw teeth pointing toward the tip
  for (let k = 1; k <= teeth * 2; k++) {
    const t = k / (teeth * 2);
    const tooth = k % 2 === 1 && t > 0.1 && t < 0.95 ? 3.2 + rnd() * 1.5 : 0;
    p.lineTo(8 + t * len, cy - hw(t) - tooth);
  }
  p.lineTo(8 + len + 4, cy);
  for (let k = teeth * 2; k >= 1; k--) {
    const t = k / (teeth * 2);
    const tooth = k % 2 === 1 && t > 0.1 && t < 0.95 ? 3.2 + rnd() * 1.5 : 0;
    p.lineTo(8 + t * len, cy + hw(t) + tooth);
  }
  p.closePath();
  const lg = g.createLinearGradient(0, cy - 40, 0, cy + 40);
  lg.addColorStop(0, '#3f7d3a');
  lg.addColorStop(0.48, '#24552a');
  lg.addColorStop(0.52, '#1a4421');
  lg.addColorStop(1, '#0f2c15');
  g.fillStyle = lg;
  g.fill(p);
  g.save();
  g.clip(p);
  // a reddish young-leaf blush on the edges (real rose leaves have it)
  const eg = g.createRadialGradient(W / 2, cy, 10, W / 2, cy, W * 0.55);
  eg.addColorStop(0.6, 'rgba(90,20,20,0)');
  eg.addColorStop(1, 'rgba(90,20,20,0.35)');
  g.fillStyle = eg;
  g.fillRect(0, 0, W, H);
  // veins: pale midrib, side veins sweeping toward the tip
  g.strokeStyle = 'rgba(190,230,170,0.45)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(8, cy);
  g.lineTo(8 + len, cy);
  g.stroke();
  g.lineWidth = 0.8;
  g.strokeStyle = 'rgba(170,215,150,0.28)';
  for (let k = 1; k < 9; k++) {
    const x = 8 + (k / 9) * len * 0.92;
    const t = k / 9;
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(x, cy);
      g.quadraticCurveTo(x + 10, cy + sd * hw(t) * 0.5, x + 18, cy + sd * hw(Math.min(1, t + 0.1)) * 0.85);
      g.stroke();
    }
  }
  // a waxy sheen across the upper half
  const sg = g.createLinearGradient(0, cy - 34, 0, cy);
  sg.addColorStop(0, 'rgba(230,255,220,0.0)');
  sg.addColorStop(0.5, 'rgba(230,255,220,0.16)');
  sg.addColorStop(1, 'rgba(230,255,220,0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, W, cy);
  g.restore();
  grain(g, 0.3);
  g.globalCompositeOperation = 'destination-in';
  g.fill(p);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(8,28,10,0.6)';
  g.lineWidth = 1;
  g.stroke(p);
  leafCache.set(key, c);
  return c;
}

/** a rose leaf: three leaflets on a stalk (terminal + a pair), drawn from the stem outward */
function drawLeaf(g: CanvasRenderingContext2D, x: number, y: number, ang: number, size: number, flip: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(1, flip);
  // petiole
  g.strokeStyle = '#1d4a22';
  g.lineWidth = size * 0.035;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(size * 0.3, -size * 0.04, size * 0.62, 0);
  g.stroke();
  const lw = size * 0.55;
  const lh = lw * 0.6;
  // the pair first (behind), then the terminal leaflet
  for (const [px, rot, s, v] of [
    [size * 0.3, -0.85, 0.78, 1],
    [size * 0.3, 0.85, 0.74, 2],
    [size * 0.58, -0.08, 1, 0],
  ] as const) {
    g.save();
    g.translate(px, 0);
    g.rotate(rot);
    g.drawImage(leaflet(v), 0, (-lh * s) / 2, lw * s, lh * s);
    g.restore();
  }
  g.restore();
}

/** stem from the plinth (y = 0) up to the rose at `top`, with thorns and two leaves */
export function drawRealStem(g: CanvasRenderingContext2D, R: number, top: number, sway: number) {
  const P0 = { x: 0, y: -R * 0.04 };
  const C1 = { x: R * 0.12 + sway, y: -R * 0.5 };
  const C2 = { x: -R * 0.1 + sway, y: top + R * 0.5 };
  const P3 = { x: 0, y: top };
  const at = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * u * P0.x + 3 * u * u * t * C1.x + 3 * u * t * t * C2.x + t * t * t * P3.x,
      y: u * u * u * P0.y + 3 * u * u * t * C1.y + 3 * u * t * t * C2.y + t * t * t * P3.y,
    };
  };
  // a cylinder: dark body, then a lit stripe on the left (the light comes from upper left), tapered
  const steps = 24;
  const pass = (color: string, wMul: number, dx: number) => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    for (let k = 0; k < steps; k++) {
      const a = at(k / steps);
      const b = at((k + 1) / steps);
      g.lineWidth = R * 0.068 * wMul * (1 - 0.35 * (k / steps));
      g.beginPath();
      g.moveTo(a.x + dx, a.y);
      g.lineTo(b.x + dx, b.y);
      g.stroke();
    }
  };
  g.save();
  pass('#0c2410', 1, 0);
  pass('#1f5326', 0.72, -R * 0.006);
  pass('#3f8443', 0.3, -R * 0.016);
  pass('rgba(200,255,190,0.35)', 0.08, -R * 0.02);
  // thorns: curved, broad-based, reddish brown fading to a pale sharp tip
  for (const [t, sd] of [
    [0.16, 1],
    [0.33, -1],
    [0.5, 1],
    [0.7, -1],
    [0.84, 1],
  ] as const) {
    const p = at(t);
    const tw = R * 0.075;
    g.save();
    g.translate(p.x + sd * R * 0.022, p.y);
    g.scale(sd, 1);
    const tg = g.createLinearGradient(0, 0, tw, -tw * 0.8);
    tg.addColorStop(0, '#4a2a12');
    tg.addColorStop(0.6, '#7a3a1c');
    tg.addColorStop(1, '#d9b08a');
    g.fillStyle = tg;
    g.beginPath();
    g.moveTo(-R * 0.005, R * 0.035);
    g.quadraticCurveTo(tw * 0.4, -tw * 0.05, tw, -tw * 0.75);
    g.quadraticCurveTo(tw * 0.25, -tw * 0.45, -R * 0.005, -R * 0.045);
    g.closePath();
    g.fill();
    g.restore();
  }
  // leaves
  const l1 = at(0.42);
  const l2 = at(0.66);
  drawLeaf(g, l1.x + R * 0.02, l1.y, -0.45, R * 0.62, 1);
  drawLeaf(g, l2.x - R * 0.02, l2.y, Math.PI + 0.5, R * 0.55, -1);
  // a soft occlusion where the stem enters the plinth
  g.globalAlpha = 0.5;
  g.drawImage(aoSprite(), -R * 0.2, -R * 0.06, R * 0.4, R * 0.12);
  g.restore();
}
