import type { Vec2 } from '../../core/math';
import { clamp, lerp } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { FACE_OVAL } from '../../vision/FaceTracker';
import { heldFor } from '../../vision/HandTracker';
import type { HandSide } from '../../vision/types';
import { drawBubble, drawGhost, type GhostMood } from '../ghost/ghostArt';
import { FILTERS, drawFilter, filterName, type FilterId } from '../ghost/faceFilters';
import type { FrameContext, Trick, TrickStatus } from '../types';

/**
 * THE GHOST BEHIND YOU
 *
 * Pip gets suspicious ("Psst! Hey, magician…"), and asks you to turn around.
 * While you look away, a little ghost sneaks in. When you turn back — BOO! —
 * the friendliest ghost in the castle is floating beside you, and it gives
 * your face a magical makeover: ten face filters that follow your real
 * eyes, nose, mouth and head.
 *
 * "Turning around" is real computer vision: the face landmarker loses your
 * face (or sees your head turned far to the side) and later finds it again.
 */

export type GhostPhase = 'wait' | 'whisper' | 'turning' | 'away' | 'reveal' | 'filters';

/** seconds into the whisper when each of Pip's lines starts */
const BEAT_BEHIND = 2.8;
const BEAT_TURN = 5.8;
/** the face must be gone (or turned far) this long to count as "turned around" */
const AWAY_MS = 500;
const YAW_AWAY = 0.62;
const YAW_BACK = 0.4;
/** the face must be back this long to trigger the reveal */
const BACK_MS = 250;
const NUDGE_EVERY = 12;
const PINCH_COOLDOWN = 0.7;

interface Ghost {
  pos: Vec2;
  vel: Vec2;
  alpha: number;
  scale: number;
  mood: GhostMood;
  moodUntil: number;
  bubble: { text: string; until: number } | null;
  blinkAt: number;
}

export class GhostTrick implements Trick {
  readonly id = 'ghost' as const;
  phase: GhostPhase = 'wait';
  /** the filter on the face (or the one the ghost will give) */
  filter: FilterId = 'bunny';
  private filterT0 = -10;
  private t = 0;
  private phaseT0 = 0;
  private beat = 0;
  private yawAwaySince: number | null = null;
  private backSince: number | null = null;
  private nextNudge = 0;
  private awayLine = false;
  private ghost: Ghost = this.freshGhost();
  /** last known head in stage px */
  private head: { x: number; y: number; w: number; h: number } | null = null;
  private peekT0 = -10;
  private ghostSide = 1;
  private pinchWas: Record<HandSide, boolean> = { left: false, right: false };
  private lastPinch = -10;
  private zipT0 = -10;

  private freshGhost(): Ghost {
    return { pos: { x: -200, y: -200 }, vel: { x: 0, y: 0 }, alpha: 0, scale: 1, mood: 'happy', moodUntil: 0, bubble: null, blinkAt: 2 };
  }

  enter(ctx: FrameContext) {
    this.replay(ctx);
  }

  exit() {
    this.ghost.alpha = 0;
  }

  reset() {
    this.phase = 'wait';
    this.ghost = this.freshGhost();
    this.beat = 0;
    this.head = null;
    this.yawAwaySince = this.backSince = null;
    this.peekT0 = -10;
    this.zipT0 = -10;
  }

  // ------------------------------------------------------------ public controls
  /** jump straight to the ghost (no turning around needed) */
  skip(ctx: FrameContext): string | null {
    if (this.phase === 'reveal' || this.phase === 'filters') return 'The ghost is already here!';
    this.startReveal(ctx);
    return null;
  }

  /** play the whole surprise again */
  replay(ctx: FrameContext) {
    this.reset();
    this.t = ctx.t / 1000;
    this.setPhase(ctx.face.info ? 'whisper' : 'wait');
  }

  chooseFilter(ctx: FrameContext, id: FilterId) {
    this.filter = id;
    if (this.phase === 'filters') this.applyFilter(ctx, true);
  }

  get filterLive() {
    return this.phase === 'filters';
  }

