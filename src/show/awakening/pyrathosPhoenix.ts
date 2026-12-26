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
 *   4.6–10.6 one slow, majestic figure-eight over the volcano, embers streaming
 *            from its wings and tail
 *   10.6–    back before you, wings raised, beating slowly: its guardian pose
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
const LOOP_S = 6;
const SETTLE_S = 1.2;

export class PyrathosPhoenix implements GuardianOverlay {
  private gl: PhoenixLink | null = null;
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = -Math.PI / 2;
  private moved = false;
  private born = false;
  private cried = false;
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
    if (e < LOOP_FROM + LOOP_S) {
      // a slow figure-eight over the volcano, out to the right first
      const q = easeInOutCubic((e - LOOP_FROM) / LOOP_S);
      const a = q * TAU;
      const p = { x: H.x + Math.sin(a) * v.w * 0.3, y: H.y - v.h * 0.04 + Math.sin(2 * a) * v.h * 0.1 };
      const edge = Math.min(clamp((e - LOOP_FROM) / 0.7), clamp((LOOP_FROM + LOOP_S - e) / 0.7));
      return { p: { x: lerp(H.x, p.x, edge), y: lerp(H.y + bob, p.y, edge) }, display: 1 - edge, cry: 0, size: u * (1 + 0.12 * Math.cos(a)) };
    }
    // its guardian pose, before you: wings raised, slow beats, a gentle rise and fall
    const s = e - LOOP_FROM - LOOP_S;
    return { p: { x: H.x, y: H.y + bob }, display: clamp(s / SETTLE_S), cry: 0, size: u };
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
    this.gl ??= new PhoenixLink('fire');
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
