import type { Vec2 } from '../core/math';
import { LM, type HandSide, type HeadState, type TrackedHand } from '../vision/types';
import { THRESHOLDS, type GestureSettings, type TrickId } from './gestureConfig';
import { CircleDetector } from './detectors/CircleDetector';
import { StrokeDetector } from './detectors/StrokeDetector';
import { ClapDetector } from './detectors/ClapDetector';
import { SnapDetector } from './detectors/SnapDetector';
import { PinchDetector } from './detectors/PinchDetector';
import { PortalDetector, type PortalState } from './detectors/PortalDetector';
import { HeartDetector } from './detectors/HeartDetector';
import { BloomDetector } from './detectors/BloomDetector';
import { RaiseDetector } from './detectors/RaiseDetector';
import { ShapeHold } from './detectors/ShapeHold';
import { FingerCountDetector } from './detectors/FingerCountDetector';

export type GestureEvent =
  | { type: 'circle'; side: HandSide; center: Vec2; radius: number }
  | { type: 'summon'; side: HandSide }
  | { type: 'dismiss'; side: HandSide }
  | { type: 'stroke'; direction: Vec2 }
  | { type: 'clap'; at: Vec2; audio: boolean }
  | { type: 'snap'; side: HandSide | null; method: string }
  | { type: 'reappear' }
  | { type: 'spread'; side: HandSide }
  | { type: 'fist'; side: HandSide }
  | { type: 'pinch'; side: HandSide; phase: 'start' | 'end'; point: Vec2 }
  | { type: 'heart'; center: Vec2; size: number }
  | { type: 'raise' }
  | { type: 'fingers'; side: HandSide; count: number };

export interface GestureInput {
  hands: { left: TrackedHand | null; right: TrackedHand | null };
  head: HeadState | null;
  frame: { width: number; height: number };
  t: number;
  /** audio transient timestamps detected this frame */
  transients: number[];
  micActive: boolean;
}

const other = (s: HandSide): HandSide => (s === 'left' ? 'right' : 'left');

const LABELS: Record<GestureEvent['type'], string> = {
  circle: 'Circle drawn',
  summon: 'Open palm',
  dismiss: 'Fist held',
  stroke: 'Stroke across flower',
  clap: 'Clap',
  snap: 'Finger snap',
  reappear: 'Both palms open',
  spread: 'Fingers spread',
  fist: 'Fist',
  pinch: 'Pinch',
  heart: 'Heart shape',
  raise: 'Both hands raised',
  fingers: 'Finger count',
};

/**
 * The gesture-recognition module. It owns every detector, runs only those
 * mapped to the selected trick, and turns tracked hands + audio into a list
 * of discrete events plus some continuous state for visual feedback.
 */
export class GestureEngine {
  readonly circle = new CircleDetector();
  readonly stroke = new StrokeDetector();
  readonly clap = new ClapDetector();
  readonly snap = new SnapDetector();
  readonly bloom = new BloomDetector();
  readonly portal = new PortalDetector();
  readonly heart = new HeartDetector();
  readonly raise = new RaiseDetector();
  readonly fingers = new FingerCountDetector();
  readonly pinch: Record<HandSide, PinchDetector> = { left: new PinchDetector(), right: new PinchDetector() };
  private summon = new ShapeHold(['open', 'spread'], THRESHOLDS.shapes.summonHoldMs);
  private dismiss = new ShapeHold(['fist'], THRESHOLDS.shapes.dismissHoldMs);
  private spreadHold: Record<HandSide, ShapeHold> = {
    left: new ShapeHold(['spread'], THRESHOLDS.shapes.butterflySpreadMs),
    right: new ShapeHold(['spread'], THRESHOLDS.shapes.butterflySpreadMs),
  };
  private fistHold: Record<HandSide, ShapeHold> = {
    left: new ShapeHold(['fist'], THRESHOLDS.shapes.butterflyFistMs),
    right: new ShapeHold(['fist'], THRESHOLDS.shapes.butterflyFistMs),
  };
  private palmsHold: Record<HandSide, ShapeHold> = {
    left: new ShapeHold(['open', 'spread'], 1000),
    right: new ShapeHold(['open', 'spread'], 1000),
  };

  /** the flower's position (video px) so strokes can be measured against it */
  flowerTarget: { center: Vec2; radius: number } | null = null;
  /** true when the trick wants the "reappear" gesture */
  vanished = false;

  lastEvent: { label: string; t: number } | null = null;
  /** index fingertip of the wand hand while it points (for the circle trail) */
  pointer: Vec2 | null = null;
  /** progress 0..1 of whatever the active trick is waiting for */
  holdProgress = 0;

  constructor(public settings: GestureSettings) {}

  reset() {
    this.circle.reset();
    this.stroke.reset();
    this.bloom.reset();
    this.portal.reset();
    this.raise.reset();
    this.summon.reset();
    this.dismiss.reset();
    this.pinch.left.reset();
    this.pinch.right.reset();
    this.flowerTarget = null;
    this.pointer = null;
    this.holdProgress = 0;
  }

  get portalState(): PortalState {
    return this.portal.state;
  }

