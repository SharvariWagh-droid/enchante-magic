import type { Vec2 } from '../core/math';
import { type HandSide, type HeadState, type TrackedHand } from '../vision/types';
import { THRESHOLDS, type GestureSettings, type TrickId } from './gestureConfig';
import { StrokeDetector } from './detectors/StrokeDetector';
import { SnapDetector } from './detectors/SnapDetector';
import { PortalDetector, type PortalState } from './detectors/PortalDetector';
import { HeartDetector } from './detectors/HeartDetector';
import { PalmsTogetherDetector } from './detectors/PalmsTogetherDetector';
import { RaiseDetector } from './detectors/RaiseDetector';
import { ShapeHold } from './detectors/ShapeHold';
import { FingerCountDetector } from './detectors/FingerCountDetector';
import { FingerHeartDetector } from './detectors/FingerHeartDetector';

export type GestureEvent =
  | { type: 'summon'; side: HandSide }
  | { type: 'stroke'; direction: Vec2 }
  | { type: 'palms'; at: Vec2 }
  | { type: 'snap'; side: HandSide | null; method: string }
  | { type: 'reappear' }
  | { type: 'spread'; side: HandSide }
  | { type: 'fist'; side: HandSide }
  | { type: 'heart'; center: Vec2; size: number }
  | { type: 'fingerHeart'; side: HandSide; at: Vec2; size: number; confidence: number }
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

/** Where the Enchanted Flower Ritual is — decides which recognisers listen, so later gestures can't fire early. */
export type RitualStage = 'wand' | 'bud' | 'flower' | 'crown' | 'done';

const LABELS: Record<GestureEvent['type'], string> = {
  summon: 'Open palm',
  stroke: 'Wand sweep',
  palms: 'Palms together',
  snap: 'Finger snap',
  reappear: 'Both palms open',
  spread: 'Fingers spread',
  fist: 'Fist',
  heart: 'Heart shape',
  fingerHeart: 'Finger heart',
  raise: 'Both hands raised',
  fingers: 'Finger count',
};

/**
 * The gesture-recognition module. It owns every detector, runs only those
 * mapped to the selected trick, and turns tracked hands + audio into a list
 * of discrete events plus some continuous state for visual feedback.
 */
export class GestureEngine {
  readonly stroke = new StrokeDetector();
  readonly palms = new PalmsTogetherDetector();
  readonly snap = new SnapDetector();
  readonly portal = new PortalDetector();
  readonly heart = new HeartDetector();
  readonly raise = new RaiseDetector();
  readonly fingers = new FingerCountDetector();
  readonly fingerHeart = new FingerHeartDetector();
  private summon = new ShapeHold(['open', 'spread'], THRESHOLDS.shapes.summonHoldMs);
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
  /** the wand's crystal (video px) while a wand exists — the wand is the "hand" that strokes */
  wandTip: Vec2 | null = null;
  ritualStage: RitualStage = 'wand';
  /** true when the trick wants the "reappear" gesture */
  vanished = false;

  lastEvent: { label: string; t: number } | null = null;
  /** progress 0..1 of whatever the active trick is waiting for */
  holdProgress = 0;

  constructor(public settings: GestureSettings) {}

  reset() {
    this.stroke.reset();
    this.palms.reset();
    this.portal.reset();
    this.raise.reset();
    this.summon.reset();
    this.fingerHeart.reset();
    this.flowerTarget = null;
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

    switch (trick) {
      case 'ritual': {
        // the wand's summoning circle is recognised by the shared WandSystem
        if (this.ritualStage === 'bud') {
          if (this.summon.update(hands[s.flowerHand], t)) ev.push({ type: 'summon', side: s.flowerHand });
          this.holdProgress = this.summon.progress;
        } else this.summon.reset();
        if (this.ritualStage === 'flower') {
          const st = this.stroke.update(this.wandTip, this.flowerTarget, t);
          if (st) ev.push({ type: 'stroke', direction: st.direction });
        } else this.stroke.reset();
        if (this.ritualStage === 'crown') {
          const at = this.palms.update(hands.left, hands.right, t);
          if (at) ev.push({ type: 'palms', at });
          this.holdProgress = this.palms.progress;
        }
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
      case 'snowglobe':
        this.portal.update(hands.left, hands.right, t);
        break;
      case 'heart': {
        const h = this.heart.update(hands.left, hands.right, t);
        if (h) ev.push({ type: 'heart', center: h.center, size: h.size });
        this.holdProgress = this.heart.progress;
        // one-hand Korean finger hearts, each hand on its own
        for (const f of this.fingerHeart.update(hands, t)) ev.push({ type: 'fingerHeart', side: f.side, at: f.at, size: f.size, confidence: f.confidence });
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
      if (e.type === 'snap') label += ` (${e.method})`;
      if (e.type === 'fingers') label = `${e.count} finger${e.count > 1 ? 's' : ''}`;
      if (e.type === 'fingerHeart') label = `Finger heart (${e.side})`;
      this.lastEvent = { label, t };
    }
    return ev;
  }

  /** feedback for gestures recognised outside this engine (the wand circle, the bloom twirl) */
  note(label: string, t: number) {
    this.lastEvent = { label, t };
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
