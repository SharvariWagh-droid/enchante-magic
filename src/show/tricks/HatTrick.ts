import { VecFilter, clamp, easeOutBack, lerp, pick, rand, type Vec2 } from '../../core/math';
import { sound } from '../../audio/SoundEngine';
import { radialGlow } from '../../effects/draw';
import { smokeSprite } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import { heldFor } from '../../vision/HandTracker';
import { LM } from '../../vision/types';
import { ANIMALS, FLUFFIES, animalById, animalPhoto, hatPhotosFrom, preloadAnimals, voiceOf, type AnimalDef, type AnimalId, type FluffyId, type PhotoId } from '../hat/animals';
import { drawFluffy, preloadFluffies } from '../hat/fluffy';
import { Dragon, Phoenix, drawTopHat, popSparkles, preloadDragonGL, preloadPhoenixGL } from '../hat/creatures';
import type { FrameContext, Trick, TrickStatus } from '../types';

/**
 * THE NEVER-ENDING HAT
 *
 * Open your right palm: a magician's top hat appears above it (upside down,
 * opening up). Summon the wand with the left index circle, then swing it:
 * each swing pulls a real animal out of the hat. After three animals the
 * magic goes wrong — on purpose. One more swing repairs the hat and a
 * PHOENIX rises out of it; the next swing releases a DRAGON.
 */

type HatPhase = 'none' | 'appearing' | 'ready' | 'failing' | 'broken' | 'phoenix' | 'dragon';
type AnimalState = 'emerge' | 'jump' | 'idle' | 'leave';

interface Animal {
  def: AnimalDef;
  pos: Vec2; // feet, stage px
  vel: Vec2;
  state: AnimalState;
  t0: number; // s
  from: Vec2;
  to: Vec2;
  S: number;
  facing: number;
  callUntil: number;
  nextCall: number;
  nextMove: number;
  joy: number;
  /** body tilt (radians): a lean into a leap, a waddle */
  tilt: number;
  /** 0..1: how far it has grown out of the hat's magic */
  grow: number;
  hopT: number; // seconds left in a hop
  hopH: number;
  /** walking speed (× S per second), for the gait */
  walk: number;
  look: Vec2;
  seed: number;
  /** a cute little action it is doing right now */
  cute: CuteKind | null;
  cuteT: number; // s since the action began
  nextCute: number;
  /** was a hand close last frame? (to notice a hand arriving) */
  noticed: boolean;
  /** a squash on landing, 0..1 */
  squash: number;
  /** 0..1: how frightened it is (the phoenix or the dragon is out) */
  fear: number;
  /** where it was before it ran off to hide (it comes back here when it is safe) */
  home: Vec2 | null;
  /** it turns to watch the hat until then (a friend is coming out) */
  peekUntil: number;
  /** a rare shiny one: a rainbow glow and a trail of sparkles (a surprise, about 1 in 7) */
  shiny: boolean;
}

/**
 * The rescue story: the phoenix (or, later, the dragon) bursts out of the hat
 * and frightens the animals; Pip plays a trick on it and it melts into distant
 * lights; Pip comforts the animals and they come out to play again.
 */
interface Story {
  kind: 'phoenix' | 'dragon';
  /** Pip has cast her trick */
  charmed: boolean;
  /** when it was gone and Pip began to comfort them (s), or −1 */
  calmAt: number;
}
/** when Pip casts her trick, in seconds after the creature came out (after its dive / its fire) */
const CHARM_AT = { phoenix: 4.6, dragon: 5.5 };

type CuteKind = 'tilt' | 'bounce' | 'wiggle' | 'peek' | 'spin';
const CUTE_DUR: Record<CuteKind, number> = { tilt: 1.3, bounce: 0.9, wiggle: 0.8, peek: 1.2, spin: 0.9 };

interface Heart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  hue: string;
}

/** a small filled heart, centred on (0,0), about `s` px wide */
function heartPath(g: CanvasRenderingContext2D, s: number) {
  const k = s / 2;
  g.beginPath();
  g.moveTo(0, k * 0.7);
  g.bezierCurveTo(-k * 1.2, -k * 0.1, -k * 0.55, -k * 1.05, 0, -k * 0.45);
  g.bezierCurveTo(k * 0.55, -k * 1.05, k * 1.2, -k * 0.1, 0, k * 0.7);
  g.closePath();
}

/** half the photo's width on stage, px */
const halfWidth = (def: AnimalDef, S: number) => (S * def.w) / def.h / 2;

const SWING_SPEED = 1.5; // × view unit per second: a quick flick of the wand
const MAX_ANIMALS = 5;
/** the fluffy creatures by default, the 19 photo animals with ?hatphotos */
const HAT_PHOTOS = typeof location !== 'undefined' && hatPhotosFrom(location.search);
const CAST = HAT_PHOTOS ? ANIMALS : FLUFFIES;
/** how often a fluffy creature comes out shiny */
export const SHINY_CHANCE = 1 / 7;
const FAIL_AFTER = 3;
/** animals after the dragon before the story starts over (fail, phoenix, dragon …) */
const AFTER_DRAGON = 3;
const CYCLE = FAIL_AFTER + 3 + AFTER_DRAGON;

/**
 * Draw an animal photo as a living body: the photo is cut into thin slices,
 * each moved a little, so the animal is not a rigid cut-out. Side-on animals
 * are sliced into columns (head end nods and looks up/down, the chest
 * breathes, the tail end wags); front-on ones into rows (the head sways
 * and turns toward what it looks at, the chest breathes, the paws stay put).
 */
