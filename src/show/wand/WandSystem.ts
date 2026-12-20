import { AngleFilter, VecFilter, angleDiff, clamp, easeOutBack, easeOutCubic, rand, type Vec2 } from '../../core/math';
import { drawTrail, radialGlow } from '../../effects/draw';
import { glowSprite, starSprite } from '../../effects/sprites';
import { CRYSTAL, drawRoyalWand, wandPoint } from '../../effects/wand/royalWand';
import { CircleDetector } from '../../gestures/detectors/CircleDetector';
import { LM, type HandSide, type TrackedHand } from '../../vision/types';
import type { FrameContext } from '../types';

/** Wand pose in one coordinate space. `angle` points from the grip to the tip. */
export interface WandPose {
  grip: Vec2;
  angle: number;
  len: number;
  tip: Vec2;
}

export type WandPhase = 'none' | 'materialising' | 'ready' | 'vanishing';

const APPEAR_DELAY = 300;
const APPEAR_MS = 900;
const VANISH_MS = 450;
const LEN_PALMS = 2.7;

/**
 * Wand pose from a hand, in that hand's coordinate space (video px).
 * The direction blends smoothly from "along the hand" (finger curled around
 * the handle) to "along the index finger" (finger extended), so it never
 * jumps when the finger's extended/curled classification flickers.
 */
export function wandPoseFromHand(h: TrackedHand): { grip: Vec2; angle: number; len: number } {
  const lm = h.lm;
  const grip = { x: (lm[LM.INDEX_MCP].x + lm[LM.THUMB_MCP].x) / 2, y: (lm[LM.INDEX_MCP].y + lm[LM.THUMB_MCP].y) / 2 };
  const ix = lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x;
  const iy = lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y;
  const hx = lm[LM.INDEX_MCP].x - lm[LM.WRIST].x;
  const hy = lm[LM.INDEX_MCP].y - lm[LM.WRIST].y;
  const il = Math.hypot(ix, iy) || 1;
  const hl = Math.hypot(hx, hy) || 1;
  // an extended index finger is ~0.8–1 palm long from its knuckle; curled ≤ ~0.4
  const w = clamp((il / Math.max(h.size, 1) - 0.4) / 0.35);
  const dx = (hx / hl) * (1 - w) + (ix / il) * w;
  const dy = (hy / hl) * (1 - w) + (iy / il) * w;
  return { grip, angle: Math.atan2(dy, dx), len: h.size * LEN_PALMS };
}

/**
 * THE WAND — one reusable system shared by every wand-based spell.
 *
 * - Summon: with the wand hand, extend the index finger and draw a circle.
 *   The same recogniser (CircleDetector) and the same wand serve every mode.
 * - The wand follows the tracked hand (grip between the index and thumb
 *   knuckles, pointing along the index finger, or along the hand when the
 *   finger is curled around the handle).
 * - Spells read its pose (tip, direction, speed, twirl) instead of looking at
 *   landmarks themselves, so a new spell can "point the wand at" something
 *   with a few lines: see `aimAt`, `tipVelocity`, `twirl`.
 *
 * Tracking (`track`) runs once per vision result in video px; the visual pose
 * (`update`) is filtered every animation frame in stage px.
 */
export class WandSystem {
  readonly circle = new CircleDetector();
  phase: WandPhase = 'none';
  summonedAt = 0;
  private vanishAt = 0;
  side: HandSide = 'left';

  /** detection-space pose (video px), refreshed per vision result */
  poseV: WandPose | null = null;
  /** filtered stage-space pose used for drawing and aiming */
  pose: (WandPose & { visible: number }) | null = null;
  /** index fingertip while drawing the summoning circle (video px) */
  pointer: Vec2 | null = null;
  /** stage px / s */
  tipVelocity: Vec2 = { x: 0, y: 0 };
  /** twirl this frame (radians, ≥ 0): how far the wand rotated */
  twirl = 0;
  /** extra brightness while a spell is drawing on the wand (0..1) */
  power = 0;

  private gripF = new VecFilter(1.8, 0.02);
  private angleF = new AngleFilter(1.4, 0.4);
  private lastAngle: number | null = null;
  private lastTip: Vec2 | null = null;
  private velSmooth: Vec2 = { x: 0, y: 0 };
  private pointerTrail: { x: number; y: number; t: number }[] = [];
  private tipTrail: { x: number; y: number; t: number }[] = [];
  private bursts: { c: Vec2; r: number; t0: number }[] = [];
  /** set when the circle completes; consumed by `update` (it needs the stage mapping) */
  private pendingSummon: { center: Vec2; radius: number } | null = null;

