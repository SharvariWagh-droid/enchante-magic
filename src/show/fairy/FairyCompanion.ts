import type { Vec2 } from '../../core/math';
import { clamp, lerp } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { bubbleSprite, drawPip } from './pipArt';
import type { HandSide, TrackedHand } from '../../vision/types';
import { heldFor } from '../../vision/HandTracker';
import type { FrameContext, TrickStatus } from '../types';
import { ScriptedPersonality, type FairyCue, type FairyLine, type FairyMode, type FairyMood, type FairyPersonality, type PlacementIssue } from './personality';
import { PipMemory } from './pipMemory';

/**
 * Pip, the fairy companion: a small character drawn on the stage canvas.
 *
 * Cheap by design: her dress, hair and wings are pre-rendered once per size;
 * each frame only blits a few sprites, draws a handful of tiny face strokes
 * and emits a sprinkle of pooled particles.
 *
 * WHAT she says comes from a swappable FairyPersonality (personality.ts);
 * this class decides where she flies, how she moves and when she reacts.
 */

type Activity = 'arrive' | 'hover' | 'perch' | 'visit' | 'poke' | 'celebrate' | 'laugh' | 'surprise' | 'guide' | 'whisper';

interface Circle {
  x: number;
  y: number;
  r: number;
}
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface FairyFrameInfo {
  /** latest status of the selected spell */
  status: TrickStatus | null;
  /** stage rectangles the fairy must never cover (instruction ribbon, meters…) */
  avoid: Rect[];
  cameraLive: boolean;
  /** the selected spell is cast with both hands */
  bothHands?: boolean;
  /** stage text her speech bubble must not cover (the spell's title card) */
  bubbleBlock?: Rect[];
}

interface ShownLine {
  text: string;
  lines: string[];
  w: number;
  t0: number;
  until: number;
}

const PRIORITY: Record<FairyCue['kind'], number> = {
  help: 9,
  mode: 9,
  success: 8,
  fail: 8,
  ghost: 8,
  awaken: 9,
  universe: 8,
  dragon: 8,
  rose: 8,
  prank: 10,
  mirror: 8,
  umbrella: 8,
  lantern: 8,
  vanish: 8,
  magic: 8,
  hello: 7,
  animal: 6,
  legend: 8,
  'wrong-hand': 6,
  'rotate-wrist': 6,
  struggle: 5,
  step: 5,
  'flower-transform': 4,
  'spell-change': 4,
  'no-hands': 3,
  placement: 6,
  poke: 2,
  idle: 1,
};

/** the mirror's fortune is read at once, whatever she was saying; a guardian's big
 *  moments rank with the awakening itself (they may follow its lines once heard) */
const prio = (c: FairyCue) => (c.kind === 'magic' && (c.key.startsWith('mirror:fortune') || c.key.startsWith('show:') || c.key.startsWith('guardian:')) ? 9 : PRIORITY[c.kind]);

const TAU = Math.PI * 2;

export class FairyCompanion {
  mode: FairyMode = 'mischief';
  /** she is busy with something of her own (a prank): no automatic nags */
  busy = false;
  /** (remembers between visits, in this browser: see pipMemory.ts) */
  personality: FairyPersonality = new ScriptedPersonality(Math.random, new PipMemory());

  /** the spell now on stage (she remembers which spells were finished this visit) */
  spellNow(spell: string) {
    this.personality.noteSpell?.(spell);
  }
  /** called when the spoken line changes (DOM mirror for screen readers) */
  onLine: ((text: string | null) => void) | null = null;
  /** sound hook (set by the engine) */
  onSound: ((name: 'giggle' | 'poke' | 'chirp' | 'gasp') => void) | null = null;
  /** Guide Mode demonstration card on/off (the UI shows the gesture animation next to her) */
  onDemo: ((on: boolean) => void) | null = null;
  private demoUntil = 0;
  /** where the demo card sits on the stage (bottom-left), in stage px */
  static readonly DEMO_CARD = { left: 14, bottom: 84, w: 210, h: 205 };

  pos: Vec2 = { x: -80, y: 120 };
  private vel: Vec2 = { x: 0, y: 0 };
  private target: Vec2 = { x: 0, y: 0 };
  private home: Vec2 | null = null;
  private homeUntil = 0;
  private activity: Activity = 'arrive';
  private actT0 = 0;
  private actUntil = 0;
  private actAnchor: Vec2 = { x: 0, y: 0 };
  private facing = 1;
  private flap = 0;
  private depth = 1; // >1 = closer to the "glass" (poke)
  private mood: FairyMood = 'happy';
  private moodUntil = 0;
  private blinkAt = 2;
  private time = 0;
  private S = 60;
  private sitting = 0;
  private look: Vec2 = { x: 0, y: 0 };
  private line: ShownLine | null = null;
  private pending: FairyCue[] = [];
  private ripples: { x: number; y: number; t0: number }[] = [];
  private guideMark: { x: number; y: number; until: number; label: string } | null = null;
  /** the head she whispers to (Ghost spell), stage px */
  private whisperAt: { x: number; y: number; r: number } | null = null;
  private avoidCircles: Circle[] = [];
  /** the tracked face (stage px), which her speech bubble must not cover */
  private faceCircle: Circle | null = null;
  /** what her speech bubble must not cover: the face, and the spell's magical object */
  private bubbleAvoid: Circle[] = [];
  /** where her bubble sits beside her, kept while it fits */
  private bubbleSlot: 'above' | 'left' | 'right' | 'below' = 'above';
  private bubblePos: { x: number; y: number } | null = null;
  private avoidRects: Rect[] = [];
  private bubbleBlock: Rect[] = [];
  private lastSpokeAt = 0;
  private started = false;
  // automatic cue tracking
  private lastStep = -1;
  private lastDone = false;
  private stepSince = 0;
  private handsGoneSince: number | null = null;
  private lastStatus: TrickStatus | null = null;
  /** Guide mode: when to explain the current step, and the last step explained */
  private guideSayAt: number | null = null;
  private guideSaid = '';
  /** how long the voice takes for a line, ms (the caption stays at least that long) */
  voiceMs: ((text: string) => number) | null = null;

