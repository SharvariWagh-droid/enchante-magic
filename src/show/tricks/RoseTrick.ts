/**
 * THE ENCHANTED ROSE. Raise an open palm: a glass dome on a gilded plinth
 * appears above it, a glowing red rose suspended inside, slowly turning,
 * golden motes drifting round it. Reach out and touch the glass: the bud
 * blooms… and it was a trap. The rose's curse falls on you: the room goes
 * dark, black thorn vines grow up out of the floor and wind around your
 * body, and the rose starts to shed its petals one by one (a gem on the
 * plinth goes dark for each: the countdown, with a heartbeat that speeds up).
 * Push both arms out hard to break free: the thorns burst into rose petals,
 * the petals rise back to the rose and the room becomes an enchanted castle:
 * stone, moonlit gothic windows, velvet, candlelight. Two fists: it all fades.
 *
 * The rose is the realistic 3D flower of the ritual (cupped, lit, depth-
 * sorted petals), seen from the side; the dome, plinth and castle are
 * painted once and cached.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { FlowerLink, preloadFlowerGL } from '../../gl/flowers/flowerLink';
import type { FlowerSpecies } from '../../effects/flowers/species';
import { drawRealStem, roseSpecies, velvetPetal } from '../rose/roseArt';
import { palmFacing, palmNormal } from '../../gestures/palmOrientation';
import { LM, type TrackedHand } from '../../vision/types';
import { DOME_H, domeArt, drawPetalGems } from '../rose/dome';
import { drawCastle } from '../rose/castle';
import { pushingOut, ThornVines, type ThornBody } from '../rose/thorns';
import { petalSprite } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';

const TAU = Math.PI * 2;

export type RosePhase = 'idle' | 'appear' | 'waiting' | 'blooming' | 'cursed' | 'bursting' | 'breaking' | 'restored' | 'fading';

const APPEAR_S = 1.4;
/** seconds of touching the glass for a full bloom */
const BLOOM_S = 3.5;
export const PETALS = 12;
const PETAL_GAP_S = 1.6;
const BREAK_S = 3;
/** the thorns take this long to wind all the way up */
const GROW_S = 3.2;
/** hold the push this long to break the thorns */
const PUSH_S = 0.6;
const BURST_S = 1.1;
/** after the last petal, Pip breaks the curse herself if you have not */
const RESCUE_S = 9;
const FADE_S = 1.3;
/** the rose's centre, and its size, in dome radii */
const ROSE_Y = -1.5;
const ROSE_R = 0.62;

interface FallingPetal {
  x: number;
  y: number;
  vx: number;
  rot: number;
  vr: number;
  ph: number;
  landed: boolean;
  s: number;
  /** where it came from (it flies back there when the spell breaks) */
  from: Vec2;
}

export class RoseTrick implements Trick {
  readonly id = 'rose' as const;
  phase: RosePhase = 'idle';
  /** petals fallen so far */
  fallen = 0;
  bloom = 0;
  /** 0..1 how far the castle has appeared */
  castleK = 0;
  private lit = 0;
  private phaseAt = 0;
  private hold = 0;
  private fists = 0;
  private anchor = { fx: 0.5, fy: 0.6 };
  private R = 80;
  private progress = 0;
  private touching = false;
  private touchAt: Vec2 | null = null;
  private ripples: { x: number; y: number; t: number }[] = [];
  private lastRipple = 0;
  private nextPetal = 0;
  private petals: FallingPetal[] = [];
  private flash = 0;
  private species: FlowerSpecies | null = null;
  private cues = new Set<string>();
  private vines = new ThornVines();
  private body: ThornBody | null = null;
  /** 0..1 the room goes dark while you are cursed */
  dark = 0;
  /** seconds of pushing out */
  push = 0;
  private nextBeat = 0;
  /** which side the rose drifts to while you are trapped */
  private aside: -1 | 1 | null = null;
  private edge: { x: number; t: number }[] = [];
  /** the rose and its falling petals in real 3D, stamped in under the glass (2D is the fallback) */
  private gl: FlowerLink | null = null;

  get petalsLeft() {
    return PETALS - this.fallen;
  }