  /** the wand exists (or is appearing) and can be used */
  get active() {
    return this.phase === 'materialising' || this.phase === 'ready';
  }
  get ready() {
    return this.phase === 'ready';
  }
  get progress() {
    return this.circle.progress;
  }

  reset() {
    this.phase = 'none';
    this.circle.reset();
    this.poseV = null;
    this.pose = null;
    this.pointer = null;
    this.pointerTrail = [];
    this.tipTrail = [];
    this.bursts = [];
    this.pendingSummon = null;
    this.gripF.reset();
    this.angleF.reset();
    this.lastAngle = null;
    this.lastTip = null;
    this.twirl = 0;
    this.power = 0;
  }

  /** put the wand away with a shimmer */
  dismiss(t: number) {
    if (!this.active) return;
    this.phase = 'vanishing';
    this.vanishAt = t;
  }

  /** summon without a gesture (command API / tests) */
  summonNow(t: number) {
    if (this.active) return;
    this.phase = 'materialising';
    this.summonedAt = t;
  }

  /**
   * Gesture side: run once per new vision result. Returns true when the
   * summoning circle was just completed. `listen` = a wand-based spell is on.
   */
  track(hands: { left: TrackedHand | null; right: TrackedHand | null }, frameH: number, t: number, side: HandSide, listen: boolean, eitherHand = false): boolean {
    // the wand stays in the hand that summoned it; before that, either hand may
    // draw the circle (the chosen wand hand first): most people draw with their
    // right index finger whatever the setting says
    if (!this.active) this.side = eitherHand ? this.pickDrawingHand(hands, side) : side;
    const h = hands[this.side];
    this.poseV = null;
    if (h && this.active) {
      const p = wandPoseFromHand(h);
      this.poseV = { ...p, tip: wandPoint(p.grip, p.angle, p.len, CRYSTAL) };
    }
    this.pointer = null;
    if (!listen || this.active) {
      if (this.circle.progress) this.circle.reset();
      return false;
    }
    const tip = h && isPointing(h) ? { x: h.lm[LM.INDEX_TIP].x, y: h.lm[LM.INDEX_TIP].y } : null;
    this.pointer = tip;
    const c = this.circle.update(tip, h?.size ?? 80, frameH, t);
    if (c) {
      this.pendingSummon = c;
      this.phase = 'materialising';
      this.summonedAt = t + APPEAR_DELAY;
      return true;
    }
    return false;
  }

  /** the hand drawing the circle: the preferred one while it points, else the other one if it points */
  private pickDrawingHand(hands: { left: TrackedHand | null; right: TrackedHand | null }, preferred: HandSide): HandSide {
    const other: HandSide = preferred === 'left' ? 'right' : 'left';
    const pref = hands[preferred];
    const alt = hands[other];
    // keep the hand already drawing while it keeps pointing (no jumping mid-circle)
    const cur = hands[this.side];
    if (cur && isPointing(cur) && this.circle.progress > 0) return this.side;
    if (pref && isPointing(pref)) return preferred;
    if (alt && isPointing(alt)) {
      if (this.side !== other) this.circle.reset();
      return other;
    }
    return this.side;
  }

  /** Visual side: every animation frame. `shown` = a wand-based spell is on. */
  update(ctx: FrameContext, shown: boolean) {
    const { t } = ctx;
    this.twirl = 0;
    this.power = Math.max(0, this.power - ctx.dt * 1.5);
    if (this.pendingSummon) {
      const c = ctx.map(this.pendingSummon.center);
      const r = ctx.view.len(this.pendingSummon.radius);
      this.pendingSummon = null;
      this.bursts.push({ c, r, t0: t });
      this.pointerTrail = [];
      ctx.sfx('summon');
      const n = Math.round(80 * ctx.intensity);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const sp = rand(60, 240);
        ctx.particles.spawn({
          sprite: i % 2 ? starSprite('#f3c969') : glowSprite('#c8a8ff'),
          x: c.x + Math.cos(a) * r,
          y: c.y + Math.sin(a) * r,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: rand(8, 22),
          max: rand(0.8, 1.6),
          drag: 1.8,
          vrot: rand(-3, 3),
        });
      }
    }
    if (this.phase === 'materialising' && t - this.summonedAt > APPEAR_MS) this.phase = 'ready';
    if (this.phase === 'vanishing' && t - this.vanishAt > VANISH_MS) {
      this.reset();
      return;
    }
    if (shown && this.pointer) {
      const s = ctx.map(this.pointer);
      this.pointerTrail.push({ x: s.x, y: s.y, t });
    }
    this.pointerTrail = this.pointerTrail.filter((q) => t - q.t < 1400);
    this.bursts = this.bursts.filter((b) => t - b.t0 < 1600);
    this.tipTrail = this.tipTrail.filter((q) => t - q.t < 380);
    if (this.phase === 'none') return;

