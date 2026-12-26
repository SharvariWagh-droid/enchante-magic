/**
 * WATER — the Storm-Tide Awakening. Wave your casting hand side to side like the
 * sea: the room sinks under a storm-dark ocean, lightning flickers through the
 * water, a whirlpool opens behind you and the waves rise… and NERATHYS, a dragon
 * made of living water, bursts up out of the vortex, swims a full circle around
 * you and blasts a torrent of sea water straight at you before it leaves.
 * The deep is bioluminescent: drifting plankton, glowing jellyfish pulsing
 * upward, and a reef of kelp and coral along the sea floor lit with blue and
 * violet light.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, ringSprite, starSprite } from '../../effects/sprites';
import { circleTurns, type PalmTrail } from './motion';
import { drawSerpentBody, spineFromTrail } from './serpent';
import { DragonLink, preloadDragonGL } from '../../gl/dragon/dragonLink';
import { waterGuardian } from '../../world/worldHost';
import { waterBeadSprite } from '../../effects/sprites';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

export class WaterScene implements AwakenScene {
  readonly element = 'water' as const;
  readonly title = 'NERATHYS';
  readonly subtitle = 'The Storm-Tide Dragon · awakened';
  readonly color = '#7fe0ff';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 2.4;
  readonly flightS = 8;
  readonly hint = 'Secret level: move your casting hand round in a circle, like a ripple!';

  private trail: Vec2[] = [];
  private splashed = false;
  private blasted = false;
  private target: Vec2 = { x: 0, y: 0 };
  private flashAt = -1e9;
  /** the dragon in real 3D (living water); the 2D serpent is the fallback */
  private gl: DragonLink | null = null;

  reset() {
    this.trail = [];
    this.splashed = false;
    this.blasted = false;
    this.gl?.dispose();
    this.gl = null;
  }

  /** the water blast, part way round its circle (0..1) */
  private breath(e: number) {
    const a = this.emergeS + 2.2;
    return clamp((e - a) / 0.3) * (1 - clamp((e - a - 2.0) / 0.4));
  }

  /** four sweeps (two full waves) wake the sea */
  progress(trail: PalmTrail, f: AwakenFrame) {
    // (one round circle of the hand, like a ripple spreading on the water)
    return clamp(circleTurns(trail.samples, f.ctx.view.unit) / 1);
  }

  private home(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.64 };
  }

  /** where the head is, `e` seconds after emerging */
  private path(f: AwakenFrame, e: number): Vec2 {
    const v = f.ctx.view;
    const c = this.home(f);
    const top = v.h * 0.24;
    if (e < this.emergeS) {
      // spirals up out of the whirlpool
      const q = easeOutCubic(e / this.emergeS);
      return { x: c.x + Math.sin(q * TAU) * v.unit * 0.12 * (1 - q * 0.5), y: lerp(c.y, top, q) };
    }
    // one full circle around the user (starting at the top, heading right), with a swimming undulation, then away
    const q = clamp((e - this.emergeS) / this.flightS);
    const loop = easeInOutCubic(clamp(q / 0.82));
    const a = -Math.PI / 2 + loop * TAU * 1.05;
    const rx = v.w * 0.36;
    const ry = (v.h * 0.5 - top) * 1.0;
    const cx = v.w / 2;
    const cy = top + ry;
    const wob = Math.sin(e * 3.2) * v.unit * 0.025;
    let x = cx + Math.cos(a) * (rx + wob);
    let y = cy + Math.sin(a) * (ry + wob);
    const away = easeOutCubic(clamp((q - 0.78) / 0.22));
    x = lerp(x, v.w * 1.5, away);
    y = lerp(y, -v.h * 0.25, away);
    return { x, y };
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const v = ctx.view;
    const k = ctx.intensity;
    if (phase === 'surge') preloadDragonGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    // lightning somewhere up in the storm
    if (phase !== 'tease' && f.env > 0.3 && !ctx.reducedMotion && ctx.t - this.flashAt > 2200 && Math.random() < 0.02) {
      this.flashAt = ctx.t;
      ctx.sfx('thunder', 0.5);
    }
    // bubbles rise through the whole awakening
    if (phase !== 'tease' && Math.random() < (2 * f.env + 0.2) * k) {
      ctx.particles.spawn({
        sprite: ringSprite('#cfefff'),
        x: rand(0, v.w),
        y: v.h + 10,
        vx: rand(-10, 10),
        vy: -rand(60, 140),
        size: rand(5, 14),
        max: rand(4, 7),
        turb: 30,
        alpha: 0.55,
      });
    }
    if (phase === 'emerge' && !this.splashed) {
      // she bursts out of the whirlpool in a fountain of spray
      this.splashed = true;
      const c = this.home(f);
      for (let i = 0; i < Math.round(55 * k + 20); i++) {
        const a = rand(-Math.PI * 0.85, -Math.PI * 0.15);
        const sp = rand(250, 750);
        ctx.particles.spawn({
          sprite: glowSprite('#bfefff'),
          x: c.x + rand(-40, 40),
          y: c.y + rand(-10, 10),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: rand(5, 13),
          max: rand(0.9, 1.7),
          gravity: 700,
          drag: 0.4,
        });
      }
    }
    if (phase === 'emerge' || phase === 'flight') {
      const e = phase === 'emerge' ? pt : this.emergeS + pt;
      const p = this.path(f, e);
      if (!this.trail.length || Math.hypot(p.x - this.trail[0].x, p.y - this.trail[0].y) > 1) this.trail.unshift(p);
      if (this.trail.length > 500) this.trail.pop();
      this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.5 };
      const br = this.breath(e);
      if (br > 0 && !this.blasted) {
        this.blasted = true;
        ctx.sfx('dragon', 1);
        ctx.sfx('serpent', 1);
        ctx.fairy({ kind: 'magic', key: 'awaken:water-breath' });
      }
      // the torrent hits: sea water bursting off you in every direction
      if (br > 0.2) {
        const T = this.target;
        for (let i = 0; i < Math.round((4 + 6 * k) * br); i++) {
          const a = rand(0, TAU);
          const sp = rand(200, 620);
          ctx.particles.spawn({
            sprite: Math.random() < 0.5 ? waterBeadSprite() : glowSprite('#dff6ff'),
            additive: false,
            x: T.x + rand(-1, 1) * v.unit * 0.06,
            y: T.y + rand(-1, 1) * v.unit * 0.05,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 120,
            size: rand(6, 16),
            max: rand(0.5, 1),
            gravity: 900,
            drag: 0.3,
          });
        }
      }
      // stardust shed from her fins
      if (Math.random() < 1.6 * k && this.trail.length > 8) {
        const q = this.trail[Math.floor(rand(4, Math.min(this.trail.length - 1, 120)))];
        ctx.particles.spawn({
          sprite: starSprite(Math.random() < 0.5 ? '#fff6c8' : '#bfefff'),
          x: q.x + rand(-12, 12),
          y: q.y + rand(-12, 12),
          vx: rand(-20, 20),
          vy: rand(-30, 10),
          size: rand(5, 11),
          max: rand(0.8, 1.6),
          vrot: rand(-2, 2),
        });
      }
    }
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    const v = ctx.view;
    const a = env * f.behind;
    if (a <= 0.001) return;
    const t = ctx.t / 1000;
    // ---- deep moonlit water
    const sea = g.createLinearGradient(0, 0, 0, v.h);
    sea.addColorStop(0, `rgba(10,34,56,${0.93 * a})`);
    sea.addColorStop(0.45, `rgba(6,26,46,${0.94 * a})`);
    sea.addColorStop(1, `rgba(1,6,18,${0.97 * a})`);
    g.fillStyle = sea;
    g.fillRect(0, 0, v.w, v.h);
    // lightning lights the whole sea for a moment
    const fl = 1 - (ctx.t - this.flashAt) / 260;
    if (fl > 0) {
      g.fillStyle = `rgba(190,225,255,${0.35 * fl * (Math.random() < 0.3 ? 0.4 : 1) * a})`;
      g.fillRect(0, 0, v.w, v.h);
    }
    // ---- shafts of light swaying down from the surface
    g.save();
    g.globalCompositeOperation = 'lighter';
    const rays = 6;
    for (let i = 0; i < rays; i++) {
      const x0 = (i + 0.5) * (v.w / rays) + Math.sin(t * 0.5 + i * 1.7) * v.w * 0.04;
      const spread = v.w * (0.05 + 0.04 * hash(i));
      const lean = v.w * (0.12 + 0.05 * hash(i + 4));
      const gr = g.createLinearGradient(0, 0, 0, v.h * 0.9);
      const s = (0.1 + 0.07 * Math.sin(t * 0.8 + i * 2.3)) * a;
      gr.addColorStop(0, `rgba(170,235,255,${s})`);
      gr.addColorStop(1, 'rgba(170,235,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x0 - spread * 0.4, 0);
      g.lineTo(x0 + spread * 0.4, 0);
      g.lineTo(x0 + lean + spread, v.h * 0.9);
      g.lineTo(x0 + lean - spread, v.h * 0.9);
      g.closePath();
      g.fill();
    }
    // the shimmering surface far above
    g.strokeStyle = `rgba(200,245,255,${0.18 * a})`;
    g.lineWidth = 1.5;
    for (let r = 0; r < 3; r++) {
      g.beginPath();
      for (let x = 0; x <= v.w; x += 24) {
        const y = v.h * (0.03 + r * 0.025) + Math.sin(x * 0.012 + t * (1.5 + r * 0.4) + r) * v.h * 0.008;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
    // ---- the bioluminescent deep
    this.reef(g, f, a, t);
    this.plankton(g, f, a, t);
    this.jellies(g, f, a, t);
    // ---- the whirlpool behind the user (grows in the surge, closes once she is out)
    const open = phase === 'surge' ? easeOutCubic(clamp(pt / (this.surgeS * 0.7))) : phase === 'emerge' ? 1 - clamp(pt / this.emergeS) * 0.7 : 0.3;
    if (phase === 'surge' || phase === 'emerge' || phase === 'flight') this.whirlpool(g, f, open * a, t);
  }

  /** glowing plankton drifting slowly upward, each twinkling on its own beat */
  private plankton(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    const v = f.ctx.view;
    const n = Math.round(50 + 70 * f.ctx.intensity);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const spr = glowSprite('#6ff4ff');
    const spr2 = glowSprite('#b08cff');
    for (let i = 0; i < n; i++) {
      const sp = 0.012 + 0.02 * hash(i + 7);
      const y = (1 - ((hash(i + 3) + t * sp) % 1)) * v.h;
      const x = hash(i) * v.w + Math.sin(t * 0.4 + i) * v.unit * 0.03;
      const tw = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1 + 2 * hash(i + 11)) + i * 1.3));
      const r = v.unit * (0.004 + 0.008 * hash(i + 5));
      g.globalAlpha = a * tw * 0.75;
      g.drawImage(i % 5 === 0 ? spr2 : spr, x - r * 2.5, y - r * 2.5, r * 5, r * 5);
    }
    g.restore();
  }

  /** a few jellyfish: soft glowing bells that pulse and rise, tentacles trailing */
  private jellies(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    const v = f.ctx.view;
    const n = f.ctx.intensity > 0.6 ? 5 : 3;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const col = i % 2 ? '170,140,255' : '110,230,255';
      const R = v.unit * (0.035 + 0.03 * hash(i + 21));
      const rise = (hash(i + 31) + t * (0.018 + 0.01 * hash(i))) % 1;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 2);
      const x = (0.08 + 0.84 * hash(i + 41)) * v.w + Math.sin(t * 0.3 + i) * v.unit * 0.05;
      const y = v.h * (1.1 - 1.25 * rise) + pulse * R * 0.25;
      const fade = clamp(rise / 0.1) * clamp((1 - rise) / 0.15);
      const al = a * fade;
      if (al <= 0.01) continue;
      // the glow around her
      g.globalAlpha = al * 0.5;
      g.drawImage(glowSprite(`rgb(${col})`), x - R * 2.4, y - R * 2, R * 4.8, R * 4.8);
      // the bell: a dome that squeezes as she swims
      const bw = R * (1 - 0.15 * pulse);
      const bh = R * (0.75 + 0.2 * pulse);
      g.globalAlpha = 1;
      const bg = g.createRadialGradient(x, y - bh * 0.3, bw * 0.1, x, y, bw * 1.1);
      bg.addColorStop(0, `rgba(235,250,255,${0.45 * al})`);
      bg.addColorStop(0.6, `rgba(${col},${0.28 * al})`);
      bg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = bg;
      g.beginPath();
      g.ellipse(x, y, bw, bh, 0, Math.PI, TAU);
      g.quadraticCurveTo(x, y + bh * 0.25, x - bw, y);
      g.fill();
      g.strokeStyle = `rgba(${col},${0.55 * al})`;
      g.lineWidth = Math.max(1, R * 0.05);
      g.beginPath();
      g.ellipse(x, y, bw, bh, 0, Math.PI, TAU);
      g.stroke();
      // tentacles trailing below, waving
      g.lineWidth = Math.max(0.8, R * 0.03);
      for (let k = 0; k < 6; k++) {
        const x0 = x + (k / 5 - 0.5) * bw * 1.5;
        g.strokeStyle = `rgba(${col},${0.32 * al})`;
        g.beginPath();
        g.moveTo(x0, y);
        for (let j = 1; j <= 6; j++) {
          const yy = y + j * R * 0.42;
          g.lineTo(x0 + Math.sin(t * 2 + j * 0.8 + k) * R * 0.16 * j * 0.4, yy);
        }
        g.stroke();
      }
    }
    g.restore();
  }

  /** the sea floor: dark kelp swaying, coral fans, and pinpricks of living light on them */
  private reef(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    const v = f.ctx.view;
    g.save();
    // a dark floor
    const fl = g.createLinearGradient(0, v.h * 0.78, 0, v.h);
    fl.addColorStop(0, 'rgba(2,10,22,0)');
    fl.addColorStop(1, `rgba(1,6,16,${0.9 * a})`);
    g.fillStyle = fl;
    g.fillRect(0, v.h * 0.78, v.w, v.h * 0.22);
    // kelp: tall ribbons rising from the floor along the edges
    const n = 10;
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : 0;
      const x0 = side ? v.w * (0.78 + 0.22 * hash(i + 51)) : v.w * 0.22 * hash(i + 51);
      const H = v.h * (0.3 + 0.35 * hash(i + 61));
      g.strokeStyle = `rgba(4,26,36,${0.9 * a})`;
      g.lineWidth = v.unit * (0.012 + 0.01 * hash(i));
      g.beginPath();
      g.moveTo(x0, v.h + 4);
      const pts: Vec2[] = [];
      for (let j = 1; j <= 10; j++) {
        const u = j / 10;
        const p = { x: x0 + Math.sin(t * 0.7 + i + u * 3) * v.unit * 0.05 * u, y: v.h - H * u };
        pts.push(p);
        g.lineTo(p.x, p.y);
      }
      g.stroke();
      // light-dots along the frond
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let j = 2; j < pts.length; j += 2) {
        const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.6 - j * 0.6 + i));
        const r = v.unit * 0.012;
        g.globalAlpha = a * tw * 0.8;
        g.drawImage(glowSprite(i % 3 ? '#5fe8ff' : '#a98bff'), pts[j].x - r * 2, pts[j].y - r * 2, r * 4, r * 4);
      }
      g.restore();
    }
    // coral fans: little branching silhouettes with glowing tips
    for (let i = 0; i < 6; i++) {
      const cx = v.w * (0.05 + 0.9 * hash(i + 81));
      const H = v.unit * (0.08 + 0.08 * hash(i + 91));
      g.strokeStyle = `rgba(10,30,50,${0.95 * a})`;
      g.lineWidth = Math.max(1.5, v.unit * 0.005);
      const tips: Vec2[] = [];
      const branch = (x: number, y: number, ang: number, len: number, d: number) => {
        const x2 = x + Math.cos(ang) * len;
        const y2 = y + Math.sin(ang) * len;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x2, y2);
        g.stroke();
        if (d >= 3) {
          tips.push({ x: x2, y: y2 });
          return;
        }
        branch(x2, y2, ang - 0.45, len * 0.72, d + 1);
        branch(x2, y2, ang + 0.45, len * 0.72, d + 1);
      };
      branch(cx, v.h + 2, -Math.PI / 2, H * 0.45, 0);
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < tips.length; k++) {
        const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + k + i * 3);
        const r = v.unit * 0.01;
        g.globalAlpha = a * tw;
        g.drawImage(glowSprite(i % 2 ? '#ff7ad9' : '#7ffcff'), tips[k].x - r * 2, tips[k].y - r * 2, r * 4, r * 4);
      }
      g.restore();
    }
    g.restore();
  }

  private whirlpool(g: CanvasRenderingContext2D, f: AwakenFrame, a: number, t: number) {
    if (a <= 0.01) return;
    const v = f.ctx.view;
    const c = this.home(f);
    const R = v.unit * 0.42;
    g.save();
    g.translate(c.x, c.y);
    g.scale(1, 0.42);
    // the dark eye
    const eye = g.createRadialGradient(0, 0, 0, 0, 0, R);
    eye.addColorStop(0, `rgba(0,4,16,${0.85 * a})`);
    eye.addColorStop(0.45, `rgba(4,30,60,${0.5 * a})`);
    eye.addColorStop(1, 'rgba(4,30,60,0)');
    g.fillStyle = eye;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    // spiral arms of foam
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    const arms = 5;
    for (let k = 0; k < arms; k++) {
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const r = R * (0.08 + 0.92 * u);
        const ang = t * 2.2 + (k / arms) * TAU + u * 3.6;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = `rgba(170,235,255,${0.32 * a})`;
      g.lineWidth = v.unit * 0.012;
      g.stroke();
      g.strokeStyle = `rgba(240,252,255,${0.35 * a})`;
      g.lineWidth = v.unit * 0.0035;
      g.stroke();
    }
    g.restore();
    // a glow deep in the vortex: something is coming
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.55 * a * (0.8 + 0.2 * Math.sin(t * 5));
    const gr = R * 0.7;
    g.drawImage(glowSprite('#7fe0ff'), c.x - gr, c.y - gr * 0.5, gr * 2, gr);
    g.restore();
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase, pt, env } = f;
    const v = ctx.view;
    if ((phase === 'emerge' || phase === 'flight') && this.trail.length > 1) this.drawSerpent(g, f, phase === 'emerge' ? pt : this.emergeS + pt);
    // waves rolling along the bottom of the picture (low, translucent: never over the face)
    if (env > 0.01) {
      const rise = phase === 'surge' ? easeOutCubic(clamp(pt / this.surgeS)) : 1;
      this.waves(g, v.w, v.h, ctx.t / 1000, env * rise);
    }
  }

  private waves(g: CanvasRenderingContext2D, w: number, h: number, t: number, a: number) {
    const layers = [
      { y: 0.86, amp: 0.022, len: 0.0065, sp: 1.1, col: [40, 120, 190], al: 0.45 },
      { y: 0.91, amp: 0.018, len: 0.009, sp: -1.5, col: [30, 95, 170], al: 0.55 },
      { y: 0.955, amp: 0.014, len: 0.012, sp: 2.0, col: [20, 70, 140], al: 0.65 },
    ];
    g.save();
    for (const L of layers) {
      const base = h * (1 - (1 - L.y) * a);
      const pts: Vec2[] = [];
      for (let x = -20; x <= w + 20; x += 18) pts.push({ x, y: base + Math.sin(x * L.len + t * L.sp) * h * L.amp + Math.sin(x * L.len * 2.3 - t * L.sp * 1.3) * h * L.amp * 0.4 });
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) g.lineTo(p.x, p.y);
      g.lineTo(w + 20, h + 10);
      g.lineTo(-20, h + 10);
      g.closePath();
      const gr = g.createLinearGradient(0, base - h * 0.03, 0, h);
      gr.addColorStop(0, `rgba(${L.col.join(',')},${L.al * a})`);
      gr.addColorStop(1, `rgba(${L.col.map((c) => c * 0.4).join(',')},${(L.al + 0.2) * a})`);
      g.fillStyle = gr;
      g.fill();
      // foam on the crest
      g.strokeStyle = `rgba(225,248,255,${0.55 * a})`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) g.lineTo(p.x, p.y);
      g.stroke();
    }
    g.restore();
  }

  private drawSerpent(g: CanvasRenderingContext2D, f: AwakenFrame, e: number) {
    const v = f.ctx.view;
    const t = f.ctx.t / 1000;
    const grow = e < this.emergeS ? lerp(0.5, 1, easeOutCubic(e / this.emergeS)) : 1;
    const S = v.unit * grow;
    const L = S * 1.25;
    const N = 36;
    const spine = spineFromTrail(this.trail, N, L / N, { x: 0, y: 1 });
    this.gl ??= new DragonLink(waterGuardian() === 'egg' ? 'sapphire' : 'tide');
    if (this.gl.ready) {
      const br = this.breath(e);
      const out = clamp((this.emergeS + this.flightS - e) / 0.6);
      this.gl.update({
        spine: spineFromTrail(this.trail, 30, (S * 1.15) / 30, { x: 0, y: 1 }),
        S: S * 0.75,
        flap: 0,
        breath: br,
        jaw: br > 0.1 ? 0.8 + 0.08 * Math.sin(t * 11) : 0.15 + 0.08 * Math.sin(t * 2.5),
        t,
        dt: f.ctx.dt,
        alpha: clamp(e / 0.3) * out,
        aim: br > 0 ? this.target : null,
      });
      if (br > 0) {
        // spray hanging in the air where it hits
        const T = this.target;
        const r = v.unit * (0.3 + 0.05 * Math.sin(t * 17));
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.45 * br;
        g.drawImage(glowSprite('#cfefff'), T.x - r, T.y - r, r * 2, r * 2);
        g.restore();
      }
      return;
    }
    // slim, ribbon-like: widest just behind the head, tapering into a long tail
    const width = (u: number) => S * (u < 0.06 ? 0.028 + u * 0.25 : 0.043 * (1 - Math.pow((u - 0.06) / 0.94, 1.4)) + 0.003);
    // pectoral fins (the far one behind the body)
    this.fin(g, spine, Math.round(N * 0.16), S, t, true);
    const body = drawSerpentBody(g, spine, {
      width,
      back: '#1f6fa8',
      backDark: '#123f78',
      belly: '#9fe6f0',
      scale: 'rgba(160,230,255,0.28)',
      highlight: 'rgba(200,250,255,0.7)',
    });
    if (!body) return;
    const { normals, top } = body;
    // a translucent dorsal fin flowing along the back
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fin = new Path2D();
    const from = 3;
    const to = Math.round(N * 0.8);
    fin.moveTo(top[from].x, top[from].y);
    for (let i = from; i <= to; i++) {
      const u = (i - from) / (to - from);
      const hgt = S * 0.05 * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(t * 6 - i * 0.6));
      fin.lineTo(top[i].x + normals[i].x * hgt, top[i].y + normals[i].y * hgt);
    }
    for (let i = to; i >= from; i--) fin.lineTo(top[i].x, top[i].y);
    fin.closePath();
    g.fillStyle = 'rgba(110,210,255,0.28)';
    g.fill(fin);
    g.strokeStyle = 'rgba(200,245,255,0.5)';
    g.lineWidth = 1;
    g.stroke(fin);
    // constellations glittering along her back
    for (let i = 2; i < N - 3; i++) {
      if (hash(i) < 0.45) continue;
      const p = spine[i];
      const tw = 0.6 + 0.4 * Math.sin(t * 4 + i * 1.9);
      const s = S * 0.018 * (1 - (i / N) * 0.6) * tw;
      g.drawImage(starSprite(hash(i + 2) < 0.5 ? '#fff4c0' : '#ffffff'), p.x + normals[i].x * width(i / (N - 1)) * 0.35 - s / 2, p.y + normals[i].y * width(i / (N - 1)) * 0.35 - s / 2, s, s);
    }
    // a soft glow around the whole body
    g.globalAlpha = 0.1;
    for (let i = 0; i < N; i += 4) {
      const r = S * 0.12 * (1 - i / N);
      g.drawImage(glowSprite('#5fd0ff'), spine[i].x - r, spine[i].y - r, r * 2, r * 2);
    }
    g.restore();
    // tail fin
    this.tailFin(g, spine, S, t);
    this.fin(g, spine, Math.round(N * 0.16), S, t, false);
    this.head(g, spine, S, t);
  }

  private fin(g: CanvasRenderingContext2D, spine: Vec2[], i: number, S: number, t: number, far: boolean) {
    const p = spine[i];
    const q = spine[i - 1];
    const dir = Math.atan2(q.y - p.y, q.x - p.x); // toward the head
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    const sweep = Math.sin(t * 5 + (far ? 0.6 : 0)) * 0.35;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(dir);
    g.scale(1, facing);
    g.rotate(2.4 + sweep + (far ? -0.25 : 0));
    const l = S * (far ? 0.09 : 0.11);
    const gr = g.createLinearGradient(0, 0, l, 0);
    gr.addColorStop(0, far ? 'rgba(60,150,210,0.7)' : 'rgba(110,210,250,0.75)');
    gr.addColorStop(1, 'rgba(200,245,255,0.2)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.5, -l * 0.45, l, -l * 0.15);
    g.quadraticCurveTo(l * 0.8, l * 0.05, l * 0.95, l * 0.25);
    g.quadraticCurveTo(l * 0.5, l * 0.2, 0, l * 0.08);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(220,250,255,0.5)';
    g.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(l * 0.95, -l * 0.15 + k * l * 0.13);
      g.stroke();
    }
    g.restore();
  }

  private tailFin(g: CanvasRenderingContext2D, spine: Vec2[], S: number, t: number) {
    const n = spine.length;
    const p = spine[n - 1];
    const q = spine[n - 3];
    const dir = Math.atan2(p.y - q.y, p.x - q.x);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(dir);
    const l = S * 0.09;
    const flick = Math.sin(t * 4) * l * 0.2;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(110,210,255,0.45)';
    g.beginPath();
    g.moveTo(-l * 0.1, 0);
    g.quadraticCurveTo(l * 0.6, -l * 0.2 + flick, l, -l * 0.55 + flick);
    g.quadraticCurveTo(l * 0.7, flick * 0.5, l, l * 0.55 + flick);
    g.quadraticCurveTo(l * 0.6, l * 0.2 + flick, -l * 0.1, 0);
    g.fill();
    g.restore();
  }

  private head(g: CanvasRenderingContext2D, spine: Vec2[], S: number, t: number) {
    const p = spine[0];
    const q = spine[2];
    const dir = Math.atan2(p.y - q.y, p.x - q.x);
    const facing = Math.cos(dir) >= 0 ? 1 : -1;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(dir);
    g.scale(1, facing);
    const s = S * 0.088;
    // long flowing whiskers (barbels), drifting
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(230,250,255,0.85)';
    g.lineWidth = Math.max(1, s * 0.05);
    for (const [y0, side] of [
      [0.05, 1],
      [0.15, -1],
    ] as const) {
      g.beginPath();
      g.moveTo(s * 1.05, s * y0);
      let x = s * 1.05;
      let y = s * y0;
      for (let i = 1; i <= 8; i++) {
        const nx = x - s * 0.45;
        const ny = y + side * s * 0.12 + Math.sin(t * 3 + i * 0.8 + side) * s * 0.18;
        g.quadraticCurveTo(x - s * 0.2, y + side * s * 0.2, nx, ny);
        x = nx;
        y = ny;
      }
      g.stroke();
    }
    // a frilled crest down the neck
    g.fillStyle = 'rgba(120,220,255,0.6)';
    g.beginPath();
    g.moveTo(s * 0.2, -s * 0.32);
    for (let i = 0; i < 5; i++) {
      g.quadraticCurveTo(-s * (0.15 + i * 0.35), -s * (0.95 - i * 0.1) + Math.sin(t * 5 + i) * s * 0.06, -s * (0.35 + i * 0.35), -s * 0.3);
    }
    g.lineTo(-s * 1.8, -s * 0.15);
    g.lineTo(s * 0.2, -s * 0.15);
    g.closePath();
    g.fill();
    // head: rounded, a little like a sea dragon
    const hg = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
    hg.addColorStop(0, '#2c86c2');
    hg.addColorStop(0.6, '#1b5f97');
    hg.addColorStop(1, '#8fdce8');
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(-s * 0.5, -s * 0.36);
    g.quadraticCurveTo(s * 0.2, -s * 0.62, s * 0.85, -s * 0.28);
    g.quadraticCurveTo(s * 1.28, -s * 0.1, s * 1.2, s * 0.08);
    g.quadraticCurveTo(s * 0.8, s * 0.32, s * 0.1, s * 0.34);
    g.lineTo(-s * 0.5, s * 0.34);
    g.closePath();
    g.fill();
    // a small horn-like fin on the brow
    g.fillStyle = '#bfeeff';
    g.beginPath();
    g.moveTo(s * 0.35, -s * 0.42);
    g.quadraticCurveTo(-s * 0.1, -s * 0.95, -s * 0.45, -s * 0.85);
    g.quadraticCurveTo(-s * 0.05, -s * 0.6, s * 0.05, -s * 0.38);
    g.fill();
    // stars on the brow, the celestial mark
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const sz = s * (0.16 + 0.06 * Math.sin(t * 4 + i * 2));
      g.drawImage(starSprite('#fff4c0'), s * (0.1 - i * 0.22) - sz / 2, -s * (0.3 - i * 0.02) - sz / 2, sz, sz);
    }
    // the eye: big, gentle, glowing gold
    g.drawImage(glowSprite('#ffe08a'), s * 0.22, -s * 0.33, s * 0.5, s * 0.36);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#fff1b8';
    g.beginPath();
    g.ellipse(s * 0.47, -s * 0.15, s * 0.12, s * 0.09, -0.15, 0, TAU);
    g.fill();
    g.fillStyle = '#16324f';
    g.beginPath();
    g.ellipse(s * 0.5, -s * 0.15, s * 0.045, s * 0.07, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(s * 0.53, -s * 0.18, s * 0.022, 0, TAU);
    g.fill();
    // a soft smile along the mouth
    g.strokeStyle = '#0f3a62';
    g.lineWidth = Math.max(1, s * 0.04);
    g.beginPath();
    g.moveTo(s * 1.15, s * 0.1);
    g.quadraticCurveTo(s * 0.8, s * 0.2, s * 0.5, s * 0.12);
    g.stroke();
    g.restore();
  }
}