  enter(ctx: FrameContext) {
    this.R = ctx.view.unit * 0.125;
    domeArt(this.R);
    preloadFlowerGL();
  }
  exit() {
    this.reset();
    this.gl?.dispose();
    this.gl = null;
  }
  reset() {
    this.phase = 'idle';
    this.fallen = 0;
    this.bloom = 0;
    this.castleK = 0;
    this.lit = 0;
    this.hold = 0;
    this.progress = 0;
    this.petals = [];
    this.ripples = [];
    this.flash = 0;
    this.cues.clear();
    this.vines.grow = 0;
    this.vines.strain = 0;
    this.dark = 0;
    this.push = 0;
    this.body = null;
  }

  wantsSegmentation(active: boolean) {
    return active && (this.castleK > 0.01 || this.dark > 0.01 || this.vines.grow > 0);
  }

  get trapped() {
    return this.phase === 'cursed';
  }

  // ------------------------------------------------------------ commands
  commandShow(ctx: FrameContext): string | null {
    if (this.phase !== 'idle') return 'The rose is already here.';
    this.appear(ctx, { x: ctx.view.w * 0.5, y: ctx.view.h * 0.72 });
    return null;
  }
  commandBloom(ctx: FrameContext): string | null {
    if (this.phase === 'idle') this.commandShow(ctx);
    if (this.phase !== 'appear' && this.phase !== 'waiting' && this.phase !== 'blooming') return 'It has already bloomed.';
    this.progress = 1;
    this.startCurse(ctx);
    return null;
  }
  /** let the remaining petals fall quickly (tests / demos) */
  commandFall(ctx: FrameContext): string | null {
    if (this.phase !== 'cursed') return 'The rose has to bloom first.';
    this.nextPetal = ctx.t;
    return null;
  }
  /** break free of the thorns (tests / demos; the gesture is both arms pushed out) */
  commandBreak(ctx: FrameContext): string | null {
    if (this.phase !== 'cursed') return 'You are not trapped in the thorns.';
    this.vines.grow = Math.max(this.vines.grow, 1);
    this.burst(ctx);
    return null;
  }
  commandFade(ctx: FrameContext): string | null {
    if (this.phase === 'idle' || this.phase === 'fading') return 'There is no rose to put away.';
    this.fade(ctx);
    return null;
  }

  // ------------------------------------------------------------ flow
  private go(p: RosePhase, t: number) {
    this.phase = p;
    this.phaseAt = t;
  }

  private base(ctx: FrameContext): Vec2 {
    const bob = Math.sin(ctx.t / 1100) * this.R * 0.04;
    return { x: this.anchor.fx * ctx.view.w, y: this.anchor.fy * ctx.view.h + bob };
  }

  private appear(ctx: FrameContext, at: Vec2) {
    const v = ctx.view;
    this.R = v.unit * 0.125;
    const R = this.R;
    const x = clamp(at.x, R * 1.5, v.w - R * 1.5);
    const y = clamp(at.y, R * (DOME_H + 0.4) + v.h * 0.04, v.h - R * 0.6);
    this.anchor = { fx: x / v.w, fy: y / v.h };
    this.species = roseSpecies();
    this.go('appear', ctx.t);
    this.fallen = 0;
    this.progress = 0;
    this.petals = [];
    this.cues.clear();
    ctx.sfx('stars', 0.8);
    ctx.sfx('portal', 0.35);
    ctx.fairy({ kind: 'rose', beat: 'appear' });
    const n = Math.round(40 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const r = R * rand(1.6, 2.6);
      const cx = x;
      const cy = y - R * 1.3;
      ctx.particles.spawn({ sprite: starSprite('#ffd98a'), x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.2, vy: -Math.sin(a) * r * 1.2, size: rand(5, 11), max: rand(0.7, 1.1), drag: 1.6, additive: true });
    }
  }

  /** the rose has bloomed… and it was a trap */
  private startCurse(ctx: FrameContext) {
    this.go('cursed', ctx.t);
    this.nextPetal = ctx.t + 2400;
    this.nextBeat = ctx.t + 900;
    this.vines.reseed();
    this.vines.grow = 0;
    this.aside = null;
    this.push = 0;
    this.flash = 0.6;
    ctx.sfx('thorns', 0.9);
    ctx.fairy({ kind: 'rose', beat: 'curse' });
  }

