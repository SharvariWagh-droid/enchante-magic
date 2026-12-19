import { clamp, easeOutBack, pick, rand, type Vec2 } from '../../core/math';
import type { FlowerSpecies } from '../../effects/flowers/species';
import { radialGlow, lightRays } from '../../effects/draw';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import type { Anchor, Particle } from '../../effects/ParticleSystem';
import { glowSprite, leafSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import type { FrameContext } from '../types';

const T_RAIN_END = 2.2;
const T_SWIRL_END = 4.0;
const T_FORM_END = 5.6;
const FADE = 1.4;
/** how much higher the circlet's sides look than its front (we see it slightly from below its plane) */
const TILT = 0.2;

interface TiaraElement {
  kind: 'rose' | 'pinkrose' | 'whiterose' | 'lily' | 'whitelily' | 'bud' | 'leaf';
  x: number;
  y: number;
  size: number;
  rot: number;
}

/** Tiara layout in head-width units; y up is negative. */
const LAYOUT: TiaraElement[] = (() => {
  const els: TiaraElement[] = [];
  const band = (x: number) => 0.16 * (x / 0.55) ** 2;
  for (let i = 0; i <= 14; i++) {
    const x = -0.6 + (i / 14) * 1.2;
    els.push({ kind: 'leaf', x, y: band(x) - 0.02, size: 0.14, rot: (x < 0 ? -1 : 1) * (0.9 + Math.abs(x)) + (i % 2 ? 0.5 : -0.5) });
  }
  els.push({ kind: 'lily', x: -0.14, y: -0.16, size: 0.2, rot: -0.35 });
  els.push({ kind: 'lily', x: 0.14, y: -0.16, size: 0.2, rot: 0.35 });
  els.push({ kind: 'whitelily', x: 0, y: -0.24, size: 0.22, rot: 0 });
  els.push({ kind: 'bud', x: -0.52, y: band(-0.52) - 0.02, size: 0.1, rot: -0.9 });
  els.push({ kind: 'bud', x: 0.52, y: band(0.52) - 0.02, size: 0.1, rot: 0.9 });
  for (const s of [-1, 1]) {
    els.push({ kind: 'whiterose', x: s * 0.4, y: band(0.4) - 0.03, size: 0.13, rot: s * 0.5 });
    els.push({ kind: 'pinkrose', x: s * 0.27, y: band(0.27) - 0.05, size: 0.15, rot: s * 0.3 });
    els.push({ kind: 'pinkrose', x: s * 0.13, y: band(0.13) - 0.07, size: 0.16, rot: s * 0.15 });
  }
  els.push({ kind: 'rose', x: 0, y: -0.07, size: 0.2, rot: 0 });
  return els;
})();

type RingKind = 'pinkrose' | 'whiterose' | 'peony' | 'whitelily' | 'bud' | 'leaf' | 'redrose' | 'orchid' | 'stargazer' | 'lavender' | 'forget' | 'breath';

/**
 * The tiara as a 3D circlet. `th` is the angle around the head (0 = the
 * middle of the forehead, ±π/2 = above the ears), `h` the height above the
 * band and `size` the flower diameter, both in ring radii.
 */
interface RingEl {
  kind: RingKind | 'gem';
  th: number;
  h: number;
  size: number;
  rot: number;
  /** gem colour */
  color?: string;
}

const RING: RingEl[] = (() => {
  const els: RingEl[] = [];
  // a garland of leaves all along the band, alternating up and down
  for (let i = 0; i <= 26; i++) {
    const th = -1.75 + (i / 26) * 3.5;
    els.push({ kind: 'leaf', th, h: i % 2 ? 0.07 : -0.03, size: 0.26, rot: (i % 2 ? -1 : 1) * 0.9 + th * 0.4 });
  }
  // a mixed, colourful crown: lavender and orchids at the back, lilies and
  // roses toward the front, forget-me-nots and baby's breath tucked between
  for (const s of [-1, 1]) {
    els.push({ kind: 'lavender', th: s * 1.66, h: 0.2, size: 0.36, rot: s * 1.3 });
    els.push({ kind: 'bud', th: s * 1.5, h: 0.03, size: 0.15, rot: s * 1.1 });
    els.push({ kind: 'orchid', th: s * 1.32, h: 0.1, size: 0.26, rot: s * 0.8 });
    els.push({ kind: 'forget', th: s * 1.18, h: 0.02, size: 0.22, rot: s * 0.4 });
    els.push({ kind: 'whiterose', th: s * 1.06, h: 0.07, size: 0.22, rot: s * 0.5 });
    els.push({ kind: 'lavender', th: s * 0.92, h: 0.3, size: 0.34, rot: s * 0.55 });
    els.push({ kind: 'stargazer', th: s * 0.82, h: 0.08, size: 0.28, rot: s * 0.35 });
    els.push({ kind: 'breath', th: s * 0.66, h: 0.16, size: 0.16, rot: s * 0.2 });
    els.push({ kind: 'peony', th: s * 0.56, h: 0.06, size: 0.27, rot: s * 0.3 });
    els.push({ kind: 'forget', th: s * 0.44, h: 0.13, size: 0.21, rot: s * 0.9 });
    els.push({ kind: 'orchid', th: s * 0.36, h: 0.22, size: 0.25, rot: s * 0.4 });
    els.push({ kind: 'pinkrose', th: s * 0.27, h: 0.04, size: 0.21, rot: s * 0.25 });
    els.push({ kind: 'breath', th: s * 0.15, h: 0.2, size: 0.14, rot: s * 1.2 });
    els.push({ kind: 'whiterose', th: s * 0.14, h: 0.02, size: 0.15, rot: s * 0.15 });
  }
  // the centrepiece: a deep red rose under the golden peak
  els.push({ kind: 'redrose', th: 0, h: 0.09, size: 0.32, rot: 0 });
  // teardrop gems hanging from the band between the flowers
  const gems = ['#ff5fa2', '#8fe3ff', '#ffffff', '#ff5fa2', '#8fe3ff'];
  [0.46, 0.73, 1.0, 1.26, 1.5].forEach((th, i) => {
    for (const s of [-1, 1]) els.push({ kind: 'gem', th: s * th, h: -0.07, size: 0.07, rot: 0, color: gems[i] });
  });
  return els;
})();

/** golden spires rising from the band: [angle, height, width] in ring radii */
const SPIRES: [number, number, number][] = [
  [0, 0.92, 0.26],
  [-0.45, 0.5, 0.16],
  [0.45, 0.5, 0.16],
  [-0.95, 0.32, 0.12],
  [0.95, 0.32, 0.12],
];

/** recolour a species layer by layer: [base, tip, back] per layer (the last entry repeats) */
function tinted(id: string, tones: [string, string, string][]): FlowerSpecies {
  const base = speciesById(id);
  return {
    ...base,
    layers: base.layers.map((l, i) => {
      const [b, tip, back] = tones[Math.min(i, tones.length - 1)];
      return { ...l, base: b, tip, back };
    }),
  };
}

/** a vivid violet orchid (the spell's own is pale) */
const violetOrchid = () =>
  tinted('orchid', [
    ['#9b3fc8', '#e2b5f5', '#b766d8'],
    ['#8a2fb8', '#f0d2fb', '#a957cf'],
    ['#f2c94c', '#7a0f6a', '#b33a96'],
  ]);

/** a warm apricot rose */
const apricotRose = () =>
  tinted('pink-rose', [
    ['#e8834f', '#ffd6a8', '#f0a678'],
    ['#ec9058', '#ffdcb2', '#f3b086'],
    ['#f09c62', '#ffe2bc', '#f5b98f'],
    ['#f3a86d', '#ffe8c6', '#f7c29a'],
    ['#f5b278', '#ffedd0', '#f9cba5'],
    ['#f7bb83', '#fff2da', '#fbd3b0'],
  ]);

/** a cluster of tiny blue forget-me-nots with yellow eyes */
function forgetMeNots(g: CanvasRenderingContext2D, S: number) {
  const spots: [number, number, number][] = [
    [0, 0, 0.17],
    [-0.2, -0.12, 0.13],
    [0.21, -0.08, 0.14],
    [-0.08, 0.2, 0.12],
    [0.16, 0.18, 0.11],
    [-0.26, 0.12, 0.1],
  ];
  for (const [x, y, r] of spots) {
    const cx = x * S;
    const cy = y * S;
    const R = r * S;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + x * 7;
      const px = cx + Math.cos(a) * R * 0.48;
      const py = cy + Math.sin(a) * R * 0.48;
      const gr = g.createRadialGradient(px, py, 0, px, py, R * 0.5);
      gr.addColorStop(0, '#bfe0ff');
      gr.addColorStop(0.6, '#6aa6f0');
      gr.addColorStop(1, '#3d6fc4');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px, py, R * 0.46, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff6c8';
    g.beginPath();
    g.arc(cx, cy, R * 0.26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f2b632';
    g.beginPath();
    g.arc(cx, cy, R * 0.13, 0, Math.PI * 2);
    g.fill();
  }
}

/** a puff of baby's breath: thin green stems with tiny white blossoms */
function babysBreath(g: CanvasRenderingContext2D, S: number) {
  g.strokeStyle = '#5e8f4e';
  g.lineWidth = S * 0.012;
  const tips: [number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.33;
    const L = S * (0.28 + ((i * 37) % 11) / 60);
    const x = Math.cos(a) * L;
    const y = S * 0.3 + Math.sin(a) * L;
    g.beginPath();
    g.moveTo(0, S * 0.3);
    g.quadraticCurveTo(x * 0.3, y * 0.6 + S * 0.1, x, y);
    g.stroke();
    tips.push([x, y]);
  }
  for (const [x, y] of tips) {
    for (let k = 0; k < 4; k++) {
      const bx = x + Math.cos(k * 1.7 + x) * S * 0.035;
      const by = y + Math.sin(k * 1.7 + y) * S * 0.035;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, S * 0.03);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.7, '#f4f1ea');
      gr.addColorStop(1, 'rgba(230,225,215,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(bx, by, S * 0.03, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** where the tiara sits, in stage px; smoothed between frames */
interface Fit {
  /** the ring's axis point at band height (the band's front is here when the head faces the camera) */
  x: number;
  y: number;
  /** ring radius */
  R: number;
  roll: number;
  /** head turn, rad (+ = turned toward the screen's right) */
  yaw: number;
}

/**
 * ROYAL TIARA — a burst of thousands of petals that rain, swirl around the
 * head and gather into a floral tiara of roses, lilies, leaves and gold that
 * sits on the real head (pose landmarks) and follows it.
 * Started by the ritual (`start`); stays until `reset` or `dismiss`.
 */
export class TiaraEffect {
  private t0: number | null = null;
  private fadeAt: number | null = null;
  private extraColors: [string, string][] = [];
  private head: Anchor = { x: 0, y: 0, scale: 100, angle: 0 };
  private crown: Anchor = { x: 0, y: 0, scale: 100, angle: 0 };
  private tag = 0;
  private petals: Particle[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private clapAt: Vec2 = { x: 0, y: 0 };
  private stageSwirl = false;
  private stageForm = false;
  private headSeen = false;
  private fit: Fit | null = null;
  private fitT = 0;
  private faceFit = false;

  get running() {
    return this.t0 !== null;
  }
  /** seconds since the burst, or null */
  elapsed(t: number) {
    return this.t0 === null ? null : (t - this.t0) / 1000;
  }
  get formed() {
    return this.stageForm;
  }
  /** fitted with face landmarks (true) or the body pose / fallback (false) */
  get fittedToFace() {
    return this.faceFit;
  }
  /** the current fit (stage px), for tests */
  get fitState() {
    return this.fit && { ...this.fit };
  }

  reset() {
    this.t0 = null;
    this.fadeAt = null;
    this.petals = [];
  }

  /** fade the tiara away */
  dismiss(t: number) {
    if (this.t0 !== null && this.fadeAt === null) this.fadeAt = t;
  }

  private sprite(kind: TiaraElement['kind'] | RingKind) {
    let c = this.sprites.get(kind);
    if (c) return c;
    c = document.createElement('canvas');
    const S = 192;
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.translate(S / 2, S / 2);
    const pose = { bloom: 1, spin: 0.4, roll: 0, time: 0, stem: false };
    switch (kind) {
      case 'rose':
        drawFlowerAt(g, speciesById('red-rose'), S * 0.3, pose);
        break;
      case 'pinkrose':
        drawFlowerAt(g, apricotRose(), S * 0.3, pose);
        break;
      case 'whiterose':
        drawFlowerAt(g, speciesById('white-rose'), S * 0.3, pose);
        break;
      case 'lily':
        drawFlowerAt(g, speciesById('pink-lily'), S * 0.34, { ...pose, spin: 0.2 });
        break;
      case 'whitelily':
        drawFlowerAt(g, speciesById('white-lily'), S * 0.34, { ...pose, spin: 0.5 });
        break;
      case 'peony':
        drawFlowerAt(g, speciesById('peony'), S * 0.3, { ...pose, spin: 0.15 });
        break;
      case 'bud':
        drawFlowerAt(g, speciesById('pink-rose'), S * 0.34, { ...pose, bloom: 0.15 });
        break;
      case 'leaf':
        g.drawImage(leafSprite('#4f9f5a'), -S / 2, -S / 2, S, S);
        break;
      case 'redrose':
        drawFlowerAt(g, speciesById('red-rose'), S * 0.3, pose);
        break;
      case 'orchid':
        drawFlowerAt(g, violetOrchid(), S * 0.34, { ...pose, spin: 0.1 });
        break;
      case 'stargazer':
        drawFlowerAt(g, speciesById('stargazer'), S * 0.34, { ...pose, spin: 0.3 });
        break;
      case 'lavender':
        g.translate(0, S * 0.32);
        drawFlowerAt(g, speciesById('lavender'), S * 0.42, pose);
        break;
      case 'forget':
        forgetMeNots(g, S);
        break;
      case 'breath':
        babysBreath(g, S);
        break;
    }
    this.sprites.set(kind, c);
    return c;
  }

  /** the raw fit from the face landmarks (best) or the body pose (fallback) */
  private measure(ctx: FrameContext): Fit | null {
    const f = ctx.face.info;
    const v = ctx.view;
    if (f) {
      // the band rests on the hair just above the forehead landmark
      const fh = v.map(f.forehead);
      const up = f.up;
      const H = v.len(f.height);
      const R = v.len(f.width) * 0.6;
      const yaw = Math.asin(clamp(f.yaw / 1.2, -1, 1));
      const right = { x: Math.cos(f.roll), y: Math.sin(f.roll) };
      const front = { x: fh.x + up.x * H * 0.1, y: fh.y + up.y * H * 0.1 };
      // the axis sits behind the forehead: undo the sideways shift of a turned head
      return { x: front.x - right.x * R * Math.sin(yaw), y: front.y - right.y * R * Math.sin(yaw), R, roll: f.roll, yaw };
    }
    const h = ctx.head;
    if (h) {
      const cr = v.map(h.crown);
      const c = v.map(h.center);
      const w = v.len(h.width);
      // the pose "crown" is above the head; the band goes a little lower, on the hair
      return { x: cr.x + (c.x - cr.x) * 0.25, y: cr.y + (c.y - cr.y) * 0.25, R: w * 0.5, roll: h.roll, yaw: 0 };
    }
    return null;
  }

  private updateFit(ctx: FrameContext) {
    const m = this.measure(ctx);
    this.faceFit = !!ctx.face.info;
    if (!m) return;
    if (!this.fit || ctx.t - this.fitT > 1500) {
      this.fit = { ...m };
    } else {
      // steady when still, quick when the head moves (no wobble, little lag)
      const f = this.fit;
      const move = Math.hypot(m.x - f.x, m.y - f.y) / Math.max(1, f.R);
      const k = 1 - Math.exp(-ctx.dt * (9 + clamp(move * 3) * 25));
      f.x += (m.x - f.x) * k;
      f.y += (m.y - f.y) * k;
      f.R += (m.R - f.R) * k * 0.6;
      f.roll += (m.roll - f.roll) * k;
      f.yaw += (m.yaw - f.yaw) * k * 0.8;
    }
    this.fitT = ctx.t;
  }

  private updateAnchors(ctx: FrameContext) {
    this.updateFit(ctx);
    const fit = this.fit;
    if (fit) {
      // the petal storm gathers on the band's front
      const front = this.project(fit, 0, 0);
      this.head.x = front.x;
      this.head.y = front.y + fit.R * 0.6;
      this.head.scale = this.crown.scale = fit.R * 2;
      this.head.angle = this.crown.angle = fit.roll;
      this.crown.x = front.x;
      this.crown.y = front.y;
      this.headSeen = true;
      return;
    }
    const h = ctx.head;
    if (h) {
      const c = ctx.map(h.center);
      const cr = ctx.map(h.crown);
      const w = ctx.view.len(h.width);
      this.head.x = c.x;
      this.head.y = c.y;
      this.head.scale = w;
      this.head.angle = h.roll;
      this.crown.x = cr.x;
      this.crown.y = cr.y;
      this.crown.scale = w;
      this.crown.angle = h.roll;
      this.headSeen = true;
    } else if (!this.headSeen) {
      // no pose: hover above the hands / upper centre of the stage
      const u = ctx.view.unit;
      this.head.x = this.crown.x = ctx.view.w / 2;
      this.head.y = ctx.view.h * 0.3;
      this.crown.y = ctx.view.h * 0.3 - u * 0.12;
      this.head.scale = this.crown.scale = u * 0.28;
      this.head.angle = this.crown.angle = 0;
    }
  }

  update(ctx: FrameContext) {
    this.updateAnchors(ctx);
    const { t } = ctx;
    if (this.t0 === null) return;
    const s = (t - this.t0) / 1000;
    const N = Math.round(2400 * ctx.intensity);

    if (s < T_RAIN_END && s > 0.3) {
      // a shower of petals from above
      const rate = (N * 0.45) / (T_RAIN_END - 0.3);
      const n = Math.round(rate * ctx.dt);
      for (let i = 0; i < n; i++) this.addPetal(ctx, rand(0, ctx.view.w), rand(-60, -10), rand(-40, 40), rand(60, 200));
    }
    if (s >= T_RAIN_END && !this.stageSwirl) {
      this.stageSwirl = true;
      ctx.sfx('whoosh', 0.8);
      for (const p of this.mine()) {
        p.orbit = { anchor: this.head, r: rand(0.9, 2.2), rTarget: rand(0.7, 1.3), w: rand(2.2, 3.6) * (Math.random() < 0.85 ? 1 : -1), ry: rand(0.35, 0.6) };
        p.phase = Math.atan2(p.y - this.head.y, p.x - this.head.x);
        p.life = Math.max(p.life, T_FORM_END - s + 1.5);
      }
    }
    if (s >= T_SWIRL_END && !this.stageForm) {
      this.stageForm = true;
      ctx.sfx('tiara');
      const mine = this.mine();
      const gatherers = Math.min(mine.length, Math.round(260 * Math.max(ctx.intensity, 0.5)));
      mine.forEach((p, i) => {
        if (i < gatherers) {
          const el = LAYOUT[i % LAYOUT.length];
          p.orbit = null;
          p.target = { anchor: this.crown, ox: el.x + rand(-0.04, 0.04), oy: el.y + rand(-0.04, 0.04), k: 40, shrink: true };
          p.life = rand(1.2, 1.8);
          p.max = p.life;
        } else {
          p.orbit = null;
          p.vy = rand(-40, 40);
          p.gravity = 120;
          p.life = Math.min(p.life, rand(0.8, 1.6));
        }
      });
    }
    if (s > T_FORM_END && this.fadeAt === null && Math.random() < 0.45 * ctx.intensity) {
      const el = pick(LAYOUT);
      const c = Math.cos(this.crown.angle);
      const sn = Math.sin(this.crown.angle);
      const x = this.crown.x + (el.x * c - el.y * sn) * this.crown.scale;
      const y = this.crown.y + (el.x * sn + el.y * c) * this.crown.scale;
      ctx.particles.spawn({ sprite: Math.random() < 0.6 ? starSprite('#f3c969') : glowSprite('#ffd6e8'), x, y, vx: rand(-15, 15), vy: rand(-35, -5), size: rand(4, 10), max: rand(0.8, 1.6), twinkle: 10 });
    }
    // now and then a petal drifts down from the flowers of the tiara
    const fit = this.fit;
    if (fit && s > T_FORM_END && this.fadeAt === null && Math.random() < 1.6 * ctx.dt * ctx.intensity) {
      const el = pick(RING.filter((e) => e.kind !== 'leaf' && e.kind !== 'gem' && Math.abs(e.th) < 1.2));
      const p = this.project(fit, el.th, el.h);
      const PETAL: Partial<Record<RingEl['kind'], [string, string]>> = {
        whitelily: ['#f4efe6', '#ffffff'],
        whiterose: ['#f4efe6', '#ffffff'],
        breath: ['#f4efe6', '#ffffff'],
        redrose: ['#b0182f', '#ff5a6e'],
        orchid: ['#a24fc4', '#e7b6f7'],
        lavender: ['#7d5bc4', '#c9b3f2'],
        stargazer: ['#d93f78', '#ffd2e3'],
        forget: ['#4f86da', '#c3e0ff'],
        pinkrose: ['#e8834f', '#ffd6a8'],
        peony: ['#d23a86', '#ff9cc8'],
      };
      const [b, tip] = PETAL[el.kind] ?? ['#ee8fae', '#ffd7e6'];
      ctx.particles.spawn({ sprite: petalSprite(b, tip), additive: false, x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(10, 30), gravity: 40, drag: 1.2, turb: 60, flutter: 0.9, size: fit.R * rand(0.07, 0.11), vrot: rand(-3, 3), max: rand(2.5, 3.5) });
    }
    if (this.fadeAt !== null && t - this.fadeAt > FADE * 1000) this.reset();
  }

  private mine() {
    return this.petals.filter((p) => p.alive && p.tag === this.tag);
  }

  private addPetal(ctx: FrameContext, x: number, y: number, vx: number, vy: number) {
    const [b, t] = this.extraColors.length && Math.random() < 0.45 ? pick(this.extraColors) : pick(PETAL_COLORS);
    const p = ctx.particles.spawn({
      sprite: petalSprite(b, t),
      additive: false,
      x,
      y,
      vx,
      vy,
      gravity: 70,
      drag: 1.1,
      turb: 110,
      flutter: 0.85,
      size: rand(9, 18),
      vrot: rand(-4, 4),
      max: rand(3.5, 5.5),
      tag: this.tag,
    });
    if (p) this.petals.push(p);
  }

  /** `colors`: petal colours of the flower that becomes part of the storm */
  start(ctx: FrameContext, at: Vec2, colors: [string, string][] = []) {
    this.t0 = ctx.t;
    this.fadeAt = null;
    this.extraColors = colors;
    this.tag = Math.floor(Math.random() * 1e9) + 1;
    this.petals = [];
    this.clapAt = at;
    this.stageSwirl = false;
    this.stageForm = false;
    ctx.sfx('burst');
    const N = Math.round(2400 * ctx.intensity);
    for (let i = 0; i < N * 0.35; i++) {
      const a = rand(-Math.PI, 0) + rand(-0.4, 0.4);
      const v = rand(200, 900);
      this.addPetal(ctx, at.x, at.y, Math.cos(a) * v, Math.sin(a) * v);
    }
    for (let i = 0; i < 80 * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: starSprite(pick(['#f3c969', '#ffffff', '#ffb3d1'])), x: at.x, y: at.y, vx: Math.cos(a) * rand(100, 600), vy: Math.sin(a) * rand(100, 600), size: rand(6, 16), max: rand(0.6, 1.4), drag: 2.4 });
    }
  }

  /** a point on the circlet: angle around the head, height above the band; z = 1 facing the camera, < 0 behind the head */
  private project(fit: Fit, th: number, h: number) {
    const a = th + fit.yaw;
    const c = Math.cos(fit.roll);
    const sn = Math.sin(fit.roll);
    const X = fit.R * Math.sin(a);
    // the ring is seen slightly from below its plane: its sides sit a little higher than its front
    const Y = fit.R * (h + TILT * (1 - Math.cos(a)));
    return { x: fit.x + c * X + sn * Y, y: fit.y + sn * X - c * Y, z: Math.cos(a) };
  }

  /** the 3D circlet: band, spires, flowers and gems, back to front */
  private renderRing(g: CanvasRenderingContext2D, fit: Fit, alpha: number, time: number) {
    const R = fit.R;
    const vis = (z: number) => clamp((z + 0.12) / 0.38);
    const front = this.project(fit, 0, 0);
    radialGlow(g, front.x, front.y - R * 0.25, R * 1.6, '#ffd6e8', 0.3 * alpha);

    // a soft shadow where the band rests on the hair (grounds it on the head)
    g.save();
    g.globalAlpha = 0.22 * alpha;
    g.strokeStyle = '#1a0d14';
    g.lineCap = 'round';
    g.lineWidth = R * 0.12;
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const th = -1.3 + (i / 24) * 2.6;
      const p = this.project(fit, th, -0.07);
      if (i) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
    }
    g.stroke();
    g.restore();

    // draw list, sorted by depth
    type Item = { z: number; draw: () => void };
    const items: Item[] = [];

    // the golden band, in short segments so each can fade toward the back
    const N = 40;
    const seg: { a: ReturnType<TiaraEffect['project']>; b: ReturnType<TiaraEffect['project']> }[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = -1.85 + (i / N) * 3.7;
      const t1 = -1.85 + ((i + 1) / N) * 3.7;
      seg.push({ a: this.project(fit, t0, 0), b: this.project(fit, t1, 0) });
    }
    const band = (zMin: number, zMax: number) => {
      for (const [w, col] of [
        [0.085, '#9c6a1a'],
        [0.06, '#e9b949'],
        [0.022, '#fff1bf'],
      ] as [number, string][]) {
        g.strokeStyle = col;
        g.lineCap = 'round';
        for (const sg of seg) {
          const z = (sg.a.z + sg.b.z) / 2;
          if (z < zMin || z >= zMax) continue;
          const v = vis(z);
          if (v <= 0) continue;
          g.globalAlpha = alpha * v;
          g.lineWidth = R * w * (0.8 + 0.2 * z);
          const lift = col === '#fff1bf' ? R * 0.015 : 0;
          g.beginPath();
          g.moveTo(sg.a.x, sg.a.y - lift);
          g.lineTo(sg.b.x, sg.b.y - lift);
          g.stroke();
        }
      }
    };
    // the band's far ends are drawn first, its front later (flowers overlap it)
    items.push({ z: 0.2, draw: () => band(-1, 0.2) });
    items.push({ z: 0.55, draw: () => band(0.2, 2) });

    // pearls along the lower edge
    items.push({
      z: 0.56,
      draw: () => {
        g.fillStyle = '#fffaf0';
        for (let th = -1.6; th <= 1.6; th += 0.13) {
          const p = this.project(fit, th, -0.045);
          const v = vis(p.z);
          if (v <= 0) continue;
          g.globalAlpha = alpha * v;
          g.beginPath();
          g.arc(p.x, p.y, R * 0.018 * (0.7 + 0.3 * p.z), 0, Math.PI * 2);
          g.fill();
        }
      },
    });

    for (const [th, ht, w] of SPIRES) {
      const base = this.project(fit, th, 0.02);
      items.push({ z: base.z - 0.02, draw: () => this.spire(g, fit, th, ht, w, alpha * vis(base.z), time) });
    }

    for (const el of RING) {
      const p = this.project(fit, el.th, el.h);
      const v = vis(p.z);
      if (v <= 0) continue;
      const fs = 0.35 + 0.65 * Math.max(0, p.z); // foreshortening toward the sides
      const persp = 0.85 + 0.15 * p.z;
      items.push({
        z: p.z + (el.kind === 'leaf' ? -0.01 : 0.01) + (el.kind === 'gem' ? 0.02 : 0),
        draw: () => {
          g.globalAlpha = alpha * v;
          if (el.kind === 'gem') {
            this.gem(g, p.x, p.y, R * el.size * persp, fs, fit.roll, el.color ?? '#ff5fa2', time + el.th * 3);
            return;
          }
          const sp = this.sprite(el.kind);
          const size = el.size * 2 * R * persp * (el.kind === 'leaf' ? 1 : 1.3) * (0.97 + 0.03 * Math.sin(time * 2 + el.th * 7));
          g.save();
          g.translate(p.x, p.y);
          g.rotate(fit.roll);
          g.scale(fs, 1);
          g.rotate(el.rot);
          g.drawImage(sp, -size / 2, -size / 2, size, size);
          g.restore();
        },
      });
    }
    items.sort((a, b) => a.z - b.z);
    g.save();
    for (const it of items) it.draw();
    g.restore();
    g.globalAlpha = 1;
  }

  /** a golden filigree spire with a jewel on top */
  private spire(g: CanvasRenderingContext2D, fit: Fit, th: number, ht: number, w: number, alpha: number, time: number) {
    if (alpha <= 0) return;
    const R = fit.R;
    const base = this.project(fit, th, 0.02);
    const fs = 0.35 + 0.65 * Math.max(0, base.z);
    const H = ht * R;
    const W = w * R;
    g.save();
    g.globalAlpha = alpha;
    g.translate(base.x, base.y);
    g.rotate(fit.roll);
    g.scale(fs, 1);
    const grad = g.createLinearGradient(0, -H, 0, 0);
    grad.addColorStop(0, '#fff3c4');
    grad.addColorStop(0.5, '#f0c24e');
    grad.addColorStop(1, '#a06e18');
    g.strokeStyle = grad;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(1.6, R * 0.045);
    // a soft golden fill inside the frame
    g.fillStyle = 'rgba(255,214,120,0.22)';
    g.beginPath();
    g.moveTo(-W, 0);
    g.bezierCurveTo(-W * 1.1, -H * 0.35, -W * 0.15, -H * 0.55, 0, -H);
    g.bezierCurveTo(W * 0.15, -H * 0.55, W * 1.1, -H * 0.35, W, 0);
    g.fill();
    // the outline: two S-curves meeting in a point
    g.beginPath();
    g.moveTo(-W, 0);
    g.bezierCurveTo(-W * 1.1, -H * 0.35, -W * 0.15, -H * 0.55, 0, -H);
    g.bezierCurveTo(W * 0.15, -H * 0.55, W * 1.1, -H * 0.35, W, 0);
    g.stroke();
    // inner scrolls
    g.lineWidth = Math.max(1.2, R * 0.026);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, -H * 0.12);
      g.bezierCurveTo(s * W * 0.2, -H * 0.3, s * W * 0.75, -H * 0.25, s * W * 0.55, -H * 0.1);
      g.arc(s * W * 0.45, -H * 0.13, W * 0.12, 0, Math.PI * 1.6, s < 0);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, -H * 0.12);
    g.lineTo(0, -H * 0.78);
    g.stroke();
    // a little gold fleur in the middle
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(0, -H * 0.5, W * 0.14, H * 0.1, 0, 0, Math.PI * 2);
    g.fill();
    // the jewel on top
    const jr = Math.max(2, W * 0.32);
    const jy = -H - jr * 0.6;
    const jg = g.createRadialGradient(-jr * 0.3, jy - jr * 0.3, jr * 0.1, 0, jy, jr);
    jg.addColorStop(0, '#ffffff');
    jg.addColorStop(0.35, th === 0 ? '#ff7fb6' : '#b9ecff');
    jg.addColorStop(1, th === 0 ? '#a3125a' : '#2c7fa8');
    g.fillStyle = jg;
    g.beginPath();
    g.moveTo(0, jy - jr * 1.2);
    g.lineTo(jr * 0.85, jy);
    g.lineTo(0, jy + jr * 1.1);
    g.lineTo(-jr * 0.85, jy);
    g.closePath();
    g.fill();
    g.strokeStyle = '#f3c969';
    g.lineWidth = Math.max(1, R * 0.012);
    g.stroke();
    // a glint that comes and goes
    const tw = Math.max(0, Math.sin(time * 2.3 + th * 4)) ** 6;
    if (tw > 0.05) {
      g.globalAlpha = alpha * tw;
      const st = starSprite('#ffffff');
      const ss = jr * 3.2;
      g.drawImage(st, -ss / 2 - jr * 0.25, jy - jr * 0.4 - ss / 2, ss, ss);
    }
    g.restore();
  }

  /** a teardrop gem hanging from the band */
  private gem(g: CanvasRenderingContext2D, x: number, y: number, r: number, fs: number, roll: number, color: string, phase: number) {
    g.save();
    g.translate(x, y);
    g.rotate(roll);
    g.scale(fs, 1);
    const grad = g.createRadialGradient(-r * 0.3, r * 0.5, r * 0.1, 0, r * 0.9, r * 1.3);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, color);
    grad.addColorStop(1, '#2a1630');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(r * 0.9, r * 0.6, r * 0.8, r * 1.8, 0, r * 1.9);
    g.bezierCurveTo(-r * 0.8, r * 1.8, -r * 0.9, r * 0.6, 0, 0);
    g.fill();
    g.strokeStyle = '#e9b949';
    g.lineWidth = Math.max(0.8, r * 0.15);
    g.stroke();
    const tw = Math.max(0, Math.sin(phase * 1.7)) ** 8;
    if (tw > 0.05) {
      const ss = r * 2.4;
      const a = g.globalAlpha;
      g.globalAlpha = a * tw;
      g.drawImage(starSprite('#ffffff'), -ss / 2, r * 0.8 - ss / 2, ss, ss);
      g.globalAlpha = a;
    }
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.t0 === null) return;
    const s = (ctx.t - this.t0) / 1000;
    const time = ctx.t / 1000;
    // explosion flash + rays
    if (s < 1.2) {
      const k = s / 1.2;
      radialGlow(g, this.clapAt.x, this.clapAt.y, ctx.view.unit * (0.2 + k * 0.6), '#fff4d6', (1 - k) * 0.9);
      lightRays(g, this.clapAt.x, this.clapAt.y, ctx.view.unit * 0.8, time, (1 - k) * 0.9, '#ffd6e8');
    }
    const formStart = T_SWIRL_END + 0.4;
    if (s < formStart) return;
    const appear = clamp((s - formStart) / (T_FORM_END - formStart));
    const fade = this.fadeAt === null ? 1 : 1 - clamp((ctx.t - this.fadeAt) / (FADE * 1000));
    const alpha = appear * fade;
    if (alpha <= 0) return;
    const A = this.crown;
    const fit = this.fit ?? { x: A.x, y: A.y, R: A.scale / 2, roll: A.angle, yaw: 0 };
    this.renderRing(g, { ...fit, R: fit.R * (0.9 + 0.1 * easeOutBack(appear)) }, alpha, time);
  }
}
