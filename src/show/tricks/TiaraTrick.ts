import { clamp, easeOutBack, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow, lightRays } from '../../effects/draw';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import type { Anchor, Particle } from '../../effects/ParticleSystem';
import { glowSprite, leafSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';

const T_RAIN_END = 2.2;
const T_SWIRL_END = 4.0;
const T_FORM_END = 5.6;
const HOLD = 8;
const FADE = 1.4;

interface TiaraElement {
  kind: 'rose' | 'pinkrose' | 'whiterose' | 'lily' | 'whitelily' | 'bud' | 'leaf';
  x: number;
  y: number;
  size: number;
  rot: number;
}

/** Tiara layout in head-width units; y up is negative. */
const LAYOUT: TiaraElement[] = (() => {
  const els: TiaraElement[] = [];
  const band = (x: number) => 0.16 * (x / 0.55) ** 2;
  for (let i = 0; i <= 14; i++) {
    const x = -0.6 + (i / 14) * 1.2;
    els.push({ kind: 'leaf', x, y: band(x) - 0.02, size: 0.14, rot: (x < 0 ? -1 : 1) * (0.9 + Math.abs(x)) + (i % 2 ? 0.5 : -0.5) });
  }
  els.push({ kind: 'lily', x: -0.14, y: -0.16, size: 0.2, rot: -0.35 });
  els.push({ kind: 'lily', x: 0.14, y: -0.16, size: 0.2, rot: 0.35 });
  els.push({ kind: 'whitelily', x: 0, y: -0.24, size: 0.22, rot: 0 });
  els.push({ kind: 'bud', x: -0.52, y: band(-0.52) - 0.02, size: 0.1, rot: -0.9 });
  els.push({ kind: 'bud', x: 0.52, y: band(0.52) - 0.02, size: 0.1, rot: 0.9 });
  for (const s of [-1, 1]) {
    els.push({ kind: 'whiterose', x: s * 0.4, y: band(0.4) - 0.03, size: 0.13, rot: s * 0.5 });
    els.push({ kind: 'pinkrose', x: s * 0.27, y: band(0.27) - 0.05, size: 0.15, rot: s * 0.3 });
    els.push({ kind: 'pinkrose', x: s * 0.13, y: band(0.13) - 0.07, size: 0.16, rot: s * 0.15 });
  }
  els.push({ kind: 'rose', x: 0, y: -0.07, size: 0.2, rot: 0 });
  return els;
})();

/**
 * ROYAL TIARA — a clap releases thousands of petals that rain, swirl around
 * your head and gather into a floral tiara that sits on your real head.
 */
export class TiaraTrick implements Trick {
  readonly id = 'tiara' as const;
  private t0: number | null = null;
  private head: Anchor = { x: 0, y: 0, scale: 100, angle: 0 };
  private crown: Anchor = { x: 0, y: 0, scale: 100, angle: 0 };
  private tag = 0;
  private petals: Particle[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private clapAt: Vec2 = { x: 0, y: 0 };
  private stageSwirl = false;
  private stageForm = false;
  private headSeen = false;

  get running() {
    return this.t0 !== null;
  }

  enter() {}
  exit() {}
  reset() {
    this.t0 = null;
    this.petals = [];
  }

  private sprite(kind: TiaraElement['kind']) {
    let c = this.sprites.get(kind);
    if (c) return c;
    c = document.createElement('canvas');
    const S = 128;
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.translate(S / 2, S / 2);
    const pose = { bloom: 1, spin: 0.4, roll: 0, time: 0, stem: false };
    switch (kind) {
      case 'rose':
        drawFlowerAt(g, speciesById('red-rose'), S * 0.3, pose);
        break;
      case 'pinkrose':
        drawFlowerAt(g, speciesById('pink-rose'), S * 0.3, pose);
        break;
      case 'whiterose':
        drawFlowerAt(g, speciesById('white-rose'), S * 0.3, pose);
        break;
      case 'lily':
        drawFlowerAt(g, speciesById('pink-lily'), S * 0.34, { ...pose, spin: 0.2 });
        break;
      case 'whitelily':
        drawFlowerAt(g, speciesById('white-lily'), S * 0.34, { ...pose, spin: 0.5 });
        break;
      case 'bud':
        drawFlowerAt(g, speciesById('pink-rose'), S * 0.34, { ...pose, bloom: 0.15 });
        break;
      case 'leaf':
        g.drawImage(leafSprite('#4f9f5a'), -S / 2, -S / 2, S, S);
        break;
    }
    this.sprites.set(kind, c);
    return c;
  }

  private updateAnchors(ctx: FrameContext) {
    const h = ctx.head;
    if (h) {
      const c = ctx.map(h.center);
      const cr = ctx.map(h.crown);
      const w = ctx.view.len(h.width);
      this.head.x = c.x;
      this.head.y = c.y;
      this.head.scale = w;
      this.head.angle = h.roll;
      this.crown.x = cr.x;
      this.crown.y = cr.y;
      this.crown.scale = w;
      this.crown.angle = h.roll;
      this.headSeen = true;
    } else if (!this.headSeen) {
      // no pose: hover above the hands / upper centre of the stage
      const u = ctx.view.unit;
      this.head.x = this.crown.x = ctx.view.w / 2;
      this.head.y = ctx.view.h * 0.3;
      this.crown.y = ctx.view.h * 0.3 - u * 0.12;
      this.head.scale = this.crown.scale = u * 0.28;
      this.head.angle = this.crown.angle = 0;
    }
  }

  update(ctx: FrameContext, active: boolean) {
    this.updateAnchors(ctx);
    const { t } = ctx;
    if (active) {
      for (const e of ctx.events) {
        if (e.type === 'clap' && (this.t0 === null || (t - this.t0) / 1000 > T_FORM_END)) this.start(ctx, ctx.map(e.at));
      }
    }
    if (this.t0 === null) return;
    const s = (t - this.t0) / 1000;
    const N = Math.round(2400 * ctx.intensity);

    if (s < T_RAIN_END && s > 0.3) {
      // a shower of petals from above
      const rate = (N * 0.45) / (T_RAIN_END - 0.3);
      const n = Math.round(rate * ctx.dt);
      for (let i = 0; i < n; i++) this.addPetal(ctx, rand(0, ctx.view.w), rand(-60, -10), rand(-40, 40), rand(60, 200));
    }
    if (s >= T_RAIN_END && !this.stageSwirl) {
      this.stageSwirl = true;
      ctx.sfx('whoosh', 0.8);
      for (const p of this.mine()) {
        p.orbit = { anchor: this.head, r: rand(0.9, 2.2), rTarget: rand(0.7, 1.3), w: rand(2.2, 3.6) * (Math.random() < 0.85 ? 1 : -1), ry: rand(0.35, 0.6) };
        p.phase = Math.atan2(p.y - this.head.y, p.x - this.head.x);
        p.life = Math.max(p.life, T_FORM_END - s + 1.5);
      }
    }
    if (s >= T_SWIRL_END && !this.stageForm) {
      this.stageForm = true;
      ctx.sfx('tiara');
      const mine = this.mine();
      const gatherers = Math.min(mine.length, Math.round(260 * Math.max(ctx.intensity, 0.5)));
      mine.forEach((p, i) => {
        if (i < gatherers) {
          const el = LAYOUT[i % LAYOUT.length];
          p.orbit = null;
          p.target = { anchor: this.crown, ox: el.x + rand(-0.04, 0.04), oy: el.y + rand(-0.04, 0.04), k: 40, shrink: true };
          p.life = rand(1.2, 1.8);
          p.max = p.life;
        } else {
          p.orbit = null;
          p.vy = rand(-40, 40);
          p.gravity = 120;
          p.life = Math.min(p.life, rand(0.8, 1.6));
        }
      });
    }
    if (s > T_FORM_END && s < T_FORM_END + HOLD && Math.random() < 0.6 * ctx.intensity) {
      const el = pick(LAYOUT);
      const c = Math.cos(this.crown.angle);
      const sn = Math.sin(this.crown.angle);
      const x = this.crown.x + (el.x * c - el.y * sn) * this.crown.scale;
      const y = this.crown.y + (el.x * sn + el.y * c) * this.crown.scale;
      ctx.particles.spawn({ sprite: Math.random() < 0.6 ? starSprite('#f3c969') : glowSprite('#ffd6e8'), x, y, vx: rand(-15, 15), vy: rand(-35, -5), size: rand(4, 10), max: rand(0.8, 1.6), twinkle: 10 });
    }
    if (s > T_FORM_END + HOLD + FADE) this.t0 = null;
  }

  private mine() {
    return this.petals.filter((p) => p.alive && p.tag === this.tag);
  }

  private addPetal(ctx: FrameContext, x: number, y: number, vx: number, vy: number) {
    const [b, t] = pick(PETAL_COLORS);
    const p = ctx.particles.spawn({
      sprite: petalSprite(b, t),
      additive: false,
      x,
      y,
      vx,
      vy,
      gravity: 70,
      drag: 1.1,
      turb: 110,
      flutter: 0.85,
      size: rand(9, 18),
      vrot: rand(-4, 4),
      max: rand(3.5, 5.5),
      tag: this.tag,
    });
    if (p) this.petals.push(p);
  }

  private start(ctx: FrameContext, at: Vec2) {
    this.t0 = ctx.t;
    this.tag = Math.floor(Math.random() * 1e9) + 1;
    this.petals = [];
    this.clapAt = at;
    this.stageSwirl = false;
    this.stageForm = false;
    ctx.sfx('burst');
    const N = Math.round(2400 * ctx.intensity);
    for (let i = 0; i < N * 0.35; i++) {
      const a = rand(-Math.PI, 0) + rand(-0.4, 0.4);
      const v = rand(200, 900);
      this.addPetal(ctx, at.x, at.y, Math.cos(a) * v, Math.sin(a) * v);
    }
    for (let i = 0; i < 80 * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: starSprite(pick(['#f3c969', '#ffffff', '#ffb3d1'])), x: at.x, y: at.y, vx: Math.cos(a) * rand(100, 600), vy: Math.sin(a) * rand(100, 600), size: rand(6, 16), max: rand(0.6, 1.4), drag: 2.4 });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.t0 === null) return;
    const s = (ctx.t - this.t0) / 1000;
    const time = ctx.t / 1000;
    // explosion flash + rays
    if (s < 1.2) {
      const k = s / 1.2;
      radialGlow(g, this.clapAt.x, this.clapAt.y, ctx.view.unit * (0.2 + k * 0.6), '#fff4d6', (1 - k) * 0.9);
      lightRays(g, this.clapAt.x, this.clapAt.y, ctx.view.unit * 0.8, time, (1 - k) * 0.9, '#ffd6e8');
    }
    const formStart = T_SWIRL_END + 0.4;
    if (s < formStart) return;
    const appear = clamp((s - formStart) / (T_FORM_END - formStart));
    const fade = 1 - clamp((s - T_FORM_END - HOLD) / FADE);
    const alpha = appear * fade;
    if (alpha <= 0) return;
    const A = this.crown;
    radialGlow(g, A.x, A.y, A.scale * 0.9, '#ffd6e8', 0.35 * alpha);
    g.save();
    g.translate(A.x, A.y);
    g.rotate(A.angle);
    const W = A.scale * (0.85 + 0.15 * easeOutBack(appear));
    g.globalAlpha = alpha;
    // golden band with pearls
    g.strokeStyle = 'rgba(243,201,105,0.95)';
    g.lineWidth = Math.max(1.5, W * 0.018);
    g.shadowColor = 'rgba(243,201,105,0.9)';
    g.shadowBlur = W * 0.05;
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const x = -0.58 + (i / 30) * 1.16;
      const y = 0.16 * (x / 0.55) ** 2 + 0.03;
      if (i === 0) g.moveTo(x * W, y * W);
      else g.lineTo(x * W, y * W);
    }
    g.stroke();
    g.shadowBlur = 0;
    for (const el of LAYOUT) {
      const sp = this.sprite(el.kind);
      const size = el.size * W * (el.kind === 'leaf' ? 1 : 1.55) * (0.95 + 0.05 * Math.sin(time * 2 + el.x * 9));
      g.save();
      g.translate(el.x * W, el.y * W);
      g.rotate(el.rot);
      g.drawImage(sp, -size / 2, -size / 2, size, size);
      g.restore();
    }
    g.fillStyle = 'rgba(255,250,240,0.95)';
    for (let i = 0; i <= 12; i++) {
      const x = -0.5 + (i / 12) * 1.0;
      const y = 0.16 * (x / 0.55) ** 2 + 0.045;
      g.beginPath();
      g.arc(x * W, y * W, W * 0.011, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.globalAlpha = 1;
  }

  status(ctx: FrameContext): TrickStatus {
    if (this.t0 !== null) {
      const s = (ctx.t - this.t0) / 1000;
      if (s < T_SWIRL_END) return { text: 'Petals are swirling around you…', progress: s / T_SWIRL_END, step: 3 };
      return { text: 'Your royal floral tiara ♛', progress: null, step: 3, done: true };
    }
    const { left, right } = ctx.hands;
    if (!left || !right) return { text: 'Show both hands, apart, then clap in the centre', progress: null, step: 0 };
    const d = ctx.gestures.clap.lastDistance;
    if (d !== null && d > 2.8) return { text: 'Now bring them together quickly — clap!', progress: null, step: 2 };
    return { text: 'Move your hands apart (shoulder width), then clap', progress: null, step: 1 };
  }
}
