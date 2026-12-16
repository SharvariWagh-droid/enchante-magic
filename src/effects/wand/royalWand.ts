import { radialGlow } from '../draw';
import { starSprite } from '../sprites';
import type { Vec2 } from '../../core/math';

/**
 * The royal wand: an engraved gold artifact with an amethyst pommel, a violet
 * enamel grip, a floral filigree guard, gem bands along a tapering engraved
 * shaft and a lily-calyx setting holding a faceted amethyst crystal.
 *
 * The static body is painted once into an offscreen sprite (it is fairly
 * expensive: hundreds of engraved strokes); every frame only blits it and
 * draws the living parts (tip energy, glints).
 *
 * Wand space: the wand points along +x, the grip (where the hand holds it)
 * is at x = 0, the butt at x = BUTT·L and the crystal's point at x = TIP·L.
 */
export const BUTT = -0.27;
export const TIP = 0.86;
/** where the crystal glows (fraction of L) */
export const CRYSTAL = 0.81;

/** sprite resolution: pixels per wand length */
const SL = 900;
const PAD = 0.1;
const HALF_H = 0.085;

let cached: { canvas: HTMLCanvasElement; ox: number; oy: number } | null = null;

const GOLD_STOPS: [number, string][] = [
  [0, '#5a3608'],
  [0.18, '#b07a1c'],
  [0.36, '#fff3c4'],
  [0.5, '#f3c969'],
  [0.72, '#c08a26'],
  [1, '#4a2c06'],
];

function gold(g: CanvasRenderingContext2D, half: number) {
  const gr = g.createLinearGradient(0, -half, 0, half);
  for (const [o, c] of GOLD_STOPS) gr.addColorStop(o, c);
  return gr;
}

/** faceted gem: a polygon split into triangles from a light point */
function facetGem(g: CanvasRenderingContext2D, pts: [number, number][], light: [number, number], dark: string, mid: string, hi: string) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    // facets facing the upper-left are lit
    const nx = (a[1] + b[1]) / 2 - light[1];
    const ny = -((a[0] + b[0]) / 2 - light[0]);
    const lit = (nx * -0.6 + ny * -0.8) / (Math.hypot(nx, ny) || 1);
    g.fillStyle = lit > 0.35 ? hi : lit > -0.2 ? mid : dark;
    g.beginPath();
    g.moveTo(light[0], light[1]);
    g.lineTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.closePath();
    g.fill();
  }
  g.strokeStyle = 'rgba(255,235,255,0.35)';
  g.lineWidth = 0.6;
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
  g.stroke();
}

function roundGem(g: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string) {
  g.fillStyle = gold(g, r * 1.5);
  g.beginPath();
  g.arc(x, y, r * 1.45, 0, Math.PI * 2);
  g.fill();
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.25, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.38, r * 0.22, 0, Math.PI * 2);
  g.fill();
}

/** a tiny engraved leaf (two arcs) */
function leaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.38, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.38, 0, 0);
  g.fill();
  g.stroke();
  g.restore();
}

/** a filigree scroll: a curl ending in a spiral */
function scroll(g: CanvasRenderingContext2D, x: number, y: number, s: number, dir: 1 | -1, flip: 1 | -1) {
  g.beginPath();
  g.moveTo(x, y);
  g.bezierCurveTo(x + s * 0.2 * dir, y + s * 0.9 * flip, x + s * 1.1 * dir, y + s * 1.0 * flip, x + s * 0.95 * dir, y + s * 0.45 * flip);
  // spiral end
  const cx = x + s * 0.72 * dir;
  const cy = y + s * 0.5 * flip;
  for (let a = 0; a < Math.PI * 2.6; a += 0.25) {
    const r = s * 0.23 * (1 - a / (Math.PI * 3));
    g.lineTo(cx + Math.cos(a) * r * dir, cy + Math.sin(a) * r * flip);
  }
  g.stroke();
}

