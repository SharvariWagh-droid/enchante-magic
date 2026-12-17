/**
 * THE FRIENDLY CLOUD (inside Heart). Raise one open palm: a tiny fluffy cloud
 * puffs into being above it and follows your hand with a little lag, bobbing
 * and breathing. Move your hand up and it grows (and says "wow"); big enough,
 * it makes a small real rainbow and sparkles. Close your hand to squeeze it:
 * it giggles "> <" and rains heart-shaped raindrops, then makes heart eyes.
 * It blinks, looks where you move, gets dizzy if you shake it, sad if you
 * drop it fast, sleepy if you hold still for long. Take your hand away and it
 * waves goodbye, floating off.
 */
import { clamp, rand, type Vec2 } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { palmFacing, palmNormal } from '../../gestures/palmOrientation';
import type { HandSide, TrackedHand } from '../../vision/types';
import type { FrameContext } from '../types';
import { drawCloudBody, drawCloudFace, drawRainbow, heartDrop, type CloudFace } from './cloudArt';

const TAU = Math.PI * 2;
const SHOW_S = 0.6;
const MAX_GROW = 3.2;

interface HeartRain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  rot: number;
  life: number;
}

export type CloudPhase = 'none' | 'alive' | 'leaving';

export class FriendlyCloud {
  phase: CloudPhase = 'none';
  grow = 1;
  face: CloudFace = 'happy';
  private side: HandSide = 'right';
  private pos: Vec2 = { x: 0, y: 0 };
  private vel: Vec2 = { x: 0, y: 0 };
  private base = 20;
  private born = 0;
  private alpha = 0;
  private hold = 0;
  private lost = 0;
  private still = 0;
  private faceUntil = 0;
  private tempFace: CloudFace | null = null;
  private blinkAt = 0;
  private squeezing = false;
  private rainbowK = 0;
  private shake = 0;
  private lastVx = 0;
  private said = { grow: false, rainbow: false, hearts: false, sleepy: false };
  private drops: HeartRain[] = [];
  private squash = 1;
  hearts = 0;
  private pending = 0;

  reset() {
    this.phase = 'none';
    this.alpha = 0;
    this.drops = [];
    this.hold = 0;
  }
  get alive() {
    return this.phase === 'alive';
  }
  get holdProgress() {
    return clamp(this.hold / SHOW_S);
  }
  get focus() {
    if (this.phase === 'none') return null;
    const R = this.R();
    return { x: this.pos.x, y: this.pos.y, r: R * 1.3 };
  }

  commandShow(ctx: FrameContext): string | null {
    if (this.phase === 'alive') return 'The cloud is already here.';
    const h = ctx.hands.right ?? ctx.hands.left;
    this.appear(ctx, h ? h.side : 'right', h ? ctx.map(h.palm) : { x: ctx.view.w * 0.6, y: ctx.view.h * 0.7 }, h ? ctx.view.len(h.size) : ctx.view.unit * 0.1);
    return null;
  }
  commandGrow(): string | null {
    if (this.phase !== 'alive') return 'Call the cloud first.';
    this.grow = MAX_GROW * 0.8;
    this.forced = MAX_GROW * 0.8;
    return null;
  }
  commandHearts(ctx: FrameContext): string | null {
    if (this.phase !== 'alive') return 'Call the cloud first.';
    this.heartBurst(ctx, 14);
    this.setFace('love', ctx.t, 2500);
    return null;
  }
  commandBye(ctx: FrameContext): string | null {
    if (this.phase !== 'alive') return 'There is no cloud.';
    this.leave(ctx);
    return null;
  }
  private forced = 0;

  private R() {
    return this.base * 0.55 * this.grow;
  }

  private appear(ctx: FrameContext, side: HandSide, palm: Vec2, hand: number) {
    this.phase = 'alive';
    this.side = side;
    this.base = hand;
    this.pos = { x: palm.x, y: palm.y - hand * 1.6 };
    this.vel = { x: 0, y: 0 };
    this.grow = 1;
    this.forced = 0;
    this.born = ctx.t;
    this.still = 0;
    this.lost = 0;
    this.rainbowK = 0;
    this.said = { grow: false, rainbow: false, hearts: false, sleepy: false };
    this.setFace('wow', ctx.t, 900);
    ctx.sfx('poof', 0.5);
    ctx.sfx('giggle', 0.5);
    ctx.fairy({ kind: 'cloud', beat: 'appear' });
    for (let i = 0; i < 18 * ctx.intensity; i++) {
      const a = rand(0, TAU);
      ctx.particles.spawn({ sprite: glowSprite('#ffffff'), x: this.pos.x, y: this.pos.y, vx: Math.cos(a) * rand(20, 90), vy: Math.sin(a) * rand(20, 90), drag: 2.5, size: rand(8, 16), max: rand(0.4, 0.8), alpha: 0.6 });
    }
  }

