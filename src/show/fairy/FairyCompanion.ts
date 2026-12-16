import type { Vec2 } from '../../core/math';
import { clamp, lerp } from '../../core/math';
import { cachedSprite, glowSprite, starSprite } from '../../effects/sprites';
import type { HandSide } from '../../vision/types';
import { heldFor } from '../../vision/HandTracker';
import type { FrameContext, TrickStatus } from '../types';
import { ScriptedPersonality, type FairyCue, type FairyLine, type FairyMode, type FairyMood, type FairyPersonality } from './personality';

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
  poke: 2,
  idle: 1,
};

const TAU = Math.PI * 2;

export class FairyCompanion {
  mode: FairyMode = 'mischief';
  personality: FairyPersonality = new ScriptedPersonality();
  /** called when the spoken line changes (DOM mirror for screen readers) */
  onLine: ((text: string | null) => void) | null = null;
  /** sound hook (set by the engine) */
  onSound: ((name: 'giggle' | 'poke' | 'chirp' | 'gasp') => void) | null = null;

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
  private avoidRects: Rect[] = [];
  private lastSpokeAt = 0;
  private started = false;
  // automatic cue tracking
  private lastStep = -1;
  private lastDone = false;
  private stepSince = 0;
  private handsGoneSince: number | null = null;
  private lastStatus: TrickStatus | null = null;

  // ------------------------------------------------------------ API
  cue(c: FairyCue) {
    this.pending.push(c);
  }

  setMode(m: FairyMode) {
    if (m === this.mode) return;
    this.mode = m;
    this.line = null;
    this.guideMark = null;
    if (this.activity === 'poke' || this.activity === 'visit') this.setActivity('hover', 0);
    this.cue({ kind: 'mode', mode: m });
  }

  toggleMode() {
    this.setMode(this.mode === 'mischief' ? 'guide' : 'mischief');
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
  }

  // ------------------------------------------------------------ update
  update(ctx: FrameContext, info: FairyFrameInfo) {
    const dt = ctx.dt;
    this.time = ctx.t / 1000;
    const now = this.time;
    const v = ctx.view;
    this.S = clamp(v.unit * 0.1, 46, 96);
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
      ctx.particles.spawn({
        sprite: starSprite(Math.random() < 0.5 ? '#ffe9a8' : '#ffc8f0'),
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
    this.avoidCircles = circles;
    this.avoidRects = info.avoid;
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
      if (s.step !== this.lastStep || !!s.done !== this.lastDone) this.stepSince = now;
      this.lastStep = s.step;
      this.lastDone = !!s.done;
    }
    const anyHand = !!(ctx.hands.left || ctx.hands.right);
    // stuck on one step for a long time with hands in view → offer help
    if (s && !s.done && anyHand && now - this.stepSince > 28) {
      this.stepSince = now;
      if (this.mode === 'mischief') this.cue({ kind: 'struggle', instruction: s.text });
      if (s.expect) this.markGuide(s.expect.side, s.expect.label, 4);
    }
    // the hands left the picture
    if (info.cameraLive && !anyHand) {
      this.handsGoneSince ??= now;
      if (now - this.handsGoneSince > 7) {
        this.handsGoneSince = now;
        this.cue({ kind: 'no-hands' });
      }
    } else this.handsGoneSince = null;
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
    cues.sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind]);
    for (const c of cues) {
      // don't talk over a more important line that has only just started
      // (a different cue of equal priority waits too, so two big moments don't cut each other off;
      // the next beat of the same story — e.g. the ghost's — may follow straight away)
      const lp = this.lineKind ? PRIORITY[this.lineKind] : -1;
      const p = PRIORITY[c.kind];
      // (what the user asks for — help, a mode switch — always gets through)
      const asked = c.kind === 'help' || c.kind === 'mode';
      if (!asked && this.line && (lp > p || (lp === p && c.kind !== this.lineKind)) && this.time - this.line.t0 < 1.8) continue;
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
    const hold = line.hold ?? clamp(1.6 + line.text.length * 0.055, 2.2, 6);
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
    const S = this.S * this.depth;
    const sway = Math.sin(this.time * 3) * 0.04;
    return { x: this.pos.x + this.facing * S * 0.33, y: this.pos.y - S * (0.2 + sway) };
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
    g.drawImage(glowSprite('#c9a7ff'), -gs / 2, -gs / 2 - S * 0.05, gs, gs);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.rotate(tilt);
    g.scale(this.facing >= 0 ? 1 : -1, 1);
    // squash the facing flip so it turns rather than pops
    g.scale(Math.max(0.25, Math.abs(this.facing)), 1);

    this.drawWings(g, S, dpr);
    this.drawLegs(g, S, now);
    const body = bodySprite(Math.round(S * dpr));
    g.drawImage(body, -S / 2, -S / 2, S, S);
    this.drawFace(g, S, now, ctx);
    this.drawWandArm(g, S, now);
    g.restore();

    // mode badge: a tiny gem under her (pink = mischief, teal = quiet guide)
    g.save();
    g.globalAlpha = 0.85;
    g.fillStyle = this.mode === 'mischief' ? '#ff8fd0' : '#7fe3d4';
    g.shadowColor = g.fillStyle;
    g.shadowBlur = 8;
    g.beginPath();
    const by = y + bobY + S * 0.52;
    g.moveTo(x, by - 4);
    g.lineTo(x + 3.5, by);
    g.lineTo(x, by + 4);
    g.lineTo(x - 3.5, by);
    g.closePath();
    g.fill();
    g.restore();

    if (this.line) this.renderBubble(g, ctx);
  }

