import { clamp, easeOutCubic, pick, rand } from '../../core/math';
import { drawMagicCircle, lightRays, radialGlow } from '../../effects/draw';
import { drawFlowerAt } from '../../effects/flowers/FlowerRenderer';
import { speciesById } from '../../effects/flowers/species';
import type { Anchor, Particle } from '../../effects/ParticleSystem';
import { glowSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';
import type { ButterflyTrick } from './ButterflyTrick';
import { EternalAwakening, NO_PLACEMENT, type Placement } from '../finale/EternalAwakening';
import { kingdomStatus } from '../../world/worldHost';
import { CENTRE_FROM, ENDING, FINALE } from '../../world/kingdoms/finale/finaleTimeline';

/** ?classicfinale: the earlier finale (painted guardians, swirling magic, the title) */
export function classicFinaleFrom(search: string) {
  return new URLSearchParams(search).has('classicfinale');
}
/**
 * how long a raise waits for the Eternal Realm to finish loading before the classic finale
 * plays (it starts loading when the Grand Finale is chosen; cold, it took 28–40 s on an
 * Intel Iris Xe laptop, mostly compiling shaders)
 */
const WAIT_REALM_MS = 40000;
/** ... or for the 3D renderer to start at all (no WebGL: the classic finale soon plays) */
const WAIT_NO_GPU_MS = 4000;

const DURATION = 16;
const CONVERGE = 9.5;
const LOGO = 11;

/**
 * GRAND FINALE — raise both hands. By default THE ETERNAL AWAKENING: all five guardians
 * gather round you in their 3D realm (see finale/EternalAwakening.ts). Without WebGL, if
 * the realm cannot load, or with ?classicfinale: the earlier finale, where all the magic
 * swirls round you, then the logo.
 */
export class FinaleTrick implements Trick {
  readonly id = 'finale' as const;
  readonly eternal = new EternalAwakening();
  /** the show: where it has moved your picture (to the middle of the stage) */
  place: Placement = NO_PLACEMENT;
  /** both hands were raised while the realm was still loading (show clock, ms) */
  private waitingSince: number | null = null;
  private readonly classicOnly = typeof location !== 'undefined' && classicFinaleFrom(location.search);
  private raiseAsked = false;
  /** the command API: as if both hands were raised (next frame) */
  raiseNow() {
    this.raiseAsked = true;
  }
  /** the Eternal Realm is wanted (the show loads it while the Grand Finale is chosen) */
  get wantsRealm() {
    return !this.classicOnly && kingdomStatus('finale') !== 'failed';
  }
  /**
   * You stand in the middle of the picture while the realm is behind you. You slide there
   * once the realm has covered the camera picture, and back to where you really are a
   * little before the end, so that the camera picture and your cut-out always line up
   * while both are seen (no second you).
   */
  centresPerformer(ctx: FrameContext, active: boolean): number | null {
    if (!active || !this.eternal.running) return null;
    const s = this.eternal.seconds(ctx);
    return s >= CENTRE_FROM && s < FINALE.end - ENDING.slideBack ? 1 : 0;
  }
  private t0: number | null = null;
  private center: Anchor = { x: 0, y: 0, scale: 1, angle: 0 };
  private tag = 0;
  private parts: Particle[] = [];
  private flowerSprites: HTMLCanvasElement[] = [];
  private converged = false;
  private logoPlayed = false;
  played = 0;

  constructor(private butterflies: ButterflyTrick) {}

  get running() {
    return this.t0 !== null || this.eternal.running;
  }

  enter() {
    if (!this.classicOnly) this.eternal.preload();
  }
  exit() {
    this.eternal.stop();
    this.waitingSince = null;
  }
  reset() {
    this.t0 = null;
    this.eternal.stop();
    this.waitingSince = null;
  }

  /** the realm and the person behind the magic (the Eternal Awakening) */
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active || !this.eternal.running) return false;
    this.eternal.renderBehind(g, ctx);
    return true;
  }

  private startClassic(ctx: FrameContext) {
    this.t0 = ctx.t;
    this.tag = Math.floor(Math.random() * 1e9) + 1;
    this.parts = [];
    this.converged = false;
    this.logoPlayed = false;
    this.played++;
    ctx.sfx('finale');
  }

  /** your cut-out is needed only while the guardians gather and play (it costs CPU) */
  wantsSegmentation(active: boolean) {
    return active && (this.eternal.running || this.waitingSince !== null);
  }

  private flowers() {
    if (this.flowerSprites.length) return this.flowerSprites;
    for (const id of ['red-rose', 'pink-rose', 'pink-lily', 'stargazer', 'lotus', 'peony', 'sunflower', 'orchid']) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.translate(64, 64);
      drawFlowerAt(g, speciesById(id), 36, { bloom: 1, spin: rand(0, 6), roll: 0, time: 0, stem: false });
      this.flowerSprites.push(c);
    }
    return this.flowerSprites;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    const fallbackX = ctx.view.w / 2;
    const fallbackY = ctx.view.h / 2;
    let targetX = fallbackX;
    let targetY = fallbackY;
    if (ctx.head?.body) {
      const body = ctx.head.body;
      const c = ctx.map({ x: body.x + body.w * 0.5, y: body.y + body.h * 0.43 });
      targetX = c.x;
      targetY = c.y;
    } else if (ctx.head) {
      const c = ctx.map(ctx.head.center);
      targetX = c.x;
      targetY = c.y + ctx.view.unit * 0.12;
    }
    const tracking = this.center.x === 0 ? 1 : 1 - Math.exp(-ctx.dt * 5);
    this.center.x += (targetX - this.center.x) * tracking;
    this.center.y += (targetY - this.center.y) * tracking;
    this.center.scale = ctx.view.unit;
    if (active) {
      const raised = this.raiseAsked || ctx.events.some((e) => e.type === 'raise');
      this.raiseAsked = false;
      if (raised && this.t0 === null && !this.eternal.running && this.waitingSince === null) {
        if (!this.wantsRealm) this.startClassic(ctx);
        else this.waitingSince = t;
      }
    }
    if (this.waitingSince !== null) {
      // the guardians gather as soon as their realm is ready (else the classic finale)
      const st = kingdomStatus('finale');
      if (st === 'ready') {
        this.waitingSince = null;
        this.played++;
        this.eternal.start(ctx);
      } else if (st === 'failed' || t - this.waitingSince > (st === 'loading' ? WAIT_REALM_MS : WAIT_NO_GPU_MS)) {
        this.waitingSince = null;
        this.startClassic(ctx);
      }
    }
    if (this.eternal.running) {
      this.eternal.update(ctx, this.place);
      return;
    }
    if (this.t0 === null) return;
    const s = (t - this.t0) / 1000;
    if (s > DURATION) {
      this.t0 = null;
      return;
    }
    if (s > 0.6 && s < CONVERGE) {
      const n = Math.round(22 * ctx.intensity);
      for (let i = 0; i < n; i++) this.spawnSwirl(ctx);
      if (Math.random() < 0.06 && this.butterflies.butterflies.length < 30) {
        this.butterflies.spawn(ctx, { x: rand(0, ctx.view.w), y: ctx.view.h + 20 }, null);
      }
    }
    if (s >= CONVERGE && !this.converged) {
      this.converged = true;
      ctx.sfx('whoosh');
      for (const p of this.parts) {
        if (p.alive && p.tag === this.tag && p.orbit) {
          p.orbit.rTarget = 0;
          p.orbit.w *= 1.8;
          p.life = Math.min(p.life, rand(1.2, 1.8));
        }
      }
    }
    if (s >= LOGO && !this.logoPlayed) {
      this.logoPlayed = true;
      ctx.sfx('tiara');
      ctx.sfx('burst', 0.8);
      for (let i = 0; i < 180 * ctx.intensity; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(100, 900);
        ctx.particles.spawn({ sprite: Math.random() < 0.6 ? starSprite(pick(['#f3c969', '#ffffff', '#ffb3d1', '#c8a8ff'])) : glowSprite('#f3c969'), x: this.center.x, y: this.center.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.4, size: rand(6, 18), max: rand(1.5, 3.5), twinkle: 10 });
      }
    }
    if (s > LOGO && Math.random() < 0.5 * ctx.intensity) {
      const [b, tp] = pick(PETAL_COLORS);
      ctx.particles.spawn({ sprite: petalSprite(b, tp), additive: false, x: rand(0, ctx.view.w), y: -20, vy: rand(40, 120), gravity: 30, turb: 80, flutter: 0.85, size: rand(10, 18), max: 5, vrot: rand(-3, 3) });
    }
  }

  private spawnSwirl(ctx: FrameContext) {
    const r = Math.random();
    const orbit = { anchor: this.center, r: rand(0.5, 0.75), rTarget: rand(0.18, 0.48), w: rand(0.8, 1.7), ry: rand(0.55, 0.8) };
    const a = rand(0, Math.PI * 2);
    const base = { x: this.center.x + Math.cos(a) * ctx.view.unit * 0.7, y: this.center.y + Math.sin(a) * ctx.view.unit * 0.5, phase: a, orbit, tag: this.tag, max: rand(5, 9) };
    let p: Particle | null;
    if (r < 0.45) {
      const [b, tp] = pick(PETAL_COLORS);
      p = ctx.particles.spawn({ ...base, sprite: petalSprite(b, tp), additive: false, flutter: 0.8, size: rand(10, 18), vrot: rand(-3, 3) });
    } else if (r < 0.8) {
      p = ctx.particles.spawn({ ...base, sprite: starSprite(pick(['#f3c969', '#ffffff', '#c8a8ff', '#9ad7ff'])), size: rand(6, 16), twinkle: rand(6, 14), vrot: rand(-2, 2) });
    } else if (r < 0.9) {
      p = ctx.particles.spawn({ ...base, sprite: pick(this.flowers()), additive: false, size: rand(28, 52) * (ctx.view.unit / 700), vrot: rand(-1, 1) });
    } else {
      p = ctx.particles.spawn({ ...base, sprite: glowSprite(pick(['#ff6fa8', '#8b5cf6', '#f3c969'])), size: rand(20, 50), alpha: 0.6 });
    }
    if (p) this.parts.push(p);
  }

  private renderGuardians(g: CanvasRenderingContext2D, ctx: FrameContext, s: number) {
    const c = this.center;
    const U = ctx.view.unit;
    const time = ctx.t / 1000;
    const entrance = easeOutCubic(clamp((s - 1) / 2));
    const finale = easeOutCubic(clamp((s - CONVERGE) / 2));

    g.save();
    g.globalCompositeOperation = 'lighter';

    // PYRATHOS: a large, opaque crimson-gold phoenix above the performer.
    const px = c.x;
    const py = c.y - U * (0.24 + 0.055 * Math.sin(time * 0.8));
    this.drawPhoenix(g, px, py, U * 0.105 * entrance, time, finale);

    // NERATHYS: a traditional eastern dragon circling on the user's left.
    const nx = c.x - U * (0.33 - 0.025 * Math.sin(time * 0.62));
    const ny = c.y - U * 0.02 + U * 0.035 * Math.sin(time * 0.78);
    this.drawEasternDragon(g, nx, ny, U * 0.078 * entrance, time, finale);

    // AURELIA: a chestnut mythical deer, low and clear of the face and hands.
    const ax = c.x + U * 0.32;
    const ay = c.y + U * 0.19;
    this.drawForestDeer(g, ax, ay, U * 0.07 * entrance, time, finale);

    // NIVARA: a realistic snow leopard with visible charcoal rosettes.
    const ix = c.x - U * 0.31;
    const iy = c.y + U * 0.25;
    this.drawSnowLeopard(g, ix, iy, U * 0.065 * entrance, time, finale);

    // KAELUM: a solid storm guardian on the user's right.
    const kx = c.x + U * 0.31;
    const ky = c.y + U * 0.06;
    this.drawStormGuardian(g, kx, ky, U * 0.072 * entrance, time, finale);

    g.restore();
  }

  private drawPhoenix(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, finale: number) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.sin(time * 0.8) * 0.04);
    radialGlow(g, 0, 0, r * 5.5, '#ff9a36', 0.24 + finale * 0.18);
    g.fillStyle = '#c83a18';
    g.beginPath();
    g.ellipse(0, r * 0.2, r * 0.48, r * 0.62, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f3a52d';
    g.beginPath();
    g.ellipse(0, -r * 0.28, r * 0.32, r * 0.38, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffe8a3';
    g.beginPath();
    g.arc(-r * 0.12, -r * 0.34, r * 0.045, 0, Math.PI * 2);
    g.arc(r * 0.12, -r * 0.34, r * 0.045, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4c150b';
    g.beginPath();
    g.moveTo(0, -r * 0.18);
    g.lineTo(-r * 0.11, -r * 0.08);
    g.lineTo(r * 0.11, -r * 0.08);
    g.closePath();
    g.fill();
    for (const side of [-1, 1]) {
      g.fillStyle = '#d94b20';
      g.beginPath();
      g.moveTo(r * 0.22 * side, 0);
      g.quadraticCurveTo(r * 1.25 * side, -r * 0.75, r * 1.55 * side, r * 0.05);
      g.quadraticCurveTo(r * 0.85 * side, r * 0.25, r * 0.22 * side, r * 0.42);
      g.fill();
      g.strokeStyle = '#ffd45c';
      g.lineWidth = Math.max(1, r * 0.025);
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.moveTo(r * 0.28 * side, r * (0.08 + i * 0.04));
        g.quadraticCurveTo(r * (0.75 + i * 0.08) * side, -r * (0.25 + i * 0.07), r * (1.15 + i * 0.05) * side, r * (0.02 - i * 0.01));
        g.stroke();
      }
    }
    g.strokeStyle = '#ffca54';
    g.lineWidth = r * 0.07;
    g.beginPath();
    g.moveTo(-r * 0.15, r * 0.68);
    g.bezierCurveTo(-r * 0.5, r * 1.3, r * 0.15, r * 1.55, r * (0.05 + Math.sin(time) * 0.12), r * 2.05);
    g.stroke();
    g.restore();
  }

  private drawEasternDragon(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, finale: number) {
    g.save();
    g.translate(x, y);
    g.rotate(-0.12 + Math.sin(time * 0.7) * 0.06);
    radialGlow(g, 0, 0, r * 5, '#4fcaff', 0.16 + finale * 0.14);
    g.fillStyle = '#1766a5';
    g.strokeStyle = '#73d7ff';
    g.lineWidth = r * 0.12;
    g.beginPath();
    g.moveTo(-r * 1.1, r * 0.25);
    g.bezierCurveTo(-r * 0.75, -r * 0.75, r * 0.45, -r * 0.5, r * 0.75, r * 0.05);
    g.bezierCurveTo(r * 1.05, r * 0.5, r * 0.28, r * 0.8, r * 0.05, r * 0.38);
    g.stroke();
    g.fillStyle = '#1f83bd';
    g.beginPath();
    g.ellipse(r * 0.82, -r * 0.12, r * 0.38, r * 0.28, -0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#86e5ff';
    g.beginPath();
    g.arc(r * 0.9, -r * 0.19, r * 0.055, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a4e78';
    for (const sx of [-1, 1]) {
      for (const y0 of [-0.15, 0.32]) {
        g.beginPath();
        g.ellipse(r * (0.2 + sx * 0.18), r * y0, r * 0.18, r * 0.09, sx * 0.7, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = '#b6efff';
    g.lineWidth = r * 0.045;
    g.beginPath();
    g.moveTo(r * 1.04, -r * 0.08);
    g.bezierCurveTo(r * 1.5, -r * 0.48, r * 1.55, -r * 0.75, r * 1.78, -r * 0.88);
    g.moveTo(r * 1.04, -r * 0.02);
    g.bezierCurveTo(r * 1.52, r * 0.12, r * 1.58, r * 0.42, r * 1.82, r * 0.5);
    g.stroke();
    g.restore();
  }

  private drawForestDeer(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, finale: number) {
    g.save();
    g.translate(x, y);
    radialGlow(g, 0, r * 0.2, r * 5, '#65d89a', 0.16 + finale * 0.18);
    g.fillStyle = '#7a4123';
    g.beginPath();
    g.ellipse(0, r * 0.12, r * 0.78, r * 0.48, -0.04, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#b67a3b';
    g.beginPath();
    g.ellipse(r * 0.72, -r * 0.55, r * 0.32, r * 0.38, -0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ead89b';
    g.beginPath();
    g.ellipse(r * 0.86, -r * 0.45, r * 0.15, r * 0.1, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4d2a18';
    g.fillRect(-r * 0.48, r * 0.35, r * 0.09, r * 0.9);
    g.fillRect(r * 0.38, r * 0.35, r * 0.09, r * 0.9);
    g.strokeStyle = '#d6b35f';
    g.lineWidth = r * 0.055;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(r * 0.6 * sx, -r * 0.74);
      g.quadraticCurveTo(r * 0.7 * sx, -r * 1.25, r * 0.32 * sx, -r * 1.55);
      g.moveTo(r * 0.58 * sx, -r * 1.05);
      g.quadraticCurveTo(r * 0.12 * sx, -r * 1.15, r * 0.02 * sx, -r * 1.42);
      g.stroke();
    }
    g.fillStyle = '#9df0a8';
    for (let i = 0; i < 7; i++) {
      const a = time * 0.7 + i * 1.7;
      g.beginPath();
      g.arc(Math.cos(a) * r * 1.05, r * (0.65 + Math.sin(a) * 0.28), r * 0.035, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private drawSnowLeopard(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, finale: number) {
    g.save();
    g.translate(x, y);
    g.scale(-1, 1);
    g.rotate(Math.sin(time * 0.9) * 0.025);
    radialGlow(g, 0, 0, r * 5, '#a8dcff', 0.12 + finale * 0.14);
    g.fillStyle = '#dce7ef';
    g.beginPath();
    g.ellipse(0, 0, r * 0.95, r * 0.55, -0.08, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(r * 0.86, -r * 0.38, r * 0.42, r * 0.38, -0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3a414d';
    for (let i = 0; i < 12; i++) {
      const a = i * 2.17;
      g.beginPath();
      g.arc(r * (Math.cos(a) * 0.65), r * (Math.sin(a) * 0.38), r * (i % 3 === 0 ? 0.09 : 0.055), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#9edcff';
    g.beginPath();
    g.arc(r * 0.92, -r * 0.43, r * 0.055, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#edf8ff';
    g.lineWidth = r * 0.13;
    g.beginPath();
    g.moveTo(-r * 0.6, r * 0.08);
    g.bezierCurveTo(-r * 1.35, r * 0.35, -r * 1.35, -r * 0.5, -r * 0.72, -r * 0.62);
    g.stroke();
    g.restore();
  }

  private drawStormGuardian(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, finale: number) {
    g.save();
    g.translate(x, y);
    radialGlow(g, 0, 0, r * 5.5, '#718cff', 0.14 + finale * 0.16);
    g.fillStyle = '#252a38';
    g.beginPath();
    g.ellipse(0, r * 0.1, r * 0.88, r * 0.58, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#50596d';
    g.beginPath();
    g.ellipse(r * 0.72, -r * 0.48, r * 0.42, r * 0.38, -0.12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#98baff';
    g.beginPath();
    g.arc(r * 0.82, -r * 0.52, r * 0.06, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#c5d4ff';
    g.lineWidth = r * 0.045;
    g.beginPath();
    g.moveTo(-r * 0.25, -r * 0.2);
    g.lineTo(-r * 0.55, r * 0.15);
    g.lineTo(-r * 0.18, r * 0.36);
    g.lineTo(-r * 0.38, r * 0.8);
    g.stroke();
    g.strokeStyle = '#8db7ff';
    g.lineWidth = r * 0.035;
    for (let i = 0; i < 5; i++) {
      const a = time * 2.4 + i * 1.25;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      g.lineTo(Math.cos(a + 0.6) * r * 1.25, Math.sin(a + 0.6) * r * 1.25);
      g.stroke();
    }
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.eternal.running) {
      this.eternal.render(g, ctx);
      return;
    }
    if (this.waitingSince !== null) {
      // the realm is still on its way: a ring of light gathers round you
      const s = (ctx.t - this.waitingSince) / 1000;
      const U = ctx.view.unit;
      drawMagicCircle(g, this.center.x, this.center.y, U * 0.42 * easeOutCubic(clamp(s / 1.5)), ctx.t / 1000, 0.7, '#f3c969', '#c8a8ff', 0.92);
      return;
    }
    if (this.t0 === null) return;
    const s = (ctx.t - this.t0) / 1000;
    const time = ctx.t / 1000;
    const { x, y } = this.center;
    const U = ctx.view.unit;
    const end = 1 - clamp((s - (DURATION - 1.5)) / 1.5);
    // darken slightly so the magic pops
    g.fillStyle = `rgba(10,4,24,${0.45 * clamp(s / 1.5) * end})`;
    g.fillRect(0, 0, ctx.view.w, ctx.view.h);
    if (s < 1.2) radialGlow(g, x, y, U * (0.3 + s), '#fff4d6', (1 - s / 1.2) * 0.9);
    const circleA = clamp(s / 1.2) * (s < LOGO ? 1 : 1 - clamp((s - LOGO) / 2) * 0.6) * end;
    drawMagicCircle(g, x, y, U * 0.42 * easeOutCubic(clamp(s / 1.5)), time * (s > CONVERGE ? 3 : 1), circleA * 0.9, '#f3c969', '#c8a8ff', 0.92);
    drawMagicCircle(g, x, y, U * 0.26 * easeOutCubic(clamp((s - 0.4) / 1.5)), -time * 1.5, circleA * 0.7, '#ffb3d1', '#f3c969', 0.92);
    lightRays(g, x, y, U * 0.9, time, 0.5 * circleA);
    if (s > CONVERGE && s < LOGO + 0.6) {
      const k = clamp((s - CONVERGE) / (LOGO - CONVERGE));
      radialGlow(g, x, y, U * (0.1 + k * 0.5), '#ffffff', k * 0.9);
    }
    if (s > 1) this.renderGuardians(g, ctx, s);
    if (s > LOGO) {
      const k = clamp((s - LOGO) / 1.2);
      g.save();
      g.globalAlpha = k * end;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const size = Math.round(U * 0.13);
      g.font = `600 ${size}px Cinzel, "Cormorant Garamond", Georgia, serif`;
      const grad = g.createLinearGradient(x - size * 3, y, x + size * 3, y);
      grad.addColorStop(0, '#b8862f');
      grad.addColorStop(0.3, '#fff1c4');
      grad.addColorStop(0.5, '#f3c969');
      grad.addColorStop(0.7, '#fff6e2');
      grad.addColorStop(1, '#b8862f');
      g.shadowColor = 'rgba(243,201,105,0.9)';
      g.shadowBlur = size * 0.4;
      g.fillStyle = grad;
      const sc = 0.92 + 0.08 * easeOutCubic(k);
      g.translate(x, y - size * 0.15);
      g.scale(sc, sc);
      g.fillText('ENCHANTÉ', 0, 0);
      g.shadowBlur = size * 0.2;
      g.font = `italic ${Math.round(size * 0.32)}px "Cormorant Garamond", Georgia, serif`;
      g.fillStyle = '#f7e7c4';
      g.fillText('The Art of Living Magic', 0, size * 0.85);
      g.restore();
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const es = this.eternal.seconds(ctx);
    if (es >= 0) return { text: 'The Eternal Awakening ✦', progress: clamp(es / FINALE.end), step: 3, done: es >= FINALE.farewell };
    if (this.waitingSince !== null) return { text: 'The guardians are gathering…', progress: null, step: 3 };
    if (this.t0 !== null) return { text: 'The Grand Finale ✦', progress: clamp((ctx.t - this.t0) / 1000 / DURATION), step: 3, done: true };
    if (!ctx.hands.left || !ctx.hands.right) return { text: 'Show both hands, then raise them above your head', progress: null, step: 1 };
    const p = ctx.gestures.holdProgress;
    if (p > 0) return { text: 'Hold them up…', progress: p, step: 2 };
    return { text: 'Raise both hands above your head', progress: null, step: 1 };
  }
}
