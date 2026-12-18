/**
 * LIGHTNING — the Storm Awakening. Raise BOTH open palms and hold them up:
 * storm clouds roll in over the room, rain slants down, lightning forks
 * across the sky, and an electric portal tears open above you… out of it
 * bursts the THUNDERBIRD, storm-dark wings crackling with electricity. It
 * dives at you, swoops around and climbs back into the clouds.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { lightningTree, strokeArc } from '../../effects/elementFx';
import { cachedSprite, glowSprite, starSprite } from '../../effects/sprites';
import { PhoenixLink, preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
import { drawAurelion, THUNDERBIRD } from './aurelion';
import type { PalmTrail } from './motion';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** a soft storm-cloud puff (dark, or lit from inside by a flash) */
function cloudSprite(lit: boolean) {
  return cachedSprite(`storm-cloud:${lit}`, 128, (g, s) => {
    const cg = g.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s / 2);
    if (lit) {
      cg.addColorStop(0, 'rgba(200,200,255,1)');
      cg.addColorStop(0.6, 'rgba(120,120,200,0.6)');
    } else {
      cg.addColorStop(0, 'rgba(50,48,80,1)');
      cg.addColorStop(0.6, 'rgba(30,28,56,0.66)');
    }
    cg.addColorStop(1, 'rgba(20,18,40,0)');
    g.fillStyle = cg;
    g.fillRect(0, 0, s, s);
  });
}

/** seconds both palms must stay up */
const HOLD_S = 1.4;

interface Bolt {
  paths: Vec2[][];
  born: number;
  life: number;
  width: number;
}

function bezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

export class LightningScene implements AwakenScene {
  readonly element = 'lightning' as const;
  readonly title = 'THE THUNDERBIRD';
  readonly subtitle = 'Keeper of the Storm · awakened';
  readonly color = '#9fd0ff';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 1.8;
  readonly flightS = 6.5;
  readonly hint = 'Secret level: raise BOTH open palms above your shoulders and hold them up!';

  private hold = 0;
  private bolts: Bolt[] = [];
  private nextBolt = 0;
  private flash = 0;
  private flap = 0;
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = 0;
  private facing = 1;
  private trail: Vec2[] = [];
  private screamed = false;
  /** the 3D bird on the WebGL layer (storm palette); the 2D drawing is the fallback */
  private gl: PhoenixLink | null = null;

  reset() {
    this.hold = 0;
    this.bolts = [];
    this.flash = 0;
    this.trail = [];
    this.screamed = false;
    this.gl?.dispose();
    this.gl = null;
  }

  /** both palms open and up in the top half of the picture, held for a moment */
  progress(_trail: PalmTrail, f: AwakenFrame) {
    const { ctx } = f;
    const up = (side: 'left' | 'right') => {
      const h = ctx.hands[side];
      if (!h || h.stale || (h.features.shape !== 'open' && h.features.shape !== 'spread')) return false;
      return ctx.map(h.palm).y < ctx.view.h * 0.5;
    };
    if (up('left') && up('right')) this.hold += ctx.dt;
    else this.hold = Math.max(0, this.hold - ctx.dt * 1.5);
    return clamp(this.hold / HOLD_S);
  }