  // ------------------------------------------------------------ update
  update(ctx: FrameContext, active: boolean) {
    if (!active) return;
    const now = (this.t = ctx.t / 1000);
    const v = ctx.view;
    const info = ctx.face.info;
    if (info) {
      const c = v.map(info.center);
      this.head = { x: c.x, y: c.y, w: v.len(info.width), h: v.len(info.height) };
      this.ghostSide = c.x < v.w / 2 ? 1 : -1;
    }
    const e = now - this.phaseT0;
    const faceGoneMs = !ctx.face.present && ctx.face.goneSince !== null ? ctx.t - ctx.face.goneSince : ctx.face.present ? 0 : Infinity;

    switch (this.phase) {
      case 'wait':
        if (info && ctx.face.present && ctx.t - ctx.face.seenSince > 1000) this.setPhase('whisper');
        break;
      case 'whisper':
        if (this.beat === 0) {
          this.beat = 1;
          ctx.fairy({ kind: 'ghost', beat: 'psst', at: this.headCircle() });
        } else if (this.beat === 1 && e > BEAT_BEHIND) {
          this.beat = 2;
          ctx.fairy({ kind: 'ghost', beat: 'behind', at: this.headCircle() });
          // the gag: the ghost peeks in from the edge of the picture… and ducks away
          this.peekT0 = now;
          ctx.sfx('ghost-woo', 0.5);
        } else if (this.beat === 2 && e > BEAT_TURN) {
          this.beat = 3;
          ctx.fairy({ kind: 'ghost', beat: 'turn', at: this.headCircle() });
          this.setPhase('turning');
          this.nextNudge = now + NUDGE_EVERY;
        }
        break;
      case 'turning': {
        const turned = info && Math.abs(info.yaw) > YAW_AWAY;
        if (turned) this.yawAwaySince ??= ctx.t;
        else this.yawAwaySince = null;
        const away = faceGoneMs > AWAY_MS || (this.yawAwaySince !== null && ctx.t - this.yawAwaySince > AWAY_MS * 0.8);
        if (away) {
          this.setPhase('away');
          this.awayLine = false;
          this.backSince = null;
        } else if (now > this.nextNudge) {
          this.nextNudge = now + NUDGE_EVERY;
          ctx.fairy({ kind: 'ghost', beat: 'nudge', at: this.headCircle() });
        }
        break;
      }
      case 'away': {
        if (!this.awayLine && e > 1.4) {
          this.awayLine = true;
          ctx.fairy({ kind: 'ghost', beat: 'away' });
          ctx.sfx('ghost-woo', 0.6);
        }
        const back = ctx.face.present && info && Math.abs(info.yaw) < YAW_BACK;
        if (back) this.backSince ??= ctx.t;
        else this.backSince = null;
        if (this.backSince !== null && ctx.t - this.backSince > BACK_MS && e > 0.6) this.startReveal(ctx);
        break;
      }
      case 'reveal':
        if (e > 1.5 && this.ghost.mood === 'boo') {
          this.setMood('giggle', 1.4);
          this.say('Hehe!', 1.3);
          ctx.sfx('giggle', 0.6);
        }
        if (e > 3.0 && this.zipT0 < this.phaseT0) this.zipT0 = now;
        if (this.zipT0 >= this.phaseT0 && now - this.zipT0 > 0.55) {
          this.setPhase('filters');
          this.applyFilter(ctx, false);
        }
        break;
      case 'filters':
        this.mimic(info, now);
        this.pinchToCycle(ctx);
        break;
    }
    this.moveGhost(ctx, ctx.dt);
  }

  private setPhase(p: GhostPhase) {
    this.phase = p;
    this.phaseT0 = this.t;
    if (p === 'whisper') this.beat = 0;
  }

  private headCircle() {
    const h = this.head;
    return h ? { x: h.x, y: h.y, r: Math.max(h.w, h.h) * 0.55 } : undefined;
  }

  private startReveal(ctx: FrameContext) {
    this.setPhase('reveal');
    const g = this.ghost;
    g.pos = this.ghostHome(ctx);
    g.vel = { x: 0, y: 0 };
    g.alpha = Math.max(g.alpha, 0.3);
    g.scale = 0.6;
    this.setMood('boo', 1.5);
    this.say('BOO!', 1.4);
    ctx.sfx('boo');
    ctx.fairy({ kind: 'ghost', beat: 'reveal' });
    this.sparkles(ctx, g.pos, 22, this.ghostR(ctx));
  }

  private applyFilter(ctx: FrameContext, byUser: boolean) {
    this.filterT0 = this.t;
    ctx.sfx('filter');
    if (this.head) this.sparkles(ctx, { x: this.head.x, y: this.head.y - this.head.h * 0.2 }, 26, this.head.w * 0.6);
    this.setMood(byUser ? 'giggle' : 'wave', 1.6);
    ctx.fairy({ kind: 'ghost', beat: 'filter', filter: filterName(this.filter) });
  }

  private pinchToCycle(ctx: FrameContext) {
    for (const side of ['left', 'right'] as const) {
      const h = ctx.hands[side];
      const pinching = !!h && !h.stale && h.features.shape === 'pinch' && heldFor(h, ctx.t) > 90;
      if (pinching && !this.pinchWas[side] && this.t - this.lastPinch > PINCH_COOLDOWN) {
        this.lastPinch = this.t;
        const i = FILTERS.findIndex((f) => f.id === this.filter);
        this.filter = FILTERS[(i + 1) % FILTERS.length].id;
        this.applyFilter(ctx, true);
      }
      this.pinchWas[side] = pinching;
    }
  }

