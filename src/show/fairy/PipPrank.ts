/**
 * PIP'S REVENGE: the fairy's secret pranks. Friendly, short, never scary.
 *
 * How it starts (a secret, it is in no menu):
 *  - poke Pip with your fingertip (hold it on her for a moment): revenge!
 *  - or, in Mischief mode, now and then when the stage is quiet she hatches
 *    a plan by herself (at most once every few minutes);
 *  - or the `pip-prank` command.
 *
 * The pranks:
 *  - teleport: her wand "malfunctions": the picture glitches and the room
 *    behind you becomes the Moon (Apollo 17), then Mars (Curiosity), then
 *    home again — you stay cut out in front (real NASA photos);
 *  - raincloud: a grumpy little raincloud appears over your head and rains
 *    on you only… then says sorry with heart raindrops and a rainbow;
 *  - fizzle: she announces her greatest spell, it fizzles into a sad puff of
 *    smoke… then SURPRISE: fireworks, petals and gold everywhere.
 *
 * Click Pip at any moment: the prank stops at once and she turns innocent
 * and helpful (Guide Mode).
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import { LM } from '../../vision/types';
import { makeCanvas } from '../dragon/texture';
import { drawCloudBody, drawCloudFace, drawRainbow, heartDrop, type CloudFace } from '../heart/cloudArt';
import type { FrameContext } from '../types';
import type { FairyMode } from './personality';

const TAU = Math.PI * 2;

export type PrankId = 'teleport' | 'raincloud' | 'fizzle';
export const PRANKS: PrankId[] = ['teleport', 'raincloud', 'fizzle'];

/** a planned step of a prank: name and how long it lasts (s) */
type Step = { name: string; s: number };

const PLAN: Step = { name: 'plan', s: 2.4 };
const SCRIPTS: Record<PrankId, Step[]> = {
  teleport: [PLAN, { name: 'glitch1', s: 0.9 }, { name: 'moon', s: 5.2 }, { name: 'glitch2', s: 0.7 }, { name: 'mars', s: 5.2 }, { name: 'glitch3', s: 0.7 }, { name: 'home', s: 2.6 }],
  raincloud: [PLAN, { name: 'arrive', s: 1 }, { name: 'rain', s: 5.5 }, { name: 'sorry', s: 4.2 }, { name: 'leave', s: 1.6 }],
  fizzle: [PLAN, { name: 'announce', s: 2.4 }, { name: 'charge', s: 1.8 }, { name: 'fizzle', s: 0.6 }, { name: 'sad', s: 2.8 }, { name: 'surprise', s: 4.5 }],
};

/** wait between automatic pranks (s), and how long the stage must be quiet first */
const AUTO_GAP_S = 240;
const AUTO_FIRST_S = 120;
const QUIET_S = 6;
const POKE_S = 0.35;

