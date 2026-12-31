/**
 * THE ETERNAL AWAKENING: the Grand Finale with all five guardians.
 *
 * The magician stays in the centre of the picture, full size (the show moves their
 * cut-out to the middle of the stage and keeps it there), and the guardians gather
 * round them, one after another, then show their power together:
 *
 *   0       both hands raised: the room gives way to the Eternal Realm (FinaleKingdom)
 *   1.6     KAELUM     the sky darkens, thunder, a strike on the crag: it howls
 *   4.6     NIVARA     a frozen portal on the right: it walks out, frost under its paws
 *   7.6     AURELIA    golden roots over the ground: she walks out of the trees
 *   10.6    NERATHYS   water turns in a great ring: the dragon rises out of it and weaves
 *                      round and over the magician (never across their face)
 *   13.2    PYRATHOS   a ring of flame opens above: the phoenix is born out of it,
 *                      spreads its wings and flies round above the magician
 *   17.4    all five: golden fire from the phoenix, a water spiral round the magician,
 *           flowers, a frost wave, a lightning burst
 *   21.2    ENCHANTÉ, low on the screen (never over the magician)
 *   24.6    the guardians say goodbye and fade; the room comes back
 *
 * Each guardian says one line, in its own voice, as it arrives (the voice switch in
 * Settings turns them into captions). PYRATHOS and NERATHYS are the very same 3D
 * birds and dragons as in Element Magic (PhoenixGL with the Hat's fire palette,
 * DragonGL in NERATHYS's sapphire), drawn over the realm on the WebGL layer.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, smoothstep, type Vec2 } from '../../core/math';
import { emberSprite, flameTongue, frostFlake } from '../../effects/elementFx';
import { glowSprite, starSprite, waterBeadSprite, petalSprite, PETAL_COLORS } from '../../effects/sprites';
import { GuardianVoice, type GuardianId } from '../../audio/GuardianVoice';
import { PhoenixLink, preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
import { DragonLink, preloadDragonGL } from '../../gl/dragon/dragonLink';
import { ENDING, FINALE, POWER_AFTER } from '../../world/kingdoms/finale/finaleTimeline';
import type { KingdomFrame } from '../../world/worldHost';
import { spineFromTrail } from '../awakening/serpent';
import type { FrameContext } from '../types';

const TAU = Math.PI * 2;
const ARRIVALS: { id: GuardianId; at: number; name: string; color: string }[] = [
  { id: 'kaelum', at: FINALE.kaelum, name: 'KAELUM', color: '#a9b8ff' },
  { id: 'nivara', at: FINALE.nivara, name: 'NIVARA', color: '#bfe8ff' },
  { id: 'aurelia', at: FINALE.aurelia, name: 'AURELIA', color: '#ffd77a' },
  { id: 'nerathys', at: FINALE.nerathys, name: 'NERATHYS', color: '#7fe0ff' },
  { id: 'pyrathos', at: FINALE.pyrathos, name: 'PYRATHOS', color: '#ffb35a' },
];
/** a guardian speaks this long after it arrives */
const SPEAK_AFTER = 1.3;
/** PYRATHOS's size (of the stage unit) and NERATHYS's length */
const PHOENIX_SIZE = 0.17;
const DRAGON_SIZE = 0.8;
/** ... or at most this much later (else the line is skipped) */
const MAX_LATE = 2.6;

/**
 * How the show has moved your picture for the finale: the stage x `from` (your middle)
 * now stands at `to`, and you are scaled by `scale` about the bottom of the stage.
 */
export interface Placement {
  from: number;
  to: number;
  scale: number;
}
export const NO_PLACEMENT: Placement = { from: 0, to: 0, scale: 1 };

/** the magician's face on the stage (x0 … x1 across, y0 = just above the head) */
export interface FaceBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * A flying guardian (centre `p`; it reaches `halfW` to each side and `down` below) kept
 * off the face: over the face's column it flies no lower than just above the head. The
 * limit fades out smoothly to the sides over `soft` × halfW (wide for a guardian sweeping
 * past, so it rises in a smooth swoop; narrow for one hovering just beside the head).
 */
export function clearOfFace(f: FaceBox, p: Vec2, halfW: number, down: number, soft = 0.3): Vec2 {
  const hw = (f.x1 - f.x0) / 2;
  const out = smoothstep(hw + halfW * 0.85, hw + halfW * (0.85 + soft), Math.abs(p.x - (f.x0 + f.x1) / 2));
  return { x: p.x, y: lerp(Math.min(p.y, f.y0 - down), p.y, out) };
}

/** where the magician is on the stage (after the show has centred them) */
export interface Performer {
  x: number;
  /** top of their head, and their shoulders (stage px) */
  top: number;
  shoulders: number;
  /** half their width at the shoulders */
  half: number;
}

