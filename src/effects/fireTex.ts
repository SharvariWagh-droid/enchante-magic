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

const SIZE = 96;
const VARIANTS = 10;
const cache = new Map<string, HTMLCanvasElement>();

function hash(x: number, y: number, s: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

function vnoise(x: number, y: number, s: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s);
  const b = hash(x0 + 1, y0, s);
  const c = hash(x0, y0 + 1, s);
  const d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, s: number) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let o = 0; o < 4; o++) {
    v += amp * vnoise(x * f, y * f, s + o * 13);
    f *= 2.03;
    amp *= 0.5;
  }
  return v;
}

/** black-body-ish ramp: t 0 (cool) … 1 (white-hot) → rgb */
function ramp(t: number): [number, number, number] {
  const stops: [number, number, number, number][] = [
    [0.0, 70, 8, 2],
    [0.25, 170, 30, 6],
    [0.45, 235, 85, 14],
    [0.65, 255, 150, 40],
    [0.82, 255, 210, 110],
    [1.0, 255, 250, 225],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, r0, g0, b0] = stops[i - 1];
      const [t1, r1, g1, b1] = stops[i];
      const k = (t - t0) / (t1 - t0);
      return [r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k];
    }
  }
  return [255, 250, 225];
}

function paint(temp: 0 | 1 | 2, variant: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d')!;
  const img = g.createImageData(SIZE, SIZE);
  const d = img.data;
  const seed = variant * 7.3 + temp * 31.1;
  // hotter licks are smaller, rounder and brighter; outer ones tall and torn
  const heat = temp === 2 ? 0.22 : temp === 1 ? 0.06 : -0.08;
  const width = temp === 2 ? 0.34 : temp === 1 ? 0.3 : 0.27;
  const lean = (hash(variant, temp, 3) - 0.5) * 0.25;
  for (let py = 0; py < SIZE; py++) {
    // v: 0 at the base (bottom of the sprite) … 1 at the tip
    const v = 1 - (py + 0.5) / SIZE;
    for (let px = 0; px < SIZE; px++) {
      const u = (px + 0.5) / SIZE - 0.5;
      // domain warp: the flame is pushed sideways more the higher it rises
      const wx = fbm(u * 3 + seed, v * 2.2 - seed, seed) - 0.5;
      const wy = fbm(u * 3 - seed, v * 2.2 + seed * 0.5, seed + 5) - 0.5;
      const uu = u - lean * v * v - wx * 0.35 * (0.2 + v);
      // flame envelope: round bulb near the base narrowing to a tip
      const base = Math.max(0, 1 - Math.pow(Math.max(0, (0.16 - v) / 0.16), 2));
      const half = width * Math.pow(Math.max(0, 1 - v), 0.75) * (0.55 + 0.45 * base);
      const env = Math.max(0, 1 - Math.abs(uu) / (half + 1e-3));
      // turbulence tears the edges and the upper part into licks
      const n = fbm(uu * 5 + seed, (v + wy * 0.3) * 3.2 - seed * 0.7, seed + 9);
      let dens = env * (0.65 + 0.7 * n) - v * 0.55 - (1 - env) * 0.2;
      // a soft, rounded foot instead of a flat cut at the sprite's edge
      const foot = Math.min(1, v / 0.14);
      dens = Math.max(0, Math.min(1, dens * 1.7 * foot * foot * (3 - 2 * foot)));
      if (dens <= 0.003) continue;
      // temperature: hottest low in the core, cooling up and outwards
      const t = Math.max(0, Math.min(1, dens * (0.7 + heat) * (1.1 - v * 0.6) + heat * env * (1 - v)));
      const [r, gg, b] = ramp(t);
      const o = (py * SIZE + px) * 4;
      d[o] = r;
      d[o + 1] = gg;
      d[o + 2] = b;
      // the cool red tips are thin and see-through, the core is dense
      d[o + 3] = Math.min(255, 255 * Math.pow(dens, 1.2) * (0.5 + 0.4 * t));
    }
  }
  g.putImageData(img, 0, 0);
  return c;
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

/** paint the variants one at a time in idle moments, so nothing ever stutters */
export function warmFireIdle() {
  const todo: [0 | 1 | 2, number][] = [];
  for (let v = 0; v < VARIANTS; v++) for (const t of [1, 0, 2] as const) todo.push([t, v]);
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
