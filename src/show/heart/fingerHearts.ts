import { clamp, rand } from '../../core/math';
import { cachedSprite, starSprite, glowSprite } from '../../effects/sprites';
import type { ParticleSystem } from '../../effects/ParticleSystem';
import type { HandSide } from '../../vision/types';

/**
 * Little floating hearts from the Korean finger heart (one hand each).
 * Each heart pops out between the crossed fingertips, floats up with a gentle
 * sway and a sparkle trail, and fades. The colour follows where on the stage
 * the hand is (high: pink, middle: red, low: purple), the left hand leans pink
 * and the right red, and now and then a surprise colour appears (blue,
 * lavender, peach, gold, rainbow). Sprites are painted once per colour.
 */

export type HeartFamily = 'pink' | 'red' | 'purple' | 'blue' | 'lavender' | 'peach' | 'gold' | 'rainbow';

const PALETTE: Record<HeartFamily, { base: string; light: string; glow: string }> = {
  pink: { base: '#ff5fa2', light: '#ffc2dc', glow: '#ff8cc0' },
  red: { base: '#e0213f', light: '#ff8a94', glow: '#ff4d64' },
  purple: { base: '#8e3fd6', light: '#d6b0ff', glow: '#b07cff' },
  blue: { base: '#3b82f6', light: '#bcd8ff', glow: '#6aa8ff' },
  lavender: { base: '#b39ddb', light: '#eee5ff', glow: '#cdb8ff' },
  peach: { base: '#ff9a76', light: '#ffe0cf', glow: '#ffb894' },
  gold: { base: '#e7b53c', light: '#fff1b8', glow: '#ffd76a' },
  rainbow: { base: '#ff5fa2', light: '#ffffff', glow: '#ffd1f0' },
};

