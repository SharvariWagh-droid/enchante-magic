/**
 * Measurements for the performance meter that come from outside the engine's
 * frame loop: how long each lazily loaded module took to arrive, and what the
 * WebGL layer drew last frame. Light (no imports), so any module can report.
 */

export interface LoadMark {
  name: string;
  ms: number;
  /** performance.now() when it finished */
  at: number;
}

const marks: LoadMark[] = [];

export function recordLoad(name: string, ms: number) {
  marks.push({ name, ms: Math.round(ms), at: performance.now() });
  if (marks.length > 24) marks.shift();
}

/** times a promise (a dynamic import, a model load) and records it once it resolves */
export function timeLoad<T>(name: string, p: Promise<T>): Promise<T> {
  const t0 = performance.now();
  return p.then((v) => {
    recordLoad(name, performance.now() - t0);
    return v;
  });
}

/** the most recent loads, newest first */
export function recentLoads(n = 4): LoadMark[] {
  return marks.slice(-n).reverse();
}

export interface GLStats {
  /** draw calls and triangles over all of last frame's GPU passes (3D, compositor, kingdom) */
  calls: number;
  triangles: number;
  /** live GPU programs, geometries and textures */
  programs: number;
  geometries: number;
  textures: number;
}

let gl: GLStats | null = null;
export function setGLStats(s: GLStats | null) {
  gl = s;
}
/** null while the 3D layer is not loaded */
export function glStats(): GLStats | null {
  return gl;
}