const SLICES = 16;
function drawLiving(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  def: AnimalDef,
  W: number,
  H: number,
  b: { t: number; gait: number; lookX: number; lookY: number; joy: number; still: boolean },
) {
  if (b.still) {
    g.drawImage(img, -W / 2, -H, W, H);
    return;
  }
  const iw = img.naturalWidth || def.w;
  const ih = img.naturalHeight || def.h;
  const t = b.t;
  const breath = Math.sin(t * (def.size > 0.24 ? 1.6 : 2.6));
  const step = t * (def.motion === 'stomp' ? 5 : 9);
  if (def.facing === 'front') {
    // rows, top (head) to bottom (paws)
    for (let i = 0; i < SLICES; i++) {
      const v0 = i / SLICES;
      const v1 = (i + 1) / SLICES;
      const vm = (v0 + v1) / 2;
      const head = clamp(1 - vm / 0.5); // 1 at the top, 0 from the middle down
      const chest = Math.sin(clamp((vm - 0.25) / 0.55) * Math.PI);
      // the head sways gently, leans toward what it looks at, and bobs with each step
      const dx = W * (head * head * (0.035 * Math.sin(t * 1.3) + 0.07 * b.lookX) + head * 0.02 * Math.sin(step) * b.gait);
      const wide = 1 + chest * 0.025 * breath + head * 0.01 * Math.sin(t * 2.1);
      const dy = -H * head * (0.012 * breath + 0.03 * Math.max(0, -b.lookY) * head + 0.02 * b.joy * Math.abs(Math.sin(t * 6)));
      const sy = v0 * ih;
      const sh = (v1 - v0) * ih + 1;
      g.drawImage(img, 0, sy, iw, sh, -(W * wide) / 2 + dx, -H + v0 * H + dy, W * wide, (v1 - v0) * H + 1);
    }
    return;
  }
  // columns; the head is at the end the photo faces
  const headAtLeft = def.facing === 'left';
  const wag = def.id === 'dog' || def.id === 'cat' ? 1 : 0.4;
  for (let i = 0; i < SLICES; i++) {
    const u0 = i / SLICES;
    const u1 = (i + 1) / SLICES;
    const um = (u0 + u1) / 2;
    const fromHead = headAtLeft ? um : 1 - um; // 0 at the head end, 1 at the tail end
    const head = clamp(1 - fromHead / 0.4);
    const tail = clamp((fromHead - 0.75) / 0.25);
    const chest = Math.sin(clamp((fromHead - 0.2) / 0.6) * Math.PI);
    // head: nods with each step, looks up/down, a happy little bob; tail end: a wag
    const dy =
      H *
      (head * (0.03 * Math.sin(step) * b.gait + 0.05 * b.lookY * head - 0.015 * Math.sin(t * 1.7) - 0.03 * b.joy * Math.abs(Math.sin(t * 7)) * head) +
        tail * tail * (0.04 * wag * Math.sin(t * (6 + 4 * b.joy)) - 0.02 * b.gait * Math.sin(step + 1.5)));
    const tall = 1 + chest * 0.03 * breath;
    const x0 = -W / 2 + u0 * W;
    const sw = (u1 - u0) * iw + 1;
    const hh = H * tall;
    g.drawImage(img, u0 * iw, 0, sw, ih, x0, -hh + dy, (u1 - u0) * W + 1, hh);
  }
}

export class HatTrick implements Trick {
  readonly id = 'hat' as const;
  readonly usesWand = true;
  phase: HatPhase = 'none';
  private hatPos: Vec2 = { x: 0, y: 0 }; // centre of the opening, stage px
  private hatW = 100;
  private appear = 0;
  private glow = 0;
  private broken = 0;
  private shake = 0;
  private posF = new VecFilter(2.5, 0.06);
  private handLen = 0;
  private animals: Animal[] = [];
  private heartList: Heart[] = [];
  private order: AnimalId[] = [];
  /** swings in this show: 0..2 animals, 3 = fail, 4 = phoenix, 5 = dragon, then animals forever */
  swings = 0;
  private swingArmed = true;
  private lastSwingAt = -10;
  private failAt = 0;
  private phoenix: Phoenix | null = null;
  private dragon: Dragon | null = null;
  private now = 0;
  private story: Story | null = null;

  get animalNames() {
    return this.animals.map((a) => a.def.id);
  }
  get busy() {
    return this.phase === 'failing' || this.phase === 'phoenix' || this.phase === 'dragon' || this.phase === 'appearing';
  }

  enter() {
    preloadAnimals();
    preloadPhoenixGL();
    preloadDragonGL();
  }
  exit() {
    // the 3D phoenix and dragon never follow you into another spell
    if (this.phoenix) {
      this.phoenix.dispose();
      this.phoenix = null;
      if (this.phase === 'phoenix') this.phase = 'ready';
    }
    if (this.dragon) {
      this.dragon.dispose();
      this.dragon = null;
      if (this.phase === 'dragon') this.phase = 'ready';
    }
    // (and the animals that were hiding come home)
    if (this.story) {
      for (const a of this.animals) {
        if (a.home) a.to = { ...a.home };
        a.home = null;
        a.fear = 0;
      }
      this.story = null;
    }
  }
  reset() {
    this.phase = 'none';
    this.appear = 0;
    this.broken = 0;
    this.glow = 0;
    this.animals = [];
    this.heartList = [];
    this.order = [];
    this.swings = 0;
    this.phoenix?.dispose();
    this.phoenix = null;
    this.dragon?.dispose();
    this.dragon = null;
    this.story = null;
    this.posF.reset();
    this.handLen = 0;
  }

  // ------------------------------------------------------------ commands
  commandSummonHat(ctx: FrameContext): string | null {
    if (this.phase !== 'none') return 'The hat is already here.';
    this.summonHat(ctx, { x: ctx.view.w * 0.68, y: ctx.view.h * 0.5 });
    this.appear = 1;
    this.phase = 'ready';
    return null;
  }
  commandSwing(ctx: FrameContext): string | null {
    if (this.phase === 'none') return 'Summon the hat first (open your right palm).';
    if (this.busy) return 'Wait — the hat is busy!';
    this.swing(ctx);
    return null;
  }
  commandAnimal(ctx: FrameContext, id: AnimalId): string | null {
    if (this.phase === 'none') return 'Summon the hat first (open your right palm).';
    if (this.busy) return 'Wait — the hat is busy!';
    this.spawnAnimal(ctx, animalById(id));
    return null;
  }

  // ------------------------------------------------------------ logic
  private summonHat(ctx: FrameContext, at: Vec2) {
    // paint the fluffy creatures' fur while the hat appears (one per idle moment)
    if (!HAT_PHOTOS) preloadFluffies(FLUFFIES.map((f) => f.id as FluffyId));
    this.phase = 'appearing';
    this.hatPos = { ...at };
    this.hatW = clamp(this.hatW, ctx.view.unit * 0.16, ctx.view.unit * 0.3);
    ctx.sfx('summon', 0.8);
    popSparkles(ctx, at, 40, ['#f3c969', '#c9a7ff', '#ffffff']);
    ctx.gestures.note('Open palm ✦ the hat appears', ctx.t);
  }

  private nextAnimal(): AnimalDef {
    if (!this.order.length) {
      // every animal once before any repeats, in a fresh random order
      this.order = CAST.map((a) => a.id).sort(() => Math.random() - 0.5);
    }
    return animalById(this.order.shift()!);
  }

  private swing(ctx: FrameContext) {
    this.lastSwingAt = this.now;
    // the story repeats: animals, the misfire, the phoenix, the dragon, more animals, and round again
    const n = this.swings++ % CYCLE;
    ctx.sfx('whoosh', 0.8);
    if (n < FAIL_AFTER || n > FAIL_AFTER + 2) this.spawnAnimal(ctx, this.nextAnimal());
    else if (n === FAIL_AFTER) this.startFail();
    else if (n === FAIL_AFTER + 1) this.startPhoenix(ctx);
    else this.startDragon(ctx);
  }