export class EternalAwakening {
  /** ms (show clock) the finale began, or null */
  t0: number | null = null;
  readonly voice = new GuardianVoice();
  /** how much of the picture the realm fills (set by the show from the compositor) */
  kingdomK = 0;
  private phoenix: PhoenixLink | null = null;
  private dragon: DragonLink | null = null;
  private trail: Vec2[] = [];
  private phoenixPos: Vec2 = { x: 0, y: 0 };
  private phoenixHeading = -Math.PI / 2;
  private phoenixMoved = false;
  private lastS = -1;
  private flash = 0;
  private me: Performer = { x: 0, top: 0, shoulders: 0, half: 0 };
  /** guardians waiting for a gap to say their line */
  private toSay: GuardianId[] = [];

  get running() {
    return this.t0 !== null;
  }

  /** seconds since it began (-1 when not running) */
  seconds(ctx: FrameContext) {
    return this.t0 === null ? -1 : (ctx.t - this.t0) / 1000;
  }

  /** the realm and the two flying guardians start loading (when the Grand Finale is chosen) */
  preload() {
    preloadPhoenixGL();
    preloadDragonGL();
    for (const a of ARRIVALS) this.voice.prefetch(a.id);
  }

  start(ctx: FrameContext) {
    this.t0 = ctx.t;
    this.lastS = -1;
    this.toSay = [];
    this.phoenixExit = null;
    this.dragonExit = null;
    this.logoAt = null;
    this.trail = [];
    this.phoenixMoved = false;
    this.flash = 0;
    ctx.sfx('finale');
    ctx.sfx('awaken', 0.7);
    ctx.fairy({ kind: 'magic', key: 'finale:gather' });
    // the two flying guardians are made now, unseen until they come: their shaders link
    // beside the show (made as each arrived, its first frame waited a fifth of a second)
    this.dragon ??= new DragonLink('sapphire');
    this.phoenix ??= new PhoenixLink('fire', { twoEyes: true });
  }

  stop() {
    this.t0 = null;
    this.phoenix?.dispose();
    this.phoenix = null;
    this.dragon?.dispose();
    this.dragon = null;
    this.voice.stop();
  }

  /** the realm's frame for the 3D renderer */
  kingdomFrame(ctx: FrameContext): KingdomFrame | null {
    const s = this.seconds(ctx);
    if (s < 0) return null;
    const k = clamp(s / FINALE.realmIn) * (1 - clamp((s - (FINALE.end - ENDING.realmOut)) / ENDING.realmOut));
    const body = ctx.head?.body;
    const v = ctx.view;
    let subject: KingdomFrame['subject'] = null;
    if (body && body.h > 0) {
      const head = ctx.head!.center;
      subject = { h: clamp((body.h * v.scale) / v.h), lean: clamp(((head.x - (body.x + body.w / 2)) / Math.max(1, body.w)) * 2, -1, 1) };
    }
    return { id: 'finale', k, phase: 'flight', pt: s, palm: null, subject };
  }

  /** where the magician is, once the show has centred (and maybe scaled) their picture */
  private performer(ctx: FrameContext, pl: Placement): Performer {
    const v = ctx.view;
    const body = ctx.head?.body;
    if (body && body.w > 0) {
      const a = ctx.map({ x: body.x, y: body.y });
      const b = ctx.map({ x: body.x + body.w, y: body.y + body.h });
      const cx = (a.x + b.x) / 2;
      const head = ctx.head!;
      const hc = ctx.map(head.center);
      const top = Math.min(a.y, b.y, hc.y - v.unit * 0.12);
      const X = (x: number) => pl.to + (x - pl.from) * pl.scale;
      const Y = (y: number) => v.h + (y - v.h) * pl.scale;
      const shoulders = Math.max(top + v.unit * 0.2, hc.y + v.unit * 0.12);
      return { x: X(cx), top: Y(top), shoulders: Y(shoulders), half: (Math.abs(b.x - a.x) / 2) * pl.scale };
    }
    // no body found: a person of usual size standing in the middle
    return { x: v.w / 2, top: v.h * 0.16, shoulders: v.h * 0.48, half: v.w * 0.16 };
  }

