import type { Vec2 } from '../core/math';
import type { Sfx } from '../audio/SoundEngine';
import type { ParticleSystem } from '../effects/ParticleSystem';
import type { View } from '../effects/View';
import type { GestureEngine, GestureEvent } from '../gestures/GestureEngine';
import type { GestureSettings, TrickId } from '../gestures/gestureConfig';
import type { HeadState, TrackedHand } from '../vision/types';
import type { SegmentationFrame } from '../vision/VisionEngine';

export interface TrickStatus {
  text: string;
  /** 0..1 progress toward the next step, or null */
  progress: number | null;
  /** which instruction step the user is on (0-based) */
  step: number;
  done?: boolean;
}

export interface FrameContext {
  t: number;
  /** seconds since last frame */
  dt: number;
  view: View;
  particles: ParticleSystem;
  /** 0.35 (low) … 1 (high) */
  intensity: number;
  hands: { left: TrackedHand | null; right: TrackedHand | null };
  head: HeadState | null;
  frame: { width: number; height: number };
  events: GestureEvent[];
  gestures: GestureEngine;
  settings: GestureSettings;
  sfx: (s: Sfx, v?: number) => void;
  segmentation: SegmentationFrame | null;
  video: HTMLVideoElement;
  /** map video px → stage px */
  map: (p: Vec2) => Vec2;
}

export interface Trick {
  readonly id: TrickId;
  /** called when the trick becomes the selected one */
  enter(ctx: FrameContext): void;
  /** called when another trick is selected */
  exit(ctx: FrameContext): void;
  /** every frame; `active` = this trick is selected */
  update(ctx: FrameContext, active: boolean): void;
  /** every frame, after the video layer */
  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean): void;
  status(ctx: FrameContext): TrickStatus;
  reset(): void;
}
