import { clamp, easeOutBack, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import type { Anchor, Particle } from '../../effects/ParticleSystem';
import { petalSprite, starSprite } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';
import { LanternFestival } from '../heart/LanternFestival';
import { FingerHearts } from '../heart/fingerHearts';

const HEART_COLORS: [string, string][] = [
  ['#c2185b', '#ff7aa8'],
  ['#ff6f91', '#ffd1dc'],
  ['#d81b60', '#ffa1c4'],
  ['#ff8fb8', '#ffe0ec'],
];
const LIFE = 5.2;

/** point on the classic heart curve, ~unit size, y down */
export function heartPoint(t: number): Vec2 {
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return { x: x / 17, y: -y / 17 };
}

function insideHeart(x: number, y: number) {
  // implicit heart: (x²+y²-1)³ - x²y³ < 0 (y up)
  const Y = -y * 1.15 + 0.15;
  const X = x * 1.15;
  const a = X * X + Y * Y - 1;
  return a * a * a - X * X * Y * Y * Y < 0;
}

/**
 * HEART MAGIC — two experiences in one view:
 *  - Floral Heart: make a heart with both hands; a giant heart of petals blooms.
 *  - The Floating Lantern Festival (`LanternFestival`): both open palms, then lift.
 */
export class HeartTrick implements Trick {
  readonly id = 'heart' as const;
  private hearts: { anchor: Anchor; t0: number; finalScale: number; tag: number; petals: Particle[]; released: boolean }[] = [];
  private count = 0;
  readonly lanterns = new LanternFestival();
  /** little hearts from one-hand Korean finger hearts */
  readonly fingerHearts = new FingerHearts();
  private lastFingerHeart = -1e9;

  enter() {}
  exit() {}
  reset() {
    this.hearts = [];
    this.lanterns.reset();
    this.fingerHearts.reset();
  }

  wantsSegmentation(active: boolean) {
    return active && this.lanterns.festK > 0.01;
  }

  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext): boolean {
    return this.lanterns.renderBehind(g, ctx);
  }

  /** a finger heart without the hand (the command vocabulary): it rises beside your face */
  commandFingerHeart(ctx: FrameContext, side: 'left' | 'right') {
    const v = ctx.view;
    const x = v.w * (side === 'left' ? 0.3 : 0.7) + (Math.random() - 0.5) * v.unit * 0.1;
    const y = v.h * 0.62;
    this.fingerHearts.spawn(x, y, side, y / Math.max(1, v.h), v.unit, ctx.t / 1000, ctx.particles);
    this.lastFingerHeart = ctx.t;
    ctx.sfx('heart');
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    this.lanterns.update(ctx, active, false);
    if (active) {
      for (const e of ctx.events) {
        if (e.type !== 'fingerHeart') continue;
        const c = ctx.map(e.at);
        const y01 = c.y / Math.max(1, ctx.view.h);
        this.fingerHearts.spawn(c.x, c.y, e.side, y01, ctx.view.unit, t / 1000, ctx.particles);
        this.lastFingerHeart = t;
        ctx.sfx('heart');
      }
    }
    // young hearts drift with the hand that made them; none ever covers the face
    for (const side of ['left', 'right'] as const) {
      const h = ctx.hands[side];
      this.fingerHearts.follow(side, h && !h.stale ? ctx.map({ x: (h.lm[4].x + h.lm[8].x) / 2, y: (h.lm[4].y + h.lm[8].y) / 2 }) : null, ctx.dt);
    }
    const hc = ctx.head ? ctx.map(ctx.head.center) : null;
    const face = ctx.head && hc ? { x: hc.x, y: hc.y, r: Math.max(ctx.view.len(ctx.head.width) * 0.62, ctx.view.unit * 0.1) } : null;
    this.fingerHearts.update(ctx.dt, ctx.view.unit, ctx.intensity, ctx.particles, face);
    if (active) {
      for (const e of ctx.events) {
        if (e.type !== 'heart') continue;
        const c = ctx.map(e.center);
        const finalScale = Math.max(ctx.view.len(e.size) * 2.2, ctx.view.unit * 0.32);
        const anchor: Anchor = { x: c.x, y: c.y, scale: finalScale * 0.2, angle: 0 };
        const tag = Math.floor(Math.random() * 1e9) + 1;
        const petals: Particle[] = [];
        const N = Math.round(320 * Math.max(ctx.intensity, 0.4));
        for (let i = 0; i < N; i++) {
          let ox: number;
          let oy: number;
          if (i < N * 0.55) {
            const p = heartPoint((i / (N * 0.55)) * Math.PI * 2);
            ox = p.x;
            oy = p.y;
          } else {
            do {
              ox = rand(-1, 1);
              oy = rand(-1, 1);
            } while (!insideHeart(ox, oy));
          }
          const [b, tip] = pick(HEART_COLORS);
          const p = ctx.particles.spawn({
            sprite: petalSprite(b, tip),
            additive: false,
            x: c.x + rand(-20, 20),
            y: c.y + rand(-20, 20),
            size: rand(10, 18) * (ctx.view.unit / 700),
            max: LIFE + rand(0, 2.5),
            rot: rand(0, Math.PI * 2),
            vrot: rand(-1, 1),
            flutter: 0.4,
            target: { anchor, ox, oy, k: 30, shrink: false },
            tag,
          });
          if (p) petals.push(p);
        }
        this.hearts.push({ anchor, t0: t, finalScale, tag, petals, released: false });
        this.count++;
        ctx.sfx('heart');
      }
    }
    for (const h of this.hearts) {
      const s = (t - h.t0) / 1000;
      h.anchor.scale = h.finalScale * (0.2 + 0.8 * easeOutBack(clamp(s / 1.3)));
      h.anchor.angle = Math.sin(s * 2) * 0.04;
      // heartbeat
      h.anchor.scale *= 1 + 0.04 * Math.max(0, Math.sin(s * 7)) ** 8;
      if (s > 1 && s < 3.6 && Math.random() < 0.7 * ctx.intensity) {
        const p = heartPoint(rand(0, Math.PI * 2));
        const [b, tip] = pick(HEART_COLORS);
        ctx.particles.spawn({
          sprite: petalSprite(b, tip),
          additive: false,
          x: h.anchor.x + p.x * h.anchor.scale,
          y: h.anchor.y + p.y * h.anchor.scale,
          vx: p.x * 60,
          vy: p.y * 60 + 20,
          gravity: 50,
          turb: 60,
          flutter: 0.8,
          size: rand(6, 11),
          max: rand(1.5, 2.5),
          vrot: rand(-3, 3),
        });
      }
      if (s > 3.6 && !h.released) {
        h.released = true;
        for (const p of h.petals) {
          if (!p.alive || p.tag !== h.tag || !p.target) continue;
          const dx = p.x - h.anchor.x;
          const dy = p.y - h.anchor.y;
          const l = Math.hypot(dx, dy) || 1;
          p.target = null;
          p.vx = (dx / l) * rand(60, 260);
          p.vy = (dy / l) * rand(60, 260) - 40;
          p.gravity = 90;
          p.turb = 80;
          p.flutter = 0.85;
          p.life = Math.min(p.life, rand(1.5, 2.8));
        }
        for (let i = 0; i < 40 * ctx.intensity; i++) {
          const a = rand(0, Math.PI * 2);
          ctx.particles.spawn({ sprite: starSprite('#ffd6e8'), x: h.anchor.x, y: h.anchor.y, vx: Math.cos(a) * rand(100, 400), vy: Math.sin(a) * rand(100, 400), drag: 2, size: rand(6, 14), max: rand(0.8, 1.6) });
        }
      }
    }
    this.hearts = this.hearts.filter((h) => (t - h.t0) / 1000 < LIFE + 1);
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    this.lanterns.render(g, ctx);
    this.fingerHearts.render(g);
    for (const h of this.hearts) {
      const s = (ctx.t - h.t0) / 1000;
      const a = clamp(s / 0.5) * (1 - clamp((s - 3.4) / 1.2));
      if (a <= 0) continue;
      radialGlow(g, h.anchor.x, h.anchor.y, h.anchor.scale * 1.6, '#ff5c9a', 0.45 * a);
      g.save();
      g.translate(h.anchor.x, h.anchor.y);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.25 * a;
      g.fillStyle = '#ff8fc0';
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const p = heartPoint((i / 60) * Math.PI * 2);
        if (i === 0) g.moveTo(p.x * h.anchor.scale, p.y * h.anchor.scale);
        else g.lineTo(p.x * h.anchor.scale, p.y * h.anchor.scale);
      }
      g.fill();
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const L = this.lanterns;
    if (L.phase === 'held') return { text: L.lift > 0.05 ? 'Lift… let it go…' : 'Slowly lift both hands to release the lantern', progress: L.liftProgress, step: 2, focus: L.heldPos };
    if (L.busy) return { text: 'Both palms open… a lantern is coming', progress: L.holdProgress, step: 2 };
    if (L.festival) return { text: '🏮 The lantern festival · both palms to send another wish · two fists to end it', progress: null, step: 2, done: true, handsFree: true };
    if (this.hearts.length) return { text: 'A heart of petals blooms for you ♥', progress: null, step: 3, done: true };
    if (ctx.t - this.lastFingerHeart < 2500) return { text: 'Finger heart! ♥ Make more, with either hand', progress: null, step: 1, done: true };
    if (!ctx.hands.left && !ctx.hands.right) return { text: 'Show your hands to the camera', progress: null, step: 0 };
    if (!ctx.hands.left || !ctx.hands.right) return { text: 'Cross your thumb over your index finger for a finger heart ♥ — or show both hands', progress: null, step: 0 };
    const p = ctx.gestures.holdProgress;
    if (p > 0) return { text: 'Heart detected — hold it…', progress: p, step: 2 };
    return { text: this.count ? 'Make another heart ♥' : 'Hand-heart for petals · both open palms for a lantern', progress: null, step: 0 };
  }
}
