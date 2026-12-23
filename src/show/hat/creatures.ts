import { clamp, easeInOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { emberSprite, flameTongue, smokeSprite } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import { drawAurelion, drawFlameTail } from '../awakening/aurelion';
import { drawSerpentBody, spineFromTrail } from '../awakening/serpent';
import type { FrameContext } from '../types';
import { PhoenixLink } from '../../gl/phoenix/phoenixLink';
import { DragonLink } from '../../gl/dragon/dragonLink';
export { preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
export { preloadDragonGL } from '../../gl/dragon/dragonLink';

/**
 * The hat itself, and the two grand finale creatures (phoenix, dragon).
 * All procedural: a few dozen paths per frame, plus pooled fire particles.
 */

// ------------------------------------------------------------ the top hat
export interface HatLook {
  /** 0..1 materialisation */
  appear: number;
  /** 0..1 magic light inside */
  glow: number;
  /** 0..1 damage (staged fail) */
  broken: number;
  /** seconds, for animation */
  time: number;
}

/**
 * A magician's top hat held upside down on the palm: brim on top (its
 * opening is where animals come out), crown hanging below. `w` = brim width.
 * Origin = centre of the opening.
 */
export function drawTopHat(g: CanvasRenderingContext2D, w: number, look: HatLook) {
  const { broken, glow, time } = look;
  const a = look.appear;
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha = clamp(a * 1.4);
  const s = 0.6 + 0.4 * a;
  g.scale(s, s);
  const bw = w / 2;
  const bh = w * 0.13; // brim ellipse half-height (perspective)
  const cw = w * 0.36; // crown half width at the brim
  const ch = w * 0.62; // crown height
  const droop = broken * w * 0.08;

  // ---- crown (below the brim): slightly tapered, dented when broken
  const crown = new Path2D();
  crown.moveTo(-cw, 0);
  crown.lineTo(-cw * 0.92, ch);
  crown.ellipse(0, ch, cw * 0.92, bh * 0.55, 0, Math.PI, 0, true);
  crown.lineTo(cw, 0);
  if (broken > 0) {
    // a big dent on the right side
    crown.lineTo(cw * (1 - 0.25 * broken), ch * 0.35);
    crown.lineTo(cw, ch * 0.5);
  }
  crown.closePath();
  const cg = g.createLinearGradient(-cw, 0, cw, 0);
  cg.addColorStop(0, '#0e0a16');
  cg.addColorStop(0.28, '#3a2d4f');
  cg.addColorStop(0.42, '#1b1426');
  cg.addColorStop(1, '#07050b');
  g.fillStyle = cg;
  g.fill(crown);
  // satin band with a gold buckle
  g.save();
  g.clip(crown);
  g.fillStyle = '#5b2ea6';
  g.fillRect(-cw * 1.1, ch * 0.16, cw * 2.2, ch * 0.16);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.fillRect(-cw * 1.1, ch * 0.17, cw * 2.2, ch * 0.03);
  g.strokeStyle = '#f3c969';
  g.lineWidth = Math.max(1, w * 0.015);
  g.strokeRect(-cw * 0.14, ch * 0.15, cw * 0.28, ch * 0.18);
  if (broken > 0.3) {
    // a patch and a crack
    g.fillStyle = '#4a3b2a';
    g.fillRect(-cw * 0.7, ch * 0.5, cw * 0.4, cw * 0.3);
    g.strokeStyle = '#c9a26a';
    g.setLineDash([3, 3]);
    g.strokeRect(-cw * 0.7, ch * 0.5, cw * 0.4, cw * 0.3);
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,220,160,0.5)';
    g.beginPath();
    g.moveTo(cw * 0.2, ch * 0.4);
    g.lineTo(cw * 0.05, ch * 0.6);
    g.lineTo(cw * 0.25, ch * 0.72);
    g.stroke();
  }
  g.restore();

  // ---- brim (top): an ellipse ring; the opening shows the dark inside
  g.save();
  g.rotate(broken * -0.08);
  const brim = new Path2D();
  brim.ellipse(0, droop * 0.3, bw, bh + droop * 0.2, 0, 0, Math.PI * 2);
  const bg = g.createLinearGradient(0, -bh, 0, bh);
  bg.addColorStop(0, '#2c2140');
  bg.addColorStop(1, '#0b0812');
  g.fillStyle = bg;
  g.fill(brim);
  g.strokeStyle = 'rgba(200,170,255,0.35)';
  g.lineWidth = Math.max(1, w * 0.012);
  g.stroke(brim);
  // the opening
  const hole = new Path2D();
  hole.ellipse(0, 0, cw, bh * 0.62, 0, 0, Math.PI * 2);
  g.fillStyle = '#050309';
  g.fill(hole);
  if (glow > 0.01) {
    g.save();
    g.clip(hole);
    const hg = g.createRadialGradient(0, 0, 0, 0, 0, cw);
    hg.addColorStop(0, `rgba(255,240,200,${0.9 * glow})`);
    hg.addColorStop(0.5, `rgba(180,120,255,${0.6 * glow})`);
    hg.addColorStop(1, 'rgba(60,20,120,0)');
    g.fillStyle = hg;
    g.fillRect(-cw, -bh, cw * 2, bh * 2);
    g.restore();
  }
  g.restore();
  // magic light pouring up out of the hat
  if (glow > 0.01) {
    g.globalCompositeOperation = 'lighter';
    const lg = g.createLinearGradient(0, 0, 0, -w * 0.9);
    lg.addColorStop(0, `rgba(255,230,180,${0.35 * glow})`);
    lg.addColorStop(1, 'rgba(180,120,255,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(-cw * 0.95, 0);
    g.lineTo(-cw * 1.4, -w * 0.9);
    g.lineTo(cw * 1.4, -w * 0.9);
    g.lineTo(cw * 0.95, 0);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  void time;
  g.restore();
}

// ------------------------------------------------------------ PHOENIX
const PHOENIX_S = 7.2;
/** when it dives at you, and for how long (s) */
const DIVE_AT = 2.6;
const DIVE_S = 1.3;

/** how long Pip's trick takes to turn a creature into distant lights (s) */
export const CHARM_S = 1.4;

export class Phoenix {
  done = false;
  /** 1 … 0 while Pip's trick turns it into distant lights (its look is unchanged) */
  fade = 1;
  private charmT = -1;
  private t0: number;
  private trail: Vec2[] = [];
  pos: Vec2;
  private heading = -Math.PI / 2;
  private size: number;
  private cried = false;
  private blasted = false;
  /** 0..1 the white-hot flash when it dives at you */
  private blast = 0;
  /** the real 3D phoenix on the WebGL layer (null until loaded, or without WebGL) */
  private gl = new PhoenixLink();
  constructor(
    private from: Vec2,
    now: number,
    unit: number,
  ) {
    this.t0 = now;
    this.pos = { ...from };
    this.size = unit * 0.2;
  }

  /** frees the 3D phoenix (spell change, reset, or when it has flown away) */
  dispose() {
    this.gl.dispose();
  }

  /** seconds since it came out of the hat */
  age(now: number) {
    return (now - this.t0) / 1000;
  }

  /** Pip's trick: it dissolves into lights over CHARM_S, and is gone */
  charm(now: number) {
    if (this.charmT < 0) this.charmT = now;
  }

  private path(e: number, w: number, h: number): Vec2 {
    const f = this.from;
    if (e < 1.1) {
      // rise out of the hat, spiralling
      const k = easeInOutCubic(e / 1.1);
      return { x: f.x + Math.sin(k * Math.PI * 2) * w * 0.05 * k, y: lerp(f.y, h * 0.3, k) };
    }
    if (e < 5.0) {
      // one great loop around the stage
      const k = (e - 1.1) / 3.9;
      const a = -Math.PI / 2 + k * Math.PI * 2 * (f.x < w / 2 ? 1 : -1);
      const start = { x: f.x, y: h * 0.3 };
      const c = { x: w / 2, y: h * 0.42 };
      const rx = w * 0.34;
      const ry = h * 0.2;
      const p = { x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry + ry };
      const blend = clamp(k * 5);
      return { x: lerp(start.x, p.x, blend), y: lerp(start.y, p.y - ry * 0, blend) };
    }
    // soar away, up and out
    const k = (e - 5.0) / (PHOENIX_S - 5.0);
    const p0 = this.path(4.999, w, h);
    return { x: p0.x + k * k * w * 0.6 * (f.x < w / 2 ? 1 : -1), y: p0.y - k * k * h * 0.9 };
  }

  update(ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    if (this.charmT >= 0) this.fade = 1 - clamp((ctx.t - this.charmT) / 1000 / CHARM_S);
    if (e > PHOENIX_S || this.fade <= 0) {
      this.done = true;
      this.dispose();
      return;
    }
    if (!this.cried && e > 0.9) {
      this.cried = true;
      ctx.sfx('phoenix', 1.2);
    }
    let p = this.path(e, ctx.view.w, ctx.view.h);
    // it is not tame: halfway round its loop it turns and DIVES at you, screaming,
    // and bursts into a firestorm right in your face before it soars away
    const dive = DIVE_AT < e && e < DIVE_AT + DIVE_S ? Math.sin(((e - DIVE_AT) / DIVE_S) * Math.PI) : 0;
    const target = ctx.head ? ctx.map(ctx.head.center) : { x: ctx.view.w / 2, y: ctx.view.h * 0.45 };
    if (dive > 0) p = { x: lerp(p.x, target.x, dive), y: lerp(p.y, target.y, dive) };
    if (!this.blasted && e > DIVE_AT + DIVE_S * 0.5) {
      this.blasted = true;
      this.blast = 1;
      ctx.sfx('phoenix', 1.4);
      ctx.sfx('whoosh', 1);
      ctx.fairy({ kind: 'magic', key: 'hat:phoenix-dive' });
      const n = Math.round(60 * ctx.intensity + 20);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(300, 900);
        ctx.particles.spawn({ sprite: flameTongue(i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0), x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: this.size * rand(0.5, 1.1), grow: 2.2, max: rand(0.5, 0.9), drag: 1.6, rot: a + Math.PI / 2 });
      }
    }
    this.blast = Math.max(0, this.blast - ctx.dt * 0.9);
    const dx = p.x - this.pos.x;
    const dy = p.y - this.pos.y;
    if (Math.hypot(dx, dy) > 0.5) this.heading = Math.atan2(dy, dx);
    this.pos = p;
    this.trail.unshift({ ...p });
    if (this.trail.length > 34) this.trail.pop();
    if (this.gl.ready) {
      // coming at the camera: it grows huge
      this.gl.update({ x: p.x, y: p.y, heading: this.heading, size: this.size * 1.6 * (1 + 1.6 * dive), e, t: ctx.t / 1000, dt: ctx.dt, alpha: (1 - clamp((e - (PHOENIX_S - 0.9)) / 0.9)) * this.fade });
      return;
    }
    // fire: from the tail and the wing tips
    const S = this.size * clamp(e / 0.8, 0.3, 1);
    const n = Math.round(2 * ctx.intensity + 1);
    for (let i = 0; i < n; i++) {
      const back = this.heading + Math.PI + rand(-0.4, 0.4);
      ctx.particles.spawn({
        sprite: flameTongue(Math.random() < 0.3 ? 2 : Math.random() < 0.6 ? 1 : 0),
        x: p.x + Math.cos(back) * S * 0.5 + rand(-S, S) * 0.2,
        y: p.y + Math.sin(back) * S * 0.5 + rand(-S, S) * 0.2,
        vx: Math.cos(back) * rand(40, 120),
        vy: Math.sin(back) * rand(40, 120) - 30,
        size: S * rand(0.18, 0.36),
        grow: 0.4,
        max: rand(0.5, 0.9),
        drag: 1.5,
        vrot: 0,
        rot: back + Math.PI / 2,
      });
    }
    if (Math.random() < 0.8 * ctx.intensity)
      ctx.particles.spawn({ sprite: emberSprite(), x: p.x + rand(-S, S), y: p.y + rand(-S, S), vx: rand(-40, 40), vy: rand(-80, 10), size: rand(4, 9), max: rand(1, 2), gravity: -20, twinkle: 8 });
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.gl.ready) {
      // the 3D bird is on the WebGL layer. Here the room reacts: it dims like a
      // theatre so the fire reads, and the bird's warm light falls around it
      const e = (ctx.t - this.t0) / 1000;
      const k = clamp(e / 0.8) * (1 - clamp((e - (PHOENIX_S - 1.2)) / 1.2)) * this.fade;
      const { w, h } = ctx.view;
      g.save();
      g.globalAlpha = 0.46 * k;
      g.fillStyle = '#0c0612';
      g.fillRect(0, 0, w, h);
      g.restore();
      radialGlow(g, this.pos.x, this.pos.y, this.size * 7, '#ff8a30', 0.2 * k);
      this.renderBlast(g, ctx);
      return;
    }
    // the same painted firebird as the Elemental Awakening's phoenix, smaller
    const e = (ctx.t - this.t0) / 1000;
    const k = clamp(e / 1.0);
    const S = this.size * 2.8 * lerp(0.35, 1, k);
    const t = ctx.t / 1000;
    drawFlameTail(g, this.trail, S, t);
    g.save();
    g.translate(this.pos.x, this.pos.y);
    const dx = Math.cos(this.heading);
    g.scale(dx < -0.05 ? -1 : 1, 1);
    g.rotate(clamp(Math.sin(this.heading), -0.5, 0.5));
    drawAurelion(g, S, { t, flap: e * (e < 1.1 ? 4 : 6.5), spread: clamp(e / 0.9), glow: e < 1.1 ? 1 - e / 1.1 : 0.3 });
    g.restore();
    this.renderBlast(g, ctx);
  }

  /** the firestorm in your face: a white-hot flash fading through orange */
  private renderBlast(g: CanvasRenderingContext2D, ctx: FrameContext) {
    if (this.blast <= 0.01) return;
    const { w, h } = ctx.view;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = this.blast * (ctx.reducedMotion ? 0.25 : 0.7);
    const rg = g.createRadialGradient(this.pos.x, this.pos.y, 0, this.pos.x, this.pos.y, Math.hypot(w, h) * 0.6);
    rg.addColorStop(0, '#fff3c0');
    rg.addColorStop(0.25, '#ff9a2e');
    rg.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    g.restore();
  }
}

// ------------------------------------------------------------ DRAGON
const DRAGON_S = 8.5;
const SEGS = 26;

export class Dragon {
  done = false;
  /** 1 … 0 while Pip's trick turns it into distant lights (its look is unchanged) */
  fade = 1;
  private charmT = -1;
  private t0: number;
  private hist: Vec2[] = [];
  private head: Vec2;
  private heading = -Math.PI / 2;
  private R: number;
  private roared = false;
  private flapT = 0;
  /** the real 3D dragon on the WebGL layer (null until loaded, or without WebGL) */
  private gl = new DragonLink('fire');
  constructor(
    private from: Vec2,
    now: number,
    unit: number,
  ) {
    this.t0 = now;
    this.head = { ...from };
    this.R = unit * 0.075;
    for (let i = 0; i < SEGS * 4; i++) this.hist.push({ ...from });
  }

  /** frees the 3D dragon (spell change, reset, or when it has flown away) */
  dispose() {
    this.gl.dispose();
  }

  /** seconds since it came out of the hat */
  age(now: number) {
    return (now - this.t0) / 1000;
  }

  /** where its head is (stage px) */
  get pos(): Vec2 {
    return this.head;
  }

  /** Pip's trick: it dissolves into lights over CHARM_S, and is gone */
  charm(now: number) {
    if (this.charmT < 0) this.charmT = now;
  }

  /** is it breathing fire now? */
  private breathing(e: number) {
    return e > 3.6 && e < 5.0;
  }

  private path(e: number, w: number, h: number): Vec2 {
    const f = this.from;
    if (e < 1.2) {
      const k = easeInOutCubic(e / 1.2);
      return { x: lerp(f.x, w * 0.15, k), y: lerp(f.y, h * 0.28, k) - Math.sin(k * Math.PI) * h * 0.12 };
    }
    // a sweeping S across the whole stage, slowing while it breathes fire
    const k = (e - 1.2) / (DRAGON_S - 1.2);
    const slow = k < 0.35 ? k : k < 0.55 ? 0.35 + (k - 0.35) * 0.45 : 0.44 + (k - 0.55) * (0.56 / 0.45) * 1.0;
    const x = lerp(w * 0.15, w * 1.25, slow);
    const y = h * 0.28 + Math.sin(slow * Math.PI * 2.2) * h * 0.16 + slow * h * 0.05;
    return { x, y };
  }

  update(ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    if (this.charmT >= 0) this.fade = 1 - clamp((ctx.t - this.charmT) / 1000 / CHARM_S);
    if (e > DRAGON_S || this.fade <= 0) {
      this.done = true;
      this.dispose();
      return;
    }
    if (!this.roared && e > 3.4) {
      this.roared = true;
      ctx.sfx('dragon', 1.3);
    }
    this.flapT += ctx.dt;
    if (this.flapT > 0.7) {
      this.flapT = 0;
      ctx.sfx('flap', 0.8);
    }
    const p = this.path(e, ctx.view.w, ctx.view.h);
    const dx = p.x - this.head.x;
    const dy = p.y - this.head.y;
    if (Math.hypot(dx, dy) > 0.3) this.heading = Math.atan2(dy, dx);
    this.head = p;
    this.hist.unshift({ ...p });
    if (this.hist.length > 400) this.hist.pop();
    const R = this.R * clamp(e / 0.6, 0.3, 1);
    // fire breath: a cone of flame from the jaws
    if (this.breathing(e)) {
      const n = Math.round((this.gl.ready ? 4 : 10) * ctx.intensity + 2);
      const mouth = { x: p.x + Math.cos(this.heading) * R * 1.25, y: p.y + Math.sin(this.heading) * R * 1.25 };
      // it turns its fire on YOU: the flames aim at the performer
      const you = ctx.head ? ctx.map(ctx.head.center) : { x: ctx.view.w / 2, y: ctx.view.h * 0.55 };
      const dir = Math.atan2(you.y - mouth.y, you.x - mouth.x);
      // and the floor around you catches fire
      const nf = Math.round(3 * ctx.intensity + 1);
      for (let i = 0; i < nf; i++) {
        const x = rand(0, ctx.view.w);
        ctx.particles.spawn({ sprite: flameTongue((i % 3) as 0 | 1 | 2), x, y: ctx.view.h + R * 0.5, vx: rand(-20, 20), vy: rand(-260, -140), size: R * rand(1, 2), grow: 1.4, max: rand(0.6, 1.1), drag: 0.6, rot: 0 });
      }
      for (let i = 0; i < n; i++) {
        const a = dir + rand(-0.22, 0.22);
        const s = rand(380, 700);
        ctx.particles.spawn({
          sprite: flameTongue(i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0),
          x: mouth.x,
          y: mouth.y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          size: R * rand(0.8, 1.6),
          grow: 2.6,
          max: rand(0.45, 0.8),
          drag: 1.2,
          rot: a + Math.PI / 2,
        });
      }
    }
    // embers from the scales
    if (Math.random() < 1.2 * ctx.intensity) {
      const q = this.hist[Math.floor(rand(0, Math.min(this.hist.length - 1, 60)))];
      ctx.particles.spawn({ sprite: emberSprite(), x: q.x + rand(-R, R), y: q.y + rand(-R, R), vx: rand(-30, 30), vy: rand(-60, 0), size: rand(4, 8), max: rand(0.8, 1.6), gravity: -10, twinkle: 7 });
    }
    // a thin wisp of smoke from the nostrils
    if (Math.random() < 0.12 * ctx.intensity)
      ctx.particles.spawn({ sprite: smokeSprite(), x: p.x + Math.cos(this.heading) * R * 1.1, y: p.y + Math.sin(this.heading) * R * 1.1, vx: rand(-15, 15), vy: -40, size: R * 0.5, grow: 2, max: 1, additive: false, alpha: 0.45 });
  }

  /** body scale (px): it grows to full size as it leaves the hat */
  private dims(ctx: FrameContext, e: number) {
    const grow = lerp(0.4, 1, easeInOutCubic(clamp(e / 1.0)));
    const S = ctx.view.unit * 0.8 * grow;
    return { S, L: S * 1.15 };
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const e = (ctx.t - this.t0) / 1000;
    const t = ctx.t / 1000;
    const d = this.dims(ctx, e);
    // the 3D dragon reads larger than the flat one (wings, depth), so it is drawn a little smaller
    const sc = this.gl.ready ? 0.8 : 1;
    const S = d.S * sc;
    const L = d.L * sc;
    const N = 56;
    const spine = spineFromTrail(this.hist, N, L / N, { x: 0, y: 1 });
    if (spine.length < 3) return;
    const fire = this.breathing(e);
    if (this.gl.ready) {
      // the 3D dragon is on the WebGL layer; here the room dims like a theatre and
      // its fire lights the air around it
      const k = clamp(e / 0.8) * (1 - clamp((e - (DRAGON_S - 1.2)) / 1.2));
      const { w, h } = ctx.view;
      g.save();
      g.globalAlpha = 0.42 * k;
      g.fillStyle = '#0c0612';
      g.fillRect(0, 0, w, h);
      g.restore();
      const br = clamp((e - 3.5) / 0.3) * (1 - clamp((e - 4.85) / 0.25));
      radialGlow(g, this.head.x, this.head.y, S * 0.6, '#ff7a2e', 0.12 + 0.35 * br);
      // the heat of its breath washes over the whole room, flickering
      if (br > 0.01) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = br * (0.22 + 0.08 * Math.sin(t * 23)) * (ctx.reducedMotion ? 0.4 : 1);
        const hg = g.createLinearGradient(0, h, 0, 0);
        hg.addColorStop(0, '#ff5a14');
        hg.addColorStop(0.5, 'rgba(255,90,20,0.35)');
        hg.addColorStop(1, 'rgba(255,90,20,0)');
        g.fillStyle = hg;
        g.fillRect(0, 0, w, h);
        g.restore();
      }
      this.gl.update({
        spine,
        S,
        flap: e * 5.2,
        breath: br,
        jaw: fire ? 0.8 + 0.12 * Math.sin(t * 14) : 0.12 + 0.08 * Math.sin(t * 3),
        t,
        dt: ctx.dt,
        alpha: clamp(e / 0.35) * this.fade,
      });
      return;
    }
    radialGlow(g, this.head.x, this.head.y, S * 0.45, '#ff7a2e', fire ? 0.45 : 0.16);
    // the body tapers from a thick chest to a whip-thin tail
    const width = (u: number) => S * (u < 0.08 ? 0.03 + u * 0.3 : u < 0.3 ? 0.055 - (u - 0.3) * 0.02 : 0.055 * (1 - (u - 0.3) / 0.7) + 0.004);
    const si = Math.round(N * 0.24);
    const sh = spine[si];
    const nx = spine[si - 1];
    const dir = Math.atan2(sh.y - nx.y, sh.x - nx.x) + Math.PI; // toward the head
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    const flap = e * 5.2;
    this.wing(g, sh, dir, facing, S, true, flap);
    drawSerpentBody(g, spine, {
      width,
      back: '#6b1d12',
      backDark: '#3a0d08',
      belly: '#8a4a26',
      scale: 'rgba(30,6,3,0.22)',
      highlight: 'rgba(255,190,120,0.45)',
      spikes: {
        every: 4,
        len: S * 0.045,
        draw: (gg, base, out, len) => {
          // dark horn-like dorsal spines, raked back
          const a = Math.atan2(out.y, out.x) - 0.45 * facing;
          const bx = -Math.sin(a) * len * 0.18;
          const by = Math.cos(a) * len * 0.18;
          gg.fillStyle = '#2a0a06';
          gg.beginPath();
          gg.moveTo(base.x + bx, base.y + by);
          gg.lineTo(base.x + Math.cos(a) * len, base.y + Math.sin(a) * len);
          gg.lineTo(base.x - bx, base.y - by);
          gg.closePath();
          gg.fill();
        },
      },
    });
    // the ember tip of the tail
    const tail = spine[spine.length - 1];
    g.save();
    g.globalCompositeOperation = 'lighter';
    const ts = S * 0.06 * (1 + 0.2 * Math.sin(t * 9));
    g.drawImage(glowSprite('#ff8a3d'), tail.x - ts, tail.y - ts, ts * 2, ts * 2);
    g.restore();
    this.wing(g, sh, dir, facing, S, false, flap);
    this.drawHead(g, spine, S, t, fire);
  }

  /** a leathery bat-like wing: arm and finger bones holding a thin membrane that glows where light shines through */
  private wing(g: CanvasRenderingContext2D, root: Vec2, dir: number, facing: number, S: number, far: boolean, flap: number) {
    const beat = Math.sin(flap + (far ? 0.25 : 0));
    const lift = lerp(1.25, -0.55, (1 - beat) / 2);
    const span = S * (far ? 0.3 : 0.36) * (0.55 + 0.45 * Math.abs(Math.sin(lift + 0.2)));
    g.save();
    g.translate(root.x, root.y);
    g.rotate(dir);
    g.scale(1, facing);
    const wrist = { x: -span * 0.25, y: -Math.sin(lift) * span * 0.55 - span * 0.1 };
    const tips = [0.95, 0.75, 0.55, 0.32].map((k, i) => ({
      x: wrist.x - span * (0.25 + 0.45 * k) - i * span * 0.08,
      y: wrist.y - Math.sin(lift) * span * 0.5 * k + span * (0.1 + i * 0.12),
    }));
    const mem = new Path2D();
    mem.moveTo(0, 0);
    mem.lineTo(wrist.x, wrist.y);
    mem.lineTo(tips[0].x, tips[0].y);
    for (let i = 1; i < tips.length; i++) {
      const a = tips[i - 1];
      const b = tips[i];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      mem.quadraticCurveTo(mx + (wrist.x - mx) * 0.28, my + (wrist.y - my) * 0.28, b.x, b.y);
    }
    mem.quadraticCurveTo(-span * 0.4, span * 0.08, -span * 0.2, span * 0.04);
    mem.closePath();
    const mg = g.createLinearGradient(0, 0, tips[0].x, tips[0].y);
    mg.addColorStop(0, far ? 'rgba(60,14,8,0.92)' : 'rgba(84,20,10,0.95)');
    mg.addColorStop(0.6, far ? 'rgba(120,30,12,0.82)' : 'rgba(150,40,14,0.86)');
    mg.addColorStop(1, far ? 'rgba(170,60,20,0.7)' : 'rgba(205,85,28,0.78)');
    g.fillStyle = mg;
    g.fill(mem);
    // veins between the bones
    g.strokeStyle = 'rgba(40,6,2,0.35)';
    g.lineWidth = Math.max(0.6, S * 0.0025);
    for (let i = 0; i < tips.length - 1; i++) {
      const a = tips[i];
      const b = tips[i + 1];
      g.beginPath();
      g.moveTo(wrist.x, wrist.y);
      g.quadraticCurveTo((a.x + b.x) / 2 + span * 0.05, (a.y + b.y) / 2, (a.x * 2 + b.x) / 3, (a.y * 2 + b.y) / 3);
      g.stroke();
    }
    // bones
    g.strokeStyle = far ? '#2a0a05' : '#3d1008';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, S * 0.014);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(wrist.x, wrist.y);
    g.stroke();
    g.lineWidth = Math.max(1, S * 0.006);
    for (const tp of tips) {
      g.beginPath();
      g.moveTo(wrist.x, wrist.y);
      g.lineTo(tp.x, tp.y);
      g.stroke();
    }
    // a hooked claw at the wrist
    g.fillStyle = '#e8d6b8';
    g.beginPath();
    g.moveTo(wrist.x, wrist.y);
    g.lineTo(wrist.x + S * 0.02, wrist.y - S * 0.035);
    g.lineTo(wrist.x + S * 0.012, wrist.y + S * 0.004);
    g.fill();
    g.restore();
  }

  private drawHead(g: CanvasRenderingContext2D, spine: Vec2[], S: number, t: number, fire: boolean) {
    const p = spine[0];
    const q = spine[2];
    const dir = Math.atan2(p.y - q.y, p.x - q.x);
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(dir);
    g.scale(1, facing);
    const s = S * 0.09;
    // two pairs of ridged horns swept back
    for (const [y0, l] of [
      [-0.35, 1.5],
      [-0.15, 1.15],
    ]) {
      const hg = g.createLinearGradient(-s * 0.2, 0, -s * l * 1.4, 0);
      hg.addColorStop(0, '#4a3020');
      hg.addColorStop(1, '#e6d2b0');
      g.fillStyle = hg;
      g.beginPath();
      g.moveTo(-s * 0.2, s * y0);
      g.quadraticCurveTo(-s * 1.0, s * (y0 - 0.9), -s * l * 1.4, s * (y0 - 0.5));
      g.lineTo(-s * 0.1, s * (y0 + 0.2));
      g.fill();
    }
    // skull and snout
    const hg = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
    hg.addColorStop(0, '#8a2a18');
    hg.addColorStop(0.6, '#5a1a0e');
    hg.addColorStop(1, '#2e0a05');
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(-s * 0.45, -s * 0.38);
    g.quadraticCurveTo(s * 0.4, -s * 0.55, s * 1.25, -s * 0.12);
    g.lineTo(s * 1.32, s * 0.05);
    g.quadraticCurveTo(s * 0.6, s * 0.12, s * 0.2, s * 0.15);
    g.lineTo(-s * 0.45, s * 0.3);
    g.closePath();
    g.fill();
    // scale texture on the skull
    g.strokeStyle = 'rgba(20,4,2,0.4)';
    g.lineWidth = Math.max(0.6, s * 0.025);
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(-s * 0.25 + i * s * 0.26, -s * 0.18 + i * s * 0.03, s * 0.12, Math.PI * 0.15, Math.PI * 0.85);
      g.stroke();
    }
    // lower jaw: wide open with fire glowing inside while it breathes
    const open = fire ? 0.38 + 0.06 * Math.sin(t * 14) : 0.1 + 0.06 * Math.sin(t * 3);
    g.fillStyle = '#3e1008';
    g.beginPath();
    g.moveTo(s * 0.1, s * 0.18);
    g.lineTo(s * 1.1, s * (0.1 + open * 1.4));
    g.lineTo(s * 0.9, s * (0.28 + open));
    g.quadraticCurveTo(s * 0.3, s * 0.42, -s * 0.35, s * 0.32);
    g.closePath();
    g.fill();
    // teeth
    g.fillStyle = '#efe4cc';
    for (let i = 0; i < 4; i++) {
      const x = s * (0.45 + i * 0.2);
      g.beginPath();
      g.moveTo(x, s * 0.1);
      g.lineTo(x + s * 0.05, s * 0.2);
      g.lineTo(x + s * 0.1, s * 0.09);
      g.fill();
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = fire ? 1 : 0.55;
    g.drawImage(glowSprite('#ffb050'), s * 0.6, -s * 0.2 + open * s * 0.4, s * (fire ? 1.4 : 0.9), s * 0.7);
    g.restore();
    // heavy brow ridge over a molten slit-pupil eye
    g.strokeStyle = '#2a0904';
    g.lineWidth = Math.max(1, s * 0.08);
    g.beginPath();
    g.moveTo(-s * 0.05, -s * 0.33);
    g.lineTo(s * 0.52, -s * 0.24);
    g.stroke();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(glowSprite('#ffaa30'), s * 0.12, -s * 0.36, s * 0.38, s * 0.26);
    g.restore();
    g.fillStyle = '#ffc23a';
    g.beginPath();
    g.ellipse(s * 0.3, -s * 0.2, s * 0.085, s * 0.045, -0.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a0500';
    g.beginPath();
    g.ellipse(s * 0.31, -s * 0.2, s * 0.016, s * 0.042, 0, 0, Math.PI * 2);
    g.fill();
    // nostril
    g.fillStyle = '#1a0603';
    g.beginPath();
    g.ellipse(s * 1.12, -s * 0.06, s * 0.04, s * 0.022, 0.3, 0, Math.PI * 2);
    g.fill();
    // a spiked frill down the neck
    g.fillStyle = '#2a0a06';
    for (let i = 0; i < 4; i++) {
      const x = -s * (0.4 + i * 0.35);
      const l = s * (0.5 - i * 0.08);
      g.beginPath();
      g.moveTo(x + s * 0.1, -s * 0.28);
      g.lineTo(x - l * 0.6, -s * 0.3 - l);
      g.lineTo(x - s * 0.12, -s * 0.24);
      g.fill();
    }
    g.restore();
  }
}

/** a sparkly "pop" ring at a point (used when animals appear / leave) */
export function popSparkles(ctx: FrameContext, p: Vec2, n: number, colors: string[]) {
  for (let i = 0; i < n * ctx.intensity; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(60, 260);
    ctx.particles.spawn({
      sprite: Math.random() < 0.6 ? starSprite(colors[i % colors.length]) : glowSprite(colors[i % colors.length]),
      x: p.x,
      y: p.y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      size: rand(6, 16),
      max: rand(0.5, 1.1),
      drag: 2.2,
      twinkle: 10,
    });
  }
}
