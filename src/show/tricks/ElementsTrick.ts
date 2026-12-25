import { realFlame } from '../../effects/fireTex';
import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { drawIceShard, drawWaterRibbon, emberSprite, flameTongue, frostFlake, lightningTree, mistSprite, smokeSprite, strokeArc } from '../../effects/elementFx';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import { crystalSprite, glowSprite, leafSprite, petalSprite, starSprite, waterBeadSprite } from '../../effects/sprites';
import { FINGER_TIPS, type TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';
import { Awakening } from '../awakening/Awakening';
import { ElementLink } from '../../gl/elements/elementLink';

export type Element = 'fire' | 'ice' | 'water' | 'nature' | 'lightning';
export const ELEMENTS: { id: Element; name: string; color: string; glyph: string }[] = [
  { id: 'fire', name: 'Fire', color: '#ff8a3d', glyph: '🜂' },
  { id: 'ice', name: 'Ice', color: '#bfeaff', glyph: '❄' },
  { id: 'water', name: 'Water', color: '#4fb3ff', glyph: '🜄' },
  { id: 'nature', name: 'Nature', color: '#5fbf6a', glyph: '❦' },
  { id: 'lightning', name: 'Lightning', color: '#9d7bff', glyph: 'ϟ' },
];

/** aura colours per element: glow, motes */
const AURA: Record<Element, [string, string]> = {
  fire: ['#ff7a2a', '#ffd27a'],
  ice: ['#9fdcff', '#ffffff'],
  water: ['#3fa8ff', '#bfe8ff'],
  nature: ['#58c46a', '#e2ffb8'],
  lightning: ['#8c6bff', '#e3d9ff'],
};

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
  /** lightning: charge built up in the palm (0..1) */
  private charge = 0;
  /** ice: how far the frost has spread (0..1) */
  private frost = 0;
  private frostBranches: { pts: Vec2[]; at: number }[] = [];
  private frostAnchor: Vec2 | null = null;
  private frostEdge: HTMLCanvasElement | null = null;
  private roots: Vine[] = [];
  private lastRoot = 0;
  private splashes: { x: number; y: number; born: number; r: number }[] = [];
  private lastSplash = 0;
  onElementChange: ((e: Element) => void) | null = null;
  /** the heart of each element in real 3D (WebGL); the 2D drawing stays as the fallback */
  private gl: ElementLink | null = null;
  /** how far the 3D effect is shown (fades in while casting, out after) */
  private glAmt = 0;
  private glVel: Vec2 = { x: 0, y: 0 };

  /** the secret second level of each element */
  readonly awakening = new Awakening();

  wantsSegmentation(active: boolean) {
    return active && this.awakening.wantsSegmentation;
  }

  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    return active && this.awakening.renderBehind(g, ctx);
  }

  setElement(e: Element, t: number) {
    if (e === this.element) return;
    this.element = e;
    this.changedAt = t;
    this.onElementChange?.(e);
  }

  enter() {
    this.gl ??= new ElementLink();
  }
  exit() {
    // the 3D elements stay built (hidden) for the next visit: rebuilding them meant
    // re-uploading meshes and recompiling five shaders every time the spell was chosen
    this.casting = false;
    this.glAmt = 0;
  }
  /** frees the 3D elements (the show is closing) */
  releaseGL() {
    this.gl?.dispose();
    this.gl = null;
  }
  reset() {
    this.awakening.reset();
    this.charge = 0;
    this.frost = 0;
    this.frostBranches = [];
    this.roots = [];
    this.splashes = [];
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
    this.awakening.update(ctx, active, this.element, active ? this.castHand(ctx) : null);
    this.vines = this.vines.filter((v) => t - v.born < 4200);
    this.bolts = this.bolts.filter((b) => t - b.born < b.life);
    this.ripples = this.ripples.filter((r) => t - r.born < 1400);
    this.roots = this.roots.filter((v) => t - v.born < 4200);
    this.splashes = this.splashes.filter((sp) => t - sp.born < 900);
    // the frost spreads while ice is cast and melts away otherwise
    const icing = active && this.casting && this.element === 'ice' && !this.awakening.engaged;
    this.frost = clamp(this.frost + ctx.dt * (icing ? 0.35 : -0.5));
    if (this.frost === 0) this.frostBranches = [];
    if (!(active && this.casting && this.element === 'lightning')) this.charge = Math.max(0, this.charge - ctx.dt * 2);
    const castingNow = active && this.casting && !this.awakening.engaged;
    this.glAmt = clamp(this.glAmt + ctx.dt * (castingNow ? 3 : -2.5));
    if (!active) {
      this.casting = false;
      // leaving Elements: crystals held on the hand must not linger in the next spell
      this.shards = [];
      return;
    }
    for (const e of ctx.events) {
      // while a guardian stands in its world, showing ANOTHER element's finger count
      // sends it home (its world fades) and chooses that element
      if (e.type === 'fingers' && e.count >= 1 && e.count <= 5 && this.awakening.engaged && ELEMENTS[e.count - 1].id !== this.element) {
        this.awakening.release(t);
      }
      // the element is locked while its legend is awake
      if (e.type === 'fingers' && e.count >= 1 && e.count <= 5 && !this.awakening.engaged) {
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
    if ((!h || this.element !== 'ice' || this.awakening.engaged) && this.shards.length) this.shatterIce(ctx);
    if (!h) return;
    this.lastPalm = ctx.map(h.palm);
    this.palmSize = ctx.view.len(h.size);

    const palm = ctx.map(h.palm);
    const size = ctx.view.len(h.size);
    const hv = { x: h.vel.x * ctx.view.scale * 0.35, y: h.vel.y * ctx.view.scale * 0.35 };
    this.glVel = { x: h.vel.x * ctx.view.scale, y: h.vel.y * ctx.view.scale };
    const k = ctx.intensity;
    // while a legend is awake the normal spell steps back (the aura stays)
    if (this.awakening.engaged) return;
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
    // (the fire's body is drawn in fireBody; these are the loose tongues that tear off and rise)
    const n = Math.max(2, Math.round(4 * k));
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
        vy: -(temp === 2 ? rand(110, 190) : temp === 1 ? rand(220, 350) : rand(260, 420)) + hv.y,
        size: size * (temp === 2 ? rand(0.4, 0.6) : temp === 1 ? rand(0.7, 1.0) : rand(0.9, 1.3)),
        grow: temp === 2 ? 0.3 : 0.4,
        max: temp === 2 ? rand(0.22, 0.34) : temp === 1 ? rand(0.5, 0.75) : rand(0.7, 1.05),
        drag: 1.2,
        turb: 240,
        rot: rand(-0.12, 0.12),
        // the outer red tongues are painted (not added as light), so the fire keeps its shape over bright rooms
        // loose tongues: soft wisps of light tearing off the top of the fire
        additive: true,
        alpha: temp === 2 ? 0.45 : temp === 1 ? 0.4 : 0.32,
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

  /**
   * The body of the fire burning in the palm: a few large real flame licks,
   * overlapping, rooted in the hand, each changing shape ~12×/s. Red-orange
   * outer flames are painted (they keep their colour over a bright room);
   * the yellow-white heart is added as light.
   */
  private fireBody(g: CanvasRenderingContext2D, p: Vec2, size: number, tMs: number) {
    const t = tMs / 1000;
    const fk = Math.floor(t * 12);
    const layers: [0 | 1 | 2, number, number, number, number, boolean][] = [
      // temp, count, height (× palm), spread (× palm), alpha, additive
      [0, 3, 2.6, 0.4, 0.75, false],
      [1, 3, 2.0, 0.28, 0.8, false],
      [1, 2, 1.6, 0.18, 0.45, true],
      [2, 2, 1.05, 0.12, 0.8, true],
    ];
    g.save();
    // a soft hot glow at the root, so the licks read as one fire, not separate spikes
    const rg = g.createRadialGradient(p.x, p.y - size * 0.35, 0, p.x, p.y - size * 0.35, size * 0.9);
    rg.addColorStop(0, 'rgba(255,170,60,0.55)');
    rg.addColorStop(0.5, 'rgba(240,90,20,0.3)');
    rg.addColorStop(1, 'rgba(200,40,10,0)');
    g.fillStyle = rg;
    g.fillRect(p.x - size, p.y - size * 1.3, size * 2, size * 2);
    for (const [temp, n, hm, spread, alpha, add] of layers) {
      g.globalCompositeOperation = add ? 'lighter' : 'source-over';
      g.globalAlpha = alpha;
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) - 0.5 : 0;
        const x = p.x + k * spread * size * 2 + Math.sin(t * 3.1 + i * 2.3 + temp) * size * 0.05;
        const h = size * hm * (0.82 + 0.18 * Math.sin(t * 7.3 + i * 1.7 + temp * 2)) * (1 - Math.abs(k) * 0.35);
        const base = p.y + size * 0.1;
        // licks drawn wider than tall-thin sprites, so they merge into one fire
        const w = h * (temp === 2 ? 1.2 : 1.6);
        g.drawImage(realFlame(temp, fk + i * 3 + temp * 7), x - w / 2, base - h, w, h);
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------- ice
  private castIce(ctx: FrameContext, palm: Vec2, size: number, k: number) {
    const t = ctx.t;
    this.frostAnchor = palm;
    if (!this.frostBranches.length) this.frostBranches = this.growFrost(size);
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
      ctx.particles.spawn({ sprite: waterBeadSprite(), additive: false, x: palm.x + Math.cos(a) * r, y: palm.y - size * 0.8 + Math.sin(a) * r * 0.4, vx: -Math.sin(a) * rand(60, 160) + hv.x, vy: rand(-180, -40) + hv.y, gravity: 650, size: rand(5, 11), max: rand(0.8, 1.4), drag: 0.15 });
    }
    if (t - this.lastRipple > 380) {
      this.lastRipple = t;
      this.ripples.push({ born: t });
    }
    // splashes where the falling water lands, below and beside the hand
    if (t - this.lastSplash > 230) {
      this.lastSplash = t;
      const x = palm.x + rand(-size * 2.2, size * 2.2);
      const y = Math.min(ctx.view.h - 8, palm.y + size * rand(1.6, 2.6));
      this.splashes.push({ x, y, born: t, r: size * rand(0.35, 0.6) });
      for (let i = 0; i < 7 * k + 2; i++) {
        const a = -Math.PI / 2 + rand(-0.9, 0.9);
        const v = rand(140, 320);
        ctx.particles.spawn({ sprite: waterBeadSprite(), additive: false, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 900, size: rand(3, 7), max: rand(0.4, 0.7), drag: 0.2 });
      }
    }
  }

  // ---------------------------------------------------------------- nature
  private castNature(ctx: FrameContext, palm: Vec2, size: number, hv: Vec2, k: number) {
    const t = ctx.t;
    // (with 3D on, the leaves and petals whirl around the hand in 3D instead)
    if (!this.gl?.ready && Math.random() < 0.6 * k) {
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
    // roots reach down from the hand and dig into the ground
    if (t - this.lastRoot > 520 && this.roots.length < 5) {
      this.lastRoot = t;
      this.roots.push({ pts: this.growRoot({ x: palm.x + rand(-size * 0.3, size * 0.3), y: palm.y + size * 0.4 }, size * rand(2.2, 3.4)), born: t, flower: '', width: size * rand(0.08, 0.12) });
    }
    if (t - this.lastVine > 380 && this.vines.length < 8) {
      this.lastVine = t;
      this.vines.push({ pts: this.growVine(palm, size * rand(2.8, 4.4)), born: t, flower: pick(['pink-rose', 'white-lily', 'peony', 'pink-lily', 'white-rose']), width: size * rand(0.07, 0.11) });
    }
  }

  // ---------------------------------------------------------------- lightning
  private castLightning(ctx: FrameContext, h: TrackedHand, palm: Vec2, size: number, k: number) {
    const t = ctx.t;
    // the palm charges up; strikes only reach out once it holds enough charge
    const before = this.charge;
    this.charge = Math.min(1, this.charge + ctx.dt * 1.1);
    if (before < 1 && this.charge >= 1) {
      // fully charged: one great strike, a big flash, and the charge drops
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + rand(-0.9, 0.9);
        const len = rand(size * 6, size * 9);
        this.bolts.push({ paths: lightningTree(palm, { x: palm.x + Math.cos(a) * len, y: palm.y + Math.sin(a) * len }, len * 0.32, 4 + Math.round(3 * k), Math.random), born: t, life: 260, w: 3.4 });
      }
      this.flashAt = t;
      this.bigFlash = true;
      ctx.sfx('zap', 1);
      this.charge = 0.35;
    }
    if (t - this.lastBolt < 90) return;
    this.lastBolt = t;
    const tips = FINGER_TIPS.map((i) => ctx.map(h.lm[i]));
    // crackling arcs between the fingertips
    for (let i = 0; i < tips.length - 1; i++) if (Math.random() < 0.7) this.bolts.push({ paths: lightningTree(tips[i], tips[i + 1], size * 0.35, 0, Math.random, 3), born: t, life: 110, w: 1.4 });
    // branching strikes reaching out
    if (this.charge > 0.5 && Math.random() < 0.55 + 0.3 * k) {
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

  private bigFlash = false;

  /** a root: heads downward, wandering, pulled by gravity */
  private growRoot(from: Vec2, len: number): Vec2[] {
    const pts: Vec2[] = [from];
    let a = Math.PI / 2 + rand(-0.8, 0.8);
    let p = from;
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      a += rand(-0.35, 0.35);
      a += (Math.PI / 2 - a) * 0.15; // gravity
      p = { x: p.x + Math.cos(a) * (len / steps), y: p.y + Math.sin(a) * (len / steps) };
      pts.push(p);
    }
    return pts;
  }

  /** frost dendrites spreading from the palm (relative to it), each with side twigs */
  private growFrost(size: number) {
    const out: { pts: Vec2[]; at: number }[] = [];
    const mains = 7;
    for (let m = 0; m < mains; m++) {
      let a = (m / mains) * Math.PI * 2 + rand(-0.3, 0.3);
      let p = { x: 0, y: 0 };
      const pts: Vec2[] = [p];
      const len = size * rand(1.6, 2.8);
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        a += rand(-0.18, 0.18);
        p = { x: p.x + Math.cos(a) * (len / steps), y: p.y + Math.sin(a) * (len / steps) };
        pts.push(p);
        // side twigs at ±60°, like a real frost crystal
        if (i > 2 && i % 3 === 0) {
          for (const s of [-1, 1]) {
            const ta = a + s * (Math.PI / 3);
            const tl = (len / steps) * rand(1.5, 3) * (1 - i / steps);
            out.push({ pts: [p, { x: p.x + Math.cos(ta) * tl, y: p.y + Math.sin(ta) * tl }], at: i / steps });
          }
        }
      }
      out.push({ pts, at: 0 });
    }
    return out;
  }

  /** frost creeping in from the edges of the picture (drawn once per stage size) */
  private frostEdgeSprite(w: number, h: number) {
    const c = this.frostEdge;
    if (c && c.width === Math.round(w) && c.height === Math.round(h)) return c;
    const cv = document.createElement('canvas');
    cv.width = Math.round(w);
    cv.height = Math.round(h);
    const g = cv.getContext('2d')!;
    const u = Math.min(w, h);
    // icy rim
    for (const [x0, y0, x1, y1] of [
      [0, 0, 0, u * 0.22],
      [0, h, 0, h - u * 0.22],
      [0, 0, u * 0.22, 0],
      [w, 0, w - u * 0.22, 0],
    ]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(225,245,255,0.55)');
      gr.addColorStop(1, 'rgba(225,245,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }
    // crystal feathers growing inward from the edges
    g.strokeStyle = 'rgba(240,252,255,0.75)';
    g.lineCap = 'round';
    const feather = (x: number, y: number, a: number, len: number, depth: number) => {
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      g.lineWidth = Math.max(0.6, depth * 0.7);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(ex, ey);
      g.stroke();
      if (depth <= 0) return;
      for (let i = 1; i <= 3; i++) {
        const k = i / 4;
        const px = x + Math.cos(a) * len * k;
        const py = y + Math.sin(a) * len * k;
        for (const s of [-1, 1]) feather(px, py, a + s * (Math.PI / 3), len * 0.38 * (1 - k * 0.5), depth - 1);
      }
    };
    const n = Math.round((w + h) / (u * 0.09));
    for (let i = 0; i < n; i++) {
      const side = i % 4;
      const along = Math.random();
      const [x, y, a] =
        side === 0 ? [along * w, 0, Math.PI / 2] : side === 1 ? [along * w, h, -Math.PI / 2] : side === 2 ? [0, along * h, 0] : [w, along * h, Math.PI];
      feather(x, y, a + rand(-0.5, 0.5), u * rand(0.06, 0.14), 2);
    }
    this.frostEdge = cv;
    return cv;
  }

  /** an aura that clings to the whole hand, in the element's colours */
  private aura(g: CanvasRenderingContext2D, ctx: FrameContext, h: TrackedHand, strength: number) {
    const [c1, c2] = AURA[this.element];
    const size = ctx.view.len(h.size);
    const time = ctx.t / 1000;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glow = glowSprite(c1);
    for (let i = 0; i < h.lm.length; i++) {
      const p = ctx.map(h.lm[i]);
      const tip = i % 4 === 0 && i > 0;
      const s = size * (tip ? 0.55 : 0.42) * (1 + Math.sin(time * 6 + i) * 0.08);
      g.globalAlpha = 0.22 * strength;
      g.drawImage(glow, p.x - s / 2, p.y - s / 2, s, s);
    }
    // motes circling the hand
    const palm = ctx.map(h.palm);
    const star = starSprite(c2);
    for (let i = 0; i < 7; i++) {
      const a = time * (1.6 + (i % 3) * 0.4) + (i * Math.PI * 2) / 7;
      const r = size * (1.1 + 0.25 * Math.sin(time * 2 + i));
      const s = size * 0.16;
      g.globalAlpha = 0.75 * strength;
      g.drawImage(star, palm.x + Math.cos(a) * r - s / 2, palm.y + Math.sin(a) * r * 0.8 - s / 2, s, s);
    }
    g.restore();
  }

  /** lightning: a crackling ball of plasma in the palm that grows with the charge */
  private chargeOrb(g: CanvasRenderingContext2D, ctx: FrameContext, palm: Vec2, size: number, orb3d = false) {
    const c = this.charge;
    if (c <= 0.02) return;
    const r = size * (0.25 + 0.45 * c);
    const time = ctx.t / 1000;
    radialGlow(g, palm.x, palm.y, r * 3, '#9d7bff', (orb3d ? 0.2 : 0.35) * c);
    // (the 3D plasma ball is the core when it is on)
    if (!orb3d) radialGlow(g, palm.x, palm.y, r * 1.2, '#ffffff', 0.5 * c);
    const n = 3 + Math.round(4 * c);
    for (let i = 0; i < n; i++) {
      const a = time * 7 + (i * Math.PI * 2) / n + Math.random() * 0.6;
      const end = { x: palm.x + Math.cos(a) * r * 1.6, y: palm.y + Math.sin(a) * r * 1.6 };
      for (const path of lightningTree(palm, end, r * 0.5, 0, Math.random, 3)) strokeArc(g, path, 1.2, '#c9b8ff', 0.8 * c);
    }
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
    // ---- nature: roots digging down from the hand
    for (const v of this.roots) {
      const age = (t - v.born) / 1000;
      const grow = clamp(age / 1.4);
      const n = Math.max(2, Math.floor(v.pts.length * grow));
      g.save();
      g.globalAlpha = 1 - clamp((age - 3) / 1.2);
      g.lineCap = 'round';
      for (let i = 1; i < n; i++) {
        const k = i / v.pts.length;
        g.strokeStyle = k < 0.4 ? '#6b4a2b' : '#87603a';
        g.lineWidth = Math.max(0.8, v.width * (1 - k * 0.85));
        g.beginPath();
        g.moveTo(v.pts[i - 1].x, v.pts[i - 1].y);
        g.lineTo(v.pts[i].x, v.pts[i].y);
        g.stroke();
        // fine rootlets
        if (i % 4 === 0) {
          const p = v.pts[i];
          const side = i % 8 ? 1 : -1;
          g.lineWidth = Math.max(0.6, v.width * 0.3 * (1 - k));
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.quadraticCurveTo(p.x + side * v.width * 3, p.y + v.width * 2, p.x + side * v.width * 5, p.y + v.width * 5);
          g.stroke();
        }
      }
      g.restore();
    }
    // ---- ice: frost creeping in from the edges, and frost ferns spreading from the palm
    if (this.frost > 0) {
      // the full-stage frost layer costs fill-rate: only at medium quality and up
      if (ctx.intensity >= 0.6) {
        g.save();
        g.globalAlpha = this.frost * 0.85;
        g.drawImage(this.frostEdgeSprite(ctx.view.w, ctx.view.h), 0, 0, ctx.view.w, ctx.view.h);
        g.restore();
      }
      const a = this.frostAnchor;
      if (a && this.frostBranches.length) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = 'rgba(215,242,255,0.55)';
        g.lineCap = 'round';
        for (const b of this.frostBranches) {
          const k = clamp((this.frost - b.at * 0.8) / 0.5);
          if (k <= 0) continue;
          const n = Math.max(2, Math.ceil(b.pts.length * k));
          g.lineWidth = b.at ? 0.7 : 1.2;
          g.beginPath();
          g.moveTo(a.x + b.pts[0].x, a.y + b.pts[0].y);
          for (let i = 1; i < n; i++) g.lineTo(a.x + b.pts[i].x, a.y + b.pts[i].y);
          if (b.pts.length === 2 && k < 1) {
            const q = b.pts[1];
            const p0 = b.pts[0];
            g.lineTo(a.x + p0.x + (q.x - p0.x) * k, a.y + p0.y + (q.y - p0.y) * k);
          }
          g.stroke();
        }
        g.restore();
      }
    }
    // ---- water: splash rings where the water lands
    for (const sp of this.splashes) {
      const k = (t - sp.born) / 900;
      g.save();
      g.strokeStyle = `rgba(190,232,255,${(1 - k) * 0.7})`;
      g.lineWidth = 1.5 * (1 - k) + 0.5;
      g.beginPath();
      g.ellipse(sp.x, sp.y, sp.r * (0.4 + k * 1.6), sp.r * (0.12 + k * 0.45), 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    const gl3d = this.gl?.ready ? this.gl : null;
    // ---- ice: crystals attached to the casting hand
    if (this.shards.length && this.lastPalm) {
      const p = this.lastPalm;
      radialGlow(g, p.x, p.y - this.palmSize * 0.6, this.palmSize * 1.8, '#9ad7ff', 0.18);
    }
    if (this.shards.length && this.lastPalm && !gl3d) {
      const p = this.lastPalm;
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
    if (active && this.casting && this.element === 'water' && this.lastPalm && !this.awakening.engaged) {
      const p = this.lastPalm;
      const S = this.palmSize;
      for (const r of gl3d ? [] : this.ripples) {
        const k = (t - r.born) / 1400;
        g.save();
        g.strokeStyle = `rgba(170,225,255,${(1 - k) * 0.6})`;
        g.lineWidth = 2 * (1 - k) + 0.5;
        g.beginPath();
        g.ellipse(p.x, p.y + S * 0.3, S * (0.6 + k * 2.2), S * (0.18 + k * 0.6), 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      for (let r = 0; r < (gl3d ? 0 : 3); r++) {
        const pts: Vec2[] = [];
        for (let i = 0; i <= 26; i++) {
          const u = i / 26;
          const a = time * (2.4 + r * 0.4) + u * Math.PI * 2.4 + (r * Math.PI * 2) / 3;
          const rad = S * (0.7 + 0.6 * u);
          pts.push({ x: p.x + Math.cos(a) * rad, y: p.y - S * (0.1 + u * 1.9) + Math.sin(a) * rad * 0.35 });
        }
        drawWaterRibbon(g, pts, S * 0.16, 0.9, time + r * 0.37);
      }
    }
    // ---- fire: heat haze above the flames (shimmering slices of the picture)
    if (active && this.casting && this.element === 'fire' && this.lastPalm && ctx.intensity >= 0.6 && !this.awakening.engaged) this.heatHaze(g, ctx, this.lastPalm, this.palmSize);
    // ---- lightning
    for (const b of this.bolts) {
      const a = 1 - (t - b.born) / b.life;
      const flicker = Math.random() < 0.2 ? 0.4 : 1;
      b.paths.forEach((pts, i) => strokeArc(g, pts, b.w * (i ? 0.55 : 1), '#a98bff', a * flicker));
    }
    const flashLen = this.bigFlash ? 260 : 120;
    const flash = 1 - (t - this.flashAt) / flashLen;
    if (flash > 0 && active) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(170,150,255,${flash * (this.bigFlash ? 0.32 : 0.12) * (ctx.reducedMotion ? 0.25 : 1)})`;
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    } else this.bigFlash = false;
    if (active) {
      const r = ctx.hands.right;
      const l = ctx.hands.left;
      // the element's aura clings to the casting hand (and, faintly, to the choosing hand)
      if (r && !r.stale) this.aura(g, ctx, r, this.casting ? 1 : 0.35);
      if (l && !l.stale) this.aura(g, ctx, l, 0.3);
      if (this.casting && r) {
        const p = ctx.map(r.palm);
        const size = ctx.view.len(r.size);
        const c = ELEMENTS.find((e) => e.id === this.element)!.color;
        radialGlow(g, p.x, p.y - size * 0.4, size * 1.6, c, this.element === 'fire' ? 0.22 : 0.18);
        if (this.element === 'fire' && !this.awakening.engaged && !gl3d) this.fireBody(g, p, size, t);
        if (this.element === 'lightning' && !this.awakening.engaged) this.chargeOrb(g, ctx, p, size, !!gl3d);
      }
    }
    // ---- the element's heart in 3D, in the casting palm
    if (gl3d && active && this.lastPalm) this.drawGL(g, ctx, gl3d);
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
    if (active) this.awakening.render(g, ctx);
  }

  /** where the camera picture lies on stage, so the water can bend the real room */
  private videoMap(ctx: FrameContext) {
    const a = ctx.map({ x: 0, y: 0 });
    const b = ctx.map({ x: ctx.frame.width, y: ctx.frame.height });
    return { video: ctx.video, videoMap: [a.x, a.y, b.x - a.x, b.y - a.y] as [number, number, number, number] };
  }

  private drawGL(g: CanvasRenderingContext2D, ctx: FrameContext, gl: ElementLink) {
    const p = this.lastPalm!;
    const S = this.palmSize;
    const t = ctx.t;
    gl.update({
      element: this.element,
      amount: this.glAmt,
      x: p.x,
      y: p.y,
      size: S,
      vx: this.glVel.x,
      vy: this.glVel.y,
      t: t / 1000,
      dt: ctx.dt,
      charge: this.charge,
      shards: this.shards.map((s) => ({ ang: s.ang, len: s.len, w: s.w, grow: clamp((t - s.born) / 420), seed: s.seed })),
      ...(this.element === 'water' ? this.videoMap(ctx) : {}),
    });
    const v = ctx.view;
    const x0 = Math.max(0, p.x - S * 3.2);
    const y0 = Math.max(0, p.y - S * 6.5);
    const x1 = Math.min(v.w, p.x + S * 3.2);
    const y1 = Math.min(v.h, p.y + S * 2.6);
    if (x1 - x0 > 1 && y1 - y0 > 1) gl.drawInto(g, x0, y0, x1 - x0, y1 - y0);
  }

  status(ctx: FrameContext): TrickStatus {
    const aw = this.awakening.status();
    if (aw) return aw;
    const el = ELEMENTS.find((e) => e.id === this.element)!;
    if (this.casting && this.element === 'lightning')
      return { text: this.charge > 0.5 ? 'Lightning! Hold your palm open to charge a great strike' : 'Charging lightning in your palm…', progress: this.charge, step: 3, done: true };
    if (this.casting) return { text: `Casting ${el.name}! Move your right hand to direct it`, progress: null, step: 3, done: true };
    if (ctx.gestures.holdProgress > 0 && ctx.gestures.holdProgress < 1 && ctx.hands.left)
      return { text: `Choosing… (${ctx.hands.left.features.fingerCount} finger${ctx.hands.left.features.fingerCount === 1 ? '' : 's'})`, progress: ctx.gestures.holdProgress, step: 1 };
    if (!ctx.hands.right) return { text: `${el.name} is ready — open your RIGHT palm to cast`, progress: null, step: 2 };
    return { text: `${el.name} selected — open your right palm wide to cast`, progress: null, step: 2 };
  }
}
