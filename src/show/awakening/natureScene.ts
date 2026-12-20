/**
 * NATURE — the Forest Awakening. Lift your casting palm from low to high,
 * like a growing tree: the room turns into a twilight forest, trunks rise
 * behind you, fireflies drift, vines climb the edges of the picture and
 * flowers bloom along the ground… then ELARIEL, a white winged unicorn (3D:
 * satin coat, flowing pastel mane, feathered wings, a horn of pearl and gold),
 * swoops down out of the sky, lands facing you, rears up with her wings
 * spread and pours a beam of light from her horn over you: flowers burst
 * into bloom all around you. Then she takes off and flies away.
 * (Without WebGL the 2D forest stag plays the part.)
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, leafSprite, petalSprite } from '../../effects/sprites';
import { riseAmount, type PalmTrail } from './motion';
import type { AwakenFrame, AwakenScene } from './types';
import { BeastLink, preloadBeastGL } from '../../gl/beast/beastLink';
import { alicornEnabled } from '../../world/worldHost';

const TAU = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 57.3 + 19.1) * 43758.5453;
  return x - Math.floor(x);
};

/** the guardian's walk, in seconds after it appears */
const WALK_IN = 3.2;
const BOW_AT = 3.6;
const BOW_S = 2.4;

export class NatureScene implements AwakenScene {
  readonly element = 'nature' as const;
  readonly title = 'ELARIEL';
  readonly subtitle = 'The Winged Unicorn · awakened';
  readonly color = '#b8f5a0';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 1.6;
  readonly flightS = 8.5;
  readonly hint = 'Secret level: lift your casting palm from low to high, like a growing tree!';

  private bloomed = false;
  private stride = 0;
  private lastX = 0;
  /** the unicorn in 3D */
  private uni: BeastLink | null = null;
  private uniPos: Vec2 = { x: 0, y: 0 };
  private uniFacing = 1;
  private uniYaw = -0.3;
  private flap = 0;
  private gait = 0;
  private beam = 0;
  private blessed = false;
  private target: Vec2 = { x: 0, y: 0 };

  reset() {
    this.bloomed = false;
    this.stride = 0;
    this.uni?.dispose();
    this.uni = null;
    this.blessed = false;
    this.beam = 0;
  }

  /**
   * The unicorn's show, by seconds since she appeared: she swoops down out of the
   * sky, lands facing you, rears up with her wings spread, pours light from her
   * horn over you, then takes off and flies away.
   */
  private uniPose(f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const from = { x: -v.w * 0.15, y: v.h * 0.05 };
    const land = { x: v.w * 0.34, y: v.h * 0.62 };
    const T1 = this.emergeS + 2.2; // landed
    const T2 = T1 + 1.2; // reared
    const T3 = T2 + 2.8; // the horn's light
    if (e < T1) {
      const q = easeInOutCubic(e / T1);
      const x = lerp(from.x, land.x, q);
      const y = lerp(from.y, land.y, q) - Math.sin(q * Math.PI) * v.h * 0.12;
      return { p: { x, y }, fly: 1 - clamp((q - 0.85) / 0.15), rear: 0, beam: 0, front: clamp((q - 0.8) / 0.2), alpha: clamp(e / 0.4) };
    }
    if (e < T3) {
      const rear = clamp((e - T1) / 0.6) * (1 - clamp((e - T3 + 0.6) / 0.6));
      const beam = clamp((e - T2) / 0.3) * (1 - clamp((e - T3 + 0.3) / 0.3));
      return { p: land, fly: 0, rear: rear * 0.8, beam, front: 1, alpha: 1 };
    }
    const q = easeInOutCubic(clamp((e - T3) / (this.emergeS + this.flightS - T3)));
    return { p: { x: lerp(land.x, v.w * 1.3, q), y: lerp(land.y, -v.h * 0.2, q) - Math.sin(q * Math.PI) * v.h * 0.05 }, fly: 1, rear: 0, beam: 0, front: 1 - clamp(q * 4), alpha: 1 - clamp((q - 0.75) / 0.25) };
  }

