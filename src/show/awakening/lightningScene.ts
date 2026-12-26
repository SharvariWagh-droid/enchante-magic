/**
 * LIGHTNING — the Storm Awakening. Raise BOTH open palms and hold them up:
 * storm clouds roll in, the sky turns violet-dark over floating ruins, rain
 * slants down, lightning forks across the sky, and an electric portal tears
 * open above you… out of it bursts KAELUM, the STORM GRIFFIN (3D: a lion's
 * body and an eagle's head and great feathered wings, storm-night violet with
 * electric-blue lightning running through it, a hooked silver beak). It sweeps
 * a great loop through the storm, rears up facing you with its wings raised and
 * SCREAMS (lightning strikes all around), dives at you striking you with
 * lightning from its beak, then soars away into the storm.
 * (Without WebGL a 2D bolt of light plays the part.)
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { lightningTree, strokeArc } from '../../effects/elementFx';
import { cachedSprite, glowSprite, starSprite } from '../../effects/sprites';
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
      cg.addColorStop(0, 'rgba(214,228,255,1)');
      cg.addColorStop(0.6, 'rgba(120,140,190,0.6)');
    } else {
      cg.addColorStop(0, 'rgba(52,60,76,1)');
      cg.addColorStop(0.6, 'rgba(32,38,52,0.66)');
    }
    cg.addColorStop(1, 'rgba(20,24,34,0)');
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
  readonly title = 'VAELOR';
  readonly subtitle = 'The Storm Griffin · awakened';
  readonly color = '#9fd0ff';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 1.9;
  readonly flightS = 8.6;
  readonly hint = 'Secret level: raise BOTH open palms above your shoulders and hold them up!';

  private hold = 0;
  private bolts: Bolt[] = [];
  private nextBolt = 0;
  private flash = 0;
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = -Math.PI / 2;
  private trail: Vec2[] = [];
  private screamed = false;
  private howled = false;
  /** the bird's pose this frame */
  private howl = 0;
  private display = 0;
  private dive = 0;
  private birdAlpha = 0;
  private breath = 0;
  private breathed = false;
  private nextArc = 0;
  private target: Vec2 = { x: 0, y: 0 };
  /** KAELUM in real 3D */
  private gl: BeastLink | null = null;
  /** which way the griffin faces (smoothed) and its wing-beat phase */
  private yaw = -Math.PI / 2;
  private flap = 0;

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
    this.birdAlpha = 0;
    this.display = 0;
    this.dive = 0;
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

  /** world px per bird unit: it grows out of the portal, and huge as it dives at you */
  private size(f: AwakenFrame, e: number) {
    const full = f.ctx.view.unit * 0.33;
    const born = e < this.emergeS ? lerp(0.45, 1, easeOutCubic(e / this.emergeS)) : 1;
    return full * born * (1 + 1.1 * this.dive);
  }

  /**
   * KAELUM's show, in seconds since it appeared: it bursts out of the portal
   * (standing in the air, wings raised), sweeps one great loop through the storm,
   * turns to face you and screams, dives at you striking you with lightning, and
   * soars away into the storm.
   */
  private static readonly LOOP = 3.0;
  private static readonly SCREAM = 1.4;
  private static readonly STRIKE = 2.2;
  private path(f: AwakenFrame, e: number): { p: Vec2; howl: number; display: number; dive: number; alpha: number; breath: number } {
    const v = f.ctx.view;
    const c = this.portal(f);
    const L = LightningScene;
    const hang = { x: v.w * 0.5, y: v.h * 0.26 };
    if (e < this.emergeS) {
      const q = easeOutCubic(e / this.emergeS);
      return { p: { x: c.x, y: c.y + v.h * 0.04 * q }, howl: 0, display: 0, dive: 0, alpha: 1, breath: 0 };
    }
    let s = e - this.emergeS;
    if (s < L.LOOP) {
      // one great loop through the storm, out left, along the bottom of the clouds, back over you
      const q = easeInOutCubic(s / L.LOOP);
      const a = -Math.PI / 2 - q * TAU;
      const rx = v.w * 0.32;
      const ry = v.h * 0.12;
      const start = { x: c.x, y: c.y + v.h * 0.04 };
      const p = { x: hang.x + Math.cos(a) * rx, y: hang.y + ry + Math.sin(a) * ry };
      const blend = clamp(q * 4) * (1 - clamp((q - 0.8) / 0.2));
      const end = clamp((q - 0.8) / 0.2);
      return { p: { x: lerp(lerp(start.x, p.x, blend), hang.x, end), y: lerp(lerp(start.y, p.y, blend), hang.y, end) }, howl: 0, display: 0, dive: 0, alpha: 1, breath: 0 };
    }
    s -= L.LOOP;
    if (s < L.SCREAM) {
      // it turns to face you, wings raised high, and screams: lightning all around
      const d = clamp(s / 0.4);
      return { p: { x: hang.x, y: hang.y + Math.sin(s * 3) * v.h * 0.008 }, howl: clamp((s - 0.25) / 0.15) * (1 - clamp((s - L.SCREAM + 0.2) / 0.2)), display: d, dive: 0, alpha: 1, breath: 0 };
    }
    s -= L.SCREAM;
    if (s < L.STRIKE) {
      // it dives at you, lightning pouring from its beak, and pulls up at the last moment
      const q = s / L.STRIKE;
      const dive = Math.sin(q * Math.PI);
      const T = this.target;
      const p = { x: lerp(hang.x, lerp(hang.x, T.x, 0.7), dive), y: lerp(hang.y, lerp(hang.y, T.y - v.h * 0.12, 0.7), dive) };
      const breath = clamp(q / 0.12) * (1 - clamp((q - 0.82) / 0.12));
      return { p, howl: 0, display: 1 - clamp((q - 0.75) / 0.25), dive, alpha: 1, breath };
    }
    s -= L.STRIKE;
    const rest = Math.max(0.5, this.flightS - L.LOOP - L.SCREAM - L.STRIKE);
    const q = easeInOutCubic(clamp(s / rest));
    return { p: { x: lerp(hang.x, v.w * 1.25, q), y: lerp(hang.y, -v.h * 0.3, q) }, howl: 0, display: 0, dive: 0, alpha: 1 - clamp((q - 0.65) / 0.35), breath: 0 };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt, env } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    const t = ctx.t;
    this.flash = Math.max(0, this.flash - ctx.dt * 4);
    this.bolts = this.bolts.filter((b) => t - b.born < b.life);
    if (phase === 'tease') this.trail = [];
    if (phase !== 'emerge' && phase !== 'flight') this.birdAlpha = 0;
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
      this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.55 };
      const w = this.path(f, e);
      const p = w.p;
      const dx = p.x - this.pos.x;
      const dy = p.y - this.pos.y;
      if (Math.hypot(dx, dy) > 0.8 && this.trail.length) this.heading = Math.atan2(dy, dx);
      this.pos = p;
      this.trail.unshift({ ...p });
      if (this.trail.length > 30) this.trail.pop();
      this.howl = w.howl;
      this.display = w.display;
      this.dive = w.dive;
      this.birdAlpha = w.alpha;
      this.breath = w.breath;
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
        const m = this.gl?.mouth() ?? { x: this.pos.x, y: this.pos.y - this.size(f, e) * 0.6 };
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
      // THE SCREAM: thunder, a flash, and lightning striking all around
      if (w.howl > 0.5 && !this.howled) {
        this.howled = true;
        this.flash = 1;
        ctx.sfx('phoenix', 1.3);
        ctx.sfx('thunder', 0.8);
        for (let i = 0; i < 4; i++) {
          const x = rand(0.05, 0.95) * v.w;
          this.bolts.push({ paths: lightningTree({ x, y: v.h * 0.02 }, { x: x + rand(-0.1, 0.1) * v.w, y: v.h * rand(0.7, 1) }, v.unit * 0.14, 3, Math.random, 6), born: t + i * 140, life: 420, width: v.unit * 0.008 });
        }
      }
      // sparks crackling off its wings
      if (Math.random() < 1.5 * k) {
        const S = this.size(f, e);
        ctx.particles.spawn({
          sprite: starSprite(Math.random() < 0.5 ? '#cfe8ff' : '#ffffff'),
          x: p.x + rand(-1, 1) * S,
          y: p.y + rand(-0.5, 0.5) * S,
          vx: -dx * 2 + rand(-60, 60),
          vy: rand(-40, 80),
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
    sky.addColorStop(0, `rgba(${16 + 70 * flash},${12 + 75 * flash},${34 + 90 * flash},${0.95 * a})`);
    sky.addColorStop(0.55, `rgba(${34 + 45 * flash},${28 + 50 * flash},${70 + 60 * flash},${0.93 * a})`);
    sky.addColorStop(0.82, `rgba(${46 + 40 * flash},${56 + 40 * flash},${70 + 50 * flash},${0.93 * a})`);
    sky.addColorStop(1, `rgba(8,12,18,${0.95 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    // ---- lightning behind the clouds
    for (const b of this.bolts) {
      if (b.front) continue;
      const k = 1 - (ctx.t - b.born) / b.life;
      for (const [i, p] of b.paths.entries()) strokeArc(g, p, b.width * (i ? 0.5 : 1), '#cfe6ff', k * a);
    }
    // ---- floating ruins drifting in the storm
    this.ruins(g, f, a, t, flash);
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

  /**
   * Broken pieces of an ancient sky-temple floating in the storm: rock islands
   * with broken columns and an arch, bobbing slowly, their edges caught by the
   * violet storm light and lit up blue by each flash.
   */
  private ruins(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number, flash: number) {
    const v = f.ctx.view;
    const isles: [number, number, number, number][] = [
      // x, y, size, kind (0 columns, 1 arch, 2 bare rock)
      [0.12, 0.52, 0.2, 0],
      [0.86, 0.46, 0.24, 1],
      [0.32, 0.72, 0.12, 2],
      [0.7, 0.74, 0.14, 0],
      [0.95, 0.78, 0.1, 2],
    ];
    g.save();
    for (const [i, [xu, yu, su, kind]] of isles.entries()) {
      const W = v.unit * su * 1.6;
      const x = v.w * xu;
      const y = v.h * yu + Math.sin(t * 0.5 + i * 1.9) * v.unit * 0.012;
      const top = y;
      // the rock: a flat top tapering to a jagged point below
      g.beginPath();
      g.moveTo(x - W * 0.5, top);
      g.lineTo(x + W * 0.5, top);
      g.lineTo(x + W * 0.36, top + W * 0.18);
      g.lineTo(x + W * 0.14, top + W * 0.42);
      g.lineTo(x + W * 0.03, top + W * 0.62);
      g.lineTo(x - W * 0.1, top + W * 0.38);
      g.lineTo(x - W * 0.32, top + W * 0.22);
      g.closePath();
      const rg = g.createLinearGradient(0, top, 0, top + W * 0.62);
      rg.addColorStop(0, `rgba(${46 + 60 * flash},${42 + 60 * flash},${74 + 80 * flash},${0.97 * a})`);
      rg.addColorStop(1, `rgba(10,8,22,${0.97 * a})`);
      g.fillStyle = rg;
      g.fill();
      // a rim of storm light along the top
      g.strokeStyle = `rgba(${150 + 80 * flash},${140 + 90 * flash},255,${(0.35 + 0.5 * flash) * a})`;
      g.lineWidth = Math.max(1, W * 0.012);
      g.beginPath();
      g.moveTo(x - W * 0.5, top);
      g.lineTo(x + W * 0.5, top);
      g.stroke();
      // the stonework on top
      g.fillStyle = `rgba(${58 + 70 * flash},${54 + 70 * flash},${88 + 80 * flash},${0.97 * a})`;
      if (kind === 0) {
        const cols = 4;
        for (let c = 0; c < cols; c++) {
          const cx = x - W * 0.36 + (c / (cols - 1)) * W * 0.72;
          const h = W * (0.25 + 0.3 * hash(i * 7 + c)) * (c === 2 ? 0.45 : 1);
          g.fillRect(cx - W * 0.03, top - h, W * 0.06, h);
          g.fillRect(cx - W * 0.045, top - h - W * 0.02, W * 0.09, W * 0.025);
        }
      } else if (kind === 1) {
        const h = W * 0.45;
        const th = W * 0.07;
        g.fillRect(x - W * 0.3, top - h, th, h);
        g.fillRect(x + W * 0.3 - th, top - h * 0.8, th, h * 0.8);
        g.beginPath();
        g.arc(x, top - h, W * 0.3, Math.PI, Math.PI * 1.78);
        g.arc(x, top - h, W * 0.3 - th, Math.PI * 1.78, Math.PI, true);
        g.closePath();
        g.fill();
      }
      // a few glowing runes, faint violet
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = a * (0.35 + 0.25 * Math.sin(t * 1.5 + i));
      const r = W * 0.06;
      g.drawImage(glowSprite('#a68cff'), x - r * 2 + W * 0.1, top + W * 0.12 - r * 2, r * 4, r * 4);
      g.restore();
    }
    g.restore();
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
    dg.addColorStop(0.8, `rgba(70,110,220,${0.55 * a})`);
    dg.addColorStop(1, 'rgba(40,80,180,0)');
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
    if ((phase === 'emerge' || phase === 'flight') && this.birdAlpha > 0.01) {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      this.gl ??= new BeastLink('griffin');
      if (this.gl.ready) {
        // it faces the way it flies; rears up facing you to scream
        const want = this.display > 0.3 ? -Math.PI / 2 + 0.55 : Math.cos(this.heading) >= 0 ? 0.2 : Math.PI - 0.2;
        let d = want - this.yaw;
        while (d > Math.PI) d -= TAU;
        while (d < -Math.PI) d += TAU;
        this.yaw += d * Math.min(1, ctx.dt * 5);
        this.flap += ctx.dt * (this.display > 0.3 ? 4.5 : 6.5);
        const S = this.size(f, e) * 1.3;
        this.gl.update({
          x: this.pos.x,
          y: this.pos.y,
          S,
          yaw: this.yaw,
          gait: 0,
          run: 0,
          leap: 0.7 * (1 - this.display),
          rear: 0.45 * this.display,
          head: this.howl > 0 ? this.howl : this.breath > 0 ? -0.2 : 0,
          jaw: Math.max(this.howl, this.breath * 0.8),
          flap: this.flap,
          wings: 1,
          glow: 0.4 + 0.6 * Math.max(this.howl, this.breath),
          t,
          dt: ctx.dt,
          alpha: this.birdAlpha,
        });
      } else {
        // without WebGL: a bolt of living light where the bird would be
        const S = this.size(f, e);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = this.birdAlpha * (0.8 + 0.2 * Math.random());
        g.drawImage(glowSprite('#9fc8ff'), this.pos.x - S * 1.4, this.pos.y - S * 1.4, S * 2.8, S * 2.8);
        g.restore();
        for (let i = 0; i < 3; i++) {
          const a0 = rand(0, TAU);
          strokeArc(g, lightningTree(this.pos, { x: this.pos.x + Math.cos(a0) * S * 1.6, y: this.pos.y + Math.sin(a0) * S * 1.2 }, S * 0.3, 0, Math.random, 4)[0], Math.max(1, S * 0.02), '#dff0ff', this.birdAlpha);
        }
      }
      // the scream: rings of sound rolling out of its beak
      if (this.howl > 0.3) {
        const m = this.gl?.mouth() ?? { x: this.pos.x, y: this.pos.y - this.size(f, e) * 0.6 };
        const S = this.size(f, e);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineWidth = Math.max(1.5, S * 0.012);
        for (let i = 0; i < 3; i++) {
          const k = (t * 1.4 + i / 3) % 1;
          g.strokeStyle = `rgba(190,220,255,${(1 - k) * 0.6 * this.howl})`;
          g.beginPath();
          g.arc(m.x, m.y, S * (0.1 + 1.2 * k), 0.2, Math.PI - 0.2);
          g.stroke();
        }
        g.restore();
      }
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
