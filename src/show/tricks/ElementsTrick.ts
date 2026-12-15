import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { lightningPath, radialGlow, strokeBolt } from '../../effects/draw';
import { crystalSprite, dropSprite, flameSprite, glowSprite, leafSprite, petalSprite, starSprite } from '../../effects/sprites';
import { FINGER_TIPS, type TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

export type Element = 'fire' | 'ice' | 'water' | 'nature' | 'lightning';
export const ELEMENTS: { id: Element; name: string; color: string; glyph: string }[] = [
  { id: 'fire', name: 'Fire', color: '#ff8a3d', glyph: '🜂' },
  { id: 'ice', name: 'Ice', color: '#bfeaff', glyph: '❄' },
  { id: 'water', name: 'Water', color: '#4fb3ff', glyph: '🜄' },
  { id: 'nature', name: 'Nature', color: '#5fbf6a', glyph: '❦' },
  { id: 'lightning', name: 'Lightning', color: '#9d7bff', glyph: 'ϟ' },
];

interface Vine {
  pts: Vec2[];
  born: number;
}

/**
 * ELEMENTAL MAGIC — left-hand finger count picks the element, an open right
 * palm casts it from the hand.
 */
export class ElementsTrick implements Trick {
  readonly id = 'elements' as const;
  element: Element = 'fire';
  private changedAt = -1e9;
  private bolts: { pts: Vec2[]; born: number }[] = [];
  private lastBolt = 0;
  private vines: Vine[] = [];
  private lastVine = 0;
  private casting = false;
  onElementChange: ((e: Element) => void) | null = null;

  setElement(e: Element, t: number) {
    if (e === this.element) return;
    this.element = e;
    this.changedAt = t;
    this.onElementChange?.(e);
  }

  enter() {}
  exit() {
    this.casting = false;
  }
  reset() {
    this.bolts = [];
    this.vines = [];
  }

  private castHand(ctx: FrameContext): TrackedHand | null {
    const h = ctx.hands.right;
    return h && !h.stale && (h.features.shape === 'open' || h.features.shape === 'spread') ? h : null;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    this.vines = this.vines.filter((v) => t - v.born < 3500);
    this.bolts = this.bolts.filter((b) => t - b.born < 140);
    if (!active) {
      this.casting = false;
      return;
    }
    for (const e of ctx.events) {
      if (e.type === 'fingers' && e.count >= 1 && e.count <= 5) {
        const el = ELEMENTS[e.count - 1].id;
        if (el !== this.element) {
          this.setElement(el, t);
          ctx.sfx('element');
          const h = ctx.hands.left;
          if (h) this.burst(ctx, ctx.map(h.palm), 40);
        }
      }
    }
    const h = this.castHand(ctx);
    if (h && !this.casting) {
      this.casting = true;
      ctx.sfx(this.element === 'lightning' ? 'zap' : 'element');
    }
    if (!h) this.casting = false;
    if (!h) return;

    const palm = ctx.map(h.palm);
    const size = ctx.view.len(h.size);
    const hv = { x: h.vel.x * ctx.view.scale * 0.35, y: h.vel.y * ctx.view.scale * 0.35 };
    const k = ctx.intensity;
    const up = -1;
    switch (this.element) {
      case 'fire':
        for (let i = 0; i < 9 * k; i++) {
          ctx.particles.spawn({
            sprite: flameSprite(pick(['#ff8a3d', '#ffb347', '#ff5f3d'])),
            x: palm.x + rand(-size * 0.45, size * 0.45),
            y: palm.y + rand(-size * 0.3, size * 0.2),
            vx: rand(-40, 40) + hv.x,
            vy: up * rand(160, 340) + hv.y,
            size: rand(size * 0.35, size * 0.8),
            grow: 0.15,
            max: rand(0.45, 0.9),
            drag: 1.2,
            turb: 160,
            rot: rand(-0.3, 0.3),
          });
        }
        if (Math.random() < 0.6 * k)
          ctx.particles.spawn({ sprite: glowSprite('#ffb347'), x: palm.x, y: palm.y, vx: rand(-90, 90), vy: rand(-260, -120), gravity: -40, size: rand(3, 6), max: rand(1, 1.8), twinkle: 20 });
        break;
      case 'ice':
        for (let i = 0; i < 4 * k; i++) {
          const a = -Math.PI / 2 + rand(-0.9, 0.9);
          const v = rand(80, 260);
          ctx.particles.spawn({
            sprite: crystalSprite(pick(['#bfeaff', '#e8f8ff', '#9ad7ff'])),
            x: palm.x,
            y: palm.y,
            vx: Math.cos(a) * v + hv.x,
            vy: Math.sin(a) * v + hv.y,
            gravity: 60,
            size: rand(12, 30),
            max: rand(1.4, 2.4),
            drag: 1.1,
            vrot: rand(-2, 2),
            twinkle: 6,
          });
        }
        if (Math.random() < 0.5 * k)
          ctx.particles.spawn({ sprite: glowSprite('#bfeaff'), x: palm.x + rand(-size, size), y: palm.y + rand(-size, 0), vy: -15, size: rand(size, size * 2), max: 1.6, alpha: 0.25 });
        break;
      case 'water':
        for (let i = 0; i < 7 * k; i++) {
          const a = -Math.PI / 2 + Math.sin(t / 300) * 0.5 + rand(-0.25, 0.25);
          const v = rand(320, 520);
          ctx.particles.spawn({
            sprite: dropSprite(pick(['#4fb3ff', '#7fd1ff', '#2f8bff'])),
            x: palm.x,
            y: palm.y - size * 0.3,
            vx: Math.cos(a) * v + hv.x,
            vy: Math.sin(a) * v + hv.y,
            gravity: 720,
            size: rand(8, 16),
            max: rand(1, 1.6),
            drag: 0.2,
            rot: 0,
          });
        }
        if (Math.random() < 0.4 * k) ctx.particles.spawn({ sprite: glowSprite('#4fb3ff'), x: palm.x, y: palm.y, size: size * 1.4, max: 0.6, alpha: 0.35 });
        break;
      case 'nature':
        for (let i = 0; i < 3 * k; i++) {
          const flower = Math.random() < 0.3;
          ctx.particles.spawn({
            sprite: flower ? petalSprite(pick(['#ff8fb8', '#ffffff', '#f6c26b']), '#fff6fb') : leafSprite(pick(['#5fbf6a', '#8fd08f', '#3f8f4a'])),
            additive: false,
            x: palm.x + rand(-size * 0.4, size * 0.4),
            y: palm.y,
            vx: rand(-120, 120) + hv.x,
            vy: rand(-260, -120) + hv.y,
            gravity: 70,
            turb: 100,
            flutter: 0.85,
            size: rand(12, 24),
            max: rand(1.8, 3),
            vrot: rand(-3, 3),
            drag: 0.8,
          });
        }
        if (t - this.lastVine > 420 && this.vines.length < 7) {
          this.lastVine = t;
          this.vines.push({ pts: this.growVine(palm, size * 4), born: t });
        }
        break;
      case 'lightning':
        if (t - this.lastBolt > 70) {
          this.lastBolt = t;
          const tips = FINGER_TIPS.map((i) => ctx.map(h.lm[i]));
          for (let i = 0; i < 2 + Math.round(2 * k); i++) {
            const from = pick(tips);
            const a = rand(-Math.PI, 0) + rand(-0.4, 0.4);
            const len = rand(size * 2.5, size * 5.5);
            this.bolts.push({ pts: lightningPath(from, { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len }, len * 0.35), born: t });
          }
          for (let i = 0; i < tips.length - 1; i++) this.bolts.push({ pts: lightningPath(tips[i], tips[i + 1], size * 0.3, 3), born: t });
          if (Math.random() < 0.15) ctx.sfx('zap', 0.5);
        }
        if (Math.random() < 0.7 * k)
          ctx.particles.spawn({ sprite: starSprite(pick(['#9d7bff', '#9ad7ff', '#ffffff'])), x: palm.x + rand(-size, size), y: palm.y + rand(-size, size * 0.3), vx: rand(-100, 100), vy: rand(-100, 100), size: rand(4, 10), max: rand(0.2, 0.5) });
        break;
    }
  }

  private growVine(from: Vec2, len: number): Vec2[] {
    const pts: Vec2[] = [from];
    let a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
    let curl = rand(-0.12, 0.12);
    let p = from;
    const steps = 28;
    for (let i = 0; i < steps; i++) {
      curl += rand(-0.03, 0.03);
      a += curl;
      p = { x: p.x + Math.cos(a) * (len / steps), y: p.y + Math.sin(a) * (len / steps) };
      pts.push(p);
    }
    return pts;
  }

  private burst(ctx: FrameContext, at: Vec2, n: number) {
    const c = ELEMENTS.find((e) => e.id === this.element)!.color;
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: Math.random() < 0.5 ? starSprite(c) : glowSprite(c), x: at.x, y: at.y, vx: Math.cos(a) * rand(60, 300), vy: Math.sin(a) * rand(60, 300), drag: 2.2, size: rand(6, 16), max: rand(0.6, 1.2) });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    for (const v of this.vines) {
      const age = (t - v.born) / 1000;
      const grow = clamp(age / 1.1);
      const alpha = 1 - clamp((age - 2.3) / 1.2);
      const n = Math.max(2, Math.floor(v.pts.length * grow));
      g.save();
      g.globalAlpha = alpha;
      g.lineCap = 'round';
      g.strokeStyle = '#3f8f4a';
      g.lineWidth = 4;
      g.shadowColor = '#8fd08f';
      g.shadowBlur = 8;
      g.beginPath();
      for (let i = 0; i < n; i++) (i ? g.lineTo : g.moveTo).call(g, v.pts[i].x, v.pts[i].y);
      g.stroke();
      g.shadowBlur = 0;
      const leaf = leafSprite('#5fbf6a');
      for (let i = 3; i < n; i += 4) {
        const p = v.pts[i];
        const q = v.pts[i - 1];
        g.save();
        g.translate(p.x, p.y);
        g.rotate(Math.atan2(p.y - q.y, p.x - q.x) + (i % 8 ? 1.2 : -1.2));
        g.drawImage(leaf, -10, -18, 20, 20);
        g.restore();
      }
      if (n === v.pts.length) {
        const e = v.pts[v.pts.length - 1];
        g.drawImage(petalSprite('#ff8fb8', '#fff0f6'), e.x - 9, e.y - 9, 18, 18);
      }
      g.restore();
    }
    for (const b of this.bolts) strokeBolt(g, b.pts, 2.2, '#9d7bff', 1 - (t - b.born) / 140);
    if (active && this.casting) {
      const h = ctx.hands.right;
      if (h) {
        const p = ctx.map(h.palm);
        const c = ELEMENTS.find((e) => e.id === this.element)!.color;
        radialGlow(g, p.x, p.y, ctx.view.len(h.size) * 1.8, c, 0.55);
      }
    }
    // element change banner near the left hand
    const since = (t - this.changedAt) / 1000;
    if (active && since < 1.6) {
      const el = ELEMENTS.find((e) => e.id === this.element)!;
      const h = ctx.hands.left;
      const p = h ? ctx.map(h.palm) : { x: ctx.view.w * 0.25, y: ctx.view.h * 0.4 };
      g.save();
      g.globalAlpha = 1 - clamp((since - 1) / 0.6);
      g.font = `600 ${Math.round(ctx.view.unit * 0.05)}px Cinzel, Georgia, serif`;
      g.textAlign = 'center';
      g.fillStyle = el.color;
      g.shadowColor = el.color;
      g.shadowBlur = 20;
      g.fillText(el.name.toUpperCase(), p.x, p.y - ctx.view.unit * 0.12 - since * 20);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const el = ELEMENTS.find((e) => e.id === this.element)!;
    if (this.casting) return { text: `Casting ${el.name}! Move your right hand to direct it`, progress: null, step: 3, done: true };
    if (ctx.gestures.holdProgress > 0 && ctx.gestures.holdProgress < 1 && ctx.hands.left)
      return { text: `Choosing… (${ctx.hands.left.features.fingerCount} finger${ctx.hands.left.features.fingerCount === 1 ? '' : 's'})`, progress: ctx.gestures.holdProgress, step: 1 };
    if (!ctx.hands.right) return { text: `${el.name} is ready — open your RIGHT palm to cast`, progress: null, step: 2 };
    return { text: `${el.name} selected — open your right palm wide to cast`, progress: null, step: 2 };
  }
}