  /** a climb of about a third of the picture */
  progress(trail: PalmTrail, f: AwakenFrame) {
    return clamp(riseAmount(trail.samples, f.ctx.view.unit) / 0.33);
  }

  /** the light between the trees the guardian walks out of */
  private gate(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w * 0.1, y: f.ctx.view.h * 0.95 };
  }

  /** the guardian's height in px */
  private size(f: AwakenFrame) {
    return f.ctx.view.unit * 0.52;
  }

  /** where its hooves are, and how far into the bow it is, `e` s after appearing */
  private pose(f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const g0 = this.gate(f);
    const stop = v.w * 0.3;
    let x: number;
    if (e < WALK_IN) x = lerp(g0.x, stop, easeInOutCubic(e / WALK_IN));
    else if (e < BOW_AT + BOW_S) x = stop;
    else x = lerp(stop, v.w * 1.25, easeInOutCubic(clamp((e - BOW_AT - BOW_S) / (this.emergeS + this.flightS - BOW_AT - BOW_S))));
    const bow = e > BOW_AT && e < BOW_AT + BOW_S ? Math.sin(((e - BOW_AT) / BOW_S) * Math.PI) : 0;
    return { x, y: g0.y, bow };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    // fireflies and drifting leaves
    if (phase !== 'tease' && Math.random() < (1.6 * f.env + 0.1) * k) {
      ctx.particles.spawn({
        sprite: glowSprite(Math.random() < 0.7 ? '#e8ff8a' : '#9dffcf'),
        x: rand(0, v.w),
        y: rand(v.h * 0.25, v.h),
        vx: rand(-15, 15),
        vy: rand(-25, 5),
        size: rand(6, 12),
        max: rand(2.5, 4.5),
        turb: 40,
        alpha: 0.9,
      });
    }
    if (phase !== 'tease' && Math.random() < 0.5 * f.env * k) {
      ctx.particles.spawn({
        sprite: leafSprite(Math.random() < 0.5 ? '#6fbf4a' : '#a8d65a'),
        x: rand(0, v.w),
        y: -12,
        vx: rand(-25, 25),
        vy: rand(35, 70),
        size: rand(12, 20),
        max: rand(5, 8),
        turb: 35,
        vrot: rand(-2, 2),
      });
    }
    if (phase === 'surge') preloadBeastGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.uni) {
      this.uni.dispose();
      this.uni = null;
    }
    if ((phase === 'emerge' || phase === 'flight') && this.uni?.ready) {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const w = this.uniPose(f, e);
      const dx = w.p.x - this.uniPos.x;
      if (Math.abs(dx) > 0.8) this.uniFacing = Math.sign(dx);
      this.uniPos = w.p;
      this.flap += ctx.dt * (w.fly > 0.3 ? 7 : 2);
      this.gait += ctx.dt * Math.PI * 2 * 1.6;
      this.beam = w.beam;
      this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.45 };
      if (w.beam > 0 && !this.blessed) {
        this.blessed = true;
        ctx.sfx('bloom', 1);
        ctx.sfx('chime', 1);
        ctx.fairy({ kind: 'magic', key: 'awaken:nature-horn' });
      }
      // the horn's light: flowers and petals bursting into bloom all around you
      if (w.beam > 0.3) {
        const T = this.target;
        for (let i = 0; i < Math.round(3 * k * w.beam + 1); i++) {
          const a = rand(0, TAU);
          const r = v.unit * rand(0.1, 0.5);
          const flower = Math.random() < 0.6;
          ctx.particles.spawn({
            sprite: flower ? petalSprite(['#ffd1e6', '#fff2f8', '#e6d1ff', '#fff3c2'][Math.floor(rand(0, 4))], '#ff9cc8') : leafSprite(Math.random() < 0.5 ? '#7fd35a' : '#a8e07a'),
            additive: false,
            x: T.x + Math.cos(a) * r,
            y: T.y + Math.sin(a) * r * 0.8,
            vx: Math.cos(a) * rand(30, 120),
            vy: Math.sin(a) * rand(30, 120) - 30,
            size: rand(10, 22),
            max: rand(1.5, 3),
            gravity: 40,
            drag: 0.8,
            turb: 30,
            vrot: rand(-3, 3),
          });
        }
        if (Math.random() < 0.8 * k)
          ctx.particles.spawn({ sprite: glowSprite('#fff4c8'), x: T.x + rand(-1, 1) * v.unit * 0.3, y: T.y + rand(-1, 1) * v.unit * 0.3, vx: rand(-20, 20), vy: rand(-60, -20), size: rand(8, 16), max: rand(1, 2), alpha: 0.9 });
      }
      // stardust shed from her wings in flight
      if (w.fly > 0.3 && Math.random() < 1.2 * k)
        ctx.particles.spawn({ sprite: glowSprite('#fff8e0'), x: w.p.x + rand(-1, 1) * v.unit * 0.3, y: w.p.y + rand(-0.6, 0.4) * v.unit * 0.3, vx: rand(-30, 30), vy: rand(10, 60), size: rand(5, 10), max: rand(0.8, 1.6), alpha: 0.8 });
    } else if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const p = this.pose(f, e);
      this.stride += Math.abs(p.x - this.lastX) / (this.size(f) * 0.55);
      this.lastX = p.x;
      // the antlers burst into bloom at the bottom of the bow
      if (!this.bloomed && p.bow > 0.92) {
        this.bloomed = true;
        ctx.sfx('bloom', 1);
        const S = this.size(f);
        for (let i = 0; i < Math.round(40 * k + 14); i++) {
          const a = rand(-Math.PI, 0);
          const sp = rand(60, 260);
          ctx.particles.spawn({
            sprite: petalSprite(Math.random() < 0.5 ? '#ffd1e6' : '#fff2f8', '#ff9cc8'),
            x: p.x + S * 0.4 + rand(-1, 1) * S * 0.3,
            y: p.y - S * 1.0 + rand(-1, 1) * S * 0.15,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            size: rand(9, 16),
            max: rand(2, 3.5),
            gravity: 60,
            drag: 1.2,
            turb: 30,
            vrot: rand(-4, 4),
          });
        }
      }
    } else this.lastX = this.gate(f).x;
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const a = env * f.behind;
    if (a <= 0.001) return;
    const t = ctx.t / 1000;
    const grow = phase === 'surge' ? easeOutCubic(clamp(pt / (this.surgeS * 0.85))) : 1;
    // ---- a twilight forest
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(8,26,24,${0.94 * a})`);
    sky.addColorStop(0.55, `rgba(16,52,40,${0.92 * a})`);
    sky.addColorStop(1, `rgba(10,30,20,${0.95 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    // soft gold-green light falling through the canopy
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x0 = v.w * (0.18 + i * 0.22) + Math.sin(t * 0.4 + i) * v.w * 0.02;
      const gr = g.createLinearGradient(0, 0, 0, v.h);
      gr.addColorStop(0, `rgba(220,255,170,${0.12 * a})`);
      gr.addColorStop(1, 'rgba(220,255,170,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x0 - v.w * 0.02, 0);
      g.lineTo(x0 + v.w * 0.02, 0);
      g.lineTo(x0 + v.w * 0.11, v.h);
      g.lineTo(x0 - v.w * 0.03, v.h);
      g.closePath();
      g.fill();
    }
    g.restore();
    // ---- tree trunks rising out of the ground (two depths)
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const seed = i * 3 + layer * 50;
        const x = ((i + 0.5) / n) * v.w + (hash(seed) - 0.5) * (v.w / n) * 0.8;
        const tw = v.unit * (layer ? 0.07 : 0.035) * (0.7 + 0.6 * hash(seed + 1));
        const top = v.h * (1 - grow * (0.9 + 0.2 * hash(seed + 2)));
        const col = layer ? `rgba(28,40,28,${a})` : `rgba(24,52,40,${0.85 * a})`;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x - tw * 0.5, v.h);
        g.quadraticCurveTo(x - tw * 0.35, (v.h + top) / 2, x - tw * 0.3, top);
        g.lineTo(x + tw * 0.3, top);
        g.quadraticCurveTo(x + tw * 0.35, (v.h + top) / 2, x + tw * 0.5, v.h);
        g.closePath();
        g.fill();
        // roots flaring at the base
        g.beginPath();
        g.moveTo(x - tw * 1.2, v.h);
        g.quadraticCurveTo(x - tw * 0.5, v.h - tw * 0.5, x - tw * 0.4, v.h - tw * 1.5);
        g.lineTo(x + tw * 0.4, v.h - tw * 1.5);
        g.quadraticCurveTo(x + tw * 0.5, v.h - tw * 0.5, x + tw * 1.2, v.h);
        g.fill();
        // a faint moonlit edge
        if (layer) {
          g.strokeStyle = `rgba(150,220,170,${0.18 * a})`;
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x + tw * 0.48, v.h);
          g.quadraticCurveTo(x + tw * 0.34, (v.h + top) / 2, x + tw * 0.3, top);
          g.stroke();
        }
      }
    }
    // canopy: soft dark leaf masses across the top
    g.fillStyle = `rgba(10,32,22,${0.9 * a})`;
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * v.w;
      const r = v.unit * (0.16 + 0.08 * hash(i + 70)) * grow;
      g.beginPath();
      g.ellipse(x, v.h * 0.02, r * 1.4, r, 0, 0, TAU);
      g.fill();
    }
    // ---- the light between the trees, where the guardian comes from
    const gl = phase === 'surge' ? clamp((pt - this.surgeS * 0.5) / (this.surgeS * 0.5)) : phase === 'emerge' ? 1 : phase === 'flight' ? Math.max(0, 1 - pt / 2) : 0;
    if (gl > 0) {
      const gp = this.gate(f);
      const r = v.unit * 0.4;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = gl * a * (0.85 + 0.15 * Math.sin(t * 4));
      g.drawImage(glowSprite('#d8ffb0'), gp.x - r, gp.y - r * 1.6, r * 2, r * 2);
      g.restore();
    }
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const t = ctx.t / 1000;
    if ((phase === 'emerge' || phase === 'flight') && f.kingdom > 0.02 && alicornEnabled()) {
      // the 3D kingdom has its own guardian (the alicorn, drawn in the world): the
      // painted and GL creatures stand aside; they remain the fallback without it
      if (this.uni) {
        this.uni.dispose();
        this.uni = null;
      }
    } else if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const p = this.pose(f, e);
      this.uni ??= new BeastLink('unicorn');
      if (this.uni.ready) {
        const w = this.uniPose(f, e);
        // side-on while flying, turning to face you (three-quarter) once she lands
        const side = this.uniFacing > 0 ? -0.3 : Math.PI + 0.3;
        const want = side + (-Math.PI / 2 + 0.5 - side) * w.front;
        this.uniYaw += (want - this.uniYaw) * Math.min(1, ctx.dt * 5);
        if (Math.abs(want - this.uniYaw) > 2.5) this.uniYaw = want;
        this.uni.update({
          x: this.uniPos.x,
          y: this.uniPos.y,
          S: v.unit * 0.58,
          yaw: this.uniYaw,
          gait: this.gait,
          run: w.fly * 0.35,
          leap: w.fly * 0.7,
          head: w.rear * 0.4,
          jaw: 0,
          rear: w.rear,
          flap: this.flap,
          wings: Math.max(w.fly, w.rear, 0.25),
          glow: Math.max(this.beam, 0.3),
          t,
          dt: ctx.dt,
          alpha: w.alpha,
        });
        if (this.beam > 0) this.hornBeam(g, f, t);
        // (the 3D kingdom has real plants: the painted vines step back)
        if (env * (1 - f.kingdom) > 0.01) this.edgeGrowth(g, f, 1, env * (1 - f.kingdom), t);
        return;
      }
      if (e < 0.6) return;
      const appear = clamp(e / this.emergeS);
      const leave = clamp((p.x - v.w * 0.95) / (v.w * 0.3));
      g.save();
      g.globalAlpha = easeOutCubic(appear) * (1 - leave);
      drawStag(g, p, this.size(f), {
        stride: this.stride,
        moving: e < WALK_IN || e > BOW_AT + BOW_S,
        bow: p.bow,
        bloom: this.bloomed ? 1 : 0,
        t,
      });
      g.restore();
    }
    // vines climbing the edges and flowers along the ground (only at the edges: never over the face)
    const edge = env * (1 - f.kingdom);
    if (edge > 0.01) {
      const grow = phase === 'surge' ? easeOutCubic(clamp(pt / this.surgeS)) : 1;
      this.edgeGrowth(g, f, grow, edge, t);
    }
  }

  /** a beam of soft golden light from the horn's tip down over you */
  private hornBeam(g: CanvasRenderingContext2D, f: AwakenFrame, t: number) {
    const v = f.ctx.view;
    const from = this.uni?.hornTip();
    if (!from) return;
    const T = this.target;
    const b = this.beam;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const dx = T.x - from.x;
    const dy = T.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    g.translate(from.x, from.y);
    g.rotate(Math.atan2(dy, dx));
    const wEnd = v.unit * 0.22;
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, `rgba(255,250,220,${0.9 * b})`);
    gr.addColorStop(1, `rgba(255,220,240,${0.35 * b})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -v.unit * 0.008);
    g.lineTo(len, -wEnd);
    g.lineTo(len, wEnd);
    g.lineTo(0, v.unit * 0.008);
    g.closePath();
    g.globalAlpha = 0.45 + 0.1 * Math.sin(t * 9);
    g.fill();
    g.restore();
    g.save();
    g.globalCompositeOperation = 'lighter';
    const r0 = v.unit * 0.08;
    g.globalAlpha = b;
    g.drawImage(glowSprite('#fff4c8'), from.x - r0, from.y - r0, r0 * 2, r0 * 2);
    const r1 = v.unit * (0.35 + 0.04 * Math.sin(t * 5));
    g.globalAlpha = 0.55 * b;
    g.drawImage(glowSprite('#ffe8f4'), T.x - r1, T.y - r1, r1 * 2, r1 * 2);
    g.restore();
  }

  private edgeGrowth(g: CanvasRenderingContext2D, f: AwakenFrame, grow: number, a: number, t: number) {
    const v = f.ctx.view;
    g.save();
    g.globalAlpha = a;
    g.lineCap = 'round';
    // four vines: two up each side
    for (let i = 0; i < 4; i++) {
      const left = i < 2;
      const x0 = left ? v.w * (0.01 + i * 0.03) : v.w * (0.99 - (i - 2) * 0.03);
      const len = v.h * (0.55 + 0.25 * hash(i + 30)) * grow;
      const steps = 22;
      let prev: Vec2 = { x: x0, y: v.h };
      g.strokeStyle = '#3f7a2e';
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const y = v.h - len * u;
        const x = x0 + (left ? 1 : -1) * Math.sin(u * 7 + i * 2 + t * 0.6) * v.unit * 0.03;
        g.lineWidth = Math.max(1, v.unit * 0.009 * (1 - u * 0.7));
        g.beginPath();
        g.moveTo(prev.x, prev.y);
        g.lineTo(x, y);
        g.stroke();
        if (s % 3 === 0) {
          const sz = v.unit * 0.035 * (1 - u * 0.4);
          const side = (s / 3) % 2 ? 1 : -1;
          g.save();
          g.translate(x, y);
          g.rotate(side * 0.9 + Math.sin(t * 2 + s) * 0.1);
          g.drawImage(leafSprite(s % 2 ? '#5fae3e' : '#86c84f'), -sz / 2, -sz, sz, sz);
          g.restore();
        }
        if (s % 7 === 0 && grow > 0.6) {
          const sz = v.unit * 0.04;
          drawBlossom(g, x, y, sz, t + s);
        }
        prev = { x, y };
      }
    }
    // flowers blooming along the ground
    const n = 14;
    for (let i = 0; i < n; i++) {
      const k = clamp(grow * 1.6 - (Math.abs(i / (n - 1) - 0.5) * 2) * 0.6);
      if (k <= 0) continue;
      const x = ((i + 0.5) / n) * v.w + (hash(i + 90) - 0.5) * 20;
      const stem = v.unit * (0.04 + 0.04 * hash(i + 91)) * k;
      g.strokeStyle = '#4d8a35';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, v.h);
      g.quadraticCurveTo(x + 5, v.h - stem * 0.5, x, v.h - stem);
      g.stroke();
      drawBlossom(g, x, v.h - stem, v.unit * 0.038 * k, t + i);
    }
    g.restore();
  }
}

/** a five-petalled blossom with a glowing heart */
function drawBlossom(g: CanvasRenderingContext2D, x: number, y: number, size: number, seed: number) {
  const col = ['#ffc6de', '#fff0f6', '#ffd98a', '#d9c2ff'][Math.floor(hash(Math.floor(seed)) * 4)];
  const petal = petalSprite(col, '#ff8fbf');
  g.save();
  g.translate(x, y);
  g.rotate(seed);
  for (let i = 0; i < 5; i++) {
    g.rotate(TAU / 5);
    g.drawImage(petal, -size * 0.25, -size * 0.55, size * 0.5, size * 0.55);
  }
  g.globalCompositeOperation = 'lighter';
  g.drawImage(glowSprite('#fff3a0'), -size * 0.3, -size * 0.3, size * 0.6, size * 0.6);
  g.restore();
}

interface StagPose {
  stride: number;
  moving: boolean;
  bow: number;
  bloom: number;
  t: number;
}

/** antler: branching tines, glowing; returns the tips (for blossoms) */
function antler(g: CanvasRenderingContext2D, x: number, y: number, s: number, far: boolean): Vec2[] {
  const tips: Vec2[] = [];
  const main: Vec2[] = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    main.push({ x: x - s * (0.12 * u + 0.2 * u * u), y: y - s * 0.55 * u });
  }
  // tines splay forward and back, longest in the middle, like a real crown of antlers
  const tines: [number, number, number][] = [
    [1, 0.16, 1.05],
    [2, 0.2, -0.55],
    [3, 0.24, 0.6],
    [4, 0.18, -0.35],
    [5, 0.14, 0.35],
  ];
  const lines: Vec2[][] = [main];
  for (const [i, l, ang] of tines) {
    const b = main[i];
    const a = -Math.PI / 2 + ang;
    const tip = { x: b.x + Math.cos(a) * s * l, y: b.y + Math.sin(a) * s * l };
    // each tine curves up toward its tip
    const mid = { x: b.x + Math.cos(a) * s * l * 0.55, y: b.y + Math.sin(a) * s * l * 0.55 + s * 0.015 };
    lines.push([b, mid, tip]);
    tips.push(tip);
  }
  tips.push(main[main.length - 1]);
  // glow, then the bone
  for (const [w, col] of [
    [s * 0.07, far ? 'rgba(150,255,190,0.12)' : 'rgba(170,255,200,0.2)'],
    [s * 0.028, far ? '#8f8a6a' : '#e9e2c0'],
    [s * 0.01, far ? 'rgba(200,255,210,0.5)' : 'rgba(225,255,230,0.95)'],
  ] as const) {
    g.strokeStyle = col;
    g.lineWidth = Math.max(1, w);
    if (w === s * 0.07) g.globalCompositeOperation = 'lighter';
    for (const L of lines) {
      g.beginPath();
      g.moveTo(L[0].x, L[0].y);
      for (let i = 1; i < L.length; i++) g.lineTo(L[i].x, L[i].y);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }
  return tips;
}

/** one leg: two segments with a walk cycle; `hind` legs bend backwards at the hock */
function leg(g: CanvasRenderingContext2D, hip: Vec2, s: number, phase: number, hind: boolean, col: string) {
  const swing = Math.sin(phase) * 0.38;
  const lift = Math.max(0, Math.cos(phase)) * 0.55;
  const up = s * 0.27;
  const low = s * 0.3;
  const a1 = Math.PI / 2 - swing + (hind ? -0.15 : 0.05);
  const knee = { x: hip.x + Math.cos(a1) * up, y: hip.y + Math.sin(a1) * up };
  const a2 = a1 + (hind ? 0.45 + lift : -(0.1 + lift));
  const hoof = { x: knee.x + Math.cos(a2) * low, y: knee.y + Math.sin(a2) * low };
  // the upper leg is a muscled, tapering shape; the lower leg a slim cannon bone
  const nx = -Math.sin(a1);
  const ny = Math.cos(a1);
  const wTop = s * (hind ? 0.075 : 0.055);
  const wKnee = s * 0.022;
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(hip.x + nx * wTop, hip.y + ny * wTop);
  g.quadraticCurveTo((hip.x + knee.x) / 2 + nx * wTop * 1.1, (hip.y + knee.y) / 2 + ny * wTop * 1.1, knee.x + nx * wKnee, knee.y + ny * wKnee);
  g.lineTo(knee.x - nx * wKnee, knee.y - ny * wKnee);
  g.quadraticCurveTo((hip.x + knee.x) / 2 - nx * wTop * 0.9, (hip.y + knee.y) / 2 - ny * wTop * 0.9, hip.x - nx * wTop, hip.y - ny * wTop);
  g.closePath();
  g.fill();
  g.strokeStyle = col;
  g.lineCap = 'round';
  g.lineWidth = s * 0.026;
  g.beginPath();
  g.moveTo(knee.x, knee.y);
  g.lineTo(hoof.x, hoof.y);
  g.stroke();
  g.fillStyle = '#2a1d14';
  g.beginPath();
  g.ellipse(hoof.x + s * 0.008, hoof.y, s * 0.02, s * 0.014, 0, 0, TAU);
  g.fill();
}

/**
 * The guardian, side view facing right, hooves on `at`, `s` tall (to the
 * antler tips). A warm brown stag with luminous spots, moss on the shoulders
 * and great glowing antlers.
 */
function drawStag(g: CanvasRenderingContext2D, at: Vec2, s: number, p: StagPose) {
  g.save();
  g.translate(at.x, at.y);
  const bob = p.moving ? Math.abs(Math.sin(p.stride * Math.PI)) * s * 0.012 : 0;
  g.translate(0, -bob);
  // a soft aura
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= 0.35;
  g.drawImage(glowSprite('#b8ffc8'), -s * 0.7, -s * 1.25, s * 1.5, s * 1.3);
  g.restore();
  const ph = p.moving ? p.stride * Math.PI : 0;
  // far legs (darker)
  leg(g, { x: -s * 0.22, y: -s * 0.58 }, s, ph + Math.PI, true, '#4e3424');
  leg(g, { x: s * 0.2, y: -s * 0.6 }, s, ph, false, '#4e3424');
  // tail
  g.fillStyle = '#f3ead8';
  g.beginPath();
  g.ellipse(-s * 0.34, -s * 0.66, s * 0.035, s * 0.05, 0.6, 0, TAU);
  g.fill();
  // body
  const bg = g.createLinearGradient(0, -s * 0.8, 0, -s * 0.5);
  bg.addColorStop(0, '#9a6540');
  bg.addColorStop(0.7, '#7a4e32');
  bg.addColorStop(1, '#e9d9bc');
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-s * 0.32, -s * 0.7);
  g.bezierCurveTo(-s * 0.32, -s * 0.84, s * 0.12, -s * 0.84, s * 0.26, -s * 0.78);
  g.bezierCurveTo(s * 0.34, -s * 0.72, s * 0.3, -s * 0.56, s * 0.2, -s * 0.54);
  g.bezierCurveTo(s * 0.05, -s * 0.5, -s * 0.15, -s * 0.52, -s * 0.26, -s * 0.56);
  g.bezierCurveTo(-s * 0.34, -s * 0.58, -s * 0.34, -s * 0.64, -s * 0.32, -s * 0.7);
  g.fill();
  // luminous spots along the back
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const x = -s * 0.24 + (i / 8) * s * 0.42;
    const y = -s * (0.74 + 0.03 * Math.sin(i * 1.7)) + (i % 2) * s * 0.035;
    const r = s * 0.02 * (0.7 + 0.5 * Math.sin(p.t * 3 + i));
    g.drawImage(glowSprite('#d2ffe0'), x - r * 2, y - r * 2, r * 4, r * 4);
  }
  g.restore();
  // moss and tiny leaves on the shoulders
  g.fillStyle = '#4f8f3a';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.ellipse(s * (0.05 + i * 0.035), -s * (0.8 - Math.sin(i) * 0.01), s * 0.03, s * 0.016, -0.3, 0, TAU);
    g.fill();
  }
  // near legs
  leg(g, { x: -s * 0.2, y: -s * 0.6 }, s, ph, true, '#6b4630');
  leg(g, { x: s * 0.22, y: -s * 0.6 }, s, ph + Math.PI, false, '#6b4630');
  // neck and head (they lower in the bow)
  const bow = p.bow;
  g.save();
  g.translate(s * 0.24, -s * 0.74);
  g.rotate(bow * 0.95);
  const ng = g.createLinearGradient(0, 0, s * 0.2, -s * 0.3);
  ng.addColorStop(0, '#8a5a3a');
  ng.addColorStop(1, '#9c6a46');
  g.fillStyle = ng;
  g.beginPath();
  g.moveTo(-s * 0.05, s * 0.04);
  g.quadraticCurveTo(s * 0.02, -s * 0.2, s * 0.12, -s * 0.32);
  g.lineTo(s * 0.2, -s * 0.3);
  g.quadraticCurveTo(s * 0.12, -s * 0.12, s * 0.08, s * 0.06);
  g.closePath();
  g.fill();
  // a pale throat patch
  g.fillStyle = 'rgba(240,228,205,0.9)';
  g.beginPath();
  g.ellipse(s * 0.11, -s * 0.12, s * 0.025, s * 0.06, -0.5, 0, TAU);
  g.fill();
  // head
  g.translate(s * 0.16, -s * 0.33);
  // far antler first
  const tipsFar = antler(g, -s * 0.01, -s * 0.06, s * 0.92, true);
  g.fillStyle = '#9c6a46';
  g.beginPath();
  g.moveTo(-s * 0.06, -s * 0.05);
  g.quadraticCurveTo(s * 0.05, -s * 0.1, s * 0.14, -s * 0.02);
  g.quadraticCurveTo(s * 0.2, s * 0.03, s * 0.19, s * 0.06);
  g.quadraticCurveTo(s * 0.12, s * 0.08, s * 0.04, s * 0.05);
  g.quadraticCurveTo(-s * 0.05, s * 0.04, -s * 0.06, -s * 0.05);
  g.fill();
  // muzzle
  g.fillStyle = '#3a2618';
  g.beginPath();
  g.ellipse(s * 0.185, s * 0.035, s * 0.016, s * 0.013, 0, 0, TAU);
  g.fill();
  // ear
  g.fillStyle = '#8a5a3a';
  g.beginPath();
  g.ellipse(-s * 0.05, -s * 0.06, s * 0.055, s * 0.02, -0.5, 0, TAU);
  g.fill();
  g.fillStyle = '#e8cbb0';
  g.beginPath();
  g.ellipse(-s * 0.05, -s * 0.06, s * 0.035, s * 0.01, -0.5, 0, TAU);
  g.fill();
  // eye: dark and kind, with a little glow
  g.fillStyle = '#1a120c';
  g.beginPath();
  g.ellipse(s * 0.05, -s * 0.03, s * 0.016, s * 0.012, 0.2, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(s * 0.055, -s * 0.034, s * 0.004, 0, TAU);
  g.fill();
  // near antler
  const tips = antler(g, s * 0.02, -s * 0.07, s, false);
  // blossoms on the tines once it has bowed
  if (p.bloom > 0) {
    for (const [i, tp] of [...tips, ...tipsFar].entries()) drawBlossom(g, tp.x, tp.y, s * (i < tips.length ? 0.07 : 0.05), i * 1.3);
  } else {
    g.globalCompositeOperation = 'lighter';
    for (const tp of tips) {
      const r = s * 0.03 * (0.7 + 0.3 * Math.sin(p.t * 4 + tp.x));
      g.drawImage(glowSprite('#d8ffb0'), tp.x - r, tp.y - r, r * 2, r * 2);
    }
  }
  g.restore();
  g.restore();
}
