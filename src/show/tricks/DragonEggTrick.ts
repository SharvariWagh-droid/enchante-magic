/**
 * THE DRAGON EGG. Hold both hands together as if holding an egg: a real-
 * looking dragon egg (scaled shell, glowing patterns) appears and rests in
 * your palms. It sits on your hands with weight: it lags and rocks when you
 * move. Keep it warm and its heart beats faster, the patterns glow, it
 * shakes and cracks (three times), light pours out… the top flies off and a
 * baby dragon climbs out. It looks at you, blinks, tilts its head, yawns,
 * sneezes, hops and flaps. Point a finger at its nose to boop it: it flares
 * up, bursts out of the shell and GROWS into a full-sized 3D dragon that
 * rises over you, circles and breathes its power at you, then dives back
 * into the shell as the baby. Make two fists to let it fly away; the next
 * egg is another kind. Four kinds, each with its own power: Shadow (violet
 * void-fire), Solar (sun-flare), Crystal (crystal-shard storm) and Venom
 * (acid mist).
 *
 * The art is painted once per kind (src/show/dragon); each frame only
 * places sprites and draws the eyes, cracks and a few shapes.
 */
import { clamp, easeOutBack, easeOutCubic, lerp, pick, rand, type Vec2 } from '../../core/math';
import { css, mix } from '../../effects/color';
import { cachedSprite, crystalSprite, flameSprite, glowSprite, starSprite } from '../../effects/sprites';
import { handsCupped } from '../../gestures/palmOrientation';
import { LM } from '../../vision/types';
import { CUT_Y, CX, CY, EGG_H, drawCracks, eggArt, type EggArt } from '../dragon/eggArt';
import { dragonArt, drawDragonBack, drawDragonFront, drawShellInside, headFrame, rimY, type DragonArt, type DragonPose } from '../dragon/babyDragon';
import { BabyDragonLink, preloadBabyDragonGL } from '../../gl/dragon/babyDragonLink';
import { DragonLink, preloadDragonGL } from '../../gl/dragon/dragonLink';
import { drawSerpentBody, spineFromTrail } from '../awakening/serpent';
import { aoSprite } from '../dragon/texture';
import { ambient, burst, drawHalo } from '../dragon/magic';
import { VARIANTS, type DragonVariant } from '../dragon/variants';
import type { FrameContext, Trick, TrickStatus } from '../types';

const TAU = Math.PI * 2;

export type DragonPhase = 'idle' | 'appear' | 'warming' | 'hatching' | 'alive' | 'ascend' | 'leaving';
type Action = 'tilt' | 'yawn' | 'sneeze' | 'hop' | 'flap' | 'look' | 'magic';

/** the sound of each dragon's magic */
const MAGIC_SFX = { void: 'vortex', sun: 'element', shards: 'stars', acid: 'serpent' } as const;
/** the sound of its full-grown breath */
const BREATH_SFX = { void: 'vortex', sun: 'element', shards: 'crack', acid: 'serpent' } as const;

/** the full-grown show (seconds from the boop) */
const ASCEND = {
  /** it flares up in the shell */
  charge: 1.1,
  /** it bursts out and rises, growing */
  rise: 2.4,
  /** it breathes from … to … */
  breath0: 3.6,
  breath1: 6.6,
  /** it dives back into the shell */
  dive: 7.8,
  end: 9.2,
} as const;

const APPEAR_S = 1.1;
/** seconds of holding it warm until it hatches */
const WARM_S = 7.5;
const CRACK_AT = [0.32, 0.6, 0.86];
const HATCH_S = 3.0;
const POP_AT = 0.6;
const LEAVE_S = 2.4;

