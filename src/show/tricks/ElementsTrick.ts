import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { drawIceShard, drawWaterRibbon, emberSprite, flameTongue, frostFlake, lightningTree, mistSprite, smokeSprite, strokeArc } from '../../effects/elementFx';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import { crystalSprite, dropSprite, glowSprite, leafSprite, petalSprite, starSprite } from '../../effects/sprites';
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
  flower: string;
  width: number;
}
interface Shard {
  ang: number;
  len: number;
  w: number;
  born: number;
  seed: number;
}

/**
 * ELEMENTAL MAGIC — left-hand finger count picks the element, an open right
 * palm casts it from the hand.
 */
export class ElementsTrick implements Trick {
  readonly id = 'elements' as const;
  element: Element = 'fire';
  private changedAt = -1e9;
  private bolts: { paths: Vec2[][]; born: number; life: number; w: number }[] = [];
  private flashAt = -1e9;
  private shards: Shard[] = [];
  private lastShard = 0;
  private ripples: { born: number }[] = [];
  private lastRipple = 0;
  private lastPalm: Vec2 | null = null;
  private palmSize = 60;
  private flowerSprites = new Map<string, HTMLCanvasElement>();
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
    this.shards = [];
    this.ripples = [];
  }

  private castHand(ctx: FrameContext): TrackedHand | null {
    const h = ctx.hands.right;
    return h && !h.stale && (h.features.shape === 'open' || h.features.shape === 'spread') ? h : null;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    this.vines = this.vines.filter((v) => t - v.born < 4200);
    this.bolts = this.bolts.filter((b) => t - b.born < b.life);
    this.ripples = this.ripples.filter((r) => t - r.born < 1400);
    if (!active) {
      this.casting = false;
      return;
    }
    for (const e of ctx.events) {
      if (e.type === 'fingers' && e.count >= 1 && e.count <= 5) {
        const el = ELEMENTS[e.count - 1].id;
        if (el !== this.element) {
          if (this.shards.length) this.shatterIce(ctx);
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
    if ((!h || this.element !== 'ice') && this.shards.length) this.shatterIce(ctx);
    if (!h) return;
    this.lastPalm = ctx.map(h.palm);
    this.palmSize = ctx.view.len(h.size);

    const palm = ctx.map(h.palm);
    const size = ctx.view.len(h.size);
    const hv = { x: h.vel.x * ctx.view.scale * 0.35, y: h.vel.y * ctx.view.scale * 0.35 };
    const k = ctx.intensity;
    switch (this.element) {
      case 'fire':
        this.castFire(ctx, palm, size, hv, k);
        break;
      case 'ice':
        this.castIce(ctx, palm, size, k);
        break;
      case 'water':
        this.castWater(ctx, palm, size, hv, k);
        break;
      case 'nature':
        this.castNature(ctx, palm, size, hv, k);
        break;
      case 'lightning':
        this.castLightning(ctx, h, palm, size, k);
        break;
    }
  }

  // ---------------------------------------------------------------- fire
  private castFire(ctx: FrameContext, palm: Vec2, size: number, hv: Vec2, k: number) {
    // layered tongues: red outer flames, orange body, white-yellow core low in the fire
    const n = Math.max(3, Math.round(8 * k));
    for (let i = 0; i < n; i++) {
      // 1 core : 2 body : 2 outer — additive layers build a hot centre without blowing out to white
      const r = i % 5;
      const temp: 0 | 1 | 2 = r === 0 ? 2 : r < 3 ? 1 : 0;
      const spread = size * (temp === 2 ? 0.18 : temp === 1 ? 0.34 : 0.46);
      ctx.particles.spawn({
        sprite: flameTongue(temp),
        x: palm.x + rand(-spread, spread),
        y: palm.y - size * 0.35 + rand(-size * 0.1, size * 0.1),
        vx: rand(-20, 20) + hv.x,
        vy: -(temp === 2 ? rand(110, 190) : temp === 1 ? rand(200, 330) : rand(230, 380)) + hv.y,
        size: size * (temp === 2 ? rand(0.32, 0.5) : temp === 1 ? rand(0.5, 0.75) : rand(0.6, 0.95)),
        grow: temp === 2 ? 0.3 : 0.4,
        max: temp === 2 ? rand(0.22, 0.34) : temp === 1 ? rand(0.45, 0.7) : rand(0.6, 0.95),
        drag: 1.2,
        turb: 240,
        rot: rand(-0.12, 0.12),
        alpha: temp === 2 ? 0.6 : temp === 1 ? 0.55 : 0.48,
      });
    }
    // rising embers
    for (let i = 0; i < 2 * k; i++) {
      if (Math.random() > 0.7) continue;
      ctx.particles.spawn({ sprite: emberSprite(), x: palm.x + rand(-size * 0.4, size * 0.4), y: palm.y - size * 0.6, vx: rand(-60, 60) + hv.x * 0.5, vy: rand(-320, -150), gravity: -30, turb: 260, drag: 0.6, size: rand(3, 7), max: rand(1, 2.2), twinkle: 18 });
    }
    // dark smoke curling above the flames
    if (Math.random() < 0.35 * k)
      ctx.particles.spawn({ sprite: smokeSprite(), additive: false, x: palm.x + rand(-size * 0.3, size * 0.3), y: palm.y - size * 1.6, vx: rand(-20, 20), vy: rand(-90, -50), turb: 60, size: size * rand(0.8, 1.3), grow: 2.2, max: rand(1.4, 2.2), alpha: 0.22, drag: 0.4 });
  }

  // ---------------------------------------------------------------- ice
  private castIce(ctx: FrameContext, palm: Vec2, size: number, k: number) {
    const t = ctx.t;
    // crystals grow out of the palm in a fan
    if (this.shards.length < 11 && t - this.lastShard > 110) {
      this.lastShard = t;
      const i = this.shards.length;
      const ang = -Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.24 + rand(-0.08, 0.08);
      this.shards.push({ ang, len: size * rand(1.1, 2.3) * (1 - Math.abs(ang + Math.PI / 2) * 0.35), w: size * rand(0.12, 0.2), born: t, seed: Math.random() });
    }
    // frost flakes and cold mist
    for (let i = 0; i < 2 * k; i++) {
      const a = -Math.PI / 2 + rand(-1.2, 1.2);
      const v = rand(40, 160);
      ctx.particles.spawn({ sprite: frostFlake(), x: palm.x + rand(-size * 0.5, size * 0.5), y: palm.y - size * rand(0.2, 1.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 30, turb: 50, size: rand(6, 14), max: rand(1.2, 2.2), vrot: rand(-2, 2), twinkle: 6, drag: 1 });
    }
    if (Math.random() < 0.5 * k)
      ctx.particles.spawn({ sprite: mistSprite('#d8f2ff'), additive: false, x: palm.x + rand(-size, size), y: palm.y + rand(-size * 0.4, size * 0.3), vx: rand(-25, 25), vy: rand(5, 30), size: size * rand(1, 1.8), grow: 1.8, max: 1.8, alpha: 0.7, drag: 0.5 });
  }

  private shatterIce(ctx: FrameContext) {
    if (!this.shards.length || !this.lastPalm) return;
    const p = this.lastPalm;
    for (const s of this.shards) {
      for (let i = 0; i < 4 * ctx.intensity + 1; i++) {
        const d = rand(0.2, 1) * s.len;
        ctx.particles.spawn({ sprite: crystalSprite('#e8f8ff'), x: p.x + Math.cos(s.ang) * d, y: p.y + Math.sin(s.ang) * d, vx: rand(-160, 160), vy: rand(-200, 40), gravity: 500, size: rand(8, 16), max: rand(0.6, 1.1), vrot: rand(-8, 8) });
      }
    }
    ctx.sfx('zap', 0.4);
    this.shards = [];
  }

  // ---------------------------------------------------------------- water
  private castWater(ctx: FrameContext, palm: Vec2, size: number, hv: Vec2, k: number) {
    const t = ctx.t;
    // droplets flung off the streams, splashing down
    for (let i = 0; i < 3 * k; i++) {
      const a = rand(0, Math.PI * 2);
      const r = size * rand(0.8, 1.5);
      ctx.particles.spawn({ sprite: dropSprite(pick(['#4fb3ff', '#7fd1ff', '#bfe8ff'])), x: palm.x + Math.cos(a) * r, y: palm.y - size * 0.8 + Math.sin(a) * r * 0.4, vx: -Math.sin(a) * rand(60, 160) + hv.x, vy: rand(-180, -40) + hv.y, gravity: 650, size: rand(5, 11), max: rand(0.8, 1.4), drag: 0.15 });
    }
    if (t - this.lastRipple > 380) {
      this.lastRipple = t;
      this.ripples.push({ born: t });
    }
  }

  // ---------------------------------------------------------------- nature
  private castNature(ctx: FrameContext, palm: Vec2, size: number, hv: Vec2, k: number) {
    const t = ctx.t;
    if (Math.random() < 0.6 * k) {
      const flower = Math.random() < 0.4;
      ctx.particles.spawn({
        sprite: flower ? petalSprite(pick(['#ff8fb8', '#ffffff', '#f6c26b']), '#fff6fb') : leafSprite(pick(['#5fbf6a', '#8fd08f', '#3f8f4a'])),
        additive: false,
        x: palm.x + rand(-size * 0.4, size * 0.4),
        y: palm.y - size * 0.3,
        vx: rand(-90, 90) + hv.x,
        vy: rand(-200, -80) + hv.y,
        gravity: 60,
        turb: 90,
        flutter: 0.85,
        size: rand(12, 22),
        max: rand(2, 3.2),
        vrot: rand(-3, 3),
        drag: 0.8,
      });
    }
    if (t - this.lastVine > 380 && this.vines.length < 8) {
      this.lastVine = t;
      this.vines.push({ pts: this.growVine(palm, size * rand(2.8, 4.4)), born: t, flower: pick(['pink-rose', 'white-lily', 'peony', 'pink-lily', 'white-rose']), width: size * rand(0.07, 0.11) });
    }
  }

  // ---------------------------------------------------------------- lightning
  private castLightning(ctx: FrameContext, h: TrackedHand, palm: Vec2, size: number, k: number) {
    const t = ctx.t;
    if (t - this.lastBolt < 90) return;
    this.lastBolt = t;
    const tips = FINGER_TIPS.map((i) => ctx.map(h.lm[i]));
    // crackling arcs between the fingertips
    for (let i = 0; i < tips.length - 1; i++) if (Math.random() < 0.7) this.bolts.push({ paths: lightningTree(tips[i], tips[i + 1], size * 0.35, 0, Math.random, 3), born: t, life: 110, w: 1.4 });
    // branching strikes reaching out
    if (Math.random() < 0.55 + 0.3 * k) {
      const from = pick(tips);
      const a = -Math.PI / 2 + rand(-1.3, 1.3);
      const len = rand(size * 3, size * 6.5);
      this.bolts.push({ paths: lightningTree(from, { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len }, len * 0.3, 2 + Math.round(3 * k), Math.random), born: t, life: 170, w: 2.4 });
      this.flashAt = t;
      if (Math.random() < 0.3) ctx.sfx('zap', 0.5);
    }
    if (Math.random() < 0.8 * k)
      ctx.particles.spawn({ sprite: starSprite(pick(['#b49bff', '#9ad7ff', '#ffffff'])), x: palm.x + rand(-size, size), y: palm.y + rand(-size, size * 0.3), vx: rand(-140, 140), vy: rand(-140, 140), size: rand(4, 9), max: rand(0.15, 0.4) });
  }

  private growVine(from: Vec2, len: number): Vec2[] {
    const pts: Vec2[] = [from];
    let a = rand(-Math.PI * 0.92, -Math.PI * 0.08);
    let curl = rand(-0.1, 0.1);
    let p = from;
    const steps = 30;
    for (let i = 0; i < steps; i++) {
      curl += rand(-0.03, 0.03);
      a += curl;
      p = { x: p.x + Math.cos(a) * (len / steps), y: p.y + Math.sin(a) * (len / steps) };
      pts.push(p);
    }
    return pts;
  }

  /** heat distortion: horizontal slices of what is already drawn, shifted by a travelling wave */
  private hazeC: HTMLCanvasElement | null = null;

  private heatHaze(g: CanvasRenderingContext2D, ctx: FrameContext, palm: Vec2, size: number) {
    const dpr = ctx.view.dpr;
    const w = size * 2.6;
    const top = palm.y - size * 4.2;
    const bottom = palm.y - size * 0.8;
    const x0 = Math.max(0, palm.x - w / 2);
    const x1 = Math.min(ctx.view.w, palm.x + w / 2);
    if (x1 - x0 < 4 || bottom - top < 4) return;
    const slices = 14;
    const sh = (bottom - top) / slices;
    const time = ctx.t / 1000;
    const y0 = Math.max(0, top);
    // one snapshot of the region (drawing a canvas onto itself forces a full
    // snapshot per call — 14 of them were the mode's main cost)
    const sw = Math.ceil((x1 - x0) * dpr);
    const shh = Math.ceil((bottom - y0) * dpr);
    if (sw < 2 || shh < 2) return;
    const hz = (this.hazeC ??= document.createElement('canvas'));
    if (hz.width < sw || hz.height < shh) {
      hz.width = Math.max(hz.width, sw);
      hz.height = Math.max(hz.height, shh);
    }
    const hg = hz.getContext('2d')!;
    hg.clearRect(0, 0, sw, shh);
    hg.drawImage(g.canvas, x0 * dpr, y0 * dpr, sw, shh, 0, 0, sw, shh);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < slices; i++) {
      const y = top + i * sh;
      if (y < y0) continue;
      const fade = Math.sin(((i + 0.5) / slices) * Math.PI);
      const dx = Math.sin(time * 9 + i * 0.9) * size * 0.035 * fade;
      const sy = (y - y0) * dpr;
      g.drawImage(hz, 0, sy, sw, sh * dpr, (x0 + dx) * dpr, y * dpr, sw, sh * dpr);
    }
    g.restore();
  }

  private burst(ctx: FrameContext, at: Vec2, n: number) {
    const c = ELEMENTS.find((e) => e.id === this.element)!.color;
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: Math.random() < 0.5 ? starSprite(c) : glowSprite(c), x: at.x, y: at.y, vx: Math.cos(a) * rand(60, 300), vy: Math.sin(a) * rand(60, 300), drag: 2.2, size: rand(6, 16), max: rand(0.6, 1.2) });
    }
  }

  private flowerSprite(id: string) {
    let c = this.flowerSprites.get(id);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 96;
      const g = c.getContext('2d')!;
      g.translate(48, 48);
      drawFlowerAt(g, speciesById(id), 26, { bloom: 1, spin: 0.5, roll: 0, time: 0, stem: false });
      this.flowerSprites.set(id, c);
    }
    return c;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    const time = t / 1000;
    // ---- nature: tapering vines that grow, unfurl leaves and bloom
    for (const v of this.vines) {
      const age = (t - v.born) / 1000;
      const grow = clamp(age / 1.2);
      const alpha = 1 - clamp((age - 3) / 1.2);
      const n = Math.max(2, Math.floor(v.pts.length * grow));
      g.save();
      g.globalAlpha = alpha;
      g.lineCap = 'round';
      for (let i = 1; i < n; i++) {
        const k = i / v.pts.length;
        g.strokeStyle = k < 0.5 ? '#2f6b3c' : '#4a9a55';
        g.lineWidth = Math.max(1, v.width * (1 - k * 0.8));
        g.beginPath();
        g.moveTo(v.pts[i - 1].x, v.pts[i - 1].y);
        g.lineTo(v.pts[i].x, v.pts[i].y);
        g.stroke();
      }
      const leaf = leafSprite('#5fbf6a');
      for (let i = 3; i < n; i += 3) {
        const p = v.pts[i];
        const q = v.pts[i - 1];
        const unfurl = clamp((n - i) / 6);
        const s = v.width * 7 * (1 - (i / v.pts.length) * 0.5) * unfurl;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(Math.atan2(p.y - q.y, p.x - q.x) + (i % 6 ? 1.1 : -1.1) + Math.sin(time * 2 + i) * 0.08);
        g.drawImage(leaf, -s / 2, -s, s, s);
        g.restore();
      }
      const bloomK = clamp((age - 1.1) / 0.6);
      if (bloomK > 0) {
        const e = v.pts[v.pts.length - 1];
        const s = v.width * 11 * (0.3 + 0.7 * bloomK);
        g.drawImage(this.flowerSprite(v.flower), e.x - s / 2, e.y - s / 2, s, s);
      }
      g.restore();
    }
    // ---- ice: crystals attached to the casting hand
    if (this.shards.length && this.lastPalm) {
      const p = this.lastPalm;
      radialGlow(g, p.x, p.y - this.palmSize * 0.6, this.palmSize * 1.8, '#9ad7ff', 0.18);
      const sorted = [...this.shards].sort((a, b) => a.w - b.w);
      for (const s of sorted) {
        const grow = clamp((t - s.born) / 420);
        drawIceShard(g, { x: p.x + Math.cos(s.ang) * this.palmSize * 0.2, y: p.y + Math.sin(s.ang) * this.palmSize * 0.2 }, s.ang, s.len * (1 - Math.pow(1 - grow, 3)), s.w, 0.95, s.seed);
      }
      // glints running along the crystals
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const s of this.shards) {
        const k = (time * 0.8 + s.seed) % 1;
        const d = s.len * k;
        g.globalAlpha = Math.sin(k * Math.PI) * 0.9;
        const sz = s.w * 1.6;
        g.drawImage(starSprite('#ffffff'), p.x + Math.cos(s.ang) * d - sz / 2, p.y + Math.sin(s.ang) * d - sz / 2, sz, sz);
      }
      g.restore();
    }
    // ---- water: streams spiralling around the hand + ripples
    if (active && this.casting && this.element === 'water' && this.lastPalm) {
      const p = this.lastPalm;
      const S = this.palmSize;
      for (const r of this.ripples) {
        const k = (t - r.born) / 1400;
        g.save();
        g.strokeStyle = `rgba(170,225,255,${(1 - k) * 0.6})`;
        g.lineWidth = 2 * (1 - k) + 0.5;
        g.beginPath();
        g.ellipse(p.x, p.y + S * 0.3, S * (0.6 + k * 2.2), S * (0.18 + k * 0.6), 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      for (let r = 0; r < 3; r++) {
        const pts: Vec2[] = [];
        for (let i = 0; i <= 26; i++) {
          const u = i / 26;
          const a = time * (2.4 + r * 0.4) + u * Math.PI * 2.4 + (r * Math.PI * 2) / 3;
          const rad = S * (0.7 + 0.6 * u);
          pts.push({ x: p.x + Math.cos(a) * rad, y: p.y - S * (0.1 + u * 1.9) + Math.sin(a) * rad * 0.35 });
        }
        drawWaterRibbon(g, pts, S * 0.16, 0.85);
      }
    }
    // ---- fire: heat haze above the flames (shimmering slices of the picture)
    if (active && this.casting && this.element === 'fire' && this.lastPalm && ctx.intensity >= 0.6) this.heatHaze(g, ctx, this.lastPalm, this.palmSize);
    // ---- lightning
    for (const b of this.bolts) {
      const a = 1 - (t - b.born) / b.life;
      const flicker = Math.random() < 0.2 ? 0.4 : 1;
      b.paths.forEach((pts, i) => strokeArc(g, pts, b.w * (i ? 0.55 : 1), '#a98bff', a * flicker));
    }
    const flash = 1 - (t - this.flashAt) / 120;
    if (flash > 0 && active) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(150,130,255,${flash * 0.12})`;
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    }
    if (active && this.casting) {
      const h = ctx.hands.right;
      if (h) {
        const p = ctx.map(h.palm);
        const c = ELEMENTS.find((e) => e.id === this.element)!.color;
        radialGlow(g, p.x, p.y - ctx.view.len(h.size) * 0.4, ctx.view.len(h.size) * 1.6, c, this.element === 'fire' ? 0.32 : 0.18);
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