  /** you broke free: every thorn bursts into rose petals */
  private burst(ctx: FrameContext) {
    this.go('bursting', ctx.t);
    this.flash = 1;
    ctx.sfx('thornburst', 1);
    ctx.fairy({ kind: 'rose', beat: 'free' });
    const body = this.body;
    if (!body) return;
    const vines = this.vines.points(body, ctx.t / 1000);
    const budget = Math.round(260 * ctx.intensity);
    const total = vines.reduce((n, v) => n + v.length, 0) || 1;
    const every = Math.max(1, Math.floor(total / budget));
    let k = 0;
    for (const v of vines) {
      for (const p of v) {
        if (k++ % every) continue;
        const dx = p.x - body.cx;
        const out = (dx >= 0 ? 1 : -1) * (180 + Math.random() * 380);
        const red = Math.random();
        ctx.particles.spawn({
          sprite: red < 0.75 ? petalSprite('#a3122a', '#ff4d62') : petalSprite('#d63a5c', '#ffb3c1'),
          additive: false,
          x: p.x,
          y: p.y,
          vx: out,
          vy: rand(-260, 40),
          gravity: 160,
          drag: 1.1,
          turb: 70,
          flutter: 0.9,
          size: body.hw * rand(0.12, 0.2),
          vrot: rand(-5, 5),
          max: rand(2.2, 3.4),
        });
        if (k % 4 === 0) ctx.particles.spawn({ sprite: starSprite('#ffd98a'), x: p.x, y: p.y, vx: out * 0.5, vy: rand(-150, 0), size: rand(5, 11), max: rand(0.6, 1.2), drag: 1.4, additive: true });
      }
    }
  }

  /** the body the thorns wind around (stage px), smoothed; a guess in the middle without a body pose */
  private trackBody(ctx: FrameContext, dt: number) {
    const v = ctx.view;
    const h = ctx.head;
    let want: ThornBody;
    if (h && ctx.t - h.lastSeen < 1500) {
      const c = ctx.map(h.center);
      const hw = v.len(h.width) * 1.45;
      const neck = h.shoulderY !== null ? ctx.map({ x: h.center.x, y: h.shoulderY }).y - hw * 0.15 : c.y + hw * 0.9;
      want = { cx: c.x, top: neck, bottom: v.h + hw * 0.2, hw };
    } else {
      want = { cx: v.w * 0.5, top: v.h * 0.42, bottom: v.h * 1.02, hw: v.unit * 0.17 };
    }
    if (!this.body) this.body = want;
    else {
      const k = clamp(dt * 6);
      const b = this.body;
      b.cx = lerp(b.cx, want.cx, k);
      b.top = lerp(b.top, want.top, k);
      b.bottom = lerp(b.bottom, want.bottom, k);
      b.hw = lerp(b.hw, want.hw, k);
    }
  }

  /** both arms pushed out to the sides? (a hand that just left the frame at its edge still counts) */
  private armsOut(ctx: FrameContext, hands: TrackedHand[]) {
    const W = ctx.frame.width;
    const xs = hands.map((h) => h.palm.x);
    for (const h of hands) {
      const f = h.palm.x / W;
      if (f < 0.14 || f > 0.86) this.edge.push({ x: h.palm.x, t: ctx.t });
    }
    this.edge = this.edge.filter((e) => ctx.t - e.t < 500);
    if (xs.length < 2) {
      // the arm stretched right out of the picture
      const lost = this.edge.filter((e) => !xs.some((x) => Math.abs(x - e.x) < W * 0.2));
      if (lost.length) xs.push(lost[lost.length - 1].x);
    }
    if (xs.length < 2) {
      const w = ctx.head?.wrists;
      for (const p of [w?.left, w?.right]) if (p && xs.length < 2 && !xs.some((x) => Math.abs(x - p.x) < W * 0.2)) xs.push(p.x);
    }
    if (xs.length < 2) return false;
    const spread = (Math.max(...xs) - Math.min(...xs)) / W;
    return pushingOut(spread, ctx.head ? ctx.head.width / W : 0);
  }

