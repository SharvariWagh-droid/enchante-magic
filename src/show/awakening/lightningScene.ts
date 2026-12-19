/**
 * LIGHTNING — the Storm Awakening. Raise BOTH open palms and hold them up:
 * storm clouds roll in over the room, rain slants down, lightning forks
 * across the sky, and an electric portal tears open above you… out of it
 * leaps VOLTHARN, a giant wolf of black crystal with lightning running in the
 * seams of its hide (3D). It gallops across the sky, stops, throws back its
 * head and HOWLS (lightning strikes all around), turns on you and breathes
 * lightning straight at you, then leaps away into the storm.
 * (Without WebGL the 2D storm-cloud wolf plays the same part.)
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { lightningTree, strokeArc } from '../../effects/elementFx';
import { cachedSprite, glowSprite, starSprite } from '../../effects/sprites';
import { drawStormWolf, wolfMouth } from './stormWolf';
import { BeastLink, preloadBeastGL } from '../../gl/beast/beastLink';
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
  /** drawn over the picture (the breath), not behind the clouds */
  front?: boolean;
}

export class LightningScene implements AwakenScene {
  readonly element = 'lightning' as const;
  readonly title = 'VOLTHARN';
  readonly subtitle = 'The Crystal Storm Wolf · awakened';
  readonly color = '#9fd0ff';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 1.8;
  readonly flightS = 8.6;
  readonly hint = 'Secret level: raise BOTH open palms above your shoulders and hold them up!';

  private hold = 0;
  private bolts: Bolt[] = [];
  private nextBolt = 0;
  private flash = 0;
  private pos: Vec2 = { x: 0, y: 0 };
  private facing = 1;
  private trail: Vec2[] = [];
  private screamed = false;
  private howled = false;
  /** the wolf's pose this frame */
  private gait = 0;
  private run = 0;
  private leap = 1;
  private howl = 0;
  private wolfAlpha = 0;
  private breath = 0;
  private breathed = false;
  private nextArc = 0;
  private target: Vec2 = { x: 0, y: 0 };
  private yaw = -0.35;
  private gl: BeastLink | null = null;

