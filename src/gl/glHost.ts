/**
 * The light half of the WebGL layer: no three.js here, so the engine can call it
 * every frame for free. The heavy half (`GLLayer`, which imports three.js) is
 * loaded only when a spell first needs a 3D effect, then registers its frame
 * function here.
 */
export interface GLFrameInfo {
  /** stage size in CSS px (= world units of the GL layer) */
  w: number;
  h: number;
  /** backing pixels per CSS px of the 2D stage */
  dpr: number;
  /** 0 = low … 2 = high */
  tier: number;
  /** Time Freeze: the 3D layer drains of colour with the rest of the stage */
  frozen?: boolean;
}

let stage: HTMLCanvasElement | null = null;
let frameFn: ((info: GLFrameInfo) => void) | null = null;
let disposeFn: (() => void) | null = null;
let loading: Promise<typeof import('./GLLayer')> | null = null;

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
  loading ??= import('./GLLayer');
  return loading;
}
/** frees the WebGL context (leaving the show) */
export function disposeGL() {
  disposeFn?.();
}
