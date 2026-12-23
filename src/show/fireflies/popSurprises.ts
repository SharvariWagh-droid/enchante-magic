import { pick, rand } from '../../core/math';
import { cachedSprite, glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { ParticleSystem } from '../../effects/ParticleSystem';
import { heartSprite, type HeartFamily } from '../heart/fingerHearts';

/**
 * Pip's bubble surprises. When a bubble pops, Pip sometimes slips a surprise
 * inside: a flower burst, a heart explosion, a party popper, confetti,
 * butterflies, a star shower, or a harmless prank (the bubble splits into
 * giggling baby bubbles). Never the same one twice in a row, never on every
 * pop, and she only talks about it now and then.
 */
export type SurpriseKind = 'flowers' | 'hearts' | 'party' | 'confetti' | 'butterflies' | 'stars' | 'prank';
export const SURPRISE_KINDS: SurpriseKind[] = ['flowers', 'hearts', 'party', 'confetti', 'butterflies', 'stars', 'prank'];

export interface SurpriseDecision {
  /** a Pip surprise, or null for a plain pop */
  kind: SurpriseKind | null;
  /** Pip says something about it */
  speak: boolean;
}

export const SURPRISE_RULES = {
  /** a small bubble carries a surprise this often (once the cooldown allows) */
  smallChance: 0.38,
  /** seconds between two surprises from small bubbles */
  cooldown: 3.5,
  /** seconds between two things Pip says about pops */
  speakCooldown: 9,
  /** chance she speaks when she may */
  speakChance: 0.6,
  /** the prank is rarer than the rest */
  prankWeight: 0.45,
};

/** decides the surprise of each pop (deterministic with a given random source: testable) */
export class SurprisePicker {
  private lastKinds: SurpriseKind[] = [];
  private lastSurprise = -1e9;
  private lastSpeak = -1e9;
  private count = 0;
  constructor(private rnd: () => number = Math.random) {}

  reset() {
    this.lastKinds = [];
    this.lastSurprise = -1e9;
    this.lastSpeak = -1e9;
    this.count = 0;
  }

  /** `big`: the great bubble always holds a surprise; `t` in seconds */
  decide(t: number, big: boolean): SurpriseDecision {
    const allowed = big || (t - this.lastSurprise >= SURPRISE_RULES.cooldown && this.rnd() < SURPRISE_RULES.smallChance);
    if (!allowed) return { kind: null, speak: false };
    // no repeats of the last two; the prank is rarer
    const options = SURPRISE_KINDS.filter((k) => !this.lastKinds.includes(k));
    const weights = options.map((k) => (k === 'prank' ? SURPRISE_RULES.prankWeight : 1));
    let r = this.rnd() * weights.reduce((a, b) => a + b, 0);
    let kind = options[options.length - 1];
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        kind = options[i];
        break;
      }
    }
    this.lastKinds = [kind, ...this.lastKinds].slice(0, 2);
    this.lastSurprise = t;
    this.count++;
    // she always comments on the first surprise and on pranks (it is her joke), otherwise now and then
    const mayTalk = t - this.lastSpeak >= SURPRISE_RULES.speakCooldown;
    const speak = mayTalk && (this.count === 1 || kind === 'prank' || this.rnd() < SURPRISE_RULES.speakChance);
    if (speak) this.lastSpeak = t;
    return { kind, speak };
  }
}

function confettiSprite(color: string) {
  return cachedSprite(`confetti:${color}`, 24, (g, s) => {
    g.fillStyle = color;
    g.fillRect(s * 0.3, s * 0.15, s * 0.4, s * 0.7);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(s * 0.3, s * 0.15, s * 0.12, s * 0.7);
  });
}

