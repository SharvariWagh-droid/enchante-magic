/**
 * ICE — the Frost Awakening. Push your palm toward the camera: frost creeps
 * over the picture, the room becomes a frozen night, ice spires rise behind
 * you around a great crystal formation that glows and cracks… and YUKIHIME,
 * a white nine-tailed fox (3D, real fur, tails tipped with glowing ice), leaps
 * out of it, bounds across the snow, turns, fans her nine tails and breathes a
 * storm of frost at you, then vanishes into the night.
 * (Without WebGL the 2D frost dragon flies instead.)
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { drawIceShard, frostFlake } from '../../effects/elementFx';
import { crystalSprite, glowSprite, starSprite } from '../../effects/sprites';
import { pushRatio, type PalmTrail } from './motion';
import { DragonLink } from '../../gl/dragon/dragonLink';
import { BeastLink, preloadBeastGL } from '../../gl/beast/beastLink';
import { drawSerpentBody, spineFromTrail } from './serpent';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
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

/** frosted edges of the "glass": feathery crystals growing in from the border (half resolution, cached per size) */
function frostFrame(w: number, h: number) {
  return frostFrameCanvas(Math.max(64, Math.round(w / 2)), Math.max(64, Math.round(h / 2)));
}
const frameCache = new Map<string, HTMLCanvasElement>();
function frostFrameCanvas(W: number, H: number) {
  const key = `${W}x${H}`;
  const hit = frameCache.get(key);
  if (hit) return hit;
  frameCache.clear();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // soft white frost at the border
  const m = Math.min(W, H);
  for (const [x0, y0, x1, y1] of [
    [0, 0, 0, m * 0.35],
    [0, H, 0, H - m * 0.35],
    [0, 0, m * 0.35, 0],
    [W, 0, W - m * 0.35, 0],
  ]) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(210,238,255,0.5)');
    gr.addColorStop(1, 'rgba(225,245,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  // feathery ice ferns growing in from the edges
  g.strokeStyle = 'rgba(245,252,255,0.7)';
  g.lineCap = 'round';
  const fern = (x: number, y: number, a: number, len: number, depth: number) => {
    if (depth > 3 || len < 3) return;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    g.lineWidth = Math.max(0.5, 2.2 - depth * 0.6);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    for (let i = 1; i <= 3; i++) {
      const k = i / 4;
      const bx = x + Math.cos(a) * len * k;
      const by = y + Math.sin(a) * len * k;
      fern(bx, by, a + 1.05, len * 0.42, depth + 1);
      fern(bx, by, a - 1.05, len * 0.42, depth + 1);
    }
  };
  let seed = 1;
  const r = () => hash(seed++);
  for (let i = 0; i < 26; i++) {
    const side = i % 4;
    const u = r();
    const [x, y, a] =
      side === 0 ? [u * W, 0, Math.PI / 2] : side === 1 ? [u * W, H, -Math.PI / 2] : side === 2 ? [0, u * H, 0] : [W, u * H, Math.PI];
    fern(x, y, a + (r() - 0.5) * 0.9, m * (0.08 + r() * 0.1), 0);
  }
  frameCache.set(key, c);
  return c;
}

export class IceScene implements AwakenScene {
  readonly element = 'ice' as const;
  readonly title = 'YUKIHIME';
  readonly subtitle = 'The Nine-Tailed Ice Fox · awakened';
  readonly color = '#9fe6ff';
  readonly surgeS = 3.4;
  readonly needsCut = false;
  readonly emergeS = 2.2;
  readonly flightS = 8.6;
  readonly hint = 'Secret level: push your casting palm slowly toward the camera!';
  /** the fox, in real 3D */
  private fox: BeastLink | null = null;
  private foxPos: Vec2 = { x: 0, y: 0 };
  private volleys = -1;
  private impacts: { x: number; y: number; at: number }[] = [];
  private cracks: { x: number; y: number; born: number; seed: number }[] = [];
  private hitFlash = 0;
  private frost = 0;
  private frosted = false;
  private target: Vec2 = { x: 0, y: 0 };

  private trail: Vec2[] = [];
  private flap = 0;
  private shattered = false;
  private formation: Vec2 = { x: 0, y: 0 };
  /** Glaciarch in real 3D (WebGL) while it is on stage; the 2D dragon stays as the fallback */
  private gl: DragonLink | null = null;

  reset() {
    this.trail = [];
    this.shattered = false;
    this.fox?.dispose();
    this.fox = null;
    this.frosted = false;
    this.frost = 0;
    this.volleys = -1;
    this.impacts = [];
    this.cracks = [];
    this.gl?.dispose();
    this.gl = null;
  }

  /** frost breath strength over the flight (0..1) */
  private breath(e: number) {
    const a = this.emergeS + 1.6;
    return clamp((e - a) / 0.35) * (1 - clamp((e - a - 1.9) / 0.4));
  }

  progress(trail: PalmTrail) {
    return clamp((pushRatio(trail.samples) - 1) / 0.32);
  }

  private home(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.6 };
  }

  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const h0 = this.home(f);
    if (e < this.emergeS) {
      // bursts up out of the crystal, curling once
      const q = easeOutCubic(e / this.emergeS);
      return { x: h0.x + Math.sin(q * Math.PI * 1.5) * v.unit * 0.12, y: lerp(h0.y, v.h * 0.26, q) };
    }
    const q = easeInOutCubic(clamp((e - this.emergeS) / this.flightS));
    const p0 = { x: h0.x + Math.sin(Math.PI * 1.5) * v.unit * 0.12, y: v.h * 0.26 };
    // one wide, uncrossed swoop: up and left, down through the middle of the room, out to the right
    return bezier(p0, { x: -v.w * 0.1, y: v.h * 0.02 }, { x: v.w * 0.5, y: v.h * 0.8 }, { x: v.w * 1.45, y: v.h * 0.18 }, q);
  }

  private bodyLen(f: AwakenFrame) {
    return f.ctx.view.unit * 0.95;
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    this.formation = this.home(f);
    // load the 3D dragon while the crystal grows, so it is ready to burst out of it
    if (phase === 'surge') preloadBeastGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    if (phase !== 'emerge' && phase !== 'flight' && this.fox) {
      this.fox.dispose();
      this.fox = null;
    }
    if (phase === 'emerge' || phase === 'flight') this.foxStep(f, phase === 'emerge' ? pt : this.emergeS + pt);
    // snow falls through the whole awakening
    if (phase !== 'tease' && Math.random() < (2.5 * f.env + 0.2) * k) {
      ctx.particles.spawn({
        sprite: frostFlake(),
        x: rand(0, v.w),
        y: -10,
        vx: rand(-20, 20),
        vy: rand(40, 90),
        size: rand(6, 16),
        max: rand(4, 7),
        turb: 25,
        vrot: rand(-1, 1),
        alpha: 0.85,
      });
    }
    if (phase === 'emerge' && !this.shattered) {
      // the crystal formation explodes into shards
      this.shattered = true;
      ctx.sfx('dragon', 0.9);
      for (let i = 0; i < Math.round(60 * k + 20); i++) {
        const a = rand(-Math.PI, 0);
        const sp = rand(200, 700);
        ctx.particles.spawn({
          sprite: starSprite('#dff6ff'),
          x: this.formation.x + rand(-30, 30),
          y: this.formation.y + rand(-60, 20),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: rand(6, 16),
          max: rand(0.8, 1.6),
          gravity: 500,
          drag: 0.6,
          vrot: rand(-8, 8),
        });
      }
    }
    if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const p = this.path(f, e);
      if (!this.trail.length || Math.hypot(p.x - this.trail[0].x, p.y - this.trail[0].y) > 1) this.trail.unshift(p);
      if (this.trail.length > 400) this.trail.pop();
      this.flap += ctx.dt * 4.2;
      // frost breath and snow shed from the wings
      if (Math.random() < 1.2 * k && this.trail.length > 2) {
        const dx = this.trail[0].x - this.trail[2].x;
        const dy = this.trail[0].y - this.trail[2].y;
        const l = Math.hypot(dx, dy) || 1;
        ctx.particles.spawn({
          sprite: glowSprite('#cfefff'),
          x: p.x + (dx / l) * v.unit * 0.08,
          y: p.y + (dy / l) * v.unit * 0.08,
          vx: (dx / l) * 220 + rand(-30, 30),
          vy: (dy / l) * 220 + rand(-30, 30),
          size: rand(16, 34),
          grow: 1.5,
          max: rand(0.5, 0.9),
          drag: 2,
          alpha: 0.6,
        });
      }
      if (Math.random() < 1.5 * k)
        ctx.particles.spawn({
          sprite: frostFlake(),
          x: p.x + rand(-1, 1) * v.unit * 0.2,
          y: p.y + rand(-0.5, 0.5) * v.unit * 0.15,
          vx: rand(-30, 30),
          vy: rand(30, 90),
          size: rand(6, 13),
          max: rand(1.5, 3),
          turb: 20,
          vrot: rand(-2, 2),
        });
    }
  }

  /**
   * The fox's show, by seconds since it appeared: she leaps out of the crystal and
   * lands facing you, fans her nine tails, then throws three volleys of ice shards
   * at you, and leaps away into the night.
   */
  private foxPose(f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const c = this.home(f);
    const stand = { x: v.w * 0.5, y: v.h * 0.56 };
    if (e < this.emergeS) {
      const q = easeOutCubic(e / this.emergeS);
      return { p: { x: lerp(c.x, stand.x, q), y: lerp(c.y, stand.y, q) - Math.sin(q * Math.PI) * v.h * 0.2 }, leap: 1 - q, throwK: 0, alpha: clamp(e / 0.3) };
    }
    const s = e - this.emergeS;
    if (s < 6.4) {
      // a volley every 1.6 s: she dips her head and opens her jaws to throw
      const k = s < 1.4 ? 0 : Math.max(0, Math.sin(((s - 1.4) / 1.6) * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5) * (s < 6.2 ? 1 : 0);
      return { p: { x: stand.x, y: stand.y + Math.sin(s * 1.8) * v.h * 0.004 }, leap: 0, throwK: k, alpha: 1 };
    }
    const q = easeInOutCubic(clamp((s - 6.4) / (this.flightS - 6.4)));
    return { p: { x: lerp(stand.x, v.w * 0.8, q), y: lerp(stand.y, -v.h * 0.15, q) }, leap: clamp(q * 3), throwK: 0, alpha: 1 - clamp((q - 0.6) / 0.4) };
  }

  private foxStep(f: AwakenFrame, e: number) {
    const { ctx } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    const w = this.foxPose(f, e);
    this.foxPos = w.p;
    this.frost = w.throwK;
    this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.45 };
    const s = e - this.emergeS;
    // each volley: five shards of ice flung from her jaws straight at you
    const volley = s >= 1.8 && s < 6.4 ? Math.floor((s - 1.8) / 1.6) : -1;
    if (volley >= 0 && volley > this.volleys) {
      this.volleys = volley;
      if (!this.frosted) {
        this.frosted = true;
        ctx.fairy({ kind: 'magic', key: 'awaken:ice-breath' });
      }
      ctx.sfx('whoosh', 0.9);
      // the shards break off the frozen tips of her tails
      const tips = this.fox?.tailTips() ?? [];
      const FLY = 0.5;
      for (let i = 0; i < 5; i++) {
        const m = tips.length ? tips[Math.floor(rand(0, tips.length))] : { x: w.p.x + rand(-1, 1) * v.unit * 0.3, y: w.p.y - v.unit * 0.35 };
        const T = { x: this.target.x + rand(-1, 1) * v.unit * 0.22, y: this.target.y + rand(-1, 1) * v.unit * 0.16 };
        ctx.particles.spawn({
          sprite: crystalSprite('#8fd0ff'),
          additive: false,
          x: m.x,
          y: m.y,
          vx: (T.x - m.x) / FLY,
          vy: (T.y - m.y) / FLY,
          size: v.unit * 0.09,
          grow: 3.2,
          max: FLY,
          rot: Math.atan2(T.y - m.y, T.x - m.x) + Math.PI / 2,
          vrot: rand(-1, 1),
        });
        // a cold glow travelling with each shard
        ctx.particles.spawn({ sprite: glowSprite('#bfe9ff'), x: m.x, y: m.y, vx: (T.x - m.x) / FLY, vy: (T.y - m.y) / FLY, size: v.unit * 0.12, grow: 3, max: FLY, alpha: 0.7 });
        this.impacts.push({ x: T.x, y: T.y, at: ctx.t + FLY * 1000 });
      }
    }
    // the shards shatter against the glass, right in front of you
    for (const hit of this.impacts) {
      if (hit.at > ctx.t) continue;
      ctx.sfx('crack', 0.5);
      this.hitFlash = 1;
      for (let i = 0; i < 10 * k + 4; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(120, 520);
        ctx.particles.spawn({ sprite: Math.random() < 0.5 ? crystalSprite('#ffffff') : starSprite('#dff6ff'), additive: false, x: hit.x, y: hit.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(8, 20), max: rand(0.5, 1), gravity: 600, drag: 0.5, vrot: rand(-8, 8) });
      }
      this.cracks.push({ x: hit.x, y: hit.y, born: ctx.t, seed: Math.random() * 1000 });
    }
    this.impacts = this.impacts.filter((h) => h.at > ctx.t);
    this.hitFlash = Math.max(0, this.hitFlash - ctx.dt * 4);
    this.cracks = this.cracks.filter((c) => ctx.t - c.born < 2600);
  }

  /** frost cracks where the shards hit, spreading and fading */
  private drawCracks(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const v = f.ctx.view;
    g.save();
    g.lineCap = 'round';
    for (const c of this.cracks) {
      const age = (f.ctx.t - c.born) / 2600;
      const a = 1 - age;
      const R = v.unit * 0.09 * Math.min(1, age * 6 + 0.3);
      // one path for all six cracks, stroked twice (a soft wide glow, then the
      // crisp line): no per-stroke shadow blur
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        let ang = (i / 6) * Math.PI * 2 + hash(c.seed + i);
        let x = c.x;
        let y = c.y;
        g.moveTo(x, y);
        for (let j = 0; j < 4; j++) {
          ang += (hash(c.seed + i * 7 + j) - 0.5) * 0.8;
          x += Math.cos(ang) * R * 0.28;
          y += Math.sin(ang) * R * 0.28;
          g.lineTo(x, y);
        }
      }
      const lw = Math.max(1, v.unit * 0.003);
      g.strokeStyle = `rgba(159,230,255,${0.22 * a})`;
      g.lineWidth = lw * 5;
      g.stroke();
      g.strokeStyle = `rgba(235,250,255,${0.6 * a})`;
      g.lineWidth = lw;
      g.stroke();
    }
    g.restore();
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const a = env * f.behind;
    if (a <= 0.001) return;
    const t = ctx.t / 1000;
    // ---- a frozen night
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(4,10,30,${0.95 * a})`);
    sky.addColorStop(0.65, `rgba(12,38,74,${0.92 * a})`);
    sky.addColorStop(1, `rgba(48,104,150,${0.9 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    // a cold moon glow
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5 * a;
    const mr = v.unit * 0.5;
    g.drawImage(glowSprite('#bfe8ff'), v.w * 0.78 - mr, v.h * 0.12 - mr, mr * 2, mr * 2);
    g.restore();
    // ---- ice spires rising along the ground
    const grow = phase === 'surge' ? easeOutCubic(pt / this.surgeS) : 1;
    const n = Math.round(9 + 7 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = u * v.w + (hash(i) - 0.5) * (v.w / n);
      const len = v.h * (0.18 + 0.32 * hash(i + 9)) * grow * env * (0.6 + 0.4 * Math.abs(u - 0.5) * 2);
      drawIceShard(g, { x, y: v.h + 4 }, -Math.PI / 2 + (hash(i + 3) - 0.5) * 0.5, len, len * 0.13, 0.85 * f.behind, i);
    }
    // ---- the great crystal formation (until it shatters)
    if (phase === 'surge' || (phase === 'emerge' && pt < 0.25)) {
      const c = this.home(f);
      const H = v.unit * 0.5 * grow;
      const crack = phase === 'surge' ? clamp((pt - this.surgeS * 0.55) / (this.surgeS * 0.45)) : 1;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (0.35 + 0.5 * crack) * f.behind * (0.85 + 0.15 * Math.sin(t * 9));
      const gr = H * 1.2;
      g.drawImage(glowSprite('#9fe6ff'), c.x - gr, c.y - gr * 0.9, gr * 2, gr * 2);
      g.restore();
      const shards = [
        [0, 1, 0.2],
        [-0.35, 0.72, 0.16],
        [0.32, 0.78, 0.17],
        [-0.6, 0.5, 0.13],
        [0.6, 0.55, 0.13],
        [-0.15, 0.6, 0.12],
        [0.18, 0.62, 0.12],
      ];
      for (const [ang, l, w] of shards) {
        const shake = crack > 0 && !ctx.reducedMotion ? Math.sin(t * 60 + ang * 9) * crack * v.unit * 0.004 : 0;
        drawIceShard(g, { x: c.x + shake, y: c.y + H * 0.35 }, -Math.PI / 2 + ang, H * l, H * w, 0.95 * f.behind, ang * 10);
      }
      // glowing cracks
      if (crack > 0) {
        g.save();
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          let x = c.x + (hash(i) - 0.5) * H * 0.3;
          let y = c.y + H * 0.2;
          g.moveTo(x, y);
          for (let j = 0; j < 4; j++) {
            x += (hash(i * 7 + j) - 0.5) * H * 0.25;
            y -= H * 0.18 * crack;
            g.lineTo(x, y);
          }
        }
        // glow then line, without a shadow blur
        g.strokeStyle = `rgba(159,230,255,${0.3 * crack})`;
        g.lineWidth = 9;
        g.stroke();
        g.strokeStyle = `rgba(230,250,255,${0.9 * crack})`;
        g.lineWidth = 2;
        g.stroke();
        g.restore();
      }
    }
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase, pt, env } = f;
    const v = ctx.view;
    if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      this.fox ??= new BeastLink('fox');
      if (this.fox.ready) {
        if (this.gl) {
          this.gl.dispose();
          this.gl = null;
        }
        const w = this.foxPose(f, e);
        this.fox.update({
          x: this.foxPos.x,
          y: this.foxPos.y,
          S: v.unit * 0.55,
          // facing you, turned a little to her right, so the nine tails fan out behind her
          yaw: -Math.PI / 2 + 0.42,
          gait: 0,
          run: 0,
          leap: w.leap,
          head: 0.2 - this.frost * 0.15,
          jaw: 0.05,
          glow: Math.max(this.frost, phase === 'emerge' ? 1 - pt / this.emergeS : 0.35),
          t: ctx.t / 1000,
          dt: ctx.dt,
          alpha: w.alpha,
        });
      } else if (this.trail.length > 1 && e > 0.6) this.drawDragon(g, f, e);
    }
    this.drawCracks(g, f);
    if (this.hitFlash > 0) {
      g.save();
      g.fillStyle = `rgba(225,245,255,${0.18 * this.hitFlash * (ctx.reducedMotion ? 0.3 : 1)})`;
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
    // frost over the "glass" edges
    if (env > 0.01) {
      g.save();
      g.globalAlpha = env * 0.55;
      g.drawImage(frostFrame(v.w, v.h), 0, 0, v.w, v.h);
      g.restore();
    }
  }

  private drawDragon(g: CanvasRenderingContext2D, f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const grow = e < this.emergeS ? lerp(0.45, 1, easeOutCubic(e / this.emergeS)) : 1;
    const L = this.bodyLen(f) * grow;
    const N = 30;
    const spine = spineFromTrail(this.trail, N, L / N, { x: 0, y: 1 });
    const S = v.unit * grow;
    this.gl ??= new DragonLink('frost');
    if (this.gl.ready) {
      const t = f.ctx.t / 1000;
      const br = this.breath(e);
      const out = clamp((this.emergeS + this.flightS - e) / 0.6);
      this.gl.update({
        spine,
        S: S * 0.72,
        flap: this.flap * 1.25,
        breath: br,
        jaw: br > 0.1 ? 0.75 + 0.1 * Math.sin(t * 12) : 0.1 + 0.06 * Math.sin(t * 3),
        t,
        dt: f.ctx.dt,
        alpha: clamp(e / 0.3) * out,
      });
      return;
    }
    const width = (u: number) => S * (u < 0.08 ? 0.03 + u * 0.3 : u < 0.3 ? 0.055 - (u - 0.3) * 0.02 : 0.055 * (1 - (u - 0.3) / 0.7) + 0.004);
    // wings first (the far one), then the body, then the near wing and the head
    const sh = spine[Math.round(N * 0.24)];
    const nx = spine[Math.round(N * 0.24) - 1];
    const dir = Math.atan2(sh.y - nx.y, sh.x - nx.x) + Math.PI; // toward the head
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    this.wing(g, sh, dir, facing, S, true);
    const body = drawSerpentBody(g, spine, {
      width,
      back: '#bfe3f5',
      backDark: '#6fa8cf',
      belly: '#eefaff',
      scale: 'rgba(80,140,190,0.35)',
      highlight: 'rgba(255,255,255,0.7)',
      spikes: {
        every: 2,
        len: S * 0.05,
        draw: (gg, base, out, len) => drawIceShard(gg, base, Math.atan2(out.y, out.x) - 0.5 * facing, len, len * 0.22, 0.9, base.x),
      },
    });
    this.wing(g, sh, dir, facing, S, false);
    if (body) this.head(g, spine, S, f.ctx.t / 1000);
  }

  private wing(g: CanvasRenderingContext2D, root: Vec2, dir: number, facing: number, S: number, far: boolean) {
    const beat = Math.sin(this.flap + (far ? 0.25 : 0));
    // arm angle: up on the upstroke, down on the downstroke (relative to the body)
    const lift = lerp(1.25, -0.55, (1 - beat) / 2);
    const span = S * (far ? 0.3 : 0.36) * (0.55 + 0.45 * Math.abs(Math.sin(lift + 0.2)));
    g.save();
    g.translate(root.x, root.y);
    g.rotate(dir);
    g.scale(1, facing);
    // local frame: +x toward the head, −y is up
    const wrist = { x: -span * 0.25, y: -Math.sin(lift) * span * 0.55 - span * 0.1 };
    const tips = [0.95, 0.75, 0.55, 0.32].map((k, i) => ({
      x: wrist.x - span * (0.25 + 0.45 * k) - i * span * 0.08,
      y: wrist.y - Math.sin(lift) * span * 0.5 * k + span * (0.1 + i * 0.12),
    }));
    // translucent ice membrane between the finger bones
    const mem = new Path2D();
    mem.moveTo(0, 0);
    mem.lineTo(wrist.x, wrist.y);
    mem.lineTo(tips[0].x, tips[0].y);
    // scalloped trailing edge: the membrane sags inward between the finger bones
    for (let i = 1; i < tips.length; i++) {
      const a = tips[i - 1];
      const b = tips[i];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      mem.quadraticCurveTo(mx + (wrist.x - mx) * 0.28, my + (wrist.y - my) * 0.28, b.x, b.y);
    }
    mem.quadraticCurveTo(-span * 0.4, span * 0.08, -span * 0.2, span * 0.04);
    mem.closePath();
    const mg = g.createLinearGradient(0, 0, tips[0].x, tips[0].y);
    mg.addColorStop(0, far ? 'rgba(120,180,220,0.55)' : 'rgba(170,220,250,0.62)');
    mg.addColorStop(1, far ? 'rgba(200,235,255,0.3)' : 'rgba(235,250,255,0.45)');
    g.fillStyle = mg;
    g.fill(mem);
    // bones
    g.strokeStyle = far ? 'rgba(150,200,230,0.8)' : 'rgba(235,250,255,0.95)';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, S * 0.012);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(wrist.x, wrist.y);
    g.stroke();
    g.lineWidth = Math.max(1, S * 0.006);
    for (const t of tips) {
      g.beginPath();
      g.moveTo(wrist.x, wrist.y);
      g.lineTo(t.x, t.y);
      g.stroke();
    }
    // a crystal claw at the wrist
    g.fillStyle = '#eafaff';
    g.beginPath();
    g.moveTo(wrist.x, wrist.y);
    g.lineTo(wrist.x + S * 0.02, wrist.y - S * 0.035);
    g.lineTo(wrist.x + S * 0.012, wrist.y + S * 0.004);
    g.fill();
    g.restore();
  }

  private head(g: CanvasRenderingContext2D, spine: Vec2[], S: number, t: number) {
    const p = spine[0];
    const q = spine[2];
    const dir = Math.atan2(p.y - q.y, p.x - q.x);
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(dir);
    g.scale(1, facing);
    const s = S * 0.09;
    // horns swept back
    g.fillStyle = '#e9f8ff';
    for (const [y0, l] of [
      [-0.35, 1.5],
      [-0.15, 1.2],
    ]) {
      g.beginPath();
      g.moveTo(-s * 0.2, s * y0);
      g.quadraticCurveTo(-s * 1.0, s * (y0 - 0.9), -s * l * 1.4, s * (y0 - 0.5));
      g.lineTo(-s * 0.1, s * (y0 + 0.2));
      g.fill();
    }
    // skull and snout
    const hg = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
    hg.addColorStop(0, '#d8f0fb');
    hg.addColorStop(1, '#8fc0e0');
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(-s * 0.45, -s * 0.38);
    g.quadraticCurveTo(s * 0.4, -s * 0.55, s * 1.25, -s * 0.12);
    g.lineTo(s * 1.32, s * 0.05);
    g.quadraticCurveTo(s * 0.6, s * 0.12, s * 0.2, s * 0.15);
    g.lineTo(-s * 0.45, s * 0.3);
    g.closePath();
    g.fill();
    // lower jaw, a little open, with a frosty glow inside
    const open = 0.12 + 0.08 * Math.sin(t * 3);
    g.fillStyle = '#7fb0d4';
    g.beginPath();
    g.moveTo(s * 0.1, s * 0.18);
    g.lineTo(s * 1.1, s * (0.1 + open * 1.4));
    g.lineTo(s * 0.9, s * (0.28 + open));
    g.quadraticCurveTo(s * 0.3, s * 0.42, -s * 0.35, s * 0.32);
    g.closePath();
    g.fill();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.8;
    g.drawImage(glowSprite('#bff0ff'), s * 0.7, -s * 0.15, s * 0.9, s * 0.6);
    g.restore();
    // brow ridge and glowing eye
    g.strokeStyle = '#5d93ba';
    g.lineWidth = Math.max(1, s * 0.06);
    g.beginPath();
    g.moveTo(-s * 0.05, -s * 0.32);
    g.lineTo(s * 0.5, -s * 0.24);
    g.stroke();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(glowSprite('#7fe7ff'), s * 0.1, -s * 0.38, s * 0.42, s * 0.3);
    g.restore();
    g.fillStyle = '#e9fdff';
    g.beginPath();
    g.ellipse(s * 0.3, -s * 0.22, s * 0.1, s * 0.05, -0.1, 0, TAU);
    g.fill();
    g.fillStyle = '#1b6ea8';
    g.beginPath();
    g.ellipse(s * 0.32, -s * 0.22, s * 0.025, s * 0.045, 0, 0, TAU);
    g.fill();
    // nostril
    g.fillStyle = '#4f86ad';
    g.beginPath();
    g.arc(s * 1.12, -s * 0.06, s * 0.03, 0, TAU);
    g.fill();
    // crystal crest down the neck
    for (let i = 0; i < 4; i++) drawIceShard(g, { x: -s * (0.4 + i * 0.35), y: -s * 0.3 }, -Math.PI / 2 - 0.6, s * (0.55 - i * 0.08), s * 0.12, 0.95, i);
    g.restore();
  }
}