  reset() {
    this.gl?.dispose();
    this.gl = null;
    this.breath = 0;
    this.breathed = false;
    this.hold = 0;
    this.bolts = [];
    this.flash = 0;
    this.trail = [];
    this.screamed = false;
    this.howled = false;
    this.wolfAlpha = 0;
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

  /**
   * The wolf's run, in seconds since it appeared: it leaps out of the portal
   * (emerge), lands and gallops left, turns and races across the sky to the
   * right, stops on the clouds and howls, then leaps up into the storm.
   */
  private static readonly RUN_L = 1.1;
  private static readonly RUN_R = 3.0;
  private static readonly HOWL = 7.0;
  private path(f: AwakenFrame, e: number): { p: Vec2; run: number; leap: number; howl: number; alpha: number; breath?: number } {
    const v = f.ctx.view;
    const c = this.portal(f);
    const start = { x: c.x, y: c.y + v.h * 0.14 };
    const left = { x: v.w * 0.2, y: v.h * 0.36 };
    const stand = { x: v.w * 0.64, y: v.h * 0.32 };
    if (e < this.emergeS) {
      const q = easeOutCubic(e / this.emergeS);
      // an arc out of the portal and down onto the clouds
      return { p: { x: c.x, y: lerp(c.y, start.y, q) - Math.sin(q * Math.PI) * v.h * 0.06 }, run: 0, leap: 1 - q * q, howl: 0, alpha: clamp(e / 0.4) };
    }
    const s = e - this.emergeS;
    const L = LightningScene;
    if (s < L.RUN_L) {
      const q = easeInOutCubic(s / L.RUN_L);
      return { p: { x: lerp(start.x, left.x, q), y: lerp(start.y, left.y, q) }, run: 1, leap: 0, howl: 0, alpha: 1 };
    }
    if (s < L.RUN_R) {
      const q = easeInOutCubic((s - L.RUN_L) / (L.RUN_R - L.RUN_L));
      // a bounding run across the sky
      return { p: { x: lerp(left.x, stand.x, q), y: lerp(left.y, stand.y, q) - Math.abs(Math.sin(q * Math.PI * 2)) * v.h * 0.03 }, run: 1 - clamp((q - 0.85) / 0.15) * 0.8, leap: 0, howl: 0, alpha: 1 };
    }
    if (s < L.HOWL) {
      const q = (s - L.RUN_R) / (L.HOWL - L.RUN_R);
      // first the howl, then it turns on you and breathes lightning
      const howl = clamp(q / 0.08) * (1 - clamp((q - 0.4) / 0.08));
      const breath = clamp((q - 0.52) / 0.06) * (1 - clamp((q - 0.92) / 0.06));
      return { p: stand, run: 0, leap: 0, howl, alpha: 1, breath };
    }
    const q = easeInOutCubic(clamp((s - L.HOWL) / (this.flightS - L.HOWL)));
    return { p: { x: lerp(stand.x, v.w * 1.15, q), y: lerp(stand.y, -v.h * 0.3, q) }, run: 0.3, leap: clamp(q * 3), howl: 0, alpha: 1 - clamp((q - 0.6) / 0.4) };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt, env } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    const t = ctx.t;
    this.flash = Math.max(0, this.flash - ctx.dt * 4);
    this.bolts = this.bolts.filter((b) => t - b.born < b.life);
    if (phase === 'tease') this.trail = [];
    if (phase !== 'emerge' && phase !== 'flight') this.wolfAlpha = 0;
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
      const w = this.path(f, e);
      const p = w.p;
      const dx = p.x - this.pos.x;
      if (Math.abs(dx) > 0.8 && this.trail.length) this.facing = Math.sign(dx);
      // it turns on you before it breathes
      else if ((w.breath ?? 0) > 0) this.facing = this.target.x >= p.x ? 1 : -1;
      this.pos = p;
      this.trail.unshift({ ...p });
      if (this.trail.length > 30) this.trail.pop();
      this.run = w.run;
      this.leap = w.leap;
      this.howl = w.howl;
      this.wolfAlpha = w.alpha;
      this.breath = w.breath ?? 0;
      this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.55 };
      if (this.breath > 0 && !this.breathed) {
        this.breathed = true;
        this.flash = 1;
        ctx.sfx('zap', 1);
        ctx.sfx('thunder', 1);
        ctx.fairy({ kind: 'magic', key: 'awaken:lightning-breath' });
      }
      // the lightning breath: fresh forks every few frames, from its jaws to you
      if (this.breath > 0.2 && t > this.nextArc) {
        this.nextArc = t + 70;
        const m = this.gl?.mouth() ?? { x: this.pos.x + this.facing * this.size(f, e) * 0.3, y: this.pos.y - this.size(f, e) * 0.1 };
        const T = { x: this.target.x + rand(-1, 1) * v.unit * 0.06, y: this.target.y + rand(-1, 1) * v.unit * 0.06 };
        this.bolts.push({ paths: lightningTree(m, T, v.unit * 0.08, 3, Math.random, 6), born: t, life: 150, width: v.unit * 0.01, front: true });
        this.flash = Math.max(this.flash, 0.35);
        if (Math.random() < 0.5) ctx.sfx('zap', 0.4);
        for (let i = 0; i < 4 * k; i++) {
          const a = rand(0, TAU);
          const sp = rand(150, 500);
          ctx.particles.spawn({ sprite: starSprite('#dff0ff'), x: T.x, y: T.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(5, 11), max: rand(0.2, 0.5), drag: 1.5, vrot: rand(-6, 6) });
        }
      }
      // a gallop of about two and a half strides a second
      this.gait += ctx.dt * TAU * 2.4 * Math.max(0.2, w.run);
      // THE HOWL: thunder, a flash, and lightning striking all around
      if (w.howl > 0.5 && !this.howled) {
        this.howled = true;
        this.flash = 1;
        ctx.sfx('howl', 1);
        ctx.sfx('thunder', 0.8);
        for (let i = 0; i < 4; i++) {
          const x = rand(0.05, 0.95) * v.w;
          this.bolts.push({ paths: lightningTree({ x, y: v.h * 0.02 }, { x: x + rand(-0.1, 0.1) * v.w, y: v.h * rand(0.7, 1) }, v.unit * 0.14, 3, Math.random, 6), born: t + i * 140, life: 420, width: v.unit * 0.008 });
        }
      }
      // sparks kicked up by its paws
      if (w.run > 0.3 && Math.random() < 1.5 * k) {
        const S = this.size(f, e);
        ctx.particles.spawn({
          sprite: starSprite('#cfe8ff'),
          x: p.x + rand(-0.3, 0.3) * S,
          y: p.y + 0.3 * S,
          vx: -dx * 2 + rand(-60, 60),
          vy: rand(-120, -20),
          gravity: 300,
          size: rand(5, 10),
          max: rand(0.3, 0.7),
          drag: 1.5,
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
      if (b.front) continue;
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
    if (phase === 'surge') preloadBeastGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    // the lightning breath, over everything
    for (const b of this.bolts) {
      if (!b.front) continue;
      const k = 1 - (ctx.t - b.born) / b.life;
      for (const [i, p] of b.paths.entries()) {
        strokeArc(g, p, b.width * (i ? 0.45 : 1), '#9fc8ff', k);
        if (!i) strokeArc(g, p, b.width * 0.35, '#ffffff', k);
      }
    }
    if (this.breath > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const r = v.unit * (0.3 + 0.08 * Math.random());
      g.globalAlpha = 0.6 * this.breath;
      g.drawImage(glowSprite('#9fc8ff'), this.target.x - r, this.target.y - r, r * 2, r * 2);
      g.restore();
    }
    if ((phase === 'emerge' || phase === 'flight') && this.wolfAlpha > 0.01) {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      this.gl ??= new BeastLink('wolf');
      if (this.gl.ready) {
        // side-on, a little toward you; it turns to face you to breathe
        const side = this.facing > 0 ? -0.35 : Math.PI + 0.35;
        const at = this.facing > 0 ? -1.0 : Math.PI + 1.0;
        const want = side + (at - side) * clamp(this.breath * 1.5);
        this.yaw += (want - this.yaw) * Math.min(1, ctx.dt * 6);
        if (Math.abs(want - this.yaw) > 2.5) this.yaw = want;
        this.gl.update({
          x: this.pos.x,
          y: this.pos.y,
          S: this.size(f, e) * 0.62,
          yaw: this.yaw,
          gait: this.gait,
          run: this.run,
          leap: this.leap,
          head: this.howl > 0 ? this.howl : -0.25 * this.breath,
          jaw: Math.max(this.howl * 0.9, this.breath * 0.85),
          glow: Math.max(phase === 'emerge' ? 1 - pt / this.emergeS : 0, this.howl, this.breath),
          t,
          dt: ctx.dt,
          alpha: this.wolfAlpha,
        });
      }
    }
    if ((phase === 'emerge' || phase === 'flight') && this.wolfAlpha > 0.01 && !this.gl?.ready) {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const S = this.size(f, e) * 0.42;
      g.save();
      g.translate(this.pos.x, this.pos.y);
      g.scale(this.facing, 1);
      const glow = phase === 'emerge' ? 1 - pt / this.emergeS : this.howl;
      drawStormWolf(g, S, { gait: this.gait, run: this.run, leap: this.leap, howl: this.howl, t, glow, alpha: this.wolfAlpha });
      // the howl: rings of sound rolling out of its open jaws
      if (this.howl > 0.3) {
        const m = wolfMouth(S, this.howl);
        g.globalCompositeOperation = 'lighter';
        g.lineWidth = Math.max(1, S * 0.006);
        for (let i = 0; i < 3; i++) {
          const k = (t * 1.4 + i / 3) % 1;
          g.strokeStyle = `rgba(190,220,255,${(1 - k) * 0.6 * this.howl})`;
          g.beginPath();
          g.arc(m.x, m.y, S * (0.05 + 0.5 * k), -1.9, -0.2);
          g.stroke();
        }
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