  // ------------------------------------------------------------ API
  cue(c: FairyCue) {
    this.pending.push(c);
  }

  setMode(m: FairyMode) {
    if (m === this.mode) return;
    this.mode = m;
    this.line = null;
    this.guideMark = null;
    this.guideSaid = '';
    this.guideSayAt = m === 'guide' ? this.time + 4.5 : null;
    if (this.activity === 'poke' || this.activity === 'visit') this.setActivity('hover', 0);
    this.cue({ kind: 'mode', mode: m });
    if (m === 'guide') this.demo(7);
    else {
      this.demoUntil = 0;
      this.onDemo?.(false);
    }
  }

  toggleMode() {
    this.setMode(this.mode === 'mischief' ? 'guide' : 'mischief');
  }

  /** hover beside something for a while (her pranks) */
  visit(at: { x: number; y: number; r: number }, seconds: number) {
    this.whisperAt = at;
    this.setActivity('whisper', seconds);
  }

  /** her touchable radius, in stage px */
  get radius() {
    return this.S * 0.55 * this.depth;
  }

  /** stage CSS px → is the pointer on her? */
  hitTest(x: number, y: number) {
    const r = this.S * 0.55 * this.depth;
    return Math.hypot(x - this.pos.x, y - (this.pos.y - this.S * 0.05)) < r;
  }

  /** the user explicitly asked for help: say the current instruction (allowed in both modes) */
  requestHelp() {
    const s = this.lastStatus;
    const text = s?.text ?? 'Pick a spell from the library, then follow the steps on the right.';
    this.cue({ kind: 'help', instruction: text });
    if (s?.expect) this.markGuide(s.expect.side, s.expect.label, 4.5);
    this.demo(7);
  }

  /** show the gesture demonstration card for a few seconds; she flies beside it */
  demo(seconds: number) {
    this.demoUntil = this.time + seconds;
    this.onDemo?.(true);
  }

  get demoing() {
    return this.time < this.demoUntil;
  }

  /** what she is saying right now (for tests / the DOM mirror) */
  get currentLine() {
    return this.line?.text ?? null;
  }
  get currentActivity() {
    return this.activity;
  }

  reset() {
    this.lastStep = -1;
    this.lastDone = false;
    this.stepSince = this.time;
    this.guideMark = null;
    // the old spell's words end with the spell: no stale hint about a gesture that no longer applies
    this.line = null;
    this.onLine?.(null);
    this.lineKind = null;
    this.pending = [];
    this.lastStatus = null;
    this.guideSayAt = null;
    this.guideSaid = '';
    this.handsGoneSince = null;
    this.place = null;
    this.whisperAt = null;
  }

