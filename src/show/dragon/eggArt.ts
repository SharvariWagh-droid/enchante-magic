/**
 * The dragon egg, painted once per kind into offscreen canvases (a few tens
 * of milliseconds, the first time that kind of egg appears):
 *
 * - `egg`: the whole egg: hundreds of overlapping shaded scales laid over the
 *   curved shell, engraved swirling patterns, volume lighting, rim light, grain;
 * - `glow`: the same patterns as light, drawn additively and pulsing with the
 *   heartbeat inside;
 * - `cap` / `cup`: the egg cut along its hatching line, each with the pale
 *   inner edge of a real shell, so the top can fly off;
 * - `inner`: the dark inside of the open shell;
 * - `cracks`: jagged crack lines, in three stages, ending on the hatching line.
 *
 * Coordinates: an egg is EGG_W × EGG_H sprite units, centre (CX, CY).
 */
import { css, hex, mix, shade } from '../../effects/color';
import type { Vec2 } from '../../core/math';
import { TAU, grain, hexA, lightVolume, makeCanvas, paintScales, seeded } from './texture';
import type { DragonVariant } from './variants';

export const EGG_W = 320;
export const EGG_H = 400;
export const CX = 160;
export const CY = 200;
const RY = 190;
/** the hatching line, as a height on the egg (−1 top … 1 bottom) */
const CUT = -0.18;
export const CUT_Y = CY + CUT * RY;

/** half the width of the egg at height yn (−1 top … 1 bottom): narrower at the top, like a real egg */
export function halfWidth(yn: number) {
  return 140 * Math.sqrt(Math.max(0, 1 - yn * yn)) * (1 + 0.13 * yn);
}