function butterflySprite(color: string) {
  return cachedSprite(`bfly:${color}`, 64, (g, s) => {
    const c = s / 2;
    g.fillStyle = color;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.ellipse(c + sx * s * 0.17, c - s * 0.08, s * 0.17, s * 0.22, sx * 0.5, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(c + sx * s * 0.13, c + s * 0.16, s * 0.11, s * 0.14, -sx * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.45)';
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.arc(c + sx * s * 0.2, c - s * 0.12, s * 0.05, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#2a1a10';
    g.fillRect(c - s * 0.025, c - s * 0.2, s * 0.05, s * 0.42);
  });
}

const CONFETTI = ['#ff5f6d', '#ffd23d', '#5fb7ff', '#7be0a0', '#b38bff', '#ff9ad5', '#ffffff'];
const HEARTS: HeartFamily[] = ['pink', 'red', 'peach', 'lavender', 'gold'];

/**
 * Play a surprise at (x, y) stage px. `scale` ~ the bubble's radius; `unit`
 * the stage unit; `intensity` the quality level (fewer particles on low).
 * `from` is where Pip is (the party popper fires from her side).
 */
export function playSurprise(kind: SurpriseKind, P: ParticleSystem, x: number, y: number, scale: number, unit: number, intensity: number, from?: { x: number; y: number }) {
  const q = Math.max(0.45, intensity);
  const u = unit / 700;
  switch (kind) {
    case 'flowers': {
      // a ring of blossoms bursts open, then petals drift down
      const n = Math.round(46 * q);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
        const sp = rand(120, 300) * u;
        const col = pick(['#ff8fb8', '#ffffff', '#f6c26b', '#ffb3c7', '#c9a2ff']);
        P.spawn({ sprite: petalSprite(col, '#fff6fb'), x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40 * u, drag: 1.6, gravity: 70 * u, turb: 60 * u, flutter: 0.9, size: rand(12, 22) * u, max: rand(2, 3.2), rot: rand(0, 6), vrot: rand(-3, 3) });
      }
      for (let i = 0; i < 8; i++) P.spawn({ sprite: glowSprite('#ffd6e8'), x: x + rand(-1, 1) * scale, y: y + rand(-1, 1) * scale, size: rand(30, 60) * u, max: 0.6, additive: true });
      break;
    }
    case 'hearts': {
      const n = Math.round(22 * q);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(90, 260) * u;
        P.spawn({ sprite: heartSprite(pick(HEARTS)), x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60 * u, drag: 1.4, gravity: -25 * u, size: rand(16, 30) * u, max: rand(1.6, 2.6), rot: rand(-0.4, 0.4), vrot: rand(-1, 1) });
      }
      break;
    }
    case 'party': {
      // a party popper from Pip's side: a cone of streamers and confetti toward the bubble
      const sx = from?.x ?? x - unit * 0.3;
      const sy = from?.y ?? y + unit * 0.2;
      const base = Math.atan2(y - sy, x - sx);
      const n = Math.round(70 * q);
      for (let i = 0; i < n; i++) {
        const a = base + rand(-0.45, 0.45);
        const sp = rand(380, 760) * u;
        P.spawn({ sprite: confettiSprite(pick(CONFETTI)), x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.4, gravity: 160 * u, turb: 50 * u, flutter: 0.8, size: rand(9, 15) * u, max: rand(1.8, 2.8), rot: rand(0, 6), vrot: rand(-9, 9) });
      }
      for (let i = 0; i < 14; i++) P.spawn({ sprite: starSprite('#fff3b0'), x, y, vx: rand(-200, 200) * u, vy: rand(-200, 120) * u, drag: 2, size: rand(8, 14) * u, max: 0.8, additive: true });
      break;
    }
    case 'confetti': {
      // a confetti shower from above the bubble
      const n = Math.round(90 * q);
      for (let i = 0; i < n; i++) {
        P.spawn({ sprite: confettiSprite(pick(CONFETTI)), x: x + rand(-1, 1) * unit * 0.35, y: Math.max(0, y - unit * rand(0.15, 0.45)), vx: rand(-40, 40) * u, vy: rand(-60, 40) * u, gravity: 120 * u, drag: 1.2, turb: 70 * u, flutter: 0.9, size: rand(8, 14) * u, max: rand(2.4, 3.6), rot: rand(0, 6), vrot: rand(-8, 8) });
      }
      break;
    }
    case 'butterflies': {
      const n = Math.round(14 * q);
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI, 0);
        P.spawn({ sprite: butterflySprite(pick(['#ff9d3d', '#5aa8ff', '#ffd23d', '#ff7ab8', '#9be15d'])), x: x + rand(-0.5, 0.5) * scale, y: y + rand(-0.5, 0.5) * scale, vx: Math.cos(a) * rand(60, 160) * u, vy: Math.sin(a) * rand(80, 180) * u, gravity: -30 * u, turb: 140 * u, flutter: 1, drag: 0.5, size: rand(22, 34) * u, max: rand(3, 4.5) });
      }
      break;
    }
    case 'stars': {
      // a shower of falling stars across the bubble's part of the sky
      const n = Math.round(40 * q);
      for (let i = 0; i < n; i++) {
        const sx = x + rand(-1, 1) * unit * 0.4;
        P.spawn({ sprite: starSprite(pick(['#fff3b0', '#ffd27a', '#ffffff', '#bfe3ff'])), x: sx, y: Math.max(0, y - unit * rand(0.1, 0.5)), vx: rand(-60, 60) * u, vy: rand(160, 340) * u, drag: 0.3, size: rand(8, 18) * u, max: rand(1, 1.8), additive: true });
      }
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2);
        P.spawn({ sprite: starSprite('#ffffff'), x, y, vx: Math.cos(a) * rand(80, 260) * u, vy: Math.sin(a) * rand(80, 260) * u, drag: 2, size: rand(6, 12) * u, max: rand(0.6, 1.1), additive: true });
      }
      break;
    }
    case 'prank':
      // the bubble itself splits into giggling baby bubbles (FireflyTrick spawns them);
      // here: a puff of glitter that sprinkles down on the magician
      for (let i = 0; i < Math.round(40 * q); i++) {
        P.spawn({ sprite: glowSprite(pick(['#bfe3ff', '#ffd6e8', '#fff3b0'])), x: x + rand(-1, 1) * scale, y: y + rand(-1, 1) * scale, vx: rand(-80, 80) * u, vy: rand(20, 140) * u, gravity: 140 * u, drag: 1, size: rand(3, 7) * u, max: rand(1.4, 2.4), additive: true });
      }
      break;
  }
}
