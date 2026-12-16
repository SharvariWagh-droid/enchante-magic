import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { FINGER_TIPS, type HandSide } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Butterfly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  palette: number;
  born: number;
  life: number;
  orbit: number;
  orbitR: number;
  home: HandSide | null;
}

const PALETTES: [string, string, string][] = [
  ['#ff8fc0', '#b06ad8', '#f3c969'],
  ['#ffd6a5', '#f3c969', '#ff6fa8'],
  ['#9ad7ff', '#8b5cf6', '#f7e7c4'],
  ['#ffc2e2', '#ff5c9a', '#ffffff'],
  ['#d9c2ff', '#6d3fd6', '#f3c969'],
];

const spriteCache = new Map<number, HTMLCanvasElement>();
/** Top-down open butterfly; flapping is faked by squashing it horizontally. */
function butterflySprite(pi: number) {
  let c = spriteCache.get(pi);
  if (c) return c;
  const [a, b, rim] = PALETTES[pi];
  c = document.createElement('canvas');
  const S = 96;
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.translate(S / 2, S / 2);
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    const up = new Path2D();
    up.moveTo(2, -4);
    up.bezierCurveTo(14, -38, 46, -40, 42, -16);
    up.bezierCurveTo(40, -4, 20, 2, 2, 0);
    const lo = new Path2D();
    lo.moveTo(2, 2);
    lo.bezierCurveTo(30, 4, 36, 26, 22, 32);
    lo.bezierCurveTo(12, 36, 4, 20, 2, 4);
    for (const [p, y0, y1] of [
      [up, -30, 0],
      [lo, 0, 32],
    ] as [Path2D, number, number][]) {
      const gr = g.createLinearGradient(0, y0, 40, y1);
      gr.addColorStop(0, b);
      gr.addColorStop(0.55, a);
      gr.addColorStop(1, '#fff6fb');
      g.fillStyle = gr;
      g.fill(p);
      g.strokeStyle = rim;
      g.lineWidth = 1.6;
      g.stroke(p);
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y, r] of [
      [30, -22, 3],
      [36, -14, 2],
      [20, 20, 2.5],
    ]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = '#2b1640';
  g.beginPath();
  g.ellipse(0, 2, 2.6, 15, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2b1640';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, -12);
  g.quadraticCurveTo(-4, -22, -8, -24);
  g.moveTo(0, -12);
  g.quadraticCurveTo(4, -22, 8, -24);
  g.stroke();
  spriteCache.set(pi, c);
  return c;
}

/**
 * BUTTERFLIES — spread your fingers to release butterflies from your
 * fingertips; close a fist to turn them all into golden sparkles.
 */
export class ButterflyTrick implements Trick {
  readonly id = 'butterflies' as const;
  butterflies: Butterfly[] = [];
  private emitting: Record<HandSide, boolean> = { left: false, right: false };
  private lastEmit: Record<HandSide, number> = { left: 0, right: 0 };

  enter() {}
  exit() {
    this.emitting = { left: false, right: false };
  }
  reset() {
    this.butterflies = [];
  }

  /** also used by the finale */
  spawn(ctx: FrameContext, at: Vec2, home: HandSide | null) {
    const a = rand(-Math.PI, 0);
    this.butterflies.push({
      x: at.x,
      y: at.y,
      vx: Math.cos(a) * rand(60, 160),
      vy: Math.sin(a) * rand(60, 160),
      phase: rand(0, 10),
      size: rand(26, 46) * (ctx.view.unit / 700),
      palette: Math.floor(Math.random() * PALETTES.length),
      born: ctx.t,
      life: rand(22000, 32000),
      orbit: rand(0, Math.PI * 2),
      orbitR: rand(1.4, 3.2),
      home,
    });
  }

  private dissolveAll(ctx: FrameContext) {
    for (const b of this.butterflies) {
      for (let i = 0; i < 14 * ctx.intensity; i++) {
        const a = rand(0, Math.PI * 2);
        ctx.particles.spawn({
          sprite: Math.random() < 0.5 ? starSprite(PALETTES[b.palette][2]) : glowSprite(PALETTES[b.palette][0]),
          x: b.x,
          y: b.y,
          vx: Math.cos(a) * rand(30, 160),
          vy: Math.sin(a) * rand(30, 160),
          drag: 2,
          size: rand(5, 12),
          max: rand(0.6, 1.4),
          twinkle: 12,
        });
      }
    }
    this.butterflies = [];
  }

  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    if (active) {
      for (const e of ctx.events) {
        if (e.type === 'spread') {
          this.emitting[e.side] = true;
          ctx.sfx('flutter');
          // an initial flutter so the gesture pays off immediately
          const h = ctx.hands[e.side];
          if (h) for (let k = 0; k < 3; k++) this.spawn(ctx, ctx.map(h.lm[FINGER_TIPS[1 + k]]), e.side);
          this.lastEmit[e.side] = t;
        } else if (e.type === 'fist' && this.butterflies.length) {
          ctx.sfx('stars');
          this.dissolveAll(ctx);
        }
      }
      const max = Math.round(8 + 28 * ctx.intensity);
      for (const side of ['left', 'right'] as HandSide[]) {
        const h = ctx.hands[side];
        // keep releasing while the hand stays open (spread/open flicker is normal)
        if (!h || h.stale || (h.features.shape !== 'spread' && h.features.shape !== 'open')) this.emitting[side] = false;
        if (this.emitting[side] && t - this.lastEmit[side] > 320 && this.butterflies.length < max) {
          this.lastEmit[side] = t;
          const tip = h!.lm[pick(FINGER_TIPS)];
          this.spawn(ctx, ctx.map(tip), side);
          if (Math.random() < 0.3) ctx.sfx('flutter', 0.6);
        }
      }
    }
    // flight
    const bodyC = ctx.head ? ctx.map(ctx.head.center) : { x: ctx.view.w / 2, y: ctx.view.h * 0.45 };
    this.butterflies = this.butterflies.filter((b) => t - b.born < b.life);
    for (const b of this.butterflies) {
      const h = b.home ? ctx.hands[b.home] : null;
      let center = bodyC;
      let unit = ctx.view.unit * 0.12;
      if (h && !h.stale) {
        center = ctx.map(h.palm);
        unit = ctx.view.len(h.size);
      }
      b.orbit += dt * 0.9;
      const tx = center.x + Math.cos(b.orbit) * unit * b.orbitR + Math.sin(t / 700 + b.phase) * unit * 0.6;
      const ty = center.y + Math.sin(b.orbit * 1.3) * unit * b.orbitR * 0.6 - unit * 0.5;
      b.vx += (tx - b.x) * 1.6 * dt + rand(-60, 60) * dt;
      b.vy += (ty - b.y) * 1.6 * dt + rand(-60, 60) * dt;
      const sp = Math.hypot(b.vx, b.vy);
      const maxSp = 220;
      if (sp > maxSp) {
        b.vx *= maxSp / sp;
        b.vy *= maxSp / sp;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.phase += dt * 14;
      if (Math.random() < 0.08 * ctx.intensity) {
        ctx.particles.spawn({ sprite: glowSprite(PALETTES[b.palette][0]), x: b.x, y: b.y, size: rand(4, 8), max: rand(0.5, 1), vy: 10, alpha: 0.7 });
      }
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    for (const b of this.butterflies) {
      const age = ctx.t - b.born;
      const a = clamp(age / 400) * clamp((b.life - age) / 1500);
      const flap = 0.2 + 0.8 * Math.abs(Math.sin(b.phase));
      const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
      const tilt = Math.max(-0.6, Math.min(0.6, heading > Math.PI ? heading - 2 * Math.PI : heading));
      g.save();
      g.globalAlpha = a;
      g.translate(b.x, b.y);
      g.globalCompositeOperation = 'lighter';
      const gs = b.size * 2.2;
      g.drawImage(glowSprite(PALETTES[b.palette][0]), -gs / 2, -gs / 2, gs, gs);
      g.globalCompositeOperation = 'source-over';
      g.rotate(tilt * 0.6);
      g.scale(flap, 1);
      g.drawImage(butterflySprite(b.palette), -b.size / 2, -b.size / 2, b.size, b.size);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const n = this.butterflies.length;
    const anySpread = ['left', 'right'].some((s) => ctx.hands[s as HandSide]?.features.shape === 'spread');
    if (anySpread) return { text: `Releasing butterflies… (${n})`, progress: null, step: 2 };
    if (n) return { text: `${n} butterfl${n === 1 ? 'y flutters' : 'ies flutter'} around you ✦ close a fist to turn them into golden sparkles`, progress: null, step: 3, done: true };
    if (!ctx.hands.left && !ctx.hands.right) return { text: 'Show a hand to the camera', progress: null, step: 0 };
    return { text: 'Spread your fingers wide', progress: null, step: 1 };
  }
}