export function eggPath(g: CanvasRenderingContext2D) {
  g.beginPath();
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const yn = -Math.cos(a);
    const x = CX + Math.sign(Math.sin(a)) * halfWidth(yn);
    const y = CY + yn * RY;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

export interface Crack {
  stage: 1 | 2 | 3;
  pts: Vec2[];
}

export interface EggArt {
  egg: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  cap: HTMLCanvasElement;
  cup: HTMLCanvasElement;
  inner: HTMLCanvasElement;
  cut: Vec2[];
  cracks: Crack[];
}

const cache = new Map<string, EggArt>();

export function eggArt(v: DragonVariant): EggArt {
  const hit = cache.get(v.id);
  if (hit) return hit;
  const rnd = seeded(v.id.length * 977 + v.id.charCodeAt(0));
  const patterns = swirls(rnd);

  // ---------------------------------------------------------- the egg
  const [egg, g] = makeCanvas(EGG_W, EGG_H);
  g.save();
  eggPath(g);
  g.clip();
  // an old, dark, dirty shell: its colours pulled down toward the shadow tone
  const shell = { dark: shade(v.dark, 0.6), mid: mix(v.mid, v.dark, 0.55), light: mix(v.light, v.mid, 0.6) };
  g.fillStyle = css(shell.mid);
  g.fillRect(0, 0, EGG_W, EGG_H);
  const cols = 22;
  const rows = 26;
  paintScales(
    g,
    cols,
    rows,
    (u, vv) => {
      const yn = -1 + vv * 2;
      if (Math.abs(yn) > 0.985) return null;
      const hw = halfWidth(yn);
      const a = (u * 2 - 1) * (Math.PI / 2) * 1.02;
      if (Math.abs(a) > Math.PI / 2) return null;
      const lat = Math.sqrt(1 - yn * yn);
      return {
        x: CX + hw * Math.sin(a),
        y: CY + yn * RY,
        w: ((hw * Math.cos(a) * Math.PI) / cols) * 1.3 + 0.8,
        h: ((2 * RY) / rows) * 1.85 * (0.35 + 0.65 * lat),
        f: Math.cos(a) * Math.sqrt(lat),
      };
    },
    shell,
    rnd,
  );
  // the patterns are engraved into the shell
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const p of patterns) {
    strokeLine(g, p.pts, p.w * 6, 'rgba(10,0,10,0.45)');
    strokeLine(g, p.pts.map((q) => ({ x: q.x - 0.8, y: q.y - 1 })), p.w * 2.2, css(mix(v.light, hex(v.glow), 0.5), 0.55));
  }
  dirt(g, rnd);
  g.restore();
  lightVolume(g, { cx: CX, cy: CY + 12, rx: 142, ry: RY, rim: v.glow, rimA: 0.3, depth: 0.95, sheen: 0.18 });
  grain(g, 0.55);

  // ---------------------------------------------------------- its light (drawn additively, pulsing)
  const [glow, gg] = makeCanvas(EGG_W, EGG_H);
  gg.lineCap = 'round';
  gg.lineJoin = 'round';
  for (const p of patterns) {
    strokeLine(gg, p.pts, p.w * 9, hexA(v.glow, 0.18));
    strokeLine(gg, p.pts, p.w * 4, hexA(v.glow, 0.55));
    strokeLine(gg, p.pts, p.w * 1.5, 'rgba(255,250,240,0.9)');
    for (let i = 3; i < p.pts.length; i += 7) {
      const q = p.pts[i];
      const r = gg.createRadialGradient(q.x, q.y, 0, q.x, q.y, p.w * 9);
      r.addColorStop(0, 'rgba(255,255,245,0.9)');
      r.addColorStop(0.3, hexA(v.glow, 0.5));
      r.addColorStop(1, hexA(v.glow, 0));
      gg.fillStyle = r;
      gg.fillRect(q.x - p.w * 9, q.y - p.w * 9, p.w * 18, p.w * 18);
    }
  }
  gg.globalCompositeOperation = 'destination-in';
  eggPath(gg);
  gg.fill();

  // ---------------------------------------------------------- cracks, ending on the hatching line
  const cut: Vec2[] = [];
  const hwc = halfWidth(CUT);
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    cut.push({
      x: CX - hwc - 3 + (hwc * 2 + 6) * t,
      y: CUT_Y + Math.sin(t * Math.PI) * 9 + (i % 2 ? -12 : 10) * (i === 0 || i === N ? 0 : 1) + (rnd() - 0.5) * 5,
    });
  }
  const walk = (from: Vec2, angle: number, steps: number): Vec2[] => {
    const pts = [{ ...from }];
    let a = angle;
    let p = from;
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 1.1;
      const l = 9 + rnd() * 7;
      const q = { x: p.x + Math.cos(a) * l, y: p.y + Math.sin(a) * l };
      const yn = (q.y - CY) / RY;
      if (Math.abs(q.x - CX) > halfWidth(yn) * 0.9) break;
      pts.push(q);
      p = q;
    }
    return pts;
  };
  const cracks: Crack[] = [
    { stage: 1, pts: cut.slice(6, 9) },
    { stage: 1, pts: walk(cut[7], -Math.PI / 2 - 0.3, 5) },
    { stage: 1, pts: walk(cut[8], Math.PI / 2 + 0.2, 4) },
    { stage: 2, pts: cut.slice(3, 7) },
    { stage: 2, pts: cut.slice(8, 11) },
    { stage: 2, pts: walk(cut[4], -Math.PI / 2 + 0.2, 6) },
    { stage: 2, pts: walk(cut[10], Math.PI / 2 - 0.4, 5) },
    { stage: 3, pts: cut.slice(0, 4) },
    { stage: 3, pts: cut.slice(10) },
    { stage: 3, pts: walk(cut[1], -Math.PI / 2 + 0.5, 5) },
    { stage: 3, pts: walk(cut[2], Math.PI / 2, 4) },
    { stage: 3, pts: walk(cut[11], -Math.PI / 2 - 0.4, 5) },
  ];

  // ---------------------------------------------------------- the two halves of the shell
  const half = (top: boolean) => {
    const [c, h] = makeCanvas(EGG_W, EGG_H);
    h.save();
    h.beginPath();
    h.moveTo(cut[0].x - 20, cut[0].y);
    for (const p of cut) h.lineTo(p.x, p.y);
    h.lineTo(cut[cut.length - 1].x + 20, cut[cut.length - 1].y);
    h.lineTo(EGG_W, top ? 0 : EGG_H);
    h.lineTo(0, top ? 0 : EGG_H);
    h.closePath();
    h.clip();
    h.drawImage(egg, 0, 0);
    h.globalCompositeOperation = 'lighter';
    h.globalAlpha = 0.35;
    h.drawImage(glow, 0, 0);
    h.restore();
    // the broken edge: the pale inner layer of a real shell, with a dark seam
    h.save();
    h.beginPath();
    eggPath(h);
    h.clip();
    h.lineJoin = 'round';
    strokeLine(h, cut.map((p) => ({ x: p.x, y: p.y + (top ? -1.5 : 1.5) })), 5, css(mix(v.belly, [255, 255, 255], 0.45)));
    strokeLine(h, cut.map((p) => ({ x: p.x, y: p.y + (top ? -4 : 4) })), 1.4, 'rgba(20,8,14,0.55)');
    h.restore();
    return c;
  };
  const cap = half(true);
  const cup = half(false);

  // the inside of the open shell (seen past the dragon)
  const [inner, ig] = makeCanvas(EGG_W, 80);
  ig.save();
  ig.translate(CX, 40);
  ig.scale(1, 26 / (hwc - 6));
  const ir = ig.createRadialGradient(0, -6, 0, 0, 0, hwc - 6);
  ir.addColorStop(0, css(mix(v.dark, hex(v.glow), 0.45)));
  ir.addColorStop(0.55, css(mix(v.dark, hex(v.glow), 0.12)));
  ir.addColorStop(1, css(v.dark, 1));
  ig.fillStyle = ir;
  ig.beginPath();
  ig.arc(0, 0, hwc - 6, 0, TAU);
  ig.fill();
  ig.restore();

  const art: EggArt = { egg, glow, cap, cup, inner, cut, cracks };
  cache.set(v.id, art);
  return art;
}

/**
 * Age and dirt (inside the egg's clip): earthy stains, soil caked around
 * the bottom where it lay in a nest, dark speckles and pale scuffs.
 */