    const h = ctx.hands[this.side];
    if (h) {
      const p = wandPoseFromHand(h);
      // the hand is only measured 18-30 times a second: between two measurements,
      // carry the grip on along the hand's own motion (at most 60 ms ahead), so the
      // wand glides with the hand instead of stepping and trailing behind it
      const ahead = h.stale ? 0 : clamp((t - h.lastSeen) / 1000, 0, 0.06);
      const sp = Math.hypot(h.vel.x, h.vel.y);
      const vk = sp > 4000 ? 4000 / sp : 1; // ignore a tracking glitch's huge "velocity"
      const gripV = { x: p.grip.x + h.vel.x * vk * ahead, y: p.grip.y + h.vel.y * vk * ahead };
      const grip = this.gripF.filter(ctx.map(gripV), t);
      const angle = this.angleF.filter(p.angle, t);
      const len = ctx.view.len(p.len);
      const vis = this.pose ? Math.min(this.pose.visible + ctx.dt * 4, 1) : 0;
      // briefly occluded: keep a faint wand in place; gone for longer: fade
      // it out completely (it fades back in when the hand returns)
      const lost = h.stale && t - h.lastSeen > 400;
      const visible = !h.stale ? vis : lost ? Math.max((this.pose?.visible ?? 0) - ctx.dt * 3, 0) : Math.max(vis - ctx.dt * 6, 0.3);
      this.pose = { grip, angle, len, tip: wandPoint(grip, angle, len, CRYSTAL), visible };
    } else if (this.pose) {
      this.pose.visible = Math.max(this.pose.visible - ctx.dt * 2, 0);
    }
    if (!this.pose || this.pose.visible < 0.2 || t < this.summonedAt) {
      this.lastTip = null;
      this.lastAngle = null;
      return;
    }

    // motion: tip velocity and "twirl" (wand rotation + circular tip motion)
    const tip = this.pose.tip;
    const dt = Math.max(ctx.dt, 1e-3);
    if (this.lastTip) {
      const vx = (tip.x - this.lastTip.x) / dt;
      const vy = (tip.y - this.lastTip.y) / dt;
      const k = clamp(dt * 12);
      this.velSmooth = { x: this.velSmooth.x + (vx - this.velSmooth.x) * k, y: this.velSmooth.y + (vy - this.velSmooth.y) * k };
    }
    this.tipVelocity = this.velSmooth;
    // twirl = the wand itself rotating (wrist turns). A straight sweep keeps the
    // wand's direction, so it does not count.
    let tw = 0;
    if (this.lastAngle !== null) {
      const da = Math.abs(angleDiff(this.pose.angle, this.lastAngle));
      // ignore tracking jitter (< ~40°/s) and single-frame glitches
      if (da / dt > 0.7) tw = Math.min(da, 0.25);
    }
    const speed = Math.hypot(this.velSmooth.x, this.velSmooth.y);
    this.twirl = tw;
    this.lastAngle = this.pose.angle;
    this.lastTip = tip;
    if (!shown) return;
    this.tipTrail.push({ x: tip.x, y: tip.y, t });