  // ------------------------------------------------------------ update
  update(ctx: FrameContext, info: FairyFrameInfo) {
    const dt = ctx.dt;
    this.time = ctx.t / 1000;
    const now = this.time;
    const v = ctx.view;
    this.S = clamp(v.unit * 0.15, 66, 140);
    if (!this.started) {
      this.started = true;
      this.pos = { x: v.w + this.S, y: v.h * 0.2 };
      this.stepSince = now;
      this.setActivity('arrive', 1.6);
      this.cue({ kind: 'hello' });
    }
    this.collectObstacles(ctx, info);
    this.autoCues(ctx, info);
    this.drainCues(ctx);

    // ---- choose / advance the activity
    if (now > this.actUntil) this.nextActivity(ctx, info);
    this.steer(ctx, info);

    // ---- physics: a soft spring toward the target, with a speed cap
    const k = this.activity === 'celebrate' ? 60 : 14;
    const c = 2 * Math.sqrt(k) * 0.85;
    this.vel.x += ((this.target.x - this.pos.x) * k - this.vel.x * c) * dt;
    this.vel.y += ((this.target.y - this.pos.y) * k - this.vel.y * c) * dt;
    const vmax = v.unit * (this.activity === 'celebrate' ? 3.5 : 1.6);
    const sp = Math.hypot(this.vel.x, this.vel.y);
    if (sp > vmax) {
      this.vel.x *= vmax / sp;
      this.vel.y *= vmax / sp;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    if (Math.abs(this.vel.x) > 25) this.facing = lerp(this.facing, Math.sign(this.vel.x), clamp(dt * 6));

    // sitting when perched and arrived
    const arrived = Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.y) < this.S * 0.25;
    this.sitting = lerp(this.sitting, this.activity === 'perch' && arrived ? 1 : 0, clamp(dt * 5));
    this.flap += dt * lerp(24, 4, this.sitting);
    const wantDepth = this.activity === 'poke' ? this.pokeDepth(now) : 1;
    this.depth = lerp(this.depth, wantDepth, clamp(dt * 8));

    // blink
    if (now > this.blinkAt + 0.14) this.blinkAt = now + 2 + Math.random() * 3.5;
    if (now > this.moodUntil) this.mood = this.mode === 'guide' ? 'helpful' : 'happy';
    if (this.line && now > this.line.until) {
      this.line = null;
      this.onLine?.(null);
    }

    // where she looks: the user's hands, else the camera
    const h = ctx.hands.right ?? ctx.hands.left;
    this.look = h ? ctx.map(h.palm) : { x: v.w / 2, y: v.h / 2 };
    if (this.activity === 'whisper' && this.whisperAt) {
      // eyes dart between the magician and "whatever is behind them"
      const a = this.whisperAt;
      this.look = Math.sin(now * 2.2) > 0 ? { x: a.x, y: a.y } : { x: a.x < v.w / 2 ? v.w : 0, y: a.y - a.r };
    }

    // fairy dust
    const moving = Math.min(1, sp / (v.unit * 0.6));
    const rate = (6 + 34 * moving) * ctx.intensity * (1 - this.sitting * 0.8);
    if (Math.random() < rate * dt) {
      const tip = this.wandTip();
      const bubble = Math.random() < 0.06;
      if (bubble) {
        ctx.particles.spawn({
          sprite: bubbleSprite(),
          x: tip.x,
          y: tip.y,
          vx: -this.vel.x * 0.05 + (Math.random() - 0.5) * 16,
          vy: -12 - Math.random() * 14,
          size: this.S * (0.07 + Math.random() * 0.07),
          max: 1.6 + Math.random(),
          additive: false,
        });
      } else
      ctx.particles.spawn({
        sprite: starSprite(Math.random() < 0.6 ? '#ffb3e0' : '#ffe9a8'),
        x: tip.x + (Math.random() - 0.5) * 4,
        y: tip.y + (Math.random() - 0.5) * 4,
        vx: -this.vel.x * 0.1 + (Math.random() - 0.5) * 20,
        vy: -this.vel.y * 0.1 + 10 + Math.random() * 20,
        size: this.S * (0.05 + Math.random() * 0.08),
        max: 0.7 + Math.random() * 0.6,
        grow: 0.3,
        gravity: 30,
        twinkle: 10,
        vrot: (Math.random() - 0.5) * 6,
      });
    }
    this.ripples = this.ripples.filter((r) => now - r.t0 < 0.9);
    if (this.guideMark && now > this.guideMark.until) this.guideMark = null;
    if (this.demoUntil && now > this.demoUntil) {
      this.demoUntil = 0;
      this.onDemo?.(false);
    }
  }

  private collectObstacles(ctx: FrameContext, info: FairyFrameInfo) {
    const circles: Circle[] = [];
    for (const side of ['left', 'right'] as const) {
      const h = ctx.hands[side];
      if (!h || h.stale) continue;
      const p = ctx.map(h.palm);
      circles.push({ x: p.x, y: p.y, r: ctx.view.len(h.size) * 2.1 + this.S * 0.5 });
    }
    if (ctx.head) {
      const p = ctx.map(ctx.head.center);
      circles.push({ x: p.x, y: p.y, r: ctx.view.len(ctx.head.width) * 0.7 + this.S * 0.4 });
    }
    const face = ctx.face.info;
    this.faceCircle = null;
    if (face) {
      const p = ctx.map(face.center);
      const r = ctx.view.len(Math.max(face.width, face.height)) * 0.8;
      this.faceCircle = { x: p.x, y: p.y + r * 0.1, r };
      // never sit on the magician's face (the face filters live there) — except to whisper
      if (this.activity !== 'whisper') circles.push({ x: p.x, y: p.y, r: r + this.S * 0.6 });
    }
    const f = info.status?.focus;
    if (f) circles.push({ x: f.x, y: f.y, r: f.r + this.S * 0.4 });
    this.bubbleAvoid = [];
    if (this.faceCircle) this.bubbleAvoid.push(this.faceCircle);
    if (f) this.bubbleAvoid.push({ x: f.x, y: f.y, r: f.r });
    this.avoidCircles = circles;
    this.avoidRects = info.avoid;
    this.bubbleBlock = info.bubbleBlock ?? [];
  }