  private drawWings(g: CanvasRenderingContext2D, S: number, dpr: number) {
    const ws = wingSprite(Math.round(S * 0.8 * dpr));
    const sz = S * 0.8;
    const f = this.flap;
    const open = 0.45 + 0.55 * Math.abs(Math.cos(f)); // foreshortening of the beat
    const fold = this.sitting;
    for (const side of [1, -1]) {
      for (const lower of [false, true]) {
        g.save();
        g.translate(side * S * 0.02, -S * 0.1);
        g.scale(side, 1);
        const base = lower ? 0.9 : -0.25;
        g.rotate(base + (lower ? 0.1 : -0.12) * Math.sin(f) - fold * (lower ? 0.2 : -0.35));
        g.scale(open * (1 - fold * 0.35) * (lower ? 0.62 : 1), lower ? 0.62 : 1);
        g.globalAlpha = lower ? 0.7 : 0.82;
        g.drawImage(ws, -sz * 0.06, -sz * 0.94, sz, sz);
        g.restore();
      }
    }
  }

  private drawLegs(g: CanvasRenderingContext2D, S: number, now: number) {
    const sit = this.sitting;
    g.save();
    g.strokeStyle = '#f2c9b8';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.4, S * 0.035);
    for (const side of [-1, 1]) {
      const swing = Math.sin(now * (sit > 0.5 ? 3 : 5) + side) * 0.12;
      const hip = { x: side * S * 0.035, y: S * 0.17 };
      // standing: legs hang down; sitting: knees forward, feet dangling
      const knee = { x: hip.x + side * S * 0.01 + sit * S * 0.08, y: hip.y + S * lerp(0.08, 0.04, sit) };
      const foot = { x: knee.x + swing * S * 0.25 + sit * S * 0.02, y: knee.y + S * lerp(0.07, 0.1, sit) };
      g.beginPath();
      g.moveTo(hip.x, hip.y);
      g.quadraticCurveTo(knee.x, knee.y, foot.x, foot.y);
      g.stroke();
      g.fillStyle = '#ff9ccf';
      g.beginPath();
      g.ellipse(foot.x + S * 0.015, foot.y, S * 0.03, S * 0.018, 0.2, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  private drawFace(g: CanvasRenderingContext2D, S: number, now: number, ctx: FrameContext) {
    const hx = 0;
    const hy = -S * 0.255;
    const ex = S * 0.047;
    const ey = hy + S * 0.005;
    const mood = this.mood;
    const blink = now > this.blinkAt && now < this.blinkAt + 0.14;
    // pupils look toward the user's hand (mirrored by the facing flip)
    const lx = clamp(((this.look.x - this.pos.x) / ctx.view.w) * 4, -1, 1) * (this.facing >= 0 ? 1 : -1);
    const ly = clamp(((this.look.y - this.pos.y) / ctx.view.h) * 4, -1, 1);
    g.save();
    // cheeks
    g.fillStyle = 'rgba(255,120,160,0.38)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(hx + s * S * 0.075, hy + S * 0.04, S * 0.025, S * 0.016, 0, 0, TAU);
      g.fill();
    }
    g.lineCap = 'round';
    g.strokeStyle = '#4a2050';
    g.fillStyle = '#3a1446';
    g.lineWidth = Math.max(1, S * 0.014);
    const laughing = mood === 'laughing' || this.activity === 'laugh';
    for (const s of [-1, 1]) {
      const cx = hx + s * ex;
      if (blink || laughing) {
        // closed / happy-squint eyes: little arches
        g.beginPath();
        g.arc(cx, ey + S * 0.008, S * 0.022, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
        continue;
      }
      const big = mood === 'surprised' ? 1.25 : mood === 'excited' ? 1.12 : 1;
      const rw = S * 0.024 * big;
      const rh = S * 0.031 * big * (mood === 'sly' && s > 0 ? 0.55 : 1);
      g.fillStyle = '#2b0f3a';
      g.beginPath();
      g.ellipse(cx + lx * S * 0.006, ey + ly * S * 0.005, rw, rh, 0, 0, TAU);
      g.fill();
      // iris shimmer + highlights: the "charming eyes"
      g.fillStyle = 'rgba(160,110,255,0.75)';
      g.beginPath();
      g.ellipse(cx + lx * S * 0.006, ey + ly * S * 0.005 + rh * 0.35, rw * 0.7, rh * 0.45, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx - rw * 0.3 + lx * S * 0.004, ey - rh * 0.38, rw * 0.38, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(cx + rw * 0.35, ey + rh * 0.3, rw * 0.16, 0, TAU);
      g.fill();
      if (mood === 'worried') {
        g.beginPath();
        g.moveTo(cx - s * S * 0.022, ey - S * 0.048);
        g.lineTo(cx + s * S * 0.014, ey - S * 0.04);
        g.stroke();
      }
    }
    // mouth
    const my = hy + S * 0.062;
    g.strokeStyle = '#a2365e';
    g.fillStyle = '#c2406e';
    g.beginPath();
    if (mood === 'surprised') {
      g.ellipse(0, my + S * 0.004, S * 0.012, S * 0.016, 0, 0, TAU);
      g.fill();
    } else if (laughing || mood === 'excited') {
      g.moveTo(-S * 0.03, my - S * 0.004);
      g.quadraticCurveTo(0, my + S * 0.045, S * 0.03, my - S * 0.004);
      g.closePath();
      g.fill();
    } else if (mood === 'worried') {
      g.arc(0, my + S * 0.02, S * 0.016, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    } else if (mood === 'sly') {
      g.moveTo(-S * 0.02, my);
      g.quadraticCurveTo(S * 0.01, my + S * 0.016, S * 0.03, my - S * 0.01);
      g.stroke();
    } else {
      g.arc(0, my - S * 0.008, S * 0.022, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
    }
    g.restore();
  }

  private drawWandArm(g: CanvasRenderingContext2D, S: number, now: number) {
    const sway = Math.sin(now * 3) * 0.04;
    const celebrate = this.activity === 'celebrate' || this.activity === 'poke';
    const shoulder = { x: S * 0.07, y: -S * 0.12 };
    const hand = celebrate ? { x: S * 0.2, y: -S * 0.3 } : { x: S * 0.19, y: -S * (0.09 + sway) };
    g.save();
    g.strokeStyle = '#f2c9b8';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.3, S * 0.03);
    g.beginPath();
    g.moveTo(shoulder.x, shoulder.y);
    g.quadraticCurveTo(S * 0.16, -S * 0.08, hand.x, hand.y);
    g.stroke();
    // the tiny wand
    const ang = celebrate ? -1.2 : -0.9 + Math.sin(now * 2.2) * 0.25;
    const tip = { x: hand.x + Math.cos(ang) * S * 0.17, y: hand.y + Math.sin(ang) * S * 0.17 };
    g.strokeStyle = '#f3e3b0';
    g.lineWidth = Math.max(1, S * 0.018);
    g.beginPath();
    g.moveTo(hand.x, hand.y);
    g.lineTo(tip.x, tip.y);
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    const ss = S * (0.16 + 0.04 * Math.sin(now * 9));
    g.drawImage(starSprite('#ffe9a8'), tip.x - ss / 2, tip.y - ss / 2, ss, ss);
    g.restore();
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
    g.fillStyle = 'rgba(16,8,34,0.7)';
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
    let bx = this.pos.x - bw / 2;
    let tail = true;
    let by = this.pos.y - S * 0.62 - bh - 10;
    const below = by < 6;
    if (below) by = this.pos.y + S * 0.6 + 10;
    bx = clamp(bx, 8, v.w - bw - 8);
    by = clamp(by, 6, v.h - bh - 6);
    const fc = this.faceCircle;
    const hits = (x: number, y: number) => {
      if (!fc) return false;
      const nx = clamp(fc.x, x, x + bw);
      const ny = clamp(fc.y, y, y + bh);
      return Math.hypot(nx - fc.x, ny - fc.y) < fc.r;
    };
    if (hits(bx, by) && fc) {
      // slide the bubble beside the face (on her side), else above it, else below it
      const side = this.pos.x >= fc.x ? 1 : -1;
      const cands: [number, number][] = [
        [side > 0 ? fc.x + fc.r + 8 : fc.x - fc.r - 8 - bw, by],
        [side > 0 ? fc.x - fc.r - 8 - bw : fc.x + fc.r + 8, by],
        [bx, fc.y - fc.r - bh - 8],
        [bx, fc.y + fc.r + 8],
      ];
      for (const [cx, cy] of cands) {
        const x = clamp(cx, 8, v.w - bw - 8);
        const y = clamp(cy, 6, v.h - bh - 6);
        if (!hits(x, y)) {
          bx = x;
          by = y;
          // far from her now: a tail would be a long stray line
          tail = Math.abs(this.pos.x - clamp(this.pos.x, bx, bx + bw)) < 4 && (this.pos.y < by ? by - this.pos.y : this.pos.y - by - bh) < S * 1.2;
          break;
        }
      }
    }
    g.save();
    g.globalAlpha = fade;
    g.translate(0, (1 - fade) * 6);
    g.fillStyle = 'rgba(255,250,255,0.94)';
    g.strokeStyle = 'rgba(243,201,105,0.9)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, Math.min(14, bh / 2));
    // tail toward her
    const tx = clamp(this.pos.x, bx + 14, bx + bw - 14);
    if (!tail) {
      // no tail
    } else if (below) {
      g.moveTo(tx - 7, by + 0.5);
      g.lineTo(this.pos.x, by - 9);
      g.lineTo(tx + 7, by + 0.5);
    } else {
      g.moveTo(tx - 7, by + bh - 0.5);
      g.lineTo(this.pos.x, by + bh + 9);
      g.lineTo(tx + 7, by + bh - 0.5);
    }
    g.fill();
    g.stroke();
    g.fillStyle = '#3b1a5a';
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

// ------------------------------------------------------------ pre-rendered parts
/** body sprite (size px square, body centred): petal dress, bodice, head, hair */
function bodySprite(px: number) {
  const size = Math.max(16, Math.round(px / 4) * 4);
  return cachedSprite(`fairy-body:${size}`, size, (g, s) => {
    g.translate(s / 2, s / 2);
    const u = s;
    // ---- petal skirt: overlapping translucent petals, rose to lilac
    const petals = [
      [-0.13, 0.22, -0.85],
      [0.13, 0.22, 0.85],
      [-0.09, 0.25, -0.5],
      [0.09, 0.25, 0.5],
      [-0.04, 0.26, -0.2],
      [0.04, 0.26, 0.2],
      [0, 0.25, 0],
    ];
    for (const [px2, py, rot] of petals) {
      g.save();
      g.translate(px2 * u * 0.4, -u * 0.02);
      g.rotate(rot);
      const gr = g.createLinearGradient(0, 0, 0, py * u);
      gr.addColorStop(0, '#ff9fd0');
      gr.addColorStop(0.6, '#e7a6ff');
      gr.addColorStop(1, 'rgba(200,170,255,0.75)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(u * 0.11, py * u * 0.35, u * 0.09, py * u * 0.95, 0, py * u);
      g.bezierCurveTo(-u * 0.09, py * u * 0.95, -u * 0.11, py * u * 0.35, 0, 0);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = u * 0.006;
      g.beginPath();
      g.moveTo(0, py * u * 0.1);
      g.lineTo(0, py * u * 0.85);
      g.stroke();
      g.restore();
    }
    // gold dots at the hem
    g.fillStyle = '#f7d77c';
    for (let i = 0; i < 7; i++) {
      const a = -0.5 + i / 6;
      g.beginPath();
      g.arc(a * u * 0.2, u * 0.235 + Math.cos(a * 3) * u * 0.02, u * 0.008, 0, TAU);
      g.fill();
    }
    // ---- bodice
    const bg = g.createLinearGradient(0, -u * 0.16, 0, 0);
    bg.addColorStop(0, '#c58cff');
    bg.addColorStop(1, '#ff8fc8');
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(-u * 0.05, -u * 0.15);
    g.quadraticCurveTo(0, -u * 0.17, u * 0.05, -u * 0.15);
    g.lineTo(u * 0.035, 0);
    g.lineTo(-u * 0.035, 0);
    g.closePath();
    g.fill();
    // second arm (the wand arm is animated separately)
    g.strokeStyle = '#f2c9b8';
    g.lineCap = 'round';
    g.lineWidth = u * 0.03;
    g.beginPath();
    g.moveTo(-u * 0.06, -u * 0.12);
    g.quadraticCurveTo(-u * 0.13, -u * 0.06, -u * 0.1, 0);
    g.stroke();
    // neck
    g.fillStyle = '#f5d0c0';
    g.fillRect(-u * 0.013, -u * 0.19, u * 0.026, u * 0.04);
    // ---- hair back (lavender-gold) + bun
    const hy = -u * 0.255;
    const hg = g.createRadialGradient(-u * 0.03, hy - u * 0.06, u * 0.01, 0, hy, u * 0.15);
    hg.addColorStop(0, '#ffe7a3');
    hg.addColorStop(0.55, '#e2a8ff');
    hg.addColorStop(1, '#9a6ad8');
    g.fillStyle = hg;
    g.beginPath();
    g.arc(0, hy - u * 0.005, u * 0.118, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(u * 0.02, hy - u * 0.13, u * 0.05, 0, TAU);
    g.fill();
    // flowing strands down the back
    g.beginPath();
    g.moveTo(-u * 0.1, hy);
    g.bezierCurveTo(-u * 0.15, hy + u * 0.1, -u * 0.09, hy + u * 0.15, -u * 0.13, hy + u * 0.22);
    g.lineTo(-u * 0.06, hy + u * 0.08);
    g.closePath();
    g.fill();
    // ---- face
    const fg = g.createRadialGradient(-u * 0.02, hy - u * 0.02, u * 0.01, 0, hy, u * 0.1);
    fg.addColorStop(0, '#ffe6da');
    fg.addColorStop(1, '#f3c3b0');
    g.fillStyle = fg;
    g.beginPath();
    g.ellipse(0, hy + u * 0.01, u * 0.088, u * 0.092, 0, 0, TAU);
    g.fill();
    // fringe
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(-u * 0.095, hy - u * 0.005);
    g.quadraticCurveTo(-u * 0.06, hy - u * 0.1, u * 0.02, hy - u * 0.095);
    g.quadraticCurveTo(u * 0.08, hy - u * 0.09, u * 0.098, hy + u * 0.01);
    g.quadraticCurveTo(u * 0.05, hy - u * 0.06, u * 0.0, hy - u * 0.05);
    g.quadraticCurveTo(-u * 0.05, hy - u * 0.04, -u * 0.095, hy - u * 0.005);
    g.fill();
    // tiny gold tiara with a gem
    g.fillStyle = '#f7d77c';
    g.beginPath();
    g.moveTo(-u * 0.04, hy - u * 0.088);
    g.lineTo(-u * 0.025, hy - u * 0.12);
    g.lineTo(-u * 0.01, hy - u * 0.095);
    g.lineTo(0, hy - u * 0.135);
    g.lineTo(u * 0.01, hy - u * 0.095);
    g.lineTo(u * 0.025, hy - u * 0.12);
    g.lineTo(u * 0.04, hy - u * 0.088);
    g.closePath();
    g.fill();
    g.fillStyle = '#7ff0ff';
    g.beginPath();
    g.arc(0, hy - u * 0.105, u * 0.009, 0, TAU);
    g.fill();
  });
}

/** one translucent dragonfly-like wing; root at the bottom-left corner */
function wingSprite(px: number) {
  const size = Math.max(16, Math.round(px / 4) * 4);
  return cachedSprite(`fairy-wing:${size}`, size, (g, s) => {
    g.translate(s * 0.06, s * 0.94);
    const path = new Path2D();
    path.moveTo(0, 0);
    path.bezierCurveTo(s * 0.05, -s * 0.45, s * 0.55, -s * 0.95, s * 0.82, -s * 0.84);
    path.bezierCurveTo(s * 0.98, -s * 0.74, s * 0.7, -s * 0.35, 0, 0);
    const gr = g.createLinearGradient(0, 0, s * 0.8, -s * 0.8);
    gr.addColorStop(0, 'rgba(255,190,240,0.55)');
    gr.addColorStop(0.5, 'rgba(190,225,255,0.38)');
    gr.addColorStop(1, 'rgba(220,190,255,0.5)');
    g.fillStyle = gr;
    g.fill(path);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = Math.max(1, s * 0.012);
    g.stroke(path);
    // veins
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = Math.max(0.6, s * 0.006);
    for (const [cx, cy, ex, ey] of [
      [s * 0.25, -s * 0.4, s * 0.8, -s * 0.82],
      [s * 0.3, -s * 0.3, s * 0.86, -s * 0.66],
      [s * 0.2, -s * 0.45, s * 0.6, -s * 0.85],
      [s * 0.35, -s * 0.22, s * 0.7, -s * 0.45],
    ]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
    }
    // iridescent spots
    for (const [x, y, r, c] of [
      [s * 0.62, -s * 0.72, s * 0.05, 'rgba(255,240,160,0.6)'],
      [s * 0.45, -s * 0.5, s * 0.035, 'rgba(160,255,240,0.5)'],
    ] as const) {
      const sg = g.createRadialGradient(x, y, 0, x, y, r);
      sg.addColorStop(0, c);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
  });
}
