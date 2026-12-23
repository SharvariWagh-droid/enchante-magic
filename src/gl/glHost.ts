/**
 * The light half of the WebGL layer: no three.js here, so the engine can call it
 * every frame for free. The heavy half (`GLLayer`, which imports three.js) is
 * loaded only when a spell first needs a 3D effect, then registers its frame
 * function here.
 */
import type { KingdomFrame } from '../world/worldHost';
import { setGLStats, timeLoad } from '../core/perfMarks';

export interface GLFrameInfo {
  /** stage size in CSS px (= world units of the GL layer) */
  w: number;
  h: number;
  /** backing pixels per CSS px of the 2D stage */
  dpr: number;
  /** 0 = low … 2 = high */
  tier: number;
  /** the cinematic compositor is wanted (setting on; it runs on medium and high) */
  cinematic?: boolean;
  /** seconds (film grain) */
  time?: number;
  /** reduced motion: still grain */
  still?: boolean;
  /** the world drawn behind the magician, for its atmosphere (mist, light shafts, motes, aurora) */
  world?: { id: string; k: number; person: { x0: number; y0: number; x1: number; y1: number } | null } | null;
  /** a 3D kingdom drawn behind the stage (only when it is loaded) */
  kingdom?: KingdomFrame | null;
}

let stage: HTMLCanvasElement | null = null;
let frameFn: ((info: GLFrameInfo) => void) | null = null;
let disposeFn: (() => void) | null = null;
let loading: Promise<typeof import('./GLLayer')> | null = null;
let compositing = false;

/** true while the cinematic compositor draws the final picture (the 2D stage is
 *  then only its input: it skips its own colour grade, which the compositor does) */
export function glCompositing() {
  return compositing;
}
export function setGLCompositing(on: boolean) {
  compositing = on;
}

export function attachGLStage(canvas: HTMLCanvasElement | null) {
  stage = canvas;
}
export function glStageCanvas() {
  return stage;
}
export function setGLFrame(frame: ((info: GLFrameInfo) => void) | null, dispose: (() => void) | null) {
  frameFn = frame;
  disposeFn = dispose;
}
/** the engine calls this once per frame, after the 2D stage is drawn */
export function glFrame(info: GLFrameInfo) {
  frameFn?.(info);
}
/** loads three.js and the layer (once); resolves to the module */
export function loadGL() {
  loading ??= timeLoad('3D layer (three.js)', import('./GLLayer'));
  return loading;
}
/** frees the WebGL context (leaving the show) */
export function disposeGL() {
  disposeFn?.();
  setGLStats(null);
}
