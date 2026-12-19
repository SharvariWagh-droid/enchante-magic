/**
 * THE BUTTERFLIES.
 *
 * Open both palms toward the camera and hold them: real butterflies (six
 * painted species, in 3D) burst out of your hands, flutter round you and land
 * gently on your fingers and shoulders, slowly opening and closing their
 * wings. Spread your fingers to release more. Lift both hands up high → the
 * world behind you becomes a real flower garden (NASA photos, shown in turn)
 * with a couple of hundred butterflies drifting across it, near and far.
 * Two fists → they all turn to golden sparkles.
 * The finale borrows `spawn()`.
 */
import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { LM, type HandSide, type TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';
import { butterflySprite, SPECIES_GLOW, SPECIES_IDS, type SpeciesId } from '../butterfly/butterflyArt';
import { ButterflyLink, preloadButterflyGL } from '../../gl/butterflies/butterflyLink';
import { flapWings, glideAmount, restWings, spriteOpen } from '../butterfly/flight';
import type { ButterflyPose } from '../../gl/butterflies/ButterflyGL';

const TAU = Math.PI * 2;

type LandSpot = { kind: 'hand'; side: HandSide; lm: number; dx: number } | { kind: 'shoulder'; side: HandSide; dx: number };

interface Butterfly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  species: SpeciesId;
  born: number;
  life: number;
  orbit: number;
  orbitR: number;
  home: HandSide | null;
  /** where it wants to land, when it is ready, and how settled it is (0 flying … 1 resting) */
  land: LandSpot | null;
  landAt: number;
  settled: number;
  /** resting heading (rad) */
  rest: number;
  /** 0 flapping … 1 gliding */
  glide?: number;
}

interface FlockB {
  x: number;
  y: number;
  z: number; // 0 far … 1 near
  dir: number;
  speed: number;
  bob: number;
  phase: number;
  species: SpeciesId;
}

/** call: waiting for both open palms · swarm: the butterflies are here · garden */
export type Stage = 'call' | 'swarm' | 'garden';

const BOTH_S = 0.7;
const RAISE_S = 0.6;
const FISTS_S = 0.8;
/** real flower gardens behind you (NASA photos, see docs/GARDEN_CREDITS.md), shown in turn */
const GARDEN_PHOTOS = ['garden-lantana.webp', 'garden-poppies.webp', 'garden-pink-wildflowers.webp'];

/** render 3D butterflies and stamp the region they cover into g; false: not drawn */
function stamp(link: ButterflyLink, g: CanvasRenderingContext2D, poses: ButterflyPose[], w: number, h: number) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of poses) {
    const r = p.size * 0.62;
    x0 = Math.min(x0, p.x - r);
    y0 = Math.min(y0, p.y - r);
    x1 = Math.max(x1, p.x + r);
    y1 = Math.max(y1, p.y + r);
  }
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(w, Math.ceil(x1));
  y1 = Math.min(h, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return true; // all off screen
  link.set(poses);
  // (no canvas blur filter on the far flock any more: a blur over a stage-sized
  // region every frame was one of the costliest passes on integrated graphics)
  return link.drawInto(g, x0, y0, x1 - x0, y1 - y0);
}

function wrap(a: number) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
const openHand = (h: TrackedHand | null | undefined): h is TrackedHand => !!h && !h.stale && (h.features.shape === 'open' || h.features.shape === 'spread');

export class ButterflyTrick implements Trick {
  readonly id = 'butterflies' as const;
  butterflies: Butterfly[] = [];
  stage: Stage = 'call';
  gardenK = 0;
  private bothHold = 0;
  private raiseHold = 0;
  private fistHold = 0;
  private stageAt = 0;
  /** when the garden opened (its photos are shown in turn from then) */
  private gardenAt = 0;
  private teaseAt = 0;
  private flock: FlockB[] = [];
  private photos: (HTMLImageElement | null)[] = GARDEN_PHOTOS.map(() => null);
  private ready = GARDEN_PHOTOS.map(() => false);
  private emitting: Record<HandSide, boolean> = { left: false, right: false };
  private lastEmit: Record<HandSide, number> = { left: 0, right: 0 };