  /** how much a stage point is in the way of something (0 = free) */
  private blocked(p: Vec2) {
    let b = 0;
    for (const c of this.avoidCircles) {
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < c.r) b += 1 - d / c.r + 0.5;
    }
    const m = this.S * 0.5;
    for (const r of this.avoidRects) if (p.x > r.x0 - m && p.x < r.x1 + m && p.y > r.y0 - m && p.y < r.y1 + m) b += 2;
    return b;
  }

  private pickHome(ctx: FrameContext): Vec2 {
    const { w, h } = ctx.view;
    const cands: [number, number][] = [
      [0.88, 0.2],
      [0.12, 0.22],
      [0.92, 0.46],
      [0.08, 0.46],
      [0.78, 0.12],
      [0.22, 0.12],
      [0.9, 0.7],
      [0.1, 0.7],
    ];
    let best: Vec2 = { x: w * 0.88, y: h * 0.2 };
    let bestScore = Infinity;
    for (const [fx, fy] of cands) {
      const p = { x: w * fx, y: h * fy };
      // prefer free spots, then staying near where she already is, with a bit of whim
      const score = this.blocked(p) * 10 + Math.hypot(p.x - this.pos.x, p.y - this.pos.y) / ctx.view.unit + Math.random() * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private perchSpot(ctx: FrameContext): Vec2 {
    const { w, h } = ctx.view;
    const S = this.S;
    // she sits on the edge of the camera frame: a bottom or top corner
    const spots: Vec2[] = [
      { x: w * 0.1, y: h - S * 0.36 },
      { x: w * 0.9, y: h - S * 0.36 },
      { x: w * 0.14, y: S * 0.38 },
      { x: w * 0.86, y: S * 0.38 },
    ].filter((p) => this.blocked(p) === 0);
    return spots.length ? spots[Math.floor(Math.random() * spots.length)] : this.pickHome(ctx);
  }

  private setActivity(a: Activity, seconds: number) {
    this.activity = a;
    this.actT0 = this.time;
    this.actUntil = this.time + seconds;
    this.actAnchor = { ...this.pos };
  }

  private nextActivity(ctx: FrameContext, info: FairyFrameInfo) {
    const r = Math.random();
    const mischief = this.mode === 'mischief';
    const focus = info.status?.focus;
    if (this.activity !== 'hover') {
      this.home = this.pickHome(ctx);
      this.homeUntil = this.time + 8 + Math.random() * 6;
      this.setActivity('hover', 6 + Math.random() * 6);
      return;
    }
    if (focus && mischief && r < 0.35) this.setActivity('visit', 5 + Math.random() * 3);
    else if (r < (mischief ? 0.6 : 0.45)) {
      this.home = this.perchSpot(ctx);
      this.setActivity('perch', 8 + Math.random() * 8);
    } else if (mischief && r < 0.72 && this.time - this.lastSpokeAt > 20) {
      this.cue({ kind: Math.random() < 0.45 ? 'poke' : 'idle' });
      this.setActivity('hover', 5);
    } else this.setActivity('hover', 6 + Math.random() * 6);
  }

  private steer(ctx: FrameContext, info: FairyFrameInfo) {
    const now = this.time;
    const S = this.S;
    const v = ctx.view;
    const e = now - this.actT0;
    if (!this.home || now > this.homeUntil || this.blocked(this.home) > 0) {
      if (this.activity !== 'perch' || !this.home || this.blocked(this.home) > 0) {
        if (this.activity === 'perch' && this.home && this.blocked(this.home) > 0) this.setActivity('hover', 4); // a hand came close: hop off
        this.home = this.pickHome(ctx);
        this.homeUntil = now + 8 + Math.random() * 6;
      }
    }
    const home = this.home;
    switch (this.activity) {
      case 'arrive':
      case 'hover':
        this.target = { x: home.x + Math.sin(now * 0.9) * S * 0.55, y: home.y + Math.sin(now * 1.37) * S * 0.3 };
        break;
      case 'perch':
        this.target = { ...home };
        break;
      case 'visit': {
        const f = info.status?.focus;
        if (!f) {
          this.setActivity('hover', 4);
          break;
        }
        // fly over the top half of the object, never down across the hand below it
        const a = -Math.PI / 2 + Math.sin(e * 0.8) * 1.2;
        const rr = f.r * 1.25 + S * 0.6;
        const p = { x: f.x + Math.cos(a) * rr, y: f.y + Math.sin(a) * rr * 0.8 };
        this.target = this.blocked(p) > 1.5 ? { x: home.x, y: home.y } : p;
        break;
      }
      case 'poke':
        this.target = { x: this.actAnchor.x + (v.w / 2 - this.actAnchor.x) * 0.12, y: this.actAnchor.y + Math.sin(e * 3) * 3 };
        if (e > 0.75 && e - ctx.dt <= 0.75) {
          this.ripples.push({ x: this.pos.x, y: this.pos.y + S * 0.1, t0: now });
          this.onSound?.('poke');
        }
        break;
      case 'celebrate': {
        // a loop-the-loop around where she was
        const a = clamp(e / 1.4) * TAU * 1.5;
        this.target = { x: this.actAnchor.x + Math.sin(a) * S * 0.8, y: this.actAnchor.y - (1 - Math.cos(a)) * S * 0.6 };
        if (Math.random() < 0.6) this.burstStars(ctx, 2);
        break;
      }
      case 'laugh':
        this.target = { x: this.actAnchor.x, y: this.actAnchor.y + Math.abs(Math.sin(e * 14)) * -S * 0.12 };
        break;
      case 'surprise':
        this.target = { x: this.actAnchor.x + Math.sign(this.actAnchor.x - v.w / 2 || 1) * S * 0.7, y: this.actAnchor.y - S * 0.4 };
        break;
      case 'whisper': {
        const a = this.whisperAt;
        if (!a) {
          this.setActivity('hover', 3);
          break;
        }
        const side = a.x < v.w / 2 ? -1 : 1;
        this.target = { x: a.x + side * (a.r + S * 0.75), y: a.y - a.r * 0.35 + Math.sin(e * 5) * S * 0.05 };
        break;
      }
      case 'guide': {
        const g = this.guideMark;
        this.target = g ? { x: g.x + (g.x < v.w / 2 ? 1 : -1) * S * 1.6, y: g.y - S * 1.3 } : home;
        break;
      }
    }
    if (this.demoing && !this.guideMark && this.activity !== 'whisper') {
      const c = FairyCompanion.DEMO_CARD;
      // beside the card's top edge, so her speech bubble sits above the card, not under it
      this.target = { x: c.left + c.w + S * 0.5, y: v.h - c.bottom - c.h + S * 0.15 + Math.sin(this.time * 2) * S * 0.06 };
    }
    // keep her fully on the stage
    this.target.x = clamp(this.target.x, S * 0.5, v.w - S * 0.5);
    this.target.y = clamp(this.target.y, S * 0.45, v.h - S * 0.36);
  }

  private pokeDepth(now: number) {
    const e = now - this.actT0;
    return 1 + 0.9 * clamp(e / 0.6) * (1 - clamp((e - 1.4) / 0.5));
  }

  // ------------------------------------------------------------ cues
  private autoCues(ctx: FrameContext, info: FairyFrameInfo) {
    const now = this.time;
    const s = info.status;
    this.lastStatus = s;
    if (s) {
      if (this.lastStep >= 0 && s.step > this.lastStep && !s.done) this.cue({ kind: 'step' });
      if (s.done && !this.lastDone && this.lastStep >= 0) this.cue({ kind: 'success' });
      if (s.step !== this.lastStep || !!s.done !== this.lastDone) {
        this.stepSince = now;
        // Guide: each new step is explained once, after a short breath
        this.guideSayAt = s.done ? null : now + 1.4;
      }
      this.lastStep = s.step;
      this.lastDone = !!s.done;
    }
    if (this.busy) {
      this.handsGoneSince = null;
      this.stepSince = now;
      return;
    }
    const anyHand = !!(ctx.hands.left || ctx.hands.right);
    // Guide: one gesture at a time, never over another line
    if (this.mode === 'guide' && s && !s.done && this.guideSayAt !== null && now > this.guideSayAt && !this.line && s.text !== this.guideSaid) {
      this.guideSayAt = null;
      this.guideSaid = s.text;
      this.cue({ kind: 'help', instruction: s.text });
      if (s.expect) this.markGuide(s.expect.side, s.expect.label, 4.5);
    }
    // stuck on one step for a long time with hands in view → offer help
    if (s && !s.done && anyHand && now - this.stepSince > 28) {
      this.stepSince = now;
      if (this.mode === 'mischief') this.cue({ kind: 'struggle', instruction: s.text });
      if (s.expect) this.markGuide(s.expect.side, s.expect.label, 4);
    }
    // the hands left the picture (not a problem once the spell is done: you may just be watching)
    if (info.cameraLive && !anyHand && !s?.done) {
      this.handsGoneSince ??= now;
      if (now - this.handsGoneSince > 7) {
        this.handsGoneSince = now;
        this.cue({ kind: 'no-hands' });
      }
    } else this.handsGoneSince = null;
    this.coachPlacement(ctx, s, !!info.bothHands);
    // the right shape on the wrong hand
    const ex = s?.expect;
    if (ex) {
      const want = ctx.hands[ex.side];
      const other = ctx.hands[ex.side === 'left' ? 'right' : 'left'];
      const wantOk = want && !want.stale && ex.shapes.includes(want.features.shape);
      if (!wantOk && other && !other.stale && ex.shapes.includes(other.features.shape) && heldFor(other, ctx.t) > 1500) {
        this.cue({ kind: 'wrong-hand', expected: ex.side });
        if (this.mode === 'guide') this.markGuide(ex.side, ex.label, 3);
      }
    }
  }

  // ------------------------------------------------------------ hand placement coach
  /** the issue seen now, and since when (it must last a moment before she says it) */
  private place: { issue: PlacementIssue; since: number } | null = null;
  /** the last issue she spoke about (so she can say "that's it" once it is fixed) */
  private placeSaid: { issue: PlacementIssue; at: number } | null = null;
  private placeAt = new Map<PlacementIssue, number>();

  /** what is wrong with this hand's position in the picture, if anything */
  static placementIssue(h: TrackedHand, W: number, H: number): PlacementIssue | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of h.lm) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const m = 0.012;
    const rel = h.size / H;
    // very close to the lens it also spills out of the picture: "move back" is the fix
    if (rel > 0.34) return 'too-close';
    // the hand's fingertips run off an edge (the model still guesses them a bit outside)
    if (y0 < H * m) return 'cut-top';
    if (x0 < W * m) return 'cut-left';
    if (x1 > W * (1 - m)) return 'cut-right';
    if (y1 > H * (1 - m) && h.palm.y > H * 0.8) return 'cut-bottom';
    if (rel < 0.06) return 'too-far';
    if (Math.hypot(h.vel.x, h.vel.y) > H * 2.6) return 'too-fast';
    return null;
  }

  /**
   * Watches where the hands are and tells you, kindly, when one is half out of
   * the picture, too far, too close, moving too fast, or (when the step expects
   * a shape) in the wrong shape. The Guide does this always; Mischief only
   * when you have been stuck for a while.
   */
  private okSince = 0;
  private coachPlacement(ctx: FrameContext, s: TrickStatus | null, bothHands: boolean) {
    const now = this.time;
    if (!s || s.done || this.busy) {
      this.place = null;
      return;
    }
    const W = ctx.view.videoW;
    const H = ctx.view.videoH;
    const ex = s.expect;
    const hands = [ctx.hands.left, ctx.hands.right].filter((h): h is TrackedHand => !!h && !h.stale);
    const target = ex ? ctx.hands[ex.side] : null;
    let issue: PlacementIssue | null = null;
    let shape: string | undefined;
    for (const h of target && !target.stale ? [target] : hands) {
      issue = FairyCompanion.placementIssue(h, W, H);
      if (issue) break;
    }
    if (!issue && ex && target && !target.stale && !ex.shapes.includes(target.features.shape) && heldFor(target, ctx.t) > 2500) {
      issue = 'shape';
      shape = ex.shapes[0];
    }
    if (!issue && bothHands && hands.length === 1 && s.step === 0) issue = 'both-hands';
    if (!issue) {
      if (this.place) this.okSince = now;
      this.place = null;
      // fixed after she asked: one short "that's it", once it has stayed right a moment
      if (this.placeSaid && hands.length && now - this.okSince > 1 && now - this.placeSaid.at < 15 && this.mode === 'guide') {
        this.placeSaid = null;
        this.cue({ kind: 'placement', issue: 'good' });
      }
      return;
    }
    if (!this.place || this.place.issue !== issue) this.place = { issue, since: now };
    const holdFor = issue === 'too-fast' ? 2.2 : issue === 'both-hands' ? 4 : issue === 'shape' ? 1 : 1.4;
    const patience = this.mode === 'guide' ? 0 : 6; // Mischief lets you try for a while first
    if (now - this.place.since < holdFor + patience) return;
    // never over another line (it would just be dropped): wait for her to finish
    if (this.line) return;
    const last = this.placeAt.get(issue) ?? -1e9;
    if (now - last < (this.mode === 'guide' ? 12 : 30)) return;
    this.placeAt.set(issue, now);
    this.placeSaid = { issue, at: now };
    this.cue({ kind: 'placement', issue, shape });
    if (ex && issue === 'shape') this.markGuide(ex.side, ex.label, 4);
  }

  private markGuide(side: HandSide, label: string, seconds: number) {
    // the expected hand appears on the same side of the mirrored stage
    const v = this.lastView;
    if (!v) return;
    this.guideMark = { x: v.w * (side === 'right' ? 0.74 : 0.26), y: v.h * 0.55, until: this.time + seconds, label };
    if (this.activity !== 'celebrate') this.setActivity('guide', seconds);
  }
  private lastView: { w: number; h: number } | null = null;

  private drainCues(ctx: FrameContext) {
    this.lastView = { w: ctx.view.w, h: ctx.view.h };
    if (!this.pending.length) return;
    const cues = this.pending;
    this.pending = [];
    cues.sort((a, b) => prio(b) - prio(a));
    for (const c of cues) {
      // don't talk over a more important line that has only just started
      // (a different cue of equal priority waits too, so two big moments don't cut each other off;
      // the next beat of the same story — e.g. the ghost's — may follow straight away)
      const lp = this.lineKind ? PRIORITY[this.lineKind] : -1;
      const p = prio(c);
      // (what the user asks for — help, a mode switch — always gets through)
      const asked = c.kind === 'help' || c.kind === 'mode';
      if (!asked && this.line) {
        const elapsed = this.time - this.line.t0;
        const showing = this.time < this.line.until + 0.6; // + a breath between lines
        // small talk never talks over her (it simply isn't said)
        if (showing && p <= 5) continue;
        // let a line be heard: at least 60% of it (max 3 s) before another of
        // equal priority, 1.2 s before a more important moment, never a lesser one
        if (showing && lp > p) continue;
        if (showing && lp === p && c.kind !== this.lineKind && elapsed < Math.min(3, (this.line.until - this.line.t0) * 0.6)) continue;
        if (elapsed < 1.2 && p <= lp) continue;
      }
      const line = this.personality.respond(c, { mode: this.mode, time: this.time });
      if (!line) continue;
      this.say(ctx, line, c.kind);
      if (c.kind === 'ghost' && c.at) {
        // sneak up next to the magician's ear to whisper
        this.whisperAt = c.at;
        this.setActivity('whisper', (line.hold ?? 3) + 0.4);
      }
      break;
    }
  }
  private lineKind: FairyCue['kind'] | null = null;

  private say(ctx: FrameContext, line: FairyLine, kind: FairyCue['kind']) {
    const fs = this.fontSize(ctx);
    const maxW = Math.min(ctx.view.w * 0.5, fs * 17);
    const { lines, w } = wrap(line.text, maxW, fs);
    // long enough to read (and hear) comfortably at a relaxed pace
    const voiced = (this.voiceMs?.(line.text) ?? 0) / 1000;
    const hold = Math.max(line.hold ?? 0, clamp(2.4 + line.text.length * 0.075, 3.2, 8), voiced ? voiced + 1.2 : 0);
    this.line = { text: line.text, lines, w, t0: this.time, until: this.time + hold };
    this.lineKind = kind;
    this.lastSpokeAt = this.time;
    this.mood = line.mood;
    this.moodUntil = this.time + hold;
    this.onLine?.(line.text);
    const a = line.action;
    if (a === 'celebrate') {
      this.setActivity('celebrate', 1.5);
      this.burstStars(ctx, 18);
      this.onSound?.('chirp');
    } else if (a === 'laugh') {
      this.setActivity('laugh', 1.4);
      this.onSound?.('giggle');
    } else if (a === 'surprise') {
      this.setActivity('surprise', 1.2);
      this.onSound?.('gasp');
    } else if (a === 'poke') {
      if (this.mode === 'mischief') this.setActivity('poke', 2.1);
    } else this.onSound?.('chirp');
  }

  private burstStars(ctx: FrameContext, n: number) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = Math.random() * TAU;
      const s = 40 + Math.random() * 120;
      ctx.particles.spawn({
        sprite: starSprite(['#ffe9a8', '#ffc8f0', '#c9f2ff'][i % 3]),
        x: this.pos.x,
        y: this.pos.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        size: this.S * (0.06 + Math.random() * 0.1),
        max: 0.8 + Math.random() * 0.5,
        drag: 2,
        twinkle: 12,
      });
    }
  }

  private fontSize(ctx: FrameContext) {
    return clamp(ctx.view.unit * 0.03, 14, 20);
  }

  private wandTip(): Vec2 {
    // same geometry as drawPipWandArm (ignoring her small tilt)
    const S = this.S * this.depth;
    const now = this.time;
    const raised = this.activity === 'celebrate' || this.activity === 'poke';
    const hy = raised ? -0.3 : -(0.12 + Math.sin(now * 3) * 0.04);
    const ang = raised ? -1.25 : -1.0 + Math.sin(now * 2.2) * 0.25;
    return { x: this.pos.x + this.facing * S * (0.17 + Math.cos(ang) * 0.2), y: this.pos.y + S * (hy + Math.sin(ang) * 0.2) };
  }

  // ------------------------------------------------------------ render
  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const now = this.time;
    const S = this.S * this.depth;
    const dpr = ctx.view.dpr;
    const { x, y } = this.pos;

    // poke ripples on the "glass"
    for (const r of this.ripples) {
      const k = (now - r.t0) / 0.9;
      g.save();
      g.globalAlpha = (1 - k) * 0.8;
      g.strokeStyle = '#fff4d6';
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(r.x, r.y, this.S * (0.2 + k * (0.9 + i * 0.35)), 0, TAU);
        g.stroke();
      }
      g.restore();
    }
    if (this.guideMark) this.renderGuide(g, ctx);

    const bobY = Math.sin(now * 2.6) * S * 0.04 * (1 - this.sitting);
    const tilt = clamp(this.vel.x / (ctx.view.unit * 3), -0.35, 0.35) * (1 - this.sitting) + (this.activity === 'laugh' ? Math.sin(now * 28) * 0.08 : 0);

    g.save();
    g.translate(x, y + bobY);
    // soft glow
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.45;
    const gs = S * 2.2;
    g.drawImage(glowSprite('#ffb0dc'), -gs / 2, -gs / 2 - S * 0.05, gs, gs);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.rotate(tilt);
    g.scale(this.facing >= 0 ? 1 : -1, 1);
    // squash the facing flip so it turns rather than pops
    g.scale(Math.max(0.25, Math.abs(this.facing)), 1);

    drawPip(g, S, dpr, {
      now,
      flap: this.flap,
      sitting: this.sitting,
      mood: this.mood,
      blink: now > this.blinkAt && now < this.blinkAt + 0.14,
      laughing: this.mood === 'laughing' || this.activity === 'laugh',
      lx: clamp(((this.look.x - this.pos.x) / ctx.view.w) * 4, -1, 1) * (this.facing >= 0 ? 1 : -1),
      ly: clamp(((this.look.y - this.pos.y) / ctx.view.h) * 4, -1, 1),
      raised: this.activity === 'celebrate' || this.activity === 'poke',
    });
    g.restore();

    // Guide Mode: a calm teal halo around her, so the mode is visible on stage
    if (this.mode === 'guide') {
      g.save();
      const k = 0.5 + 0.5 * Math.sin(now * 2);
      // (a wide faint stroke under a crisp one: the glow without a per-frame shadow blur)
      g.beginPath();
      g.ellipse(x, y + bobY - S * 0.05, S * 0.62, S * 0.66, 0, 0, TAU);
      g.strokeStyle = `rgba(127,227,212,${0.1 + 0.08 * k})`;
      g.lineWidth = Math.max(6, S * 0.07);
      g.stroke();
      g.strokeStyle = `rgba(127,227,212,${0.35 + 0.25 * k})`;
      g.lineWidth = Math.max(1.5, S * 0.018);
      g.stroke();
      g.restore();
    }
    // mode badge: a tiny gem under her (pink = mischief, teal = quiet guide)
    g.save();
    const gem = this.mode === 'mischief' ? '#ff8fd0' : '#7fe3d4';
    const by = y + bobY + S * 0.52;
    // its glow: a cached sprite (a shadow blur here cost a blur pass every frame)
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5;
    g.drawImage(glowSprite(gem), x - 10, by - 10, 20, 20);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.85;
    g.fillStyle = gem;
    g.beginPath();
    g.moveTo(x, by - 4);
    g.lineTo(x + 3.5, by);
    g.lineTo(x, by + 4);
    g.lineTo(x - 3.5, by);
    g.closePath();
    g.fill();
    g.restore();

    if (this.line) this.renderBubble(g, ctx);
  }

  private renderGuide(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const m = this.guideMark!;
    const k = 0.5 + 0.5 * Math.sin(this.time * 5);
    const r = ctx.view.unit * 0.09 * (1 + 0.08 * k);
    g.save();
    g.strokeStyle = `rgba(127,227,212,${0.55 + 0.35 * k})`;
    g.lineWidth = 2.5;
    g.setLineDash([8, 7]);
    g.lineDashOffset = -this.time * 30;
    g.beginPath();
    g.arc(m.x, m.y, r, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.font = `600 ${this.fontSize(ctx)}px "Cormorant Garamond", Georgia, serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(7,16,24,0.72)';
    const tw = g.measureText(m.label).width + 18;
    g.fillRect(m.x - tw / 2, m.y + r + 8, tw, this.fontSize(ctx) + 10);
    g.fillStyle = '#c9fff6';
    g.fillText(m.label, m.x, m.y + r + 8 + this.fontSize(ctx) + 1);
    g.restore();
  }

  private renderBubble(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const l = this.line!;
    const v = ctx.view;
    const fs = this.fontSize(ctx);
    const lh = fs * 1.22;
    const pad = fs * 0.65;
    const bw = l.w + pad * 2;
    const bh = l.lines.length * lh + pad * 1.4;
    const fade = clamp((this.time - l.t0) / 0.2) * clamp((l.until - this.time) / 0.3);
    const S = this.S;
    // the stage's top buttons (Pip mode, Ask Pip, Voice) sit in the first ~44px
    const TOP = 48;
    // The bubble always stays right beside Pip, on the side where it covers
    // neither the face nor the spell's magic: above her, toward the middle of
    // the stage, the other side, or below. It keeps its side while it can, so
    // it does not hop about, and glides when she flies.
    const px = this.pos.x;
    const py = this.pos.y;
    const inward = px > v.w / 2 ? 'left' : 'right';
    const slots: Record<'above' | 'left' | 'right' | 'below', [number, number]> = {
      above: [px - bw / 2, py - S * 0.62 - bh - 10],
      right: [px + S * 0.45 + 12, py - bh / 2 - S * 0.1],
      left: [px - S * 0.45 - 12 - bw, py - bh / 2 - S * 0.1],
      below: [px - bw / 2, py + S * 0.6 + 10],
    };
    const hitOne = (c: Circle, x: number, y: number) => Math.hypot(clamp(c.x, x, x + bw) - c.x, clamp(c.y, y, y + bh) - c.y) < c.r;
    const place = (slot: keyof typeof slots) => {
      const [x0, y0] = slots[slot];
      const x = clamp(x0, 8, v.w - bw - 8);
      const y = clamp(y0, TOP, v.h - bh - 6);
      // clamped far from where it belongs = no longer beside her
      const ok = Math.abs(x - x0) < bw * 0.45 && Math.abs(y - y0) < bh * 0.8 && !this.bubbleAvoid.some((c) => hitOne(c, x, y)) && !this.bubbleBlock.some((r) => x < r.x1 && x + bw > r.x0 && y < r.y1 && y + bh > r.y0);
      return { x, y, ok };
    };
    const order: (keyof typeof slots)[] = [this.bubbleSlot, 'above', inward, inward === 'left' ? 'right' : 'left', 'below'];
    let slot = order.find((o) => place(o).ok) ?? 'above';
    if (slot === this.bubbleSlot || !place(this.bubbleSlot).ok) this.bubbleSlot = slot;
    slot = this.bubbleSlot;
    const target = place(slot);
    // glide (a new line appears straight in place)
    if (!this.bubblePos || this.time - l.t0 < 0.05) this.bubblePos = { x: target.x, y: target.y };
    else {
      this.bubblePos.x += (target.x - this.bubblePos.x) * 0.3;
      this.bubblePos.y += (target.y - this.bubblePos.y) * 0.3;
    }
    const bx = this.bubblePos.x;
    const by = this.bubblePos.y;
    g.save();
    g.globalAlpha = fade;
    g.translate(0, (1 - fade) * 6);
    g.fillStyle = 'rgba(8,19,28,0.9)';
    g.strokeStyle = 'rgba(201,166,92,0.85)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, Math.min(14, bh / 2));
    // tail toward her, from the side facing her
    if (slot === 'above' || slot === 'below') {
      const tx = clamp(px, bx + 14, bx + bw - 14);
      const ey = slot === 'above' ? by + bh - 0.5 : by + 0.5;
      const tip = slot === 'above' ? Math.min(by + bh + 12, py - S * 0.35) : Math.max(by - 12, py + S * 0.3);
      g.moveTo(tx - 7, ey);
      g.lineTo(clamp(px, bx - 10, bx + bw + 10), tip);
      g.lineTo(tx + 7, ey);
    } else {
      const ty = clamp(py - S * 0.1, by + 12, by + bh - 12);
      const ex = slot === 'right' ? bx + 0.5 : bx + bw - 0.5;
      const tip = slot === 'right' ? Math.max(bx - 12, px + S * 0.3) : Math.min(bx + bw + 12, px - S * 0.3);
      g.moveTo(ex, ty - 7);
      g.lineTo(tip, clamp(py - S * 0.1, by - 6, by + bh + 6));
      g.lineTo(ex, ty + 7);
    }
    g.fill();
    g.stroke();
    g.fillStyle = '#f6eedb';
    g.font = `600 ${fs}px "Cormorant Garamond", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    l.lines.forEach((s, i) => g.fillText(s, bx + bw / 2, by + pad * 0.7 + (i + 0.82) * lh));
    g.restore();
  }
}

// ------------------------------------------------------------ text
let measureCtx: CanvasRenderingContext2D | null = null;
function wrap(text: string, maxW: number, fs: number) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  const m = measureCtx!;
  m.font = `600 ${fs}px "Cormorant Garamond", Georgia, serif`;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const tryS = cur ? `${cur} ${w}` : w;
    if (m.measureText(tryS).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = tryS;
  }
  if (cur) lines.push(cur);
  const w = Math.max(...lines.map((l) => m.measureText(l).width));
  return { lines, w };
}