  private spawnAnimal(ctx: FrameContext, def: AnimalDef) {
    if (def.fluffy) preloadFluffies(FLUFFIES.map((f) => f.id as FluffyId));
    else preloadAnimals();
    // the others turn to watch their new friend climb out, ears wiggling
    for (const o of this.animals)
      if (o.state === 'idle' && o.fear < 0.05) {
        o.peekUntil = this.now + 1.6;
        this.startCute(o, 'wiggle', this.now);
      }
    const S = ctx.view.unit * def.size;
    const to = this.restingSpot(ctx, def, S);
    const a: Animal = {
      def,
      pos: { x: this.hatPos.x, y: this.hatPos.y + S * 0.3 },
      vel: { x: 0, y: 0 },
      state: 'emerge',
      t0: this.now,
      from: { ...this.hatPos },
      to,
      S,
      facing: to.x < this.hatPos.x ? -1 : 1,
      callUntil: this.now + 0.9,
      nextCall: this.now + rand(5, 10),
      nextMove: this.now + rand(2, 4),
      joy: 1,
      tilt: 0,
      grow: 0,
      hopT: 0,
      hopH: 0,
      walk: 0,
      look: { x: 0, y: 0 },
      seed: Math.random() * 100,
      cute: null,
      cuteT: 0,
      nextCute: this.now + rand(2.5, 4.5),
      noticed: false,
      squash: 0,
      fear: 0,
      home: null,
      peekUntil: 0,
      shiny: !!def.fluffy && Math.random() < SHINY_CHANCE,
    };
    this.animals.push(a);
    this.glow = 1;
    ctx.sfx('hat-pop', 1);
    sound.animal(voiceOf(def));
    popSparkles(ctx, this.hatPos, 26, ['#f3c969', '#ffc8f0', '#ffffff']);
    if (a.shiny) {
      // a surprise: a shiny one, in a shower of rainbow sparkles
      popSparkles(ctx, this.hatPos, 40, ['#ff9ad5', '#ffe48a', '#9ff3ff', '#c9a7ff', '#a8ffb0']);
      ctx.sfx('stars', 0.8);
      ctx.fairy({ kind: 'magic', key: 'hat:shiny' });
    } else ctx.fairy({ kind: 'animal', animal: def.name });
    ctx.gestures.note(`Wand swing ✦ ${/^[aeiou]/.test(def.name) ? 'an' : 'a'} ${def.name}!`, ctx.t);
    // too many on stage: the oldest waves goodbye
    const staying = this.animals.filter((x) => x.state !== 'leave');
    if (staying.length > MAX_ANIMALS) this.leave(staying[0]);
  }

