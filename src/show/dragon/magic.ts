/**
 * Each dragon's own magic:
 *
 * - SHADOW (void): violet void-fire, motes falling into it, a turning circle
 *   of void runes under the shell;
 * - SOLAR (sun): golden embers and a sun-flare;
 * - CRYSTAL (shards): crystal shards orbiting it, a ringing shard storm;
 * - VENOM (acid): green mist pooling, glowing drips, a cloud of acid.
 *
 * `ambient` runs every frame (a few particles a second), `burst` is its
 * signature move (when it shows off), `drawHalo` paints the lasting light
 * behind it. The full-grown show is in DragonEggTrick (`ascend`).
 */
import { rand, type Vec2 } from '../../core/math';
import { crystalSprite, flameSprite, glowSprite, starSprite } from '../../effects/sprites';
import type { FrameContext } from '../types';
import { TAU, hexA } from './texture';
import type { DragonVariant } from './variants';

/** a few particles a second around the dragon (`at` = its chest, E = egg height in px) */
export function ambient(ctx: FrameContext, v: DragonVariant, at: Vec2, E: number) {
  const rate = { void: 8, sun: 9, shards: 6, acid: 7 }[v.magic] * ctx.intensity;
  if (Math.random() > rate * ctx.dt) return;
  const P = ctx.particles;
  switch (v.magic) {
    case 'void': {
      // violet void-fire licking upward, and motes falling INTO it
      if (Math.random() < 0.6) P.spawn({ sprite: flameSprite(Math.random() < 0.6 ? v.glow : '#5a1d9e'), x: at.x + rand(-0.45, 0.45) * E, y: at.y + E * 0.45, vx: rand(-0.1, 0.1) * E, vy: -E * rand(0.4, 0.8), size: rand(0.03, 0.06) * E, grow: 0.3, max: rand(0.8, 1.3), turb: 35, additive: true });
      else {
        const a = rand(0, TAU);
        const r = E * rand(0.7, 1.1);
        P.spawn({ sprite: starSprite(v.glow2), x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.7, vx: -Math.cos(a) * r * 0.8, vy: -Math.sin(a) * r * 0.56, size: rand(4, 8), max: rand(0.9, 1.3), drag: 0.2, additive: true });
      }
      break;
    }
    case 'sun':
      P.spawn({ sprite: flameSprite(Math.random() < 0.5 ? '#ffb02e' : '#fff1b0'), x: at.x + rand(-0.45, 0.45) * E, y: at.y + E * 0.45, vx: rand(-0.1, 0.1) * E, vy: -E * rand(0.5, 0.9), size: rand(0.03, 0.06) * E, grow: 0.2, max: rand(0.8, 1.4), turb: 40, additive: true });
      break;
    case 'shards': {
      const a = rand(0, TAU);
      const r = E * rand(0.6, 1.0);
      P.spawn({ sprite: crystalSprite(Math.random() < 0.6 ? '#d8c0ff' : '#f4ecff'), x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.5, vx: -Math.sin(a) * E * 0.5, vy: Math.cos(a) * E * 0.25 - E * 0.1, size: rand(0.03, 0.06) * E, max: rand(1.2, 2), rot: rand(0, TAU), vrot: rand(-3, 3), drag: 0.3 });
      break;
    }
    case 'acid':
      if (Math.random() < 0.55) P.spawn({ sprite: glowSprite('#4fd12a'), x: at.x + rand(-0.6, 0.6) * E, y: at.y + E * 0.4, vx: rand(-0.1, 0.1) * E, vy: -E * rand(0.1, 0.25), size: rand(0.12, 0.2) * E, grow: 1.6, alpha: 0.35, max: rand(1.5, 2.5), turb: 20, additive: true });
      else P.spawn({ sprite: glowSprite(v.glow2), x: at.x + rand(-0.3, 0.3) * E, y: at.y + E * 0.1, vx: 0, vy: E * 0.1, size: rand(0.02, 0.035) * E, max: rand(0.8, 1.2), gravity: E * 3, additive: true });
      break;
  }
}

/** its signature move, from `mouth` (px) */
export function burst(ctx: FrameContext, v: DragonVariant, mouth: Vec2, E: number) {
  const P = ctx.particles;
  const n = Math.round(30 * ctx.intensity);
  for (let i = 0; i < n; i++) {
    // fanning up and out on both sides of its head (never over its face)
    const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * rand(0.5, 1.2);
    switch (v.magic) {
      case 'void': {
        const sp = E * rand(1.0, 2.0);
        P.spawn({ sprite: flameSprite(i % 3 ? v.glow : '#3a0f6e'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(0.06, 0.12) * E, grow: 2, max: rand(0.4, 0.8), drag: 1.5, additive: i % 3 !== 0, turb: 60 });
        break;
      }
      case 'sun': {
        const sp = E * rand(1.2, 2.2);
        P.spawn({ sprite: flameSprite(i % 3 ? '#ffb02e' : '#fff6d0'), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(0.06, 0.12) * E, grow: 2, max: rand(0.35, 0.7), drag: 1.5, additive: true, turb: 60 });
        break;
      }
      case 'shards': {
        const b = rand(0, TAU);
        const sp = E * rand(1.0, 2.4);
        P.spawn({ sprite: crystalSprite(i % 3 ? '#d8c0ff' : '#ffffff'), x: mouth.x, y: mouth.y, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, size: rand(0.04, 0.08) * E, max: rand(0.8, 1.3), drag: 1.8, rot: rand(0, TAU), vrot: rand(-8, 8) });
        break;
      }
      case 'acid': {
        const sp = E * rand(0.6, 1.4);
        const mist = i % 2 === 0;
        P.spawn({ sprite: glowSprite(mist ? '#3fbf1f' : v.glow), x: mouth.x, y: mouth.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: mist ? rand(0.12, 0.2) * E : rand(0.03, 0.05) * E, grow: mist ? 2.2 : 1, alpha: mist ? 0.4 : 1, max: rand(0.8, 1.5), drag: 2, gravity: mist ? 0 : E * 2.5, additive: true });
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
    void: ['#5a1d9e', '#a64dff'],
    sun: ['#ff8a1f', '#fff1b0'],
    shards: ['#7a3cff', '#e7d0ff'],
    acid: ['#1f8f1a', '#a8ff4a'],
  };
  const [c1, c2] = halo[v.magic];
  g.globalAlpha = k * (0.22 + 0.25 * flare);
  const R = E * 1.25;
  g.drawImage(glowSprite(c1), chest.x - R, chest.y - R, R * 2, R * 2);
  g.globalAlpha = k * (0.14 + 0.2 * flare);
  g.drawImage(glowSprite(c2), chest.x - R * 0.6, chest.y - R * 0.8, R * 1.2, R * 1.2);
  if (v.magic === 'void') {
    // a turning circle of void runes on the hands, seen at a slant
    g.translate(base.x, base.y);
    g.scale(1, 0.32);
    g.rotate(t * 0.4);
    const r = E * 0.85;
    g.globalAlpha = k * (0.55 + 0.4 * flare);
    g.lineWidth = Math.max(1.5, E * 0.012);
    g.strokeStyle = hexA('#b06bff', 0.85);
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
    g.strokeStyle = hexA('#6a2ab8', 0.7);
    g.beginPath();
    g.arc(0, 0, r * 0.78, 0, TAU);
    g.stroke();
    // runes between the rings
    g.lineWidth = Math.max(1.2, E * 0.009);
    g.strokeStyle = hexA('#e6ccff', 0.9);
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
    g.strokeStyle = hexA('#b06bff', 0.5);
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