  private portal(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.24 };
  }

  private size(f: AwakenFrame, e: number) {
    const full = f.ctx.view.unit * 1.0;
    return e < this.emergeS ? full * lerp(0.25, 1, easeOutCubic(e / this.emergeS)) : full;
  }

  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const c = this.portal(f);
    if (e < this.emergeS) {
      // bursts out of the portal toward you
      const q = easeOutCubic(e / this.emergeS);
      return { x: c.x, y: c.y + q * v.h * 0.06 };
    }
    // dives low past you, swings round and climbs back up into the storm
    const q = easeInOutCubic(clamp((e - this.emergeS) / this.flightS));
    const p0 = { x: c.x, y: c.y + v.h * 0.06 };
    return bezier(p0, { x: -v.w * 0.15, y: v.h * 0.95 }, { x: v.w * 1.2, y: v.h * 0.85 }, { x: v.w * 0.75, y: -v.h * 0.45 }, q);
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt, env } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    const t = ctx.t;
    this.flash = Math.max(0, this.flash - ctx.dt * 4);
    this.bolts = this.bolts.filter((b) => t - b.born < b.life);
    if (phase === 'tease') this.trail = [];
    if (phase === 'surge') preloadPhoenixGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    // lightning across the sky, more often as the storm grows
    if (phase !== 'tease' && env > 0.3 && t > this.nextBolt) {
      this.nextBolt = t + rand(700, 1900) / (phase === 'surge' ? 1.6 : 1);
      const x = rand(0.05, 0.95) * v.w;
      const a = { x, y: v.h * rand(0.05, 0.15) };
      const b = { x: x + rand(-0.15, 0.15) * v.w, y: v.h * rand(0.55, 1.0) };
      this.bolts.push({ paths: lightningTree(a, b, v.unit * 0.12, 3, Math.random, 6), born: t, life: 260, width: v.unit * 0.006 });
      this.flash = Math.max(this.flash, 0.6);
      ctx.sfx('thunder', 0.35);
    }
    if (phase === 'emerge' && !this.screamed) {
      this.screamed = true;
      this.flash = 1;
      ctx.sfx('thunder', 1);
      // a burst of sparks out of the portal
      const c = this.portal(f);
      for (let i = 0; i < Math.round(50 * k + 20); i++) {
        const a = rand(0, TAU);
        const sp = rand(200, 650);
        ctx.particles.spawn({
          sprite: starSprite(Math.random() < 0.5 ? '#d8f0ff' : '#fff2a0'),
          x: c.x,
          y: c.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: rand(6, 14),
          max: rand(0.5, 1.1),
          drag: 1.4,
          vrot: rand(-6, 6),
        });
      }
    }
    if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const p = this.path(f, e);
      const dx = p.x - this.pos.x;
      const dy = p.y - this.pos.y;
      if (Math.hypot(dx, dy) > 0.5 && this.trail.length) {
        this.heading = Math.atan2(dy, dx);
        if (Math.abs(dx) > 0.5) this.facing = Math.sign(dx);
      }
      this.pos = p;
      this.trail.unshift({ ...p });
      if (this.trail.length > 40) this.trail.pop();
      this.flap += ctx.dt * (e < this.emergeS ? 4 : 7);
      this.gl ??= new PhoenixLink('storm');
      if (this.gl.ready) {
        const fade = phase === 'flight' ? 1 - clamp((pt - (this.flightS - 1.2)) / 1.2) : 1;
        this.gl.update({ x: p.x, y: p.y, heading: this.heading, size: this.size(f, e) * 0.42, e, t: ctx.t / 1000, dt: ctx.dt, alpha: fade });
      }
      // sparks shed from the wings
      if (Math.random() < 2 * k) {
        const S = this.size(f, e);
        ctx.particles.spawn({
          sprite: starSprite('#cfe8ff'),
          x: p.x + rand(-0.25, 0.25) * S,
          y: p.y + rand(-0.12, 0.12) * S,
          vx: -dx * 2 + rand(-40, 40),
          vy: -dy * 2 + rand(-40, 40),
          size: rand(5, 10),
          max: rand(0.3, 0.7),
          drag: 2,
        });
      }
    }
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const a = env * f.behind;
    if (a <= 0.001) return;
    const t = ctx.t / 1000;
    const flash = this.flash * (ctx.reducedMotion ? 0.25 : 1);
    // ---- a storm sky
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(${12 + 60 * flash},${10 + 60 * flash},${34 + 80 * flash},${0.95 * a})`);
    sky.addColorStop(0.6, `rgba(${22 + 40 * flash},${20 + 40 * flash},${52 + 60 * flash},${0.93 * a})`);
    sky.addColorStop(1, `rgba(10,10,26,${0.95 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    // ---- lightning behind the clouds
    for (const b of this.bolts) {
      const k = 1 - (ctx.t - b.born) / b.life;
      for (const [i, p] of b.paths.entries()) strokeArc(g, p, b.width * (i ? 0.5 : 1), '#cfe6ff', k * a);
    }
    // ---- rolling clouds across the top, lit from inside by the flashes
    const grow = phase === 'surge' ? easeOutCubic(clamp(pt / (this.surgeS * 0.7))) : 1;
    for (let layer = 0; layer < 2; layer++) {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const seed = i + layer * 20;
        const r = v.unit * (0.22 + 0.12 * hash(seed)) * (layer ? 1 : 0.8);
        const x = ((((i + 0.5) / n) * v.w + t * (layer ? 14 : 8) + hash(seed + 1) * 80) % (v.w + r * 2)) - r;
        const y = v.h * (layer ? 0.04 : 0.1) * grow + (hash(seed + 2) - 0.5) * v.h * 0.06 - (1 - grow) * v.h * 0.3;
        const lit = flash * (0.4 + 0.6 * hash(seed + 3));
        g.globalAlpha = 0.9 * a;
        g.drawImage(cloudSprite(false), x - r * 1.4, y - r * 0.75, r * 2.8, r * 1.5);
        if (lit > 0.02) {
          g.globalAlpha = lit * a;
          g.drawImage(cloudSprite(true), x - r * 1.4, y - r * 0.75, r * 2.8, r * 1.5);
        }
        g.globalAlpha = 1;
      }
    }
    // ---- the electric portal (opens in the surge, closes behind the bird)
    const open =
      phase === 'surge' ? easeOutCubic(clamp((pt - this.surgeS * 0.3) / (this.surgeS * 0.7))) : phase === 'emerge' ? 1 : phase === 'flight' ? Math.max(0, 1 - pt / 1.2) : 0;
    if (open > 0.01) this.drawPortal(g, f, open * a, t);
  }

  private drawPortal(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    const v = f.ctx.view;
    const c = this.portal(f);
    const R = v.unit * 0.2 * (0.4 + 0.6 * a);
    // a swirling disc of violet-blue energy
    g.save();
    g.translate(c.x, c.y);
    g.scale(1, 0.62);
    const dg = g.createRadialGradient(0, 0, 0, 0, 0, R);
    dg.addColorStop(0, `rgba(230,245,255,${0.9 * a})`);
    dg.addColorStop(0.3, `rgba(120,160,255,${0.75 * a})`);
    dg.addColorStop(0.8, `rgba(90,50,200,${0.55 * a})`);
    dg.addColorStop(1, 'rgba(60,30,160,0)');
    g.fillStyle = dg;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const ang = -t * 3 + (k / 4) * TAU + u * 3;
        const r = R * (0.15 + 0.85 * u);
        if (i === 0) g.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else g.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      g.strokeStyle = `rgba(200,225,255,${0.45 * a})`;
      g.lineWidth = v.unit * 0.005;
      g.stroke();
    }
    g.restore();
    // a crackling rim: short arcs around the edge, new every frame
    for (let i = 0; i < 7; i++) {
      const a0 = rand(0, TAU);
      const a1 = a0 + rand(0.3, 0.8);
      const p0 = { x: c.x + Math.cos(a0) * R, y: c.y + Math.sin(a0) * R * 0.62 };
      const p1 = { x: c.x + Math.cos(a1) * R * rand(0.95, 1.25), y: c.y + Math.sin(a1) * R * 0.62 * rand(0.95, 1.25) };
      strokeArc(g, lightningTree(p0, p1, R * 0.25, 0, Math.random, 3)[0], v.unit * 0.003, '#dff0ff', a);
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.6 * a;
    const gr = R * 2.2;
    g.drawImage(glowSprite('#8fb8ff'), c.x - gr, c.y - gr * 0.62, gr * 2, gr * 1.24);
    g.restore();
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const t = ctx.t / 1000;
    if ((phase === 'emerge' || phase === 'flight') && this.trail.length > 1) {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const S = this.size(f, e);
      // jagged electric streamers along the flight path
      if (this.trail.length > 4) {
        for (let s = 0; s < 2; s++) {
          // a light crackle (small jitter) on two streamers, every other trail point
          const pts = this.trail.filter((_, i) => i % 2 === 0).map((p) => ({ x: p.x + (Math.random() - 0.5) * S * 0.012, y: p.y + (Math.random() - 0.5) * S * 0.012 + (s ? S * 0.04 : -S * 0.04) }));
          strokeArc(g, pts, S * 0.006, '#bfe0ff', 0.6);
        }
      }
      g.save();
      g.translate(this.pos.x, this.pos.y);
      g.scale(this.facing, 1);
      g.rotate(clamp(Math.sin(this.heading), -0.5, 0.5));
      const spread = clamp(e / (this.emergeS * 0.8));
      // the 3D Thunderbird is on the WebGL layer once it has loaded
      if (!this.gl?.ready) drawAurelion(g, S, { t, flap: this.flap, spread, glow: phase === 'emerge' ? 1 - pt / this.emergeS : 0.4 }, THUNDERBIRD);
      // electricity jumping between the wing and the body now and then
      if (Math.random() < 0.35) {
        const p0 = { x: rand(-0.1, 0.1) * S, y: rand(-0.05, 0.05) * S };
        const p1 = { x: rand(-0.3, 0.1) * S, y: rand(-0.35, 0.3) * S };
        strokeArc(g, lightningTree(p0, p1, S * 0.06, 1, Math.random, 4)[0], S * 0.004, '#e6f4ff', 0.9);
      }
      g.restore();
    }
    // slanting rain over the whole picture (thin, translucent)
    if (env > 0.01) {
      const n = Math.round((60 + 80 * ctx.intensity) * env);
      g.save();
      g.strokeStyle = `rgba(190,210,255,${0.28 * env})`;
      g.lineWidth = 1;
      g.beginPath();
      const len = v.h * 0.05;
      for (let i = 0; i < n; i++) {
        const speed = 1.1 + 0.5 * hash(i);
        const y = ((hash(i + 7) + t * speed) % 1) * (v.h + len) - len;
        const span = v.w + 20;
        const x = ((((hash(i + 3) * span - y * 0.25) % span) + span) % span) - 10;
        g.moveTo(x, y);
        g.lineTo(x - len * 0.25, y + len);
      }
      g.stroke();
      g.restore();
      // the whole picture flashes white for an instant with each strike
      const fl = this.flash * (ctx.reducedMotion ? 0.15 : 0.35) * env;
      if (fl > 0.01) {
        g.save();
        g.fillStyle = `rgba(220,232,255,${fl})`;
        g.fillRect(0, 0, v.w, v.h);
        g.restore();
      }
    }
  }
}