function paint(): { canvas: HTMLCanvasElement; ox: number; oy: number } {
  const L = SL;
  const W = Math.ceil((TIP - BUTT + 2 * PAD * 0.5) * L);
  const H = Math.ceil(HALF_H * 2 * L);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const ox = Math.round((-BUTT + PAD * 0.5) * L);
  const oy = Math.round(H / 2);
  g.translate(ox, oy);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // ---------------------------------------------------------------- shaft
  const s0 = 0.1 * L;
  const s1 = 0.74 * L;
  const w0 = 0.021 * L;
  const w1 = 0.0095 * L;
  const shaft = new Path2D();
  shaft.moveTo(s0, -w0);
  shaft.bezierCurveTo(s0 + (s1 - s0) * 0.4, -w0 * 0.9, s0 + (s1 - s0) * 0.75, -w1 * 1.1, s1, -w1);
  shaft.lineTo(s1, w1);
  shaft.bezierCurveTo(s0 + (s1 - s0) * 0.75, w1 * 1.1, s0 + (s1 - s0) * 0.4, w0 * 0.9, s0, w0);
  shaft.closePath();
  g.fillStyle = gold(g, w0);
  g.fill(shaft);
  // engraved vines spiralling down the shaft
  g.save();
  g.clip(shaft);
  g.strokeStyle = 'rgba(70,38,4,0.75)';
  g.fillStyle = 'rgba(255,240,190,0.55)';
  g.lineWidth = 1.1;
  const halfAt = (x: number) => w0 + (w1 - w0) * ((x - s0) / (s1 - s0));
  for (const phase of [0, Math.PI]) {
    g.beginPath();
    for (let x = s0; x <= s1; x += 2) {
      const hw = halfAt(x);
      const y = Math.sin(x * 0.045 + phase) * hw * 0.75;
      if (x === s0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    // leaves on the vine
    g.lineWidth = 0.7;
    for (let x = s0 + 14; x < s1 - 10; x += 22) {
      const hw = halfAt(x);
      const y = Math.sin(x * 0.045 + phase) * hw * 0.75;
      const up = Math.cos(x * 0.045 + phase) > 0 ? -1 : 1;
      leaf(g, x, y, hw * 0.75, up * 0.9 + 0.3);
    }
    g.lineWidth = 1.1;
  }
  // fine longitudinal highlight
  g.strokeStyle = 'rgba(255,250,225,0.8)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(s0, -w0 * 0.42);
  g.bezierCurveTo(s0 + (s1 - s0) * 0.4, -w0 * 0.4, s0 + (s1 - s0) * 0.75, -w1 * 0.45, s1, -w1 * 0.4);
  g.stroke();
  g.restore();
  g.strokeStyle = 'rgba(60,32,4,0.7)';
  g.lineWidth = 1;
  g.stroke(shaft);

  // gem bands along the shaft
  for (const [x, gemC, gemD] of [
    [0.3, '#e7b6ff', '#5b1f8f'],
    [0.5, '#ffc2dc', '#8a1d4f'],
    [0.66, '#e7b6ff', '#5b1f8f'],
  ] as [number, string, string][]) {
    const bx = x * L;
    const hw = halfAt(bx) * 1.35;
    g.fillStyle = gold(g, hw);
    g.beginPath();
    g.ellipse(bx, 0, hw * 0.55, hw, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(60,32,4,0.6)';
    g.stroke();
    for (const dx of [-hw * 0.75, hw * 0.75]) {
      g.fillStyle = gold(g, hw * 1.05);
      g.fillRect(bx + dx - 1.6, -hw * 1.02, 3.2, hw * 2.04);
    }
    roundGem(g, bx, 0, hw * 0.42, gemC, gemD);
  }

  // ------------------------------------------------------------- handle
  const h0 = BUTT * L + 0.055 * L;
  const h1 = 0.06 * L;
  const hw0 = 0.026 * L;
  const handle = new Path2D();
  handle.moveTo(h0, -hw0 * 0.85);
  handle.bezierCurveTo(h0 + (h1 - h0) * 0.3, -hw0 * 1.12, h0 + (h1 - h0) * 0.7, -hw0 * 0.92, h1, -hw0 * 1.02);
  handle.lineTo(h1, hw0 * 1.02);
  handle.bezierCurveTo(h0 + (h1 - h0) * 0.7, hw0 * 0.92, h0 + (h1 - h0) * 0.3, hw0 * 1.12, h0, hw0 * 0.85);
  handle.closePath();
  // violet enamel grip
  const en = g.createLinearGradient(0, -hw0, 0, hw0);
  en.addColorStop(0, '#2a0f4a');
  en.addColorStop(0.3, '#b48be8');
  en.addColorStop(0.5, '#7a4cc2');
  en.addColorStop(1, '#1d0836');
  g.fillStyle = en;
  g.fill(handle);
  g.save();
  g.clip(handle);
  // gold spiral wire wrapped around the grip
  g.strokeStyle = gold(g, hw0);
  g.lineWidth = 3.2;
  for (let x = h0 - 20; x < h1 + 20; x += 16) {
    g.beginPath();
    g.moveTo(x, -hw0 * 1.2);
    g.quadraticCurveTo(x + 8, 0, x + 16, hw0 * 1.2);
    g.stroke();
  }
  // engraved leaves on the enamel
  g.fillStyle = 'rgba(243,201,105,0.55)';
  g.strokeStyle = 'rgba(255,236,180,0.5)';
  g.lineWidth = 0.6;
  for (let x = h0 + 12; x < h1 - 6; x += 16) leaf(g, x, 0, hw0 * 0.55, -0.6);
  g.restore();
  g.strokeStyle = 'rgba(40,16,60,0.8)';
  g.lineWidth = 1;
  g.stroke(handle);
  // gold collars at each end of the grip
  for (const x of [h0, h1]) {
    g.fillStyle = gold(g, hw0 * 1.2);
    g.beginPath();
    g.roundRect(x - 0.012 * L, -hw0 * 1.18, 0.024 * L, hw0 * 2.36, 3);
    g.fill();
    g.strokeStyle = 'rgba(60,32,4,0.6)';
    g.stroke();
    g.strokeStyle = 'rgba(70,38,4,0.7)';
    g.lineWidth = 0.8;
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.moveTo(x + k * 3.6, -hw0 * 1.1);
      g.lineTo(x + k * 3.6, hw0 * 1.1);
      g.stroke();
    }
  }

  // ------------------------------------------------- floral filigree guard
  const gx = 0.085 * L;
  g.strokeStyle = gold(g, 0.07 * L);
  g.lineWidth = 3.4;
  for (const flip of [1, -1] as const) {
    scroll(g, gx, flip * w0 * 0.8, 0.05 * L, -1, flip);
    scroll(g, gx, flip * w0 * 0.8, 0.045 * L, 1, flip);
  }
  // little gold leaves between the scrolls
  g.fillStyle = gold(g, 0.06 * L);
  g.strokeStyle = 'rgba(70,38,4,0.7)';
  g.lineWidth = 0.8;
  for (const flip of [1, -1]) {
    leaf(g, gx, flip * w0, 0.05 * L, flip * (Math.PI / 2 + 0.05));
    leaf(g, gx + 4, flip * w0 * 0.9, 0.035 * L, flip * (Math.PI / 2 - 0.6));
    leaf(g, gx - 4, flip * w0 * 0.9, 0.035 * L, flip * (Math.PI / 2 + 0.7));
  }
  // rose-quartz heart of the guard
  roundGem(g, gx, 0, 0.017 * L, '#ffd1e6', '#b02a68');

  // ------------------------------------------------------------- pommel
  const px = BUTT * L + 0.03 * L;
  const pr = 0.032 * L;
  // gold prongs
  g.fillStyle = gold(g, pr * 1.3);
  g.beginPath();
  g.moveTo(h0 + 4, -hw0 * 0.9);
  g.quadraticCurveTo(px + pr * 0.2, -pr * 1.45, px - pr * 0.6, -pr * 0.95);
  g.lineTo(px - pr * 0.4, -pr * 0.65);
  g.quadraticCurveTo(px + pr * 0.3, -pr * 0.9, h0 + 4, -hw0 * 0.4);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(h0 + 4, hw0 * 0.9);
  g.quadraticCurveTo(px + pr * 0.2, pr * 1.45, px - pr * 0.6, pr * 0.95);
  g.lineTo(px - pr * 0.4, pr * 0.65);
  g.quadraticCurveTo(px + pr * 0.3, pr * 0.9, h0 + 4, hw0 * 0.4);
  g.closePath();
  g.fill();
  // faceted amethyst (octagon)
  const oct: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    oct.push([px + Math.cos(a) * pr * 1.08, Math.sin(a) * pr]);
  }
  facetGem(g, oct, [px - pr * 0.2, -pr * 0.15], '#3a0d66', '#8e4fd1', '#e5c6ff');
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.arc(px - pr * 0.35, -pr * 0.4, pr * 0.14, 0, Math.PI * 2);
  g.fill();
  // finial
  g.fillStyle = gold(g, pr * 0.4);
  g.beginPath();
  g.arc(BUTT * L - 0.006 * L, 0, 0.011 * L, 0, Math.PI * 2);
  g.fill();

  // ------------------------------------------- lily-calyx crystal setting
  const cx0 = 0.725 * L;
  const cl = 0.06 * L;
  // the crystal: an elongated hexagonal point
  const k0 = 0.75 * L;
  const kTip = TIP * L;
  const kw = 0.022 * L;
  const crystal: [number, number][] = [
    [k0, -kw * 0.8],
    [k0 + (kTip - k0) * 0.55, -kw],
    [kTip, 0],
    [k0 + (kTip - k0) * 0.55, kw],
    [k0, kw * 0.8],
  ];
  facetGem(g, crystal, [k0 + (kTip - k0) * 0.45, -kw * 0.15], '#4a137d', '#a066e0', '#f1e0ff');
  // inner fire streak
  const fire = g.createLinearGradient(k0, 0, kTip, 0);
  fire.addColorStop(0, 'rgba(255,255,255,0)');
  fire.addColorStop(0.6, 'rgba(255,240,255,0.65)');
  fire.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.strokeStyle = fire;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(k0 + 4, -kw * 0.25);
  g.lineTo(kTip - 4, 0);
  g.stroke();
  // three gold petals cradling the crystal
  g.fillStyle = gold(g, kw * 1.4);
  g.strokeStyle = 'rgba(60,32,4,0.7)';
  g.lineWidth = 0.8;
  for (const flip of [-1, 1, 0]) {
    g.beginPath();
    if (flip === 0) {
      g.moveTo(cx0, -kw * 0.35);
      g.quadraticCurveTo(cx0 + cl * 0.7, -kw * 0.5, cx0 + cl * 0.95, 0);
      g.quadraticCurveTo(cx0 + cl * 0.7, kw * 0.5, cx0, kw * 0.35);
    } else {
      g.moveTo(cx0, flip * w1 * 0.6);
      g.bezierCurveTo(cx0 + cl * 0.35, flip * kw * 1.25, cx0 + cl * 0.9, flip * kw * 1.3, cx0 + cl * 1.3, flip * kw * 0.72);
      g.quadraticCurveTo(cx0 + cl * 0.7, flip * kw * 0.75, cx0 + cl * 0.15, flip * w1 * 0.2);
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  // tiny pearls on the calyx tips
  g.fillStyle = '#fffaf0';
  for (const flip of [-1, 1]) {
    g.beginPath();
    g.arc(cx0 + cl * 1.3, flip * kw * 0.72, 2.2, 0, Math.PI * 2);
    g.fill();
  }
  // gold collar under the calyx
  g.fillStyle = gold(g, w1 * 1.6);
  g.beginPath();
  g.ellipse(cx0 - 2, 0, 0.007 * L, w1 * 1.55, 0, 0, Math.PI * 2);
  g.fill();

  // bake a soft contact shadow once (shadowBlur per frame is costly)
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const o = out.getContext('2d')!;
  o.shadowColor = 'rgba(20,8,40,0.6)';
  o.shadowBlur = 0.022 * L;
  o.shadowOffsetY = 0.008 * L;
  o.drawImage(c, 0, 0);
  return { canvas: out, ox, oy };
}

export function wandSprite() {
  return (cached ??= paint());
}

/** wand-space point (fraction of L along the axis) → screen */
export function wandPoint(grip: Vec2, angle: number, len: number, k: number): Vec2 {
  return { x: grip.x + Math.cos(angle) * len * k, y: grip.y + Math.sin(angle) * len * k };
}

/**
 * Draw the wand. `reveal` 0..1 materialises it from the grip outward,
 * `power` 0..1 brightens the crystal (casting), `time` in seconds.
 */
export function drawRoyalWand(g: CanvasRenderingContext2D, grip: Vec2, angle: number, len: number, reveal: number, alpha: number, time: number, power = 0) {
  if (alpha <= 0.01 || reveal <= 0) return;
  const sp = wandSprite();
  const s = len / SL;
  const r = Math.min(reveal, 1);
  // materialise from the grip: draw the part of the sprite between the grip and the reveal front, both ways
  const backPx = sp.ox * r;
  const frontPx = (sp.canvas.width - sp.ox) * r;
  g.save();
  g.globalAlpha = alpha;
  g.translate(grip.x, grip.y);
  g.rotate(angle);
  g.drawImage(sp.canvas, sp.ox - backPx, 0, backPx + frontPx, sp.canvas.height, -backPx * s, -sp.oy * s, (backPx + frontPx) * s, sp.canvas.height * s);
  // travelling glint along the gold
  const gx = ((time * 0.45) % 1.6) - 0.3;
  if (gx > BUTT && gx < TIP * r) {
    const grd = g.createLinearGradient((gx - 0.05) * len, 0, (gx + 0.05) * len, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,250,230,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = grd;
    g.fillRect((gx - 0.05) * len, -len * 0.025, len * 0.1, len * 0.05);
    g.globalCompositeOperation = 'source-over';
  }
  // materialising edge
  if (reveal < 1) {
    g.globalCompositeOperation = 'lighter';
    for (const x of [TIP * r, BUTT * r]) radialGlow(g, x * len, 0, len * 0.12, '#fff4d6', 0.9);
    g.globalCompositeOperation = 'source-over';
  }
  g.restore();

  // living energy at the crystal
  if (reveal > 0.85) {
    const tip = wandPoint(grip, angle, len, TIP - 0.012);
    const mid = wandPoint(grip, angle, len, CRYSTAL);
    const pulse = 0.85 + 0.15 * Math.sin(time * 5.3) + 0.35 * power;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // the crystal glows from inside, the point flares
    radialGlow(g, mid.x, mid.y, len * 0.22 * pulse, '#9b6bff', (0.3 + 0.2 * power) * alpha);
    radialGlow(g, mid.x, mid.y, len * 0.05, '#e9d4ff', 0.35 * alpha);
    radialGlow(g, tip.x, tip.y, len * 0.1 * pulse, '#f3c969', (0.3 + 0.3 * power) * alpha);
    radialGlow(g, tip.x, tip.y, len * (0.025 + 0.02 * power) * pulse, '#ffffff', 0.9 * alpha);
    const star = starSprite('#fff4d6');
    const ss = len * (0.08 + 0.08 * power) * pulse;
    g.translate(tip.x, tip.y);
    g.rotate(time * 1.2);
    g.globalAlpha = alpha * 0.9;
    g.drawImage(star, -ss / 2, -ss / 2, ss, ss);
    g.rotate(-time * 2.1 + 0.4);
    g.globalAlpha = alpha * 0.5;
    g.drawImage(star, -ss * 0.35, -ss * 0.35, ss * 0.7, ss * 0.7);
    g.restore();
  }
}