  /** 3D butterflies: the spell's and the near meadow's in front, the far meadow's stamped behind you */
  private glNear: ButterflyLink | null = null;
  private glFar: ButterflyLink | null = null;

  enter() {
    preloadButterflyGL();
  }
  exit() {
    this.emitting = { left: false, right: false };
    this.glNear?.dispose();
    this.glFar?.dispose();
    this.glNear = this.glFar = null;
  }
  reset() {
    this.glNear?.hide();
    this.glFar?.hide();
    this.butterflies = [];
    this.stage = 'call';
    this.gardenK = 0;
    this.flock = [];
    this.bothHold = this.raiseHold = this.fistHold = 0;
  }

  wantsSegmentation(active: boolean) {
    return active && this.gardenK > 0.01;
  }

  get landed() {
    return this.butterflies.filter((b) => b.settled > 0.9).length;
  }

  /** also used by the finale */
  spawn(ctx: FrameContext, at: Vec2, home: HandSide | null, species?: SpeciesId) {
    const a = rand(-Math.PI, 0);
    const b: Butterfly = {
      x: at.x,
      y: at.y,
      vx: Math.cos(a) * rand(60, 160),
      vy: Math.sin(a) * rand(60, 160),
      phase: rand(0, 10),
      size: rand(34, 54) * (ctx.view.unit / 700),
      species: species ?? pick(SPECIES_IDS),
      born: ctx.t,
      life: rand(22000, 32000),
      orbit: rand(0, TAU),
      orbitR: rand(1.4, 3.2),
      home,
      land: null,
      landAt: 0,
      settled: 0,
      rest: 0,
    };
    this.butterflies.push(b);
    return b;
  }

  // ───────────────────────── commands ─────────────────────────
  commandTransform(ctx: FrameContext): string | null {
    if (this.stage !== 'call') return 'The butterflies are already here.';
    this.transform(ctx);
    return null;
  }
  commandGarden(ctx: FrameContext): string | null {
    if (this.stage === 'garden') return 'The garden is already here.';
    if (this.stage === 'call') this.transform(ctx);
    this.toGarden(ctx);
    return null;
  }
  commandBye(ctx: FrameContext): string | null {
    if (this.stage === 'call' && !this.butterflies.length) return 'Nothing to put away.';
    this.goodbye(ctx);
    return null;
  }
  // ───────────────────────── actions ─────────────────────────
  private transform(ctx: FrameContext) {
    this.stage = 'swarm';
    this.stageAt = ctx.t;
    this.bothHold = 0;
    ctx.sfx('transform');
    ctx.sfx('flutter');
    ctx.fairy({ kind: 'umbrella', beat: 'swarm' });
    // they burst out of your open palms, in a puff of golden light
    const from: Vec2[] = [];
    for (const s of ['left', 'right'] as HandSide[]) {
      const h = ctx.hands[s];
      const p = h ? ctx.map(h.palm) : { x: ctx.view.w * (s === 'left' ? 0.35 : 0.65), y: ctx.view.h * 0.6 };
      for (let i = 0; i < 8; i++) from.push({ x: p.x + rand(-30, 30), y: p.y + rand(-30, 30) });
      for (let k = 0; k < 24 * ctx.intensity; k++) {
        const a = rand(0, TAU);
        ctx.particles.spawn({ sprite: starSprite('#f3c969'), x: p.x, y: p.y, vx: Math.cos(a) * rand(40, 180), vy: Math.sin(a) * rand(40, 180), drag: 2, size: rand(5, 11), max: rand(0.6, 1.3), twinkle: 10 });
      }
    }
    const spots = this.landSpots(ctx);
    from.forEach((p, i) => {
      const b = this.spawn(ctx, p, null, SPECIES_IDS[i % SPECIES_IDS.length]);
      b.life = 1e9;
      if (i < spots.length) {
        b.land = spots[i];
        b.landAt = ctx.t + 1200 + i * 260;
      }
      for (let k = 0; k < 4 * ctx.intensity; k++) ctx.particles.spawn({ sprite: glowSprite(SPECIES_GLOW[b.species]), x: p.x, y: p.y, vx: rand(-60, 60), vy: rand(-60, 60), drag: 2, size: rand(6, 14), max: rand(0.4, 0.9), alpha: 0.7 });
    });
  }
  private landSpots(ctx: FrameContext): LandSpot[] {
    const spots: LandSpot[] = [];
    for (const side of ['right', 'left'] as HandSide[]) {
      spots.push({ kind: 'hand', side, lm: LM.INDEX_TIP, dx: 0 });
      spots.push({ kind: 'hand', side, lm: LM.MIDDLE_MCP, dx: 0 });
      spots.push({ kind: 'hand', side, lm: LM.PINKY_TIP, dx: 0 });
    }
    if (ctx.head) for (const side of ['right', 'left'] as HandSide[]) for (const dx of [-0.25, 0.25]) spots.push({ kind: 'shoulder', side, dx });
    return spots;
  }
  private toGarden(ctx: FrameContext) {
    this.stage = 'garden';
    this.stageAt = ctx.t;
    this.gardenAt = ctx.t;
    this.raiseHold = 0;
    this.loadPhotos();
    ctx.sfx('bloom');
    ctx.sfx('finale', 0.6);
    ctx.fairy({ kind: 'umbrella', beat: 'garden' });
    const n = Math.round(60 + 150 * ctx.intensity);
    this.flock = [];
    for (let i = 0; i < n; i++) {
      const z = Math.pow(Math.random(), 1.6);
      const dir = Math.random() < 0.65 ? 1 : -1;
      this.flock.push({ x: rand(-0.3, 1.3), y: rand(0.05, 0.92), z, dir, speed: rand(0.03, 0.09) * (0.5 + z), bob: rand(0, TAU), phase: rand(0, 10), species: pick(SPECIES_IDS) });
    }
  }
  private goodbye(ctx: FrameContext) {
    ctx.sfx('stars');
    this.dissolveAll(ctx);
    if (this.stage === 'garden') ctx.fairy({ kind: 'umbrella', beat: 'bye' });
    this.stage = 'call';
    this.stageAt = ctx.t;
    this.saidLand = false;
  }
  private loadPhotos() {
    GARDEN_PHOTOS.forEach((f, i) => {
      if (this.photos[i]) return;
      const img = new Image();
      img.src = `${import.meta.env.BASE_URL}garden/${f}`;
      this.photos[i] = img;
      img.decode().then(
        () => (this.ready[i] = true),
        () => (this.photos[i] = null),
      );
    });
  }

