/**
 * ICE — the Ice Wolf Awakening. Push your palm toward the camera: frost creeps
 * over the picture, the room becomes a frozen night under the aurora, ice
 * spires rise behind you around a great crystal formation that glows and
 * cracks… and NIVARA, a wolf of living glacier ice (3D: a deep blue body with
 * frost mist drifting inside, rime glittering, ice crystals along her spine),
 * steps out of it. She walks across the snow leaving a trail of frost, turns to
 * you, throws back her head and HOWLS — the aurora flares across the whole sky
 * — then comes a step closer, and lopes away into the frozen distance.
 * (Without WebGL a pale glow walks the same path.)
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { drawIceShard, frostFlake } from '../../effects/elementFx';
import { crystalSprite, glowSprite, starSprite } from '../../effects/sprites';
import { pushRatio, type PalmTrail } from './motion';
import { BeastLink, preloadBeastGL } from '../../gl/beast/beastLink';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** NIVARA's timeline (seconds after she steps out of the crystal) */
const WALK_S = 3.2;
const TURN_S = 0.8;
const HOWL_S = 2.4;
const NEAR_S = 0.9;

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
  readonly title = 'NIVARA';
  readonly subtitle = 'The Ice Wolf · awakened';
  readonly color = '#9fe6ff';
  readonly surgeS = 3.4;
  readonly needsCut = false;
  readonly emergeS = 2.2;
  readonly flightS = 9.6;
  readonly hint = 'Secret level: push your casting palm slowly toward the camera!';
  private shattered = false;
  private howled = false;
  private formation: Vec2 = { x: 0, y: 0 };
  /** her pose this frame */
  private pose = { x: 0, y: 0, S: 1, yaw: 0, run: 0, head: 0, jaw: 0, alpha: 0, glow: 0 };
  private gait = 0;
  private lastStep = 0;
  /** how bright the aurora burns (it flares with the howl) */
  private auroraK = 0;
  /** NIVARA in real 3D (WebGL) while she is on stage; a pale glow is the fallback */
  private gl: BeastLink | null = null;

  reset() {
    this.shattered = false;
    this.howled = false;
    this.auroraK = 0;
    this.pose.alpha = 0;
    this.gl?.dispose();
    this.gl = null;
  }

  progress(trail: PalmTrail) {
    return clamp((pushRatio(trail.samples) - 1) / 0.32);
  }

  private home(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.6 };
  }

  /** the snowfield she walks on (stage y of her paws) */
  private ground(f: AwakenFrame) {
    return f.ctx.view.h * 0.86;
  }

  /**
   * Where NIVARA is and what she does at time e (emerge + flight): x, y (middle
   * of her body), body length S, which way she faces, gait speed, head and jaw.
   */
  private path(f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const u = v.unit;
    const S0 = u * 0.72;
    const gy = this.ground(f);
    const body = (S: number) => gy - S * 0.42;
    const h = this.home(f);
    const face = -Math.PI / 2 + 0.75; // three-quarters toward you, so her muzzle and profile read
    if (e < this.emergeS) {
      // she steps out of the shattering crystal, facing you, and lowers to the snow
      const q = easeOutCubic(e / this.emergeS);
      const S = S0 * lerp(0.7, 1, q);
      return { x: h.x, y: lerp(h.y, body(S), q), S, yaw: face, run: 0, head: -0.2 * (1 - q), jaw: 0, alpha: clamp(e / 0.35), glow: 1 - q * 0.6 };
    }
    let s = e - this.emergeS;
    if (s < WALK_S) {
      // a slow, proud walk across the snow, out to your left and back again
      const q = s / WALK_S;
      const x = h.x - Math.sin(q * Math.PI) * v.w * 0.28;
      const yaw = q < 0.5 ? Math.PI - 0.15 : 0.15;
      return { x, y: body(S0), S: S0, yaw, run: 0.32, head: -0.15, jaw: 0, alpha: 1, glow: 0.4 };
    }
    s -= WALK_S;
    if (s < TURN_S) {
      const q = easeInOutCubic(s / TURN_S);
      return { x: h.x, y: body(S0), S: S0, yaw: lerp(0.15, face, q), run: 0.1 * (1 - q), head: lerp(-0.15, 0.1, q), jaw: 0, alpha: 1, glow: 0.4 };
    }
    s -= TURN_S;
    if (s < HOWL_S) {
      // THE HOWL: head thrown back to the sky, jaws open
      const up = clamp(s / 0.4) * (1 - clamp((s - HOWL_S + 0.4) / 0.4));
      return { x: h.x, y: body(S0), S: S0, yaw: face, run: 0, head: lerp(0.1, 1, up), jaw: up * (0.75 + 0.1 * Math.sin(s * 9)), alpha: 1, glow: 0.4 + 0.6 * up };
    }
    s -= HOWL_S;
    if (s < NEAR_S) {
      // a step closer, looking right at you
      const q = easeInOutCubic(s / NEAR_S);
      const S = S0 * lerp(1, 1.18, q);
      return { x: h.x, y: body(S), S, yaw: face, run: 0.15 * Math.sin(q * Math.PI), head: 0, jaw: 0, alpha: 1, glow: 0.4 };
    }
    s -= NEAR_S;
    // and away: she turns and lopes off into the frozen distance
    const rest = Math.max(0.5, this.flightS - WALK_S - TURN_S - HOWL_S - NEAR_S);
    const q = clamp(s / rest);
    const qq = easeInOutCubic(q);
    const S = S0 * lerp(1.18, 0.35, qq);
    return { x: lerp(h.x, v.w * 0.85, qq), y: lerp(body(S0 * 1.18), v.h * 0.62, qq), S, yaw: lerp(face, -0.35, clamp(q * 4)), run: 0.75, head: -0.1, jaw: 0, alpha: 1 - clamp((q - 0.7) / 0.3), glow: 0.4 };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    this.formation = this.home(f);
    // load the 3D wolf while the crystal grows, so she is ready to step out of it
    if (phase === 'surge') preloadBeastGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    this.auroraK = Math.max(0, this.auroraK - ctx.dt * 0.5);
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
      ctx.sfx('crack', 0.9);
      ctx.sfx('howl', 0.5);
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
    if (phase !== 'emerge' && phase !== 'flight') {
      this.pose.alpha = 0;
      return;
    }
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    const w = this.path(f, e);
    this.pose = w;
    this.gait += ctx.dt * (2.2 + 6 * w.run) * (w.run > 0.01 ? 1 : 0);
    // the frost trail: rime crystals bloom in her paw prints and stay a while
    const moving = w.run > 0.05;
    if (moving && ctx.t - this.lastStep > 260 / (0.6 + w.run)) {
      this.lastStep = ctx.t;
      const gy = w.y + w.S * 0.42;
      for (const dx of [-0.28, 0.24]) {
        const x = w.x + dx * w.S * Math.cos(w.yaw);
        for (let i = 0; i < 2 + Math.round(2 * k); i++)
          ctx.particles.spawn({ sprite: crystalSprite(Math.random() < 0.5 ? '#ffffff' : '#bfe8ff'), additive: false, x: x + rand(-1, 1) * w.S * 0.04, y: gy + rand(-0.01, 0.02) * w.S, vx: rand(-8, 8), vy: rand(-14, -2), size: rand(5, 11) * (w.S / (v.unit * 0.72)), max: rand(2.2, 3.4), drag: 3, rot: rand(0, TAU), vrot: 0 });
        ctx.particles.spawn({ sprite: glowSprite('#cfefff'), x, y: gy, vx: rand(-20, 20), vy: rand(-20, -5), size: w.S * rand(0.08, 0.14), grow: 1.4, max: rand(0.8, 1.4), drag: 2, alpha: 0.5 });
      }
      ctx.sfx('crack', 0.12);
    }
    // THE HOWL: the aurora flares across the sky, and snow bursts off her
    if (!this.howled && w.jaw > 0.5) {
      this.howled = true;
      ctx.sfx('howl', 1.2);
      ctx.fairy({ kind: 'magic', key: 'awaken:ice-howl' });
      this.auroraK = 1;
      for (let i = 0; i < Math.round(30 * k + 10); i++) {
        const a = rand(-Math.PI, 0);
        ctx.particles.spawn({ sprite: frostFlake(), x: w.x + rand(-0.4, 0.4) * w.S, y: w.y - w.S * 0.3, vx: Math.cos(a) * rand(80, 260), vy: Math.sin(a) * rand(120, 300), size: rand(8, 16), max: rand(1.5, 2.5), gravity: 60, turb: 30, vrot: rand(-2, 2) });
      }
    }
    if (w.jaw > 0.4) this.auroraK = Math.max(this.auroraK, 0.9);
    // her cold breath steams in the night air
    if (Math.random() < 0.25 * k) {
      const mouth = this.gl?.mouth() ?? { x: w.x + Math.cos(w.yaw) * w.S * 0.5, y: w.y - w.S * 0.2 };
      ctx.particles.spawn({ sprite: glowSprite('#e6f6ff'), x: mouth.x, y: mouth.y, vx: rand(-15, 15), vy: rand(-30, -10), size: w.S * rand(0.05, 0.09), grow: 1.8, max: rand(0.8, 1.3), drag: 1, alpha: 0.35 });
    }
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
    // ---- the aurora over a snowy horizon
    this.drawAurora(g, f, a, t);
    this.drawMountains(g, f, a * f.behind);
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
    const { ctx, phase, env } = f;
    const v = ctx.view;
    const w = this.pose;
    if ((phase === 'emerge' || phase === 'flight') && w.alpha > 0.01) {
      this.gl ??= new BeastLink('icewolf');
      if (this.gl.ready) {
        this.gl.update({ x: w.x, y: w.y, S: w.S, yaw: w.yaw, gait: this.gait, run: w.run, leap: 0, head: w.head, jaw: w.jaw, glow: w.glow, t: ctx.t / 1000, dt: ctx.dt, alpha: w.alpha });
      } else {
        // without WebGL (or while she loads): a pale, walking glow
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = w.alpha * 0.8;
        g.drawImage(glowSprite('#bfe8ff'), w.x - w.S * 0.7, w.y - w.S * 0.45, w.S * 1.4, w.S * 0.9);
        g.restore();
      }
    }
    // frost over the "glass" edges
    if (env > 0.01) {
      g.save();
      g.globalAlpha = env * 0.55;
      g.drawImage(frostFrame(v.w, v.h), 0, 0, v.w, v.h);
      g.restore();
    }
  }

  /** the aurora: three slow curtains of light across the night sky (green, teal, violet) */
  private drawAurora(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    const v = f.ctx.view;
    const boost = 0.45 + 0.55 * this.auroraK;
    const curtains: [string, number, number, number][] = [
      ['120,255,190', 0.16, 0.0, 1.0],
      ['90,220,255', 0.22, 1.7, 0.8],
      ['190,140,255', 0.12, 3.1, 0.6],
    ];
    g.save();
    g.globalCompositeOperation = 'lighter';
    const cols = Math.round(36 + 24 * f.ctx.intensity);
    for (const [rgb, y0, ph, str] of curtains) {
      const colW = v.w / cols;
      for (let i = 0; i < cols; i++) {
        const x = i * colW;
        const u = i / cols;
        const wave = Math.sin(u * 7 + t * 0.35 + ph) * 0.05 + Math.sin(u * 17 - t * 0.6 + ph) * 0.02;
        const top = v.h * (y0 + wave);
        const len = v.h * (0.16 + 0.1 * (0.5 + 0.5 * Math.sin(u * 11 + t * 0.5 + ph)));
        const flick = 0.7 + 0.3 * Math.sin(u * 40 + t * 2 + ph);
        const alpha = a * str * boost * flick * 0.22;
        const gr = g.createLinearGradient(0, top, 0, top + len);
        gr.addColorStop(0, `rgba(${rgb},0)`);
        gr.addColorStop(0.25, `rgba(${rgb},${alpha})`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr;
        g.fillRect(x, top, colW + 1, len);
      }
    }
    g.restore();
  }

  /** far snowy mountains on the horizon */
  private drawMountains(g: CanvasRenderingContext2D, f: AwakenFrame, a: number) {
    const v = f.ctx.view;
    g.save();
    g.globalAlpha = a;
    for (const [base, amp, col, seed] of [
      [0.66, 0.2, 'rgba(36,70,108,0.9)', 3],
      [0.74, 0.14, 'rgba(58,104,146,0.9)', 11],
    ] as [number, number, string, number][]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, v.h);
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * v.w;
        const y = v.h * (base - amp * (0.4 + 0.6 * hash(i + seed)) * (i % 2 ? 1 : 0.55));
        g.lineTo(x, y);
      }
      g.lineTo(v.w, v.h);
      g.closePath();
      g.fill();
    }
    // snow on the near ridge
    const sg = g.createLinearGradient(0, v.h * 0.8, 0, v.h);
    sg.addColorStop(0, 'rgba(200,230,250,0.0)');
    sg.addColorStop(0.35, 'rgba(200,230,250,0.55)');
    sg.addColorStop(1, 'rgba(230,245,255,0.8)');
    g.fillStyle = sg;
    g.fillRect(0, v.h * 0.8, v.w, v.h * 0.2);
    g.restore();
  }
}
