import { clamp, easeInOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { emberSprite, flameTongue, smokeSprite } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import type { FrameContext } from '../types';

/**
 * The hat itself, and the two grand finale creatures (phoenix, dragon).
 * All procedural: a few dozen paths per frame, plus pooled fire particles.
 */

// ------------------------------------------------------------ the top hat
export interface HatLook {
  /** 0..1 materialisation */
  appear: number;
  /** 0..1 magic light inside */
  glow: number;
  /** 0..1 damage (staged fail) */
  broken: number;
  /** seconds, for animation */
  time: number;
}

/**
 * A magician's top hat held upside down on the palm: brim on top (its
 * opening is where animals come out), crown hanging below. `w` = brim width.
 * Origin = centre of the opening.
 */
export function drawTopHat(g: CanvasRenderingContext2D, w: number, look: HatLook) {
  const { broken, glow, time } = look;
  const a = look.appear;
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha = clamp(a * 1.4);
  const s = 0.6 + 0.4 * a;
  g.scale(s, s);
  const bw = w / 2;
  const bh = w * 0.13; // brim ellipse half-height (perspective)
  const cw = w * 0.36; // crown half width at the brim
  const ch = w * 0.62; // crown height
  const droop = broken * w * 0.08;

  // ---- crown (below the brim): slightly tapered, dented when broken
  const crown = new Path2D();
  crown.moveTo(-cw, 0);
  crown.lineTo(-cw * 0.92, ch);
  crown.ellipse(0, ch, cw * 0.92, bh * 0.55, 0, Math.PI, 0, true);
  crown.lineTo(cw, 0);
  if (broken > 0) {
    // a big dent on the right side
    crown.lineTo(cw * (1 - 0.25 * broken), ch * 0.35);
    crown.lineTo(cw, ch * 0.5);
  }
  crown.closePath();
  const cg = g.createLinearGradient(-cw, 0, cw, 0);
  cg.addColorStop(0, '#0e0a16');
  cg.addColorStop(0.28, '#3a2d4f');
  cg.addColorStop(0.42, '#1b1426');
  cg.addColorStop(1, '#07050b');
  g.fillStyle = cg;
  g.fill(crown);
  // satin band with a gold buckle
  g.save();
  g.clip(crown);
  g.fillStyle = '#5b2ea6';
  g.fillRect(-cw * 1.1, ch * 0.16, cw * 2.2, ch * 0.16);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(-cw * 1.1, ch * 0.17, cw * 2.2, ch * 0.03);
  g.strokeStyle = '#f3c969';
  g.lineWidth = Math.max(1, w * 0.015);
  g.strokeRect(-cw * 0.14, ch * 0.15, cw * 0.28, ch * 0.18);
  if (broken > 0.3) {
    // a patch and a crack
    g.fillStyle = '#4a3b2a';
    g.fillRect(-cw * 0.7, ch * 0.5, cw * 0.4, cw * 0.3);
    g.strokeStyle = '#c9a26a';
    g.setLineDash([3, 3]);
    g.strokeRect(-cw * 0.7, ch * 0.5, cw * 0.4, cw * 0.3);
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,220,160,0.5)';
    g.beginPath();
    g.moveTo(cw * 0.2, ch * 0.4);
    g.lineTo(cw * 0.05, ch * 0.6);
    g.lineTo(cw * 0.25, ch * 0.72);
    g.stroke();
  }
  g.restore();

  // ---- brim (top): an ellipse ring; the opening shows the dark inside
  g.save();
  g.rotate(broken * -0.08);
  const brim = new Path2D();
  brim.ellipse(0, droop * 0.3, bw, bh + droop * 0.2, 0, 0, Math.PI * 2);
  const bg = g.createLinearGradient(0, -bh, 0, bh);
  bg.addColorStop(0, '#2c2140');
  bg.addColorStop(1, '#0b0812');
  g.fillStyle = bg;
  g.fill(brim);
  g.strokeStyle = 'rgba(200,170,255,0.35)';
  g.lineWidth = Math.max(1, w * 0.012);
  g.stroke(brim);
  // the opening
  const hole = new Path2D();
  hole.ellipse(0, 0, cw, bh * 0.62, 0, 0, Math.PI * 2);
  g.fillStyle = '#050309';
  g.fill(hole);
  if (glow > 0.01) {
    g.save();
    g.clip(hole);
    const hg = g.createRadialGradient(0, 0, 0, 0, 0, cw);
    hg.addColorStop(0, `rgba(255,240,200,${0.9 * glow})`);
    hg.addColorStop(0.5, `rgba(180,120,255,${0.6 * glow})`);
    hg.addColorStop(1, 'rgba(60,20,120,0)');
    g.fillStyle = hg;
    g.fillRect(-cw, -bh, cw * 2, bh * 2);
    g.restore();
  }
  g.restore();
  // magic light pouring up out of the hat
  if (glow > 0.01) {
    g.globalCompositeOperation = 'lighter';
    const lg = g.createLinearGradient(0, 0, 0, -w * 0.9);
    lg.addColorStop(0, `rgba(255,230,180,${0.35 * glow})`);
    lg.addColorStop(1, 'rgba(180,120,255,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(-cw * 0.95, 0);
    g.lineTo(-cw * 1.4, -w * 0.9);
    g.lineTo(cw * 1.4, -w * 0.9);
    g.lineTo(cw * 0.95, 0);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  void time;
  g.restore();
}

// ------------------------------------------------------------ PHOENIX
const PHOENIX_S = 7.2;

export class Phoenix {
  done = false;
  private t0: number;
  private trail: Vec2[] = [];
  pos: Vec2;
  private heading = -Math.PI / 2;
  private size: number;
  private cried = false;
  constructor(
    private from: Vec2,
    now: number,
    unit: number,
  ) {
    this.t0 = now;
    this.pos = { ...from };
    this.size = unit * 0.2;
  }

  private path(e: number, w: number, h: number): Vec2 {
    const f = this.from;
    if (e < 1.1) {
      // rise out of the hat, spiralling
      const k = easeInOutCubic(e / 1.1);
      return { x: f.x + Math.sin(k * Math.PI * 2) * w * 0.05 * k, y: lerp(f.y, h * 0.3, k) };
    }
    if (e < 5.0) {
      // one great loop around the stage
      const k = (e - 1.1) / 3.9;
      const a = -Math.PI / 2 + k * Math.PI * 2 * (f.x < w / 2 ? 1 : -1);
      const start = { x: f.x, y: h * 0.3 };
      const c = { x: w / 2, y: h * 0.42 };
      const rx = w * 0.34;
      const ry = h * 0.2;
      const p = { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry + ry };
      const blend = clamp(k * 5);
      return { x: lerp(start.x, p.x, blend), y: lerp(start.y, p.y - ry * 0, blend) };
    }
    // soar away, up and out
    const k = (e - 5.0) / (PHOENIX_S - 5.0);
    const p0 = this.path(4.999, w, h);
    return { x: p0.x + k * k * w * 0.6 * (f.x < w / 2 ? 1 : -1), y: p0.y - k * k * h * 0.9 };
  }

  update(ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    if (e > PHOENIX_S) {
      this.done = true;
      return;
    }
    if (!this.cried && e > 0.9) {
      this.cried = true;
      ctx.sfx('phoenix', 1.2);
    }
    const p = this.path(e, ctx.view.w, ctx.view.h);
    const dx = p.x - this.pos.x;
    const dy = p.y - this.pos.y;
    if (Math.hypot(dx, dy) > 0.5) this.heading = Math.atan2(dy, dx);
    this.pos = p;
    this.trail.unshift({ ...p });
    if (this.trail.length > 34) this.trail.pop();
    // fire: from the tail and the wing tips
    const S = this.size * clamp(e / 0.8, 0.3, 1);
    const n = Math.round(5 * ctx.intensity + 1);
    for (let i = 0; i < n; i++) {
      const back = this.heading + Math.PI + rand(-0.5, 0.5);
      ctx.particles.spawn({
        sprite: flameTongue(Math.random() < 0.3 ? 2 : Math.random() < 0.6 ? 1 : 0),
        x: p.x + Math.cos(back) * S * 0.4 + rand(-S * 0.6, S * 0.6),
        y: p.y + Math.sin(back) * S * 0.4 + rand(-S * 0.6, S * 0.6),
        vx: Math.cos(back) * rand(40, 120),
        vy: Math.sin(back) * rand(40, 120) - 30,
        size: S * rand(0.35, 0.7),
        grow: 0.4,
        max: rand(0.5, 0.9),
        drag: 1.5,
        vrot: 0,
        rot: back + Math.PI / 2,
      });
    }
    if (Math.random() < 0.8 * ctx.intensity)
      ctx.particles.spawn({ sprite: emberSprite(), x: p.x + rand(-S, S), y: p.y + rand(-S, S), vx: rand(-40, 40), vy: rand(-80, 10), size: rand(4, 9), max: rand(1, 2), gravity: -20, twinkle: 8 });
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    const S = this.size * clamp(e / 0.8, 0.3, 1);
    const p = this.pos;
    radialGlow(g, p.x, p.y, S * 3.2, '#ff9a2e', 0.45);
    // long flowing tail feathers following the flight path
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let f = 0; f < 5; f++) {
      const off = (f - 2) * S * 0.12;
      g.beginPath();
      for (let i = 0; i < this.trail.length; i += 2) {
        const q = this.trail[i];
        const wob = Math.sin(i * 0.35 + e * 6 + f) * S * 0.08 * (i / 10);
        const x = q.x + Math.cos(this.heading + Math.PI / 2) * (off * (1 + i * 0.06) + wob);
        const y = q.y + Math.sin(this.heading + Math.PI / 2) * (off * (1 + i * 0.06) + wob);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.strokeStyle = ['#ff3d12', '#ff8a1e', '#ffd36b', '#ff8a1e', '#ff3d12'][f];
      g.globalAlpha = 0.55;
      g.lineWidth = S * (f === 2 ? 0.16 : 0.1);
      g.stroke();
    }
    g.restore();

    g.save();
    g.translate(p.x, p.y);
    g.rotate(this.heading);
    const flap = Math.sin(e * 7.5);
    // wings: two broad fans of fiery feathers, beating (drawn opaque so they
    // read on any background, with a glow pass on top)
    for (const pass of [0, 1]) {
      g.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const side of [-1, 1]) {
        g.save();
        g.scale(1, side * (0.3 + 0.7 * (0.5 + 0.5 * flap)));
        for (let i = 0; i < 11; i++) {
          const u = i / 10;
          const a = -Math.PI / 2 - 0.15 - u * 1.25; // from straight out to swept back
          const len = S * (1.25 + 0.55 * Math.sin(u * Math.PI * 0.85));
          g.save();
          g.translate(-S * 0.12 * u, 0);
          g.rotate(a);
          const fg = g.createLinearGradient(0, 0, len, 0);
          if (pass) {
            fg.addColorStop(0, 'rgba(255,240,200,0.35)');
            fg.addColorStop(1, 'rgba(255,120,30,0)');
          } else {
            fg.addColorStop(0, '#fff3c4');
            fg.addColorStop(0.35, '#ffb02e');
            fg.addColorStop(0.75, '#ff5a1a');
            fg.addColorStop(1, 'rgba(200,30,10,0.2)');
          }
          g.fillStyle = fg;
          const wdt = S * (0.13 + 0.05 * (1 - u));
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(len * 0.45, -wdt, len, -wdt * 0.2);
          g.quadraticCurveTo(len * 0.6, wdt * 0.6, 0, 0);
          g.fill();
          if (!pass) {
            g.strokeStyle = 'rgba(160,30,10,0.35)';
            g.lineWidth = Math.max(0.6, S * 0.012);
            g.beginPath();
            g.moveTo(len * 0.1, 0);
            g.lineTo(len * 0.92, -wdt * 0.25);
            g.stroke();
          }
          g.restore();
        }
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-over';
    // body + head
    const bg = g.createRadialGradient(S * 0.1, 0, S * 0.05, 0, 0, S * 0.55);
    bg.addColorStop(0, '#fffbe0');
    bg.addColorStop(0.5, '#ffc04d');
    bg.addColorStop(1, '#e0471a');
    g.fillStyle = bg;
    g.beginPath();
    g.ellipse(0, 0, S * 0.5, S * 0.2, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(S * 0.52, 0, S * 0.15, 0, Math.PI * 2);
    g.fill();
    // beak, eye, crest
    g.fillStyle = '#ffe08a';
    g.beginPath();
    g.moveTo(S * 0.64, -S * 0.04);
    g.lineTo(S * 0.82, S * 0.02);
    g.lineTo(S * 0.64, S * 0.06);
    g.fill();
    g.fillStyle = '#3a0a00';
    g.beginPath();
    g.arc(S * 0.56, -S * 0.04, S * 0.035, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffd36b';
    g.lineWidth = S * 0.035;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(S * 0.5, -S * 0.12);
      g.quadraticCurveTo(S * (0.4 - i * 0.08), -S * (0.35 + i * 0.05), S * (0.2 - i * 0.12), -S * (0.32 + i * 0.03));
      g.stroke();
    }
    g.restore();
  }
}

// ------------------------------------------------------------ DRAGON
const DRAGON_S = 8.5;
const SEGS = 26;

export class Dragon {
  done = false;
  private t0: number;
  private hist: Vec2[] = [];
  private head: Vec2;
  private heading = -Math.PI / 2;
  private R: number;
  private roared = false;
  private flapT = 0;
  constructor(
    private from: Vec2,
    now: number,
    unit: number,
  ) {
    this.t0 = now;
    this.head = { ...from };
    this.R = unit * 0.075;
    for (let i = 0; i < SEGS * 4; i++) this.hist.push({ ...from });
  }

  /** is it breathing fire now? */
  private breathing(e: number) {
    return e > 3.6 && e < 5.0;
  }

  private path(e: number, w: number, h: number): Vec2 {
    const f = this.from;
    if (e < 1.2) {
      const k = easeInOutCubic(e / 1.2);
      return { x: lerp(f.x, w * 0.15, k), y: lerp(f.y, h * 0.28, k) - Math.sin(k * Math.PI) * h * 0.12 };
    }
    // a sweeping S across the whole stage, slowing while it breathes fire
    const k = (e - 1.2) / (DRAGON_S - 1.2);
    const slow = k < 0.35 ? k : k < 0.55 ? 0.35 + (k - 0.35) * 0.45 : 0.44 + (k - 0.55) * (0.56 / 0.45) * 1.0;
    const x = lerp(w * 0.15, w * 1.25, slow);
    const y = h * 0.28 + Math.sin(slow * Math.PI * 2.2) * h * 0.16 + slow * h * 0.05;
    return { x, y };
  }

  update(ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    if (e > DRAGON_S) {
      this.done = true;
      return;
    }
    if (!this.roared && e > 3.4) {
      this.roared = true;
      ctx.sfx('dragon', 1.3);
    }
    this.flapT += ctx.dt;
    if (this.flapT > 0.7) {
      this.flapT = 0;
      ctx.sfx('flap', 0.8);
    }
    const p = this.path(e, ctx.view.w, ctx.view.h);
    const dx = p.x - this.head.x;
    const dy = p.y - this.head.y;
    if (Math.hypot(dx, dy) > 0.3) this.heading = Math.atan2(dy, dx);
    this.head = p;
    this.hist.unshift({ ...p });
    if (this.hist.length > 400) this.hist.pop();
    const R = this.R * clamp(e / 0.6, 0.3, 1);
    // fire breath: a cone of flame from the jaws
    if (this.breathing(e)) {
      const n = Math.round(10 * ctx.intensity + 2);
      const mouth = { x: p.x + Math.cos(this.heading) * R * 1.6, y: p.y + Math.sin(this.heading) * R * 1.6 };
      const dir = this.heading + 0.35;
      for (let i = 0; i < n; i++) {
        const a = dir + rand(-0.22, 0.22);
        const s = rand(380, 700);
        ctx.particles.spawn({
          sprite: flameTongue(i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0),
          x: mouth.x,
          y: mouth.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: R * rand(0.8, 1.6),
          grow: 2.6,
          max: rand(0.45, 0.8),
          drag: 1.2,
          rot: a + Math.PI / 2,
        });
      }
    }
    // embers from the scales
    if (Math.random() < 1.2 * ctx.intensity) {
      const q = this.hist[Math.floor(rand(0, Math.min(this.hist.length - 1, 60)))];
      ctx.particles.spawn({ sprite: emberSprite(), x: q.x + rand(-R, R), y: q.y + rand(-R, R), vx: rand(-30, 30), vy: rand(-60, 0), size: rand(4, 8), max: rand(0.8, 1.6), gravity: -10, twinkle: 7 });
    }
    if (Math.random() < 0.15 * ctx.intensity)
      ctx.particles.spawn({ sprite: smokeSprite(), x: p.x, y: p.y, vx: rand(-20, 20), vy: -30, size: R * 2, grow: 2, max: 1.2, additive: false });
  }

  /**
   * The body: SEGS points spaced evenly ALONG the flight path (by arc
   * length), so the body stays connected however fast the head moves.
   */
  private body(): { p: Vec2; a: number; r: number }[] {
    const spacing = this.R * 0.62;
    const out: { p: Vec2; a: number; r: number }[] = [];
    const h = this.hist;
    let j = 0;
    let carried = 0;
    let prev = h[0];
    for (let i = 0; i < SEGS; i++) {
      const want = i === 0 ? spacing * 0.9 : spacing;
      let need = want - carried;
      let p = prev;
      while (j < h.length - 1) {
        const a = h[j];
        const b = h[j + 1];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const from = a === prev ? 0 : Math.hypot(prev.x - a.x, prev.y - a.y);
        const left = d - from;
        if (left >= need && d > 0) {
          const k = (from + need) / d;
          p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
          carried = 0;
          break;
        }
        need -= left;
        j++;
        prev = h[j];
        p = prev;
      }
      const ahead = out.length ? out[out.length - 1].p : h[0];
      const a = Math.atan2(ahead.y - p.y, ahead.x - p.x) || this.heading;
      const u = i / (SEGS - 1);
      // chest bulge, tapering to a thin tail
      const r = this.R * (0.75 + 0.45 * Math.sin(Math.min(1, u * 3.2) * Math.PI * 0.9)) * (1 - u * 0.85);
      out.push({ p, a, r: Math.max(this.R * 0.12, r) });
      prev = p;
    }
    return out;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    const k = clamp(e / 0.6, 0.3, 1);
    const R = this.R * k;
    const segs = this.body();
    radialGlow(g, this.head.x, this.head.y, R * 6, '#ff7a2e', this.breathing(e) ? 0.5 : 0.2);

    // far wing (behind the body)
    this.wing(g, segs[4], R, e, -1);
    // body: from the tail to the neck
    for (let i = SEGS - 1; i >= 0; i--) {
      const { p, a, r } = segs[i];
      const rr = r * k;
      const grd = g.createRadialGradient(p.x - rr * 0.3, p.y - rr * 0.4, rr * 0.1, p.x, p.y, rr * 1.1);
      grd.addColorStop(0, '#5ce0a0');
      grd.addColorStop(0.55, '#16855a');
      grd.addColorStop(1, '#0a3a2a');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(p.x, p.y, rr, 0, Math.PI * 2);
      g.fill();
      // golden belly plates on the underside
      const nx = Math.cos(a + Math.PI / 2);
      const ny = Math.sin(a + Math.PI / 2);
      const side = ny >= 0 ? 1 : -1;
      g.fillStyle = '#f3c969';
      g.beginPath();
      g.ellipse(p.x + nx * rr * 0.55 * side, p.y + ny * rr * 0.55 * side, rr * 0.42, rr * 0.28, a, 0, Math.PI * 2);
      g.fill();
      // scales: overlapping arcs
      g.strokeStyle = 'rgba(180,255,220,0.35)';
      g.lineWidth = Math.max(0.8, rr * 0.08);
      for (let s = -1; s <= 1; s++) {
        g.beginPath();
        g.arc(p.x - nx * rr * 0.35 * side + Math.cos(a) * s * rr * 0.4, p.y - ny * rr * 0.35 * side + Math.sin(a) * s * rr * 0.4, rr * 0.32, a + Math.PI * 0.6, a + Math.PI * 1.4);
        g.stroke();
      }
      // spines along the back
      if (i % 2 === 0 && i < SEGS - 2) {
        g.fillStyle = '#b8f2d0';
        const bx = p.x - nx * rr * side;
        const by = p.y - ny * rr * side;
        g.beginPath();
        g.moveTo(bx + Math.cos(a) * rr * 0.3, by + Math.sin(a) * rr * 0.3);
        g.lineTo(bx - nx * rr * 0.6 * side - Math.cos(a) * rr * 0.2, by - ny * rr * 0.6 * side - Math.sin(a) * rr * 0.2);
        g.lineTo(bx - Math.cos(a) * rr * 0.3, by - Math.sin(a) * rr * 0.3);
        g.fill();
      }
      // little clawed legs
      if (i === 5 || i === 13) {
        g.strokeStyle = '#0e5a3c';
        g.lineWidth = rr * 0.3;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x + nx * rr * 1.4 * side - Math.cos(a) * rr * 0.4, p.y + ny * rr * 1.4 * side - Math.sin(a) * rr * 0.4);
        g.stroke();
      }
    }
    // tail flame tip
    const tail = segs[SEGS - 1];
    g.save();
    g.globalCompositeOperation = 'lighter';
    const ts = R * 1.4;
    g.drawImage(glowSprite('#ff8a3d'), tail.p.x - ts, tail.p.y - ts, ts * 2, ts * 2);
    g.restore();
    // near wing
    this.wing(g, segs[4], R, e, 1);
    this.drawHead(g, R, e);
  }

  /** a bat-like wing: arm bones and fingers holding a translucent membrane */
  private wing(g: CanvasRenderingContext2D, root: { p: Vec2; a: number; r: number }, R: number, e: number, near: 1 | -1) {
    const flap = Math.sin(e * 5.2 + (near > 0 ? 0 : 0.4));
    const a = root.a;
    const up = -Math.PI / 2;
    // the wing sweeps up and back from the shoulder
    const base = { x: root.p.x, y: root.p.y - root.r * 0.4 };
    const span = R * 5.2 * (near > 0 ? 1 : 0.85);
    const lift = up + flap * 0.75 + (Math.cos(a) >= 0 ? -0.35 : 0.35);
    const elbow = { x: base.x + Math.cos(lift) * span * 0.45, y: base.y + Math.sin(lift) * span * 0.45 };
    const back = a + Math.PI;
    const tips = [0.2, 0.75, 1.3].map((d) => {
      const ang = lift + (Math.cos(back) >= 0 ? d : -d) * 0.8;
      return { x: elbow.x + Math.cos(ang) * span * (0.65 - d * 0.12), y: elbow.y + Math.sin(ang) * span * (0.65 - d * 0.12) };
    });
    const trail = { x: base.x + Math.cos(back) * R * 2.4, y: base.y + Math.sin(back) * R * 2.4 };
    g.save();
    g.globalAlpha = near > 0 ? 0.88 : 0.6;
    const mg = g.createLinearGradient(base.x, base.y, elbow.x, elbow.y);
    mg.addColorStop(0, 'rgba(20,110,80,0.85)');
    mg.addColorStop(1, 'rgba(120,40,30,0.55)');
    g.fillStyle = mg;
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.lineTo(elbow.x, elbow.y);
    tips.forEach((t, i) => {
      const prev = i ? tips[i - 1] : elbow;
      g.quadraticCurveTo((prev.x + t.x) / 2 + (base.x - t.x) * 0.08, (prev.y + t.y) / 2 + (base.y - t.y) * 0.08, t.x, t.y);
    });
    g.quadraticCurveTo((tips[2].x + trail.x) / 2, (tips[2].y + trail.y) / 2 + R, trail.x, trail.y);
    g.closePath();
    g.fill();
    // bones
    g.strokeStyle = '#0b3d2b';
    g.lineCap = 'round';
    g.lineWidth = R * 0.22;
    g.beginPath();
    g.moveTo(base.x, base.y);
    g.lineTo(elbow.x, elbow.y);
    g.stroke();
    g.lineWidth = R * 0.11;
    for (const t of tips) {
      g.beginPath();
      g.moveTo(elbow.x, elbow.y);
      g.lineTo(t.x, t.y);
      g.stroke();
    }
    g.restore();
  }

  private drawHead(g: CanvasRenderingContext2D, R: number, e: number) {
    const p = this.head;
    const jaw = this.breathing(e) ? 0.55 : 0.12 + 0.08 * Math.sin(e * 3);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(this.heading);
    if (Math.cos(this.heading) < 0) g.scale(1, -1); // keep the head upright
    // horns
    g.strokeStyle = '#f4e2b8';
    g.lineCap = 'round';
    g.lineWidth = R * 0.22;
    for (const d of [0, 0.25]) {
      g.beginPath();
      g.moveTo(-R * 0.2 + d * R, -R * 0.6);
      g.quadraticCurveTo(-R * 0.9, -R * 1.3, -R * 1.5 + d * R, -R * 1.1);
      g.stroke();
    }
    // lower jaw
    g.fillStyle = '#0f6a46';
    g.save();
    g.rotate(jaw * 0.6);
    g.beginPath();
    g.ellipse(R * 0.9, R * 0.2, R * 0.9, R * 0.28, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f3c969';
    g.beginPath();
    g.ellipse(R * 0.9, R * 0.3, R * 0.8, R * 0.12, 0, 0, Math.PI);
    g.fill();
    g.restore();
    // skull + snout
    const hg = g.createRadialGradient(-R * 0.1, -R * 0.4, R * 0.1, R * 0.3, 0, R * 1.4);
    hg.addColorStop(0, '#6ff0b2');
    hg.addColorStop(0.6, '#178a5e');
    hg.addColorStop(1, '#093a2a');
    g.fillStyle = hg;
    g.beginPath();
    g.ellipse(0, -R * 0.05, R * 0.85, R * 0.72, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(R * 1.0, -R * 0.05, R * 0.95, R * 0.38, -0.05, 0, Math.PI * 2);
    g.fill();
    // teeth when open
    if (jaw > 0.3) {
      g.fillStyle = '#fffbea';
      for (let i = 0; i < 4; i++) {
        const x = R * (0.6 + i * 0.32);
        g.beginPath();
        g.moveTo(x, R * 0.25);
        g.lineTo(x + R * 0.08, R * 0.45);
        g.lineTo(x + R * 0.16, R * 0.25);
        g.fill();
      }
    }
    // nostril
    g.fillStyle = '#062a1e';
    g.beginPath();
    g.ellipse(R * 1.75, -R * 0.2, R * 0.08, R * 0.05, 0, 0, Math.PI * 2);
    g.fill();
    // brow ridge + the expressive eye: amber, slit pupil, glowing
    g.fillStyle = '#0c4a33';
    g.beginPath();
    g.ellipse(R * 0.3, -R * 0.42, R * 0.42, R * 0.14, -0.2, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.globalCompositeOperation = 'lighter';
    const es = R * 0.9;
    g.drawImage(glowSprite('#ffb02e'), R * 0.32 - es / 2, -R * 0.25 - es / 2, es, es);
    g.restore();
    g.fillStyle = '#ffcf4a';
    g.beginPath();
    g.ellipse(R * 0.32, -R * 0.25, R * 0.2, R * 0.15, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a0a00';
    g.beginPath();
    g.ellipse(R * 0.36, -R * 0.25, R * 0.04, R * 0.13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(R * 0.26, -R * 0.31, R * 0.045, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

/** a sparkly "pop" ring at a point (used when animals appear / leave) */
export function popSparkles(ctx: FrameContext, p: Vec2, n: number, colors: string[]) {
  for (let i = 0; i < n * ctx.intensity; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(60, 260);
    ctx.particles.spawn({
      sprite: Math.random() < 0.6 ? starSprite(colors[i % colors.length]) : glowSprite(colors[i % colors.length]),
      x: p.x,
      y: p.y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      size: rand(6, 16),
      max: rand(0.5, 1.1),
      drag: 2.2,
      twinkle: 10,
    });
  }
}