  /** the ghost copies your expression */
  private mimic(info: FrameContext['face']['info'], now: number) {
    if (now < this.ghost.moodUntil) return;
    if (!info) this.ghost.mood = 'curious';
    else if (info.mouthOpen > 0.55) this.ghost.mood = 'boo';
    else if (info.smile > 0.45) this.ghost.mood = 'giggle';
    else this.ghost.mood = 'happy';
  }

  private setMood(m: GhostMood, seconds: number) {
    this.ghost.mood = m;
    this.ghost.moodUntil = this.t + seconds;
  }

  private say(text: string, seconds: number) {
    this.ghost.bubble = { text, until: this.t + seconds };
  }

  private ghostR(ctx: FrameContext) {
    const v = ctx.view;
    const base = this.head ? this.head.w * 0.36 : v.unit * 0.08;
    return clamp(base, v.unit * 0.05, v.unit * 0.13);
  }

  /** beside the head, on the side with more room, a little above eye level */
  private ghostHome(ctx: FrameContext): Vec2 {
    const v = ctx.view;
    const r = this.ghostR(ctx);
    const h = this.head;
    const p = h ? { x: h.x + this.ghostSide * (h.w * 0.5 + r * 1.9), y: h.y - h.h * 0.15 } : { x: v.w * 0.72, y: v.h * 0.42 };
    return { x: clamp(p.x, r * 1.3, v.w - r * 1.3), y: clamp(p.y, r * 1.6, v.h - r * 2) };
  }

  private moveGhost(ctx: FrameContext, dt: number) {
    const g = this.ghost;
    const v = ctx.view;
    const now = this.t;
    const r = this.ghostR(ctx);
    let target = this.ghostHome(ctx);
    let wantAlpha = 0;
    // the peek gag during the whisper: in from the edge behind the head, then gone
    const pk = now - this.peekT0;
    if (this.phase === 'whisper' || this.phase === 'turning') {
      if (pk >= 0 && pk < 2.0) {
        const edgeX = this.ghostSide > 0 ? v.w + r * 0.2 : -r * 0.2;
        const inX = edgeX - this.ghostSide * r * 1.1;
        const k = pk < 0.5 ? pk / 0.5 : pk < 1.3 ? 1 : 1 - (pk - 1.3) / 0.7;
        target = { x: lerp(edgeX + this.ghostSide * r * 2, inX, clamp(k)), y: target.y };
        if (g.alpha < 0.05) g.pos = { ...target };
        wantAlpha = 0.85 * clamp(k * 1.5);
        g.mood = pk > 1.0 ? 'shy' : 'curious';
      }
    } else if (this.phase === 'away') {
      // sneaking in while you look away
      wantAlpha = 0.35;
      g.mood = 'shy';
      if (g.alpha < 0.05) g.pos = { x: this.ghostSide > 0 ? v.w + r * 2 : -r * 2, y: target.y };
    } else if (this.phase === 'reveal' || this.phase === 'filters') {
      wantAlpha = 1;
      // the zip to the face to give the filter
      const z = now - this.zipT0;
      if (this.phase === 'reveal' && this.zipT0 >= this.phaseT0 && this.head) {
        const k = clamp(z / 0.55);
        target = { x: lerp(target.x, this.head.x + this.ghostSide * this.head.w * 0.45, Math.sin(k * Math.PI)), y: lerp(target.y, this.head.y - this.head.h * 0.45, Math.sin(k * Math.PI)) };
      }
    }
    target.y += Math.sin(now * 1.8) * r * 0.18;
    target.x += Math.sin(now * 0.9) * r * 0.12;
    const kS = 30;
    const c = 2 * Math.sqrt(kS) * 0.8;
    g.vel.x += ((target.x - g.pos.x) * kS - g.vel.x * c) * dt;
    g.vel.y += ((target.y - g.pos.y) * kS - g.vel.y * c) * dt;
    g.pos.x += g.vel.x * dt;
    g.pos.y += g.vel.y * dt;
    g.alpha = lerp(g.alpha, wantAlpha, clamp(dt * (wantAlpha > g.alpha ? 6 : 4)));
    g.scale = lerp(g.scale, 1, clamp(dt * 6));
    if (g.bubble && now > g.bubble.until) g.bubble = null;
    if (now > g.blinkAt + 0.15) g.blinkAt = now + 2 + Math.random() * 3;
    // a faint trail of glimmers
    if (g.alpha > 0.5 && Math.random() < dt * 10 * ctx.intensity) {
      ctx.particles.spawn({
        sprite: starSprite(Math.random() < 0.5 ? '#e9ecff' : '#d4c8ff'),
        x: g.pos.x + (Math.random() - 0.5) * r * 1.6,
        y: g.pos.y + r * 1.2,
        vx: (Math.random() - 0.5) * 12,
        vy: 14 + Math.random() * 16,
        size: r * (0.06 + Math.random() * 0.08),
        max: 0.9 + Math.random() * 0.6,
        twinkle: 8,
      });
    }
  }