export class DragonEggTrick implements Trick {
  readonly id = 'dragon' as const;
  phase: DragonPhase = 'idle';
  variantIndex = 0;
  warmth = 0;
  /** how many crack stages have opened (0..3) */
  stage = 0;
  action: Action | null = null;
  private stageAt = [0, 0, 0];
  private phaseAt = 0;
  private hold = 0;
  private held = false;
  private lost = 0;
  private pos: Vec2 = { x: 0, y: 0 };
  private vel: Vec2 = { x: 0, y: 0 };
  private acc: Vec2 = { x: 0, y: 0 };
  private target: Vec2 = { x: 0, y: 0 };
  private handTilt = 0;
  private eggH = 120;
  private ang = 0;
  private angVel = 0;
  private shake = 0;
  private heart = 0;
  private pulse = 0;
  private flash = 0;
  private nextWobble = 0;
  private cap: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number } | null = null;
  private popped = false;
  private egg: EggArt | null = null;
  private art: DragonArt | null = null;
  /** the hatchling in real 3D (WebGL); the painted one stays as the fallback */
  private gl: BabyDragonLink | null = null;
  private pose: DragonPose = freshPose();
  private fly = 0;
  // behaviour clocks (ms)
  private nextBlink = 0;
  private blinkAt = -1e9;
  private nextAction = 0;
  private actionAt = 0;
  private actionDur = 0;
  private flapUntil = 0;
  private flapPhase = 0;
  private nextSaccade = 0;
  private saccade: Vec2 = { x: 0, y: 0 };
  private tiltTarget = 0;
  private yawTarget = 0;
  private nextLook = 0;
  private excite = 0;
  private boopAt = -1e9;
  private happy = 0;
  private sneezed = false;
  private cast = false;
  /** its magic flaring up (1) and settling (0) */
  private flare = 0;
  private lastComment = 0;
  private dropCueAt = -1e9;
  private fists = 0;
  private cues = new Set<string>();
  /** the full-grown dragon (3D), while it shows its power */
  private big: DragonLink | null = null;
  private bigFlap = 0;
  private nextBreathFx = 0;

  get variant(): DragonVariant {
    return VARIANTS[this.variantIndex % VARIANTS.length];
  }

  enter() {
    // paint the first egg ahead of time, so it appears without a hitch
    eggArt(this.variant);
    preloadBabyDragonGL();
    preloadDragonGL();
  }
  exit() {
    this.reset();
  }
  reset() {
    this.gl?.dispose();
    this.gl = null;
    this.big?.dispose();
    this.big = null;
    this.phase = 'idle';
    this.warmth = 0;
    this.stage = 0;
    this.hold = 0;
    this.cap = null;
    this.popped = false;
    this.flash = 0;
    this.fly = 0;
    this.action = null;
    this.cues.clear();
    this.pose = freshPose();
  }

  // ------------------------------------------------------------ commands
  commandEgg(ctx: FrameContext): string | null {
    if (this.phase !== 'idle') return 'There is already an egg.';
    this.eggH = ctx.view.unit * 0.26;
    this.target = { x: ctx.view.w / 2, y: ctx.view.h * 0.58 };
    this.spawn(ctx);
    return null;
  }
  commandHatch(ctx: FrameContext): string | null {
    if (this.phase === 'alive' || this.phase === 'hatching') return 'It has already hatched.';
    if (this.phase === 'leaving') return 'The dragon is flying away.';
    if (this.phase === 'idle') this.commandEgg(ctx);
    this.warmth = 1;
    for (let i = this.stage; i < 3; i++) this.stageAt[i] = ctx.t - 400 * (3 - i);
    this.stage = 3;
    this.hatch(ctx);
    return null;
  }
  /** ask it to show its magic now */
  commandMagic(ctx: FrameContext): string | null {
    if (this.phase !== 'alive') return 'Hatch the dragon first.';
    this.startAction(ctx, 'magic');
    return null;
  }
  /** boop its nose: it grows to full size */
  commandBoop(ctx: FrameContext): string | null {
    if (this.phase === 'ascend') return 'It is already full-grown.';
    if (this.phase !== 'alive') return 'Hatch the dragon first.';
    this.ascend(ctx);
    return null;
  }
  commandNext(ctx: FrameContext): string | null {
    if (this.phase !== 'alive') return 'Hatch the dragon first.';
    this.leave(ctx);
    return null;
  }

  // ------------------------------------------------------------ flow
  private go(p: DragonPhase, t: number) {
    this.phase = p;
    this.phaseAt = t;
  }

  private spawn(ctx: FrameContext) {
    this.go('appear', ctx.t);
    this.egg = eggArt(this.variant);
    this.pos = { ...this.target };
    this.vel = { x: 0, y: 0 };
    this.ang = 0;
    this.angVel = 0;
    this.warmth = 0;
    this.stage = 0;
    this.popped = false;
    this.cap = null;
    this.fly = 0;
    this.cues.clear();
    this.pose = freshPose();
    ctx.sfx('portal', 0.45);
    ctx.fairy({ kind: 'dragon', beat: 'appear' });
    // sparkles gather into the egg
    const n = Math.round(26 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const r = this.eggH * rand(0.9, 1.6);
      ctx.particles.spawn({
        sprite: starSprite(this.variant.glow),
        x: this.pos.x + Math.cos(a) * r,
        y: this.pos.y + Math.sin(a) * r,
        vx: -Math.cos(a) * r * 1.6,
        vy: -Math.sin(a) * r * 1.6,
        size: rand(6, 12),
        max: rand(0.5, 0.8),
        drag: 2,
        additive: true,
      });
    }
  }

  private newGL() {
    const v = this.variant;
    return new BabyDragonLink({ dark: v.dark, mid: v.mid, light: v.light, accent: v.accent, belly: v.belly, horn: v.horn, iris: v.iris, glow: v.glow });
  }

  private hatch(ctx: FrameContext) {
    this.go('hatching', ctx.t);
    this.art = dragonArt(this.variant);
    this.gl ??= this.newGL();
    this.shake = 1;
    this.pose = freshPose();
    this.pose.rise = 0;
    this.pose.wing = 0;
    this.pose.blink = 1;
  }

  private leave(ctx: FrameContext) {
    this.go('leaving', ctx.t);
    this.action = null;
    this.flapUntil = ctx.t + LEAVE_S * 1000;
    ctx.sfx('flap', 0.8);
    ctx.sfx('baby', 0.6);
    ctx.fairy({ kind: 'dragon', beat: 'bye' });
  }

  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    if (!active) {
      if (this.phase !== 'idle') this.reset();
      return;
    }
    const ch = handsCupped(ctx.hands.left, ctx.hands.right);
    this.held = ch.ok && this.phase !== 'leaving';
    if (ch.ok) {
      const c = ctx.map(ch.center);
      const h = clamp(ctx.view.len(ch.size) * 1.9, ctx.view.unit * 0.17, ctx.view.unit * 0.36);
      this.eggH = this.phase === 'idle' ? h : lerp(this.eggH, h, clamp(dt * 3));
      this.target = { x: c.x, y: c.y - this.eggH * 0.36 };
      this.handTilt = ch.tilt;
      this.lost = 0;
    } else this.lost += dt;

    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.excite = Math.max(0, this.excite - dt * 0.6);
    this.happy = Math.max(0, this.happy - dt * 1.4);
    this.flare = Math.max(0, this.flare - dt * 0.8);

    switch (this.phase) {
      case 'idle':
        this.hold = ch.ok ? this.hold + dt : Math.max(0, this.hold - dt * 2);
        if (this.hold > 0.5) {
          this.hold = 0;
          this.spawn(ctx);
        }
        return;
      case 'appear':
        if (t - this.phaseAt > APPEAR_S * 1000) this.go('warming', t);
        break;
      case 'warming': {
        if (this.held) this.warmth = Math.min(1, this.warmth + dt / WARM_S);
        // paint the dragon while the egg warms, so hatching never stutters
        if (this.warmth > 0.15 && !this.art) this.art = dragonArt(this.variant);
        if (this.warmth > 0.15) this.gl ??= this.newGL();
        for (let i = 0; i < 3; i++) {
          if (this.stage <= i && this.warmth >= CRACK_AT[i]) {
            this.stage = i + 1;
            this.stageAt[i] = t;
            this.shake = 0.8 + i * 0.1;
            ctx.sfx('crack', 0.7 + i * 0.15);
            ctx.fairy({ kind: 'dragon', beat: 'crack', stage: i + 1 });
          }
        }
        // the egg rocks by itself now and then: something is moving inside
        if (this.stage > 0 && t > this.nextWobble) {
          this.nextWobble = t + rand(1600, 3200) / (1 + this.warmth);
          this.angVel += (Math.random() < 0.5 ? -1 : 1) * (0.8 + this.stage * 0.5) * (ctx.reducedMotion ? 0.4 : 1);
          if (this.stage >= 2) ctx.sfx('crack', 0.25);
        }
        if (!this.held && this.lost > 1.2 && t - this.dropCueAt > 15000) {
          this.dropCueAt = t;
          ctx.fairy({ kind: 'dragon', beat: 'dropped' });
        }
        if (this.warmth >= 1) this.hatch(ctx);
        break;
      }
      case 'hatching': {
        const e = (t - this.phaseAt) / 1000;
        if (e >= POP_AT && !this.popped) this.pop(ctx);
        if (e >= 1.0 && !this.cues.has('hatch')) {
          this.cues.add('hatch');
          ctx.fairy({ kind: 'dragon', beat: 'hatch', line: this.variant.hello });
        }
        if (e >= 2.1 && !this.cues.has('squeak')) {
          this.cues.add('squeak');
          ctx.sfx('baby', 0.9);
          this.excite = 1;
          this.castMagic(ctx);
        }
        if (e >= HATCH_S) {
          this.go('alive', t);
          this.lastComment = t;
          this.nextAction = t + 2500;
          this.nextBlink = t + 1200;
        }
        break;
      }
      case 'alive': {
        ambient(ctx, this.variant, this.world({ x: 0, y: -110 }), this.eggH);
        // say goodbye: two fists for a moment
        const L = ctx.hands.left;
        const R = ctx.hands.right;
        const fist = L && R && !L.stale && !R.stale && L.features.shape === 'fist' && R.features.shape === 'fist';
        this.fists = fist ? this.fists + dt : 0;
        if (this.fists > 0.8) {
          this.fists = 0;
          this.leave(ctx);
          break;
        }
        if (t - this.lastComment > 17000) {
          this.lastComment = t;
          ctx.fairy({ kind: 'dragon', beat: 'play' });
        }
        break;
      }
      case 'ascend':
        this.updateAscend(ctx);
        break;
      case 'leaving':
        this.fly = clamp((t - this.phaseAt) / (LEAVE_S * 1000));
        if (this.fly >= 1) {
          this.variantIndex = (this.variantIndex + 1) % VARIANTS.length;
          this.reset();
          eggArt(this.variant);
          return;
        }
        break;
    }

    this.physics(ctx);
    // the heartbeat inside: faster as it warms (lub-dub)
    const bpm = 50 + 90 * this.warmth;
    this.heart += (dt * bpm) / 60;
    const ph = this.heart % 1;
    this.pulse = Math.exp(-Math.pow((ph - 0.08) / 0.05, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.26) / 0.05, 2));
    if (this.phase === 'hatching' || this.phase === 'alive' || this.phase === 'ascend' || this.phase === 'leaving') this.animateDragon(ctx);
    // the flying shell cap
    if (this.cap) {
      const c = this.cap;
      c.vy += this.eggH * 6 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.life += dt;
      if (c.life > 1.6) this.cap = null;
    }
  }

  /** the egg rests on your palms with weight: it follows with a little lag and rocks when you move */
  private physics(ctx: FrameContext) {
    const dt = Math.min(ctx.dt, 0.05);
    if (this.held) {
      const k = 160;
      const c = 21;
      this.acc = { x: (this.target.x - this.pos.x) * k - this.vel.x * c, y: (this.target.y - this.pos.y) * k - this.vel.y * c };
    } else {
      // let go: it floats where it is (magic eggs float)
      this.acc = { x: -this.vel.x * 6, y: -this.vel.y * 6 };
    }
    this.vel.x += this.acc.x * dt;
    this.vel.y += this.acc.y * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    const tiltTo = this.held ? clamp(this.handTilt * 0.6, -0.4, 0.4) : 0;
    const inertia = (this.acc.x / Math.max(40, this.eggH)) * 0.9;
    this.angVel += ((tiltTo - this.ang) * 55 - this.angVel * 5.5 - inertia) * dt;
    this.ang = clamp(this.ang + this.angVel * dt, -0.6, 0.6);
  }

  private pop(ctx: FrameContext) {
    this.popped = true;
    this.flash = 1;
    ctx.sfx('hatch', 1);
    const E = this.eggH;
    this.cap = { x: this.pos.x, y: this.pos.y, vx: rand(-0.6, 0.6) * E, vy: -E * 3.2, rot: 0, vr: rand(-4, 4), life: 0 };
    const shard = shardSprite(this.variant);
    const top = this.world({ x: 0, y: -60 });
    const n = Math.round(16 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const sp = E * rand(1.2, 3);
      ctx.particles.spawn({ sprite: shard, x: top.x + rand(-0.3, 0.3) * E, y: top.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(0.05, 0.11) * E, max: rand(0.8, 1.3), gravity: E * 7, rot: rand(0, TAU), vrot: rand(-9, 9) });
    }
    for (let i = 0; i < Math.round(36 * ctx.intensity); i++) {
      const a = rand(0, TAU);
      const sp = E * rand(0.8, 2.6);
      ctx.particles.spawn({ sprite: starSprite(i % 3 ? this.variant.glow : '#fff6e0'), x: top.x, y: top.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - E, size: rand(6, 14), max: rand(0.6, 1.2), drag: 1.6, additive: true });
    }
  }

  // ------------------------------------------------------------ the dragon, alive
  private animateDragon(ctx: FrameContext) {
    const { t, dt } = ctx;
    const p = this.pose;
    const s = t / 1000;
    p.t = s;
    p.breathe = Math.sin(s * 2.3);
    p.tailSway = Math.sin(s * 1.4) + 0.3 * Math.sin(s * 3.1);
    if (this.phase === 'hatching') {
      const e = (t - this.phaseAt) / 1000;
      p.rise = e < POP_AT ? 0 : e < 1.6 ? 0.75 * easeOutBack(clamp((e - POP_AT) / 1.0)) : lerp(0.75, 1, easeOutCubic(clamp((e - 1.6) / 0.4)));
      p.blink = e < 1.7 ? 1 : 1 - easeOutCubic(clamp((e - 1.7) / 0.45));
      p.wing = e < 2.0 ? 0 : easeOutBack(clamp((e - 2.0) / 0.8));
      p.flap = e > 2.0 && e < 2.8 ? Math.sin((e - 2.0) * TAU * 3) * 0.25 * (1 - (e - 2.0) / 0.8) : 0;
      p.pupil = 0.9;
      p.tilt = e > 1.7 ? Math.sin((e - 1.7) * 2.2) * 0.15 : 0;
      p.nod = e < 1.6 ? -0.4 : 0;
      p.gaze = { x: 0, y: 0 };
      return;
    }
    // blinking: every few seconds, sometimes twice
    if (t > this.nextBlink) {
      this.blinkAt = t;
      this.nextBlink = t + (Math.random() < 0.2 ? 260 : rand(2200, 5200));
    }
    const be = (t - this.blinkAt) / 170;
    let blink = be < 1 ? Math.sin(be * Math.PI) : 0;
    // gaze: at you (the camera), with tiny saccades; at a pointing finger if there is one
    if (t > this.nextSaccade) {
      this.nextSaccade = t + rand(500, 1600);
      this.saccade = { x: rand(-0.25, 0.25), y: rand(-0.15, 0.2) };
    }
    let gaze = this.saccade;
    const finger = this.finger(ctx);
    const head = this.world(headFrame(p).center);
    if (finger) {
      const dx = (finger.x - head.x) / this.eggH;
      const dy = (finger.y - head.y) / this.eggH;
      gaze = { x: clamp(dx * 1.4, -1, 1), y: clamp(dy * 1.4, -1, 1) };
      this.yawTarget = clamp(dx * 0.6, -0.6, 0.6);
      // a boop on the nose
      if (this.phase === 'alive' && Math.hypot(dx, dy) < 0.6 && t - this.boopAt > 4000) {
        this.tiltTarget = clamp(dx, -0.35, 0.35);
        this.ascend(ctx);
      }
    } else if (t > this.nextLook) {
      this.nextLook = t + rand(1600, 3200);
      this.tiltTarget = pick([-0.22, 0, 0.16, 0, -0.1, 0.25]);
      this.yawTarget = pick([-0.45, 0, 0.35, 0, 0.15]);
    }
    p.gaze = { x: lerp(p.gaze.x, gaze.x, clamp(dt * 14)), y: lerp(p.gaze.y, gaze.y, clamp(dt * 14)) };
    // fast hands: it holds on and flaps for balance
    if (Math.hypot(this.vel.x, this.vel.y) > this.eggH * 3.5 && t > this.flapUntil) {
      this.flapUntil = t + 700;
      ctx.sfx('flap', 0.4);
    }
    // its own little games
    let mouth = 0;
    let hop = 0;
    let nod = Math.sin(s * 1.3) * 0.15 + Math.sin(s * 0.47 + 1) * 0.06;
    if (this.phase === 'alive' && !this.action && t > this.nextAction) {
      this.startAction(ctx, pick<Action>(['tilt', 'yawn', 'sneeze', 'hop', 'flap', 'look', 'magic', 'magic', 'tilt', 'sneeze']));
    }
    if (this.action) {
      const e = (t - this.actionAt) / 1000;
      const k = clamp(e / this.actionDur);
      switch (this.action) {
        case 'yawn':
          mouth = Math.pow(Math.sin(Math.PI * k), 0.7);
          blink = Math.max(blink, mouth * 0.65);
          nod -= mouth * 0.6;
          break;
        case 'sneeze':
          if (k < 0.55) {
            nod -= 0.7 * (k / 0.55);
            blink = Math.max(blink, 0.45 * (k / 0.55));
            mouth = 0.15 * (k / 0.55);
          } else {
            if (!this.sneezed) {
              this.sneezed = true;
              this.sneeze(ctx);
            }
            nod += 0.9 * (1 - (k - 0.55) / 0.45);
            blink = Math.max(blink, 0.8 * (1 - (k - 0.55) / 0.45));
          }
          break;
        case 'hop':
          // two happy bounces
          hop = Math.abs(Math.sin(TAU * k)) * 34 * (1 - 0.35 * k);
          break;
        case 'look':
          this.yawTarget = Math.sin(k * TAU) * 0.6;
          break;
        case 'magic':
          // it looks up, takes a breath… and shows you its magic
          nod -= 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.6));
          mouth = k > 0.35 ? 0.8 * Math.sin(Math.PI * clamp((k - 0.35) / 0.65)) : 0;
          if (k > 0.45 && !this.cast) {
            this.cast = true;
            this.castMagic(ctx);
          }
          break;
        default:
          break;
      }
      if (k >= 1) {
        this.action = null;
        // (often: a hatchling is never still for long)
        this.nextAction = t + rand(1800, 3600);
      }
    }
    if (this.happy > 0) blink = Math.max(blink, 0.75 * this.happy);
    p.blink = blink;
    p.mouth = lerp(p.mouth, mouth, clamp(dt * 12));
    p.hop = hop;
    p.nod = lerp(p.nod, nod, clamp(dt * 10));
    p.tilt = lerp(p.tilt, this.tiltTarget, clamp(dt * 4));
    p.yaw = lerp(p.yaw, this.yawTarget, clamp(dt * 3.5));
    p.pupil = lerp(p.pupil, 0.3 + 0.6 * this.excite, clamp(dt * 5));
    // wings: half open at rest, gently moving; quick beats while flapping
    const flapping = t < this.flapUntil || this.phase === 'leaving';
    if (flapping) {
      this.flapPhase += dt * TAU * (this.phase === 'leaving' ? 6 : 4.5);
      p.flap = Math.sin(this.flapPhase) * 0.5;
    }
    // (at rest its wings stretch and settle as it breathes, with now and then a little flutter)
    const flutter = Math.max(0, Math.sin(s * 0.61)) ** 12;
    if (!flapping) p.flap = lerp(p.flap, Math.sin(s * 15) * 0.15 * flutter, clamp(dt * 16));
    p.wing = lerp(p.wing, flapping ? 1 : 0.8 + Math.sin(s * 0.9) * 0.1 + 0.1 * flutter, clamp(dt * 6));
    p.rise = 1;
  }

  // ------------------------------------------------------------ full-grown
  /** the boop: it flares up, bursts out and grows into a full-sized dragon */
  private ascend(ctx: FrameContext) {
    this.go('ascend', ctx.t);
    this.boopAt = ctx.t;
    this.action = null;
    this.happy = 1;
    this.excite = 1;
    this.flare = 1;
    this.cues.clear();
    this.cues.add('hatch').add('squeak');
    ctx.sfx('baby', 0.7);
    ctx.sfx('awaken', 0.8);
    ctx.fairy({ kind: 'dragon', beat: 'poke', line: this.variant.ascend });
    this.big ??= new DragonLink(this.variant.id);
  }

  /** seconds since the boop */
  private ascendE(t: number) {
    return this.phase === 'ascend' ? (t - this.phaseAt) / 1000 : -1;
  }

  /** how big it is (px, the 3D dragon's S), 0 while still a baby */
  private bigSize(ctx: FrameContext, e: number) {
    const u = ctx.view.unit;
    const full = u * 0.95;
    const small = this.eggH * 0.9;
    if (e < ASCEND.charge) return small;
    if (e < ASCEND.rise) return lerp(small, full, easeOutCubic((e - ASCEND.charge) / (ASCEND.rise - ASCEND.charge)));
    if (e < ASCEND.dive) return full;
    return lerp(full, small, easeOutCubic(clamp((e - ASCEND.dive) / (ASCEND.end - ASCEND.dive))));
  }

  /** where its head is at `e` seconds (stage px) */
  private bigHead(ctx: FrameContext, e: number): Vec2 {
    const v = ctx.view;
    const egg = { x: this.pos.x, y: this.pos.y - this.eggH * 0.2 };
    const C = { x: v.w * 0.5, y: v.h * 0.3 };
    const loopS = 5.4;
    const hover = (te: number) => {
      const k = ((te - ASCEND.rise) / loopS) * TAU;
      return { x: C.x + Math.sin(k) * v.w * 0.24, y: C.y + Math.sin(2 * k) * v.h * 0.07 };
    };
    if (e < ASCEND.charge) return egg;
    if (e < ASCEND.rise) {
      // bursts straight up, then curls over into the hover
      const k = (e - ASCEND.charge) / (ASCEND.rise - ASCEND.charge);
      const top = { x: (egg.x + C.x) / 2 - v.w * 0.08, y: Math.min(egg.y, C.y) - v.h * 0.12 };
      const q = easeOutCubic(k);
      const a = { x: lerp(egg.x, top.x, q), y: lerp(egg.y, top.y, q) };
      const b = { x: lerp(top.x, C.x, q), y: lerp(top.y, C.y, q) };
      return { x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q) };
    }
    if (e < ASCEND.dive) return hover(e);
    const from = hover(ASCEND.dive);
    const k = clamp((e - ASCEND.dive) / (ASCEND.end - ASCEND.dive));
    const q = k * k * (3 - 2 * k);
    // a swooping dive back into the shell
    const mid = { x: (from.x + egg.x) / 2 + v.w * 0.14, y: Math.max(from.y, egg.y) - v.h * 0.05 };
    const a = { x: lerp(from.x, mid.x, q), y: lerp(from.y, mid.y, q) };
    const b = { x: lerp(mid.x, egg.x, q), y: lerp(mid.y, egg.y, q) };
    return { x: lerp(a.x, b.x, q), y: lerp(a.y, b.y, q) };
  }

  /** 0 … 1 how strongly it breathes */
  private bigBreath(e: number) {
    if (e < ASCEND.breath0 || e > ASCEND.breath1) return 0;
    return clamp((e - ASCEND.breath0) / 0.3) * clamp((ASCEND.breath1 - e) / 0.4);
  }

  /** where it breathes: at you */
  private aim(ctx: FrameContext): Vec2 {
    return ctx.head ? ctx.map(ctx.head.center) : { x: ctx.view.w / 2, y: ctx.view.h * 0.55 };
  }

  private updateAscend(ctx: FrameContext) {
    const { t } = ctx;
    const e = this.ascendE(t);
    const v = this.variant;
    this.flare = Math.max(this.flare, e < ASCEND.charge ? 1 : 0.4);
    // charging: its magic pours into it
    if (e < ASCEND.charge) {
      this.shake = Math.max(this.shake, 0.5 * (e / ASCEND.charge));
      if (Math.random() < 30 * ctx.dt * ctx.intensity) {
        const c = this.world({ x: 0, y: -120 });
        const a = rand(0, TAU);
        const r = this.eggH * rand(1.2, 2);
        ctx.particles.spawn({ sprite: starSprite(Math.random() < 0.5 ? v.glow : v.glow2), x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2.2, vy: -Math.sin(a) * r * 2.2, size: rand(6, 12), max: 0.45, drag: 0.5, additive: true });
      }
    }
    if (e >= ASCEND.charge && !this.cues.has('burst')) {
      this.cues.add('burst');
      this.flash = 1;
      ctx.sfx('dragon', 1);
      burst(ctx, v, this.world({ x: 0, y: -80 }), this.eggH * 1.6);
    }
    if (e >= ASCEND.breath0 - 0.5 && !this.cues.has('roar')) {
      this.cues.add('roar');
      ctx.sfx('dragon', 0.9);
      ctx.fairy({ kind: 'magic', key: `egg:${v.id}` });
    }
    const br = this.bigBreath(e);
    if (br > 0.2) {
      if (!this.cues.has('breath')) {
        this.cues.add('breath');
        ctx.sfx(BREATH_SFX[v.magic], 1);
      }
      this.breathFx(ctx, e, br);
    }
    if (e >= ASCEND.end - 0.15 && !this.cues.has('home')) {
      this.cues.add('home');
      this.flash = 0.8;
      ctx.sfx('hatch', 0.6);
      ctx.sfx('baby', 0.8);
    }
    if (e >= ASCEND.end) {
      this.big?.hide();
      this.go('alive', t);
      this.boopAt = t;
      this.happy = 1;
      this.lastComment = t;
      this.nextAction = t + 3000;
    }
  }

  /** its power, landing on you (2D, on top of the 3D breath) */
  private breathFx(ctx: FrameContext, e: number, br: number) {
    const { t } = ctx;
    const v = this.variant;
    const u = ctx.view.unit;
    const T = this.aim(ctx);
    const M = this.bigHead(ctx, e);
    const P = ctx.particles;
    const dx = T.x - M.x;
    const dy = T.y - M.y;
    const n = Math.round((v.magic === 'shards' ? 22 : 16) * ctx.intensity * ctx.dt * 60 * 0.25 * br);
    for (let i = 0; i < n; i++) {
      const k = rand(0.15, 1);
      const x = M.x + dx * k + rand(-1, 1) * u * 0.04 * k;
      const y = M.y + dy * k + rand(-1, 1) * u * 0.04 * k;
      switch (v.magic) {
        case 'void':
          P.spawn({ sprite: flameSprite(Math.random() < 0.7 ? v.glow : '#2a0a52'), x, y, vx: dx * 0.6, vy: dy * 0.6, size: rand(0.04, 0.08) * u, grow: 2, max: rand(0.3, 0.6), drag: 2, additive: Math.random() < 0.7, turb: 80 });
          break;
        case 'sun':
          P.spawn({ sprite: flameSprite(Math.random() < 0.6 ? '#ffd36b' : '#fff8e0'), x, y, vx: dx * 0.7, vy: dy * 0.7, size: rand(0.04, 0.08) * u, grow: 2, max: rand(0.25, 0.5), drag: 2, additive: true, turb: 70 });
          break;
        case 'shards':
          P.spawn({ sprite: crystalSprite(Math.random() < 0.7 ? '#d8c0ff' : '#ffffff'), x: M.x, y: M.y, vx: dx * rand(1.4, 2.2) + rand(-0.15, 0.15) * u, vy: dy * rand(1.4, 2.2) + rand(-0.15, 0.15) * u, size: rand(0.02, 0.045) * u, max: 0.55, rot: rand(0, TAU), vrot: rand(-12, 12) });
          break;
        case 'acid':
          P.spawn({ sprite: glowSprite(Math.random() < 0.6 ? '#3fbf1f' : v.glow), x, y, vx: dx * 0.4, vy: dy * 0.4, size: rand(0.06, 0.12) * u, grow: 2.4, alpha: 0.5, max: rand(0.5, 1), drag: 2.4, additive: true, turb: 40 });
          break;
      }
    }
    // the impact on you, every so often
    if (t > this.nextBreathFx) {
      this.nextBreathFx = t + (v.magic === 'shards' ? 160 : 260);
      if (v.magic === 'shards') ctx.sfx('crack', 0.35);
      for (let i = 0; i < Math.round(8 * ctx.intensity); i++) {
        const a = rand(0, TAU);
        const sp = u * rand(0.2, 0.6);
        P.spawn({ sprite: v.magic === 'shards' ? crystalSprite('#efe4ff') : glowSprite(v.glow2), x: T.x, y: T.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(0.015, 0.035) * u, max: rand(0.3, 0.6), drag: 2, gravity: v.magic === 'acid' ? u * 1.5 : 0, additive: v.magic !== 'shards', rot: rand(0, TAU), vrot: rand(-6, 6) });
      }
    }
  }

  /** the full-grown dragon: the 3D one, or a 2D body while it loads (or without WebGL) */
  private renderBig(g: CanvasRenderingContext2D, ctx: FrameContext, stageT: DOMMatrix) {
    const e = this.ascendE(ctx.t);
    if (e < ASCEND.charge - 0.05 || e > ASCEND.end) return;
    const t = ctx.t / 1000;
    const S = this.bigSize(ctx, e);
    const br = this.bigBreath(e);
    // the spine: where its head has been, a moment ago
    const trail: Vec2[] = [];
    for (let i = 0; i < 220; i++) {
      const te = e - i * 0.02;
      trail.push(this.bigHead(ctx, te));
      if (te < ASCEND.charge) break;
    }
    const L = S * 1.05;
    const N = 30;
    // what has not come out yet is still coiled up in the shell
    const spine = spineFromTrail(trail, N, L / N, { x: 0.004, y: 0.012 });
    this.bigFlap += ctx.dt * TAU * (br > 0 ? 1.1 : 1.6);
    const alpha = clamp((e - ASCEND.charge + 0.05) / 0.25) * clamp((ASCEND.end - e) / 0.25);
    const v = this.variant;
    if (this.big?.ready) {
      this.big.update({
        spine,
        S: S * 0.72,
        flap: this.bigFlap,
        breath: br,
        jaw: br > 0.1 ? 0.8 + 0.1 * Math.sin(t * 13) : 0.15 + 0.08 * Math.sin(t * 3),
        t,
        dt: ctx.dt,
        alpha,
        aim: br > 0 ? this.aim(ctx) : null,
      });
    } else {
      g.save();
      g.setTransform(stageT);
      drawSerpentBody(g, spine, {
        width: (q) => S * (q < 0.08 ? 0.035 + q * 0.3 : 0.06 * (1 - q) + 0.005),
        back: css(v.mid),
        backDark: css(v.dark),
        belly: css(v.belly),
        scale: v.glow,
        highlight: v.glow2,
        alpha,
      });
      g.restore();
    }
    // its power washes over you
    if (br > 0) {
      const T = this.aim(ctx);
      const r = ctx.view.unit * (0.4 + 0.12 * Math.sin(t * 20));
      g.save();
      g.setTransform(stageT);
      g.globalCompositeOperation = v.magic === 'void' ? 'source-over' : 'lighter';
      g.globalAlpha = (v.magic === 'void' ? 0.35 : 0.3) * br;
      g.drawImage(glowSprite(v.magic === 'void' ? '#1a0630' : v.glow), T.x - r, T.y - r, r * 2, r * 2);
      // the void darkens the world; the others light it up
      g.globalCompositeOperation = v.magic === 'void' ? 'source-over' : 'lighter';
      g.globalAlpha = (v.magic === 'void' ? 0.22 : 0.07) * br;
      g.fillStyle = v.magic === 'void' ? '#0b0216' : v.glow;
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    }
  }

  private startAction(ctx: FrameContext, a: Action) {
    this.action = a;
    this.actionAt = ctx.t;
    this.sneezed = false;
    this.cast = false;
    this.actionDur = { tilt: 1.2, yawn: 1.7, sneeze: 1.0, hop: 0.7, flap: 0.9, look: 2.2, magic: 1.5 }[a];
    if (a === 'tilt') {
      this.tiltTarget = pick([-0.32, 0.3]);
      ctx.sfx('baby', 0.45);
    } else if (a === 'flap' || a === 'hop') {
      this.flapUntil = ctx.t + this.actionDur * 1000;
      ctx.sfx('flap', 0.5);
    } else if (a === 'yawn') ctx.sfx('baby', 0.3);
  }

  /** its own magic, from its mouth */
  private castMagic(ctx: FrameContext) {
    this.flare = 1;
    ctx.sfx(MAGIC_SFX[this.variant.magic], 0.7);
    burst(ctx, this.variant, this.world(headFrame(this.pose).at({ x: this.pose.yaw * 18, y: 100 })), this.eggH);
  }

  /** a puff of sparkly fire from its nose, toward you */
  private sneeze(ctx: FrameContext) {
    ctx.sfx('sneeze', 0.8);
    const nose = this.world(headFrame(this.pose).at({ x: this.pose.yaw * 20, y: 70 }));
    const n = Math.round(22 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = this.eggH * rand(0.4, 1.4);
      ctx.particles.spawn({
        sprite: i % 2 ? flameSprite(this.variant.glow) : starSprite('#fff4d8'),
        x: nose.x,
        y: nose.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.6 + this.eggH * 0.3,
        size: rand(0.06, 0.13) * this.eggH,
        grow: 1.8,
        max: rand(0.4, 0.8),
        drag: 2.2,
        additive: true,
      });
    }
  }

  /** the tip of a pointing index finger (stage px), if any */
  private finger(ctx: FrameContext): Vec2 | null {
    for (const h of [ctx.hands.left, ctx.hands.right]) {
      if (h && !h.stale && h.features.shape === 'point') return ctx.map(h.lm[LM.INDEX_TIP]);
    }
    return null;
  }

  /** egg space (sprite units, origin = egg centre) → stage px */
  private world(q: Vec2): Vec2 {
    const E = this.eggH;
    const k = E / EGG_H;
    const a = this.ang;
    const x = q.x * k;
    const y = q.y * k - E / 2;
    const o = this.origin();
    return { x: o.x + x * Math.cos(a) - y * Math.sin(a), y: o.y + E / 2 + x * Math.sin(a) + y * Math.cos(a) };
  }

  private origin(): Vec2 {
    const bob = this.held ? 0 : Math.sin(this.pose.t * 1.8 + this.heart * 0.1) * this.eggH * 0.03;
    return { x: this.pos.x, y: this.pos.y + bob };
  }

  // ------------------------------------------------------------ 3D hatchling
  /** egg space → stage px, as the 2D drawing places it (with the flight offset while it leaves) */
  private eggToStage(q: Vec2, angle: number, sc: number, leaving: number): Vec2 {
    let { x, y } = q;
    if (leaving > 0) {
      const r = leaving * 0.3;
      const c = Math.cos(r);
      const s = Math.sin(r);
      [x, y] = [leaving * 260 + x * c - y * s, -easeOutCubic(leaving) * 1400 * leaving + x * s + y * c];
    }
    const E = this.eggH;
    const o = this.origin();
    x *= sc;
    y = y * sc - E / 2;
    return { x: o.x + x * Math.cos(angle) - y * Math.sin(angle), y: o.y + E / 2 + x * Math.sin(angle) + y * Math.cos(angle) };
  }

  private glBox = { x: 0, y: 0, w: 0, h: 0 };

  private poseGL(gl: BabyDragonLink, ctx: FrameContext, egg: EggArt, angle: number, sc: number, leaving: number) {
    const p = this.pose;
    const c = this.eggToStage({ x: 0, y: 0 }, angle, sc, leaving);
    gl.update({
      ...p,
      x: c.x,
      y: c.y,
      angle: angle + leaving * 0.3,
      scale: sc,
      rimL: rimY(egg, -50),
      rimR: rimY(egg, 50),
      front: this.phase === 'leaving' ? 0 : clamp((p.rise - 0.8) / 0.2),
      glowK: 0.35 + 0.5 * this.flare + (this.phase === 'hatching' ? 0.4 * this.flash : 0),
      alpha: 1,
    });
    // the region it can cover on stage
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const q of [
      { x: -300, y: -520 },
      { x: 300, y: -520 },
      { x: -300, y: 240 },
      { x: 300, y: 240 },
    ]) {
      const s = this.eggToStage(q, angle, sc, leaving);
      x0 = Math.min(x0, s.x);
      y0 = Math.min(y0, s.y);
      x1 = Math.max(x1, s.x);
      y1 = Math.max(y1, s.y);
    }
    const v = ctx.view;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    this.glBox = { x: x0, y: y0, w: Math.min(v.w, x1) - x0, h: Math.min(v.h, y1) - y0 };
  }

  /** stamp a 3D render in, at stage coordinates; `clip`: never below the shell (while it climbs out) */
  private stampGL(g: CanvasRenderingContext2D, stageT: DOMMatrix, draw: (x: number, y: number, w: number, h: number) => boolean, clip: boolean) {
    const b = this.glBox;
    if (b.w <= 1 || b.h <= 1) return;
    g.save();
    if (clip) {
      g.beginPath();
      g.rect(-400, -700, 800, 700 + CUT_Y - CY + 60);
      g.clip();
    }
    g.setTransform(stageT);
    draw(b.x, b.y, b.w, b.h);
    g.restore();
  }

  // ------------------------------------------------------------ render
  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active || this.phase === 'idle' || !this.egg) return;
    // the stage transform, for stamping the 3D dragon in at its place in this drawing
    const stageT = g.getTransform();
    const v = this.variant;
    const E = this.eggH;
    const k = E / EGG_H;
    const t = ctx.t;
    const o = this.origin();
    const appear = this.phase === 'appear' ? easeOutCubic((t - this.phaseAt) / (APPEAR_S * 1000)) : 1;
    const leaving = this.phase === 'leaving' ? this.fly : 0;
    const shakeK = ctx.reducedMotion ? 0.3 : 1;
    const shakeA = Math.sin(t / 22) * 0.1 * this.shake * shakeK + (this.phase === 'hatching' && !this.popped ? Math.sin(t / 30) * 0.07 * shakeK : 0);
    const angle = this.ang + shakeA;

    // light from the egg falling on your hands
    g.save();
    g.globalCompositeOperation = 'lighter';
    const warm = this.phase === 'warming' || this.phase === 'appear' ? 0.16 + 0.38 * this.warmth + 0.22 * this.pulse * (0.4 + this.warmth) : this.popped ? 0.22 + this.flash * 0.6 : 0.6;
    g.globalAlpha = clamp(warm * appear * (1 - leaving));
    const R = E * 1.35;
    g.drawImage(glowSprite(v.glow), o.x - R, o.y + E * 0.42 - R * 0.75, R * 2, R * 1.5);
    g.restore();
    // its contact shadow on your palms (fainter when it floats)
    g.save();
    g.globalAlpha = (this.held ? 0.85 : 0.35) * appear * (1 - leaving);
    g.drawImage(aoSprite(), o.x - E * 0.5, o.y + E * (this.held ? 0.4 : 0.55), E, E * 0.22);
    g.restore();

    // its magic: the halo (and, for the Amethyst dragon, the rune circle)
    if (this.popped) {
      const hk = this.phase === 'hatching' ? clamp(((t - this.phaseAt) / 1000 - POP_AT) / 1.5) : 1;
      drawHalo(g, v, this.world({ x: 0, y: 175 }), this.world({ x: 0, y: -130 }), E, t / 1000, hk * (1 - leaving), this.flare);
    }
    g.save();
    g.translate(o.x, o.y + E / 2);
    g.rotate(angle);
    g.translate(0, -E / 2);
    const sc = k * (0.75 + 0.25 * appear);
    g.scale(sc, sc);
    g.globalAlpha = appear;
    const egg = this.egg;
    if (!this.popped) {
      g.drawImage(egg.egg, -CX, -CY);
      // the patterns glow with the heartbeat
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = appear * clamp((0.2 + 0.55 * this.warmth) * (0.55 + 0.45 * this.pulse) + (this.phase === 'hatching' ? 0.4 : 0));
      g.drawImage(egg.glow, -CX, -CY);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = appear;
      if (this.stage > 0) {
        const reveal: [number, number, number] = [0, 1, 2].map((i) => (this.stage > i ? clamp((t - this.stageAt[i]) / 400) : 0)) as [number, number, number];
        const light = this.phase === 'hatching' ? 1 : clamp(0.45 + 0.4 * this.pulse + this.warmth * 0.3);
        g.save();
        g.translate(-CX, -CY);
        drawCracks(g, egg, reveal, v.glow, light);
        g.restore();
        // light inside, showing through the cracks
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = clamp(0.12 * this.stage * (0.5 + this.pulse) + (this.phase === 'hatching' ? 0.5 : 0));
        const r = 140 + this.stage * 50;
        g.drawImage(glowSprite(v.glow), -r, -40 - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over';
      }
    } else if (this.art) {
      const fadeShell = 1 - leaving;
      g.globalAlpha = fadeShell;
      drawShellInside(g, egg);
      g.globalAlpha = 1;
      const gl = this.gl?.ready ? this.gl : null;
      if (gl) this.poseGL(gl, ctx, egg, angle, sc, leaving);
      const ae = this.ascendE(t);
      const away = ae >= ASCEND.charge && ae < ASCEND.end;
      if (away) {
        // the baby is out there, full-grown: only the empty shell stays in your hands
        g.drawImage(egg.cup, -CX, -CY);
      } else if (this.phase === 'leaving') {
        g.globalAlpha = fadeShell;
        g.drawImage(egg.cup, -CX, -CY);
        g.globalAlpha = 1;
        if (gl) this.stampGL(g, stageT, (x, y, w, h) => gl.drawBack(g, x, y, w, h), false);
        else {
          g.save();
          g.translate(leaving * 260, -easeOutCubic(leaving) * 1400 * leaving);
          g.rotate(leaving * 0.3);
          drawDragonBack(g, this.art, this.pose);
          g.restore();
        }
      } else if (gl) {
        this.stampGL(g, stageT, (x, y, w, h) => gl.drawBack(g, x, y, w, h), true);
        g.drawImage(egg.cup, -CX, -CY);
        this.stampGL(g, stageT, (x, y, w, h) => gl.drawFront(g, x, y, w, h), false);
      } else {
        drawDragonBack(g, this.art, this.pose);
        g.drawImage(egg.cup, -CX, -CY);
        drawDragonFront(g, this.art, egg, this.pose);
      }
      // newborn glow from inside the shell
      if (this.phase === 'hatching') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = clamp(this.flash + 0.3);
        g.drawImage(glowSprite(v.glow), -260, -320, 520, 520);
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.restore();

    if (this.phase === 'ascend') this.renderBig(g, ctx, stageT);

    // the cap of the shell, flying off
    if (this.cap) {
      const c = this.cap;
      g.save();
      g.globalAlpha = clamp(1.6 - c.life);
      g.translate(c.x, c.y);
      g.rotate(this.ang + c.rot);
      g.scale(k, k);
      g.drawImage(egg.cap, -CX, -CY);
      g.restore();
    }
    // the burst of light as it hatches
    if (this.flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = this.flash * (ctx.reducedMotion ? 0.35 : 0.9);
      const r = E * 2.4;
      g.drawImage(glowSprite(v.glow), o.x - r, o.y - E * 0.3 - r, r * 2, r * 2);
      g.globalAlpha = this.flash * (ctx.reducedMotion ? 0.06 : 0.22);
      g.fillStyle = css(mix([255, 245, 235], [255, 255, 255], 0.5));
      g.fillRect(0, 0, ctx.view.w, ctx.view.h);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const focus = this.phase !== 'idle' ? { x: this.pos.x, y: this.pos.y, r: this.eggH * 0.9 } : null;
    const name = this.variant.name;
    switch (this.phase) {
      case 'appear':
        return { text: 'A dragon egg! Hold it gently…', progress: 0, step: 1, focus };
      case 'warming':
        return this.held
          ? { text: `Keep it warm in your hands… ${this.stage ? 'it’s cracking!' : 'feel its heartbeat'}`, progress: this.warmth, step: 1, focus }
          : { text: 'The egg is floating! Hold your hands under it again to keep it warm', progress: this.warmth, step: 1, focus };
      case 'hatching':
        return { text: 'It’s hatching!', progress: null, step: 2, focus };
      case 'alive':
        return { text: `✦ A baby ${name}, magic of ${this.variant.power} · move gently · point a finger at its nose: boop it and see what it becomes · two fists: say goodbye`, progress: null, step: 3, done: true, focus };
      case 'ascend':
        return { text: `✦ The ${name}, full-grown · ${this.variant.power}`, progress: null, step: 3, done: true };
      case 'leaving':
        return { text: 'Farewell, little dragon.', progress: null, step: 3 };
      default: {
        if (!ctx.hands.left || !ctx.hands.right) return { text: 'Show both hands to the camera', progress: null, step: 0 };
        const ch = handsCupped(ctx.hands.left, ctx.hands.right);
        return { text: ch.ok ? 'Hold still…' : ch.hint, progress: null, step: 0 };
      }
    }
  }
}

function freshPose(): DragonPose {
  return { t: 0, rise: 0, wing: 0, flap: 0, tilt: 0, yaw: 0, nod: 0, blink: 0, gaze: { x: 0, y: 0 }, pupil: 0.4, mouth: 0, breathe: 0, tailSway: 0, hop: 0 };
}

/** a broken piece of shell */
function shardSprite(v: DragonVariant) {
  return cachedSprite(`egg-shard:${v.id}`, 32, (g, s) => {
    g.beginPath();
    g.moveTo(s * 0.1, s * 0.35);
    g.lineTo(s * 0.45, s * 0.08);
    g.lineTo(s * 0.62, s * 0.3);
    g.lineTo(s * 0.92, s * 0.42);
    g.lineTo(s * 0.7, s * 0.88);
    g.lineTo(s * 0.3, s * 0.75);
    g.closePath();
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, css(v.light));
    gr.addColorStop(0.5, css(v.mid));
    gr.addColorStop(1, css(v.dark));
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = css(mix(v.belly, [255, 255, 255], 0.4));
    g.lineWidth = 1.5;
    g.stroke();
  });
}
