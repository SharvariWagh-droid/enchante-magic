/**
 * WATER — NERATHYS over the 3D sunken temple: the Dragon Egg's dragon (DragonGL, the
 * same head, horns, teeth and scales).
 *
 * By default (the owner's brief) a majestic EASTERN water dragon in the 'sapphire'
 * palette: a long serpent body of deep sapphire and royal ocean-blue scales with a
 * turquoise sheen, pearl-white belly plates, antler horns, long whiskers, a flowing mane,
 * fins down its back and by its head, four clawed legs, glowing aqua eyes. It moves like
 * a dragon, its whole body following its head, never like a fish:
 *
 *   surge     simple round ripples of light spread over the water from where it will rise
 *   0–2.4     it rises out of the middle of the ripples, its head turning toward you
 *   2.6–4.8   it opens its jaws and releases a stream of magical water
 *   5.0–10.4  it swims one great, elegant circle round the temple, currents and bubbles
 *             streaming from its body
 *   10.6–12.2 it rears its head before you and ROARS (the sea rushes to it)
 *   12.2–     its majestic guardian pose: head high, its body in slow coils
 *   after     it swims away up into the light
 *
 * ?wingeddragon: the winged water dragon of the owner's character sheet ('seawing'): it
 * rises with slow wingbeats, glides in one arc, roars, then hovers chest toward you.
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

/** the eastern dragon's timeline (seconds since it began to rise) */
const E = { streamFrom: 2.6, streamTo: 4.8, circleFrom: 5.0, circleTo: 10.4, roarAt: 10.8, roarS: 1.6 };
/** the winged dragon's (?wingeddragon) */
const W = { circleTo: 8, roarAt: 8.8, roarS: 1.6 };

/** ?wingeddragon: the winged water dragon of the owner's character sheet */
export function wingedNerathysFrom(search: string): boolean {
  return new URLSearchParams(search).has('wingeddragon');
}

export class NerathysDragon implements GuardianOverlay {
  private gl: DragonLink | null = null;
  private trail: Vec2[] = [];
  private moment = false;
  private roared = false;
  private splashed = false;
  private streamed = false;
  private lastE = 0;
  private leaveAt = -1;
  private alpha = 0;
  private jaw = 0;
  private breath = 0;
  private nextRing = 0;
  /** wingbeat phase (rad; the winged dragon) */
  private flap = 0;
  /** which way its body trails (−1: out to the right as it swims left … 1: out to the left) */
  private side = -1;
  private readonly winged = typeof location !== 'undefined' && wingedNerathysFrom(location.search);
  private readonly palette = this.winged ? 'seawing' : 'sapphire';

  reset() {
    this.gl?.dispose();
    this.gl = null;
    this.trail = [];
    this.moment = false;
    this.roared = false;
    this.splashed = false;
    this.streamed = false;
    this.leaveAt = -1;
    this.alpha = 0;
    this.side = -1;
    this.nextRing = 0;
    this.flap = 0;
    this.breath = 0;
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

  private get roarAt() {
    return this.winged ? W.roarAt : E.roarAt;
  }
  private get roarS() {
    return this.winged ? W.roarS : E.roarS;
  }
  /** when its swimming ends and its guardian pose begins */
  private get poseAt() {
    return this.winged ? W.circleTo : E.circleTo;
  }

  /** where its head is, e seconds after it began to emerge */
  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const c = this.vortex(f);
    const top = v.h * 0.26;
    if (e < NERATHYS_EMERGE_S) {
      // rising out of the ring in a long serpent's S (straight up, its body stood stiff as
      // a pole behind its head)
      const q = easeOutCubic(e / NERATHYS_EMERGE_S);
      return { x: c.x + Math.sin(q * Math.PI * 1.6) * v.unit * 0.13 * (1 - 0.4 * q), y: lerp(c.y, top, q) };
    }
    if (this.winged) {
      if (e < W.circleTo) {
        // one slow, wide arc: out to the right, dipping a little, and back to the middle
        const q = easeInOutCubic((e - NERATHYS_EMERGE_S) / (W.circleTo - NERATHYS_EMERGE_S));
        const a = q * Math.PI;
        return { x: v.w / 2 + Math.sin(a) * v.w * 0.2, y: top + Math.sin(a) * v.h * 0.07 + Math.sin(a * 2) * v.h * 0.02 };
      }
    } else {
      if (e < E.circleFrom) {
        // its head held high as it pours out its stream, swaying and bobbing gently
        const s = e - NERATHYS_EMERGE_S;
        const x0 = Math.sin(Math.PI * 1.6) * v.unit * 0.13 * 0.6;
        return { x: v.w / 2 + x0 * (1 - clamp(s / 1.2)) + Math.sin(s * 1.1) * v.unit * 0.035 * clamp(s / 1.2), y: top + Math.sin(s * 2.2) * v.h * 0.008 };
      }
      if (e < E.circleTo) {
        // one great circle round the temple (out to the right, down past you, up the left
        // and home), rising and dipping a little like a dragon riding the currents
        const q = easeInOutCubic((e - E.circleFrom) / (E.circleTo - E.circleFrom));
        const a = -Math.PI / 2 + q * TAU;
        const ry = v.h * 0.17;
        return { x: v.w / 2 + Math.cos(a) * v.w * 0.27, y: top + ry + Math.sin(a) * ry + Math.sin(q * TAU * 2) * v.h * 0.015 };
      }
    }
    // before you, head high: a slow, wide sway from side to side (about 30 s a swing)
    const s = e - this.poseAt;
    const a = s * 0.21;
    return { x: v.w / 2 - Math.sin(a) * v.w * 0.16, y: top + v.h * 0.02 * (1 - Math.cos(a * 2)) };
  }

