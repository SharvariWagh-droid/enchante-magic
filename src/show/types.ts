import type { Vec2 } from '../core/math';
import type { Sfx } from '../audio/SoundEngine';
import type { ParticleSystem } from '../effects/ParticleSystem';
import type { View } from '../effects/View';
import type { GestureEngine, GestureEvent } from '../gestures/GestureEngine';
import type { GestureSettings, TrickId } from '../gestures/gestureConfig';
import type { HeadState, TrackedHand } from '../vision/types';
import type { SegmentationFrame } from '../vision/VisionEngine';
import type { WandSystem } from './wand/WandSystem';

export interface TrickStatus {
  text: string;
  /** 0..1 progress toward the next step, or null */
  progress: number | null;
  /** which instruction step the user is on (0-based) */
  step: number;
  done?: boolean;
  /** flower species currently shown (ritual) */
  species?: string | null;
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
  /** the shared wand (summoned once, used by every wand-based spell) */
  wand: WandSystem;
  segmentation: SegmentationFrame | null;
  /** the exact frame `segmentation` was computed from (falls back to the live video) */
  segSource: HTMLVideoElement | ImageBitmap;
  video: HTMLVideoElement;
  /** map video px → stage px */
  map: (p: Vec2) => Vec2;
}

export interface Trick {
  readonly id: TrickId;
  /** this spell is cast with the wand: the wand is shown and its summoning circle is recognised */
  readonly usesWand?: boolean;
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
