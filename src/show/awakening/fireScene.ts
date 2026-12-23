/**
 * FIRE — the Dragon Awakening. Embers gather round the casting hand; circle it
 * and the room becomes a volcano at night, a circle of flame burning behind
 * you. Cut through it: VORKHAL, the ember dragon (crimson scales, molten gold
 * underneath, embers glowing in every seam), rises slowly out of the flames
 * with heavy wingbeats, glides across the volcano, comes at the camera, hangs
 * in the air and breathes a great column of fire at the ground before you,
 * then leaves, unhurried, over the mountain.
 */
import { realFlame } from '../../effects/fireTex';
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { emberSprite, flameTongue } from '../../effects/elementFx';
import { glowSprite } from '../../effects/sprites';
import { circleTurns, type PalmTrail } from './motion';
import { DragonLink, preloadDragonGL } from '../../gl/dragon/dragonLink';
import { drawSerpentBody, spineFromTrail } from './serpent';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
/** deterministic per-index noise in 0..1 */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function bezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** flight timeline (seconds after the dragon is out) */
const GLIDE_S = 3.2; // across the volcano
const SWOOP_S = 2.4; // at the camera
const HOVER_S = 4.6;
const BREATH_AT = 0.7; // into the hover
const BREATH_S = 2.9;

export class FireScene implements AwakenScene {
  readonly element = 'fire' as const;
  readonly title = 'VORKHAL';
  readonly subtitle = 'The Ember Dragon · awakened';
  readonly color = '#ff7a2a';
  readonly surgeS = 2.8;
  readonly needsCut = true;
  readonly emergeS = 3.4;
  readonly flightS = 15.5;
  readonly hint = 'Secret level: move your casting hand in a big circle!';

  private trail: Vec2[] = [];
  private flap = 0;
  private split = 0;
  private roared = false;
  private breathed = false;
  /** where the fire lands (the user's head, or the middle of the room) */
  private target: Vec2 = { x: 0, y: 0 };
  /** VORKHAL in real 3D (WebGL), while it is on stage; a 2D body is the fallback */
  private gl: DragonLink | null = null;

  reset() {
    this.trail = [];
    this.split = 0;
    this.roared = false;
    this.breathed = false;
    this.gl?.dispose();
    this.gl = null;
  }

  progress(trail: PalmTrail, f: AwakenFrame) {
    return clamp(circleTurns(trail.samples, f.ctx.view.unit) / 1.25);
  }

