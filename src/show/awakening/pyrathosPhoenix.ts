/**
 * FIRE — PYRATHOS, the eternal phoenix, over the 3D volcano.
 *
 * The very same phoenix as the Never-Ending Hat's (PhoenixGL with the Hat's own
 * 'fire' palette: ember, orange, amber and gold feathers in flame filigree, the
 * hooked beak, the molten amber eye, eleven flame plumes for a tail), drawn on the
 * WebGL layer in front of the volcano. Nothing of it is changed for the Hat.
 *
 *   surge    darkness, embers gather, the ring of fire ignites (the volcano does this)
 *   0–2.6    a fireball in the ring bursts, and it is born out of the flames:
 *            upright, facing you, its wings unfolding wide
 *   2.6–4.6  it raises its head and cries: rings of fire roll out of it
 *   4.6–     it roams the sky: long, sweeping loops and turns from one side of the
 *            night to the other, high over the volcano and low across it, nearer and
 *            farther, embers streaming from its wings and tail
 *   11       a magnificent fire burst: rings of flame and a storm of embers roll out
 *            from it in the sky
 *   after    it climbs away into the night, still whole, and the night closes
 *
 * It is always the whole bird: its aura is a soft glow behind it, never over it,
 * and it never bursts into particles.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { emberSprite, flameTongue } from '../../effects/elementFx';
import { glowSprite } from '../../effects/sprites';
import { PhoenixLink, preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
import type { GuardianOverlay } from './guardian3d';
import type { AwakenFrame } from './types';

const TAU = Math.PI * 2;
export const PHOENIX_EMERGE_S = 2.6;
const CRY_AT = 3.3;
const LOOP_FROM = 4.6;
const EASE_IN_S = 1.2;
/** its great fire burst, in the middle of its flight */
const BURST_AT = 11;

export class PyrathosPhoenix implements GuardianOverlay {
  private gl: PhoenixLink | null = null;
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = -Math.PI / 2;
  private moved = false;
  private born = false;
  private cried = false;
  private burst = false;
  private moment = false;
  private display = 1;
  private cry = 0;
  private alpha = 0;
  private size = 0;
  private leaveAt = -1;

  reset() {
    this.gl?.dispose();
    this.gl = null;
    this.moved = false;
    this.born = false;
    this.cried = false;
    this.burst = false;
    this.moment = false;
    this.alpha = 0;
    this.leaveAt = -1;
  }

  takeMoment() {
    const m = this.moment;
    this.moment = false;
    return m;
  }