/** a small deterministic hash so colour choices are testable and varied */
function h01(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * The colour of a heart made at height `y01` (0 = top of the stage, 1 = bottom)
 * by `side`, the `n`-th heart of that hand. The first heart is always the
 * colour of its band (the middle band: left pink, right red); later ones keep
 * that colour most of the time and sometimes surprise.
 */
export function heartColorFor(y01: number, side: HandSide, n: number): { family: HeartFamily } {
  const band: HeartFamily = y01 < 0.36 ? 'pink' : y01 > 0.66 ? 'purple' : side === 'left' ? 'pink' : 'red';
  if (n === 0) return { family: band };
  const r = h01(n * 7.13 + (side === 'left' ? 3.1 : 9.7) + Math.floor(y01 * 10) * 0.37);
  if (r < 0.7) return { family: band };
  const extras: Record<'pink' | 'red' | 'purple', HeartFamily[]> = {
    pink: ['lavender', 'peach', 'gold', 'rainbow'],
    red: ['peach', 'gold', 'pink', 'rainbow'],
    purple: ['blue', 'lavender', 'rainbow', 'blue'],
  };
  const list = extras[band as 'pink' | 'red' | 'purple'];
  return { family: list[Math.min(list.length - 1, Math.floor(((r - 0.7) / 0.3) * list.length))] };
}

function heartPath(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  // two lobes and a soft point; s = half width
  g.beginPath();
  g.moveTo(cx, cy + s * 0.92);
  g.bezierCurveTo(cx - s * 1.05, cy + s * 0.2, cx - s * 1.05, cy - s * 0.75, cx - s * 0.5, cy - s * 0.78);
  g.bezierCurveTo(cx - s * 0.18, cy - s * 0.8, cx, cy - s * 0.55, cx, cy - s * 0.38);
  g.bezierCurveTo(cx, cy - s * 0.55, cx + s * 0.18, cy - s * 0.8, cx + s * 0.5, cy - s * 0.78);
  g.bezierCurveTo(cx + s * 1.05, cy - s * 0.75, cx + s * 1.05, cy + s * 0.2, cx, cy + s * 0.92);
  g.closePath();
}

/** a glossy, softly lit heart (cached per colour) */
export function heartSprite(family: HeartFamily) {
  return cachedSprite(`fheart:${family}`, 128, (g, S) => {
    const c = S / 2;
    const s = S * 0.36;
    const p = PALETTE[family];
    // soft outer glow
    g.save();
    g.shadowColor = p.glow;
    g.shadowBlur = S * 0.1;
    heartPath(g, c, c, s);
    if (family === 'rainbow') {
      const gr = g.createLinearGradient(c - s, c - s, c + s, c + s);
      ['#ff5f6d', '#ffb347', '#ffe36e', '#7be0a0', '#5fb7ff', '#b38bff'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
      g.fillStyle = gr;
    } else {
      const gr = g.createRadialGradient(c - s * 0.3, c - s * 0.35, s * 0.1, c, c + s * 0.1, s * 1.15);
      gr.addColorStop(0, p.light);
      gr.addColorStop(0.45, p.base);
      gr.addColorStop(1, p.base);
      g.fillStyle = gr;
    }
    g.fill();
    g.restore();
    // rim shade at the bottom for depth
    g.save();
    heartPath(g, c, c, s);
    g.clip();
    const sh = g.createLinearGradient(0, c - s, 0, c + s);
    sh.addColorStop(0.55, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(40,0,30,0.32)');
    g.fillStyle = sh;
    g.fillRect(0, 0, S, S);
    // glossy highlight on the left lobe
    g.globalAlpha = 0.85;
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath();
    g.ellipse(c - s * 0.45, c - s * 0.42, s * 0.2, s * 0.11, -0.6, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.6;
    g.beginPath();
    g.arc(c - s * 0.2, c - s * 0.56, s * 0.05, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });
}

interface FloatingHeart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  sway: number;
  phase: number;
  rot: number;
  family: HeartFamily;
  trailAcc: number;
}

const LIFE = 3.6;
const MAX_HEARTS = 24;

export class FingerHearts {
  private hearts: FloatingHeart[] = [];
  private made: Record<HandSide, number> = { left: 0, right: 0 };
  private lastAt: Record<HandSide, { x: number; y: number; t: number } | null> = { left: null, right: null };

  get count() {
    return this.hearts.length;
  }
  /** hearts made so far by each hand (for status text and tests) */
  get totals() {
    return { ...this.made };
  }

  reset() {
    this.hearts = [];
    this.made = { left: 0, right: 0 };
    this.lastAt = { left: null, right: null };
  }

  /**
   * A new heart at (x, y) stage px. `y01` is the height on the stage (0 top),
   * `unit` the stage's size unit, `t` seconds.
   */
  spawn(x: number, y: number, side: HandSide, y01: number, unit: number, t: number, particles?: ParticleSystem) {
    const n = this.made[side]++;
    const { family } = heartColorFor(clamp(y01), side, n);
    // repeated hearts from the same spot spread out instead of stacking
    const last = this.lastAt[side];
    let ox = rand(-0.012, 0.012) * unit;
    if (last && t - last.t < 2.5 && Math.hypot(last.x - x, last.y - y) < unit * 0.06) ox += (n % 2 ? 1 : -1) * unit * rand(0.03, 0.05);
    this.lastAt[side] = { x, y, t };
    const size = unit * rand(0.05, 0.068);
    if (this.hearts.length >= MAX_HEARTS) this.hearts.shift();
    this.hearts.push({
      x: x + ox,
      y: y - size * 0.25,
      vx: (side === 'left' ? -1 : 1) * unit * rand(0.004, 0.02),
      vy: -unit * rand(0.085, 0.12),
      size,
      age: 0,
      life: LIFE + rand(-0.3, 0.5),
      sway: unit * rand(0.012, 0.022),
      phase: rand(0, Math.PI * 2),
      rot: rand(-0.18, 0.18),
      family,
      trailAcc: 0,
    });
    // a little pop of sparkles where it forms
    if (particles) {
      const col = PALETTE[family].glow;
      for (let i = 0; i < 10; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(40, 130) * (unit / 700);
        particles.spawn({ sprite: starSprite(col), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, drag: 2.5, size: rand(5, 10) * (unit / 700), max: rand(0.5, 0.9), additive: true });
      }
    }
    return family;
  }

  update(dt: number, unit: number, intensity: number, particles?: ParticleSystem) {
    for (const h of this.hearts) {
      h.age += dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy *= 1 - 0.12 * dt; // eases as it rises
      // sparkle trail
      h.trailAcc += dt * 26 * Math.max(0.35, intensity);
      while (particles && h.trailAcc >= 1) {
        h.trailAcc -= 1;
        const sx = h.x + Math.sin(h.age * 2.2 + h.phase) * h.sway + rand(-0.25, 0.25) * h.size;
        particles.spawn({
          sprite: starSprite(PALETTE[h.family].light),
          x: sx,
          y: h.y + h.size * 0.45,
          vx: rand(-12, 12),
          vy: rand(6, 26),
          drag: 1.6,
          size: rand(3, 7) * (unit / 700),
          max: rand(0.45, 0.9),
          additive: true,
        });
      }
    }
    this.hearts = this.hearts.filter((h) => h.age < h.life);
  }

  render(g: CanvasRenderingContext2D) {
    for (const h of this.hearts) {
      const pop = h.age < 0.35 ? 0.4 + 0.75 * Math.sin((h.age / 0.35) * (Math.PI / 2)) * (1 + 0.25 * Math.sin((h.age / 0.35) * Math.PI)) : 1;
      const a = clamp(h.age / 0.15) * (1 - clamp((h.age - (h.life - 0.9)) / 0.9));
      if (a <= 0) continue;
      const x = h.x + Math.sin(h.age * 2.2 + h.phase) * h.sway;
      const beat = 1 + 0.06 * Math.max(0, Math.sin(h.age * 8)) ** 6;
      const s = h.size * pop * beat;
      g.save();
      g.globalAlpha = a * 0.55;
      g.globalCompositeOperation = 'lighter';
      const glow = glowSprite(PALETTE[h.family].glow);
      g.drawImage(glow, x - s * 1.6, h.y - s * 1.6, s * 3.2, s * 3.2);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = a;
      g.translate(x, h.y);
      g.rotate(h.rot + Math.sin(h.age * 1.7 + h.phase) * 0.12);
      const spr = heartSprite(h.family);
      g.drawImage(spr, -s * 1.4, -s * 1.4, s * 2.8, s * 2.8);
      g.restore();
    }
  }
}
