import { clamp, rand } from '../../core/math';
import { cachedSprite, petalSprite, starSprite, glowSprite } from '../../effects/sprites';
import type { ParticleSystem } from '../../effects/ParticleSystem';
import type { HandSide } from '../../vision/types';

/**
 * Large glass hearts from the Korean finger heart (one hand each; several float at
 * once, each on its own path).
 * Each heart blooms out between the crossed fingertips, follows the hand for a
 * moment, floats up with a gentle sway, a soft aura and a few sparkles. It is
 * medium-transparent (you see through it) with a glowing rim. When its time is up
 * it TURNS INTO FLOWERS: it glows brighter and sheds petals, breaks into a burst of
 * petals, and a ring of blossoms opens where it was and drifts gently away.
 * Colours (pink, rose, lavender, soft red): the left hand makes pink hearts, the
 * right hand soft red ones, and a hand held low makes purple; repeated hearts take
 * turns with lavender, rose and coral. Two hands together always make two different
 * colours. Hearts never cover the face. Sprites are painted once per colour.
 */

export type HeartFamily = 'pink' | 'red' | 'purple' | 'blue' | 'lavender' | 'peach' | 'gold' | 'aqua' | 'coral' | 'rainbow' | 'rose';

const PALETTE: Record<HeartFamily, { base: string; light: string; glow: string }> = {
  pink: { base: '#ff5fa2', light: '#ffc2dc', glow: '#ff8cc0' },
  red: { base: '#e8455e', light: '#ffa3ad', glow: '#ff6478' },
  purple: { base: '#8e3fd6', light: '#d6b0ff', glow: '#b07cff' },
  blue: { base: '#3b82f6', light: '#bcd8ff', glow: '#6aa8ff' },
  lavender: { base: '#b39ddb', light: '#eee5ff', glow: '#cdb8ff' },
  peach: { base: '#ff9a76', light: '#ffe0cf', glow: '#ffb894' },
  gold: { base: '#e7b53c', light: '#fff1b8', glow: '#ffd76a' },
  aqua: { base: '#22b8c8', light: '#c4f6ff', glow: '#5fe0f0' },
  coral: { base: '#ff6b6b', light: '#ffd3c8', glow: '#ff9a8a' },
  rainbow: { base: '#ff5fa2', light: '#ffffff', glow: '#ffd1f0' },
  rose: { base: '#e2507c', light: '#ffc6d6', glow: '#ff7fa3' },
};

/** the colours that take turns with a hand's own colour, in order */
export const EXTRA_COLOURS: HeartFamily[] = ['lavender', 'rose', 'coral'];

/**
 * The colour of a heart of `side` made at height `y01` (0 = top of the stage,
 * 1 = bottom), the `n`-th one in a row from that hand at that height. Its own
 * colour: left pink, right red, purple when the hand is low (lower third).
 * The first heart at a new height, and every other one after it, has that
 * colour; the ones between take turns through EXTRA_COLOURS (each hand
 * starting at a different place, so they rarely match).
 */
