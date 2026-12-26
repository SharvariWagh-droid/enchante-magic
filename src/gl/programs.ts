/**
 * Waiting for shaders compiled ahead (renderer.compile + KHR_parallel_shader_compile)
 * without ever blocking the main thread.
 *
 * Anything that asks the GPU process a question (a program's link log, its uniforms, an
 * extension) waits there and then for that process to finish all the work queued before
 * it: seconds, while a world's shaders compile on Direct3D. So programs are only polled
 * (three.js's isReady), and each is looked over as soon as it is linked, while the show is
 * quiet, instead of on its first draw, usually the frame a guardian's world appears.
 */
import type * as THREE from 'three';

type Program = { isReady?: () => boolean; getUniforms?: () => unknown; getAttributes?: () => unknown };

/**
 * true once the driver has linked `p`; it is then looked over as three.js does on its first
 * draw (its uniforms and attributes looked up, its log read on the dev server): a few
 * milliseconds of asking the GPU per program, ~0.4 s over a world's first frame.
 * (three.js reports a program ready at once when the driver cannot compile in parallel.)
 */
export function linked(p: unknown): boolean {
  const q = p as Program;
  if (!(q.isReady?.() ?? true)) return false;
  try {
    q.getUniforms?.();
    q.getAttributes?.();
  } catch {
    // (looked over on its first draw instead)
  }
  return true;
}

/** resolves with the programs still compiling once fewer than `n` are (polled every 10 ms) */
export function whenFewer(renderer: THREE.WebGLRenderer, programs: readonly unknown[], n: number): Promise<unknown[]> {
  const gl = renderer.getContext();
  return new Promise((resolve) => {
    let left = [...programs];
    const check = () => {
      left = left.filter((p) => !linked(p));
      if (gl.isContextLost() || left.length < n) resolve(left);
      else setTimeout(check, 10);
    };
    check();
  });
}

/** resolves once every one of `programs` is linked (and looked over) */
export function whenLinked(renderer: THREE.WebGLRenderer, programs: readonly unknown[]): Promise<void> {
  return whenFewer(renderer, programs, 1).then(() => undefined);
}

/**
 * Shaders left compiling at once, for the whole show (the next is handed over as soon as
 * one is done). The driver's compiler threads are shared with everything else the browser
 * draws (its own 2D canvas shaders, a shader needed for the very next frame): handed ~70
 * heavy shaders at once, those urgent compiles queued behind them all and the GPU process
 * stood waiting, freezing the whole page for seconds (3.2 s in a trace of the forest's
 * load). A few at a time keep the cores as busy, with a short queue.
 */
export const IN_FLIGHT = 4;

/** a program still unlinked after this long no longer holds the others back (a driver that never says) */
const GATE_MS = 30_000;

/** each renderer's queue, and the programs handed over through it, with when */
type Gate = { queue: Promise<unknown>; compiling: { p: unknown; at: number }[] };
const gates = new WeakMap<object, Gate>();

function gateOf(renderer: THREE.WebGLRenderer): Gate {
  let g = gates.get(renderer);
  if (!g) gates.set(renderer, (g = { queue: Promise.resolve(), compiling: [] }));
  return g;
}

/** waits (polling every 10 ms) until fewer than IN_FLIGHT of the programs handed over through the queue are compiling */
async function opened(renderer: THREE.WebGLRenderer, g: Gate) {
  for (;;) {
    // (programs freed meanwhile, with a world or the context, are let go)
    const live = new Set<unknown>(renderer.info.programs ?? []);
    const now = performance.now();
    g.compiling = g.compiling.filter((c) => live.has(c.p) && now - c.at < GATE_MS);
    if (g.compiling.length < IN_FLIGHT || renderer.getContext().isContextLost()) return;
    g.compiling = g.compiling.filter((c) => !linked(c.p));
    if (g.compiling.length < IN_FLIGHT) return;
    await new Promise((r) => setTimeout(r, 10));
  }
}

/**
 * Runs `compile` (which hands shaders to the driver: renderer.compile…) once fewer than
 * IN_FLIGHT programs are compiling, in turn with everything else compiled ahead, and
 * resolves with the programs it made (handed over, not yet linked: see whenLinked).
 * `compile` runs later than asked, between frames: it sets up (and restores) whatever it
 * compiles against, and checks that what it compiles was not freed meanwhile. Nothing is
 * compiled on a lost context.
 */
export function queueCompile(renderer: THREE.WebGLRenderer, compile: () => void): Promise<unknown[]> {
  const g = gateOf(renderer);
  const job = g.queue.then(async () => {
    await opened(renderer, g);
    if (renderer.getContext().isContextLost()) return [];
    const before = programsNow(renderer);
    let fresh: unknown[] = [];
    try {
      compile();
    } finally {
      fresh = programsSince(renderer, before);
      const now = performance.now();
      for (const p of fresh) g.compiling.push({ p, at: now });
    }
    return fresh;
  });
  g.queue = job.catch(() => undefined);
  return job;
}

/** the programs three.js has made since `before` (a snapshot of renderer.info.programs) */
export function programsSince(renderer: THREE.WebGLRenderer, before: ReadonlySet<unknown>): unknown[] {
  return (renderer.info.programs ?? []).filter((p) => !before.has(p));
}

/** a snapshot of the renderer's programs, for programsSince */
export function programsNow(renderer: THREE.WebGLRenderer): Set<unknown> {
  return new Set(renderer.info.programs ?? []);
}