  private dropPetal(ctx: FrameContext) {
    this.fallen++;
    ctx.sfx('petal', 0.5);
    const x = rand(-0.45, 0.45);
    const y = ROSE_Y + rand(-0.05, 0.2);
    this.petals.push({ x, y, vx: rand(-0.05, 0.05), rot: rand(0, TAU), vr: rand(-1.2, 1.2), ph: rand(0, TAU), landed: false, s: rand(0.26, 0.34), from: { x, y } });
    if (this.fallen === 2) ctx.fairy({ kind: 'rose', beat: 'push' });
    else if (this.fallen === 7) ctx.fairy({ kind: 'rose', beat: 'half' });
    else if (this.fallen === PETALS) ctx.fairy({ kind: 'rose', beat: 'last' });
  }

  private fade(ctx: FrameContext) {
    this.go('fading', ctx.t);
    ctx.sfx('poof', 0.6);
    const b = this.base(ctx);
    const R = this.R;
    for (let i = 0; i < Math.round(50 * ctx.intensity); i++) {
      ctx.particles.spawn({ sprite: starSprite(i % 3 ? '#ffd98a' : '#ff6a88'), x: b.x + rand(-1, 1) * R, y: b.y - rand(0, DOME_H) * R, vx: rand(-40, 40), vy: rand(-90, -20), size: rand(5, 11), max: rand(0.9, 1.6), drag: 0.8, additive: true });
    }
  }

  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    if (!active) {
      if (this.phase !== 'idle') this.reset();
      return;
    }
    this.flash = Math.max(0, this.flash - dt * 1.5);
    const hands = [ctx.hands.left, ctx.hands.right].filter((h): h is TrackedHand => !!h && !h.stale);
    // two fists: put it all away
    const fist = hands.length === 2 && hands.every((h) => h.features.shape === 'fist');
    this.fists = fist ? this.fists + dt : 0;
    if (this.fists > 0.8 && this.phase !== 'idle' && this.phase !== 'fading') {
      this.fists = 0;
      this.fade(ctx);
    }
    const R = this.R;
    const b = this.base(ctx);
    // is a hand touching the glass?
    this.touching = false;
    this.touchAt = null;
    if (this.phase !== 'idle' && this.phase !== 'appear' && this.phase !== 'fading') {
      for (const h of hands) {
        for (const q of [ctx.map(h.palm), ctx.map(h.lm[LM.INDEX_TIP])]) {
          if (Math.abs(q.x - b.x) < R * 1.1 && q.y > b.y - R * (DOME_H + 0.2) && q.y < b.y - R * 0.15) {
            this.touching = true;
            this.touchAt = q;
          }
        }
      }
      if (this.touchAt && t - this.lastRipple > 420) {
        this.lastRipple = t;
        this.ripples.push({ x: this.touchAt.x, y: this.touchAt.y, t });
        if (this.ripples.length > 6) this.ripples.shift();
      }
    }
    this.ripples = this.ripples.filter((r) => t - r.t < 1200);

    switch (this.phase) {
      case 'idle': {
        const raised = hands.find((h) => (h.features.shape === 'open' || h.features.shape === 'spread') && palmFacing(palmNormal(h.lm, h.side), 0.35) === 'camera' && h.palm.y < ctx.frame.height * 0.78);
        this.hold = raised ? this.hold + dt : Math.max(0, this.hold - dt * 2);
        if (raised && this.hold > 0.8) {
          this.hold = 0;
          const p = ctx.map(raised.palm);
          this.appear(ctx, { x: p.x, y: p.y - ctx.view.len(raised.size) * 1.3 });
        }
        break;
      }
      case 'appear':
        if (t - this.phaseAt > APPEAR_S * 1000) this.go('waiting', t);
        break;
      case 'waiting':
        if (this.touching) {
          this.go('blooming', t);
          ctx.sfx('chirp', 0.6);
          ctx.fairy({ kind: 'rose', beat: 'touch' });
        }
        break;
      case 'blooming':
        if (this.touching) this.progress = Math.min(1, this.progress + dt / BLOOM_S);
        if (this.progress >= 1) this.startCurse(ctx);
        break;
      case 'cursed': {
        this.vines.grow = Math.min(1, this.vines.grow + dt / GROW_S);
        if (this.fallen < PETALS && t >= this.nextPetal) {
          this.dropPetal(ctx);
          this.nextPetal = t + PETAL_GAP_S * 1000 * rand(0.85, 1.15);
        }
        // a heartbeat that quickens as the petals run out
        if (t >= this.nextBeat) {
          ctx.sfx('heartbeat', 0.5 + 0.5 * (this.fallen / PETALS));
          this.nextBeat = t + lerp(1100, 520, this.fallen / PETALS);
        }
        const out = this.vines.grow > 0.55 && this.armsOut(ctx, hands);
        this.push = out ? this.push + dt : Math.max(0, this.push - dt * 1.5);
        this.vines.strain = clamp(this.push / PUSH_S);
        if (this.push >= PUSH_S) this.burst(ctx);
        else if (this.fallen >= PETALS && t - this.nextPetal > RESCUE_S * 1000) {
          ctx.fairy({ kind: 'rose', beat: 'rescue' });
          this.burst(ctx);
        }
        break;
      }
      case 'bursting':
        this.vines.grow = 0;
        if (t - this.phaseAt > BURST_S * 1000) {
          this.go('breaking', t);
          ctx.sfx('awaken', 0.9);
          ctx.sfx('castle', 0.7);
          ctx.fairy({ kind: 'rose', beat: 'castle' });
          for (const p of this.petals) p.from = { x: p.x, y: p.y };
        }
        break;
      case 'breaking':
        if (t - this.phaseAt > BREAK_S * 1000) {
          this.go('restored', t);
          this.fallen = 0;
          this.petals = [];
          ctx.fairy({ kind: 'rose', beat: 'broken' });
          ctx.sfx('finale', 0.6);
        }
        break;
      case 'fading':
        if (t - this.phaseAt > FADE_S * 1000) {
          this.reset();
          ctx.fairy({ kind: 'rose', beat: 'gone' });
        }
        break;
      default:
        break;
    }

