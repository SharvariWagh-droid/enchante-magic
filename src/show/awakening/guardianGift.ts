/**
 * A surprise: now and then (about two awakenings in five) a guardian leaves you a
 * gift as it goes: a glowing token of its element (an ember feather, a pearl of
 * the deep, a seed of light, a snow crystal, a spark) floats down to you,
 * turning slowly, and bursts into its element's magic, and Pip is delighted.
 */
import { clamp, rand } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { emberSprite, frostFlake } from '../../effects/elementFx';
import { crystalSprite, dropSprite, glowSprite, leafSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { AwakenElement } from '../fairy/personality';
import type { FrameContext } from '../types';

/** how often a guardian leaves a gift */
export const GIFT_CHANCE = 0.4;
const FLOAT_S = 2.4;

const GIFT: Record<AwakenElement, { colour: string; light: string }> = {
  fire: { colour: '#ffb04a', light: '#fff0c8' },
  water: { colour: '#7fe3ff', light: '#e8fbff' },
  nature: { colour: '#a8ff8a', light: '#f4ffe0' },
  ice: { colour: '#cfeeff', light: '#ffffff' },
  lightning: { colour: '#c9b8ff', light: '#f4efff' },
};

export class GuardianGift {
  private el: AwakenElement | null = null;
  private at = 0;
  private x = 0;
  private y = 0;
  private burst = false;

  get active() {
    return this.el !== null;
  }

  reset() {
    this.el = null;
  }

  /** maybe leave a gift (the dice are rolled here: `roll` for tests) */
  offer(el: AwakenElement, t: number, roll = Math.random()) {
    if (roll >= GIFT_CHANCE) return false;
    this.el = el;
    this.at = t;
    this.burst = false;
    return true;
  }

  update(ctx: FrameContext) {
    const el = this.el;
    if (!el) return;
    const v = ctx.view;
    const k = (ctx.t - this.at) / 1000 / FLOAT_S;
    // from high above the middle, down toward you, swaying like a falling leaf
    this.x = v.w * 0.5 + Math.sin(k * 5.5) * v.unit * 0.08 * (1 - k);
    this.y = v.h * (0.12 + 0.48 * (1 - (1 - k) * (1 - k)));
    const g = GIFT[el];
    if (k < 1 && Math.random() < ctx.dt * 14)
      ctx.particles.spawn({ sprite: starSprite(g.light), x: this.x + rand(-8, 8), y: this.y + rand(-8, 8), vx: rand(-15, 15), vy: rand(-10, 20), size: rand(4, 8), max: rand(0.5, 0.9), additive: true });
    if (k >= 1 && !this.burst) {
      this.burst = true;
      ctx.sfx('sparkle', 0.9);
      ctx.sfx('chime', 0.6);
      ctx.fairy({ kind: 'magic', key: `gift:${el}` as const });
      const n = Math.round(36 * ctx.intensity + 14);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
        const sp = rand(110, 300) * (v.unit / 700);
        const base = { x: this.x, y: this.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, drag: 1.4, max: rand(1, 1.8), rot: rand(0, 6.28), vrot: rand(-3, 3) };
        const size = rand(8, 15) * (v.unit / 700);
        switch (el) {
          case 'fire':
            ctx.particles.spawn({ ...base, sprite: emberSprite(), size, additive: true, gravity: -40 });
            break;
          case 'water':
            ctx.particles.spawn({ ...base, sprite: i % 3 ? dropSprite('#9fe9ff') : glowSprite('#bff4ff'), size, gravity: 160, alpha: 0.85 });
            break;
          case 'nature':
            ctx.particles.spawn({ ...base, sprite: i % 2 ? leafSprite('#7fdc5a') : petalSprite('#ffd0e4', '#ffffff'), size: size * 1.2, gravity: 50, flutter: 0.8, turb: 40 });
            break;
          case 'ice':
            ctx.particles.spawn({ ...base, sprite: frostFlake(), size, additive: true, gravity: 40 });
            break;
          case 'lightning':
            ctx.particles.spawn({ ...base, sprite: i % 2 ? glowSprite('#b9a8ff') : starSprite('#ffffff'), size, additive: true, twinkle: 6 });
            break;
        }
      }
    }
    if (k > 1.4) this.el = null;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const el = this.el;
    if (!el) return;
    const k = (ctx.t - this.at) / 1000 / FLOAT_S;
    const v = ctx.view;
    const pop = k < 1 ? clamp(k * 4) : clamp(1 - (k - 1) / 0.25);
    if (pop <= 0) return;
    const gi = GIFT[el];
    const r = v.unit * 0.045 * (k < 1 ? 1 : 1 + (k - 1) * 3);
    g.save();
    radialGlow(g, this.x, this.y, r * 3.2, gi.colour, 0.55 * pop);
    g.globalAlpha = pop;
    g.translate(this.x, this.y);
    g.rotate(Math.sin(ctx.t / 400) * 0.4);
    g.globalCompositeOperation = 'lighter';
    g.drawImage(crystalSprite(gi.colour), -r, -r * 1.3, r * 2, r * 2.6);
    g.drawImage(starSprite(gi.light), -r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    g.restore();
  }
}