  private centre(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.42 };
  }

  private ringR(f: AwakenFrame) {
    return f.ctx.view.unit * 0.36;
  }

  /** fire breath strength at flight time e (0..1) */
  private breath(e: number) {
    const a = this.emergeS + GLIDE_S + SWOOP_S + BREATH_AT;
    return clamp((e - a) / 0.3) * (1 - clamp((e - a - BREATH_S + 0.4) / 0.4));
  }

  private hoverPt(f: AwakenFrame): Vec2 {
    const v = f.ctx.view;
    return { x: v.w * 0.5, y: v.h * 0.2 };
  }

  /** where the head is at time e (emerge + flight) */
  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const c = this.centre(f);
    const out = { x: c.x + v.unit * 0.12, y: v.h * 0.2 };
    if (e < this.emergeS) {
      // it rises slowly out of the flames, curling once, wings beating heavily
      const q = easeInOutCubic(e / this.emergeS);
      return { x: c.x + Math.sin(q * 1.5 * Math.PI) * v.unit * 0.12, y: lerp(c.y + v.unit * 0.16, out.y, q) };
    }
    let s = e - this.emergeS;
    const h = this.hoverPt(f);
    const side = { x: v.w * 0.8, y: v.h * 0.3 };
    if (s < GLIDE_S) {
      // a long glide across the volcano: left, low, and up the right side
      const q = easeInOutCubic(s / GLIDE_S);
      return bezier(out, { x: -v.w * 0.05, y: v.h * 0.05 }, { x: v.w * 0.55, y: v.h * 0.62 }, side, q);
    }
    s -= GLIDE_S;
    if (s < SWOOP_S) {
      // it turns and comes at the camera, then rises to hang over you
      const q = easeInOutCubic(s / SWOOP_S);
      return bezier(side, { x: v.w * 0.95, y: v.h * 0.6 }, { x: v.w * 0.3, y: v.h * 0.75 }, h, q);
    }
    s -= SWOOP_S;
    if (s < HOVER_S) {
      // hanging in the air: a slow figure of eight, so the body keeps moving behind the head
      const a = (s / HOVER_S) * TAU;
      const A = v.unit * 0.16;
      return { x: h.x + Math.sin(a) * A, y: h.y + Math.sin(2 * a) * A * 0.3 };
    }
    const q = easeInOutCubic(clamp((s - HOVER_S) / (this.flightS - GLIDE_S - SWOOP_S - HOVER_S)));
    // and away, unhurried: over the volcano and out of the sky
    return bezier(h, { x: v.w * 0.15, y: v.h * 0.35 }, { x: -v.w * 0.1, y: v.h * 0.05 }, { x: -v.w * 0.5, y: -v.h * 0.3 }, q);
  }

  /** body size: it grows out of the flames and is biggest when it comes at the camera */
  private size(f: AwakenFrame, e: number) {
    const u = f.ctx.view.unit;
    if (e < this.emergeS) return u * lerp(0.35, 0.95, easeOutCubic(e / this.emergeS));
    const s = e - this.emergeS;
    const g = clamp(s / GLIDE_S);
    const w = s - GLIDE_S;
    const near = w > 0 && w < SWOOP_S ? Math.sin((w / SWOOP_S) * Math.PI) * 0.6 : 0;
    const hang = clamp((w - SWOOP_S * 0.6) / 0.8) * (1 - clamp((w - SWOOP_S - HOVER_S) / 2.5));
    return u * (0.95 + 0.05 * g + near + 0.3 * hang);
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const k = ctx.intensity;
    const c = this.centre(f);
    const R = this.ringR(f);
    const v = ctx.view;
    // load the 3D dragon while the vortex burns, so it is ready to tear out of it
    if (phase === 'surge' || phase === 'cut' || phase === 'split') preloadDragonGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    if (phase === 'split') this.split = easeInOutCubic(clamp(pt / 0.9));
    else if (phase === 'emerge' || phase === 'flight') this.split = 1;
    else if (phase === 'after' || phase === 'idle' || phase === 'tease') this.split = Math.max(0, this.split - ctx.dt);

    // ash and embers rise from the lava the whole time
    if (phase !== 'tease' && Math.random() < (1.4 * f.env + 0.1) * k) {
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: rand(0, v.w),
        y: v.h + 6,
        vx: rand(-20, 20),
        vy: rand(-160, -60),
        size: rand(3, 8),
        max: rand(2, 4),
        turb: 40,
        twinkle: 6,
      });
    }
    // first, embers gather round the casting hand (drawn in from the air around it)
    if ((phase === 'tease' || phase === 'surge') && f.palm && Math.random() < 1.3 * k) {
      const a = rand(0, TAU);
      const r = v.unit * rand(0.18, 0.32);
      const P = f.palm;
      ctx.particles.spawn({ sprite: emberSprite(), x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.6 - Math.sin(a) * 90, vy: -Math.sin(a) * r * 1.6 + Math.cos(a) * 90, drag: 0.6, size: rand(3, 8), max: rand(0.5, 0.75), twinkle: 8 });
    }
    // embers spiral into the vortex while it burns
    if ((phase === 'surge' || phase === 'cut') && Math.random() < 0.9 * k) {
      const a = rand(0, TAU);
      const r = R * rand(1.1, 1.8);
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: c.x + Math.cos(a) * r,
        y: c.y + Math.sin(a) * r,
        vx: -Math.sin(a) * 140 - Math.cos(a) * 60,
        vy: Math.cos(a) * 140 - Math.sin(a) * 60,
        size: rand(4, 10),
        max: rand(0.8, 1.6),
        twinkle: 8,
      });
    }

    if (phase !== 'emerge' && phase !== 'flight') return;
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    const p = this.path(f, e);
    if (!this.trail.length || Math.hypot(p.x - this.trail[0].x, p.y - this.trail[0].y) > 1) this.trail.unshift(p);
    if (this.trail.length > 500) this.trail.pop();
    const br = this.breath(e);
    this.flap += ctx.dt * (br > 0 ? 3 : e < this.emergeS ? 2.4 + 1.6 * (e / this.emergeS) : 4.4);
    // the breath lands on the ground before you (never in your face)
    const hd = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.45 };
    this.target = { x: hd.x, y: Math.min(v.h * 0.94, hd.y + v.unit * 0.42) };
    if (!this.roared && e > this.emergeS * 0.6) {
      this.roared = true;
      ctx.sfx('dragon', 1.1);
    }
    if (!this.breathed && br > 0) {
      this.breathed = true;
      ctx.sfx('dragon', 1.2);
      ctx.sfx('whoosh', 1);
      ctx.fairy({ kind: 'magic', key: 'awaken:fire-breath' });
    }
    // the breath lands: the floor and the air around you catch fire
    if (br > 0.2) {
      const T = this.target;
      for (let i = 0; i < Math.round((2 + 3 * k) * br); i++) {
        const a = rand(0, TAU);
        const r = v.unit * rand(0.02, 0.3);
        ctx.particles.spawn({
          sprite: flameTongue(Math.random() < 0.35 ? 2 : 1),
          x: T.x + Math.cos(a) * r,
          y: T.y + Math.sin(a) * r * 0.6,
          vx: Math.cos(a) * 160 + rand(-40, 40),
          vy: rand(-220, -60),
          size: v.unit * rand(0.12, 0.24),
          grow: 1.2,
          max: rand(0.35, 0.7),
          drag: 1.4,
          rot: 0,
          vrot: 0,
        });
      }
      if (Math.random() < 1.5 * br * k)
        ctx.particles.spawn({
          sprite: flameTongue(Math.random() < 0.5 ? 1 : 0),
          x: rand(0, v.w),
          y: v.h + 10,
          vx: rand(-20, 20),
          vy: rand(-260, -140),
          size: v.unit * rand(0.08, 0.16),
          grow: 0.6,
          max: rand(0.5, 0.9),
          drag: 0.8,
          rot: 0,
          vrot: 0,
        });
    }
    // heat sheds off its body as embers
    if (Math.random() < 1.2 * k)
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: p.x + rand(-1, 1) * v.unit * 0.25,
        y: p.y + rand(-0.4, 0.6) * v.unit * 0.2,
        vx: rand(-50, 50),
        vy: rand(-90, -20),
        size: rand(3, 7),
        max: rand(0.8, 1.6),
        turb: 30,
        twinkle: 8,
      });
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    if (env <= 0.001 && phase === 'idle') return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    const a = env * f.behind;
    // ---- a night sky choked with ash, lit red from below
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(8,4,6,${0.94 * a})`);
    sky.addColorStop(0.45, `rgba(34,10,10,${0.9 * a})`);
    sky.addColorStop(0.8, `rgba(96,22,8,${0.82 * a})`);
    sky.addColorStop(1, `rgba(150,40,8,${0.78 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    this.drawVolcano(g, f, t, a);
    // ---- fire along the ground (low: it is the edge of the lava field)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(12 + 12 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * v.w;
      const flick = 0.65 + 0.35 * Math.sin(t * (5 + hash(i) * 4) + i * 1.7);
      const h = v.h * (0.1 + 0.12 * hash(i + 50)) * flick * env;
      const w = (v.w / n) * 2.2;
      g.globalAlpha = 0.7 * f.behind;
      g.drawImage(realFlame(i % 3 === 0 ? 0 : 1, i * 3 + Math.floor(t * 10)), x - w / 2, v.h - h * 1.15, w, h * 1.3);
    }
    g.restore();
    // ---- the vortex
    if (phase === 'surge' || phase === 'cut' || phase === 'split' || (phase === 'emerge' && pt < 1.2)) {
      const grow = phase === 'surge' ? easeOutCubic(pt / this.surgeS) : 1;
      const fade = phase === 'emerge' ? 1 - pt / 1.2 : 1;
      this.drawVortex(g, f, grow * fade, t);
    }
  }

  /** a volcano on the horizon: black rock, a burning crater and lava running down it */
  private drawVolcano(g: CanvasRenderingContext2D, f: AwakenFrame, t: number, a: number) {
    const v = f.ctx.view;
    const base = v.h * 0.88;
    const cx = v.w * 0.74;
    const top = v.h * 0.34;
    const halfTop = v.w * 0.05;
    const halfBase = v.w * 0.42;
    // the far ridge
    g.save();
    g.globalAlpha = a;
    g.fillStyle = '#120807';
    g.beginPath();
    g.moveTo(0, base);
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * v.w;
      g.lineTo(x, v.h * (0.66 + 0.06 * hash(i + 70)));
    }
    g.lineTo(v.w, v.h);
    g.lineTo(0, v.h);
    g.closePath();
    g.fill();
    // the cone, with a ragged outline
    const cone = new Path2D();
    cone.moveTo(cx - halfBase, base);
    const steps = 9;
    for (let i = 1; i <= steps; i++) {
      const q = i / steps;
      cone.lineTo(lerp(cx - halfBase, cx - halfTop, q) + (hash(i) - 0.5) * v.w * 0.02, lerp(base, top, Math.pow(q, 0.8)) + (hash(i + 9) - 0.5) * v.h * 0.02);
    }
    cone.lineTo(cx - halfTop * 0.4, top + v.h * 0.015);
    cone.lineTo(cx + halfTop * 0.3, top + v.h * 0.01);
    for (let i = steps; i >= 1; i--) {
      const q = i / steps;
      cone.lineTo(lerp(cx + halfBase, cx + halfTop, q) + (hash(i + 20) - 0.5) * v.w * 0.02, lerp(base, top, Math.pow(q, 0.8)) + (hash(i + 29) - 0.5) * v.h * 0.02);
    }
    cone.lineTo(cx + halfBase, base);
    cone.closePath();
    const rock = g.createLinearGradient(0, top, 0, base);
    rock.addColorStop(0, '#1c0d0a');
    rock.addColorStop(1, '#090404');
    g.fillStyle = rock;
    g.fill(cone);
    g.restore();
    // crater glow, lava rivers and a column of smoke-lit fire
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pulse = 0.8 + 0.2 * Math.sin(t * 2.3);
    const gr = v.unit * 0.42;
    g.globalAlpha = 0.65 * a * pulse;
    g.drawImage(glowSprite('#ff5a14'), cx - gr, top - gr * 0.8, gr * 2, gr * 2);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let r = 0; r < 5; r++) {
      const side = r % 2 ? 1 : -1;
      const path = new Path2D();
      const x0 = cx + side * halfTop * (0.2 + 0.25 * hash(r + 40));
      path.moveTo(x0, top + v.h * 0.02);
      const len = 0.45 + 0.5 * hash(r + 44);
      const spread = halfBase * (0.25 + 0.55 * hash(r + 48));
      // a lava flow: one smooth meander down the slope, not a zig-zag
      let px = x0;
      let py = top + v.h * 0.02;
      for (let j = 1; j <= 6; j++) {
        const q = (j / 6) * len;
        const y = lerp(top, base, q);
        const x = cx + side * lerp(halfTop * 0.4, spread, q) + Math.sin(j * 1.3 + r * 2) * v.w * 0.006;
        path.quadraticCurveTo(px, (py + y) / 2, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      path.lineTo(px, py);
      const flow = 0.8 + 0.2 * Math.sin(t * 2 + r * 2);
      g.globalAlpha = 0.22 * a * flow;
      g.strokeStyle = '#c42a04';
      g.lineWidth = v.unit * 0.03;
      g.stroke(path);
      g.globalAlpha = 0.45 * a * flow;
      g.strokeStyle = '#ff6a14';
      g.lineWidth = v.unit * 0.008;
      g.stroke(path);
      g.globalAlpha = 0.35 * a * flow;
      g.strokeStyle = '#ffc070';
      g.lineWidth = v.unit * 0.0025;
      g.stroke(path);
    }
    // a fountain of fire and glowing smoke out of the crater
    for (let i = 0; i < 3; i++) {
      const h = v.h * (0.07 + 0.05 * hash(i + 90)) * (0.75 + 0.25 * Math.sin(t * 5 + i * 2));
      const w = halfTop * 1.3;
      g.globalAlpha = 0.6 * a;
      g.drawImage(realFlame(i === 1 ? 2 : 1, i * 7 + Math.floor(t * 10)), cx - w / 2 + (i - 1) * halfTop * 0.5, top - h * 0.95, w, h * 1.1);
    }
    g.restore();
  }

  private drawVortex(g: CanvasRenderingContext2D, f: AwakenFrame, strength: number, t: number) {
    const c = this.centre(f);
    const R = this.ringR(f) * (0.4 + 0.6 * strength);
    const gap = this.split * R * 1.5;
    const k = f.ctx.intensity;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // a deep glowing eye
    const core = R * 0.75;
    g.globalAlpha = 0.4 * strength * f.behind;
    g.drawImage(glowSprite('#ff6a1a'), c.x - core, c.y - core, core * 2, core * 2);
    // a blade of light where it splits
    if (this.split > 0) {
      const lw = R * (0.08 + 0.5 * this.split);
      const lg = g.createLinearGradient(c.x - lw, 0, c.x + lw, 0);
      lg.addColorStop(0, 'rgba(255,160,80,0)');
      lg.addColorStop(0.5, `rgba(255,230,190,${0.95 * f.behind})`);
      lg.addColorStop(1, 'rgba(255,160,80,0)');
      g.globalAlpha = 1;
      g.fillStyle = lg;
      g.fillRect(c.x - lw, c.y - R * 1.7, lw * 2, R * 3.4);
    }
    // spiral arms of fire: long flame streaks stretched along the swirl
    const arms = 6;
    const per = Math.round(10 + 8 * k);
    for (let arm = 0; arm < arms; arm++) {
      for (let i = 0; i < per; i++) {
        const u = i / (per - 1); // 0 inside … 1 outside
        const ang = (arm / arms) * TAU + u * 2.6 - t * 2.1;
        const r = R * (0.28 + 0.95 * u);
        const side = Math.cos(ang) < 0 ? -1 : 1;
        const x = c.x + Math.cos(ang) * r + side * gap;
        const y = c.y + Math.sin(ang) * r * 0.9;
        const tang = ang - Math.PI / 2 + 0.35;
        const len = R * (0.22 + 0.28 * u) * (0.8 + 0.4 * hash(arm * 31 + i));
        const wid = len * 0.7;
        const temp = (u < 0.35 ? 2 : u < 0.7 ? 1 : 0) as 0 | 1 | 2;
        g.globalAlpha = (0.55 + 0.4 * (1 - u)) * strength * f.behind;
        g.save();
        g.translate(x, y);
        g.rotate(tang);
        g.drawImage(realFlame(temp, arm * 5 + i + Math.floor(t * 10)), -wid / 2, -len / 2, wid, len);
        g.restore();
      }
    }
    g.restore();
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase !== 'emerge' && phase !== 'flight') return;
    const v = ctx.view;
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    const t = ctx.t / 1000;
    const S = this.size(f, e);
    const br = this.breath(e);
    if (this.trail.length > 1) {
      const L = v.unit * 1.05 * (S / v.unit);
      const N = 30;
      const spine = spineFromTrail(this.trail, N, L / N, { x: 0, y: 1 });
      this.gl ??= new DragonLink('ember');
      const out = clamp((this.emergeS + this.flightS - e) / 0.8);
      if (this.gl.ready) {
        this.gl.update({
          spine,
          S: S * 0.72,
          flap: this.flap * 1.25,
          breath: br,
          jaw: br > 0.1 ? 0.8 + 0.1 * Math.sin(t * 13) : 0.12 + 0.08 * Math.sin(t * 3),
          t,
          dt: ctx.dt,
          alpha: clamp(e / 0.3) * out,
          aim: br > 0 ? this.target : null,
        });
      } else if (e > 0.6) {
        // without WebGL (or while it is still loading): a 2D obsidian body and a flame jet
        drawSerpentBody(g, spine, {
          width: (u) => S * (u < 0.08 ? 0.035 + u * 0.3 : 0.06 * (1 - u) + 0.005),
          back: '#1a1110',
          backDark: '#060303',
          belly: '#4a2416',
          scale: 'rgba(255,90,20,0.45)',
          highlight: 'rgba(255,170,90,0.35)',
          alpha: out,
        });
        if (br > 0.05) this.flatJet(g, spine[0], this.target, S, br, t);
      }
    }
    // the heat of the breath washes over the whole picture
    if (br > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const T = this.target;
      const r = v.unit * (0.45 + 0.15 * Math.sin(t * 20));
      g.globalAlpha = 0.55 * br;
      g.drawImage(glowSprite('#ff7a1a'), T.x - r, T.y - r, r * 2, r * 2);
      g.globalAlpha = 0.16 * br;
      g.fillStyle = '#ff5a10';
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
  }

  /** a 2D fire jet from the jaws to the target (no-WebGL fallback) */
  private flatJet(g: CanvasRenderingContext2D, from: Vec2, to: Vec2, S: number, br: number, t: number) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(from.x, from.y);
    g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const q = i / 5;
      const w = S * (0.08 + 0.25 * q);
      g.globalAlpha = 0.7 * br;
      g.drawImage(realFlame(q < 0.3 ? 2 : 1, i * 3 + Math.floor(t * 12)), -w / 2, len * q * 0.85, w, len * 0.3);
    }
    g.restore();
  }
}