    // the bloom: a closed bud until touched, then opening, full while it sheds
    const target =
      this.phase === 'blooming' ? 0.18 + 0.82 * easeInOutCubic(this.progress) : this.phase === 'cursed' || this.phase === 'bursting' || this.phase === 'breaking' || this.phase === 'restored' || this.phase === 'fading' ? 1 : 0.18 + 0.02 * Math.sin(t / 900);
    this.bloom = lerp(this.bloom, target, clamp(dt * 3));
    // the thorns hold you in the dark; once you break free the castle builds up and stays
    if (this.phase === 'cursed' || this.phase === 'bursting') {
      this.trackBody(ctx, dt);
      // the rose drifts away from you, out of the thorns' way, and watches
      const bd = this.body!;
      const v = ctx.view;
      // pick a side once (the one with more room), then stay there
      this.aside ??= bd.cx > v.w / 2 ? -1 : 1;
      const tx = clamp(bd.cx + this.aside * (bd.hw * 1.6 + R * 1.4), R * 1.5, v.w - R * 1.5);
      this.anchor.fx = lerp(this.anchor.fx, tx / v.w, clamp(dt * 1.5));
    }
    this.dark = lerp(this.dark, this.phase === 'cursed' ? 1 : 0, clamp(dt * (this.phase === 'cursed' ? 1.2 : 2.5)));
    const ck = this.phase === 'breaking' || this.phase === 'restored' ? 1 : 0;
    this.castleK = lerp(this.castleK, ck, clamp(dt * (ck > this.castleK ? 0.8 : 1.6)));
    this.lit = lerp(this.lit, this.phase === 'restored' || this.phase === 'breaking' ? 1 : 0, clamp(dt * 0.8));

