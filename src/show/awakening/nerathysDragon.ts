/**
 * WATER — NERATHYS over the 3D sunken temple: the Dragon Egg's dragon (DragonGL, the
 * same body, head, horns, wings and teeth) in the 'sapphire' palette, from the owner's
 * character sheet "Nerathys · The Water Dragon": iridescent sea-blue scales, a cream
 * belly of broad plates, wide translucent aqua wings, pale antler horns, fin fans by the
 * head, whiskers, four clawed legs, a fin-tipped tail and glowing aqua eyes.
 *
 * It moves calmly: one slow rise, one unhurried glide, then a slow, wide sway, its wings
 * beating slowly all the while (a little faster as it rises and when it roars).
 *
 *   surge    simple round ripples: rings of light spread out over the water, one after
 *            another, from the place it will rise
 *   0–2.4    it rises gently out of the middle of the ripples
 *   2.4–8    it glides in one slow, wide arc out to the side and back
 *   8–10.4   it rears its head before you and ROARS (the sea rushes to it)
 *   10.4–    it sways slowly from side to side in front of you: its guardian pose
 *   after    it swims away up into the light, its water trails dissolving
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, ringSprite } from '../../effects/sprites';
import { waterBeadSprite } from '../../effects/sprites';
import { DragonLink, preloadDragonGL } from '../../gl/dragon/dragonLink';
import { spineFromTrail } from './serpent';
import type { GuardianOverlay } from './guardian3d';
import type { AwakenFrame } from './types';

const TAU = Math.PI * 2;
export const NERATHYS_EMERGE_S = 2.4;
const CIRCLE_TO = 8;
const ROAR_AT = 8.8;
const ROAR_S = 1.6;

export class NerathysDragon implements GuardianOverlay {
  private gl: DragonLink | null = null;
  private trail: Vec2[] = [];
  private moment = false;
  private roared = false;
  private splashed = false;
  private lastE = 0;
  private leaveAt = -1;
  private alpha = 0;
  private jaw = 0;
  private nextRing = 0;
  /** wingbeat phase (rad) */
  private flap = 0;
  /** which way its body trails (−1: out to the right as it swims left … 1: out to the left) */
  private side = -1;

  reset() {
    this.gl?.dispose();
    this.gl = null;
    this.trail = [];
    this.moment = false;
    this.roared = false;
    this.splashed = false;
    this.leaveAt = -1;
    this.alpha = 0;
    this.side = -1;
    this.nextRing = 0;
    this.flap = 0;
  }

  takeMoment() {
    const m = this.moment;
    this.moment = false;
    return m;
  }

  /** round ripples spreading from where it will rise: a ring every half second */
  private ripples(f: AwakenFrame) {
    const { ctx } = f;
    const t = ctx.t / 1000;
    if (t < this.nextRing) return;
    if (this.nextRing === 0 || t - this.nextRing > 2) this.nextRing = t;
    this.nextRing += 0.5;
    const c = this.vortex(f);
    const u = ctx.view.unit;
    ctx.particles.spawn({ sprite: ringSprite('#cff4ff'), additive: true, x: c.x, y: c.y, size: u * 0.07, grow: 9, max: 2.2, alpha: 0.9 });
    ctx.particles.spawn({ sprite: ringSprite('#7fd8ff'), additive: true, x: c.x, y: c.y, size: u * 0.04, grow: 7, max: 1.8, alpha: 0.6 });
    ctx.particles.spawn({ sprite: glowSprite('#9fe6ff'), additive: true, x: c.x, y: c.y, size: u * 0.12, grow: 1.6, max: 0.9, alpha: 0.5 });
  }

  private vortex(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.66 };
  }

  /** where its head is, e seconds after it began to emerge */
  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const c = this.vortex(f);
    const top = v.h * 0.26;
    if (e < NERATHYS_EMERGE_S) {
      const q = easeOutCubic(e / NERATHYS_EMERGE_S);
      return { x: c.x + Math.sin(q * Math.PI) * v.unit * 0.06, y: lerp(c.y, top, q) };
    }
    if (e < CIRCLE_TO) {
      // one slow, wide arc: out to the right, dipping a little, and back to the middle
      const q = easeInOutCubic((e - NERATHYS_EMERGE_S) / (CIRCLE_TO - NERATHYS_EMERGE_S));
      const a = q * Math.PI;
      return { x: v.w / 2 + Math.sin(a) * v.w * 0.2, y: top + Math.sin(a) * v.h * 0.07 + Math.sin(a * 2) * v.h * 0.02 };
    }
    // before you, head high: a slow, wide sway from side to side (about 30 s a swing)
    const s = e - CIRCLE_TO;
    const a = s * 0.21;
    return { x: v.w / 2 - Math.sin(a) * v.w * 0.16, y: top + v.h * 0.02 * (1 - Math.cos(a * 2)) };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase === 'surge') {
      preloadDragonGL();
      // made (and its shaders compiled) while the ripples spread, so it rises smoothly
      // instead of stalling on its first frame
      this.gl ??= new DragonLink('sapphire');
      this.ripples(f);
    }
    if (phase === 'emerge' && pt < 1.2) this.ripples(f);
    if (phase !== 'emerge' && phase !== 'flight' && phase !== 'after') {
      this.alpha = 0;
      if (this.gl && phase !== 'surge') {
        this.gl.dispose();
        this.gl = null;
      }
      return;
    }
    const v = ctx.view;
    const k = ctx.intensity;
    const t = ctx.t / 1000;
    const e = phase === 'emerge' ? pt : phase === 'flight' ? NERATHYS_EMERGE_S + pt : this.lastE + ctx.dt;
    this.lastE = e;
    // slow, wide wingbeats; quicker while it rises out of the water, roars or leaves
    this.flap += ctx.dt * (e < NERATHYS_EMERGE_S ? 4.2 : this.leaveAt >= 0 ? 5 : 2.4);
    if (phase === 'after' && this.leaveAt < 0) this.leaveAt = e;
    let p = this.path(f, this.leaveAt >= 0 ? this.leaveAt : e);
    let alpha = clamp(e / 0.3);
    if (this.leaveAt >= 0) {
      // home, up into the light, gathering speed
      const q = easeInOutCubic(clamp((e - this.leaveAt) / 2.6));
      p = { x: lerp(p.x, v.w * 1.25, q), y: lerp(p.y, -v.h * 0.35, q) };
      alpha *= 1 - clamp((q - 0.8) / 0.2);
    }
    this.alpha = alpha;
    if (!this.trail.length || Math.hypot(p.x - this.trail[0].x, p.y - this.trail[0].y) > 1) this.trail.unshift(p);
    if (this.trail.length > 600) this.trail.pop();

    if (!this.splashed) {
      // out of the vortex in a fountain of spray
      this.splashed = true;
      const c = this.vortex(f);
      ctx.sfx('whoosh', 0.7);
      for (let i = 0; i < Math.round(45 * k + 16); i++) {
        const a = rand(-Math.PI * 0.85, -Math.PI * 0.15);
        const sp = rand(220, 650);
        ctx.particles.spawn({ sprite: glowSprite('#bfefff'), x: c.x + rand(-40, 40), y: c.y + rand(-10, 10), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: rand(5, 12), max: rand(0.9, 1.6), gravity: 650, drag: 0.4 });
      }
    }
    // the roar: head raised, jaws wide, the sea rushing toward it in rings
    const r = e - ROAR_AT;
    const roar = r > -0.3 && r < ROAR_S ? clamp((r + 0.3) / 0.3) * (1 - clamp((r - ROAR_S + 0.4) / 0.4)) : 0;
    // (its jaws stay open, fangs bared, as in its picture; wide when it roars)
    this.jaw = Math.max(roar * (0.85 + 0.08 * Math.sin(t * 13)), 0.34 + 0.08 * Math.sin(t * 1.7));
    if (roar > 0) this.flap += ctx.dt * 2.2 * roar;
    if (!this.roared && roar > 0.6) {
      this.roared = true;
      this.moment = true;
      ctx.sfx('serpent', 1.1);
      ctx.sfx('dragon', 0.7);
    }
    if (alpha > 0.1 && this.trail.length > 10) {
      // water ribbons: droplets and bubbles streaming off its body and its claws
      const rate = 1.6 * k;
      let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      while (n-- > 0) {
        const q = this.trail[Math.floor(rand(6, Math.min(this.trail.length - 1, 160)))];
        const bead = Math.random() < 0.5;
        ctx.particles.spawn({
          sprite: bead ? waterBeadSprite() : ringSprite('#cfefff'),
          additive: !bead,
          x: q.x + rand(-14, 14),
          y: q.y + rand(-14, 14),
          vx: rand(-25, 25),
          vy: bead ? rand(10, 60) : -rand(40, 110),
          size: rand(4, 10),
          max: rand(0.8, 1.6),
          gravity: bead ? 120 : 0,
          turb: 25,
          alpha: 0.7,
        });
      }
    }
    if (roar > 0.3 && Math.random() < 3 * k * roar) {
      // the sea rushes in toward its open jaws
      const head = this.trail[0];
      const a = rand(0, TAU);
      const d = v.unit * rand(0.3, 0.5);
      ctx.particles.spawn({ sprite: glowSprite('#cff6ff'), x: head.x + Math.cos(a) * d, y: head.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.2, vy: -Math.sin(a) * d * 2.2, size: rand(4, 9), max: 0.45, drag: 0.5 });
    }
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase } = f;
    if ((phase !== 'emerge' && phase !== 'flight' && phase !== 'after') || this.trail.length < 2) return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    const e = this.lastE;
    if (this.leaveAt >= 0 && e - this.leaveAt >= 2.6) {
      if (this.gl) {
        this.gl.dispose();
        this.gl = null;
      }
      return;
    }
    const grow = e < NERATHYS_EMERGE_S ? lerp(0.55, 1, easeOutCubic(e / NERATHYS_EMERGE_S)) : 1;
    const S = v.unit * 1.05 * grow;
    const head = this.trail[0];
    // a soft mist of sea light around it (on the stage, under the 3D layer: never over it)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = this.alpha * 0.22;
    g.drawImage(glowSprite('#7fe0ff'), head.x - S * 0.45, head.y - S * 0.4, S * 0.9, S * 0.8);
    g.restore();
    this.gl ??= new DragonLink('sapphire');
    if (!this.gl.ready) return;
    const seg = (S * 1.15) / 34;
    let spine = spineFromTrail(this.trail, 34, seg, { x: 0, y: 1 });
    // Once it has risen, its body no longer just follows where its head has been (slow
    // swimming would leave it hanging straight down): it floats in a calm S, a slow wave
    // rolling down it from head to tail, trailing away from the way it swims.
    const mix = clamp((e - NERATHYS_EMERGE_S - 0.4) / 2.2) * (this.leaveAt >= 0 ? 1 - clamp((e - this.leaveAt) / 0.9) : 1);
    if (mix > 0 && this.trail.length > 8) {
      const ref = this.trail[Math.min(this.trail.length - 1, 24)];
      const vx = head.x - ref.x;
      const want = Math.abs(vx) > v.unit * 0.004 ? Math.sign(vx) : this.side;
      this.side += (want - this.side) * Math.min(1, ctx.dt * 0.7);
      // (hovering as in its portrait: neck and chest upright under its head, wings spread,
      // its long tail sweeping out to the right and curling round, a slow wave along it)
      const calm: Vec2[] = [{ ...head }];
      let q = { ...head };
      for (let j = 1; j < 34; j++) {
        const u = j / 33;
        // (the tail curls round to the right: you stand in the bottom-left corner of the world)
        const a = Math.PI / 2 + 0.12 * this.side * (1 - u) - 2.5 * u ** 1.7 + 0.2 * Math.sin(u * TAU * 1.2 - t * 0.9) * (0.3 + 0.7 * u);
        q = { x: q.x + Math.cos(a) * seg, y: q.y + Math.sin(a) * seg };
        calm.push(q);
      }
      spine = spine.map((p, j) => ({ x: lerp(p.x, calm[j].x, mix), y: lerp(p.y, calm[j].y, mix) }));
    }
    this.gl.update({
      spine,
      S: S * 0.8,
      flap: this.flap,
      breath: 0,
      jaw: this.jaw,
      t,
      dt: ctx.dt,
      alpha: this.alpha,
      aim: null,
      // its face toward you once it has risen out of the water, and its chest and belly
      // as it settles into its hover
      face: clamp((e - 0.6) / 1.4),
      show: 0.62 * mix,
    });
  }
}
