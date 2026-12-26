/**
 * Realistic fire textures.
 *
 * A real flame is not a smooth teardrop: it is a turbulent sheet of glowing
 * gas, torn into licks and wisps, white-yellow where it is hottest (low in
 * the core) and cooling through orange to a deep translucent red at its
 * ragged tips. Each "flame lick" here is painted once, per pixel, from
 * domain-warped fractal noise shaped by a flame envelope and coloured through
 * a black-body ramp. A dozen variants per temperature are cached, so every
 * particle of fire gets its own shape; drawn additively and stacked, rising
 * and fading, they read as real fire.
 */
import { flamePixels, SIZE, VARIANTS } from './fireTexPaint';

const cache = new Map<string, HTMLCanvasElement>();

function toCanvas(d: Uint8ClampedArray): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d')!;
  const img = g.createImageData(SIZE, SIZE);
  img.data.set(d);
  g.putImageData(img, 0, 0);
  return c;
}

function paint(temp: 0 | 1 | 2, variant: number): HTMLCanvasElement {
  return toCanvas(flamePixels(temp, variant));
}

/** a random realistic flame lick of the given temperature (0 outer red, 1 body, 2 white-hot core) */
export function realFlame(temp: 0 | 1 | 2, variant = Math.floor(Math.random() * VARIANTS)): HTMLCanvasElement {
  variant = ((Math.floor(variant) % VARIANTS) + VARIANTS) % VARIANTS;
  let c = cache.get(`${temp}:${variant}`);
  if (c) return c;
  // not painted yet: reuse one that is (painting costs ~10 ms), else paint now
  for (let v = 0; v < VARIANTS; v++) {
    c = cache.get(`${temp}:${v}`);
    if (c) return c;
  }
  c = paint(temp, variant);
  cache.set(`${temp}:${variant}`, c);
  return c;
}

/** paint every variant up front */
export function warmFire() {
  for (const t of [0, 1, 2] as const) for (let v = 0; v < VARIANTS; v++) if (!cache.has(`${t}:${v}`)) cache.set(`${t}:${v}`, paint(t, v));
}

/**
 * Paint every variant ahead of need without touching the show's frames: a worker does
 * the maths (each lick is ~30 ms of noise on a laptop, which used to run on the main
 * thread and, with no idle time in a busy spell, was forced through every two seconds
 * as a stutter); the main thread only copies the finished pixels into a canvas. With
 * no worker, they are painted one at a time in idle moments as before.
 */
export function warmFireIdle() {
  const todo: [0 | 1 | 2, number][] = [];
  for (let v = 0; v < VARIANTS; v++) for (const t of [1, 0, 2] as const) todo.push([t, v]);
  try {
    const w = new Worker(new URL('./fireTex.worker.ts', import.meta.url), { type: 'module', name: 'fire-textures' });
    let left = todo.length;
    w.onmessage = (e: MessageEvent<{ t: 0 | 1 | 2; v: number; d: Uint8ClampedArray }>) => {
      const { t, v, d } = e.data;
      if (!cache.has(`${t}:${v}`)) cache.set(`${t}:${v}`, toCanvas(d));
      if (--left <= 0) w.terminate();
    };
    w.onerror = () => {
      w.terminate();
      idle(todo.filter(([t, v]) => !cache.has(`${t}:${v}`)));
    };
    w.postMessage(todo);
    return;
  } catch {
    /* no module workers: paint in idle moments */
  }
  idle(todo);
}

function idle(todo: [0 | 1 | 2, number][]) {
  const step = () => {
    const next = todo.shift();
    if (!next) return;
    const [t, v] = next;
    if (!cache.has(`${t}:${v}`)) cache.set(`${t}:${v}`, paint(t, v));
    schedule();
  };
  const schedule = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: 2000 });
    else setTimeout(step, 50);
  };
  schedule();
}
