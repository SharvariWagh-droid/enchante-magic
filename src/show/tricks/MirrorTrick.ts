/**
 * THE MAGICAL MIRROR. Hold up an open palm: an antique gilded mirror rises
 * out of the mist at the side of the stage (never over your face). Its glass
 * is clouded; wipe the mist away with your hand and… there you are, but
 * enchanted: your reflection stands in another world (real photographs),
 * lit by that world's light, wrapped in an aura, a crown of light on your
 * head. Swipe across the glass to visit another world; touch it and it
 * ripples. Press your palm flat on the glass and hold it, and the mirror
 * reveals its secret: that world spills out of the frame into the room
 * behind you. Two fists close the mirror.
 *
 * The reflection is you cut out with the person segmentation (while there is
 * no mask yet, the camera image is feathered into the world instead).
 *
 * Simple, forgiving gestures: an open palm calls the mirror; the mist clears by
 * itself after a moment (wiping only makes it quicker); moving a hand left or
 * right in front of the mirror changes its magic (the world and the light on
 * you: starlight, sparkles, a glow, shifting colours); holding the palm still on
 * the glass reveals the transformation; both palms on the glass together is a
 * special burst of every light at once.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { crystalSprite, glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import { palmFacing, palmNormal } from '../../gestures/palmOrientation';
import { LM, type TrackedHand } from '../../vision/types';
import { makeCanvas, seeded } from '../dragon/texture';
import { ART_CX, ART_CY, ART_H, ART_W, GA, GB, mirrorArt } from '../mirror/mirrorFrame';
import { preloadWorlds, SECRET_WORLD, WORLDS, worldPhoto, type MirrorWorld } from '../mirror/worlds';
import type { FrameContext, Trick, TrickStatus } from '../types';
import { MAGIC_LINES, type MagicKey } from '../fairy/personality';

/** the mirror's fortunes (Pip reads each one aloud: see MAGIC_LINES) */
const FORTUNES: MagicKey[] = ['mirror:fortune1', 'mirror:fortune2', 'mirror:fortune3', 'mirror:fortune4', 'mirror:fortune5', 'mirror:fortune6', 'mirror:fortune7', 'mirror:fortune8'];
const LAG_FRAMES = 24;

const TAU = Math.PI * 2;

export type MirrorPhase = 'idle' | 'appear' | 'misty' | 'revealed' | 'secret' | 'closing';

const SHOW_S = 0.6;
const APPEAR_S = 1.8;
const CLOSE_S = 1.4;
const FISTS_S = 0.8;
/** seconds of a palm pressed on the glass to reveal the secret */
const SECRET_S = 2.2;
const SWIPE_COOLDOWN = 1.3;
/** sideways hand speed (stage units per second) that counts as a swipe */
const SWIPE_V = 0.55;
/** or a hand that moved this far sideways (× view unit) within SWIPE_WINDOW seconds */
const SWIPE_DX = 0.2;
const SWIPE_WINDOW = 0.5;
/** the mist starts to clear by itself after this many seconds */
const MIST_SELF_S = 2.4;
/** the light the mirror casts on you, changed with each move of the hand */
export const MIRROR_FX = ['starlight', 'sparkles', 'glow', 'colours'] as const;
export type MirrorFx = (typeof MIRROR_FX)[number];
/** seconds of rubbing the glass that always clear it */
const RUB_S = 3;
const TRANSITION_S = 1.1;
/** fog grid over the glass (cleared cells) */
const FOG_C = 9;
const FOG_R = 13;

interface Ripple {
  x: number;
  y: number;
  t: number;
}