  private restingSpot(ctx: FrameContext, def: AnimalDef, S: number): Vec2 {
    const { w, h } = ctx.view;
    const floats = def.motion === 'float' || def.motion === 'flutter';
    let best: Vec2 = { x: w * 0.3, y: h * 0.86 };
    let bestScore = -Infinity;
    for (let i = 0; i < 14; i++) {
      // keep the whole animal in the picture (a float also sways by up to S either side)
      const half = halfWidth(def, S) + (floats ? S : 0) + 8;
      const p = floats ? { x: rand(half, w - half), y: rand(h * 0.25, h * 0.42) + S } : { x: rand(half, w - half), y: h - Math.max(40, h * 0.05) - rand(0, h * 0.07) };
      // keep clear of the hat, the other animals and the middle (where the performer is)
      let score = Math.min(Math.abs(p.x - this.hatPos.x) / (S * 1.4), 1.5);
      for (const o of this.animals) if (o.state !== 'leave') score += Math.min(Math.hypot(o.to.x - p.x, o.to.y - p.y) / (S * 1.6), 1.2);
      score -= Math.max(0, 1 - Math.abs(p.x - w / 2) / (w * 0.15)) * 0.8;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private leave(a: Animal) {
    a.state = 'leave';
    a.t0 = this.now;
    a.from = { ...a.pos };
    a.joy = 1;
  }

  private startFail() {
    this.phase = 'failing';
    this.failAt = this.now;
    this.shake = 1;
  }

  private startPhoenix(ctx: FrameContext) {
    this.phase = 'phoenix';
    this.glow = 1;
    ctx.sfx('appear', 1);
    popSparkles(ctx, this.hatPos, 60, ['#ffd36b', '#ff8a1e', '#fff4d6']);
    this.phoenix = new Phoenix(this.hatPos, ctx.t, ctx.view.unit);
    ctx.fairy({ kind: 'legend', creature: 'phoenix' });
    ctx.gestures.note('Wand swing ✦ the hat is repaired — a PHOENIX!', ctx.t);
    this.frighten(ctx, 'phoenix');
  }

  private startDragon(ctx: FrameContext) {
    this.phase = 'dragon';
    this.glow = 1;
    ctx.sfx('burst', 1);
    popSparkles(ctx, this.hatPos, 60, ['#5ce0a0', '#f3c969', '#ff8a3d']);
    this.dragon = new Dragon(this.hatPos, ctx.t, ctx.view.unit);
    ctx.fairy({ kind: 'legend', creature: 'dragon' });
    ctx.gestures.note('Wand swing ✦ a DRAGON!', ctx.t);
    this.frighten(ctx, 'dragon');
  }

  /**
   * The animals see it. For the phoenix they jump with fright and huddle
   * together, crouching and trembling, watching the fire-bird; for the dragon
   * they scamper off to hide at the edges of the picture and peek out.
   */
  private frighten(ctx: FrameContext, kind: 'phoenix' | 'dragon') {
    this.story = { kind, charmed: false, calmAt: -1 };
    const here = this.animals.filter((a) => a.state === 'idle' || a.state === 'jump');
    if (!here.length) return;
    const { w } = ctx.view;
    const cx = here.reduce((s, a) => s + a.to.x, 0) / here.length;
    here.forEach((a, i) => {
      a.cute = null;
      a.home = { ...a.to };
      if (a.state === 'idle' && a.hopT <= 0 && a.def.motion !== 'float' && a.def.motion !== 'flutter') this.hop(a, kind === 'dragon' ? 1.5 : 1.2);
      const half = halfWidth(a.def, a.S);
      if (kind === 'phoenix') {
        // huddle: everyone a step toward the others
        a.to = { x: clamp(lerp(a.to.x, cx, 0.45) + (i - (here.length - 1) / 2) * a.S * 0.55, half + 8, w - half - 8), y: a.to.y };
      } else {
        // hide: off to the nearest edge, half out of the picture, peeking back in
        const left = a.to.x < w / 2;
        a.to = { x: left ? half * 0.25 : w - half * 0.25, y: a.to.y };
        a.facing = left ? 1 : -1;
      }
    });
    ctx.fairy({ kind: 'magic', key: kind === 'phoenix' ? 'hat:scared-phoenix' : 'hat:scared-dragon' });
  }

  /** the story, frame by frame: Pip's trick at the right moment, then comfort and play */
  private storyStep(ctx: FrameContext) {
    const st = this.story;
    if (!st) return;
    const now = this.now;
    const c = st.kind === 'phoenix' ? this.phoenix : this.dragon;
    if (c && !st.charmed && c.age(ctx.t) > CHARM_AT[st.kind]) {
      // Pip's trick: a spiral of her sparkles closes round it, and it melts into
      // lights that drift away into the distance
      st.charmed = true;
      c.charm(ctx.t);
      ctx.sfx('transform', 0.9);
      ctx.fairy({ kind: 'magic', key: st.kind === 'phoenix' ? 'hat:trick-phoenix' : 'hat:trick-dragon' });
    }
    if (c && st.charmed && c.fade > 0) {
      const at = c.pos;
      const k = ctx.intensity;
      const u = ctx.view.unit;
      // the spiral (pink and gold: Pip's colours), tightening as it works
      const r = u * 0.22 * (0.35 + 0.65 * c.fade);
      for (let i = 0; i < 3; i++) {
        const a = now * 9 + i * ((Math.PI * 2) / 3);
        ctx.particles.spawn({ sprite: starSprite(i ? '#ffc8f0' : '#ffe08a'), x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.7, vx: -Math.sin(a) * 60, vy: Math.cos(a) * 40, size: rand(6, 11), max: rand(0.4, 0.7), twinkle: 12 });
      }
      // and the creature itself becoming lights, which rise and drift far away
      for (let i = 0; i < Math.round(3 * k + 1) * (1 - c.fade + 0.3); i++)
        ctx.particles.spawn({
          sprite: starSprite(st.kind === 'phoenix' ? pick(['#ffd36b', '#ffb05a', '#fff4d6']) : pick(['#ffe8a0', '#bfe8ff', '#ffc8f0'])),
          x: at.x + rand(-1, 1) * u * 0.12,
          y: at.y + rand(-1, 1) * u * 0.1,
          vx: rand(-30, 30) + (at.x < ctx.view.w / 2 ? -25 : 25),
          vy: rand(-110, -50),
          size: rand(3, 7),
          max: rand(2.2, 3.6),
          drag: 0.4,
          twinkle: 6,
        });
    }
    // it is gone: Pip comforts them, they come back and play
    if (!c && st.calmAt < 0) {
      st.calmAt = now;
      ctx.sfx('chime', 0.8);
      ctx.fairy({ kind: 'magic', key: 'hat:reassure' });
      this.animals.forEach((a, i) => {
        if (a.home) {
          a.to = { ...a.home };
          a.home = null;
        }
        // a little while later, each in turn, a happy hop and a heart
        a.nextCute = now + 0.7 + i * 0.35;
        a.nextMove = now + 1.5 + i * 0.3;
      });
    }
    if (st.calmAt >= 0 && now - st.calmAt > 3) this.story = null;
  }

  /** an animal while the story frightens it: watching the creature, crouched and trembling */
  private afraid(a: Animal, dt: number) {
    const c = this.phoenix ?? this.dragon;
    if (c) {
      const p = c.pos;
      const lx = clamp((p.x - a.pos.x) / (a.S * 2), -1, 1);
      const ly = clamp((p.y - (a.pos.y - a.S * 0.7)) / (a.S * 2), -1, 1);
      a.look = { x: lerp(a.look.x, lx, clamp(dt * 8)), y: lerp(a.look.y, ly, clamp(dt * 8)) };
      // the huddlers face the danger; the hiders keep facing in, peeking
      if (this.story?.kind === 'phoenix' && Math.abs(lx) > 0.2) a.facing = Math.sign(lx);
    }
    a.joy = 0;
    a.cute = null;
    // a crouch (a held squash) instead of the usual landing squish
    a.squash = Math.max(a.squash - dt * 4, 0.55 * a.fear);
    if (a.hopT > 0) {
      const k = 1 - a.hopT / 0.5;
      a.hopT -= dt;
      a.pos.y = a.to.y - Math.sin(clamp(k) * Math.PI) * a.hopH;
      if (a.hopT <= 0) a.pos.y = a.to.y;
    }
    // scampering to its spot (quick, for a frightened animal)
    const nx = lerp(a.pos.x, a.to.x, clamp(dt * 3.5));
    a.walk = Math.abs(nx - a.pos.x) / Math.max(dt, 1e-3) / a.S;
    if (a.walk > 0.3) a.facing = Math.sign(nx - a.pos.x) || a.facing;
    a.pos.x = nx;
    if (a.def.motion === 'float' || a.def.motion === 'flutter') a.pos.y = lerp(a.pos.y, a.to.y, clamp(dt * 2));
  }

  update(ctx: FrameContext, active: boolean) {
    this.now = ctx.t / 1000;
    const now = this.now;
    const dt = ctx.dt;
    if (!active) return;
    const hand = ctx.hands.right;
    for (const h of this.heartList) {
      h.age += dt;
      if (h.age < 0) continue;
      h.x += (h.vx + Math.sin((h.age + h.size) * 5) * 22) * dt;
      h.y += h.vy * dt;
    }
    this.heartList = this.heartList.filter((h) => h.age < h.life);

    // ---- the hat: appears over an open right palm and rides on it
    const open = hand && !hand.stale && (hand.features.shape === 'open' || hand.features.shape === 'spread');
    // once summoned, the hat stays on the hand whatever the fingers do (a relaxed
    // or half-closed hand is still holding it); only a lost hand leaves it floating
    const holding = hand && !hand.stale && (open || this.phase !== 'none');
    if (hand && holding) {
      const up = { x: hand.lm[LM.MIDDLE_MCP].x - hand.lm[LM.WRIST].x, y: hand.lm[LM.MIDDLE_MCP].y - hand.lm[LM.WRIST].y };
      const ul = Math.hypot(up.x, up.y) || 1;
      // in-picture hand size (the depth part of palmSize swings as the hand tilts)
      this.handLen = lerp(this.handLen || ul, ul, 0.25);
      // the crown rests on the fingertips, balanced like a magician's hat
      const lift = this.handLen * 1.15;
      const crownFoot = ctx.map({ x: hand.palm.x + (up.x / ul) * lift, y: hand.palm.y + (up.y / ul) * lift });
      const w = clamp(ctx.view.len(this.handLen) * 1.8, ctx.view.unit * 0.16, ctx.view.unit * 0.3);
      this.hatW = lerp(this.hatW, w, 0.2);
      const target = { x: crownFoot.x, y: crownFoot.y - this.hatW * 0.62 };
      if (this.phase === 'none') {
        ctx.gestures.holdProgress = clamp(heldFor(hand, ctx.t) / 600);
        if (heldFor(hand, ctx.t) > 600) {
          this.hatW = w;
          this.summonHat(ctx, target);
        }
      } else this.hatPos = this.posF.filter(target, ctx.t);
    }
    if (this.phase === 'appearing') {
      this.appear = Math.min(1, this.appear + dt / 0.8);
      if (this.appear >= 1) this.phase = 'ready';
    }
    this.glow = Math.max(0, this.glow - dt * 0.9);
    this.shake = Math.max(0, this.shake - dt * 0.35);

    // ---- the wand swing
    const wand = ctx.wand;
    if (wand.ready) {
      const v = Math.hypot(wand.tipVelocity.x, wand.tipVelocity.y) / ctx.view.unit;
      if (v < 0.5) this.swingArmed = true;
      if (this.swingArmed && v > SWING_SPEED && now - this.lastSwingAt > 1.0 && !this.busy && this.phase !== 'none') {
        this.swingArmed = false;
        this.swing(ctx);
      }
    }

    // ---- staged fail
    if (this.phase === 'failing') {
      const e = now - this.failAt;
      if (e < 0.6 && Math.random() < 0.5) popSparkles(ctx, this.hatPos, 2, ['#ffe08a']);
      if (e >= 0.6 && this.broken === 0) {
        this.broken = 0.01;
        ctx.sfx('hat-fail', 1);
        ctx.fairy({ kind: 'fail' });
        for (let i = 0; i < 26 * ctx.intensity + 6; i++)
          ctx.particles.spawn({
            sprite: smokeSprite(),
            x: this.hatPos.x + rand(-this.hatW * 0.3, this.hatW * 0.3),
            y: this.hatPos.y,
            vx: rand(-60, 60),
            vy: rand(-160, -60),
            size: this.hatW * rand(0.5, 1.1),
            grow: 2.4,
            max: rand(1.6, 2.6),
            drag: 0.8,
            additive: false,
            alpha: 0.9,
          });
        // fizzling sparks
        for (let i = 0; i < 30 * ctx.intensity; i++) {
          const a = rand(-Math.PI, 0);
          const s = rand(120, 360);
          ctx.particles.spawn({ sprite: starSprite(pick(['#ffe08a', '#ff9a5a', '#c9a7ff'])), x: this.hatPos.x, y: this.hatPos.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, gravity: 420, size: rand(5, 11), max: rand(0.5, 1.1), twinkle: 14 });
        }
      }
      if (this.broken > 0) this.broken = Math.min(1, this.broken + dt * 3);
      if (e > 3.2) this.phase = 'broken';
    }
    if (this.phase === 'broken' && Math.random() < 0.08 * ctx.intensity)
      ctx.particles.spawn({ sprite: smokeSprite(), x: this.hatPos.x + rand(-10, 10), y: this.hatPos.y, vx: rand(-10, 10), vy: -40, size: this.hatW * 0.4, grow: 2, max: 1.6, additive: false });
    if (this.phase === 'phoenix') {
      this.broken = Math.max(0, this.broken - dt * 1.5); // the phoenix's fire mends the hat
      this.phoenix?.update(ctx);
      if (this.phoenix?.done) {
        this.phoenix = null;
        this.phase = 'ready';
      }
    }
    if (this.phase === 'dragon') {
      this.dragon?.update(ctx);
      if (this.dragon?.done) {
        this.dragon = null;
        this.phase = 'ready';
        // (Pip's own comforting line follows in the story, unless there was no story to tell)
        if (!this.story) ctx.fairy({ kind: 'success' });
      }
    }

    this.storyStep(ctx);

    // ---- the animals
    const scared = !!this.story && this.story.calmAt < 0;
    for (const a of this.animals) a.fear = clamp(a.fear + (scared ? dt * 3 : -dt * 1.2));
    for (const a of this.animals) this.updateAnimal(ctx, a);
    this.animals = this.animals.filter((a) => !(a.state === 'leave' && now - a.t0 > 1.1));
  }

  private updateAnimal(ctx: FrameContext, a: Animal) {
    const now = this.now;
    const dt = ctx.dt;
    const e = now - a.t0;
    const { w } = ctx.view;
    a.joy = Math.max(0, a.joy - dt * 0.6);
    switch (a.state) {
      case 'emerge': {
        // rises out of the hat opening, growing from the hat's magic to full size
        const k = clamp(e / 0.7);
        a.grow = lerp(0.3, 0.55, easeOutBack(k));
        a.pos = { x: this.hatPos.x, y: this.hatPos.y + a.S * a.grow * lerp(0.9, -0.05, easeOutBack(k)) };
        if (k >= 1) {
          a.state = 'jump';
          a.t0 = now;
          a.from = { ...a.pos };
        }
        break;
      }
      case 'jump': {
        // a big leap (or a flight) to its place on the stage
        const dur = 1.0;
        const k = clamp(e / dur);
        const apex = Math.min(a.from.y, a.to.y) - a.S * 0.9;
        const x = lerp(a.from.x, a.to.x, k);
        const y = (1 - k) * (1 - k) * a.from.y + 2 * (1 - k) * k * apex + k * k * a.to.y;
        a.pos = { x, y };
        a.grow = lerp(0.55, 1, clamp(k * 1.4));
        // a real leap: nose up on take-off, nose down for the landing
        const air = a.def.motion === 'float' || a.def.motion === 'flutter';
        a.tilt = air || a.def.facing === 'front' ? 0 : (0.5 - k) * 0.35 * a.facing;
        if (k >= 1) {
          a.state = 'idle';
          a.t0 = now;
          a.tilt = 0;
          a.grow = 1;
          if (!air) this.dust(ctx, a.pos, a.S);
        }
        break;
      }
      case 'idle':
        if (a.fear > 0.05 && this.story && this.story.calmAt < 0) this.afraid(a, dt);
        else this.idle(ctx, a, now, dt, w);
        break;
      case 'leave': {
        const k = clamp(e / 1.0);
        const dir = a.from.x < w / 2 ? -1 : 1;
        a.pos = { x: a.from.x + dir * k * a.S * 3, y: a.from.y - Math.sin(k * Math.PI) * a.S * 1.2 };
        if (k >= 1 && e - dt < 1.0) {
          ctx.sfx('poof', 0.6);
          popSparkles(ctx, a.pos, 16, ['#ffffff', '#ffc8f0']);
        }
        break;
      }
    }
    if (a.state === 'idle') a.tilt = lerp(a.tilt, 0, clamp(dt * 6));
  }

  private idle(ctx: FrameContext, a: Animal, now: number, dt: number, w: number) {
    const m = a.def.motion;
    // ---- what it looks at: a nearby hand, else its nearest friend, else the audience
    let look: Vec2 | null = null;
    let handNear = 0;
    for (const side of ['left', 'right'] as const) {
      const hd = ctx.hands[side];
      if (!hd || hd.stale) continue;
      const p = ctx.map(hd.palm);
      const d = Math.hypot(p.x - a.pos.x, p.y - (a.pos.y - a.S * 0.5));
      if (d < a.S * 2.2) {
        look = p;
        handNear = Math.max(handNear, 1 - d / (a.S * 2.2));
        const speed = Math.hypot(hd.vel.x, hd.vel.y) * ctx.view.scale;
        // a fast hand swooping by startles it into a little jump
        if (speed > ctx.view.unit * 1.2 && a.hopT <= 0 && d < a.S * 1.5) this.hop(a, 1.2);
      }
    }
    if (!look && now < a.peekUntil) look = { x: this.hatPos.x, y: this.hatPos.y - a.S * 0.4 };
    if (!look) {
      let best = Infinity;
      for (const o of this.animals) {
        if (o === a || o.state !== 'idle') continue;
        const d = Math.hypot(o.pos.x - a.pos.x, o.pos.y - a.pos.y);
        if (d < best && d < a.S * 3) {
          best = d;
          look = o.pos;
        }
      }
      // friends nearby sometimes hop together
      if (look && Math.random() < 0.003) this.hop(a, 0.6);
      // and the fluffy ones nuzzle: both bounce and a heart floats up
      if (look && a.def.fluffy && best < a.S * 1.6 && !a.cute && Math.random() < 0.0015) {
        this.startCute(a, 'bounce', now);
        this.hearts(a, 1);
        const friend = this.animals.find((o) => o.pos === look);
        if (friend && friend.state === 'idle' && !friend.cute) this.startCute(friend, 'bounce', now);
      }
    }
    const lx = look ? clamp((look.x - a.pos.x) / (a.S * 2), -1, 1) : 0;
    const ly = look ? clamp((look.y - (a.pos.y - a.S * 0.7)) / (a.S * 2), -1, 1) : 0.2;
    a.look = { x: lerp(a.look.x, lx, clamp(dt * 6)), y: lerp(a.look.y, ly, clamp(dt * 6)) };
    if (handNear > 0.3) a.joy = Math.max(a.joy, handNear);
    // ---- a hand arrives: it notices, gives a happy hop and a little heart
    const near = handNear > 0.25;
    if (near && !a.noticed) {
      if (a.hopT <= 0 && m !== 'float' && m !== 'flutter') this.hop(a, 0.8);
      else this.startCute(a, 'wiggle', now);
      this.hearts(a, 3);
    }
    a.noticed = near ? true : handNear < 0.1 ? false : a.noticed;
    // ---- cute little things it does on its own
    a.squash = Math.max(0, a.squash - dt * 4);
    if (a.cute) {
      a.cuteT += dt;
      if (a.cuteT >= CUTE_DUR[a.cute]) {
        if (a.cute === 'bounce' || a.cute === 'spin') this.hearts(a, 2);
        a.cute = null;
      }
    } else if (now > a.nextCute && a.hopT <= 0 && a.walk < 0.25) {
      a.nextCute = now + rand(3, 6.5);
      const kinds: CuteKind[] = m === 'float' || m === 'flutter' ? ['spin', 'wiggle', 'tilt'] : m === 'stomp' ? ['tilt', 'wiggle', 'bounce'] : ['tilt', 'bounce', 'wiggle', 'peek', 'bounce'];
      this.startCute(a, pick(kinds), now);
    }
    if (Math.abs(lx) > 0.2) a.facing = Math.sign(lx);

    // ---- its own way of moving
    if (m === 'float' || m === 'flutter') {
      const t = now + a.seed;
      const amp = m === 'flutter' ? a.S : a.S * 0.8;
      const target = { x: a.to.x + Math.sin(t * 0.5) * amp, y: a.to.y + Math.sin(t * (m === 'flutter' ? 1.7 : 0.9)) * a.S * 0.35 };
      const nx = lerp(a.pos.x, target.x, clamp(dt * 2));
      if (Math.abs(nx - a.pos.x) > 0.2) a.facing = Math.sign(nx - a.pos.x);
      a.pos = { x: nx, y: lerp(a.pos.y, target.y, clamp(dt * 2)) };
      // the whale blows a little fountain now and then
      if (a.def.id === 'whale' && Math.random() < 0.006) this.spout(ctx, a);
      // the moon-puff and the winged kitten leave a soft trail of sparkles
      if (a.def.fluffy && Math.random() < dt * (a.def.id === 'moonpuff' ? 5 : 3) * (a.shiny ? 2 : 1))
        ctx.particles.spawn({
          sprite: glowSprite(a.def.id === 'moonpuff' ? '#e6dcff' : '#ffe6f6'),
          x: a.pos.x - a.facing * a.S * 0.25 + rand(-0.1, 0.1) * a.S,
          y: a.pos.y - a.S * rand(0.3, 0.6),
          vx: rand(-12, 12),
          vy: rand(6, 22),
          size: rand(3, 6),
          max: rand(0.8, 1.3),
          twinkle: 1,
        });
    } else {
      if (a.hopT > 0) {
        const k = 1 - a.hopT / 0.5;
        a.hopT -= dt;
        a.pos.y = a.to.y - Math.sin(clamp(k) * Math.PI) * a.hopH;
        if (a.hopT <= 0) {
          a.pos.y = a.to.y;
          a.squash = 1; // a soft squish as it lands
        }
      } else if (now > a.nextMove) {
        a.nextMove = now + rand(1.6, 3.5);
        // hoppers hop about, trotters and waddlers wander a few steps,
        // the big ones amble slowly (and sometimes just stay put)
        // (the fluffy trotters sometimes get the zoomies and dash across)
        const zoom = a.def.fluffy && m === 'trot' && Math.random() < 0.3 ? 2.4 : 1;
        const step = (m === 'hop' ? 0.9 : m === 'trot' ? 0.7 : m === 'waddle' ? 0.5 : 0.4) * zoom * a.S * (Math.random() < 0.5 ? -1 : 1);
        if (m !== 'stomp' || Math.random() < 0.6) {
          const half = halfWidth(a.def, a.S) + 8;
          a.to = { x: clamp(a.to.x + step, half, w - half), y: a.to.y };
          a.facing = Math.sign(step);
        }
        if (m === 'hop') this.hop(a, 1);
      }
      const speed = m === 'stomp' ? 1.2 : m === 'waddle' ? 2 : 3;
      const nx = lerp(a.pos.x, a.to.x, clamp(dt * speed));
      a.walk = Math.abs(nx - a.pos.x) / Math.max(dt, 1e-3) / a.S;
      a.pos.x = nx;
    }
    // ---- a shiny one twinkles wherever it goes
    if (a.shiny && Math.random() < dt * 4)
      ctx.particles.spawn({ sprite: starSprite(pick(['#ff9ad5', '#ffe48a', '#9ff3ff', '#c9a7ff'])), x: a.pos.x + rand(-0.3, 0.3) * a.S, y: a.pos.y - a.S * rand(0.2, 0.9), vx: rand(-10, 10), vy: rand(-30, -10), size: rand(4, 8), max: rand(0.6, 1), additive: true });
    // ---- calling out now and then
    if (now > a.nextCall) {
      a.nextCall = now + rand(7, 14);
      a.callUntil = now + 0.7;
      sound.animal(voiceOf(a.def), 0.55);
    }
  }

  private startCute(a: Animal, kind: CuteKind, now: number) {
    a.cute = kind;
    a.cuteT = 0;
    a.nextCute = Math.max(a.nextCute, now + 2.5);
    a.joy = Math.max(a.joy, 0.7);
  }

  private hearts(a: Animal, n: number) {
    for (let i = 0; i < n && this.heartList.length < 40; i++)
      this.heartList.push({
        x: a.pos.x + rand(-0.25, 0.25) * a.S,
        y: a.pos.y - a.S * a.grow * rand(0.85, 1.05),
        vx: rand(-18, 18),
        vy: rand(-70, -45),
        age: -i * 0.12,
        life: rand(1.3, 1.8),
        size: Math.max(14, a.S * rand(0.15, 0.2)),
        hue: pick(['#ff6f9c', '#ff8fb6', '#ffb3cf', '#ff5f8a']),
      });
  }

  private hop(a: Animal, height: number) {
    a.hopT = 0.5;
    a.hopH = a.S * 0.3 * height;
    a.joy = 1;
  }

  private dust(ctx: FrameContext, p: Vec2, S: number) {
    for (let i = 0; i < 6 * ctx.intensity + 2; i++)
      ctx.particles.spawn({ sprite: smokeSprite(), x: p.x + rand(-S * 0.3, S * 0.3), y: p.y, vx: rand(-60, 60), vy: rand(-30, -5), size: S * 0.3, grow: 1.6, max: 0.6, additive: false, alpha: 0.6 });
  }

  private spout(ctx: FrameContext, a: Animal) {
    for (let i = 0; i < 14; i++)
      ctx.particles.spawn({
        sprite: glowSprite('#bfe3ff'),
        x: a.pos.x + a.facing * a.S * 0.1,
        y: a.pos.y - a.S * 0.68,
        vx: rand(-40, 40),
        vy: rand(-220, -140),
        gravity: 380,
        size: rand(4, 8),
        max: 0.8,
      });
  }

  // ------------------------------------------------------------ render
  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active) return;
    const now = this.now;
    // the hat (with its shake when the magic misfires)
    if (this.phase !== 'none') {
      const shake = this.phase === 'failing' && !ctx.reducedMotion ? Math.sin(now * 60) * this.hatW * 0.05 * clamp((now - this.failAt) / 0.3) * (1 - clamp((now - this.failAt - 1.5) / 1.5)) : 0;
      if (this.glow > 0.05) radialGlow(g, this.hatPos.x, this.hatPos.y, this.hatW * 1.2, '#c9a7ff', 0.4 * this.glow);
      g.save();
      g.translate(this.hatPos.x + shake, this.hatPos.y);
      g.rotate(shake * 0.004 + this.broken * 0.12);
      drawTopHat(g, this.hatW, { appear: this.appear, glow: Math.max(this.glow, this.phase === 'ready' ? 0.25 : 0), broken: this.broken, time: now });
      g.restore();
    }
    // animals, back to front
    const sorted = [...this.animals].sort((a, b) => a.pos.y - b.pos.y);
    for (const a of sorted) this.renderAnimal(g, ctx, a, now);
    this.renderHearts(g);
    this.phoenix?.render(g, ctx);
    this.dragon?.render(g, ctx);
  }