    // sparkles stream from the crystal, more when it moves
    const rate = (1.5 + Math.min(speed / 70, 12) + this.power * 6) * ctx.intensity;
    for (let i = 0; i < rate; i++) {
      if (Math.random() > 0.55 + 0.45 * Math.min(rate, 1)) continue;
      ctx.particles.spawn({
        sprite: Math.random() < 0.5 ? starSprite(Math.random() < 0.5 ? '#f3c969' : '#e5c6ff') : glowSprite(Math.random() < 0.5 ? '#f3c969' : '#b98cff'),
        x: tip.x + rand(-4, 4),
        y: tip.y + rand(-4, 4),
        vx: rand(-40, 40) - this.velSmooth.x * 0.08,
        vy: rand(-30, 50) - this.velSmooth.y * 0.08,
        gravity: 40,
        size: rand(5, 13),
        max: rand(0.6, 1.4),
        drag: 1.2,
        vrot: rand(-4, 4),
        twinkle: 14,
      });
    }
  }

  /** angle (radians) between the wand's direction and the direction to `p` (stage px); Infinity without a wand */
  aimError(p: Vec2): number {
    if (!this.pose || !this.ready) return Infinity;
    const a = Math.atan2(p.y - this.pose.grip.y, p.x - this.pose.grip.x);
    return Math.abs(angleDiff(a, this.pose.angle));
  }

  /** true when the wand points at a target of radius `r` (stage px), or its crystal is inside it */
  aimAt(p: Vec2, r: number, maxAngle = 0.45): boolean {
    if (!this.pose || !this.ready || this.pose.visible < 0.3) return false;
    const d = Math.hypot(p.x - this.pose.tip.x, p.y - this.pose.tip.y);
    if (d < r * 1.6) return true;
    const dg = Math.hypot(p.x - this.pose.grip.x, p.y - this.pose.grip.y);
    // angular radius of the target plus tolerance
    return this.aimError(p) < maxAngle + Math.atan2(r, Math.max(dg, 1));
  }

  /** draw a beam of light from the crystal to a target (used by spells) */
  beam(g: CanvasRenderingContext2D, to: Vec2, strength: number, time: number) {
    if (!this.pose || strength <= 0) return;
    const a = this.pose.tip;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = 3;
    for (let i = 0; i < n; i++) {
      const wob = Math.sin(time * 9 + i * 2.1) * this.pose.len * 0.05;
      const mx = (a.x + to.x) / 2 + Math.cos(this.pose.angle + Math.PI / 2) * wob;
      const my = (a.y + to.y) / 2 + Math.sin(this.pose.angle + Math.PI / 2) * wob;
      g.strokeStyle = i === 0 ? `rgba(255,244,214,${0.55 * strength})` : `rgba(185,140,255,${0.3 * strength})`;
      g.lineWidth = i === 0 ? 2.5 : 6;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.quadraticCurveTo(mx, my, to.x, to.y);
      g.stroke();
    }
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, shown: boolean) {
    if (!shown) return;
    const { t } = ctx;
    const time = t / 1000;
    if (this.pointerTrail.length > 1) {
      drawTrail(
        g,
        this.pointerTrail.map((q) => ({ x: q.x, y: q.y, a: 1 - (t - q.t) / 1400 })),
        10,
        '#c8a8ff',
      );
      const last = this.pointerTrail[this.pointerTrail.length - 1];
      radialGlow(g, last.x, last.y, 26 + 30 * this.circle.progress, '#f3c969', 0.5 + 0.4 * this.circle.progress);
    }
    for (const b of this.bursts) {
      const k = (t - b.t0) / 1600;
      const r = b.r * (0.9 + easeOutCubic(k) * 0.9);
      // a ring of golden light, not an astrological circle
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(243,201,105,${(1 - k) * 0.9})`;
      g.lineWidth = 3 + 6 * (1 - k);
      g.shadowColor = 'rgba(243,201,105,0.9)';
      g.shadowBlur = 18;
      g.beginPath();
      g.arc(b.c.x, b.c.y, r, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = `rgba(200,168,255,${(1 - k) * 0.6})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(b.c.x, b.c.y, r * 0.82, time * 2, time * 2 + Math.PI * 1.6);
      g.stroke();
      g.restore();
      radialGlow(g, b.c.x, b.c.y, b.r * 2.2 * (0.5 + k), '#f3c969', (1 - k) * 0.5);
    }
    const p = this.pose;
    if (this.phase === 'none' || !p || p.visible <= 0.01) return;
    const appear = clamp((t - this.summonedAt) / APPEAR_MS);
    if (appear <= 0) return;
    const fade = this.phase === 'vanishing' ? 1 - clamp((t - this.vanishAt) / VANISH_MS) : 1;
    if (this.tipTrail.length > 2) drawTrail(g, this.tipTrail.map((q) => ({ x: q.x, y: q.y, a: 1 - (t - q.t) / 380 })), 8, '#e5c6ff');
    const bob = Math.sin(time * 2) * p.len * 0.01;
    const grip = { x: p.grip.x + Math.cos(p.angle + Math.PI / 2) * bob, y: p.grip.y + Math.sin(p.angle + Math.PI / 2) * bob };
    drawRoyalWand(g, grip, p.angle, p.len, easeOutBack(appear), p.visible * fade, time, this.power);
  }
}

/** a hand with the index finger out (a relaxed hand often reads as 'other' or 'open') */
function isPointing(h: TrackedHand) {
  return !h.stale && h.features.extended[1] && h.features.shape !== 'fist';
}