  private dissolveAll(ctx: FrameContext) {
    for (const b of this.butterflies) {
      for (let i = 0; i < 14 * ctx.intensity; i++) {
        const a = rand(0, TAU);
        ctx.particles.spawn({
          sprite: Math.random() < 0.5 ? starSprite('#f3c969') : glowSprite(SPECIES_GLOW[b.species]),
          x: b.x,
          y: b.y,
          vx: Math.cos(a) * rand(30, 160),
          vy: Math.sin(a) * rand(30, 160),
          drag: 2,
          size: rand(5, 12),
          max: rand(0.6, 1.4),
          twinkle: 12,
        });
      }
    }
    this.butterflies = [];
  }

  // ───────────────────────── update ─────────────────────────
  update(ctx: FrameContext, active: boolean) {
    const { t, dt } = ctx;
    const v = ctx.view;
    if (active) this.gestures(ctx);
    else {
      if (this.stage === 'garden') this.stage = 'swarm';
      // the swarm lives forever only while its spell is on stage:
      // after a switch the butterflies take off and fade within a few seconds
      for (const b of this.butterflies) {
        if (b.life < 1e8) continue;
        b.life = t - b.born + rand(2500, 5000);
        b.land = null;
      }
    }

    // garden
    this.gardenK = clamp(this.gardenK + dt * (this.stage === 'garden' && active ? 0.45 : -0.8));
    if (this.gardenK > 0) for (const f of this.flock) {
      f.x += f.dir * f.speed * dt;
      f.bob += dt * (1.2 + f.z);
      f.phase += dt * (26 + 12 * f.z) * (1 - 0.85 * glideAmount(ctx.t / 1000, f.speed * 100));
      if (f.x > 1.35) f.x = -0.35;
      if (f.x < -0.35) f.x = 1.35;
    }
    if (this.gardenK <= 0 && this.stage !== 'garden') this.flock = [];

    // butterflies
    const bodyC = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.45 };
    this.butterflies = this.butterflies.filter((b) => t - b.born < b.life);
    for (const b of this.butterflies) this.fly(ctx, b, bodyC);
  }

  private gestures(ctx: FrameContext) {
    const { t, dt } = ctx;
    const v = ctx.view;
    const L = ctx.hands.left && !ctx.hands.left.stale ? ctx.hands.left : null;
    const R = ctx.hands.right && !ctx.hands.right.stale ? ctx.hands.right : null;
    const both = openHand(L) && openHand(R);

    // legacy: spread to release, fist to dissolve (once the butterflies are here)
    for (const e of ctx.events) {
      if (this.stage === 'call') continue;
      if (e.type === 'spread') {
        this.emitting[e.side] = true;
        this.lastEmit[e.side] = t;
        ctx.sfx('flutter', 0.6);
      } else if (e.type === 'fist' && this.stage === 'swarm' && t - this.stageAt > 1500 && !(L && R)) {
        this.goodbye(ctx);
      }
    }
    if (this.stage !== 'call') {
      const max = Math.round(10 + 30 * ctx.intensity);
      for (const side of ['left', 'right'] as HandSide[]) {
        const h = ctx.hands[side];
        if (!h || h.stale || h.features.shape !== 'spread') this.emitting[side] = false;
        if (this.emitting[side] && t - this.lastEmit[side] > 420 && this.butterflies.length < max) {
          this.lastEmit[side] = t;
          const b = this.spawn(ctx, ctx.map(h!.lm[pick([LM.INDEX_TIP, LM.MIDDLE_TIP, LM.RING_TIP])]), side);
          b.life = rand(16000, 24000);
        }
      }
    }

    if (this.stage === 'call') {
      // both palms open, held → the butterflies come
      this.bothHold = both ? this.bothHold + dt : 0;
      if (this.bothHold >= BOTH_S && t - this.stageAt > 600) {
        this.transform(ctx);
        return;
      }
      // only one hand open for a while: Pip reminds you it takes both
      const one = (openHand(L) ? 1 : 0) + (openHand(R) ? 1 : 0) === 1;
      if (one && t - this.teaseAt > 15000 && t - this.stageAt > 4000) {
        this.teaseAt = t;
        ctx.fairy({ kind: 'umbrella', beat: 'hint-palms' });
      }
      return;
    }

    // swarm / garden
    // forgiving: at head height, or in the upper third of the picture (heads near the top edge)
    const headTop = Math.max(ctx.head ? ctx.map(ctx.head.center).y + v.len(ctx.head.width) * 0.2 : 0, v.h * 0.33);
    const up = (h: TrackedHand | null) => !!h && ctx.map(h.palm).y < headTop;
    if (this.stage === 'swarm') {
      this.raiseHold = up(L) && up(R) ? this.raiseHold + dt : 0;
      if (this.raiseHold >= RAISE_S && t - this.stageAt > 1500) {
        this.toGarden(ctx);
        return;
      }
      if (t - this.stageAt > 9000 && t - this.teaseAt > 15000) {
        this.teaseAt = t;
        ctx.fairy({ kind: 'umbrella', beat: 'hint-garden' });
      }
    }
    if (this.stage === 'garden') {
      const fists = !!L && !!R && L.features.shape === 'fist' && R.features.shape === 'fist';
      this.fistHold = fists ? this.fistHold + dt : 0;
      if (this.fistHold >= FISTS_S) {
        this.fistHold = 0;
        this.goodbye(ctx);
      }
    }
    // a butterfly landing for the first time
    if (this.butterflies.some((b) => b.settled > 0.95) && !this.saidLand) {
      this.saidLand = true;
      ctx.fairy({ kind: 'umbrella', beat: 'land' });
    }
  }
  private saidLand = false;

  private spotPos(ctx: FrameContext, s: LandSpot): { p: Vec2; ang: number; moving: boolean } | null {
    if (s.kind === 'hand') {
      const h = ctx.hands[s.side];
      if (!h || h.stale) return null;
      const p = ctx.map(h.lm[s.lm]);
      // stand on the finger, facing along it
      const base = ctx.map(h.lm[s.lm === LM.MIDDLE_MCP ? LM.WRIST : s.lm - 2]);
      const ang = Math.atan2(p.y - base.y, p.x - base.x) + Math.PI / 2;
      const speed = Math.hypot(h.vel.x, h.vel.y) / Math.max(1, h.size);
      return { p, ang, moving: speed > 6 };
    }
    const hd = ctx.head;
    if (!hd) return null;
    const c = ctx.map(hd.center);
    const w = ctx.view.len(hd.width);
    const sy = hd.shoulderY != null ? ctx.map({ x: hd.center.x, y: hd.shoulderY }).y : c.y + w * 1.1;
    const sd = s.side === 'right' ? 1 : -1;
    return { p: { x: c.x + sd * w * (1.05 + s.dx), y: sy - w * 0.12 }, ang: sd * 0.25, moving: false };
  }

  private fly(ctx: FrameContext, b: Butterfly, bodyC: Vec2) {
    const { t, dt } = ctx;
    // landing
    const spot = b.land && t > b.landAt ? this.spotPos(ctx, b.land) : null;
    if (spot && !spot.moving) {
      const dx = spot.p.x - b.x;
      const dy = spot.p.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < b.size * 0.35) {
        b.settled = clamp(b.settled + dt * 2.5);
        b.x += dx * Math.min(1, dt * 20);
        b.y += dy * Math.min(1, dt * 20);
        b.vx = b.vy = 0;
        b.rest += wrap(spot.ang - b.rest) * Math.min(1, dt * 6);
        b.phase += dt * 1.6;
        return;
      }
      // glide in, slowing down
      const sp = Math.min(240, d * 3);
      b.vx += ((dx / d) * sp - b.vx) * Math.min(1, dt * 5);
      b.vy += ((dy / d) * sp - b.vy) * Math.min(1, dt * 5);
      b.settled = Math.max(0, b.settled - dt * 3);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.glide = 0.35;
      b.phase += dt * 30 * (1 - 0.8 * b.glide);
      return;
    }
    if (spot && spot.moving && b.settled > 0.5) {
      // startled: it takes off, and tries again a little later
      b.landAt = t + rand(1500, 3500);
      b.vy = -rand(80, 160);
      b.vx = rand(-90, 90);
    }
    b.settled = Math.max(0, b.settled - dt * 3);
    const h = b.home ? ctx.hands[b.home] : null;
    let center = bodyC;
    let unit = ctx.view.unit * 0.12;
    if (h && !h.stale) {
      center = ctx.map(h.palm);
      unit = ctx.view.len(h.size);
    }
    b.orbit += dt * 0.9;
    const tx = center.x + Math.cos(b.orbit) * unit * b.orbitR + Math.sin(t / 700 + b.phase) * unit * 0.6;
    const ty = center.y + Math.sin(b.orbit * 1.3) * unit * b.orbitR * 0.6 - unit * 0.5;
    b.vx += (tx - b.x) * 1.6 * dt + rand(-60, 60) * dt;
    b.vy += (ty - b.y) * 1.6 * dt + rand(-60, 60) * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 220) {
      b.vx *= 220 / sp;
      b.vy *= 220 / sp;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    // a real wingbeat (about 5 a second), with short glides
    b.glide = glideAmount(t / 1000, b.orbitR * 13 + b.size);
    b.phase += dt * 32 * (1 - 0.85 * b.glide);
    if (Math.random() < 0.05 * ctx.intensity) ctx.particles.spawn({ sprite: glowSprite(SPECIES_GLOW[b.species]), x: b.x, y: b.y, size: rand(4, 8), max: rand(0.5, 1), vy: 10, alpha: 0.5 });
  }

  // ───────────────────────── render ─────────────────────────
  coversStage(): boolean {
    // the photo circle (or, while loading, the meadow wash) has opened past the corners
    return this.gardenK >= 0.999;
  }

  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext): boolean {
    if (this.gardenK <= 0.001) return false;
    const v = ctx.view;
    const k = this.gardenK;
    const s = ctx.t / 1000;
    // the reveal: a circle of light opening from you
    const c = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h / 2 };
    const r = Math.hypot(v.w, v.h) * (0.05 + 1.1 * (1 - Math.pow(1 - k, 2.2)));
    g.save();
    g.beginPath();
    g.arc(c.x, c.y, r, 0, TAU);
    g.clip();
    // the real flower gardens: NASA photos in turn, crossfading, each with a slow push-in
    const cycle = 20;
    const fade = 3.5;
    const n = GARDEN_PHOTOS.length;
    const gs = Math.max(0, ctx.t - this.gardenAt) / 1000;
    const idx = Math.floor(gs / cycle);
    const local = gs - idx * cycle;
    const which = idx % n;
    const fadeIn = clamp((local - (cycle - fade)) / fade);
    const drawPhoto = (i: number, a: number, age: number) => {
      const img = this.photos[i];
      if (!img || !this.ready[i] || a <= 0) return false;
      const z = 1.06 + 0.06 * clamp(age / (cycle + fade));
      const sc = Math.max(v.w / img.naturalWidth, v.h / img.naturalHeight) * z;
      const w = img.naturalWidth * sc;
      const h = img.naturalHeight * sc;
      g.globalAlpha = a;
      g.drawImage(img, (v.w - w) / 2, (v.h - h) / 2, w, h);
      return true;
    };
    if (!drawPhoto(which, 1, local + fade) && !this.ready.some((r, i) => r && drawPhoto(i, 1, local + fade))) {
      // still loading: a sunny meadow wash
      const gr = g.createLinearGradient(0, 0, 0, v.h);
      gr.addColorStop(0, '#cfe6a8');
      gr.addColorStop(1, '#3c6b2c');
      g.fillStyle = gr;
      g.fillRect(0, 0, v.w, v.h);
    }
    drawPhoto((which + 1) % n, fadeIn, local - (cycle - fade));
    g.globalAlpha = 1;
    // warm sunlight from the top left, a soft haze for depth
    g.globalCompositeOperation = 'soft-light';
    const sun = g.createRadialGradient(v.w * 0.15, -v.h * 0.1, 0, v.w * 0.15, -v.h * 0.1, v.w * 0.9);
    sun.addColorStop(0, 'rgba(255,230,160,0.9)');
    sun.addColorStop(1, 'rgba(255,230,160,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, v.w, v.h);
    g.globalCompositeOperation = 'source-over';
    // the far butterflies (small, soft) fly behind you
    const far = this.flock.filter((f) => f.z < 0.55);
    this.glFar ??= new ButterflyLink(240, true);
    let farGL = false;
    const farPoses = far.map((f) => this.flockPose(f, v.w, v.h, 0.85, s));
    if (this.glFar.ready && far.length) farGL = stamp(this.glFar, g, farPoses, v.w, v.h);
    if (!farGL) for (const p of farPoses) this.drawSprite(g, p);
    g.restore();
    // the edge of the reveal glows
    if (k < 0.98) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (1 - k) * 0.8;
      g.strokeStyle = 'rgba(255,240,190,0.6)';
      g.lineWidth = v.unit * 0.03;
      g.beginPath();
      g.arc(c.x, c.y, r, 0, TAU);
      g.stroke();
      g.restore();
    }
    return true;
  }

  private flockPose(f: FlockB, w: number, h: number, a: number, t: number): ButterflyPose {
    const size = (10 + 38 * f.z) * (Math.min(w, h) / 700);
    const wing = flapWings(f.phase, glideAmount(t, f.speed * 100));
    return {
      x: f.x * w,
      // a fluttering, uneven path, pushed up by each wingbeat
      y: f.y * h + Math.sin(f.bob) * size * 1.4 + Math.sin(f.bob * 2.3 + f.speed * 50) * size * 0.45 - wing.lift * size,
      size,
      species: f.species,
      rot: f.dir * 0.5 + Math.sin(f.bob) * 0.2,
      angle: wing.angle,
      twist: wing.twist,
      pitch: 0.55,
      roll: f.dir * 0.4 + Math.cos(f.bob) * 0.25,
      alpha: a * (0.55 + 0.45 * f.z) * clamp(this.gardenK * 1.5),
    };
  }

  /** the 2D butterfly (until the 3D ones are ready, or without WebGL) */
  private drawSprite(g: CanvasRenderingContext2D, p: ButterflyPose) {
    g.save();
    g.globalAlpha = p.alpha;
    g.translate(p.x, p.y);
    g.rotate(p.rot);
    g.scale(spriteOpen(p.angle), 1);
    g.drawImage(butterflySprite(p.species), -p.size / 2, -p.size / 2, p.size, p.size);
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const v = ctx.view;
    // the near garden butterflies fly in front of you
    const poses: ButterflyPose[] = [];
    if (this.gardenK > 0) for (const f of this.flock) if (f.z >= 0.55) poses.push(this.flockPose(f, v.w, v.h, 1, ctx.t / 1000));
    // the butterflies of the spell
    for (const b of this.butterflies) {
      const age = ctx.t - b.born;
      const a = clamp(age / 400) * clamp((b.life - age) / 1500);
      // resting: wings closed over the back, now and then opened to bask; flying: real wingbeats
      const resting = b.settled > 0.5;
      const wing = resting ? restWings(b.phase) : flapWings(b.phase, b.glide ?? 0);
      const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
      const tilt = b.settled > 0.5 ? b.rest : Math.max(-0.6, Math.min(0.6, wrap(heading))) * 0.6;
      const size = b.size * (b.settled > 0.5 ? 0.85 : 1);
      g.save();
      g.globalAlpha = a;
      g.translate(b.x, b.y);
      if (b.settled < 0.5) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = a * 0.35;
        const gs = size * 1.8;
        g.drawImage(glowSprite(SPECIES_GLOW[b.species]), -gs / 2, -gs / 2, gs, gs);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a;
      } else {
        // a soft contact shadow where it rests
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.beginPath();
        g.ellipse(2, 3, size * 0.25, size * 0.1, 0, 0, TAU);
        g.fill();
      }
      g.restore();
      poses.push({
        x: b.x,
        y: b.y - wing.lift * size,
        size,
        species: b.species,
        rot: tilt,
        angle: wing.angle,
        twist: wing.twist,
        pitch: resting ? 0.25 : 0.5,
        // perched with wings closed it shows its side (the underside of the wings); basking open, its back
        roll: resting ? (b.rest >= 0 ? 1 : -1) * 1.2 * clamp(wing.angle / 1.48) : clamp(b.vx / 220, -1, 1) * 0.5,
        alpha: a,
      });
    }
    // stamped in at this point of the 2D picture, so Pip and the rest stay on top
    this.glNear ??= new ButterflyLink(256, true);
    if (!poses.length || !this.glNear.ready || !stamp(this.glNear, g, poses, v.w, v.h)) for (const p of poses) this.drawSprite(g, p);
  }

  status(ctx: FrameContext): TrickStatus {
    const n = this.butterflies.length;
    if (this.stage === 'garden') return { text: `🦋 A butterfly garden · spread your fingers for more · two fists to say goodbye`, progress: null, step: 2, done: true, handsFree: true };
    if (this.stage === 'swarm') {
      const landed = this.landed;
      if (this.raiseHold > 0) return { text: 'Lift both hands up high…', progress: clamp(this.raiseHold / RAISE_S), step: 2 };
      return { text: `${landed ? `${landed} butterfl${landed === 1 ? 'y has' : 'ies have'} landed on you · ` : ''}Lift both hands up high to open the garden`, progress: null, step: 1, handsFree: true };
    }
    if (this.bothHold > 0) return { text: 'Both palms open… the butterflies are coming', progress: clamp(this.bothHold / BOTH_S), step: 0 };
    if (n) return { text: `${n} butterflies flutter around you`, progress: null, step: 1 };
    if (!ctx.hands.left && !ctx.hands.right) return { text: 'Show both hands to the camera', progress: null, step: 0 };
    return { text: 'Open both palms toward the camera and hold them', progress: null, step: 0, expect: { side: 'right', shapes: ['open', 'spread'], label: 'both open palms' } };
  }
}