  private renderHearts(g: CanvasRenderingContext2D) {
    for (const h of this.heartList) {
      if (h.age < 0) continue;
      const k = h.age / h.life;
      const a = Math.min(1, h.age * 6) * (1 - k * k);
      const s = h.size * (0.6 + Math.min(1, h.age * 4) * 0.4);
      g.save();
      g.translate(h.x, h.y);
      g.rotate(Math.sin(h.age * 4 + h.size) * 0.25);
      g.globalAlpha = a;
      heartPath(g, s);
      g.shadowColor = h.hue;
      g.shadowBlur = s * 0.6;
      g.fillStyle = h.hue;
      g.fill();
      g.shadowBlur = 0;
      // a little shine
      g.globalAlpha = a * 0.7;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(-s * 0.2, -s * 0.2, s * 0.09, s * 0.06, -0.6, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  private renderAnimal(g: CanvasRenderingContext2D, ctx: FrameContext, a: Animal, now: number) {
    const def = a.def;
    const img = def.fluffy ? null : animalPhoto(def.id as PhotoId);
    const H = a.S * a.grow;
    const W = (H * def.w) / def.h;
    const air = def.motion === 'float' || def.motion === 'flutter';
    const fade = a.state === 'leave' ? 1 - clamp((now - a.t0 - 0.7) / 0.35) : 1;
    const t = now + a.seed;
    // ---- how a real body moves: breathing, a gait, a waddle, a glide
    let bob = 0;
    let tilt = a.tilt;
    if (air) {
      bob = Math.sin(t * (def.motion === 'flutter' ? 1.8 : 1.1)) * H * 0.04;
      tilt += Math.sin(t * 0.9) * (def.motion === 'flutter' ? 0.06 : 0.04);
    } else if (a.state === 'idle' && a.hopT <= 0) {
      const gait = clamp(a.walk * 2);
      const step = t * (def.motion === 'stomp' ? 5 : 9);
      bob = -Math.abs(Math.sin(step)) * H * 0.025 * gait;
      if (def.motion === 'waddle') tilt += Math.sin(step) * 0.07 * Math.max(gait, 0.15);
    }
    let breathe = 1 + Math.sin(t * (def.size > 0.24 ? 1.6 : 2.6)) * 0.012;
    // ---- the cute things: a head tilt, a happy bounce, a wiggle, a peek-a-boo, a twirl
    let sx = 1;
    if (a.state === 'idle' && a.cute && !ctx.reducedMotion) {
      const k = clamp(a.cuteT / CUTE_DUR[a.cute]);
      const env = Math.sin(k * Math.PI);
      switch (a.cute) {
        case 'tilt':
          // a curious tilt to one side, a pause, then back ("who, me?")
          tilt += Math.sin(k * Math.PI) * 0.16 * (a.seed % 2 < 1 ? 1 : -1);
          break;
        case 'bounce': {
          // two little happy bounces, squishing on each landing
          const ph = (k * 2) % 1;
          bob -= Math.sin(ph * Math.PI) * H * 0.09;
          if (ph < 0.12 || ph > 0.92) breathe *= 0.94;
          break;
        }
        case 'wiggle':
          tilt += Math.sin(k * Math.PI * 6) * 0.09 * env;
          sx *= 1 + Math.sin(k * Math.PI * 6) * 0.03 * env;
          break;
        case 'peek':
          // ducks down as if hiding, then pops back up with a stretch
          breathe *= k < 0.55 ? 1 - Math.sin((k / 0.55) * Math.PI) * 0.16 : 1 + Math.sin(((k - 0.55) / 0.45) * Math.PI) * 0.07;
          break;
        case 'spin':
          // a twirl in the air (a flip of the photo through a squeeze)
          sx *= Math.cos(k * Math.PI * 2);
          bob -= env * H * 0.06;
          break;
      }
    }
    // trembling with fright
    if (a.fear > 0.05 && !ctx.reducedMotion) tilt += Math.sin(t * 46) * 0.035 * a.fear;
    if (a.squash > 0 && !ctx.reducedMotion) {
      breathe *= 1 - a.squash * 0.07;
      sx *= 1 + a.squash * 0.05;
    }
    // ---- a soft contact shadow, so it sits in the room (shrinks as it leaves the floor)
    if (!air && a.state !== 'emerge') {
      const ground = a.state === 'idle' ? a.to.y : Math.max(a.pos.y, a.to.y);
      const lift = clamp((ground - a.pos.y) / (a.S * 0.8));
      g.save();
      g.globalAlpha = 0.42 * fade * (1 - lift * 0.6) * a.grow;
      g.translate(a.pos.x, ground);
      g.scale(1, 0.18);
      const r = W * 0.48 * (1 - lift * 0.3);
      const sh = g.createRadialGradient(0, 0, 0, 0, 0, r);
      sh.addColorStop(0, 'rgba(0,0,0,0.85)');
      sh.addColorStop(0.6, 'rgba(0,0,0,0.35)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
    }
    g.save();
    if (a.state === 'emerge') {
      // only the part above the hat's rim is visible: it is climbing out
      g.beginPath();
      g.rect(0, 0, ctx.view.w, this.hatPos.y + this.hatW * 0.04);
      g.clip();
    }
    // the hat's magic still clings to it as it comes out
    const magic = a.state === 'emerge' ? 1 : a.state === 'jump' ? 1 - clamp((now - a.t0) / 0.8) : 0;
    if (magic > 0.02) radialGlow(g, a.pos.x, a.pos.y - H * 0.5, H * 1.1, '#e9d8ff', 0.35 * magic * fade);
    g.globalAlpha = fade;
    g.translate(a.pos.x, a.pos.y + bob);
    g.rotate(tilt);
    // flip a side-on photo so the animal faces where it is going
    const flip = def.facing === 'front' ? 1 : def.facing === 'left' ? -a.facing : a.facing;
    g.scale(flip * sx, breathe);
    if (def.fluffy) {
      // a shiny one glows through the colours of the rainbow
      if (a.shiny) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.5 + 0.2 * Math.sin(t * 4);
        const sr = H * 0.9;
        g.drawImage(glowSprite(`hsl(${((t * 90) % 360).toFixed(0)},90%,70%)`), -sr, -H * 0.5 - sr, sr * 2, sr * 2);
        g.restore();
      }
      // a living puppet: one unit is its height
      g.scale(H, H);
      drawFluffy(g, def.id as FluffyId, {
        t,
        gait: a.state === 'idle' ? clamp(a.walk * 2) : 0,
        air: a.state === 'jump' ? Math.sin(clamp((now - a.t0) / 1.0) * Math.PI) : a.hopT > 0 ? 0.7 : 0,
        lookX: a.look.x * flip,
        lookY: a.look.y,
        joy: a.joy,
        fear: a.fear,
        earWiggle: a.cute === 'wiggle' ? Math.sin(clamp(a.cuteT / CUTE_DUR.wiggle) * Math.PI) : a.noticed ? 0.3 : 0,
        flying: air,
        still: ctx.reducedMotion || a.state === 'emerge',
        seed: a.seed,
      });
    } else if (img) {
      g.imageSmoothingQuality = 'medium';
      // the body itself moves: the head nods and looks about, the chest breathes, the tail end wags
      const still = ctx.reducedMotion || a.state === 'emerge';
      const lookX = a.look.x * flip;
      const body = { t, gait: a.state === 'idle' ? clamp(a.walk * 2) : a.state === 'jump' ? 1 : 0, lookX, lookY: a.look.y, joy: a.joy, still };
      drawLiving(g, img, def, W, H, body);
      if (magic > 0.02) {
        // a glow over the fur that fades as the magic lets go
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = fade * magic * 0.35;
        drawLiving(g, img, def, W, H, body);
      }
    }
    g.restore();
    // a little "!" over a frightened animal's head
    if (a.fear > 0.3 && a.state === 'idle') {
      g.save();
      g.globalAlpha = clamp((a.fear - 0.3) / 0.3) * fade;
      g.fillStyle = '#fff6e0';
      g.strokeStyle = 'rgba(40,20,10,0.8)';
      g.lineWidth = Math.max(2, H * 0.025);
      g.font = `700 ${Math.round(Math.max(16, H * 0.28))}px Georgia, serif`;
      g.textAlign = 'center';
      const y = a.pos.y - H * 1.08 + Math.sin(now * 12 + a.seed) * H * 0.02;
      g.strokeText('!', a.pos.x, y);
      g.fillText('!', a.pos.x, y);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const wandSide = ctx.settings.wandHand;
    const focus = this.phase !== 'none' ? { x: this.hatPos.x, y: this.hatPos.y, r: this.hatW * 0.7 } : null;
    const base = { focus };
    if (this.phase === 'none') {
      const h = ctx.hands.right;
      const expect = { side: 'right' as const, shapes: ['open' as const, 'spread' as const], label: 'right palm open' };
      if (!h) return { ...base, step: 0, text: 'Open your RIGHT palm toward the camera to summon the hat', progress: null, expect };
      return { ...base, step: 0, text: 'Hold your right palm open… the hat is appearing', progress: ctx.gestures.holdProgress, expect };
    }
    if (!ctx.wand.ready) {
      const expect = { side: wandSide, shapes: ['point' as const], label: `${wandSide} index finger: draw a circle` };
      if (ctx.wand.phase === 'materialising') return { ...base, step: 1, text: 'The wand is materialising…', progress: 1 };
      return { ...base, step: 1, text: `Now summon the wand: ${wandSide} index finger, draw a circle in the air`, progress: ctx.wand.pointer ? ctx.wand.progress : null, expect };
    }
    switch (this.phase) {
      case 'failing':
        return { ...base, step: 2, text: 'Uh-oh… something is wrong with the hat!', progress: null };
      case 'broken':
        return { ...base, step: 3, text: 'The hat is broken! Swing the wand once more to fix it…', progress: null };
      case 'phoenix':
        return { ...base, step: 3, text: this.story?.charmed ? 'Pip plays a trick: the phoenix becomes a far-away star…' : 'A PHOENIX rises from the hat! The animals are frightened…', progress: null };
      case 'dragon':
        return { ...base, step: 3, text: this.story?.charmed ? 'Pip plays a trick: the dragon melts into distant lights…' : 'Here be a DRAGON! The animals run and hide!', progress: null };
    }
    if (this.story && this.story.calmAt >= 0) return { ...base, step: 3, text: 'Safe again! The animals come out to play', progress: null };
    const k = this.swings % CYCLE;
    if (this.swings >= CYCLE && k < FAIL_AFTER) return { ...base, step: 3, done: true, text: 'Keep swinging! The hat’s story starts over in a few swings', progress: null };
    if (k > FAIL_AFTER + 2) return { ...base, step: 3, done: true, text: 'Bravo! Swing again for more animals — or Reset (R) to replay the whole show', progress: null };
    if (k === FAIL_AFTER + 2) return { ...base, step: 3, text: 'The hat is rumbling… swing the wand one more time!', progress: null };
    return { ...base, step: 2, text: `Swing the wand quickly to pull an animal out of the hat (${this.animals.length} on stage)`, progress: null };
  }
}