  private sparkles(ctx: FrameContext, p: Vec2, n: number, spread: number) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 160;
      ctx.particles.spawn({
        sprite: starSprite(['#fff4c2', '#ffd1f0', '#d7e3ff'][i % 3]),
        x: p.x + Math.cos(a) * spread * 0.3,
        y: p.y + Math.sin(a) * spread * 0.3,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30,
        size: spread * (0.05 + Math.random() * 0.07),
        max: 0.7 + Math.random() * 0.6,
        drag: 2.2,
        twinkle: 12,
        additive: true,
      });
    }
  }

  // ------------------------------------------------------------ render
  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active) return;
    const v = ctx.view;
    const now = this.t;
    const info = ctx.face.info;
    // the filter, drawn in video px through the view transform
    if (this.phase === 'filters' && info) {
      g.save();
      g.translate(v.ox, v.oy);
      g.scale(v.scale, v.scale);
      drawFilter(g, this.filter, { face: info, oval: FACE_OVAL.map((i) => ctx.face.p(i)), t: now, appear: (now - this.filterT0) / 0.45 });
      g.restore();
    }
    const gh = this.ghost;
    if (gh.alpha > 0.01) {
      const r = this.ghostR(ctx) * gh.scale;
      const look = this.head && this.phase !== 'away' ? { x: this.head.x, y: this.head.y } : null;
      // a cool moonlit glow on the stage while the ghost is out
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.12 * gh.alpha;
      const s = r * 9;
      g.drawImage(glowSprite('#9fb4ff'), gh.pos.x - s / 2, gh.pos.y - s / 2, s, s);
      g.restore();
      drawGhost(g, {
        x: gh.pos.x,
        y: gh.pos.y,
        r,
        t: now,
        alpha: gh.alpha,
        mood: gh.mood,
        look,
        lean: clamp(gh.vel.x / (v.unit * 2), -1, 1),
        blink: now > gh.blinkAt && now < gh.blinkAt + 0.15 ? 1 : 0,
        facing: -this.ghostSide,
      });
      if (gh.bubble) {
        const k = clamp((gh.bubble.until - now) / 0.25);
        drawBubble(g, gh.pos.x - this.ghostSide * r * 0.4, gh.pos.y - r * 1.25, gh.bubble.text, clamp(r * 0.42, 14, 30), k * gh.alpha, this.ghostSide > 0);
      }
    }
  }

  // ------------------------------------------------------------ status
  status(ctx: FrameContext): TrickStatus {
    return { ...this.baseStatus(ctx), filter: this.filter };
  }

  private baseStatus(ctx: FrameContext): TrickStatus {
    const state = ctx.face.modelState;
    const focus = this.headCircle() ?? null;
    if (this.phase === 'wait') {
      if (state === 'failed') return { step: 0, text: 'Face tracking could not start on this device. Press “Skip to the ghost” to meet it anyway.', progress: null, focus: null };
      if (state === 'off' || state === 'loading') return { step: 0, text: 'Waking up the face magic… (loading the face tracker)', progress: null, focus: null };
      if (!ctx.face.present) return { step: 0, text: 'Look at the camera so Pip can see your face', progress: null, focus: null };
      return { step: 0, text: 'Hold still… Pip is looking at you', progress: clamp((ctx.t - ctx.face.seenSince) / 1000), focus };
    }
    if (this.phase === 'whisper') return { step: 1, text: 'Listen… Pip has something to tell you', progress: null, focus };
    if (this.phase === 'turning') return { step: 2, text: 'Turn around and look behind you (away from the camera)… then turn back', progress: null, focus };
    if (this.phase === 'away') return { step: 2, text: 'Now turn back to the camera!', progress: null, focus: null };
    if (this.phase === 'reveal') return { step: 3, text: 'BOO! Meet the ghost!', progress: null, focus };
    const where = ctx.face.present ? '' : ' (show your face to see it)';
    return {
      step: 3,
      done: true,
      text: `Filter: ${filterName(this.filter)}${where}. Pinch your fingers to change it, or pick one below.`,
      progress: null,
      focus: { x: this.ghost.pos.x, y: this.ghost.pos.y, r: this.ghostR(ctx) * 1.4 },
    };
  }
}