    // petals: drift down, swaying, and settle on the plinth
    for (const p of this.petals) {
      if (this.phase === 'breaking') {
        // the spell breaks: they rise back to the rose
        const k = easeInOutCubic(clamp((t - this.phaseAt) / ((BREAK_S - 0.6) * 1000)));
        p.x = lerp(p.from.x, rand(-0.05, 0.05), k);
        p.y = lerp(p.from.y, ROSE_Y, k);
        p.rot += dt * 3;
        continue;
      }
      if (p.landed) continue;
      p.ph += dt * 2.6;
      p.x = clamp(p.x + (Math.sin(p.ph) * 0.22 + p.vx) * dt, -0.85, 0.85);
      p.y += dt * (0.2 + 0.08 * Math.cos(p.ph));
      p.rot += p.vr * dt;
      if (p.y >= -0.06) {
        p.y = -0.06 + rand(-0.02, 0.03);
        p.landed = true;
      }
    }
    // golden motes rise around the dome
    if (this.phase !== 'idle' && this.phase !== 'fading' && Math.random() < 5 * ctx.intensity * dt) {
      ctx.particles.spawn({ sprite: starSprite('#ffd98a'), x: b.x + rand(-1.4, 1.4) * R, y: b.y - rand(0, DOME_H) * R, vx: rand(-8, 8), vy: rand(-26, -10), size: rand(4, 8), max: rand(1.5, 2.6), additive: true, twinkle: 5 });
    }
  }

  // ------------------------------------------------------------ render
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean): boolean {
    if (!active) return false;
    let drew = false;
    if (this.castleK > 0.01) {
      const k = this.castleK * (ctx.segmentation ? 1 : 0.62);
      drawCastle(g, ctx.view.w, ctx.view.h, ctx.t / 1000, k, this.lit);
      drew = true;
    }
    // the curse: the room goes dark around you (you stay lit, cut out in front of it)
    if (this.dark > 0.01) {
      const w = ctx.view.w;
      const h = ctx.view.h;
      g.save();
      g.globalAlpha = this.dark * (ctx.segmentation ? 0.72 : 0.4);
      g.fillStyle = '#07020a';
      g.fillRect(0, 0, w, h);
      // a faint blood-red light from below
      g.globalAlpha = this.dark * 0.35 * (0.8 + 0.2 * Math.sin(ctx.t / 400));
      const rg = g.createRadialGradient(w / 2, h * 1.1, 0, w / 2, h * 1.1, h * 0.9);
      rg.addColorStop(0, '#7a0618');
      rg.addColorStop(1, 'rgba(60,0,10,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, w, h);
      g.restore();
      drew = true;
    }
    // the thorns that pass behind you
    if (this.body && this.vines.grow > 0 && ctx.segmentation) {
      this.vines.draw(g, this.body, ctx.t / 1000, -1, 1, 0);
      drew = true;
    }
    return drew;
  }

  coversStage(ctx: FrameContext, active: boolean): boolean {
    return active && this.castleK >= 0.999 && !!ctx.segmentation;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active || this.phase === 'idle' || !this.species) return;
    const stageT = g.getTransform();
    const t = ctx.t;
    const s = t / 1000;
    const R = this.R;
    const b = this.base(ctx);
    const art = domeArt(R);
    const appear = this.phase === 'appear' ? easeOutCubic((t - this.phaseAt) / (APPEAR_S * 1000)) : 1;
    const fade = this.phase === 'fading' ? 1 - clamp((t - this.phaseAt) / (FADE_S * 1000)) : 1;
    const a = appear * fade;

    // cinematic: the room darkens at the edges and black bars slide in as the castle appears
    if (this.castleK > 0.01) {
      g.save();
      const w = ctx.view.w;
      const h = ctx.view.h;
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(8,2,10,${0.55 * this.castleK})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
      g.restore();
    }

    if (this.dark > 0.01) {
      g.save();
      const w = ctx.view.w;
      const h = ctx.view.h;
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(10,0,6,${0.75 * this.dark})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
      g.restore();
    }
    // the thorns in front of you (without a person mask the back ones are drawn here too, faint)
    if (this.body && this.vines.grow > 0) {
      if (!ctx.segmentation) this.vines.draw(g, this.body, s, -1, 0.5, 0);
      this.vines.draw(g, this.body, s, 1, 1, this.phase === 'cursed' ? 0.6 + 0.4 * this.vines.strain : 0);
    }

    g.save();
    g.globalAlpha = a;
    g.translate(b.x, b.y);
    const sc = 0.8 + 0.2 * appear;
    g.scale(sc, sc);
    // a warm halo round the whole dome
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a * (0.18 + 0.12 * this.lit);
    g.drawImage(glowSprite('#ffb86b'), -R * 2.2, -R * 3.4, R * 4.4, R * 4.4);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = a;
    g.drawImage(art.base, -art.ox, -art.oy);
    drawPetalGems(g, 0, 0, R, PETALS, this.phase === 'breaking' ? Math.round(PETALS * clamp((t - this.phaseAt) / (BREAK_S * 1000))) : this.petalsLeft, s);
    g.drawImage(art.back, -art.ox, -art.oy);
    // inside the glass
    const roseY = ROSE_Y * R;
    const pulse = 0.5 + 0.5 * Math.sin(s * 2.1);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a * clamp(0.22 + 0.12 * pulse + 0.25 * this.bloom + 0.6 * this.flash + (this.touching ? 0.15 : 0));
    const gr = R * (1.1 + 0.3 * this.bloom);
    g.drawImage(glowSprite(this.lit > 0.5 ? '#ffcf7a' : '#ff2d55'), -gr, roseY - gr, gr * 2, gr * 2);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = a;
    // landed petals lie on the plinth (behind the stem)
    for (const p of this.petals) if (p.landed && this.phase !== 'breaking') this.drawPetal(g, p, R, true);
    drawRealStem(g, R, roseY + R * 0.05, Math.sin(s * 0.7) * R * 0.01);
    if (!this.drawRoseGL(g, ctx, stageT, b, sc, s)) {
      g.save();
      g.translate(0, roseY);
      drawFlowerAt(g, this.species, R * ROSE_R, { bloom: this.bloom, spin: s * 0.35, roll: Math.sin(s * 0.7) * 0.04, time: s, stem: false, seed: 7, fallen: this.phase === 'cursed' || this.phase === 'bursting' ? this.fallen : 0, detail: true });
      g.restore();
      for (const p of this.petals) if (!p.landed || this.phase === 'breaking') this.drawPetal(g, p, R, false);
    }
    // golden motes inside, circling slowly
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const ang = s * (0.25 + (i % 3) * 0.08) + i * 1.7;
      const mx = Math.cos(ang) * R * (0.35 + (i % 4) * 0.14);
      const my = roseY + Math.sin(ang * 0.7 + i) * R * 0.9 + R * 0.1;
      g.globalAlpha = a * (0.4 + 0.4 * Math.sin(s * 3 + i));
      const ms = R * 0.07;
      g.drawImage(starSprite('#ffd98a'), mx - ms, my - ms, ms * 2, ms * 2);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = a;
    g.drawImage(art.front, -art.ox, -art.oy);
    g.restore();

    // where you touch the glass: rings of light
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const r of this.ripples) {
      const e = (t - r.t) / 1200;
      g.strokeStyle = `rgba(255,220,170,${0.5 * (1 - e) * a})`;
      g.lineWidth = Math.max(1.5, R * 0.03 * (1 - e));
      g.beginPath();
      g.arc(r.x, r.y, R * (0.1 + 0.7 * e), 0, TAU);
      g.stroke();
    }
    g.restore();

    if (this.flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = this.flash * (ctx.reducedMotion ? 0.3 : 0.85);
      const fr = R * 4;
      g.drawImage(glowSprite(this.phase === 'cursed' ? '#ff2340' : '#ffd98a'), b.x - fr, b.y + roseY - fr, fr * 2, fr * 2);
      g.restore();
    }

    // letterbox bars
    if (this.castleK > 0.01) {
      const bh = ctx.view.h * 0.055 * easeOutCubic(this.castleK);
      g.fillStyle = '#000';
      g.fillRect(0, 0, ctx.view.w, bh);
      g.fillRect(0, ctx.view.h - bh, ctx.view.w, bh);
    }
  }

  /**
   * The rose (minus its fallen petals) and the petals in the air, in real 3D,
   * rendered now and stamped into the picture here: above the back of the dome,
   * under its glass. False → draw the 2D rose instead.
   */
  private drawRoseGL(g: CanvasRenderingContext2D, _ctx: FrameContext, stageT: DOMMatrix, b: Vec2, sc: number, s: number) {
    const sp = this.species!;
    this.gl ??= new FlowerLink(true);
    if (!this.gl.canDraw(sp)) return false;
    const R = this.R;
    const at = (lx: number, ly: number) => ({ x: b.x + sc * lx, y: b.y + sc * ly });
    const c = at(0, ROSE_Y * R);
    const breaking = this.phase === 'breaking';
    this.gl.update(sp, {
      x: c.x,
      y: c.y,
      R: R * ROSE_R * sc,
      bloom: this.bloom,
      spin: s * 0.35,
      roll: Math.sin(s * 0.7) * 0.04,
      time: s,
      stem: false,
      seed: 7,
      fallen: this.phase === 'cursed' || this.phase === 'bursting' ? this.fallen : 0,
      alpha: 1, // the picture's own alpha fades it
    });
    const loose = this.petals
      .filter((p) => !p.landed || breaking)
      .map((p) => {
        const q = at(p.x * R, p.y * R);
        return { x: q.x, y: q.y, rot: p.rot, tumble: p.ph, size: p.s * R * sc * 1.1 };
      });
    this.gl.setLoose(sp, loose, 1);
    // only the part of the dome the rose and its falling petals are in is drawn and copied
    // (the whole dome was ~3× the pixels, every frame, in a spell that ran at 45-54 fps)
    const dx0 = b.x - 1.4 * R * sc;
    const dy0 = b.y - (DOME_H + 0.4) * R * sc;
    const dx1 = dx0 + 2.8 * R * sc;
    const dy1 = dy0 + (DOME_H + 0.6) * R * sc;
    const half = ROSE_R * R * sc * 1.5;
    let x0 = c.x - half;
    let y0 = c.y - half;
    let x1 = c.x + half;
    let y1 = c.y + half;
    for (const p of loose) {
      x0 = Math.min(x0, p.x - p.size);
      y0 = Math.min(y0, p.y - p.size);
      x1 = Math.max(x1, p.x + p.size);
      y1 = Math.max(y1, p.y + p.size);
    }
    x0 = Math.max(x0, dx0);
    y0 = Math.max(y0, dy0);
    x1 = Math.min(x1, dx1);
    y1 = Math.min(y1, dy1);
    const cur = g.getTransform();
    g.setTransform(stageT);
    const ok = x1 > x0 && y1 > y0 && this.gl.drawInto(g, x0, y0, x1 - x0, y1 - y0);
    g.setTransform(cur);
    return ok;
  }

  private drawPetal(g: CanvasRenderingContext2D, p: FallingPetal, R: number, landed: boolean) {
    const sz = p.s * R;
    g.save();
    g.translate(p.x * R, p.y * R);
    g.rotate(p.rot);
    // fluttering: the petal turns as it falls, showing its edge then its face
    g.scale(landed ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(p.ph)), landed ? 0.45 : 1);
    g.drawImage(velvetPetal(), -sz / 2, -sz / 2, sz, sz);
    g.restore();
  }

  status(ctx: FrameContext): TrickStatus {
    const b = this.phase !== 'idle' ? this.base(ctx) : null;
    const focus = b ? { x: b.x, y: b.y - this.R * 1.4, r: this.R * 1.6 } : null;
    switch (this.phase) {
      case 'appear':
        return { text: 'The enchanted rose…', progress: null, step: 1, focus };
      case 'waiting':
        return { text: 'Reach out and touch the glass dome', progress: 0, step: 1, focus };
      case 'blooming':
        return { text: this.touching ? 'It’s blooming… keep your hand on the glass' : 'Touch the glass to help it bloom', progress: this.progress, step: 2, focus };
      case 'cursed': {
        const left = `${this.petalsLeft} petal${this.petalsLeft === 1 ? '' : 's'} left`;
        if (this.vines.grow < 0.55) return { text: '🥀 It was a trap! Thorns are winding around you…', progress: null, step: 3, focus };
        if (this.push > 0) return { text: `PUSH! Keep your arms out… the thorns are cracking! · ${left}`, progress: clamp(this.push / PUSH_S), step: 3 };
        return { text: `🥀 Push BOTH arms out to the sides, hard, to break the thorns · ${left}`, progress: this.fallen / PETALS, step: 3 };
      }
      case 'bursting':
        return { text: '✦ You broke free! The thorns burst into petals!', progress: null, step: 3, handsFree: true };
      case 'breaking':
        return { text: 'The curse is breaking… the castle awakens', progress: null, step: 3, focus, handsFree: true };
      case 'restored':
        return { text: '✦ The curse is broken · make two fists to let the rose fade away', progress: null, step: 3, done: true, focus, handsFree: true };
      case 'fading':
        return { text: 'The rose fades away…', progress: null, step: 3, handsFree: true };
      default: {
        const hs = [ctx.hands.left, ctx.hands.right].filter((h) => h && !h.stale);
        if (!hs.length) return { text: 'Raise one hand into view', progress: null, step: 0 };
        return { text: 'Raise an open palm toward the camera and hold it', progress: clamp(this.hold / 0.8), step: 0 };
      }
    }
  }
}