const PHOTOS = { moon: 'prank/moon-apollo17.webp', mars: 'prank/mars-curiosity.webp' };
const images = new Map<string, HTMLImageElement>();
function photo(src: string): HTMLImageElement | null {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}${src}`;
    images.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export interface PrankFrameInfo {
  mode: FairyMode;
  /** where Pip is, and her size, in stage px */
  pip: Vec2;
  pipR: number;
  /** the current spell is resting (first step, nothing going on) */
  quiet: boolean;
  /** Pip's cue channel (her lines) */
  say: (beat: PrankBeat) => void;
  /** send Pip to hover beside something for a while */
  visit: (at: { x: number; y: number; r: number }, seconds: number) => void;
}

export type PrankBeat =
  | 'poked'
  | 'plan'
  | 'moon'
  | 'mars'
  | 'home'
  | 'cloud'
  | 'cloud-sorry'
  | 'announce'
  | 'fizzle'
  | 'surprise'
  | 'innocent';

interface Drop {
  x: number;
  y: number;
  vy: number;
  end: number;
  heart: boolean;
}

export class PipPrank {
  active: PrankId | null = null;
  step = '';
  /** how many pranks have been played */
  played = 0;
  private script: Step[] = [];
  private stepIdx = 0;
  private stepAt = 0;
  private lastPrankAt = -1e9;
  private showAt: number | null = null;
  private quietSince: number | null = null;
  private pokeHold = 0;
  private cancel = false;
  private next = 0;
  private envK = 0;
  private env: 'moon' | 'mars' | null = null;
  private glitchK = 0;
  private cloud = { x: 0, y: 0, R: 40, k: 0, ready: false };
  private drops: Drop[] = [];
  private charge: Vec2 = { x: 0, y: 0 };
  private flash = 0;
  private cloudC: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;
  private scan: CanvasPattern | null = null;

  /** the performer is needed cut out while the room is swapped */
  wantsSegmentation() {
    return this.active === 'teleport';
  }

  /** start a prank now (null = the next one in turn) */
  start(ctx: FrameContext, info: PrankFrameInfo, id: PrankId | null = null, poked = false) {
    const which = id ?? PRANKS[this.next % PRANKS.length];
    this.next = PRANKS.indexOf(which) + 1;
    this.active = which;
    this.script = SCRIPTS[which];
    this.stepIdx = -1;
    this.lastPrankAt = ctx.t;
    this.played++;
    this.drops = [];
    this.cloud.ready = false;
    this.cloud.k = 0;
    this.env = null;
    if (which === 'teleport') {
      photo(PHOTOS.moon);
      photo(PHOTOS.mars);
    }
    info.say(poked ? 'poked' : 'plan');
    this.advance(ctx, info);
  }

  /** the user clicked Pip: stop at once (the engine turns her innocent) */
  requestCancel() {
    if (this.active) this.cancel = true;
    return !!this.active;
  }

  reset() {
    this.active = null;
    this.step = '';
    this.env = null;
    this.envK = 0;
    this.glitchK = 0;
    this.drops = [];
    this.cancel = false;
    this.flash = 0;
  }

  private advance(ctx: FrameContext, info: PrankFrameInfo) {
    this.stepIdx++;
    if (this.stepIdx >= this.script.length) {
      this.active = null;
      this.step = '';
      this.env = null;
      return;
    }
    this.step = this.script[this.stepIdx].name;
    this.stepAt = ctx.t;
    this.enterStep(ctx, info);
  }

  private enterStep(ctx: FrameContext, info: PrankFrameInfo) {
    const v = ctx.view;
    switch (this.step) {
      case 'glitch1':
      case 'glitch2':
      case 'glitch3':
        ctx.sfx('glitch', 0.8);
        break;
      case 'moon':
        this.env = 'moon';
        info.say('moon');
        break;
      case 'mars':
        this.env = 'mars';
        info.say('mars');
        break;
      case 'home':
        this.env = null;
        info.say('home');
        ctx.sfx('sparkle', 0.6);
        break;
      case 'arrive': {
        const sp = this.cloudSpot(ctx);
        this.cloud = { x: sp.x, y: sp.y - sp.R * 0.6, R: sp.R, k: 0, ready: true };
        ctx.sfx('poof', 0.4);
        info.say('cloud');
        info.visit({ x: this.cloud.x, y: this.cloud.y, r: this.cloud.R * 1.1 }, 7);
        break;
      }
      case 'rain':
        ctx.sfx('rain', 0.5);
        break;
      case 'sorry':
        info.say('cloud-sorry');
        ctx.sfx('chime', 0.6);
        break;
      case 'announce': {
        // high up, and beside the face, never on it
        const hd = this.headTop(ctx);
        const side = hd.x < v.w / 2 ? 1 : -1;
        this.charge = ctx.head ? { x: clamp(hd.x + side * hd.r * 3.6, v.w * 0.12, v.w * 0.88), y: v.h * 0.24 } : { x: v.w * 0.5, y: v.h * 0.26 };
        info.say('announce');
        info.visit({ x: this.charge.x, y: this.charge.y, r: v.unit * 0.08 }, 6);
        break;
      }
      case 'charge':
        ctx.sfx('summon', 0.7);
        break;
      case 'fizzle':
        ctx.sfx('fizzle', 0.9);
        this.puff(ctx);
        break;
      case 'sad':
        info.say('fizzle');
        break;
      case 'surprise':
        info.say('surprise');
        ctx.sfx('finale', 0.9);
        ctx.sfx('burst', 0.8);
        this.flash = 1;
        this.fireworks(ctx);
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------ update
  update(ctx: FrameContext, info: PrankFrameInfo) {
    const { t, dt } = ctx;
    this.showAt ??= t;
    this.flash = Math.max(0, this.flash - dt * 1.6);

    if (this.cancel) {
      this.cancel = false;
      this.reset();
      info.say('innocent');
      ctx.sfx('chime', 0.5);
      // tidy sparkles where she stands
      for (let i = 0; i < 16; i++) ctx.particles.spawn({ sprite: starSprite('#9ff5e6'), x: info.pip.x, y: info.pip.y, vx: rand(-80, 80), vy: rand(-80, 40), size: rand(4, 8), max: rand(0.5, 0.9), drag: 1.5, additive: true });
      return;
    }

    if (!this.active) {
      // a poke: a fingertip held on Pip
      const tips = [ctx.hands.left, ctx.hands.right].filter((h) => h && !h.stale).map((h) => ctx.map(h!.lm[LM.INDEX_TIP]));
      const touching = tips.some((q) => Math.hypot(q.x - info.pip.x, q.y - info.pip.y) < info.pipR * 1.15);
      this.pokeHold = touching ? this.pokeHold + dt : 0;
      if (this.pokeHold > POKE_S && info.mode === 'mischief' && t - this.lastPrankAt > 8000) {
        this.pokeHold = 0;
        this.start(ctx, info, null, true);
        return;
      }
      // now and then, by herself, when the stage is quiet and you're there to see it
      const anyHand = tips.length > 0;
      if (info.mode === 'mischief' && info.quiet && !anyHand && ctx.head) this.quietSince ??= t;
      else this.quietSince = null;
      if (this.quietSince !== null && t - this.quietSince > QUIET_S * 1000 && t - this.showAt > AUTO_FIRST_S * 1000 && t - this.lastPrankAt > AUTO_GAP_S * 1000) {
        this.quietSince = null;
        this.start(ctx, info);
      }
      this.envK = lerp(this.envK, 0, clamp(dt * 3));
      this.glitchK = 0;
      return;
    }

    const cur = this.script[this.stepIdx];
    if (t - this.stepAt > cur.s * 1000) this.advance(ctx, info);
    if (!this.active) return;
    const e = (t - this.stepAt) / 1000;

    // glitches: strong, then gone
    this.glitchK = this.step.startsWith('glitch') ? Math.sin(Math.PI * clamp(e / this.script[this.stepIdx].s)) : 0;
    // the swapped room snaps in during a glitch
    const wantEnv = this.env !== null;
    this.envK = wantEnv ? Math.min(1, this.envK + dt * 6) : Math.max(0, this.envK - dt * 6);
    if (this.env === 'moon' && Math.random() < 6 * ctx.intensity * dt) {
      // slow lunar dust drifting in low gravity
      ctx.particles.spawn({ sprite: glowSprite('#d8d4cc'), x: rand(0, ctx.view.w), y: ctx.view.h * rand(0.75, 1), vx: rand(-10, 10), vy: rand(-30, -10), gravity: 6, size: rand(4, 9), max: rand(2, 3.5), alpha: 0.5 });
    }
    if (this.env === 'mars' && Math.random() < 10 * ctx.intensity * dt) {
      // a dusty Martian breeze
      ctx.particles.spawn({ sprite: glowSprite('#c98a5c'), x: -20, y: ctx.view.h * rand(0.3, 1), vx: rand(120, 260), vy: rand(-10, 10), size: rand(30, 80), max: rand(2.5, 4), alpha: 0.12 });
    }

    if (this.active === 'raincloud') this.updateCloud(ctx, e);
    if (this.active === 'fizzle') this.updateFizzle(ctx, e);
  }

  private headTop(ctx: FrameContext) {
    if (ctx.head) {
      const c = ctx.map(ctx.head.crown);
      return { x: c.x, y: c.y, r: ctx.view.len(ctx.head.width) * 0.55 };
    }
    return { x: ctx.view.w * 0.5, y: ctx.view.h * 0.3, r: ctx.view.unit * 0.09 };
  }

  /** where the raincloud floats: above the head, or (no room up there) beside it, never over the face */
  private cloudSpot(ctx: FrameContext) {
    const p = this.headTop(ctx);
    const v = ctx.view;
    let R = clamp((p.y - v.h * 0.02) / 2.1, p.r * 0.7, p.r * 1.25);
    if (p.y - R * 1.35 - R * 0.75 >= 0) return { x: p.x, y: p.y - R * 1.35, R, rainTo: [p.y - p.r * 0.1, p.y + p.r * 1.4] as const };
    // not enough sky above the head: hover by the ear and rain on the shoulder
    R = p.r * 0.95;
    const side = p.x < v.w / 2 ? 1 : -1;
    const x = clamp(p.x + side * p.r * 2.1, R, v.w - R);
    const y = Math.max(R * 0.8, p.y);
    return { x, y, R, rainTo: [p.y + p.r * 1.7, p.y + p.r * 2.8] as const };
  }

  private updateCloud(ctx: FrameContext, e: number) {
    const { dt } = ctx;
    const spot = this.cloudSpot(ctx);
    const c = this.cloud;
    const target = { x: spot.x, y: spot.y };
    if (this.step === 'leave') target.y = -c.R * 2;
    c.x = lerp(c.x, target.x, clamp(dt * 3));
    c.y = lerp(c.y, target.y, clamp(dt * (this.step === 'leave' ? 1.6 : 3)));
    c.R = lerp(c.R, spot.R, clamp(dt * 2));
    c.k = this.step === 'arrive' ? easeOutCubic(clamp(e / 1)) : this.step === 'leave' ? 1 - clamp(e / 1.6) : 1;
    const raining = this.step === 'rain' || this.step === 'sorry';
    const rate = this.step === 'rain' ? 70 : 14;
    if (raining) {
      const n = rate * dt * Math.max(0.5, ctx.intensity);
      for (let i = 0; i < n + (Math.random() < n % 1 ? 1 : 0); i++) {
        this.drops.push({ x: c.x + rand(-0.7, 0.7) * c.R, y: c.y + c.R * 0.35, vy: rand(500, 700), end: rand(spot.rainTo[0], spot.rainTo[1]), heart: this.step === 'sorry' });
      }
      if (this.step === 'rain' && Math.random() < dt * 1.6) ctx.sfx('rain', 0.25);
    }
    for (const d of this.drops) {
      d.y += (d.heart ? d.vy * 0.45 : d.vy) * dt;
    }
    this.drops = this.drops.filter((d) => {
      if (d.y < d.end) return true;
      if (!d.heart && Math.random() < 0.5) ctx.particles.spawn({ sprite: glowSprite('#cfe6ff'), x: d.x, y: d.end, vx: rand(-60, 60), vy: rand(-90, -30), gravity: 500, size: rand(2, 4), max: 0.35, alpha: 0.7 });
      if (d.heart && Math.random() < 0.5) ctx.particles.spawn({ sprite: starSprite('#ffc2d8'), x: d.x, y: d.end, vx: rand(-40, 40), vy: rand(-60, -20), size: rand(4, 7), max: 0.6, additive: true });
      return false;
    });
  }

  private updateFizzle(ctx: FrameContext, e: number) {
    const P = this.charge;
    const R = ctx.view.unit * 0.3;
    if (this.step === 'announce' || this.step === 'charge') {
      // stars gather toward the point
      const rate = this.step === 'charge' ? 40 : 10;
      if (Math.random() < rate * ctx.intensity * ctx.dt * 4) {
        const a = rand(0, TAU);
        const r = R * rand(0.7, 1.2);
        ctx.particles.spawn({ sprite: starSprite(['#ffe9a8', '#ffc8f0', '#c9f2ff'][Math.floor(rand(0, 3))]), x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.6, vy: -Math.sin(a) * r * 1.6, drag: 1.2, size: rand(4, 9), max: 0.6, additive: true });
      }
    }
    if (this.step === 'sad' && e < 1.8 && Math.random() < ctx.dt * 3) {
      // one sad little spark droops down
      ctx.particles.spawn({ sprite: starSprite('#9a9aa8'), x: P.x + rand(-10, 10), y: P.y + 10, vx: rand(-8, 8), vy: 20, gravity: 60, size: 5, max: 1.6, alpha: 0.7 });
    }
    if (this.step === 'surprise') {
      // petals and gold rain over the whole stage
      const v = ctx.view;
      if (e < 3.4 && Math.random() < 0.9) {
        for (let i = 0; i < Math.ceil(3 * ctx.intensity); i++) {
          const [b, tip] = PETAL_COLORS[Math.floor(rand(0, PETAL_COLORS.length))];
          ctx.particles.spawn({ sprite: petalSprite(b, tip), x: rand(0, v.w), y: -20, vx: rand(-30, 30), vy: rand(60, 140), gravity: 30, size: rand(14, 26), max: rand(3, 4.5), flutter: rand(1.5, 3), vrot: rand(-2, 2) });
          ctx.particles.spawn({ sprite: starSprite('#ffd98a'), x: rand(0, v.w), y: -10, vx: rand(-20, 20), vy: rand(90, 200), size: rand(3, 7), max: rand(2, 3), additive: true, twinkle: 8 });
        }
      }
      if (e > 0.6 && e < 2.4 && Math.random() < ctx.dt * 2.2) this.fireworks(ctx, 1);
    }
  }

  private puff(ctx: FrameContext) {
    const P = this.charge;
    for (let i = 0; i < 22; i++) {
      ctx.particles.spawn({ sprite: glowSprite(i % 3 ? '#8a8a94' : '#b8b8c0'), x: P.x + rand(-12, 12), y: P.y + rand(-8, 8), vx: rand(-50, 50), vy: rand(-60, -10), drag: 1.4, size: rand(30, 70), max: rand(1.2, 2), alpha: 0.4 });
    }
  }

  private fireworks(ctx: FrameContext, n = 3) {
    const v = ctx.view;
    for (let k = 0; k < n; k++) {
      const cx = n === 1 ? rand(0.15, 0.85) * v.w : v.w * (0.22 + k * 0.28);
      const cy = rand(0.15, 0.4) * v.h;
      const col = ['#ffd98a', '#ff9cc0', '#9fd8ff', '#c9a6ff', '#a8ffcf'][Math.floor(rand(0, 5))];
      const m = Math.round(36 * ctx.intensity);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * TAU;
        const sp = rand(160, 260);
        ctx.particles.spawn({ sprite: starSprite(col), x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, gravity: 90, drag: 1.1, size: rand(4, 8), max: rand(1.1, 1.7), additive: true, twinkle: 6 });
      }
      ctx.particles.spawn({ sprite: glowSprite(col), x: cx, y: cy, vx: 0, vy: 0, size: v.unit * 0.25, max: 0.5, alpha: 0.6, additive: true });
    }
    ctx.sfx('burst', 0.5);
  }

  // ------------------------------------------------------------ render
  /** the swapped room (behind the performer) */
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext): boolean {
    const env = this.lastEnv();
    if (this.envK <= 0.01 || !env) return false;
    const img = photo(PHOTOS[env]);
    if (!img) return false;
    const v = ctx.view;
    g.save();
    g.globalAlpha = this.envK * (ctx.segmentation ? 1 : 0.65);
    const sc = Math.max(v.w / img.naturalWidth, v.h / img.naturalHeight) * 1.04;
    const dw = img.naturalWidth * sc;
    const dh = img.naturalHeight * sc;
    const drift = Math.sin(ctx.t / 3000) * (dw - v.w) * 0.3;
    g.drawImage(img, (v.w - dw) / 2 + drift, (v.h - dh) / 2, dw, dh);
    g.restore();
    return true;
  }
  private envMem: 'moon' | 'mars' | null = null;
  private lastEnv() {
    if (this.env) this.envMem = this.env;
    return this.envMem;
  }

  /** the prank's own objects and the glitch, over the scene (under Pip) */
  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.active === 'raincloud') this.renderCloud(g, ctx);
    if (this.active === 'fizzle') this.renderFizzle(g, ctx);
    if (this.glitchK > 0.01) this.renderGlitch(g, ctx, this.glitchK);
    if (this.flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = this.flash * (ctx.reducedMotion ? 0.25 : 0.7);
      g.fillStyle = '#fff3d6';
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    }
  }

  private renderCloud(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const c = this.cloud;
    if (!c.ready || c.k <= 0.01) return;
    const t = ctx.t / 1000;
    const R = c.R;
    const sorry = this.step === 'sorry' || this.step === 'leave';
    // rain streaks / heart drops
    g.save();
    g.lineCap = 'round';
    for (const d of this.drops) {
      if (d.heart) {
        const s = R * 0.22;
        g.globalAlpha = 0.95;
        g.drawImage(heartDrop(), d.x - s / 2, d.y - s / 2, s, s);
      } else {
        const len = d.vy * 0.03;
        const gr = g.createLinearGradient(d.x, d.y - len, d.x, d.y);
        gr.addColorStop(0, 'rgba(200,225,255,0)');
        gr.addColorStop(1, 'rgba(225,240,255,0.85)');
        g.strokeStyle = gr;
        g.lineWidth = Math.max(1.2, R * 0.025);
        g.beginPath();
        g.moveTo(d.x, d.y - len);
        g.lineTo(d.x, d.y);
        g.stroke();
      }
    }
    g.restore();
    if (sorry) {
      const k = clamp((ctx.t - this.stepAt) / 900) * c.k;
      drawRainbow(g, c.x, c.y + R * 0.6, R * 1.9, Math.PI * 1.06, Math.PI * 1.94, k * 0.8);
    }
    // the cloud: grey and grumpy while it rains, white and sorry afterwards
    const S = Math.ceil(R * 4);
    if (!this.cloudC || this.cloudC[0].width < S) this.cloudC = makeCanvas(S, S);
    const [cc, cg] = this.cloudC;
    cg.globalCompositeOperation = 'source-over';
    cg.globalAlpha = 1;
    cg.clearRect(0, 0, cc.width, cc.height);
    drawCloudBody(cg, S / 2, S / 2, R, t, this.step === 'rain' ? 1 + 0.04 * Math.sin(t * 9) : 1, 1);
    const gloom = this.step === 'rain' || this.step === 'arrive' ? 1 : this.step === 'sorry' ? 1 - clamp((ctx.t - this.stepAt) / 700) : 0;
    if (gloom > 0) {
      cg.globalCompositeOperation = 'source-atop';
      cg.globalAlpha = 0.55 * gloom;
      cg.fillStyle = '#4a5466';
      cg.fillRect(0, 0, S, S);
      cg.globalCompositeOperation = 'source-over';
      cg.globalAlpha = 1;
    }
    const face: CloudFace = this.step === 'rain' ? 'squeeze' : sorry ? 'love' : 'wow';
    drawCloudFace(cg, S / 2, S / 2, R, face, { x: 0, y: 0.6 }, 0, t, 1);
    g.save();
    g.globalAlpha = c.k;
    g.drawImage(cc, 0, 0, S, S, c.x - S / 2, c.y - S / 2, S, S);
    g.restore();
  }

  private renderFizzle(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const P = this.charge;
    const e = (ctx.t - this.stepAt) / 1000;
    let k = 0;
    if (this.step === 'announce') k = 0.25 * easeInOutCubic(clamp(e / 2.4));
    else if (this.step === 'charge') k = 0.25 + 0.75 * easeInOutCubic(clamp(e / 1.8));
    else if (this.step === 'fizzle') k = 1 - clamp(e / 0.25);
    if (k <= 0.01) return;
    const r = ctx.view.unit * (0.05 + 0.12 * k) * (1 + 0.08 * Math.sin(ctx.t / 40));
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.4 * k;
    g.drawImage(glowSprite('#ffb347'), P.x - r * 1.3, P.y - r * 1.3, r * 2.6, r * 2.6);
    // turning rays of gathered starlight
    g.translate(P.x, P.y);
    g.rotate(ctx.t / 900);
    for (let i = 0; i < 2; i++) {
      g.rotate(Math.PI / 4);
      g.globalAlpha = k * (0.6 - i * 0.25);
      g.drawImage(starSprite(i ? '#ffd98a' : '#fff4d0'), -r * 1.1, -r * 1.1, r * 2.2, r * 2.2);
    }
    g.restore();
  }

  /** a magic "malfunction": shifted slices, colour fringes, scanlines, noise */
  private renderGlitch(g: CanvasRenderingContext2D, ctx: FrameContext, k: number) {
    const cv = g.canvas;
    const W = cv.width;
    const H = cv.height;
    const frame = Math.floor(ctx.t / 55);
    let seed = frame * 9301 + 49297;
    const rnd = () => {
      seed = (seed * 233280 + 49297) % 2147483647;
      return (seed % 10000) / 10000;
    };
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bands = 6 + Math.floor(k * 8);
    for (let i = 0; i < bands; i++) {
      const y = Math.floor(rnd() * H);
      const h = Math.max(2, Math.floor((0.01 + rnd() * 0.06) * H));
      const dx = Math.round((rnd() - 0.5) * W * 0.08 * k);
      g.drawImage(cv, 0, y, W, h, dx, y, W, h);
    }
    // colour fringes
    g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const y = Math.floor(rnd() * H);
      const h = Math.floor((0.02 + rnd() * 0.1) * H);
      g.fillStyle = i % 2 ? `rgba(255,0,170,${0.25 * k})` : `rgba(0,230,255,${0.25 * k})`;
      g.fillRect(0, y, W, h);
    }
    g.globalCompositeOperation = 'source-over';
    // scanlines
    if (!this.scan) {
      const [sc, sg] = makeCanvas(4, 4);
      sg.fillStyle = 'rgba(0,0,0,0.5)';
      sg.fillRect(0, 0, 4, 1);
      this.scan = g.createPattern(sc, 'repeat');
    }
    if (this.scan) {
      g.globalAlpha = 0.35 * k;
      g.fillStyle = this.scan;
      g.fillRect(0, 0, W, H);
    }
    // noise blocks
    g.globalAlpha = 0.5 * k;
    for (let i = 0; i < 10; i++) {
      g.fillStyle = rnd() < 0.5 ? '#ffffff' : '#000000';
      g.fillRect(rnd() * W, rnd() * H, (0.02 + rnd() * 0.08) * W, (0.003 + rnd() * 0.01) * H);
    }
    g.restore();
  }
}