/** a smoky, drifting fog texture (value-noise fbm), white with varying alpha */
let fogTex: HTMLCanvasElement | null = null;
function fogTexture() {
  if (fogTex) return fogTex;
  const W = 160;
  const H = 220;
  const rnd = seeded(5);
  // periodic value noise, so the fog tiles seamlessly as it drifts
  const S = 64;
  const tab = Array.from({ length: S * S }, () => rnd());
  const vn = (x: number, y: number, px: number, py: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number) => tab[(((j % py) + py) % py) * S + (((i % px) + px) % px)];
    const a = at(xi, yi);
    const b = at(xi + 1, yi);
    const c = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const [c, g] = makeCanvas(W, H);
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 0;
      let amp = 0.55;
      for (let o = 0; o < 4; o++) {
        const cx = 5 << o;
        const cy = 7 << o;
        v += vn((x / W) * cx, (y / H) * cy, cx, cy) * amp;
        amp *= 0.5;
      }
      const a = clamp((v - 0.32) * 1.9);
      const i = (y * W + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  fogTex = c;
  return c;
}

export class MirrorTrick implements Trick {
  readonly id = 'mirror' as const;
  phase: MirrorPhase = 'idle';
  world = 0;
  /** how many different worlds have been shown */
  visited = new Set<number>();
  /** 0..1 how far the secret world has spilled into the room */
  secretK = 0;
  /** 0..1 how much of the mist has been wiped away */
  wiped = 0;
  secretHold = 0;
  private rub = 0;
  private phaseAt = 0;
  private hold = 0;
  private fists = 0;
  /** stage x of the mirror (glides), and which side it is on */
  private mx = 0;
  private side: 1 | -1 = 1;
  private scale = 1;
  private fog = new Uint8Array(FOG_C * FOG_R);
  private fogMask: HTMLCanvasElement;
  private fogG: CanvasRenderingContext2D;
  private glass: HTMLCanvasElement;
  private gg: CanvasRenderingContext2D;
  private pc: HTMLCanvasElement;
  private pg: CanvasRenderingContext2D;
  private aura: HTMLCanvasElement;
  private ag: CanvasRenderingContext2D;
  private crop = { x: 0, y: 0, w: 0, ready: false };
  private ripples: Ripple[] = [];
  private lastRipple = 0;
  private touching = false;
  private near = 0;
  private lastSwipe = 0;
  private prevWorld = -1;
  private transAt = -1e9;
  private transFrom: Vec2 = { x: 0.5, y: 0.5 };
  private glow = 0;
  private cues = new Set<string>();
  /** the reflection with a mind of its own: a ring of past frames (half size) */
  private ring: [HTMLCanvasElement, CanvasRenderingContext2D][] = [];
  private ringAt = 0;
  private ringHead = 0;
  private lagUntil = 0;
  private nextLagAt = 0;
  /** a fortune written in the glass */
  private fortune: { text: string; at: number } | null = null;
  private pointHold = 0;
  private lastFortune = -1e9;
  private fortuneIdx = Math.floor(Math.random() * FORTUNES.length);
  /** the light on you now (an index into MIRROR_FX) */
  private fx = 0;
  /** recent palm x per hand (px, ms), for a slow sideways move */
  private track: Record<'left' | 'right', { x: number; t: number }[]> = { left: [], right: [] };
  private twoHold = 0;
  private lastSpecial = -1e9;
  private specialAt = -1e9;

  get effect(): MirrorFx {
    return MIRROR_FX[this.fx];
  }

  constructor() {
    [this.fogMask, this.fogG] = makeCanvas(FOG_C * 8, FOG_R * 8);
    [this.glass, this.gg] = makeCanvas(GA * 2, GB * 2);
    [this.pc, this.pg] = makeCanvas(GA * 2, GB * 2);
    [this.aura, this.ag] = makeCanvas(30, 44);
  }

  get worldInfo(): MirrorWorld {
    return this.phase === 'secret' ? SECRET_WORLD : WORLDS[this.world];
  }

  enter() {
    preloadWorlds();
    mirrorArt(); // instant when warmMirrorArt already ran
  }
  exit() {
    this.reset();
  }
  reset() {
    this.phase = 'idle';
    this.world = 0;
    this.visited.clear();
    this.secretK = 0;
    this.wiped = 0;
    this.secretHold = 0;
    this.hold = 0;
    this.fists = 0;
    this.ripples = [];
    this.prevWorld = -1;
    this.crop.ready = false;
    this.cues.clear();
    this.lagUntil = 0;
    this.nextLagAt = 0;
    this.fortune = null;
    this.pointHold = 0;
    this.fx = 0;
    this.track = { left: [], right: [] };
    this.twoHold = 0;
    this.specialAt = -1e9;
  }

  wantsSegmentation(active: boolean) {
    return active && this.phase !== 'idle';
  }

  // ------------------------------------------------------------ commands
  commandShow(ctx: FrameContext): string | null {
    if (this.phase !== 'idle') return 'The mirror is already here.';
    this.appear(ctx);
    return null;
  }
  commandWipe(ctx: FrameContext): string | null {
    if (this.phase === 'idle') this.appear(ctx);
    if (this.phase !== 'appear' && this.phase !== 'misty') return 'The glass is already clear.';
    this.fog.fill(1);
    this.reveal(ctx);
    return null;
  }
  commandWorld(ctx: FrameContext): string | null {
    if (this.phase !== 'revealed' && this.phase !== 'secret') return 'Wipe the mist off the mirror first.';
    if (this.phase === 'secret') this.leaveSecret(ctx);
    this.nextWorld(ctx, 1, null);
    return null;
  }
  commandSecret(ctx: FrameContext): string | null {
    if (this.phase !== 'revealed') return this.phase === 'secret' ? 'The secret world is already open.' : 'Wipe the mist off the mirror first.';
    this.openSecret(ctx);
    return null;
  }
  commandClose(ctx: FrameContext): string | null {
    if (this.phase === 'idle' || this.phase === 'closing') return 'There is no mirror to close.';
    this.close(ctx);
    return null;
  }

  // ------------------------------------------------------------ geometry
  /** glass semi-axes in stage px */
  private axes() {
    return { a: GA * this.scale, b: GB * this.scale };
  }
  /** glass centre in stage px */
  private center(ctx: FrameContext): Vec2 {
    const bob = Math.sin(ctx.t / 1500) * this.scale * 4;
    return { x: this.mx, y: ctx.view.h * 0.5 + (ART_CY - ART_H / 2) * this.scale + bob };
  }
  private fit(ctx: FrameContext) {
    const v = ctx.view;
    // the whole carved mirror ~74% of the stage height, never more than ~44% of its width
    this.scale = Math.min((v.h * 0.74) / ART_H, (v.w * 0.44) / ART_W);
  }
  /** x where the mirror stands on a side, clear of the face */
  private sideX(ctx: FrameContext, side: 1 | -1) {
    const v = ctx.view;
    const half = (ART_W / 2) * this.scale;
    const margin = v.w * 0.02;
    return side > 0 ? v.w - margin - half : margin + half;
  }
  private headX(ctx: FrameContext) {
    return ctx.head ? ctx.map(ctx.head.center).x : ctx.view.w / 2;
  }
  /** normalised position inside the glass ellipse (|p| < 1 inside) */
  private local(ctx: FrameContext, q: Vec2) {
    const c = this.center(ctx);
    const { a, b } = this.axes();
    return { x: (q.x - c.x) / a, y: (q.y - c.y) / b };
  }

  // ------------------------------------------------------------ flow
  private go(p: MirrorPhase, t: number) {
    this.phase = p;
    this.phaseAt = t;
  }

  private appear(ctx: FrameContext) {
    this.fit(ctx);
    this.side = this.headX(ctx) < ctx.view.w / 2 ? 1 : -1;
    this.mx = this.sideX(ctx, this.side);
    this.go('appear', ctx.t);
    this.fog.fill(0);
    this.wiped = 0;
    this.rub = 0;
    this.secretK = 0;
    this.world = 0;
    this.visited.clear();
    this.crop.ready = false;
    this.cues.clear();
    this.fogG.globalCompositeOperation = 'source-over';
    this.fogG.fillStyle = '#fff';
    this.fogG.fillRect(0, 0, this.fogMask.width, this.fogMask.height);
    ctx.sfx('portal', 0.45);
    ctx.sfx('stars', 0.6);
    ctx.fairy({ kind: 'mirror', beat: 'appear' });
    const c = this.center(ctx);
    const { a, b } = this.axes();
    for (let i = 0; i < Math.round(36 * ctx.intensity); i++) {
      ctx.particles.spawn({ sprite: glowSprite('#e8eef8'), x: c.x + rand(-1.2, 1.2) * a, y: c.y + b * rand(0.6, 1.3), vx: rand(-20, 20), vy: rand(-60, -20), size: rand(30, 70), max: rand(1.4, 2.4), alpha: 0.22, drag: 0.6 });
    }
  }

  private reveal(ctx: FrameContext) {
    this.go('revealed', ctx.t);
    this.visited.add(this.world);
    this.glow = 1;
    ctx.sfx('awaken', 0.7);
    ctx.sfx('chirp', 0.4);
    ctx.fairy({ kind: 'mirror', beat: 'reveal', line: WORLDS[this.world].name });
    this.burst(ctx, WORLDS[this.world].sparkle, 40);
  }

  private nextWorld(ctx: FrameContext, dir: number, from: Vec2 | null) {
    this.prevWorld = this.world;
    this.world = (this.world + (dir >= 0 ? 1 : WORLDS.length - 1)) % WORLDS.length;
    this.visited.add(this.world);
    this.transAt = ctx.t;
    this.transFrom = from ?? { x: dir >= 0 ? -0.9 : 0.9, y: 0 };
    this.lastSwipe = ctx.t;
    this.fx = (this.fx + (dir >= 0 ? 1 : MIRROR_FX.length - 1)) % MIRROR_FX.length;
    this.track = { left: [], right: [] };
    ctx.sfx('whoosh', 0.55);
    ctx.sfx('stars', 0.5);
    const w = WORLDS[this.world];
    if (this.visited.size >= 3 && !this.cues.has('hint-secret')) {
      this.cues.add('hint-secret');
      ctx.fairy({ kind: 'mirror', beat: 'hint-secret' });
    } else ctx.fairy({ kind: 'mirror', beat: 'world', line: w.name });
    this.burst(ctx, w.sparkle, 22);
  }

  private openSecret(ctx: FrameContext) {
    this.go('secret', ctx.t);
    this.secretHold = 0;
    this.glow = 1;
    this.transAt = ctx.t;
    this.transFrom = { x: 0, y: 0 };
    this.prevWorld = this.world;
    ctx.sfx('portal', 0.8);
    ctx.sfx('finale', 0.5);
    ctx.fairy({ kind: 'mirror', beat: 'secret' });
    this.burst(ctx, SECRET_WORLD.sparkle, 70);
  }

  private leaveSecret(ctx: FrameContext) {
    this.go('revealed', ctx.t);
    this.secretHold = 0;
    ctx.sfx('whoosh', 0.5);
  }

  private close(ctx: FrameContext) {
    this.go('closing', ctx.t);
    ctx.sfx('poof', 0.6);
    const c = this.center(ctx);
    const { a, b } = this.axes();
    for (let i = 0; i < Math.round(40 * ctx.intensity); i++) {
      ctx.particles.spawn({ sprite: starSprite(i % 2 ? '#ffd98a' : '#e8eef8'), x: c.x + rand(-1, 1) * a, y: c.y + rand(-1, 1) * b, vx: rand(-40, 40), vy: rand(-90, -10), size: rand(4, 9), max: rand(0.8, 1.6), drag: 0.8, additive: true });
    }
  }

  /** sparkles bursting from the glass edge */
  private burst(ctx: FrameContext, color: string, n: number) {
    const c = this.center(ctx);
    const { a, b } = this.axes();
    for (let i = 0; i < Math.round(n * ctx.intensity); i++) {
      const ang = rand(0, TAU);
      ctx.particles.spawn({
        sprite: starSprite(color),
        x: c.x + Math.cos(ang) * a,
        y: c.y + Math.sin(ang) * b,
        vx: Math.cos(ang) * rand(30, 140),
        vy: Math.sin(ang) * rand(30, 140) - 20,
        size: rand(4, 10),
        max: rand(0.8, 1.6),
        drag: 1.2,
        additive: true,
        twinkle: 6,
      });
    }
  }

  // ------------------------------------------------------------ update
  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    if (!active) {
      if (this.phase !== 'idle') this.reset();
      return;
    }
    this.glow = Math.max(0, this.glow - dt * 0.8);
    const hands = [ctx.hands.left, ctx.hands.right].filter((h): h is TrackedHand => !!h && !h.stale);

    // two fists: close the mirror
    const fist = hands.length === 2 && hands.every((h) => h.features.shape === 'fist');
    this.fists = fist ? this.fists + dt : 0;
    if (this.fists > FISTS_S && this.phase !== 'idle' && this.phase !== 'closing') {
      this.fists = 0;
      this.close(ctx);
    }

    if (this.phase === 'idle') {
      const raised = hands.find((h) => (h.features.shape === 'open' || h.features.shape === 'spread') && palmFacing(palmNormal(h.lm, h.side), 0.35) === 'camera');
      this.hold = raised ? this.hold + dt : Math.max(0, this.hold - dt * 2);
      if (raised && this.hold > SHOW_S) {
        this.hold = 0;
        this.appear(ctx);
      }
      return;
    }

    // keep clear of the face: if the performer moves over to the mirror's side, it glides across
    this.fit(ctx);
    const hx = this.headX(ctx);
    const v = ctx.view;
    if (ctx.head && (this.side > 0 ? hx > v.w * 0.64 : hx < v.w * 0.36)) this.side = this.side > 0 ? -1 : 1;
    this.mx = lerp(this.mx, this.sideX(ctx, this.side), clamp(dt * 2.2));

    // hands on / near the glass
    const c = this.center(ctx);
    const { a } = this.axes();
    this.touching = false;
    let touchAt: Vec2 | null = null;
    let near = 0;
    let pressed: TrackedHand | null = null;
    for (const h of hands) {
      const pts = [ctx.map(h.palm), ctx.map(h.lm[LM.INDEX_TIP]), ctx.map(h.lm[LM.MIDDLE_TIP])];
      for (const q of pts) {
        const l = this.local(ctx, q);
        const d = Math.hypot(l.x, l.y);
        near = Math.max(near, clamp(1.6 - d));
        if (d < 0.97) {
          this.touching = true;
          touchAt = q;
          if (this.phase === 'misty' || this.phase === 'appear') this.wipeAt(l.x, l.y, 0.24);
        }
      }
      const pl = this.local(ctx, ctx.map(h.palm));
      const speed = v.len(Math.hypot(h.vel.x, h.vel.y)) / v.unit;
      if (Math.hypot(pl.x, pl.y) < 0.85 && (h.features.shape === 'open' || h.features.shape === 'spread') && speed < 0.45) pressed = h;
      // a swipe across (or just past) the glass: the next world. Forgiving: a quick
      // flick, or simply moving the hand a little way left or right in front of it
      let vx = v.len(h.vel.x) / v.unit;
      const tr = this.track[h.side];
      const px = ctx.map(h.palm).x;
      tr.push({ x: px, t });
      while (tr.length && t - tr[0].t > SWIPE_WINDOW * 1000) tr.shift();
      const moved = tr.length > 2 ? (px - tr[0].x) / v.unit : 0;
      if (Math.abs(moved) > SWIPE_DX && Math.abs(vx) < SWIPE_V) vx = Math.sign(moved) * SWIPE_V * 1.01;
      if (this.phase === 'revealed' && Math.abs(pl.y) < 1.8 && Math.abs(pl.x) < 2.6 && Math.abs(vx) > SWIPE_V && t - this.lastSwipe > SWIPE_COOLDOWN * 1000 && t - this.phaseAt > 900) {
        this.nextWorld(ctx, vx > 0 ? 1 : -1, { x: clamp(pl.x, -1, 1), y: clamp(pl.y, -1, 1) });
        this.secretHold = 0;
      } else if (this.phase === 'secret' && Math.abs(pl.y) < 1.8 && Math.abs(pl.x) < 2.6 && Math.abs(vx) > SWIPE_V && t - this.phaseAt > 1500) {
        this.leaveSecret(ctx);
        this.nextWorld(ctx, vx > 0 ? 1 : -1, { x: clamp(pl.x, -1, 1), y: clamp(pl.y, -1, 1) });
      }
    }
    this.near = lerp(this.near, near, clamp(dt * 4));
    if (touchAt && t - this.lastRipple > 380 && this.phase !== 'appear') {
      this.lastRipple = t;
      this.ripples.push({ x: (touchAt.x - c.x) / this.scale, y: (touchAt.y - c.y) / this.scale, t });
      if (this.ripples.length > 7) this.ripples.shift();
      if (this.phase === 'revealed' && !this.cues.has('touch')) {
        this.cues.add('touch');
        ctx.fairy({ kind: 'mirror', beat: 'touch' });
      }
      if (Math.random() < 0.6) ctx.particles.spawn({ sprite: starSprite(this.worldInfo.sparkle), x: touchAt.x, y: touchAt.y, vx: rand(-30, 30), vy: rand(-50, -10), size: rand(4, 8), max: rand(0.6, 1.1), additive: true });
    }
    this.ripples = this.ripples.filter((r) => t - r.t < 1300);

    switch (this.phase) {
      case 'appear':
        if (t - this.phaseAt > APPEAR_S * 1000) this.go('misty', t);
        break;
      case 'misty': {
        this.wiped = wipedFraction(this.fog);
        // forgiving: enough of the glass wiped, or simply a few seconds of rubbing it
        if (this.touching) this.rub += dt;
        // (and after a moment it clears by itself: no one has to know about wiping)
        if (t - this.phaseAt > MIST_SELF_S * 1000) this.rub += dt * 1.2;
        this.wiped = Math.max(this.wiped, (this.rub / RUB_S) * 0.45);
        if (this.wiped >= 0.45) this.reveal(ctx);
        else if (t - this.phaseAt > 6000 && !this.cues.has('hint-wipe')) {
          this.cues.add('hint-wipe');
          ctx.fairy({ kind: 'mirror', beat: 'hint-wipe' });
        }
        break;
      }
      case 'revealed': {
        // now and then the reflection starts copying you… a second too late
        if (!this.nextLagAt) this.nextLagAt = t + 15000;
        if (t > this.nextLagAt && this.lagUntil < t) {
          this.lagUntil = t + 7000;
          this.nextLagAt = t + 35000;
          ctx.fairy({ kind: 'magic', key: 'mirror:lag' });
          ctx.sfx('ghost-woo', 0.35);
        }
        // a finger on the glass: the mirror writes a fortune
        const pointer = hands.find((h) => (h.features.shape === 'point' || (h.features.extended[1] && !h.features.extended[2] && !h.features.extended[3])) && Math.hypot(this.local(ctx, ctx.map(h.lm[LM.INDEX_TIP])).x, this.local(ctx, ctx.map(h.lm[LM.INDEX_TIP])).y) < 0.9);
        this.pointHold = pointer ? this.pointHold + dt : 0;
        if (this.pointHold > 0.7 && t - this.lastFortune > 9000) {
          this.lastFortune = t;
          this.pointHold = 0;
          this.fortuneIdx = (this.fortuneIdx + 1) % FORTUNES.length;
          const key = FORTUNES[this.fortuneIdx];
          this.fortune = { text: MAGIC_LINES[key][0].text.replace(/^[^:]*:\s*/, ''), at: t };
          ctx.fairy({ kind: 'magic', key });
          ctx.sfx('chime', 0.6);
        }
        if (!this.cues.has('hint-fortune') && t - this.phaseAt > 22000) {
          this.cues.add('hint-fortune');
          ctx.fairy({ kind: 'magic', key: 'mirror:hint-fortune' });
        }
      }
        this.secretHold = pressed ? this.secretHold + dt : Math.max(0, this.secretHold - dt * 1.5);
        if (this.secretHold >= SECRET_S) this.openSecret(ctx);
        if (t - this.phaseAt > 9000 && this.visited.size === 1 && !this.cues.has('hint-swipe')) {
          this.cues.add('hint-swipe');
          ctx.fairy({ kind: 'mirror', beat: 'hint-swipe' });
        }
        break;
      case 'closing':
        if (t - this.phaseAt > CLOSE_S * 1000) {
          this.reset();
          ctx.fairy({ kind: 'mirror', beat: 'bye' });
        }
        break;
      default:
        break;
    }
    this.secretK = lerp(this.secretK, this.phase === 'secret' ? 1 : 0, clamp(dt * (this.phase === 'secret' ? 0.7 : 1.5)));

    // ---- both palms on the glass together: a burst of every light at once
    if (this.phase === 'revealed' || this.phase === 'secret') {
      const onGlass = hands.filter((h) => (h.features.shape === 'open' || h.features.shape === 'spread') && Math.hypot(this.local(ctx, ctx.map(h.palm)).x, this.local(ctx, ctx.map(h.palm)).y) < 1.4);
      this.twoHold = onGlass.length >= 2 ? this.twoHold + dt : 0;
      if (this.twoHold > 0.6 && t - this.lastSpecial > 8000) {
        this.lastSpecial = t;
        this.specialAt = t;
        this.twoHold = 0;
        this.glow = 1;
        ctx.sfx('finale', 0.45);
        ctx.sfx('stars', 0.7);
        ctx.fairy({ kind: 'magic', key: 'mirror:twohands' });
        const { b } = this.axes();
        for (let i = 0; i < 60 * ctx.intensity + 20; i++) {
          const ang = (i / 40) * TAU;
          const sp = rand(120, 320);
          const col = ['#fff1b8', '#ffd6fa', '#bfe8ff', '#c9ffd9', '#e0c8ff'][i % 5];
          ctx.particles.spawn({ sprite: starSprite(col), x: c.x + Math.cos(ang) * a * 0.6, y: c.y + Math.sin(ang) * b * 0.6, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30, drag: 1.3, size: rand(6, 13), max: rand(1, 1.8), additive: true, twinkle: 4 });
        }
      }
    }
    // ---- the light on you: starlight falling, sparkles, a glow, shifting colours
    if (this.phase === 'revealed' && !ctx.reducedMotion) {
      const { b } = this.axes();
      const fx = this.effect;
      const rate = (fx === 'glow' ? 2 : 9) * ctx.intensity;
      if (Math.random() < rate * dt) {
        const hue = (t / 20) % 360;
        const col = fx === 'starlight' ? '#fff4d0' : fx === 'sparkles' ? this.worldInfo.sparkle : fx === 'glow' ? this.worldInfo.aura : `hsl(${hue.toFixed(0)},90%,75%)`;
        const x = c.x + rand(-0.8, 0.8) * a;
        if (fx === 'starlight') ctx.particles.spawn({ sprite: starSprite(col), x, y: c.y - b * 0.9, vx: rand(-6, 6), vy: rand(30, 60), size: rand(4, 8), max: rand(1.8, 2.6), additive: true, twinkle: 3 });
        else if (fx === 'sparkles') ctx.particles.spawn({ sprite: starSprite(col), x, y: c.y + rand(-0.8, 0.8) * b, vx: 0, vy: rand(-8, 8), size: rand(5, 11), max: rand(0.5, 0.9), additive: true, twinkle: 6 });
        else ctx.particles.spawn({ sprite: glowSprite(col), x, y: c.y + rand(-0.7, 0.9) * b, vx: rand(-8, 8), vy: rand(-30, -12), size: rand(10, 22), max: rand(1.4, 2.2), additive: true, alpha: 0.6 });
      }
    }

    // the mirror breathes out a little magic
    if (this.phase !== 'closing' && Math.random() < (3 + 10 * this.secretK) * ctx.intensity * dt) {
      const { b } = this.axes();
      const ang = rand(0, TAU);
      const w = this.worldInfo;
      ctx.particles.spawn({ sprite: starSprite(w.sparkle), x: c.x + Math.cos(ang) * a * 1.08, y: c.y + Math.sin(ang) * b * 1.08, vx: Math.cos(ang) * rand(8, 30) + (this.secretK > 0.3 ? -this.side * rand(40, 140) : 0), vy: rand(-30, -6), size: rand(3, 7), max: rand(1.2, 2.4), additive: true, twinkle: 5 });
    }
  }

  /** wipe the mist around a glass point (normalised -1..1) */
  private wipeAt(x: number, y: number, r: number) {
    const W = this.fogMask.width;
    const H = this.fogMask.height;
    const px = ((x + 1) / 2) * W;
    const py = ((y + 1) / 2) * H;
    const g = this.fogG;
    g.globalCompositeOperation = 'destination-out';
    const rr = r * W * 0.6;
    const gr = g.createRadialGradient(px, py, 0, px, py, rr);
    gr.addColorStop(0, 'rgba(0,0,0,0.5)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    g.globalCompositeOperation = 'source-over';
    for (let j = 0; j < FOG_R; j++) {
      for (let i = 0; i < FOG_C; i++) {
        const cx = ((i + 0.5) / FOG_C) * 2 - 1;
        const cy = ((j + 0.5) / FOG_R) * 2 - 1;
        if (cx * cx + cy * cy > 1) continue;
        if (Math.hypot(cx - x, (cy - y) * (GB / GA)) < r * 1.25) this.fog[j * FOG_C + i] = 1;
      }
    }
  }

  // ------------------------------------------------------------ render
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean): boolean {
    if (!active || this.secretK <= 0.01) return false;
    const img = worldPhoto(SECRET_WORLD);
    if (!img) return false;
    const v = ctx.view;
    const k = easeInOutCubic(this.secretK) * (ctx.segmentation ? 1 : 0.6);
    // the secret world spills out of the mirror: a widening circle from the glass
    const c = this.center(ctx);
    const reach = Math.hypot(v.w, v.h) * 1.05 * easeOutCubic(this.secretK);
    g.save();
    g.beginPath();
    g.arc(c.x, c.y, Math.max(1, reach), 0, TAU);
    g.clip();
    g.globalAlpha = k;
    drawCover(g, img, 0, 0, v.w, v.h, 1.08, ctx.t / 1000, (this.headX(ctx) / v.w - 0.5) * 0.04);
    // a warm haze so the camera room and the photo share one light
    g.globalAlpha = k * 0.25;
    g.fillStyle = '#2a1408';
    g.fillRect(0, 0, v.w, v.h);
    g.restore();
    return true;
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active || this.phase === 'idle') return;
    const t = ctx.t;
    const s = t / 1000;
    const art = mirrorArt();
    const c = this.center(ctx);
    const sc = this.scale;
    const appear = this.phase === 'appear' ? easeOutCubic(clamp((t - this.phaseAt) / (APPEAR_S * 1000))) : 1;
    const closing = this.phase === 'closing' ? 1 - easeInOutCubic(clamp((t - this.phaseAt) / (CLOSE_S * 1000))) : 1;
    const alpha = appear * closing;
    if (alpha <= 0.01) return;
    const w = this.worldInfo;

    // the mirror's own light spills onto the room around it
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * (0.16 + 0.12 * this.near + (this.touching ? 0.08 : 0) + 0.3 * this.glow + 0.15 * this.secretK);
    const lr = GB * sc * 2.4;
    g.drawImage(glowSprite(this.phase === 'misty' || this.phase === 'appear' ? '#cfd8e6' : w.aura), c.x - lr, c.y - lr, lr * 2, lr * 2);
    // the magic you chose: a breathing glow, or light that shifts through the colours
    const fxK = this.phase === 'revealed' ? 1 : 0;
    const special = clamp(1 - (t - this.specialAt) / 1600);
    if (fxK > 0 && (this.effect === 'glow' || this.effect === 'colours' || special > 0)) {
      const col = this.effect === 'colours' || special > 0 ? `hsl(${((t / 15) % 360).toFixed(0)},85%,70%)` : w.aura;
      g.globalAlpha = alpha * (0.22 + 0.1 * Math.sin(s * 2.4) + 0.4 * special);
      const r2 = GB * sc * (1.5 + 0.5 * special);
      g.drawImage(glowSprite(col), c.x - r2, c.y - r2, r2 * 2, r2 * 2);
    }
    g.restore();

    // the glass shows the camera (30 frames/s): composing it more often than
    // that only burns time on fast screens
    if (t - this.composedAt >= 30 || t < this.composedAt) {
      this.composedAt = t;
      this.composeGlass(ctx, w);
    }

    g.save();
    g.globalAlpha = alpha;
    g.translate(c.x, c.y + (1 - appear) * GB * sc * 0.25);
    g.scale(sc, sc);
    // shadow, glass, frame
    g.drawImage(art.shadow, -ART_CX - 40, -ART_CY - 40);
    g.save();
    g.beginPath();
    g.ellipse(0, 0, GA + 1, GB + 1, 0, 0, TAU);
    g.clip();
    g.drawImage(this.glass, -GA, -GB, GA * 2, GB * 2);
    // where you touch: rings of light on the glass
    g.globalCompositeOperation = 'lighter';
    for (const r of this.ripples) {
      const e = (t - r.t) / 1300;
      for (let k = 0; k < 2; k++) {
        const ee = e - k * 0.14;
        if (ee <= 0) continue;
        g.strokeStyle = hexToRgba(w.rim, 0.55 * (1 - ee) * (k ? 0.5 : 1));
        g.lineWidth = Math.max(1.2, 6 * (1 - ee));
        g.beginPath();
        g.ellipse(r.x / 1, r.y / 1, 14 + 190 * ee, (14 + 190 * ee) * 0.92, 0, 0, TAU);
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    this.drawFortune(g, t);
    g.globalCompositeOperation = 'lighter';
    // a slow sheen sweeping across the old glass
    const sw = ((s * 0.09) % 1.6) - 0.3;
    const sx = -GA + sw * GA * 2;
    const sh = g.createLinearGradient(sx - 80, -GB, sx + 80, GB);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.5, `rgba(255,252,240,${0.08 + 0.08 * this.near})`);
    sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh;
    g.fillRect(-GA, -GB, GA * 2, GB * 2);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(art.glass, -art.glass.width / 2, -art.glass.height / 2);
    g.restore();
    g.drawImage(art.frame, -ART_CX, -ART_CY);
    // the carved gold catches the world's light
    if (this.glow > 0.01 || this.secretK > 0.01) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = alpha * clamp(0.5 * this.glow + 0.25 * this.secretK);
      g.drawImage(glowSprite(w.aura), -GA * 1.5, -GB * 1.4, GA * 3, GB * 2.8);
    }
    g.restore();
  }

  /** keep the last second of reflections; while the mirror plays its trick, show the old one */
  private lagReflection(t: number, W: number, H: number) {
    const lagging = t < this.lagUntil;
    if (!this.ring.length) for (let i = 0; i < LAG_FRAMES; i++) this.ring.push(makeCanvas(W / 2, H / 2));
    if (t - this.ringAt > 50) {
      this.ringAt = t;
      this.ringHead = (this.ringHead + 1) % LAG_FRAMES;
      const [, rg] = this.ring[this.ringHead];
      rg.clearRect(0, 0, W / 2, H / 2);
      rg.drawImage(this.pc, 0, 0, W / 2, H / 2);
    }
    if (lagging) {
      // the oldest frame: about 1.2 s ago
      const [old] = this.ring[(this.ringHead + 1) % LAG_FRAMES];
      this.pg.globalCompositeOperation = 'copy';
      this.pg.drawImage(old, 0, 0, W, H);
      this.pg.globalCompositeOperation = 'source-over';
    }
  }

  /** a fortune in glowing gold script, written into the glass (glass coordinates) */
  private drawFortune(g: CanvasRenderingContext2D, t: number) {
    const f = this.fortune;
    if (!f) return;
    const e = (t - f.at) / 1000;
    if (e > 8) {
      this.fortune = null;
      return;
    }
    const a = clamp(e / 0.8) * clamp((8 - e) / 1.2);
    const fs = 30;
    g.save();
    g.font = `italic 600 ${fs}px "Cormorant Garamond", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const words = f.text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const tryS = cur ? `${cur} ${w}` : w;
      if (g.measureText(tryS).width > GA * 1.45 && cur) {
        lines.push(cur);
        cur = w;
      } else cur = tryS;
    }
    if (cur) lines.push(cur);
    const y0 = -GB * 0.55 - ((lines.length - 1) * fs * 1.15) / 2;
    // written letter by letter, as if by an invisible hand
    const shown = Math.floor(clamp(e / 2.4) * f.text.length);
    let used = 0;
    g.shadowColor = 'rgba(255,200,90,0.9)';
    g.shadowBlur = 14;
    g.fillStyle = `rgba(255,232,160,${a})`;
    lines.forEach((ln, i) => {
      const part = ln.slice(0, Math.max(0, shown - used));
      used += ln.length + 1;
      if (part) g.fillText(part, 0, y0 + i * fs * 1.15);
    });
    g.restore();
  }

  /** paint the inside of the glass: the world, you (enchanted), the mist */
  private composedAt = -1e9;
  private composeGlass(ctx: FrameContext, w: MirrorWorld) {
    const g = this.gg;
    const W = this.glass.width;
    const H = this.glass.height;
    const t = ctx.t;
    const s = t / 1000;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    // an old silvered glass, before any magic
    const base = g.createLinearGradient(0, 0, W, H);
    base.addColorStop(0, '#5d6670');
    base.addColorStop(1, '#2b3036');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    const misty = this.phase === 'appear' || this.phase === 'misty';
    const par = this.parallax(ctx);
    // the world (and, mid-swipe, the previous one under it)
    const trans = clamp((t - this.transAt) / (TRANSITION_S * 1000));
    const prev = this.prevWorld >= 0 && trans < 1 ? WORLDS[this.prevWorld] : null;
    if (prev && prev !== w) this.drawWorld(g, prev, W, H, s, par, 1);
    const fx = ((this.transFrom.x + 1) / 2) * W;
    const fy = ((this.transFrom.y + 1) / 2) * H;
    const rad = Math.hypot(W, H) * 1.1 * easeInOutCubic(trans);
    if (prev && prev !== w) {
      g.save();
      g.beginPath();
      g.arc(fx, fy, Math.max(0.5, rad), 0, TAU);
      g.clip();
      this.drawWorld(g, w, W, H, s, par, 1);
      g.restore();
    } else this.drawWorld(g, w, W, H, s, par, misty ? 0.55 : 1);

    // you, enchanted
    this.drawReflection(ctx, w, misty);

    // the travelling edge of a new world: a ring of light
    if (prev && prev !== w && trans < 1) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = hexToRgba(w.rim, 0.7 * (1 - trans));
      g.lineWidth = 10 * (1 - trans) + 2;
      g.beginPath();
      g.arc(fx, fy, Math.max(1, rad), 0, TAU);
      g.stroke();
      g.restore();
    }

    // drifting mist inside the glass (heavy until wiped)
    const fog = fogTexture();
    const wipedOut = this.phase === 'revealed' || this.phase === 'secret' ? clamp((t - this.phaseAt) / 1400) : 0;
    const heavy = misty ? 1 : 1 - wipedOut;
    g.save();
    g.globalAlpha = 1;
    // light mist that always drifts along the bottom
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.22;
    const ox = (s * 9) % W;
    g.drawImage(fog, -ox, H * 0.45, W * 1.0, H * 0.7);
    g.drawImage(fog, W - ox, H * 0.45, W * 1.0, H * 0.7);
    g.restore();
    if (heavy > 0.01) {
      // heavy fog, masked by what has been wiped
      const [fc, fgc] = this.fogLayer(W, H);
      fgc.globalCompositeOperation = 'source-over';
      fgc.clearRect(0, 0, W, H);
      fgc.globalAlpha = 1;
      fgc.fillStyle = 'rgba(214,222,232,0.78)';
      fgc.fillRect(0, 0, W, H);
      fgc.globalAlpha = 0.9;
      const o2 = (s * 14) % W;
      fgc.drawImage(fog, -o2, 0, W, H);
      fgc.drawImage(fog, W - o2, 0, W, H);
      fgc.globalAlpha = 0.6;
      fgc.drawImage(fog, 0, -((s * 6) % H), W, H);
      fgc.drawImage(fog, 0, H - ((s * 6) % H), W, H);
      fgc.globalAlpha = 1;
      if (misty) {
        fgc.globalCompositeOperation = 'destination-in';
        fgc.drawImage(this.fogMask, 0, 0, W, H);
      }
      g.save();
      g.globalAlpha = heavy;
      g.drawImage(fc, 0, 0);
      g.restore();
    }
  }

  private fogC: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;
  private fogLayer(W: number, H: number) {
    if (!this.fogC || this.fogC[0].width !== W) this.fogC = makeCanvas(W, H);
    return this.fogC;
  }

  /** looking into a window: the world shifts as you move */
  private parallax(ctx: FrameContext): Vec2 {
    if (!ctx.head) return { x: 0, y: 0 };
    const p = ctx.map(ctx.head.center);
    return { x: clamp((p.x / ctx.view.w - 0.5) * -0.12, -0.08, 0.08), y: clamp((p.y / ctx.view.h - 0.45) * -0.08, -0.05, 0.05) };
  }

  private drawWorld(g: CanvasRenderingContext2D, w: MirrorWorld, W: number, H: number, s: number, par: Vec2, a: number) {
    const img = worldPhoto(w);
    if (!img) return;
    g.save();
    g.globalAlpha = a;
    drawCover(g, img, 0, 0, W, H, 1.22, s, par.x, par.y);
    // depth: the far world is a little dimmer at the edges of the glass
    const vg = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    g.restore();
  }

  /** the crop of the camera frame that becomes the reflection (head and shoulders) */
  private updateCrop(ctx: FrameContext) {
    const vw = ctx.frame.width;
    const vh = ctx.frame.height;
    let cx: number;
    let cy: number;
    let cw: number;
    if (ctx.head) {
      cw = ctx.head.width * 3.3;
      cx = ctx.head.center.x;
      cy = ctx.head.center.y + ctx.head.width * 0.95;
    } else {
      cw = vh * 0.8;
      cx = vw / 2;
      cy = vh * 0.55;
    }
    cw = clamp(cw, vh * 0.35, vh * 1.3);
    if (!this.crop.ready) {
      this.crop = { x: cx, y: cy, w: cw, ready: true };
    } else {
      const k = clamp(ctx.dt * 4);
      this.crop.x = lerp(this.crop.x, cx, k);
      this.crop.y = lerp(this.crop.y, cy, k);
      this.crop.w = lerp(this.crop.w, cw, k);
    }
  }

  private drawReflection(ctx: FrameContext, w: MirrorWorld, misty: boolean) {
    const video = ctx.video;
    if (!video || !video.videoWidth) return;
    this.updateCrop(ctx);
    const W = this.glass.width;
    const H = this.glass.height;
    const vw = ctx.frame.width;
    const sw = this.crop.w;
    const sh = sw * (H / W);
    // crop in mirrored px → un-mirrored source px
    const sx = vw - (this.crop.x + sw / 2);
    const sy = this.crop.y - sh / 2;
    const cut = ctx.person();
    const pg = this.pg;
    pg.globalCompositeOperation = 'source-over';
    pg.globalAlpha = 1;
    pg.clearRect(0, 0, W, H);
    pg.save();
    pg.translate(W, 0);
    pg.scale(-1, 1);
    pg.drawImage(cut ?? video, sx, sy, sw, sh, 0, 0, W, H);
    pg.restore();
    this.lagReflection(ctx.t, W, H);
    if (!cut) {
      // no mask yet: feather the camera image into the world
      pg.globalCompositeOperation = 'destination-in';
      pg.save();
      pg.translate(W / 2, H * 0.47);
      pg.scale(1, H / W);
      const fg = pg.createRadialGradient(0, 0, W * 0.18, 0, 0, W * 0.5);
      fg.addColorStop(0, 'rgba(0,0,0,0.9)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      pg.fillStyle = fg;
      pg.fillRect(-W / 2, -W / 2, W, W);
      pg.restore();
    }
    // the enchantment: the world's light on you
    const grade = misty ? 0.3 : w.grade;
    pg.globalCompositeOperation = 'source-atop';
    pg.globalAlpha = grade * 0.5;
    pg.fillStyle = w.tint;
    pg.fillRect(0, 0, W, H);
    // rim light from the world's light side
    const lx = w.lightX > 0 ? W : 0;
    const rl = pg.createLinearGradient(lx, 0, W - lx, 0);
    rl.addColorStop(0, hexToRgba(w.rim, 0.55));
    rl.addColorStop(0.35, hexToRgba(w.rim, 0));
    pg.globalAlpha = misty ? 0.2 : 0.8;
    pg.fillStyle = rl;
    pg.fillRect(0, 0, W, H);
    // a soft glow from below, like light off the world's ground
    const up = pg.createLinearGradient(0, H, 0, H * 0.5);
    up.addColorStop(0, hexToRgba(w.aura, 0.35));
    up.addColorStop(1, hexToRgba(w.aura, 0));
    pg.fillStyle = up;
    pg.fillRect(0, 0, W, H);
    pg.globalAlpha = 1;
    pg.globalCompositeOperation = 'source-over';

    const g = this.gg;
    // the aura: your silhouette, tiny, coloured, blown up = a soft glow around you
    if (cut && !misty) {
      const ag = this.ag;
      const AW = this.aura.width;
      const AH = this.aura.height;
      ag.globalCompositeOperation = 'source-over';
      ag.clearRect(0, 0, AW, AH);
      ag.drawImage(this.pc, 0, 0, AW, AH);
      ag.globalCompositeOperation = 'source-in';
      ag.fillStyle = w.aura;
      ag.fillRect(0, 0, AW, AH);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.imageSmoothingEnabled = true;
      const pulse = 0.75 + 0.25 * Math.sin(ctx.t / 600);
      for (const [k, al] of [
        [1.06, 0.55],
        [1.18, 0.35],
      ] as const) {
        g.globalAlpha = al * pulse;
        g.drawImage(this.aura, (W - W * k) / 2, (H - H * k) / 2 + H * 0.01, W * k, H * k);
      }
      g.restore();
    }
    g.save();
    g.globalAlpha = misty ? 0.7 : 1;
    g.drawImage(this.pc, 0, 0);
    g.restore();
    if (!misty && ctx.head) this.drawCrown(ctx, w);
  }

  /** a crown of light floating on the reflection's head, made of the world's own magic */
  private drawCrown(ctx: FrameContext, w: MirrorWorld) {
    const head = ctx.head!;
    const g = this.gg;
    const W = this.glass.width;
    const H = this.glass.height;
    const sw = this.crop.w;
    const sh = sw * (H / W);
    // the head in glass px (the glass shows the mirrored view, like the stage)
    const toGx = (x: number) => ((x - (this.crop.x - sw / 2)) / sw) * W;
    const toGy = (y: number) => ((y - (this.crop.y - sh / 2)) / sh) * H;
    const hx = toGx(head.crown.x);
    const hy = toGy(head.crown.y);
    const hr = (head.width / sw) * W * 0.55;
    const s = ctx.t / 1000;
    g.save();
    g.translate(hx, hy + hr * 0.15);
    g.rotate(head.roll);
    g.globalCompositeOperation = 'lighter';
    // a halo ring, seen slightly from the front
    g.globalAlpha = 0.5;
    g.strokeStyle = hexToRgba(w.aura, 0.55);
    g.lineWidth = Math.max(1.5, hr * 0.05);
    g.beginPath();
    g.ellipse(0, 0, hr * 1.05, hr * 0.26, 0, Math.PI, TAU);
    g.stroke();
    g.globalAlpha = 0.35;
    g.drawImage(glowSprite(w.aura), -hr * 1.2, -hr * 0.6, hr * 2.4, hr * 1.2);
    g.restore();
    g.save();
    g.translate(hx, hy + hr * 0.15);
    g.rotate(head.roll);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const ang = Math.PI + u * Math.PI;
      const x = Math.cos(ang) * hr * 1.05;
      const y = Math.sin(ang) * hr * 0.26;
      const tall = 1 - Math.abs(u - 0.5) * 1.2;
      const tw = 0.65 + 0.35 * Math.sin(s * 3 + i * 1.7);
      const sz = hr * (0.16 + 0.16 * tall);
      g.save();
      g.translate(x, y - sz * 0.35);
      if (w.crown === 'flowers') {
        g.rotate(Math.sin(s + i) * 0.2);
        g.globalAlpha = 0.95;
        g.drawImage(petalSprite(i % 2 ? '#ffd1dc' : '#fff1c8', i % 2 ? '#ff8fb1' : '#ffd27a'), -sz / 2, -sz / 2, sz, sz);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.5 * tw;
        g.drawImage(glowSprite('#ffe9b0'), -sz * 0.6, -sz * 0.6, sz * 1.2, sz * 1.2);
      } else if (w.crown === 'ice') {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.85 * tw;
        const ch = sz * (1.3 + tall);
        g.drawImage(crystalSprite('#bfefff'), -sz * 0.35, -ch * 0.8, sz * 0.7, ch);
      } else {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = tw;
        const col = w.crown === 'aurora' ? (i % 2 ? '#7dffc4' : '#b6ffe4') : w.crown === 'moon' ? '#f4f7ff' : w.crown === 'gold' ? '#ffd98a' : i % 2 ? '#ffd8fa' : '#ffffff';
        g.drawImage(starSprite(col), -sz * 0.6, -sz * 0.6, sz * 1.2, sz * 1.2);
      }
      g.restore();
    }
    if (w.crown === 'moon') {
      // a crescent above the brow
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.9;
      const m = hr * 0.32;
      g.fillStyle = '#f6f3e6';
      g.beginPath();
      g.arc(0, -hr * 0.42, m, 0, TAU);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(m * 0.45, -hr * 0.42 - m * 0.2, m * 0.9, 0, TAU);
      g.fill();
    }
    g.restore();
    // star freckles drifting over the reflection
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const ph = s * 0.12 + i * 0.618;
      const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const y = 1 - ((ph % 1) + 1) % 1;
      g.globalAlpha = 0.6 * Math.sin(Math.PI * (1 - y));
      const sz = 6 + (i % 4) * 3;
      g.drawImage(starSprite(w.sparkle), x * W - sz / 2, y * H - sz / 2, sz, sz);
    }
    g.restore();
  }

  status(ctx: FrameContext): TrickStatus {
    const c = this.phase !== 'idle' ? this.center(ctx) : null;
    const focus = c ? { x: c.x, y: c.y, r: GB * this.scale * 1.1 } : null;
    switch (this.phase) {
      case 'appear':
        return { text: 'An old mirror rises from the mist…', progress: null, step: 1, focus, handsFree: true };
      case 'misty':
        return { text: 'The mist is clearing… (wave your hand over the glass to clear it faster)', progress: clamp(this.wiped / 0.45), step: 1, focus };
      case 'revealed': {
        const name = WORLDS[this.world].name;
        if (this.secretHold > 0.05) return { text: 'Keep your palm on the glass… something is waking', progress: clamp(this.secretHold / SECRET_S), step: 3, focus };
        if (this.visited.size >= 3) return { text: `✦ ${cap(name)} · press your palm flat on the glass and hold it… · two fists close the mirror`, progress: null, step: 3, focus };
        return { text: `✦ ${cap(name)} · ${cap(this.effect)} · move your hand left or right to change the magic · both palms on the glass for a surprise`, progress: null, step: 2, focus };
      }
      case 'secret':
        return { text: '✦ The mirror’s secret world is all around you · swipe the glass to go back · two fists close it', progress: null, step: 3, done: true, focus, handsFree: true };
      case 'closing':
        return { text: 'The mirror fades into the mist…', progress: null, step: 3, handsFree: true };
      default: {
        const hs = [ctx.hands.left, ctx.hands.right].filter((h) => h && !h.stale);
        if (!hs.length) return { text: 'Raise one hand into view', progress: null, step: 0 };
        return { text: 'Raise an open palm toward the camera and hold it', progress: clamp(this.hold / SHOW_S), step: 0 };
      }
    }
  }
}

/** share of the fog cells inside the glass that have been wiped */
function wipedFraction(fog: Uint8Array) {
  let n = 0;
  let w = 0;
  for (let j = 0; j < FOG_R; j++) {
    for (let i = 0; i < FOG_C; i++) {
      const cx = ((i + 0.5) / FOG_C) * 2 - 1;
      const cy = ((j + 0.5) / FOG_R) * 2 - 1;
      if (cx * cx + cy * cy > 1) continue;
      n++;
      w += fog[j * FOG_C + i];
    }
  }
  return n ? w / n : 0;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function hexToRgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** draw an image covering a box, zoomed a little so it can drift (Ken Burns) and shift (parallax) */
function drawCover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, zoom: number, s: number, px = 0, py = 0) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const sc = Math.max(w / iw, h / ih) * zoom;
  const dw = iw * sc;
  const dh = ih * sc;
  const slack = (dw - w) / 2;
  const slackY = (dh - h) / 2;
  const dx = x - slack + Math.sin(s * 0.05) * slack * 0.4 + px * w;
  const dy = y - slackY + Math.cos(s * 0.04) * slackY * 0.4 + py * h;
  g.drawImage(img, dx, dy, dw, dh);
}
