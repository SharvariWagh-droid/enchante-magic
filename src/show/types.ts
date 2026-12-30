import type { Vec2 } from '../core/math';
import type { Sfx } from '../audio/SoundEngine';
import type { ParticleSystem } from '../effects/ParticleSystem';
import type { View } from '../effects/View';
import type { GestureEngine, GestureEvent } from '../gestures/GestureEngine';
import type { GestureSettings, TrickId } from '../gestures/gestureConfig';
import type { HandShape, HandSide, HeadState, TrackedHand } from '../vision/types';
import type { SegmentationFrame } from '../vision/VisionEngine';
import type { WandSystem } from './wand/WandSystem';
import type { FaceTracker } from '../vision/FaceTracker';
import type { FairyCue } from './fairy/personality';

export interface TrickStatus {
  text: string;
  /** 0..1 progress toward the next step, or null */
  progress: number | null;
  /** which instruction step the user is on (0-based) */
  step: number;
  done?: boolean;
  /** the spell carries on by itself: the ribbon shows `text` even with no hands in view */
  handsFree?: boolean;
  /** flower species currently shown (ritual) */
  species?: string | null;
  /** true when `species` is the flower on stage, false when it is the one the next bud will be */
  speciesLive?: boolean;
  /** the hand + shape this step expects (lets the fairy spot "wrong hand" and guide) */
  expect?: { side: HandSide; shapes: HandShape[]; label: string };
  /** Ghost spell: id of the face filter (on the face, or the one the ghost will give) */
  filter?: string;
  /** the magical object of this step, in stage px (the fairy may fly around it) */
  focus?: { x: number; y: number; r: number } | null;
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
  /** the performer cut out of the camera frame (un-mirrored, camera px), or null without a mask yet */
  person: () => HTMLCanvasElement | null;
  /** the face (landmarks only flow while a spell asks for them: the Ghost) */
  face: FaceTracker;
  /** tell the fairy companion about something that just happened */
  fairy: (cue: FairyCue) => void;
  /** map video px → stage px */
  map: (p: Vec2) => Vec2;
  /** the user asked for less motion: no flashes, shakes or fast strobing; gentler movement */
  reducedMotion: boolean;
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
  /** ask for the person segmentation mask (it costs model time, so only while needed) */
  wantsSegmentation?(active: boolean): boolean;
  /**
   * Paint a scene BEHIND the performer: drawn after the camera, then the
   * performer (cut out with the segmentation mask) is drawn back on top.
   * Return true if anything was drawn. Without a mask the person layer is
   * skipped, so spells should keep such scenes translucent then
   * (`ctx.segmentation === null`).
   */
  renderBehind?(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean): boolean;
  /**
   * True when this frame's `renderBehind` scene is fully opaque over the whole
   * stage: the camera picture and colour grade under it are then not drawn at
   * all (they would be painted over anyway), which saves full-stage passes.
   */
  coversStage?(ctx: FrameContext, active: boolean): boolean;
  /**
   * While this returns a number, the show keeps you full size (not shrunk into the corner)
   * and slides your cut-out that far (0 … 1) toward the exact middle of the picture (the
   * Grand Finale). null: this trick has no say.
   */
  centresPerformer?(ctx: FrameContext, active: boolean): number | null;
}
