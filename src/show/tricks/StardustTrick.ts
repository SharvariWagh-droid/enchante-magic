import { clamp, pick, rand } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import type { Anchor } from '../../effects/ParticleSystem';
import { glowSprite, starSprite } from '../../effects/sprites';
import type { HandSide } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

const COLORS = ['#f3c969', '#ffffff', '#c8a8ff', '#ffb3d1', '#9ad7ff'];

/** STARDUST — pinch to gather stars between your fingers, release to scatter them. */
export class StardustTrick implements Trick {
  readonly id = 'stardust' as const;
  private charge: Record<HandSide, { t0: number; anchor: Anchor } | null> = { left: null, right: null };
  private released = 0;

  enter() {}
  exit() {
    this.charge = { left: null, right: null };
  }
  reset() {
    this.charge = { left: null, right: null };
  }

  update(ctx: FrameContext, active: boolean) {
    if (!active) return;
    const { t } = ctx;
    for (const e of ctx.events) {
      if (e.type !== 'pinch') continue;
      const p = ctx.map(e.point);
      if (e.phase === 'start') {
        this.charge[e.side] = { t0: t, anchor: { x: p.x, y: p.y, scale: 1, angle: 0 } };
        ctx.sfx('sparkle', 0.6);
      } else {
        const c = this.charge[e.side];
        if (!c) continue;
        const amount = clamp((t - c.t0) / 2000, 0.15, 1);
        const h = ctx.hands[e.side];
        const hv = h ? { x: h.vel.x * ctx.view.scale, y: h.vel.y * ctx.view.scale } : { x: 0, y: 0 };
        const n = Math.round((40 + 220 * amount) * ctx.intensity);
        for (let i = 0; i < n; i++) {
          const a = rand(0, Math.PI * 2);
          const v = rand(80, 650) * (0.5 + amount);
          ctx.particles.spawn({
            sprite: Math.random() < 0.7 ? starSprite(pick(COLORS)) : glowSprite(pick(COLORS)),
            x: c.anchor.x,
            y: c.anchor.y,
            vx: Math.cos(a) * v + hv.x * 0.6,
            vy: Math.sin(a) * v + hv.y * 0.6,
            drag: 0.9,
            gravity: 18,
            size: rand(5, 16),
            max: rand(3, 7),
            vrot: rand(-2, 2),
            twinkle: rand(5, 14),
          });
        }
        ctx.sfx('stars', 0.6 + amount);
        this.charge[e.side] = null;
        this.released++;
      }
    }
    for (const side of ['left', 'right'] as HandSide[]) {
      const c = this.charge[side];
      if (!c) continue;
      const pt = ctx.gestures.pinch[side].point;
      if (pt) {
        const p = ctx.map(pt);
        c.anchor.x = p.x;
        c.anchor.y = p.y;
      }
      const amount = clamp((t - c.t0) / 2000);
      // stars stream in toward the fingertips
      const n = Math.round((2 + amount * 5) * ctx.intensity);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const r = rand(60, 160);
        ctx.particles.spawn({
          sprite: starSprite(pick(COLORS)),
          x: c.anchor.x + Math.cos(a) * r,
          y: c.anchor.y + Math.sin(a) * r,
          size: rand(4, 10),
          max: rand(0.5, 0.8),
          target: { anchor: c.anchor, ox: 0, oy: 0, k: 50, shrink: true },
        });
      }
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    for (const side of ['left', 'right'] as HandSide[]) {
      const c = this.charge[side];
      if (!c) continue;
      const amount = clamp((ctx.t - c.t0) / 2000);
      const pulse = 1 + 0.1 * Math.sin(ctx.t / 90);
      radialGlow(g, c.anchor.x, c.anchor.y, (20 + 60 * amount) * pulse, '#c8a8ff', 0.6);
      radialGlow(g, c.anchor.x, c.anchor.y, (8 + 26 * amount) * pulse, '#fff4d6', 0.95);
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const charging = (['left', 'right'] as HandSide[]).find((s) => this.charge[s]);
    if (charging) {
      const amount = clamp((ctx.t - this.charge[charging]!.t0) / 2000);
      return { text: 'Gathering starlight… release to scatter!', progress: amount, step: 2 };
    }
    if (!ctx.hands.left && !ctx.hands.right) return { text: 'Show a hand to the camera', progress: null, step: 0 };
    return { text: this.released ? 'Beautiful ✦ pinch again for more stars' : 'Pinch your thumb and index finger together', progress: null, step: this.released ? 3 : 0, done: this.released > 0 };
  }
}