  update(ctx: FrameContext, pl: Placement) {
    const s = this.seconds(ctx);
    if (s < 0) return;
    if (s > FINALE.end) {
      this.stop();
      return;
    }
    const me = (this.me = this.performer(ctx, pl));
    const crossed = (at: number) => this.lastS < at && s >= at;
    const v = ctx.view;
    const k = ctx.intensity;
    this.flash *= Math.exp(-ctx.dt * 6);

    // each guardian speaks once it has arrived and the floor is free (never over Pip or
    // another guardian); a line that cannot find a gap before the next one is due is dropped
    for (const a of ARRIVALS) if (crossed(a.at + SPEAK_AFTER)) this.toSay.push(a.id);
    while (this.toSay.length) {
      const id = this.toSay[0];
      const due = ARRIVALS.find((a) => a.id === id)!.at + SPEAK_AFTER;
      if (s > due + MAX_LATE || s > FINALE.farewell) this.toSay.shift();
      else if (this.voice.free) {
        this.voice.say(this.toSay.shift()!, 'finale');
        break;
      } else break;
    }
    // ---- KAELUM: thunder, and the strike as it comes
    if (crossed(FINALE.kaelum - 0.4)) ctx.sfx('zap', 0.6);
    if (crossed(FINALE.kaelum)) {
      ctx.sfx('zap', 1);
      ctx.sfx('awaken', 0.6);
      this.flash = ctx.reducedMotion ? 0.3 : 0.8;
    }
    // (each guardian answers in its own voice as its power comes: the wolf howls, the
    // leopard yowls, the stag roars; the dragon and the phoenix already have theirs)
    if (crossed(FINALE.kaelum + POWER_AFTER.kaelum)) {
      ctx.sfx('zap', 0.9);
      ctx.sfx('howl', 0.7);
      this.flash = ctx.reducedMotion ? 0.25 : 0.6;
    }
    // ---- NIVARA: a frozen portal, then the frost wave
    if (crossed(FINALE.nivara)) ctx.sfx('portal', 0.7);
    if (crossed(FINALE.nivara + POWER_AFTER.nivara)) {
      ctx.sfx('element', 0.7);
      ctx.sfx('leopard', 0.8);
      for (let i = 0; i < Math.round(40 * k + 12); i++) {
        const a = rand(-Math.PI, 0);
        ctx.particles.spawn({ sprite: frostFlake(), x: v.w * 0.8, y: v.h * 0.7, vx: Math.cos(a) * rand(150, 450), vy: Math.sin(a) * rand(80, 260), size: rand(6, 14), max: rand(1.2, 2.2), drag: 1.2, vrot: rand(-2, 2), twinkle: 6 });
      }
    }
    // ---- AURELIA: roots of light, then her antlers blaze
    if (crossed(FINALE.aurelia - 1)) ctx.sfx('bloom', 0.7);
    if (crossed(FINALE.aurelia + POWER_AFTER.aurelia)) {
      ctx.sfx('chime', 0.8);
      ctx.sfx('stag', 0.6);
    }
    if (s > FINALE.aurelia && s < FINALE.farewell && Math.random() < 0.35 * k) {
      // golden pollen and leaves drifting off her side of the stage
      ctx.particles.spawn({ sprite: glowSprite('#ffd77a'), x: rand(0, v.w * 0.3), y: rand(v.h * 0.35, v.h * 0.85), vx: rand(-10, 20), vy: rand(-30, -8), size: rand(4, 8), max: rand(2, 3.5), turb: 20, alpha: 0.8 });
    }
    // ---- NERATHYS: the ring of water, then the dragon
    if (crossed(FINALE.nerathys - 1.2)) ctx.sfx('vortex', 0.8);
    if (crossed(FINALE.nerathys)) ctx.sfx('dragon', 0.8);
    if (crossed(FINALE.nerathys + POWER_AFTER.nerathys)) ctx.sfx('dragon', 1);
    if (s > FINALE.nerathys - 1.6) {
      this.dragon ??= new DragonLink('sapphire');
      this.dragonStep(ctx, s);
    }
    // ---- PYRATHOS: the ring of flame, the birth, the cry
    if (crossed(FINALE.pyrathos - 1.0)) ctx.sfx('portal', 0.8);
    if (crossed(FINALE.pyrathos)) {
      ctx.sfx('phoenix', 1);
      ctx.sfx('whoosh', 0.8);
      const P = this.portal(ctx);
      for (let i = 0; i < Math.round(30 * k + 12); i++) {
        const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
        const sp = rand(160, 460);
        ctx.particles.spawn({ sprite: emberSprite(), x: P.x + rand(-1, 1) * v.unit * 0.05, y: P.y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, size: rand(4, 9), max: rand(0.8, 1.5), drag: 1.1, gravity: 160, twinkle: 8 });
      }
    }
    if (crossed(FINALE.pyrathos + POWER_AFTER.pyrathos)) ctx.sfx('phoenix', 1.3);
    if (s > FINALE.pyrathos - 1.4) {
      this.phoenix ??= new PhoenixLink('fire', { twoEyes: true });
      this.phoenixStep(ctx, s);
    }
    // ---- all five as one
    if (crossed(FINALE.unite)) {
      ctx.sfx('burst', 1);
      ctx.sfx('zap', 0.8);
      ctx.sfx('dragon', 0.9);
      ctx.sfx('phoenix', 1.1);
      this.flash = ctx.reducedMotion ? 0.3 : 0.7;
    }
    if (s > FINALE.unite && s < FINALE.unite + 3.2) this.uniteFx(ctx, s - FINALE.unite);
    // ---- the title, and goodbye
    if (crossed(FINALE.logo)) {
      this.logoAt = this.logoY(ctx);
      ctx.sfx('tiara');
      ctx.sfx('burst', 0.7);
      for (let i = 0; i < 120 * k; i++) {
        const a = rand(0, TAU);
        const sp = rand(80, 600);
        ctx.particles.spawn({ sprite: starSprite(['#f3c969', '#ffffff', '#ffb3d1', '#c8a8ff'][i % 4]), x: v.w / 2, y: this.logoY(ctx), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5, drag: 1.4, size: rand(5, 14), max: rand(1.4, 3), twinkle: 10 });
      }
    }
    if (crossed(FINALE.farewell)) ctx.fairy({ kind: 'magic', key: 'finale:bow' });
    if (s > FINALE.logo && s < FINALE.end - 1 && Math.random() < 0.4 * k) {
      const [b, tp] = PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)];
      // petals fall at the sides, not over the magician's face
      const side = Math.random() < 0.5 ? rand(0, me.x - me.half * 1.2) : rand(me.x + me.half * 1.2, v.w);
      ctx.particles.spawn({ sprite: petalSprite(b, tp), additive: false, x: side, y: -20, vy: rand(40, 110), gravity: 30, turb: 70, flutter: 0.85, size: rand(10, 18), max: 5, vrot: rand(-3, 3) });
    }
    this.lastS = s;
  }

  /** the ring of flame PYRATHOS is born from: high, just beside the magician's head */
  private portal(ctx: FrameContext): Vec2 {
    const v = ctx.view;
    const f = this.faceBox(ctx);
    const S0 = v.unit * PHOENIX_SIZE;
    // (far enough out that its spread wings and hanging tail are clear of the face)
    return { x: Math.min(v.w - S0 * 1.4, f.x1 + S0 * 1.55), y: clamp(this.me.top - S0 * 0.2, v.h * 0.12, v.h * 0.3) };
  }

  /** the magician's face (and the top of their head): nothing flies across it */
  private faceBox(ctx: FrameContext): FaceBox {
    const v = ctx.view;
    const me = this.me;
    const hw = Math.max(me.half * 0.5, v.unit * 0.16);
    return { x0: me.x - hw, x1: me.x + hw, y0: me.top - v.unit * 0.04, y1: me.shoulders + v.unit * 0.04 };
  }

  /** (see clearOfFace) */
  private keepClear(ctx: FrameContext, p: Vec2, halfW: number, down: number, soft?: number): Vec2 {
    return clearOfFace(this.faceBox(ctx), p, halfW, down, soft);
  }


  /** the band of sky the flying guardians keep to: above the magician's head */
  private skyY(ctx: FrameContext, size: number) {
    const v = ctx.view;
    return Math.max(v.h * 0.06 + size * 0.25, Math.min(v.h * 0.22, this.me.top - size * 0.55));
  }

  private phoenixStep(ctx: FrameContext, s: number) {
    const v = ctx.view;
    const e = s - FINALE.pyrathos;
    const S0 = v.unit * PHOENIX_SIZE;
    const P = this.portal(ctx);
    const top = this.skyY(ctx, S0);
    let p: Vec2;
    let display = 1;
    let size = S0;
    const ue = s - FINALE.unite;
    if (e < 0) {
      p = P;
      size = 0;
    } else if (e < 2.4) {
      // born out of the ring, rising, wings unfolding wide
      const q = easeOutCubic(clamp(e / 2.4));
      p = { x: P.x, y: lerp(P.y + v.unit * 0.05, top, q) };
      size = S0 * lerp(0.5, 1, q);
    } else if (ue < 0 || ue > 3) {
      // round and round above the magician: wide sweeps out to the sides, high in the
      // middle (never down across their face), nearer and farther
      const a = (s - FINALE.pyrathos - 2.4) * 0.55;
      const edge = easeInOutCubic(clamp((e - 2.4) / 1.4));
      const sx = Math.sin(a);
      const x = this.me.x + sx * v.w * 0.36;
      const y = top + Math.abs(sx) ** 1.5 * Math.min(v.h * 0.16, Math.max(0, this.me.shoulders - top - S0 * 0.6)) + Math.sin(a * 2.1) * v.h * 0.015;
      const depth = 0.5 + 0.5 * Math.cos(a);
      p = { x: lerp(P.x, x, edge), y: lerp(top, y, edge) };
      display = 1 - edge;
      size = S0 * lerp(1, lerp(0.72, 1.12, depth), edge);
    } else {
      // all five as one: it hangs high beside the magician, wings spread, pouring golden
      // fire out over their head
      const q = easeInOutCubic(clamp(ue / 0.6)) * (1 - easeInOutCubic(clamp((ue - 2.4) / 0.6)));
      p = { x: lerp(this.phoenixPos.x, P.x, q), y: lerp(this.phoenixPos.y, top, q) };
      display = q;
      size = S0 * 1.1;
    }
    // goodbye: up and away to the side it is on (the sky above you is left for the title)
    const leave = easeInOutCubic(clamp((s - FINALE.farewell - 0.4) / 2.6));
    if (leave > 0) {
      this.phoenixExit ??= p.x < this.me.x ? -1 : 1;
      p = { x: lerp(p.x, this.phoenixExit < 0 ? -v.w * 0.3 : v.w * 1.3, leave), y: lerp(p.y, -v.h * 0.25, leave) };
      display *= 1 - clamp(leave * 3);
    }
    // (its wings, and its long tail when it hangs facing you, never cross your face)
    p = this.keepClear(ctx, p, size * 1.3, lerp(size * 0.8, size * 1.9, display), lerp(0.8, 0.3, display));
    const dx = p.x - this.phoenixPos.x;
    const dy = p.y - this.phoenixPos.y;
    if (this.phoenixMoved && Math.hypot(dx, dy) > 0.6) this.phoenixHeading = Math.atan2(dy, dx);
    this.phoenixPos = p;
    this.phoenixMoved = true;
    this.phoenixSize = size;
    this.phoenixAlpha = clamp(e / 0.4) * (1 - clamp((leave - 0.8) / 0.2));
    if (this.phoenix?.ready && e > 0) {
      this.phoenix.update({ x: p.x, y: p.y, heading: this.phoenixHeading, size, e: e + 0.4, t: ctx.t / 1000, dt: ctx.dt, alpha: this.phoenixAlpha, display });
    }
    // embers off its wings and tail, more as it flies
    if (this.phoenixAlpha > 0.1 && Math.random() < 0.8 * ctx.intensity) {
      const side = Math.random() < 0.5 ? -1 : 1;
      ctx.particles.spawn({ sprite: emberSprite(), x: p.x + side * size * rand(0.4, 1.0), y: p.y + rand(-0.2, 0.4) * size, vx: -dx * 1.5 + rand(-40, 40), vy: rand(-60, 20), size: rand(3, 7), max: rand(0.7, 1.4), turb: 30, twinkle: 8 });
    }
  }
  private phoenixSize = 0;
  /** the side each flyer leaves by (-1 left, 1 right), chosen as it starts to go */
  private phoenixExit: number | null = null;
  private dragonExit: number | null = null;
  /** where the title stands (fixed when it appears, so it does not drift as you move back) */
  private logoAt: number | null = null;
  private phoenixAlpha = 0;
  private dragonAlpha = 0;
  private dragonHead: Vec2 = { x: 0, y: 0 };

  /** NERATHYS's path: out of its ring of water, then weaving round and over the magician */
  private dragonPath(ctx: FrameContext, s: number): Vec2 {
    const v = ctx.view;
    const e = s - FINALE.nerathys;
    const V = this.vortex(ctx);
    const S = v.unit * DRAGON_SIZE;
    const top = this.skyY(ctx, S * 0.35);
    if (e < 2.2) {
      // rising out of the centre of the ring
      const q = easeOutCubic(clamp(e / 2.2));
      return { x: V.x + Math.sin(q * Math.PI) * v.unit * 0.05, y: lerp(V.y + v.unit * 0.1, V.y - v.unit * 0.12, q) };
    }
    // round the magician: across the sky above their head and down past their shoulders
    // at the sides, like a dragon circling them (it never crosses their face)
    const a = (e - 2.2) * 0.42 + Math.PI * 1.5;
    const ease = easeInOutCubic(clamp((e - 2.2) / 1.2));
    const sx = Math.sin(a);
    // (at the sides it comes down to about the magician's ear, above the guardians on the ground)
    const low = Math.min(v.h * 0.42, this.me.top + (this.me.shoulders - this.me.top) * 0.55);
    const x = this.me.x + sx * Math.max(this.me.half * 1.6, v.w * 0.3);
    const y = top + (low - top) * Math.abs(sx) ** 2.2 + Math.sin(a * 2) * v.h * 0.02;
    const from = { x: V.x, y: V.y - v.unit * 0.12 };
    return { x: lerp(from.x, x, ease), y: lerp(from.y, y, ease) };
  }

  /** where NERATHYS's ring of water turns: high in the far left (clear of AURELIA) */
  private vortex(ctx: FrameContext): Vec2 {
    const v = ctx.view;
    return { x: Math.min(this.me.x - this.me.half - v.unit * 0.3, v.w * 0.13), y: v.h * 0.22 };
  }

  private dragonStep(ctx: FrameContext, s: number) {
    const v = ctx.view;
    const e = s - FINALE.nerathys;
    if (e < 0) return;
    // (its head, and so the body that follows it, keeps clear of your face)
    let p = this.keepClear(ctx, this.dragonPath(ctx, s), v.unit * DRAGON_SIZE * 0.12, v.unit * DRAGON_SIZE * 0.1, 1.5);
    // goodbye: off to the side it is on (the sky above you is left for the title)
    const leave = easeInOutCubic(clamp((s - FINALE.farewell) / 2.6));
    if (leave > 0) {
      this.dragonExit ??= p.x < this.me.x ? -1 : 1;
      p = { x: lerp(p.x, this.dragonExit < 0 ? -v.w * 0.35 : v.w * 1.35, leave), y: lerp(p.y, p.y - v.h * 0.12, leave) };
    }
    this.dragonHead = p;
    this.dragonAlpha = clamp(e / 0.4) * (1 - clamp((leave - 0.8) / 0.2));
    if (!this.trail.length || Math.hypot(p.x - this.trail[0].x, p.y - this.trail[0].y) > 1) this.trail.unshift(p);
    if (this.trail.length > 700) this.trail.pop();
    if (!this.dragon?.ready) return;
    // nearer as it passes in front at the bottom of its swing, farther across the top
    const sway = Math.sin((e - 2.2) * 0.42 + Math.PI * 1.5);
    const S = v.unit * DRAGON_SIZE * lerp(0.82, 1.0, Math.abs(sway)) * clamp(0.5 + e / 2);
    const seg = (S * 1.15) / 34;
    const spine = spineFromTrail(this.trail, 34, seg, { x: 0, y: 1 });
    const power = clamp((e - POWER_AFTER.nerathys) / 0.3) * (1 - clamp((e - POWER_AFTER.nerathys - 1.4) / 0.4));
    const ue = s - FINALE.unite;
    const roar = clamp(ue / 0.3) * (1 - clamp((ue - 2.6) / 0.5));
    const jaw = Math.max(power, roar);
    this.dragon.update({
      spine,
      S: S * 0.8,
      flap: 0,
      breath: roar > 0 ? roar * 0.9 : 0,
      jaw,
      t: ctx.t / 1000,
      dt: ctx.dt,
      alpha: this.dragonAlpha,
      // (its stream of water goes up and out over the realm, away from the magician)
      aim: roar > 0 ? { x: p.x < this.me.x ? 0 : v.w, y: v.h * 0.05 } : null,
      face: clamp(e / 1.4) * 0.7,
      show: 0.2,
    });
  }

  /** all five as one: golden fire across the sky, a spiral of water round the magician */
  private uniteFx(ctx: FrameContext, ue: number) {
    const v = ctx.view;
    const k = ctx.intensity;
    const me = this.me;
    // PYRATHOS's golden fire: a sweeping stream from above, out over both sides
    if (ue > 0.5 && ue < 2.6) {
      const n = Math.round(5 * k + 2);
      const sweep = Math.sin((ue - 0.5) * 3.2);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + sweep * 1.25 + rand(-0.12, 0.12);
        const dir = { x: Math.cos(a + Math.PI), y: -Math.sin(a + Math.PI) * 0.25 };
        const sp = rand(420, 760);
        ctx.particles.spawn({ sprite: flameTongue(i % 2 ? 2 : 1), x: this.phoenixPos.x, y: this.phoenixPos.y - this.phoenixSize * 0.3, vx: dir.x * sp * Math.sign(sweep || 1), vy: dir.y * sp - 60, size: v.unit * rand(0.035, 0.06), grow: 1.4, max: rand(0.6, 0.9), drag: 1.3, rot: a, vrot: 0 });
      }
    }
    // NERATHYS's water: beads spiralling out round the magician (outside their outline)
    if (ue < 2.8) {
      const n = Math.round(6 * k + 2);
      for (let i = 0; i < n; i++) {
        const a = ue * 5 + (i / n) * TAU;
        const r = Math.max(me.half * 1.35, v.unit * 0.3) + ue * v.unit * 0.12;
        const cy = (me.top + me.shoulders) / 2 + v.unit * 0.18;
        const x = me.x + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * 0.75;
        ctx.particles.spawn({ sprite: waterBeadSprite(), x, y, vx: -Math.sin(a) * 260 + Math.cos(a) * 60, vy: Math.cos(a) * 190, size: rand(5, 11), max: rand(0.7, 1.2), drag: 0.8, gravity: 60 });
      }
    }
    // KAELUM's sparks along the top, NIVARA's frost low on the right, AURELIA's petals on the left
    if (Math.random() < 0.6 * k) ctx.particles.spawn({ sprite: starSprite('#bcd0ff'), x: rand(v.w * 0.55, v.w), y: rand(0, v.h * 0.25), vx: rand(-200, 200), vy: rand(-80, 80), size: rand(4, 9), max: 0.5, twinkle: 20 });
    if (Math.random() < 0.6 * k) ctx.particles.spawn({ sprite: frostFlake(), x: rand(v.w * 0.65, v.w), y: rand(v.h * 0.55, v.h), vx: rand(-120, -20), vy: rand(-60, 20), size: rand(6, 12), max: rand(1, 2), drag: 0.6, vrot: rand(-2, 2) });
    if (Math.random() < 0.6 * k) {
      const [b, tp] = PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)];
      ctx.particles.spawn({ sprite: petalSprite(b, tp), additive: false, x: rand(0, v.w * 0.3), y: rand(v.h * 0.4, v.h), vx: rand(20, 140), vy: rand(-120, -20), turb: 60, flutter: 0.8, size: rand(10, 16), max: rand(1.5, 2.5), vrot: rand(-3, 3) });
    }
  }

  /** portals and auras behind the magician */
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const s = this.seconds(ctx);
    if (s < 0) return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // NIVARA's frozen portal: a ring of frost standing on the right
    const ni = clamp((s - FINALE.nivara + 0.6) / 0.6) * (1 - clamp((s - FINALE.nivara - 2.6) / 1.0));
    if (ni > 0) {
      const c = { x: v.w * 0.9, y: v.h * 0.66 };
      const r = v.unit * 0.22 * easeOutCubic(clamp((s - FINALE.nivara + 0.6) / 0.8));
      g.globalAlpha = ni * 0.55;
      g.drawImage(glowSprite('#9fd8ff'), c.x - r * 1.6, c.y - r * 1.9, r * 3.2, r * 3.8);
      g.globalAlpha = ni;
      g.strokeStyle = 'rgba(190,235,255,0.9)';
      g.lineWidth = Math.max(2, v.unit * 0.006);
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.ellipse(c.x, c.y, r * (0.8 + i * 0.12), r * (1.2 + i * 0.16), 0, t * (0.6 + i * 0.3), t * (0.6 + i * 0.3) + TAU * 0.8);
        g.stroke();
      }
    }
    // NERATHYS's ring of water: spinning arcs of blue round a bright centre
    const wi = clamp((s - FINALE.nerathys + 1.6) / 0.8) * (1 - clamp((s - FINALE.nerathys - 2.6) / 1.4));
    if (wi > 0) {
      const c = this.vortex(ctx);
      const r = v.unit * 0.26 * easeOutCubic(clamp((s - FINALE.nerathys + 1.6) / 1.2));
      g.globalAlpha = wi * 0.6;
      g.drawImage(glowSprite('#3fa8ff'), c.x - r * 1.5, c.y - r * 0.9, r * 3, r * 1.8);
      for (let i = 0; i < 6; i++) {
        const rr = r * (0.35 + i * 0.13);
        g.globalAlpha = wi * (0.75 - i * 0.08);
        g.strokeStyle = i % 2 ? 'rgba(120,220,255,0.9)' : 'rgba(40,140,255,0.9)';
        g.lineWidth = Math.max(2, v.unit * (0.01 - i * 0.001));
        const a0 = -t * (2.6 - i * 0.25) + i;
        g.beginPath();
        g.ellipse(c.x, c.y, rr, rr * 0.42, 0, a0, a0 + TAU * 0.6);
        g.stroke();
      }
    }
    // PYRATHOS's ring of flame above the magician's head
    const fi = clamp((s - FINALE.pyrathos + 1.0) / 0.6) * (1 - clamp((s - FINALE.pyrathos - 2.6) / 1.2));
    if (fi > 0) {
      const c = this.portal(ctx);
      const r = v.unit * 0.17 * easeOutCubic(clamp((s - FINALE.pyrathos + 1.0) / 0.8));
      g.globalAlpha = fi * 0.6;
      g.drawImage(glowSprite('#ff7a22'), c.x - r * 1.8, c.y - r * 1.2, r * 3.6, r * 2.4);
      g.globalAlpha = fi;
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + t * 1.6;
        const fx = c.x + Math.cos(a) * r;
        const fy = c.y + Math.sin(a) * r * 0.45;
        const sz = v.unit * (0.035 + 0.012 * Math.sin(t * 9 + i * 2.3));
        g.save();
        g.translate(fx, fy);
        g.rotate(a + Math.PI / 2);
        g.drawImage(flameTongue(i % 3 === 0 ? 2 : 1), -sz / 2, -sz, sz, sz * 1.6);
        g.restore();
      }
    }
    // PYRATHOS's warm aura behind it in the sky
    if (this.phoenixAlpha > 0.02) {
      const S = this.phoenixSize;
      g.globalAlpha = this.phoenixAlpha * (0.3 + 0.08 * Math.sin(t * 2.3)) * (ctx.reducedMotion ? 0.7 : 1);
      g.drawImage(glowSprite('#ff6a1a'), this.phoenixPos.x - S * 1.5, this.phoenixPos.y - S * 1.35, S * 3, S * 2.7);
    }
    if (this.dragonAlpha > 0.02) {
      const S = v.unit * 0.5;
      g.globalAlpha = this.dragonAlpha * 0.22;
      g.drawImage(glowSprite('#7fe0ff'), this.dragonHead.x - S * 0.5, this.dragonHead.y - S * 0.45, S, S * 0.9);
    }
    // the ring the magician stands in, reaching up round them as all five unite
    const ue = s - FINALE.unite;
    if (ue > 0 && ue < 3) {
      const me = this.me;
      const a = Math.sin((ue / 3) * Math.PI);
      g.globalAlpha = a * 0.45;
      const R = Math.max(me.half * 2.2, v.unit * 0.5);
      g.drawImage(glowSprite('#fff1c4'), me.x - R, me.top - R * 0.2, R * 2, R * 2.2);
    }
    g.restore();
  }

  /** the flash, the guardians' words and the title, in front */
  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const s = this.seconds(ctx);
    if (s < 0) return;
    const v = ctx.view;
    if (this.flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(170,185,255,${this.flash * 0.25})`;
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
    // who has come (a name card as each arrives, at the side it stands on)
    for (const a of ARRIVALS) {
      const e = s - a.at - 0.4;
      const al = clamp(e / 0.5) * (1 - clamp((e - 2.6) / 0.6));
      if (al <= 0) continue;
      const x = a.id === 'aurelia' ? v.w * 0.17 : a.id === 'nerathys' ? v.w * 0.3 : a.id === 'pyrathos' ? v.w / 2 : v.w * 0.83;
      const y = a.id === 'pyrathos' ? Math.max(v.h * 0.05, this.me.top - v.unit * 0.42) + v.unit * 0.04 : a.id === 'kaelum' ? v.h * 0.12 : a.id === 'nerathys' ? v.h * 0.1 : v.h * 0.5;
      g.save();
      g.globalAlpha = al;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const size = Math.round(v.unit * 0.05);
      g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
      g.shadowColor = 'rgba(8,4,14,0.9)';
      g.shadowBlur = size * 0.6;
      g.fillStyle = a.color;
      g.fillText(a.name, x, y);
      g.restore();
    }
    this.renderCaption(g, ctx);
    if (s > FINALE.logo) {
      // (gone before you slide back to full size: it must never sit over your face)
      const k = clamp((s - FINALE.logo) / 1.2) * (1 - clamp((s - (FINALE.end - ENDING.titleGone - 0.6)) / 0.6));
      const size = this.logoSize(ctx);
      const y = this.logoAt ?? this.logoY(ctx);
      g.save();
      g.globalAlpha = k;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
      const grad = g.createLinearGradient(v.w / 2 - size * 3, y, v.w / 2 + size * 3, y);
      grad.addColorStop(0, '#b8862f');
      grad.addColorStop(0.3, '#fff1c4');
      grad.addColorStop(0.5, '#f3c969');
      grad.addColorStop(0.7, '#fff6e2');
      grad.addColorStop(1, '#b8862f');
      g.shadowColor = 'rgba(243,201,105,0.9)';
      g.shadowBlur = size * 0.4;
      g.fillStyle = grad;
      g.fillText('ENCHANTÉ', v.w / 2, y);
      g.shadowBlur = size * 0.2;
      g.font = `italic ${Math.round(size * 0.34)}px "Cormorant Garamond", Georgia, serif`;
      g.fillStyle = '#f7e7c4';
      g.fillText('The Eternal Awakening', v.w / 2, y + size * 0.78);
      g.restore();
    }
  }

  private logoSize(ctx: FrameContext) {
    return Math.round(ctx.view.unit * 0.1);
  }
  /**
   * Where the title stands: in the sky above the magician's head (the show leaves room
   * there), never across their face or hands; low on the screen only if there is no room.
   */
  private logoY(ctx: FrameContext) {
    const size = this.logoSize(ctx);
    const room = this.me.top - size * 1.3;
    return room >= size * 0.9 ? Math.min(ctx.view.h * 0.16, room) : ctx.view.h - size * 1.9;
  }

  /** what a guardian is saying, low on the screen */
  private renderCaption(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const c = this.voice.caption;
    if (!c) return;
    const left = (c.until - performance.now()) / 1000;
    if (left <= 0) return;
    const v = ctx.view;
    const a = ARRIVALS.find((x) => x.id === c.id);
    const fs = Math.round(clamp(v.unit * 0.034, 15, 30));
    // (as in Element Magic: the name, then the words, above the status bar)
    g.save();
    g.globalAlpha = clamp(left / 0.4);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `italic 600 ${fs}px "Cormorant Garamond", Georgia, serif`;
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = fs * 0.4;
    g.fillStyle = a?.color ?? '#f7e7c4';
    // (above the status ribbon and its "✦ Magic! ✦" pill, ~80 px off the stage's foot)
    const wordsY = Math.min(v.h * 0.83 + fs * 1.25, v.h - 92 - fs * 0.6);
    g.fillText(`${a?.name ?? ''}:`, v.w / 2, wordsY - fs * 1.25);
    g.fillStyle = '#fff8ea';
    g.fillText(`“${c.text}”`, v.w / 2, wordsY);
    g.restore();
  }
}
