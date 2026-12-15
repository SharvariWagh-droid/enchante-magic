import { VecFilter, clamp, easeOutBack, lerp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { FlowerRenderer } from '../../effects/flowers/FlowerRenderer';
import { SPECIES } from '../../effects/flowers/species';
import { glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import { LM } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface FlowerState {
  species: number;
  bloom: number;
  bornAt: number;
  pos: Vec2 | null;
  R: number;
  bloomed: boolean;
  lastSeen: number;
  fading: number | null;
  transition: { from: number; fromBloom: number; t0: number } | null;
  transforms: number;
}

const TRANSITION_MS = 750;

/**
 * FLOWER — open the flower hand to summon a bud, push the palm toward the
 * camera (or inward) to bloom it, sweep the other hand across to transform it.
 */
export class FlowerTrick implements Trick {
  readonly id = 'flower' as const;
  private f: FlowerState | null = null;
  private pos = new VecFilter(2.2, 0.01);
  private main = new FlowerRenderer();
  private prev = new FlowerRenderer();
  private nextSpecies = 0;

  get speciesName() {
    return this.f ? SPECIES[this.f.species].name : null;
  }

  enter() {}
  exit(ctx: FrameContext) {
    if (this.f) this.release(ctx, false);
  }
  reset() {
    this.f = null;
    this.pos.reset();
  }

  private release(ctx: FrameContext, burst: boolean) {
    const f = this.f;
    if (!f || f.fading !== null) return;
    f.fading = ctx.t;
    ctx.gestures.bloom.reset();
    ctx.gestures.flowerTarget = null;
    if (burst && f.pos) {
      const sp = SPECIES[f.species];
      for (let i = 0; i < 60 * ctx.intensity; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(60, 260);
        ctx.particles.spawn({
          sprite: petalSprite(sp.layers[0]?.base ?? '#b38bff', sp.layers[0]?.tip ?? '#e2d1ff'),
          additive: false,
          x: f.pos.x,
          y: f.pos.y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 60,
          gravity: 90,
          drag: 1.2,
          size: rand(10, 20),
          max: rand(1.4, 2.6),
          flutter: 0.8,
          vrot: rand(-4, 4),
          turb: 60,
        });
      }
    }
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    const side = ctx.settings.flowerHand;
    const h = ctx.hands[side];

    if (active) {
      for (const e of ctx.events) {
        if (e.type === 'summon' && (!this.f || this.f.fading !== null)) {
          this.f = {
            species: this.nextSpecies,
            bloom: 0,
            bornAt: t,
            pos: null,
            R: 40,
            bloomed: false,
            lastSeen: t,
            fading: null,
            transition: null,
            transforms: 0,
          };
          this.pos.reset();
          ctx.gestures.bloom.reset();
          ctx.sfx('summon', 0.7);
        } else if (e.type === 'stroke' && this.f && this.f.fading === null && !this.f.transition) {
          const from = this.f.species;
          this.f.species = (from + 1) % SPECIES.length;
          this.nextSpecies = this.f.species;
          this.f.transition = { from, fromBloom: this.f.bloom, t0: t };
          this.f.transforms++;
          ctx.sfx('transform');
          if (this.f.pos) this.sparkle(ctx, this.f.pos, this.f.R, 45, SPECIES[this.f.species].particles);
        } else if (e.type === 'dismiss' && this.f) {
          this.release(ctx, true);
          ctx.sfx('whoosh');
        }
      }
    }

    const f = this.f;
    if (!f) return;
    if (f.fading !== null) {
      if (t - f.fading > 700) this.f = null;
      return;
    }

    if (h && !h.stale) f.lastSeen = t;
    if (t - f.lastSeen > 1600) {
      this.release(ctx, true);
      return;
    }
    if (h) {
      const up = { x: h.lm[LM.MIDDLE_MCP].x - h.lm[LM.WRIST].x, y: h.lm[LM.MIDDLE_MCP].y - h.lm[LM.WRIST].y };
      const ul = Math.hypot(up.x, up.y) || 1;
      // float just above the fingertips (fingertips sit ~1.4 palm sizes past the
      // palm centre) so the hand stays visible under the flower
      const lift = h.size * (1.15 + 0.75 * (0.62 + 0.38 * f.bloom));
      const anchor = { x: h.palm.x + (up.x / ul) * lift, y: h.palm.y + (up.y / ul) * lift };
      f.pos = this.pos.filter(ctx.map(anchor), t);
      f.R = lerp(f.R, ctx.view.len(h.size) * (0.62 + 0.38 * f.bloom), 0.2);
      ctx.gestures.flowerTarget = { center: anchor, radius: Math.max(h.size * 0.95, 30) };
      // start measuring bloom intent once the bud has settled
      if (!ctx.gestures.bloom.started && t - f.bornAt > 650 && !h.stale) {
        const bodyX = ctx.head ? ctx.head.center.x : ctx.frame.width / 2;
        ctx.gestures.bloom.start(h, bodyX);
      }
    }
    const target = ctx.gestures.bloom.progress;
    f.bloom = lerp(f.bloom, target, clamp(ctx.dt * 3));
    if (!f.bloomed && target >= 0.97) {
      f.bloomed = true;
      ctx.sfx('bloom');
      if (f.pos) this.sparkle(ctx, f.pos, f.R, 70, ['#f3c969', ...SPECIES[f.species].particles]);
    }
    if (f.transition && t - f.transition.t0 > TRANSITION_MS) f.transition = null;

    // floating pollen once blooming
    if (f.pos && f.bloom > 0.4 && Math.random() < 0.5 * ctx.intensity) {
      ctx.particles.spawn({
        sprite: glowSprite(Math.random() < 0.6 ? '#f3c969' : pick(SPECIES[f.species].particles)),
        x: f.pos.x + rand(-f.R * 0.5, f.R * 0.5),
        y: f.pos.y + rand(-f.R * 0.4, f.R * 0.2),
        vx: rand(-15, 15),
        vy: rand(-40, -15),
        size: rand(4, 9),
        max: rand(1.2, 2.4),
        turb: 30,
        drag: 0.3,
        twinkle: 8,
      });
    }
  }

  private sparkle(ctx: FrameContext, p: Vec2, R: number, n: number, colors: string[]) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(40, 200);
      ctx.particles.spawn({
        sprite: Math.random() < 0.5 ? starSprite(pick(colors)) : glowSprite(pick(colors)),
        x: p.x + Math.cos(a) * R * 0.3,
        y: p.y + Math.sin(a) * R * 0.3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 2,
        size: rand(6, 16),
        max: rand(0.7, 1.5),
        vrot: rand(-3, 3),
      });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const f = this.f;
    if (!f || !f.pos) return;
    const { t } = ctx;
    const time = t / 1000;
    const dpr = ctx.view.dpr;
    const appear = easeOutBack(clamp((t - f.bornAt) / 700));
    const fade = f.fading !== null ? 1 - clamp((t - f.fading) / 600) : 1;
    const R = f.R * appear;
    if (R < 2) return;
    const sp = SPECIES[f.species];

    radialGlow(g, f.pos.x, f.pos.y, R * (2 + f.bloom), sp.glow, (0.18 + 0.3 * f.bloom) * fade);
    if (f.bloomed) radialGlow(g, f.pos.x, f.pos.y, R * 1.4, '#f3c969', (0.2 + 0.1 * Math.sin(time * 3)) * fade);

    const pose = { bloom: f.bloom, spin: time * 0.25, roll: Math.sin(time * 0.9) * 0.06, time, stem: true };
    const blit = (canvas: HTMLCanvasElement, alpha: number, scale: number) => {
      const s = (canvas.width / dpr) * scale;
      g.globalAlpha = alpha * fade;
      g.drawImage(canvas, f.pos!.x - s / 2, f.pos!.y - s / 2, s, s);
      g.globalAlpha = 1;
    };
    if (f.transition) {
      const k = clamp((t - f.transition.t0) / TRANSITION_MS);
      const from = SPECIES[f.transition.from];
      blit(this.prev.render(from, R * dpr, { ...pose, bloom: f.transition.fromBloom * (1 - k * 0.6) }), 1 - k, 1 - k * 0.35);
      blit(this.main.render(sp, R * dpr, { ...pose, bloom: Math.max(f.bloom * (0.35 + 0.65 * k), 0) }), k, 0.6 + 0.4 * easeOutBack(k));
      radialGlow(g, f.pos.x, f.pos.y, R * 1.6, '#ffffff', Math.sin(k * Math.PI) * 0.8 * fade);
    } else {
      blit(this.main.render(sp, R * dpr, pose), 1, 1);
    }
    // bud shimmer
    if (f.bloom < 0.3) radialGlow(g, f.pos.x, f.pos.y - R * 0.2, R * 0.7, '#fff4d6', 0.35 * (0.6 + 0.4 * Math.sin(time * 4)) * fade);
  }

  status(ctx: FrameContext): TrickStatus {
    const h = ctx.hands[ctx.settings.flowerHand];
    const f = this.f && this.f.fading === null ? this.f : null;
    if (!f) {
      if (!h) return { text: `Show your ${ctx.settings.flowerHand} hand, palm open`, progress: null, step: 0 };
      return { text: 'Hold your palm open to summon a bud…', progress: ctx.gestures.holdProgress, step: 0 };
    }
    if (!f.bloomed) {
      return { text: 'Push your palm toward the camera (or inward) to bloom', progress: ctx.gestures.bloom.progress, step: 2 };
    }
    return {
      text: `${SPECIES[f.species].name} in bloom ✿ sweep your other hand across it to transform (${f.transforms % SPECIES.length + 1}/${SPECIES.length})`,
      progress: null,
      step: 3,
      done: true,
    };
  }
}