  update(trick: TrickId, input: GestureInput): GestureEvent[] {
    const { hands, t, frame } = input;
    const ev: GestureEvent[] = [];
    const s = this.settings;
    this.holdProgress = 0;
    this.pointer = null;

    switch (trick) {
      case 'wand': {
        const h = hands[s.wandHand];
        const pointing = h && !h.stale && h.features.extended[1] && (h.features.shape === 'point' || h.features.shape === 'peace' || h.features.shape === 'other');
        const tip = pointing ? { x: h!.lm[LM.INDEX_TIP].x, y: h!.lm[LM.INDEX_TIP].y } : null;
        this.pointer = tip;
        const c = this.circle.update(tip, h?.size ?? 80, frame.height, t);
        if (c) ev.push({ type: 'circle', side: s.wandHand, center: c.center, radius: c.radius });
        this.holdProgress = this.circle.progress;
        if (this.dismiss.update(h, t)) ev.push({ type: 'dismiss', side: s.wandHand });
        break;
      }
      case 'flower': {
        const h = hands[s.flowerHand];
        if (this.summon.update(h, t)) ev.push({ type: 'summon', side: s.flowerHand });
        this.bloom.update(h);
        const o = hands[other(s.flowerHand)];
        let p: Vec2 | null = null;
        if (o && !o.stale && this.flowerTarget) {
          // the part of the stroking hand nearest the flower
          const cands = [o.palm, o.lm[LM.INDEX_TIP], o.lm[LM.MIDDLE_TIP]];
          p = cands.reduce((best, c) =>
            Math.hypot(c.x - this.flowerTarget!.center.x, c.y - this.flowerTarget!.center.y) <
            Math.hypot(best.x - this.flowerTarget!.center.x, best.y - this.flowerTarget!.center.y)
              ? c
              : best,
          );
        }
        const st = this.stroke.update(p, this.flowerTarget, t);
        if (st) ev.push({ type: 'stroke', direction: st.direction });
        if (this.dismiss.update(h, t)) ev.push({ type: 'dismiss', side: s.flowerHand });
        this.holdProgress = this.summon.progress;
        break;
      }
      case 'tiara': {
        const c = this.clap.update(hands.left, hands.right, frame.width, t, input.transients, s.clapRequiresSound && input.micActive);
        if (c) ev.push({ type: 'clap', at: c.at, audio: c.audio });
        break;
      }
      case 'vanish': {
        const mode = s.snapMode === 'audio+hand' && !input.micActive ? 'hand' : s.snapMode;
        const sn = this.snap.update(hands, t, input.transients, mode);
        if (sn) ev.push({ type: 'snap', side: sn.side, method: sn.method });
        if (this.vanished && s.reappearMode === 'both-palms') {
          const a = this.palmsHold.left.update(hands.left, t);
          const b = this.palmsHold.right.update(hands.right, t);
          if ((a || b) && this.palmsHold.left.isHeld && this.palmsHold.right.isHeld) ev.push({ type: 'reappear' });
          this.holdProgress = Math.min(this.palmsHold.left.progress, this.palmsHold.right.progress);
        }
        break;
      }
      case 'butterflies': {
        for (const side of ['left', 'right'] as HandSide[]) {
          if (this.spreadHold[side].update(hands[side], t)) ev.push({ type: 'spread', side });
          if (this.fistHold[side].update(hands[side], t)) ev.push({ type: 'fist', side });
        }
        break;
      }
      case 'stardust':
      case 'telekinesis': {
        for (const side of ['left', 'right'] as HandSide[]) {
          const ph = this.pinch[side].update(hands[side], t);
          if ((ph === 'start' || ph === 'end') && this.pinch[side].point) {
            ev.push({ type: 'pinch', side, phase: ph, point: this.pinch[side].point! });
          }
        }
        break;
      }
      case 'portal':
        this.portal.update(hands.left, hands.right, t);
        break;
      case 'heart': {
        const h = this.heart.update(hands.left, hands.right, t);
        if (h) ev.push({ type: 'heart', center: h.center, size: h.size });
        this.holdProgress = this.heart.progress;
        break;
      }
      case 'elements': {
        const n = this.fingers.update(hands.left, t);
        if (n !== null) ev.push({ type: 'fingers', side: 'left', count: n });
        this.holdProgress = this.fingers.progress;
        break;
      }
      case 'finale': {
        if (this.raise.update(hands.left, hands.right, input.head, frame.height, t)) ev.push({ type: 'raise' });
        this.holdProgress = this.raise.progress;
        break;
      }
    }

    if (ev.length) {
      const e = ev[ev.length - 1];
      let label = LABELS[e.type];
      if (e.type === 'clap') label += e.audio ? ' (heard + seen)' : ' (seen)';
      if (e.type === 'snap') label += ` (${e.method})`;
      if (e.type === 'fingers') label = `${e.count} finger${e.count > 1 ? 's' : ''}`;
      if (e.type === 'pinch') label = e.phase === 'start' ? 'Pinch' : 'Release';
      this.lastEvent = { label, t };
    }
    return ev;
  }
}

const SHAPE_NAMES: Record<string, string> = {
  open: 'open palm',
  spread: 'spread fingers',
  fist: 'fist',
  point: 'pointing',
  pinch: 'pinch',
  peace: 'two fingers',
  other: 'relaxed',
};
export const describeShape = (h: TrackedHand | null) => (h ? SHAPE_NAMES[h.features.shape] + (h.stale ? ' (hidden)' : '') : '—');
