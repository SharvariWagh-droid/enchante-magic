import { clamp, easeOutCubic, pick, rand } from '../../core/math';
import { drawMagicCircle, lightRays, radialGlow } from '../../effects/draw';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import type { Anchor, Particle } from '../../effects/ParticleSystem';
import { glowSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';
import type { ButterflyTrick } from './ButterflyTrick';

const DURATION = 16;
const CONVERGE = 9.5;
const LOGO = 11;

/** GRAND FINALE — raise both hands: all the magic swirls, then the logo. */
export class FinaleTrick implements Trick {
  readonly id = 'finale' as const;
  private t0: number | null = null;
  private center: Anchor = { x: 0, y: 0, scale: 1, angle: 0 };
  private tag = 0;
  private parts: Particle[] = [];
  private flowerSprites: HTMLCanvasElement[] = [];
  private converged = false;
  private logoPlayed = false;
  played = 0;

  constructor(private butterflies: ButterflyTrick) {}

  get running() {
    return this.t0 !== null;
  }

  enter() {}
  exit() {}
  reset() {
    this.t0 = null;
  }

  private flowers() {
    if (this.flowerSprites.length) return this.flowerSprites;
    for (const id of ['red-rose', 'pink-rose', 'pink-lily', 'stargazer', 'lotus', 'peony', 'sunflower', 'orchid']) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.translate(64, 64);
      drawFlowerAt(g, speciesById(id), 36, { bloom: 1, spin: rand(0, 6), roll: 0, time: 0, stem: false });
      this.flowerSprites.push(c);
    }
    return this.flowerSprites;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    this.center.x = ctx.view.w / 2;
    this.center.y = ctx.view.h / 2;
    this.center.scale = ctx.view.unit;
    if (active) {
      for (const e of ctx.events) {
        if (e.type === 'raise' && this.t0 === null) {
          this.t0 = t;
          this.tag = Math.floor(Math.random() * 1e9) + 1;
          this.parts = [];
          this.converged = false;
          this.logoPlayed = false;
          this.played++;
          ctx.sfx('finale');
        }
      }
    }
    if (this.t0 === null) return;
    const s = (t - this.t0) / 1000;
    if (s > DURATION) {
      this.t0 = null;
      return;
    }
    if (s > 0.6 && s < CONVERGE) {
      const n = Math.round(22 * ctx.intensity);
      for (let i = 0; i < n; i++) this.spawnSwirl(ctx);
      if (Math.random() < 0.06 && this.butterflies.butterflies.length < 30) {
        this.butterflies.spawn(ctx, { x: rand(0, ctx.view.w), y: ctx.view.h + 20 }, null);
      }
    }
    if (s >= CONVERGE && !this.converged) {
      this.converged = true;
      ctx.sfx('whoosh');
      for (const p of this.parts) {
        if (p.alive && p.tag === this.tag && p.orbit) {
          p.orbit.rTarget = 0;
          p.orbit.w *= 1.8;
          p.life = Math.min(p.life, rand(1.2, 1.8));
        }
      }
    }
    if (s >= LOGO && !this.logoPlayed) {
      this.logoPlayed = true;
      ctx.sfx('tiara');
      ctx.sfx('burst', 0.8);
      for (let i = 0; i < 180 * ctx.intensity; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(100, 900);
        ctx.particles.spawn({ sprite: Math.random() < 0.6 ? starSprite(pick(['#f3c969', '#ffffff', '#ffb3d1', '#c8a8ff'])) : glowSprite('#f3c969'), x: this.center.x, y: this.center.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.4, size: rand(6, 18), max: rand(1.5, 3.5), twinkle: 10 });
      }
    }
    if (s > LOGO && Math.random() < 0.5 * ctx.intensity) {
      const [b, tp] = pick(PETAL_COLORS);
      ctx.particles.spawn({ sprite: petalSprite(b, tp), additive: false, x: rand(0, ctx.view.w), y: -20, vy: rand(40, 120), gravity: 30, turb: 80, flutter: 0.85, size: rand(10, 18), max: 5, vrot: rand(-3, 3) });
    }
  }

  private spawnSwirl(ctx: FrameContext) {
    const r = Math.random();
    const orbit = { anchor: this.center, r: rand(0.5, 0.75), rTarget: rand(0.18, 0.48), w: rand(0.8, 1.7), ry: rand(0.55, 0.8) };
    const a = rand(0, Math.PI * 2);
    const base = { x: this.center.x + Math.cos(a) * ctx.view.unit * 0.7, y: this.center.y + Math.sin(a) * ctx.view.unit * 0.5, phase: a, orbit, tag: this.tag, max: rand(5, 9) };
    let p: Particle | null;
    if (r < 0.45) {
      const [b, tp] = pick(PETAL_COLORS);
      p = ctx.particles.spawn({ ...base, sprite: petalSprite(b, tp), additive: false, flutter: 0.8, size: rand(10, 18), vrot: rand(-3, 3) });
    } else if (r < 0.8) {
      p = ctx.particles.spawn({ ...base, sprite: starSprite(pick(['#f3c969', '#ffffff', '#c8a8ff', '#9ad7ff'])), size: rand(6, 16), twinkle: rand(6, 14), vrot: rand(-2, 2) });
    } else if (r < 0.9) {
      p = ctx.particles.spawn({ ...base, sprite: pick(this.flowers()), additive: false, size: rand(28, 52) * (ctx.view.unit / 700), vrot: rand(-1, 1) });
    } else {
      p = ctx.particles.spawn({ ...base, sprite: glowSprite(pick(['#ff6fa8', '#8b5cf6', '#f3c969'])), size: rand(20, 50), alpha: 0.6 });
    }
    if (p) this.parts.push(p);
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.t0 === null) return;
    const s = (ctx.t - this.t0) / 1000;
    const time = ctx.t / 1000;
    const { x, y } = this.center;
    const U = ctx.view.unit;
    const end = 1 - clamp((s - (DURATION - 1.5)) / 1.5);
    // darken slightly so the magic pops
    g.fillStyle = `rgba(10,4,24,${0.45 * clamp(s / 1.5) * end})`;
    g.fillRect(0, 0, ctx.view.w, ctx.view.h);
    if (s < 1.2) radialGlow(g, x, y, U * (0.3 + s), '#fff4d6', (1 - s / 1.2) * 0.9);
    const circleA = clamp(s / 1.2) * (s < LOGO ? 1 : 1 - clamp((s - LOGO) / 2) * 0.6) * end;
    drawMagicCircle(g, x, y, U * 0.42 * easeOutCubic(clamp(s / 1.5)), time * (s > CONVERGE ? 3 : 1), circleA * 0.9, '#f3c969', '#c8a8ff', 0.92);
    drawMagicCircle(g, x, y, U * 0.26 * easeOutCubic(clamp((s - 0.4) / 1.5)), -time * 1.5, circleA * 0.7, '#ffb3d1', '#f3c969', 0.92);
    lightRays(g, x, y, U * 0.9, time, 0.5 * circleA);
    if (s > CONVERGE && s < LOGO + 0.6) {
      const k = clamp((s - CONVERGE) / (LOGO - CONVERGE));
      radialGlow(g, x, y, U * (0.1 + k * 0.5), '#ffffff', k * 0.9);
    }
    if (s > LOGO) {
      const k = clamp((s - LOGO) / 1.2);
      g.save();
      g.globalAlpha = k * end;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const size = Math.round(U * 0.13);
      g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
      const grad = g.createLinearGradient(x - size * 3, y, x + size * 3, y);
      grad.addColorStop(0, '#b8862f');
      grad.addColorStop(0.3, '#fff1c4');
      grad.addColorStop(0.5, '#f3c969');
      grad.addColorStop(0.7, '#fff6e2');
      grad.addColorStop(1, '#b8862f');
      g.shadowColor = 'rgba(243,201,105,0.9)';
      g.shadowBlur = size * 0.4;
      g.fillStyle = grad;
      const sc = 0.92 + 0.08 * easeOutCubic(k);
      g.translate(x, y - size * 0.15);
      g.scale(sc, sc);
      g.fillText('ENCHANTÉ', 0, 0);
      g.shadowBlur = size * 0.2;
      g.font = `italic ${Math.round(size * 0.32)}px "Cormorant Garamond", Georgia, serif`;
      g.fillStyle = '#f7e7c4';
      g.fillText('The Art of Living Magic', 0, size * 0.85);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    if (this.t0 !== null) return { text: 'The Grand Finale ✦', progress: clamp((ctx.t - this.t0) / 1000 / DURATION), step: 3, done: true };
    if (!ctx.hands.left || !ctx.hands.right) return { text: 'Show both hands, then raise them above your head', progress: null, step: 1 };
    const p = ctx.gestures.holdProgress;
    if (p > 0) return { text: 'Hold them up…', progress: p, step: 2 };
    return { text: 'Raise both hands above your head', progress: null, step: 1 };
  }
}
