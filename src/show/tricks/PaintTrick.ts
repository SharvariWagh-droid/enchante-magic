import { clamp, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { mistSprite } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import type { TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

type Shape = 'star' | 'heart' | 'circle' | 'scribble';

interface Stroke {
  pts: Vec2[];
  hue: number;
}

interface Creation {
  shape: Shape;
  /** the drawing it came from (it fades as the creation forms) */
  pts: Vec2[];
  x: number;
  y: number;
  r: number;
  born: number;
  /** where it drifts to */
  tx: number;
  ty: number;
  hue: number;
  seed: number;
}

/** ink colours cycle slowly through these hues while you paint */
const HUES = [45, 330, 200, 280, 140];

/**
 * Sort a finished stroke into a shape: closed and round = circle, closed with
 * four or more sharp corners = star, closed with a pointed bottom and a dip at
 * the top = heart, anything else = a scribble.
 */
export function classifyStroke(pts: Vec2[]): Shape {
  if (pts.length < 8) return 'scribble';
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    if (i) len += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const size = Math.max(w, h);
  if (size < 20) return 'scribble';
  const first = pts[0];
  const last = pts[pts.length - 1];
  const closed = Math.hypot(first.x - last.x, first.y - last.y) < size * 0.35;
  if (!closed) return 'scribble';
  // resample evenly, then count sharp turns
  const N = 48;
  const rs: Vec2[] = [];
  let acc = 0;
  let j = 1;
  const step = len / N;
  rs.push(first);
  let prev = first;
  while (rs.length < N && j < pts.length) {
    const d = Math.hypot(pts[j].x - prev.x, pts[j].y - prev.y);
    if (acc + d >= step) {
      const k = (step - acc) / d;
      prev = { x: prev.x + (pts[j].x - prev.x) * k, y: prev.y + (pts[j].y - prev.y) * k };
      rs.push(prev);
      acc = 0;
    } else {
      acc += d;
      prev = pts[j];
      j++;
    }
  }
  const n = rs.length;
  const turn = (i: number) => {
    const a = rs[(i - 2 + n) % n];
    const b = rs[i];
    const c = rs[(i + 2) % n];
    const a1 = Math.atan2(b.y - a.y, b.x - a.x);
    const a2 = Math.atan2(c.y - b.y, c.x - b.x);
    let d = Math.abs(a2 - a1);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d;
  };
  const corners: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = turn(i);
    if (d > 1.0 && d >= turn((i - 1 + n) % n) && d >= turn((i + 1) % n)) {
      if (!corners.length || i - corners[corners.length - 1] > 2) corners.push(i);
    }
  }
  if (corners.length >= 4) return 'star';
  // roundness: distance to the centre barely changes
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const ds = rs.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const mean = ds.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(ds.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  if (sd / mean < 0.2 && corners.length <= 1) return 'circle';
  // heart: a sharp bottom point, and the top dips in the middle
  const bottom = rs.reduce((b, p) => (p.y > b.y ? p : b), rs[0]);
  const bottomSharp = corners.some((i) => Math.hypot(rs[i].x - bottom.x, rs[i].y - bottom.y) < size * 0.15);
  const topMid = rs.filter((p) => Math.abs(p.x - cx) < w * 0.12 && p.y < cy);
  const topSides = rs.filter((p) => Math.abs(p.x - cx) > w * 0.2 && p.y < cy);
  const dip = topMid.length && topSides.length && Math.min(...topMid.map((p) => p.y)) > Math.min(...topSides.map((p) => p.y)) + h * 0.08;
  if (bottomSharp && dip) return 'heart';
  if (sd / mean < 0.28) return 'circle';
  return 'scribble';
}

/**
 * PAINT THE AIR — pinch your thumb and index finger and paint glowing ink in
 * the air. Open the hand and the drawing comes alive: a star becomes a real
 * twinkling star that rises to the sky, a heart becomes a soft pink cloud, a
 * circle becomes a moon, and anything else bursts into golden sparkles.
 */
export class PaintTrick implements Trick {
  readonly id = 'paint' as const;
  private stroke: Stroke | null = null;
  private dried: { pts: Vec2[]; hue: number; until: number }[] = [];
  private creations: Creation[] = [];
  private pinching = false;
  private openSince = 0;
  private hue = 0;
  private hinted = false;
  private said = false;
  private painted = 0;
  private lastPen: Vec2 | null = null;

  enter() {
    this.reset();
  }
  exit() {
    this.reset();
  }
  reset() {
    this.stroke = null;
    this.creations = [];
    this.dried = [];
    this.pinching = false;
    this.hinted = false;
    this.said = false;
    this.painted = 0;
  }

  private pen(h: TrackedHand, ctx: FrameContext): Vec2 {
    const a = h.lm[4];
    const b = h.lm[8];
    return ctx.map({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }

  update(ctx: FrameContext, active: boolean) {
    const t = ctx.t;
    if (active) {
      const hands = [ctx.hands.right, ctx.hands.left].filter((h): h is TrackedHand => !!h && !h.stale);
      if (!this.hinted && hands.length) {
        this.hinted = true;
        ctx.fairy({ kind: 'magic', key: 'paint:hint' });
      }
      // both fists: wipe the sky
      if (hands.length === 2 && hands.every((h) => h.features.shape === 'fist') && (this.creations.length || this.dried.length)) {
        this.creations = [];
        this.dried = [];
        this.stroke = null;
        ctx.sfx('whoosh', 0.5);
        ctx.fairy({ kind: 'magic', key: 'paint:clear' });
      }
      const h = hands.find((x) => x.features.pinchRatio < 0.32) ?? null;
      if (h) {
        const p = this.pen(h, ctx);
        if (!this.pinching) {
          this.pinching = true;
          this.hue = (this.hue + 1) % HUES.length;
          this.stroke = { pts: [p], hue: HUES[this.hue] };
          ctx.sfx('sparkle', 0.3);
        } else if (this.stroke) {
          const last = this.stroke.pts[this.stroke.pts.length - 1];
          if (Math.hypot(p.x - last.x, p.y - last.y) > 3) this.stroke.pts.push(p);
          if (this.stroke.pts.length > 600) this.stroke.pts.shift();
          if (this.stroke.pts.length === 30 && !this.said) {
            this.said = true;
            ctx.fairy({ kind: 'magic', key: 'paint:painting' });
          }
          // sparkles drip from the nib
          if (Math.random() < 0.5 * ctx.intensity) {
            ctx.particles.spawn({ sprite: starSprite(`hsl(${this.stroke.hue},95%,75%)`), x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(10, 50), gravity: 60, size: rand(4, 9), max: rand(0.5, 1), additive: true });
          }
        }
        this.lastPen = p;
        this.openSince = t;
      } else if (this.pinching && t - this.openSince > 220) {
        // the hand opened: the drawing comes alive
        this.pinching = false;
        if (this.stroke && this.stroke.pts.length > 4) this.finish(ctx, this.stroke);
        this.stroke = null;
      }
    }
    this.dried = this.dried.filter((d) => d.until > t);
    this.creations = this.creations.filter((c) => t - c.born < 40000);
    for (const c of this.creations) {
      const k = clamp(ctx.dt * 0.6);
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
    }
  }

  private finish(ctx: FrameContext, s: Stroke) {
    const shape = classifyStroke(s.pts);
    this.painted++;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of s.pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const x = (minX + maxX) / 2;
    const y = (minY + maxY) / 2;
    const r = Math.max(maxX - minX, maxY - minY) / 2;
    const v = ctx.view;
    if (shape === 'scribble') {
      // a scribble bursts into golden sparkles that float away
      for (let i = 0; i < s.pts.length; i += 2) {
        const p = s.pts[i];
        ctx.particles.spawn({ sprite: Math.random() < 0.5 ? starSprite('#ffe9a8') : glowSprite(`hsl(${s.hue},95%,70%)`), x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-120, -30), turb: 60, size: rand(5, 12), max: rand(1.2, 2.4), additive: true });
      }
      this.dried.push({ pts: s.pts, hue: s.hue, until: ctx.t + 600 });
      ctx.sfx('chime', 0.5);
      ctx.fairy({ kind: 'magic', key: 'paint:scribble' });
      return;
    }
    // stars and moons rise into the sky; a heart cloud drifts gently up
    const tx = clamp(x, v.w * 0.1, v.w * 0.9);
    const ty = shape === 'heart' ? clamp(y - v.h * 0.12, v.h * 0.15, v.h * 0.6) : rand(v.h * 0.08, v.h * 0.25);
    this.creations.push({ shape, pts: s.pts, x, y, r: clamp(r, v.unit * 0.05, v.unit * 0.18), born: ctx.t, tx, ty, hue: s.hue, seed: rand(0, 10) });
    if (this.creations.length > 8) this.creations.shift();
    ctx.sfx(shape === 'star' ? 'stars' : shape === 'heart' ? 'heart' : 'chime', 0.7);
    ctx.fairy({ kind: 'magic', key: `paint:${shape}` });
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active && !this.creations.length) return;
    const t = ctx.t;
    for (const c of this.creations) this.drawCreation(g, c, t);
    for (const d of this.dried) this.ink(g, d.pts, d.hue, clamp((d.until - t) / 600));
    if (this.stroke) this.ink(g, this.stroke.pts, this.stroke.hue, 1);
    // the nib while pinching
    if (active && this.pinching && this.lastPen) radialGlow(g, this.lastPen.x, this.lastPen.y, 22, `#ffffff`, 0.6);
  }

  /** glowing ink: a soft wide glow, a coloured line and a white-hot core */
  private ink(g: CanvasRenderingContext2D, pts: Vec2[], hue: number, a: number) {
    if (pts.length < 2 || a <= 0) return;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';
    const path = new Path2D();
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      path.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    path.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    for (const [w, al, light] of [[16, 0.12, 60], [7, 0.45, 65], [2.5, 0.95, 95]] as [number, number, number][]) {
      g.strokeStyle = `hsla(${hue},95%,${light}%,${al * a})`;
      g.lineWidth = w;
      g.stroke(path);
    }
    g.restore();
  }

  private drawCreation(g: CanvasRenderingContext2D, c: Creation, t: number) {
    const age = (t - c.born) / 1000;
    const form = clamp(age / 1.2);
    // the drawing glows away as the real thing forms in its place
    if (form < 1) this.ink(g, c.pts, c.hue, 1 - form);
    const { x, y, r } = c;
    g.save();
    if (c.shape === 'star') {
      // a real star: a white-hot point, a halo and long soft diffraction spikes
      const tw = 0.8 + 0.2 * Math.sin(t / 160 + c.seed * 5) * Math.sin(t / 370 + c.seed);
      const s = r * 0.55 * form * tw;
      g.globalCompositeOperation = 'lighter';
      radialGlow(g, x, y, s * 2.4, '#bcd6ff', 0.45 * form);
      g.globalAlpha = form;
      for (const [ang, len, w] of [[0, 2.4, 0.05], [Math.PI / 2, 2.4, 0.05], [Math.PI / 4, 1.2, 0.03], [-Math.PI / 4, 1.2, 0.03]] as [number, number, number][]) {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        const sp = g.createLinearGradient(-s * len, 0, s * len, 0);
        sp.addColorStop(0, 'rgba(255,255,255,0)');
        sp.addColorStop(0.5, 'rgba(255,255,255,0.9)');
        sp.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sp;
        g.fillRect(-s * len, -s * w, s * len * 2, s * w * 2);
        g.restore();
      }
      g.drawImage(glowSprite('#ffffff'), x - s * 0.5, y - s * 0.5, s, s);
    } else if (c.shape === 'circle') {
      // a moon: soft glow, a shaded disc with maria and craters
      const R = r * 0.75 * (0.6 + 0.4 * form);
      g.globalAlpha = form;
      radialGlow(g, x, y, R * 2.6, '#fff4d6', 0.3);
      const mg = g.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.1, x, y, R);
      mg.addColorStop(0, '#fbf6e6');
      mg.addColorStop(0.7, '#d8d0bb');
      mg.addColorStop(1, '#a29a86');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(x, y, R, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = 'rgba(120,112,98,0.28)';
      for (const [mx, my, mr] of [[-0.25, -0.15, 0.32], [0.2, 0.25, 0.25], [0.3, -0.3, 0.16], [-0.35, 0.35, 0.12]]) {
        g.beginPath();
        g.ellipse(x + mx * R, y + my * R, mr * R, mr * R * 0.8, 0.4, 0, Math.PI * 2);
        g.fill();
      }
      // the terminator: a soft shadow on one side
      const sh = g.createLinearGradient(x - R, 0, x + R, 0);
      sh.addColorStop(0, 'rgba(10,10,30,0)');
      sh.addColorStop(0.75, 'rgba(10,10,30,0.05)');
      sh.addColorStop(1, 'rgba(10,10,30,0.45)');
      g.fillStyle = sh;
      g.fillRect(x - R, y - R, R * 2, R * 2);
      g.restore();
    } else if (c.shape === 'heart') {
      // a soft pink cloud in the shape of a heart
      g.globalAlpha = form * 0.9;
      const puffs = 16;
      for (let i = 0; i < puffs; i++) {
        const u = (i / puffs) * Math.PI * 2;
        // the classic heart curve, filled with puffs
        const hx = 16 * Math.pow(Math.sin(u), 3);
        const hy = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u));
        const k = r / 17;
        const bob = Math.sin(t / 700 + i) * r * 0.03;
        const sz = r * (0.55 + 0.15 * Math.sin(i * 2.3 + c.seed));
        g.drawImage(mistSprite('#ffb3cf'), x + hx * k * 0.85 - sz / 2, y + hy * k * 0.85 - sz / 2 + bob, sz, sz);
      }
      const core = r * 1.2;
      g.drawImage(mistSprite('#ffd6e6'), x - core / 2, y - core / 2, core, core);
      g.globalCompositeOperation = 'lighter';
      radialGlow(g, x, y, r * 1.6, '#ff8fbf', 0.2 * form);
    }
    g.restore();
  }

  status(): TrickStatus {
    if (this.pinching) return { text: 'Painting… open your hand to bring it to life', progress: null, step: 2 };
    if (!this.painted) return { text: 'Pinch your thumb and index finger, then move to paint', progress: null, step: 0 };
    return { text: 'Paint a star, a heart or a circle! Two fists wipe the sky', progress: null, step: 3 };
  }
}