function dirt(g: CanvasRenderingContext2D, rnd: () => number) {
  g.save();
  g.globalCompositeOperation = 'multiply';
  // stains
  for (let i = 0; i < 22; i++) {
    const x = CX + (rnd() - 0.5) * 260;
    const y = CY + (rnd() - 0.4) * 360;
    const r = 18 + rnd() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.25 + rnd() * 0.35;
    gr.addColorStop(0, `rgba(96,72,48,${a})`);
    gr.addColorStop(0.6, `rgba(120,96,70,${a * 0.5})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // soil settled toward the bottom
  const soil = g.createLinearGradient(0, CY + 20, 0, CY + RY);
  soil.addColorStop(0, 'rgba(255,255,255,0)');
  soil.addColorStop(0.55, 'rgba(120,92,64,0.75)');
  soil.addColorStop(1, 'rgba(70,52,36,1)');
  g.fillStyle = soil;
  g.fillRect(0, CY + 20, EGG_W, RY);
  g.globalCompositeOperation = 'source-over';
  // caked mud, in rough clumps of tiny blobs
  for (let c = 0; c < 7; c++) {
    const cx = CX + (rnd() - 0.5) * 220;
    const cy = CY + 60 + rnd() * 120;
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${52 + rnd() * 30},${38 + rnd() * 20},${26 + rnd() * 12},${0.25 + rnd() * 0.35})`;
      g.beginPath();
      g.arc(cx + (rnd() - 0.5) * 34, cy + (rnd() - 0.5) * 20, 1.5 + rnd() * 5, 0, TAU);
      g.fill();
    }
  }
  // speckles
  for (let i = 0; i < 320; i++) {
    g.fillStyle = `rgba(18,10,6,${0.25 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(CX + (rnd() - 0.5) * 290, CY + (rnd() - 0.5) * 390, 0.5 + rnd() * rnd() * 2.6, 0, TAU);
    g.fill();
  }
  // scuffs and scratches
  g.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const x = CX + (rnd() - 0.5) * 230;
    const y = CY + (rnd() - 0.5) * 320;
    const a = rnd() * Math.PI;
    const l = 8 + rnd() * 26;
    g.strokeStyle = rnd() < 0.6 ? `rgba(230,210,190,${0.1 + rnd() * 0.12})` : `rgba(10,5,2,${0.2 + rnd() * 0.2})`;
    g.lineWidth = 0.6 + rnd() * 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();
}

/** a few flowing lines that spiral around the shell (only the front half is visible) */
function swirls(rnd: () => number) {
  const out: { pts: Vec2[]; w: number }[] = [];
  for (let k = 0; k < 5; k++) {
    const phase = (k / 5) * TAU + rnd() * 0.4;
    let seg: Vec2[] = [];
    let wSum = 0;
    for (let i = 0; i <= 70; i++) {
      const s = i / 70;
      const yn = 0.88 - s * 1.72;
      const a = phase + s * 2.4 + Math.sin(s * 9 + k) * 0.12;
      const c = Math.cos(a);
      if (c > 0.08) {
        seg.push({ x: CX + halfWidth(yn) * Math.sin(a), y: CY + yn * RY });
        wSum += c;
      } else if (seg.length) {
        if (seg.length > 4) out.push({ pts: seg, w: 0.6 + (wSum / seg.length) * 0.9 });
        seg = [];
        wSum = 0;
      }
    }
    if (seg.length > 4) out.push({ pts: seg, w: 0.6 + (wSum / seg.length) * 0.9 });
  }
  return out;
}

export function strokeLine(g: CanvasRenderingContext2D, pts: Vec2[], w: number, color: string) {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.lineWidth = w;
  g.strokeStyle = color;
  g.stroke();
}

/** part of a polyline, `k` (0..1) of its length from the start */
function partial(pts: Vec2[], k: number): Vec2[] {
  if (k >= 1) return pts;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let left = total * k;
  const out = [pts[0]];
  for (let i = 1; i < pts.length && left > 0; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (d <= left) out.push(pts[i]);
    else out.push({ x: pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * left) / d, y: pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * left) / d });
    left -= d;
  }
  return out;
}

/**
 * Draw the cracks (in egg sprite units; the caller has set the transform).
 * `reveal[s]` is how far crack stage s+1 has run (0..1); `light` is how much
 * light pours out of them (0..1).
 */
export function drawCracks(g: CanvasRenderingContext2D, art: EggArt, reveal: [number, number, number], glow: string, light: number) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const lines: Vec2[][] = [];
  for (const c of art.cracks) {
    const r = reveal[c.stage - 1];
    if (r > 0) lines.push(partial(c.pts, r));
  }
  for (const l of lines) strokeLine(g, l, 4.2, 'rgba(18,6,10,0.9)');
  g.globalCompositeOperation = 'lighter';
  for (const l of lines) {
    strokeLine(g, l, 12, hexA(glow, 0.16 * light));
    strokeLine(g, l, 5, hexA(glow, 0.45 * light));
    strokeLine(g, l, 1.6, `rgba(255,250,235,${0.95 * light})`);
  }
  g.restore();
}