  /** where its stream of water is aimed: down and out toward you, sweeping a little */
  private aim(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    return { x: v.w * (0.5 + 0.12 * Math.sin((e - E.streamFrom) * 1.4)), y: v.h * 0.9 };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase === 'surge') {
      preloadDragonGL();
      // made (and its shaders compiled) while the ripples spread, so it rises smoothly
      // instead of stalling on its first frame
      this.gl ??= new DragonLink(this.palette);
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
    // (the winged dragon's slow, wide wingbeats; quicker while it rises or leaves)
    if (this.winged) this.flap += ctx.dt * (e < NERATHYS_EMERGE_S ? 4.2 : this.leaveAt >= 0 ? 5 : 2.4);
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
    // the eastern dragon's stream of magical water, from its jaws down toward you
    const sk = this.winged || this.leaveAt >= 0 ? 0 : clamp((e - E.streamFrom - 0.2) / 0.4) * (1 - clamp((e - E.streamTo + 0.4) / 0.4));
    this.breath = sk;
    if (sk > 0 && !this.streamed) {
      this.streamed = true;
      ctx.sfx('whoosh', 0.9);
      ctx.sfx('rain', 0.5);
    }
    if (sk > 0.3 && this.trail.length) {
      // spray thrown off the stream
      const head = this.trail[0];
      const to = this.aim(f, e);
      const rate = 2.2 * k * sk;
      let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      while (n-- > 0) {
        const u = rand(0.15, 0.9);
        ctx.particles.spawn({
          sprite: Math.random() < 0.6 ? waterBeadSprite() : glowSprite('#cff6ff'),
          x: lerp(head.x, to.x, u) + rand(-12, 12),
          y: lerp(head.y, to.y, u) + rand(-12, 12),
          vx: rand(-60, 60),
          vy: rand(-40, 80),
          size: rand(4, 9),
          max: rand(0.5, 1.0),
          gravity: 300,
          alpha: 0.8,
        });
      }
    }
    // the roar: head raised, jaws wide, the sea rushing toward it in rings
    const r = e - this.roarAt;
    const roar = r > -0.3 && r < this.roarS ? clamp((r + 0.3) / 0.3) * (1 - clamp((r - this.roarS + 0.4) / 0.4)) : 0;
    // (its jaws stay a little open, fangs bared; wide for its stream and when it roars)
    this.jaw = Math.max(roar * (0.85 + 0.08 * Math.sin(t * 13)), sk * 0.7, 0.3 + 0.08 * Math.sin(t * 1.7));
    if (this.winged && roar > 0) this.flap += ctx.dt * 2.2 * roar;
    if (!this.roared && roar > 0.6) {
      this.roared = true;
      this.moment = true;
      ctx.sfx('serpent', 1.1);
      ctx.sfx('dragon', 0.7);
    }
    const circling = !this.winged && e > E.circleFrom && e < E.circleTo;
    if (alpha > 0.1 && this.trail.length > 10) {
      // currents and bubbles streaming off its body as it swims (more while it circles)
      const rate = (circling ? 3.2 : 1.6) * k;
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
    const S = v.unit * (this.winged ? 1.05 : 1.2) * grow;
    const head = this.trail[0];
    // a soft mist of sea light around it (on the stage, under the 3D layer: never over it)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = this.alpha * 0.22;
    g.drawImage(glowSprite('#7fe0ff'), head.x - S * 0.45, head.y - S * 0.4, S * 0.9, S * 0.8);
    g.restore();
    this.gl ??= new DragonLink(this.palette);
    if (!this.gl.ready) return;
    const seg = (S * 1.15) / 34;
    let spine = spineFromTrail(this.trail, 34, seg, { x: 0, y: 1 });
    // Once it has finished swimming, its body no longer just follows where its head has
    // been (slow swaying would leave it hanging straight down): it floats in its pose.
    // (the winged dragon settles as soon as it has risen)
    const settleFrom = this.winged ? NERATHYS_EMERGE_S + 0.4 : E.circleTo + 0.2;
    // (and while it pours out its stream, between rising and its circle, its body settles
    // into the same rolling coils: hanging from a head held still, it was a stiff pole)
    const coil = this.winged ? 0 : clamp((e - NERATHYS_EMERGE_S + 0.2) / 1.4) * (1 - clamp((e - E.circleFrom) / 1.0));
    const mix = Math.max(coil, clamp((e - settleFrom) / (this.winged ? 2.2 : 1.8))) * (this.leaveAt >= 0 ? 1 - clamp((e - this.leaveAt) / 0.9) : 1);
    if (mix > 0 && this.trail.length > 8) {
      const ref = this.trail[Math.min(this.trail.length - 1, 24)];
      const vx = head.x - ref.x;
      const want = Math.abs(vx) > v.unit * 0.004 ? Math.sign(vx) : this.side;
      this.side += (want - this.side) * Math.min(1, ctx.dt * 0.7);
      const calm: Vec2[] = [{ ...head }];
      let q = { ...head };
      const base = Math.PI / 2 + this.side * (Math.PI / 2 - 0.1);
      for (let j = 1; j < 34; j++) {
        const u = j / 33;
        const a = this.winged
          ? // (hovering as in its portrait: chest upright under its head, wings spread, its
            // long tail sweeping out to the right and curling round, away from you)
            Math.PI / 2 + 0.12 * this.side * (1 - u) - 2.5 * u ** 1.7 + 0.2 * Math.sin(u * TAU * 1.2 - t * 0.9) * (0.3 + 0.7 * u)
          : // (the eastern dragon's guardian pose: its neck raised, its long body lying
            // across the water in deep, slowly rolling coils)
            base + 1.15 * Math.sin(u * TAU * 1.2 - t * 1.0 + 0.6) * (0.5 + 0.5 * u) - this.side * 0.45 * (1 - u) ** 2;
        q = { x: q.x + Math.cos(a) * seg, y: q.y + Math.sin(a) * seg };
        calm.push(q);
      }
      spine = spine.map((p, j) => ({ x: lerp(p.x, calm[j].x, mix), y: lerp(p.y, calm[j].y, mix) }));
      // the body it shows becomes the path its head has swum: when the circle begins, the
      // body flows on from these coils (not from the old upright pole: a hard right angle)
      if (coil > 0) this.trail = spine.map((p) => ({ ...p }));
    }
    // (while it circles it looks where it swims; otherwise its face is turned toward you)
    const circleK = this.winged ? 0 : clamp((e - E.circleFrom) / 0.6) * (1 - clamp((e - E.circleTo + 0.4) / 0.8));
    this.gl.update({
      spine,
      S: S * 0.8,
      flap: this.flap,
      breath: this.breath,
      jaw: this.jaw,
      t,
      dt: ctx.dt,
      alpha: this.alpha,
      aim: this.breath > 0 ? this.aim(f, e) : null,
      face: clamp((e - 0.6) / 1.4) * (1 - 0.75 * circleK),
      // (the winged dragon turns its chest toward you as it settles into its hover)
      show: this.winged ? 0.62 * mix : 0.25 * mix,
    });
  }
}
