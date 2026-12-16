/**
 * Each dragon's own magic:
 *
 * - AMETHYST (arcane): a slowly turning circle of glowing runes under it,
 *   rose-gold motes spiralling up;
 * - EMBER (fire): embers rising from the shell, a little flame when it breathes;
 * - FROST (frost): snowflakes drifting down around it, a frosty mist when it breathes;
 * - VERDANT (bloom): petals and leaves fluttering about, a burst of blossoms;
 * - CELESTIAL (stars): stars twinkling in and out around it, a halo of
 *   nebula light, a shower of stardust.
 *
 * `ambient` runs every frame (a few particles a second), `burst` is its
 * signature move (when it shows off, and when you boop it), `drawHalo`
 * paints the lasting light behind it.
 */
import { rand, type Vec2 } from '../../core/math';
import { crystalSprite, flameSprite, glowSprite, leafSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { FrameContext } from '../types';
import { TAU, hexA } from './texture';
import type { DragonVariant } from './variants';

/** a few particles a second around the dragon (`at` = its chest, E = egg height in px) */
export function ambient(ctx: FrameContext, v: DragonVariant, at: Vec2, E: number) {
  const rate = { arcane: 7, fire: 9, frost: 6, bloom: 3.5, stars: 9 }[v.magic] * ctx.intensity;
  if (Math.random() > rate * ctx.dt) return;
  const P = ctx.particles;
  switch (v.magic) {
    case 'arcane': {
      const a = rand(0, TAU);
      const r = E * rand(0.45, 0.8);
      P.spawn({ sprite: starSprite(Math.random() < 0.5 ? '#ffb3e6' : '#f6c88f'), x: at.x + Math.cos(a) * r, y: at.y + E * 0.45 + Math.sin(a) * r * 0.3, vx: -Math.sin(a) * E * 0.35, vy: -E * rand(0.35, 0.6), size: rand(5, 10), max: rand(1.2, 2), drag: 0.4, additive: true, twinkle: 6 });
      break;
    }
    case 'fire':
      P.spawn({ sprite: flameSprite(Math.random() < 0.6 ? '#ff8a1f' : '#ffd36b'), x: at.x + rand(-0.45, 0.45) * E, y: at.y + E * 0.45, vx: rand(-0.1, 0.1) * E, vy: -E * rand(0.5, 0.9), size: rand(0.03, 0.06) * E, grow: 0.2, max: rand(0.8, 1.4), turb: 40, additive: true });
      break;
    case 'frost':
      P.spawn({ sprite: crystalSprite('#e4f7ff'), x: at.x + rand(-1, 1) * E, y: at.y - E * rand(0.6, 1.1), vx: rand(-0.1, 0.1) * E, vy: E * rand(0.15, 0.3), size: rand(0.03, 0.06) * E, max: rand(2, 3), flutter: 0.6, rot: rand(0, TAU), vrot: rand(-1, 1), turb: 18 });
      break;
    case 'bloom':
      P.spawn({
        sprite: Math.random() < 0.6 ? petalSprite('#ffe3f0', '#ff8fc8') : leafSprite('#8fcf6d'),
        x: at.x + rand(-0.9, 0.9) * E,
        y: at.y - E * rand(0.3, 0.8),
        vx: rand(-0.15, 0.15) * E,
        vy: E * rand(0.1, 0.25),
        size: rand(0.05, 0.08) * E,
        max: rand(2, 3),
        flutter: 0.9,
        rot: rand(0, TAU),
        vrot: rand(-2, 2),
        turb: 25,
      });
      break;
    case 'stars': {
      const a = rand(0, TAU);
      const r = E * rand(0.5, 1.1);
      P.spawn({ sprite: starSprite(Math.random() < 0.7 ? '#fff3c4' : '#c9b6ff'), x: at.x + Math.cos(a) * r, y: at.y - E * 0.2 + Math.sin(a) * r * 0.8, vx: -Math.sin(a) * E * 0.12, vy: Math.cos(a) * E * 0.06, size: rand(7, 16), max: rand(1.2, 2.2), additive: true, twinkle: 8 });
      break;
    }
  }
}

/** its signature move, from `mouth` (px) */
export function burst(ctx: FrameContext, v: DragonVariant, mouth: Vec2, E: number) {
  const P = ctx.particles;
  const n = Math.round(30 * ctx.intensity);
  for (let i = 0; i < n; i++) {
    switch (v.magic) {
      case 'arcane': {
        const a = (i / n) * TAU;
        const sp = E * rand(0.9, 1.3);
        P.spawn({ sprite: starSprite(i % 2 ? '#ffb3e6' : '#f6c88f'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, size: rand(7, 12), max: rand(0.8, 1.2), drag: 1.8, additive: true, twinkle: 5 });
        break;
      }
      case 'fire': {
        // flame fanning up and out on both sides of its head (never over its face)
        const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * rand(0.55, 1.15);
        const sp = E * rand(1.2, 2.2);
        P.spawn({ sprite: flameSprite(i % 3 ? '#ff8a1f' : '#ffe08a'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(0.06, 0.12) * E, grow: 2, max: rand(0.35, 0.7), drag: 1.5, additive: true, turb: 60 });
        break;
      }
      case 'frost': {
        const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * rand(0.5, 1.2);
        const sp = E * rand(0.7, 1.6);
        const mist = i % 4 === 0;
        P.spawn({ sprite: mist ? glowSprite('#bfefff') : crystalSprite('#e4f7ff'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: mist ? rand(0.1, 0.16) * E : rand(0.04, 0.07) * E, grow: mist ? 2 : 1, alpha: mist ? 0.45 : 1, max: rand(0.8, 1.4), drag: 2, additive: mist, rot: rand(0, TAU), vrot: rand(-3, 3) });
        break;
      }
      case 'bloom': {
        const a = rand(0, TAU);
        const sp = E * rand(0.7, 1.5);
        P.spawn({ sprite: i % 3 ? petalSprite('#ffe3f0', '#ff8fc8') : petalSprite('#fff6c8', '#f2c94c'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - E * 0.3, size: rand(0.05, 0.09) * E, max: rand(1.4, 2.2), drag: 1.6, flutter: 0.9, gravity: E * 0.4, rot: rand(0, TAU), vrot: rand(-4, 4) });
        break;
      }
      case 'stars': {
        const a = rand(0, TAU);
        const sp = E * rand(0.8, 2.2);
        P.spawn({ sprite: starSprite(i % 4 ? '#fff3c4' : '#c9b6ff'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(10, 22), max: rand(1.2, 2.2), drag: 1.3, additive: true, twinkle: 7 });
        if (i % 3 === 0) P.spawn({ sprite: starSprite('#fff8dc'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp * 0.5, vy: Math.sin(a) * sp * 0.5, size: rand(5, 9), max: rand(1.6, 2.6), drag: 0.8, additive: true, twinkle: 10 });
        break;
      }
    }
  }
}

/**
 * The light that stays with it: a rune circle under the shell (arcane) or a
 * soft halo behind it in its own colours. `k` fades it in (0..1).
 * `base` = the bottom of the shell (px), `chest` = behind the dragon (px).
 */
export function drawHalo(g: CanvasRenderingContext2D, v: DragonVariant, base: Vec2, chest: Vec2, E: number, t: number, k: number, flare: number) {
  if (k <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const halo: Record<string, [string, string]> = {
    arcane: ['#c04bff', '#ff7ad9'],
    fire: ['#ff5a1f', '#ffb347'],
    frost: ['#4fc3ff', '#d8f6ff'],
    bloom: ['#7bd96a', '#ffd1e8'],
    stars: ['#5b3bd6', '#ffe7a0'],
  };
  const [c1, c2] = halo[v.magic];
  g.globalAlpha = k * (0.22 + 0.25 * flare);
  const R = E * 1.25;
  g.drawImage(glowSprite(c1), chest.x - R, chest.y - R, R * 2, R * 2);
  g.globalAlpha = k * (0.14 + 0.2 * flare);
  g.drawImage(glowSprite(c2), chest.x - R * 0.6, chest.y - R * 0.8, R * 1.2, R * 1.2);
  if (v.magic === 'arcane') {
    // a turning circle of runes on the hands, seen at a slant
    g.translate(base.x, base.y);
    g.scale(1, 0.32);
    g.rotate(t * 0.4);
    const r = E * 0.85;
    g.globalAlpha = k * (0.55 + 0.4 * flare);
    g.lineWidth = Math.max(1.5, E * 0.012);
    g.strokeStyle = hexA('#ff9be3', 0.85);
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
    g.strokeStyle = hexA('#f6c88f', 0.7);
    g.beginPath();
    g.arc(0, 0, r * 0.78, 0, TAU);
    g.stroke();
    // runes between the rings
    g.lineWidth = Math.max(1.2, E * 0.009);
    g.strokeStyle = hexA('#ffe0f5', 0.9);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.save();
      g.rotate(a);
      g.translate(r * 0.89, 0);
      const s = E * 0.035;
      g.beginPath();
      const kind = i % 4;
      if (kind === 0) {
        g.moveTo(-s, -s);
        g.lineTo(0, s);
        g.lineTo(s, -s);
      } else if (kind === 1) {
        g.moveTo(0, -s);
        g.lineTo(0, s);
        g.moveTo(-s * 0.7, 0);
        g.lineTo(s * 0.7, -s * 0.6);
      } else if (kind === 2) {
        g.arc(0, 0, s * 0.7, 0, TAU);
        g.moveTo(0, -s);
        g.lineTo(0, s);
      } else {
        g.moveTo(-s, s);
        g.lineTo(-s, -s);
        g.lineTo(s, s);
        g.lineTo(s, -s);
      }
      g.stroke();
      g.restore();
    }
    // a six-point star in the middle
    g.strokeStyle = hexA('#ff9be3', 0.5);
    for (const off of [0, Math.PI / 3]) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = off + (i / 3) * TAU;
        const x = Math.cos(a) * r * 0.74;
        const y = Math.sin(a) * r * 0.74;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  g.restore();
}