  /** where it hovers before you, and where it is born (the ring of fire) */
  private hover(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w * 0.5, y: f.ctx.view.h * 0.4 };
  }
  private birth(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w * 0.5, y: f.ctx.view.h * 0.6 };
  }

  /** its flight, e seconds after it began to emerge */
  private path(f: AwakenFrame, e: number, t: number): { p: Vec2; display: number; cry: number; size: number } {
    const v = f.ctx.view;
    const u = v.unit * 0.34;
    const H = this.hover(f);
    const B = this.birth(f);
    const bob = Math.sin(t * 1.3) * v.h * 0.01;
    if (e < PHOENIX_EMERGE_S) {
      const q = easeOutCubic(clamp((e - 0.4) / (PHOENIX_EMERGE_S - 0.4)));
      return { p: { x: B.x, y: lerp(B.y, H.y, q) }, display: 1, cry: 0, size: u * lerp(0.6, 1, q) };
    }
    if (e < LOOP_FROM) {
      const s = e - CRY_AT;
      const cry = clamp((s + 0.1) / 0.2) * (1 - clamp((s - 0.9) / 0.35));
      return { p: { x: H.x, y: H.y + bob }, display: 1, cry, size: u };
    }
    return this.roam(f, e - LOOP_FROM, bob);
  }

  /**
   * Roaming the sky, s seconds after the cry: a never-repeating, smooth sweep made of
   * slow waves, across nearly the whole width of the sky, high and low, and in depth
   * (it grows as it swoops near and shrinks as it soars far away).
   */
  private roam(f: AwakenFrame, s: number, bob: number) {
    const v = f.ctx.view;
    const u = v.unit * 0.34;
    const H = this.hover(f);
    const a = s * 0.42;
    // (kept inside the frame: wings and tail never leave the sky)
    const x = v.w * 0.5 + v.w * 0.29 * Math.sin(a) + v.w * 0.05 * Math.sin(a * 2.3 + 0.8);
    const y = v.h * 0.36 + v.h * 0.1 * Math.sin(a * 1.6 + 0.4) + v.h * 0.04 * Math.sin(a * 3.1);
    const depth = 0.5 + 0.5 * Math.sin(a * 0.9 - 0.6);
    const edge = easeInOutCubic(clamp(s / EASE_IN_S));
    return {
      p: { x: lerp(H.x, x, edge), y: lerp(H.y + bob, y, edge) },
      display: 1 - edge,
      cry: 0,
      size: u * lerp(1, lerp(0.62, 1.12, depth), edge),
    };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase === 'surge' || phase === 'cut' || phase === 'split') preloadPhoenixGL();
    if (phase !== 'emerge' && phase !== 'flight' && phase !== 'after') {
      this.alpha = 0;
      if (this.gl) {
        this.gl.dispose();
        this.gl = null;
      }
      return;
    }
    const v = ctx.view;
    const k = ctx.intensity;
    const t = ctx.t / 1000;
    const e = phase === 'emerge' ? pt : phase === 'flight' ? PHOENIX_EMERGE_S + pt : this.lastE + ctx.dt;
    if (phase === 'after' && this.leaveAt < 0) this.leaveAt = e;
    let w = this.path(f, phase === 'after' ? this.leaveAt : e, t);
    let alpha = clamp((e - 0.35) / 0.3);
    if (this.leaveAt >= 0) {
      // it goes home: up and away into the night, gathering speed, whole to the last
      const q = easeInOutCubic(clamp((e - this.leaveAt) / 2.6));
      w = { p: { x: lerp(w.p.x, v.w * 0.62, q), y: lerp(w.p.y, -v.h * 0.3, q) }, display: (1 - clamp(q * 3)) * w.display, cry: 0, size: w.size * (1 - 0.35 * q) };
      alpha *= 1 - clamp((q - 0.75) / 0.25);
      if (q >= 1 && this.gl) {
        // gone: its GPU resources go with it
        this.gl.dispose();
        this.gl = null;
      }
    }
    this.lastE = e;
    const dx = w.p.x - this.pos.x;
    const dy = w.p.y - this.pos.y;
    if (this.moved && Math.hypot(dx, dy) > 0.6) this.heading = Math.atan2(dy, dx);
    this.pos = w.p;
    this.moved = true;
    this.display = w.display;
    this.cry = w.cry;
    this.size = w.size;
    this.alpha = alpha;
    const p = w.p;
    const S = w.size;

    if (!this.born && e > 0.35) {
      // born out of the ring of fire: a fountain of flame
      this.born = true;
      ctx.sfx('phoenix', 1);
      ctx.sfx('whoosh', 0.8);
      const B = this.birth(f);
      for (let i = 0; i < Math.round(36 * k + 14); i++) {
        const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
        const sp = rand(200, 560);
        ctx.particles.spawn({ sprite: emberSprite(), x: B.x + rand(-1, 1) * S * 0.3, y: B.y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, size: rand(4, 10), max: rand(0.8, 1.6), drag: 1.1, gravity: 160, twinkle: 8 });
      }
    }
    if (!this.cried && w.cry > 0.5) {
      // THE CRY: head raised, a ring of fire rolls out of it
      this.cried = true;
      this.moment = true;
      ctx.sfx('phoenix', 1.3);
      ctx.sfx('element', 0.7);
      const n = Math.round(30 * k + 14);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        ctx.particles.spawn({ sprite: flameTongue(i % 3 === 0 ? 2 : 1), x: p.x + Math.cos(a) * S * 0.4, y: p.y + Math.sin(a) * S * 0.3, vx: Math.cos(a) * 380, vy: Math.sin(a) * 270, size: v.unit * rand(0.045, 0.08), grow: 1.2, max: rand(0.5, 0.8), drag: 1.8, rot: a + Math.PI / 2, vrot: 0 });
      }
    }
    if (!this.burst && e > BURST_AT && this.leaveAt < 0) {
      // THE FIRE BURST: two rings of flame and a storm of embers roll out from it
      this.burst = true;
      ctx.sfx('burst', 0.9);
      ctx.sfx('phoenix', 1.1);
      const n = Math.round(34 * k + 16);
      for (let ring = 0; ring < 2; ring++) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + ring * 0.09;
          const sp = ring ? 260 : 460;
          ctx.particles.spawn({ sprite: flameTongue(i % 3 === 0 ? 2 : 1), x: p.x + Math.cos(a) * S * 0.3, y: p.y + Math.sin(a) * S * 0.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75, size: v.unit * rand(0.05, 0.09) * (ring ? 0.8 : 1), grow: 1.3, max: rand(0.55, 0.9), drag: 1.6, rot: a + Math.PI / 2, vrot: 0 });
        }
      }
      ctx.particles.spawn({ sprite: glowSprite('#ffb347'), additive: true, x: p.x, y: p.y, size: S * 1.2, grow: 2.2, max: 0.7, alpha: 0.8 });
      for (let i = 0; i < Math.round(40 * k + 14); i++) {
        const a = rand(0, TAU);
        const sp = rand(150, 620);
        ctx.particles.spawn({ sprite: emberSprite(), x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(3, 8), max: rand(0.9, 1.7), drag: 1.2, gravity: 90, twinkle: 8 });
      }
    }
    // embers stream off its wings and its tail (more while it flies), never hiding it
    if (alpha > 0.1) {
      const flying = 1 - this.display;
      const rate = (0.9 + 1.6 * flying) * k;
      let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      const bx = -Math.cos(this.heading);
      const by = -Math.sin(this.heading);
      while (n-- > 0) {
        const tail = Math.random() < 0.5 * flying;
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = tail ? p.x + bx * S * rand(0.5, 1.1) : p.x + side * S * rand(0.4, 1.0);
        const y = tail ? p.y + by * S * rand(0.5, 1.1) : p.y + rand(-0.3, 0.3) * S;
        ctx.particles.spawn({ sprite: emberSprite(), x, y, vx: -dx * 1.5 + rand(-40, 40), vy: rand(-70, 10), size: rand(3, 7), max: rand(0.8, 1.5), turb: 30, twinkle: 8 });
      }
    }
  }
  private lastE = 0;

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase } = f;
    if ((phase !== 'emerge' && phase !== 'flight' && phase !== 'after') || this.alpha <= 0.01) {
      if (this.gl && phase !== 'emerge' && phase !== 'flight' && phase !== 'after') {
        this.gl.dispose();
        this.gl = null;
      }
      return;
    }
    const t = ctx.t / 1000;
    const S = this.size;
    const e = this.lastE;
    // its fiery aura: a warm glow behind the bird (the 2D stage lies under the 3D layer)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = this.alpha * (0.32 + 0.08 * Math.sin(t * 2.3)) * (ctx.reducedMotion ? 0.7 : 1);
    g.drawImage(glowSprite('#ff6a1a'), this.pos.x - S * 1.5, this.pos.y - S * 1.35, S * 3, S * 2.7);
    g.restore();
    if (this.leaveAt >= 0 && this.lastE - this.leaveAt >= 2.6) return;
    // (two eyes: PYRATHOS faces you in its pose; the Hat's phoenix is unchanged)
    this.gl ??= new PhoenixLink('fire', { twoEyes: true });
    if (this.gl.ready) {
      this.gl.update({ x: this.pos.x, y: this.pos.y, heading: this.heading, size: S, e, t, dt: ctx.dt, alpha: this.alpha, display: this.display });
    }
    // the cry: rings of fire rolling out of its beak, the night glowing red for a moment
    if (this.cry > 0.02) {
      const m = this.gl.beakTip() ?? { x: this.pos.x, y: this.pos.y - S * 0.6 };
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.2 + i / 3) % 1;
        g.strokeStyle = `rgba(255,${Math.round(130 + 90 * (1 - k))},60,${(1 - k) * 0.6 * this.cry})`;
        g.lineWidth = Math.max(2, S * 0.03 * (1 - k));
        g.beginPath();
        g.ellipse(m.x, m.y + S * 0.3, S * (0.3 + 2.0 * k), S * (0.18 + 1.1 * k), 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 0.1 * this.cry * (ctx.reducedMotion ? 0.4 : 1);
      g.fillStyle = '#ff4a10';
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    }
  }
}