  leave(ctx: FrameContext) {
    if (this.phase !== 'alive') return;
    this.phase = 'leaving';
    this.setFace('happy', ctx.t, 5000);
    ctx.fairy({ kind: 'cloud', beat: 'bye' });
  }

  private setFace(f: CloudFace, t: number, ms: number) {
    this.tempFace = f;
    this.faceUntil = t + ms;
  }

  private heartBurst(ctx: FrameContext, n: number) {
    // a little shower, not a clump
    this.pending += n;
    this.hearts += n;
    void ctx;
  }
  private spawnDrop(ctx: FrameContext, R: number) {
    this.drops.push({ x: this.pos.x + rand(-0.7, 0.7) * R, y: this.pos.y + R * 0.35, vx: this.vel.x * 0.2 + rand(-10, 10), vy: rand(20, 60), s: rand(0.022, 0.036) * ctx.view.unit * (0.8 + 0.15 * this.grow), rot: rand(-0.3, 0.3), life: 0 });
  }

  update(ctx: FrameContext, active: boolean, blocked: boolean) {
    const { t, dt } = ctx;
    const v = ctx.view;
    const hands = [ctx.hands.left, ctx.hands.right].filter((h): h is TrackedHand => !!h && !h.stale);
    if (active && this.phase === 'none') {
      const h = hands.length === 1 ? hands[0] : null;
      const ok = !!h && !blocked && (h.features.shape === 'open' || h.features.shape === 'spread') && palmFacing(palmNormal(h.lm, h.side)) !== 'down';
      this.hold = ok ? this.hold + dt : Math.max(0, this.hold - dt * 2);
      if (ok && this.hold >= SHOW_S) {
        this.hold = 0;
        this.appear(ctx, h!.side, ctx.map(h!.palm), v.len(h!.size));
      }
    }
    if (!active && this.phase === 'alive') this.phase = 'leaving';

    if (this.phase === 'alive') {
      const h = ctx.hands[this.side] && !ctx.hands[this.side]!.stale ? ctx.hands[this.side]! : null;
      if (!h) {
        this.lost += dt;
        if (this.lost > 1.6) this.leave(ctx);
      } else {
        this.lost = 0;
        const palm = ctx.map(h.palm);
        const hs = v.len(h.size);
        this.base += (hs - this.base) * Math.min(1, dt * 2);
        // moving the hand up makes it grow (and it stays grown: lower your hand to admire it);
        // a fast drop makes it shrink a little
        const prev = this.grow;
        const up = -h.vel.y / Math.max(1, h.size);
        if (up > 1.2) this.grow = Math.min(MAX_GROW, this.grow + up * dt * 0.3);
        else if (up < -9) this.grow = Math.max(1, this.grow - dt * 0.5);
        this.grow = Math.max(this.grow, this.forced);
        const R = this.R();
        // follow above the hand with a soft spring (it lags, bobs and breathes), always fully in view
        const tx = clamp(palm.x, R * 1.2, v.w - R * 1.2);
        const ty = Math.max(palm.y - hs * 0.9 - R * 0.75, R * 0.8 + 50) + Math.sin(t / 650) * R * 0.06;
        this.vel.x += ((tx - this.pos.x) * 30 - this.vel.x * 7.5) * dt;
        this.vel.y += ((ty - this.pos.y) * 30 - this.vel.y * 7.5) * dt;
        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        // reactions
        const hv = Math.hypot(h.vel.x, h.vel.y) / Math.max(1, h.size);
        if (Math.sign(h.vel.x) !== Math.sign(this.lastVx) && Math.abs(h.vel.x) > h.size * 4) this.shake += 1;
        this.lastVx = h.vel.x;
        this.shake = Math.max(0, this.shake - dt * 2.2);
        if (this.shake > 4 && t > this.faceUntil) {
          this.setFace('dizzy', t, 1800);
          this.shake = 0;
          ctx.fairy({ kind: 'cloud', beat: 'dizzy' });
        } else if (h.vel.y > h.size * 9 && t > this.faceUntil) this.setFace('sad', t, 1200);
        else if (this.grow - prev > dt * 0.25 && t > this.faceUntil) this.setFace('wow', t, 700);
        this.still = hv < 0.6 ? this.still + dt : 0;
        if (this.grow > 2 && !this.said.grow) {
          this.said.grow = true;
          ctx.fairy({ kind: 'cloud', beat: 'grow' });
        }
        // squeeze: close the hand → heart rain
        const fist = h.features.shape === 'fist';
        if (fist && !this.squeezing) {
          this.squeezing = true;
          ctx.sfx('giggle', 0.6);
          if (!this.said.hearts) {
            this.said.hearts = true;
            ctx.fairy({ kind: 'cloud', beat: 'hearts' });
          }
        }
        if (!fist && this.squeezing) {
          this.squeezing = false;
          this.setFace('love', t, 2200);
        }
        if ((this.squeezing || this.pending > 0) && Math.random() < dt * 14) {
          this.spawnDrop(ctx, R);
          this.pending = Math.max(0, this.pending - 1);
        }
      }
      this.squash += ((this.squeezing ? 1.3 : 1) - this.squash) * Math.min(1, dt * 10);
      // rainbow when it is big
      this.rainbowK = clamp(this.rainbowK + dt * (this.grow > 1.8 ? 0.8 : -1.2));
      if (this.rainbowK > 0.6 && !this.said.rainbow) {
        this.said.rainbow = true;
        ctx.sfx('chime', 0.6);
        ctx.fairy({ kind: 'cloud', beat: 'rainbow' });
      }
      if (this.still > 7 && !this.said.sleepy) {
        this.said.sleepy = true;
        ctx.fairy({ kind: 'cloud', beat: 'sleepy' });
      }
      // gentle sparkles
      const R = this.R();
      if (Math.random() < dt * (2 + 3 * this.rainbowK) * ctx.intensity)
        ctx.particles.spawn({ sprite: starSprite(Math.random() < 0.5 ? '#fff3c4' : '#ffd1e8'), x: this.pos.x + rand(-1.2, 1.2) * R, y: this.pos.y + rand(-0.6, 0.6) * R, vy: rand(-20, 5), size: rand(4, 9), max: rand(0.6, 1.2), twinkle: 12 });
      this.alpha = clamp(this.alpha + dt * 3);
    } else if (this.phase === 'leaving') {
      this.pos.y -= dt * v.unit * 0.25;
      this.pos.x += Math.sin(t / 300) * dt * 20;
      this.alpha = clamp(this.alpha - dt * 0.8);
      this.rainbowK = clamp(this.rainbowK - dt * 2);
      if (this.alpha <= 0) this.phase = 'none';
    }
    // the face: temporary reactions, else sleepy / happy
    this.face = this.tempFace && t < this.faceUntil ? this.tempFace : this.squeezing ? 'squeeze' : this.still > 7 ? 'sleepy' : 'happy';
    if (this.squeezing) this.face = 'squeeze';
    // heart raindrops
    for (const d of this.drops) {
      d.vy += 520 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life += dt;
      if (d.y > v.h * 0.97 || d.life > 2.6) {
        d.life = 99;
        for (let i = 0; i < 3; i++) ctx.particles.spawn({ sprite: glowSprite('#ffb3d1'), x: d.x, y: Math.min(d.y, v.h * 0.97), vx: rand(-60, 60), vy: -rand(40, 120), gravity: 600, size: rand(3, 6), max: 0.5, alpha: 0.8 });
      }
    }
    this.drops = this.drops.filter((d) => d.life < 99);
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    for (const d of this.drops) {
      g.save();
      g.translate(d.x, d.y);
      g.rotate(d.rot);
      g.drawImage(heartDrop(), -d.s / 2, -d.s / 2, d.s, d.s);
      g.restore();
    }
    if (this.phase === 'none' || this.alpha <= 0) return;
    const t = ctx.t;
    const R = this.R();
    const appear = clamp((t - this.born) / 450);
    const pop = appear < 1 ? 0.6 + 0.4 * appear + Math.sin(appear * Math.PI) * 0.15 : 1;
    const Rr = R * pop;
    // the rainbow arcs down from the cloud to one side
    if (this.rainbowK > 0) {
      const rr = Rr * 1.25;
      drawRainbow(g, this.pos.x + rr * 0.95, this.pos.y + Rr * 0.35, rr, Math.PI * 1.02, Math.PI * 1.98, this.rainbowK * this.alpha);
    }
    drawCloudBody(g, this.pos.x, this.pos.y, Rr, t / 1000, this.squash, this.alpha);
    // blinking
    if (t > this.blinkAt + 3800) this.blinkAt = t + rand(0, 2000);
    const bt = (t - this.blinkAt) / 140;
    const blink = bt > 0 && bt < 1 ? Math.sin(bt * Math.PI) : 0;
    const look = { x: clamp(this.vel.x / 200, -1, 1), y: clamp(this.vel.y / 200, -1, 1) };
    drawCloudFace(g, this.pos.x, this.pos.y, Rr / this.squash ** 0.3, this.face, look, this.face === 'happy' && this.squeezing ? 1 : blink, t / 1000, this.alpha);
  }
}
