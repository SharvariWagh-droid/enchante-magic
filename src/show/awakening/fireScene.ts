/**
 * FIRE — the Phoenix Awakening. Circle the casting hand: the flames spread
 * into a burning sky and a giant vortex behind you. Cut through it: it splits
 * open on a blade of light and AURELION, the ancient phoenix, unfolds her
 * wings and flies across the stage.
 */
import { realFlame } from '../../effects/fireTex';
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { emberSprite, flameTongue } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import { drawAurelion, drawFlameTail } from './aurelion';
import { circleTurns, type PalmTrail } from './motion';
import { PhoenixLink, preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
/** deterministic per-index noise in 0..1 */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function bezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

export class FireScene implements AwakenScene {
  readonly element = 'fire' as const;
  readonly title = 'AURELION';
  readonly subtitle = 'The Ancient Phoenix · awakened';
  readonly color = '#ffb347';
  readonly surgeS = 2.8;
  readonly needsCut = true;
  readonly emergeS = 2.4;
  readonly flightS = 7.5;
  readonly hint = 'Secret level: move your casting hand in a big circle!';

  private trail: Vec2[] = [];
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = 0;
  private facing = 1;
  private flap = 0;
  private split = 0;
  /** Aurelion in real 3D (WebGL), while she is on stage */
  private gl: PhoenixLink | null = null;

  reset() {
    this.trail = [];
    this.split = 0;
    this.gl?.dispose();
    this.gl = null;
  }

  progress(trail: PalmTrail, f: AwakenFrame) {
    return clamp(circleTurns(trail.samples, f.ctx.view.unit) / 1.25);
  }

  private centre(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.42 };
  }

  private ringR(f: AwakenFrame) {
    return f.ctx.view.unit * 0.36;
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const k = ctx.intensity;
    const c = this.centre(f);
    const R = this.ringR(f);
    const v = ctx.view;
    // load the 3D phoenix while the vortex burns, so she is ready to fly out of it
    if (phase === 'surge' || phase === 'cut' || phase === 'split') preloadPhoenixGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    if (phase === 'split') this.split = easeInOutCubic(clamp(pt / 0.9));
    else if (phase === 'emerge' || phase === 'flight') this.split = 1;
    else if (phase === 'after' || phase === 'idle' || phase === 'tease') this.split = Math.max(0, this.split - ctx.dt);

    // embers spiral into the vortex while it burns
    if ((phase === 'surge' || phase === 'cut') && Math.random() < 0.9 * k) {
      const a = rand(0, TAU);
      const r = R * rand(1.1, 1.8);
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: c.x + Math.cos(a) * r,
        y: c.y + Math.sin(a) * r,
        vx: -Math.sin(a) * 140 - Math.cos(a) * 60,
        vy: Math.cos(a) * 140 - Math.sin(a) * 60,
        size: rand(4, 10),
        max: rand(0.8, 1.6),
        twinkle: 8,
      });
    }

    if (phase === 'emerge' || phase === 'flight') {
      // she comes out of the light, then sweeps across the stage and away
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      let p: Vec2;
      if (e < this.emergeS) {
        const q = easeOutCubic(e / this.emergeS);
        p = { x: c.x, y: c.y - q * v.unit * 0.05 };
      } else {
        const q = clamp((e - this.emergeS) / this.flightS);
        const p0 = { x: c.x, y: c.y - v.unit * 0.05 };
        p = bezier(p0, { x: v.w * 1.05, y: v.h * 0.85 }, { x: -v.w * 0.05, y: v.h * 0.75 }, { x: -v.w * 0.35, y: v.h * 0.05 }, easeInOutCubic(q));
      }
      const dx = p.x - this.pos.x;
      const dy = p.y - this.pos.y;
      if (Math.hypot(dx, dy) > 0.5) {
        this.heading = Math.atan2(dy, dx);
        if (Math.abs(dx) > 0.5) this.facing = Math.sign(dx);
      }
      this.pos = p;
      this.trail.unshift({ ...p });
      if (this.trail.length > 46) this.trail.pop();
      this.flap += ctx.dt * (e < this.emergeS ? 3 : 6.5);
      this.gl ??= new PhoenixLink();
      if (this.gl.ready) {
        const fade = phase === 'flight' ? 1 - clamp((pt - (this.flightS - 1.2)) / 1.2) : 1;
        this.gl.update({ x: p.x, y: p.y, heading: this.heading, size: this.size(f, e) * 0.52, e, t: ctx.t / 1000, dt: ctx.dt, alpha: fade });
      }
      // a fiery wake and golden sparkles (the 3D phoenix sheds its own embers)
      const S = this.size(f, e);
      const bx = -Math.cos(this.heading);
      const by = -Math.sin(this.heading);
      for (let i = 0; i < (this.gl.ready ? 0 : Math.round(2 * k + 1)); i++) {
        ctx.particles.spawn({
          sprite: flameTongue(Math.random() < 0.2 ? 2 : Math.random() < 0.6 ? 1 : 0),
          x: p.x + bx * S * 0.22 + rand(-S, S) * 0.06,
          y: p.y + by * S * 0.22 + rand(-S, S) * 0.05,
          vx: -dx * 2 + rand(-30, 30),
          vy: -dy * 2 + rand(-60, 0),
          size: S * rand(0.05, 0.09),
          grow: 0.5,
          max: rand(0.4, 0.8),
          drag: 1.5,
          rot: 0,
          vrot: 0,
        });
      }
      if (Math.random() < 0.8 * k)
        ctx.particles.spawn({
          sprite: starSprite('#ffe9a8'),
          x: p.x + rand(-S, S) * 0.3,
          y: p.y + rand(-S, S) * 0.2,
          vx: rand(-40, 40),
          vy: rand(-20, 60),
          size: rand(5, 12),
          max: rand(1, 2),
          gravity: 40,
          twinkle: 10,
          vrot: rand(-4, 4),
        });
    }
  }

  private size(f: AwakenFrame, e: number) {
    const u = f.ctx.view.unit;
    if (e < this.emergeS) return u * lerp(0.2, 0.95, easeOutCubic(e / this.emergeS));
    return u * 1.05;
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    if (env <= 0.001 && phase === 'idle') return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    const a = env * f.behind;
    // ---- a burning sky
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(14,2,6,${0.92 * a})`);
    sky.addColorStop(0.5, `rgba(58,6,10,${0.85 * a})`);
    sky.addColorStop(0.85, `rgba(130,28,8,${0.75 * a})`);
    sky.addColorStop(1, `rgba(200,70,14,${0.7 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    // ---- a wall of flame along the ground
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(14 + 14 * ctx.intensity);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5 + row * 0.5) / n) * v.w;
        const flick = 0.65 + 0.35 * Math.sin(t * (5 + hash(i) * 4) + i * 1.7);
        const h = v.h * (0.22 + 0.2 * hash(i + row * 50)) * flick * env * (row ? 0.75 : 1);
        const w = (v.w / n) * 2.2;
        g.globalAlpha = (row ? 0.55 : 0.75) * f.behind;
        // a steady flame shape per slot that changes ~10×/s (real flicker, not strobing)
        g.drawImage(realFlame(row ? 2 : (i % 3 === 0 ? 0 : 1) as 0 | 1, i * 3 + row + Math.floor(t * 10)), x - w / 2, v.h - h * 1.15, w, h * 1.3);
      }
    }
    g.restore();
    // ---- the vortex
    if (phase === 'surge' || phase === 'cut' || phase === 'split' || (phase === 'emerge' && pt < 1.2)) {
      const grow = phase === 'surge' ? easeOutCubic(pt / this.surgeS) : 1;
      const fade = phase === 'emerge' ? 1 - pt / 1.2 : 1;
      this.drawVortex(g, f, grow * fade, t);
    }
  }

  private drawVortex(g: CanvasRenderingContext2D, f: AwakenFrame, strength: number, t: number) {
    const c = this.centre(f);
    const R = this.ringR(f) * (0.4 + 0.6 * strength);
    const gap = this.split * R * 1.5;
    const k = f.ctx.intensity;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // a deep glowing eye
    const core = R * 0.75;
    g.globalAlpha = 0.4 * strength * f.behind;
    g.drawImage(glowSprite('#ff6a1a'), c.x - core, c.y - core, core * 2, core * 2);
    // a blade of light where it splits
    if (this.split > 0) {
      const lw = R * (0.08 + 0.5 * this.split);
      const lg = g.createLinearGradient(c.x - lw, 0, c.x + lw, 0);
      lg.addColorStop(0, 'rgba(255,200,120,0)');
      lg.addColorStop(0.5, `rgba(255,250,225,${0.95 * f.behind})`);
      lg.addColorStop(1, 'rgba(255,200,120,0)');
      g.globalAlpha = 1;
      g.fillStyle = lg;
      g.fillRect(c.x - lw, c.y - R * 1.7, lw * 2, R * 3.4);
    }
    // spiral arms of fire: long flame streaks stretched along the swirl
    const arms = 6;
    const per = Math.round(10 + 8 * k);
    for (let arm = 0; arm < arms; arm++) {
      for (let i = 0; i < per; i++) {
        const u = i / (per - 1); // 0 inside … 1 outside
        const ang = (arm / arms) * TAU + u * 2.6 - t * 2.1;
        const r = R * (0.28 + 0.95 * u);
        const side = Math.cos(ang) < 0 ? -1 : 1;
        const x = c.x + Math.cos(ang) * r + side * gap;
        const y = c.y + Math.sin(ang) * r * 0.9;
        // tangent of the spiral (direction of the swirl)
        const tang = ang - Math.PI / 2 + 0.35;
        const len = R * (0.22 + 0.28 * u) * (0.8 + 0.4 * hash(arm * 31 + i));
        const wid = len * 0.7;
        const temp = (u < 0.35 ? 2 : u < 0.7 ? 1 : 0) as 0 | 1 | 2;
        g.globalAlpha = (0.55 + 0.4 * (1 - u)) * strength * f.behind;
        g.save();
        g.translate(x, y);
        g.rotate(tang);
        g.drawImage(realFlame(temp, arm * 5 + i + Math.floor(t * 10)), -wid / 2, -len / 2, wid, len);
        g.restore();
      }
    }
    // thin bright swirl lines for motion (not once it splits: they would smear across the gap)
    g.lineCap = 'round';
    for (let arm = 0; arm < (this.split > 0 ? 0 : arms); arm++) {
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const ang = (arm / arms) * TAU + 0.4 + u * 2.6 - t * 2.1;
        const r = R * (0.25 + 1.0 * u);
        const side = Math.cos(ang) < 0 ? -1 : 1;
        const x = c.x + Math.cos(ang) * r + side * gap;
        const y = c.y + Math.sin(ang) * r * 0.9;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.strokeStyle = 'rgba(255,210,120,0.5)';
      g.globalAlpha = 0.22 * strength * f.behind;
      g.lineWidth = Math.max(1, R * 0.012);
      g.stroke();
    }
    g.restore();
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase !== 'emerge' && phase !== 'flight') return;
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    const S = this.size(f, e);
    const spread = clamp(e / (this.emergeS * 0.85));
    if (this.gl?.ready) return; // she is drawn in 3D on the WebGL layer
    drawFlameTail(g, this.trail, S, ctx.t / 1000);
    g.save();
    g.translate(this.pos.x, this.pos.y);
    g.scale(this.facing, 1);
    // nose follows the climb or dive (the x-flip already handles left/right)
    const tilt = clamp(Math.sin(this.heading), -0.5, 0.5);
    g.rotate(tilt);
    drawAurelion(g, S, { t: ctx.t / 1000, flap: this.flap, spread, glow: phase === 'emerge' ? 1 - pt / this.emergeS : 0.3 });
    g.restore();
  }
}