export function heartColorFor(y01: number, side: HandSide, n: number): { family: HeartFamily } {
  const own: HeartFamily = y01 > 0.66 ? 'purple' : side === 'left' ? 'pink' : 'red';
  if (n % 2 === 0) return { family: own };
  const k = (Math.floor(n / 2) + (side === 'left' ? 0 : 3)) % EXTRA_COLOURS.length;
  return { family: EXTRA_COLOURS[k] };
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

/**
 * A glass heart (cached per colour): a see-through body, deeper at the rim
 * than in the middle, a glowing gradient edge, a soft inner light and a
 * glossy highlight. Drawn at partial opacity on top, so it stays
 * medium-transparent over the camera picture.
 */
export function heartSprite(family: HeartFamily) {
  return cachedSprite(`fheart2:${family}`, 256, (g, S) => {
    const c = S / 2;
    const s = S * 0.34;
    const p = PALETTE[family];
    const rainbow = (gr: CanvasGradient) => ['#ff5f6d', '#ffb347', '#ffe36e', '#7be0a0', '#5fb7ff', '#b38bff'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    // body: clearer in the middle, richer towards the edge (like coloured glass)
    g.save();
    heartPath(g, c, c, s);
    g.clip();
    if (family === 'rainbow') {
      const gr = g.createLinearGradient(c - s, c - s, c + s, c + s);
      rainbow(gr);
      g.globalAlpha = 0.7;
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      g.globalAlpha = 1;
    } else {
      const gr = g.createRadialGradient(c - s * 0.15, c - s * 0.2, s * 0.05, c, c + s * 0.05, s * 1.15);
      gr.addColorStop(0, hexA(p.light, 0.42));
      gr.addColorStop(0.5, hexA(p.base, 0.55));
      gr.addColorStop(1, hexA(p.base, 0.95));
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
    }
    // inner light rising from the point
    const il = g.createRadialGradient(c, c + s * 0.35, 0, c, c + s * 0.35, s * 0.8);
    il.addColorStop(0, 'rgba(255,255,255,0.28)');
    il.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = il;
    g.fillRect(0, 0, S, S);
    g.restore();
    // glowing rim: a soft halo, then a bright fine edge
    g.save();
    g.shadowColor = p.glow;
    g.shadowBlur = S * 0.06;
    g.lineWidth = S * 0.022;
    if (family === 'rainbow') {
      const gr = g.createLinearGradient(c - s, c - s, c + s, c + s);
      rainbow(gr);
      g.strokeStyle = gr;
    } else {
      const gr = g.createLinearGradient(c, c - s, c, c + s);
      gr.addColorStop(0, p.light);
      gr.addColorStop(1, p.glow);
      g.strokeStyle = gr;
    }
    heartPath(g, c, c, s);
    g.stroke();
    g.shadowBlur = 0;
    g.lineWidth = S * 0.006;
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    heartPath(g, c, c, s * 0.985);
    g.stroke();
    g.restore();
    // glossy highlights on the left lobe
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    g.ellipse(c - s * 0.47, c - s * 0.42, s * 0.2, s * 0.09, -0.65, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.55;
    g.beginPath();
    g.arc(c - s * 0.2, c - s * 0.58, s * 0.045, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });
}

/** '#rrggbb' with alpha */
function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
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
  side: HandSide;
  /** where it sits relative to the hand while it still follows it */
  ox: number;
  oy: number;
  /** it has turned into flowers */
  bloomed: boolean;
  petalAcc: number;
}

/** a small blossom (cached per colour): five rounded petals round a golden heart */
export function blossomSprite(petal: string, light: string) {
  return cachedSprite(`blossom:${petal}`, 96, (g, S) => {
    const c = S / 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = c + Math.cos(a) * S * 0.2;
      const py = c + Math.sin(a) * S * 0.2;
      const gr = g.createRadialGradient(c, c, S * 0.04, px, py, S * 0.2);
      gr.addColorStop(0, light);
      gr.addColorStop(1, petal);
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(px, py, S * 0.2, S * 0.15, a, 0, Math.PI * 2);
      g.fill();
    }
    const cg = g.createRadialGradient(c, c, 0, c, c, S * 0.09);
    cg.addColorStop(0, '#fff6c8');
    cg.addColorStop(1, '#f0b23a');
    g.fillStyle = cg;
    g.beginPath();
    g.arc(c, c, S * 0.085, 0, Math.PI * 2);
    g.fill();
  });
}

/** the heart's life: it turns into flowers this long before its end */
const BLOOM_BEFORE = 0.7;
const LIFE = 4.6;
const MAX_HEARTS = 12;

export class FingerHearts {
  private hearts: FloatingHeart[] = [];
  private made: Record<HandSide, number> = { left: 0, right: 0 };
  private streak: Record<HandSide, { band: number; n: number }> = { left: { band: -1, n: 0 }, right: { band: -1, n: 0 } };
  private lastAt: Record<HandSide, { x: number; y: number; t: number; family?: HeartFamily } | null> = { left: null, right: null };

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
    this.streak = { left: { band: -1, n: 0 }, right: { band: -1, n: 0 } };
    this.lastAt = { left: null, right: null };
  }

  /**
   * A new heart at (x, y) stage px. `y01` is the height on the stage (0 top),
   * `unit` the stage's size unit, `t` seconds.
   */
  spawn(x: number, y: number, side: HandSide, y01: number, unit: number, t: number, particles?: ParticleSystem) {
    const n = this.made[side]++;
    // count repeats at the same height: moving the hand starts again with its own colour
    const band = y01 > 0.66 ? 1 : 0;
    const st = this.streak[side];
    const k = st.band === band ? ++st.n : ((st.band = band), (st.n = 0));
    let { family } = heartColorFor(clamp(y01), side, k);
    // both hands at once: always two different hearts
    const other = this.lastAt[side === 'left' ? 'right' : 'left'];
    if (other && other.family === family && t - other.t < 0.6) family = EXTRA_COLOURS[(n + (side === 'left' ? 1 : 4)) % EXTRA_COLOURS.length];
    // repeated hearts from the same spot spread out instead of stacking
    const last = this.lastAt[side];
    let ox = rand(-0.01, 0.01) * unit;
    if (last && t - last.t < 2.5 && Math.hypot(last.x - x, last.y - y) < unit * 0.1) ox += (n % 2 ? 1 : -1) * unit * rand(0.06, 0.09);
    this.lastAt[side] = { x, y, t, family };
    // (large hearts: about a quarter of the stage high)
    const size = unit * rand(0.24, 0.29);
    if (this.hearts.length >= MAX_HEARTS) this.hearts.shift();
    this.hearts.push({
      x: x + ox,
      y: y - size * 0.6,
      vx: (side === 'left' ? -1 : 1) * unit * rand(0.004, 0.014),
      vy: -unit * rand(0.05, 0.07),
      size,
      age: 0,
      life: LIFE + rand(-0.3, 0.4),
      sway: unit * rand(0.012, 0.02),
      phase: rand(0, Math.PI * 2),
      rot: rand(-0.14, 0.14),
      family,
      trailAcc: 0,
      side,
      ox,
      oy: -size * 0.6,
      bloomed: false,
      petalAcc: 0,
    });
    // a soft bloom of sparkles where it forms (a few: they are cheap but add up)
    if (particles) {
      const col = PALETTE[family].glow;
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(60, 160) * (unit / 700);
        particles.spawn({ sprite: starSprite(col), x, y: y - size * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, drag: 2.5, size: rand(6, 12) * (unit / 700), max: rand(0.5, 0.9), additive: true });
      }
    }
    return family;
  }

  /**
   * Hearts still young drift with the hand that made them (pass its fingertip
   * point in stage px, or null when the hand is gone).
   */
  follow(side: HandSide, at: { x: number; y: number } | null, dt: number) {
    if (!at) return;
    for (const h of this.hearts) {
      if (h.side !== side || h.age > 1.2) continue;
      const k = clamp(dt * 6) * (1 - h.age / 1.2);
      const rise = h.vy * h.age;
      h.x += (at.x + h.ox - h.x) * k;
      h.y += (at.y + h.oy + rise - h.y) * k;
    }
  }

  /**
   * `face`: a circle (stage px) the hearts keep out of, so they never cover it.
   */
  update(dt: number, unit: number, intensity: number, particles?: ParticleSystem, face?: { x: number; y: number; r: number } | null) {
    for (const h of this.hearts) {
      h.age += dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy *= 1 - 0.12 * dt; // eases as it rises
      if (face) {
        const dx = h.x - face.x;
        const dy = h.y - face.y;
        const d = Math.hypot(dx, dy);
        const min = face.r + h.size * 0.9;
        if (d < min) {
          // slide sideways, out of the face (away from its middle)
          const dir = dx === 0 ? (h.side === 'left' ? -1 : 1) : Math.sign(dx);
          h.x += dir * Math.min(min - d, unit * 0.9 * dt + (min - d) * clamp(dt * 8));
        }
      }
      // a light sparkle trail
      h.trailAcc += dt * 7 * Math.max(0.35, intensity);
      while (particles && h.trailAcc >= 1) {
        h.trailAcc -= 1;
        const sx = h.x + Math.sin(h.age * 2.2 + h.phase) * h.sway + rand(-0.3, 0.3) * h.size;
        particles.spawn({
          sprite: starSprite(PALETTE[h.family].light),
          x: sx,
          y: h.y + h.size * 0.5,
          vx: rand(-12, 12),
          vy: rand(6, 26),
          drag: 1.6,
          size: rand(4, 8) * (unit / 700),
          max: rand(0.45, 0.9),
          additive: true,
        });
      }
    }
    for (const h of this.hearts) this.toFlowers(h, dt, unit, intensity, particles);
    this.hearts = this.hearts.filter((h) => h.age < h.life);
  }

  /** where the heart is drawn now (its sway included) */
  private drawX(h: FloatingHeart) {
    return h.x + Math.sin(h.age * 2.2 + h.phase) * h.sway;
  }

  /**
   * Its last moments: it glows and sheds a few petals, then breaks into a burst of
   * petals and a ring of blossoms that open where it was and drift gently away.
   */
  private toFlowers(h: FloatingHeart, dt: number, unit: number, intensity: number, particles?: ParticleSystem) {
    if (!particles) return;
    const p = PALETTE[h.family];
    const x = this.drawX(h);
    const k = unit / 700;
    const left = h.life - h.age;
    if (!h.bloomed && left < BLOOM_BEFORE + 0.9) {
      // glowing, a petal or two falling from it
      h.petalAcc += dt * 9 * Math.max(0.4, intensity);
      while (h.petalAcc >= 1) {
        h.petalAcc -= 1;
        const a = rand(0, Math.PI * 2);
        particles.spawn({ sprite: petalSprite(p.base, p.light), x: x + Math.cos(a) * h.size * 0.6, y: h.y + Math.sin(a) * h.size * 0.5, vx: rand(-30, 30), vy: rand(10, 50), gravity: 40, turb: 40, flutter: 0.85, size: rand(9, 15) * k, max: rand(1.4, 2.2), rot: rand(0, 6.28), vrot: rand(-3, 3) });
      }
    }
    if (h.bloomed || left > BLOOM_BEFORE) return;
    h.bloomed = true;
    // it breaks into petals…
    const n = Math.round(16 * Math.max(0.5, intensity)) + 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const v = rand(70, 190) * k;
      particles.spawn({ sprite: petalSprite(p.base, p.light), x: x + Math.cos(a) * h.size * 0.4, y: h.y + Math.sin(a) * h.size * 0.35, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 25 * k, drag: 0.9, gravity: 45, turb: 50, flutter: 0.85, size: rand(11, 18) * k, max: rand(2.0, 3.2), rot: rand(0, 6.28), vrot: rand(-2.5, 2.5) });
    }
    // …and blossoms open along its outline, then float away
    const m = Math.round(5 + 3 * Math.max(0.4, intensity));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const bx = x + Math.cos(a) * h.size * 0.55;
      const by = h.y + Math.sin(a) * h.size * 0.45;
      const fam = i % 3 === 0 ? PALETTE.lavender : i % 3 === 1 ? p : PALETTE.pink;
      particles.spawn({ sprite: blossomSprite(fam.base, fam.light), x: bx, y: by, vx: Math.cos(a) * 18 * k, vy: -rand(14, 34) * k, drag: 0.4, turb: 18, size: rand(22, 32) * k * (h.size / (unit * 0.26)), grow: 1.9, max: rand(2.2, 3.0), rot: rand(0, 6.28), vrot: rand(-0.8, 0.8) });
    }
    particles.spawn({ sprite: glowSprite(p.glow), additive: true, x, y: h.y, size: h.size * 2.4, grow: 1.6, max: 0.6, alpha: 0.7 });
    for (let i = 0; i < 8; i++) {
      const a = rand(0, Math.PI * 2);
      particles.spawn({ sprite: starSprite(p.light), additive: true, x, y: h.y, vx: Math.cos(a) * rand(80, 220) * k, vy: Math.sin(a) * rand(80, 220) * k, drag: 2.2, size: rand(6, 12) * k, max: rand(0.5, 1.0) });
    }
  }

  render(g: CanvasRenderingContext2D) {
    for (const h of this.hearts) {
      // it expands smoothly out of the fingers (a gentle overshoot), then breathes
      const q = clamp(h.age / 0.55);
      const pop = 0.25 + 0.75 * (1 - (1 - q) ** 3) + 0.06 * Math.sin(q * Math.PI);
      // (it brightens as it turns to flowers, then breaks apart: a quick fade, swelling)
      const left = h.life - h.age;
      const glowUp = 1 + 1.4 * clamp((BLOOM_BEFORE + 0.9 - left) / 0.9);
      const a = clamp(h.age / 0.2) * clamp((left - (BLOOM_BEFORE - 0.35)) / 0.35);
      if (a <= 0) continue;
      const x = this.drawX(h);
      const beat = 1 + 0.035 * Math.sin(h.age * 3.2 + h.phase);
      const s = h.size * pop * beat * (1 + 0.25 * clamp((BLOOM_BEFORE - left) / 0.35));
      g.save();
      g.globalAlpha = Math.min(1, a * 0.4 * glowUp);
      g.globalCompositeOperation = 'lighter';
      const glow = glowSprite(PALETTE[h.family].glow);
      g.drawImage(glow, x - s * 1.6, h.y - s * 1.6, s * 3.2, s * 3.2);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = a * 0.72;
      g.translate(x, h.y);
      g.rotate(h.rot + Math.sin(h.age * 1.7 + h.phase) * 0.12);
      const spr = heartSprite(h.family);
      g.drawImage(spr, -s * 1.47, -s * 1.47, s * 2.94, s * 2.94);
      g.restore();
    }
  }
}
