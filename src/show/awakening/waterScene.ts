/**
 * WATER — the Ocean Awakening. Wave your casting hand side to side like the
 * sea: the room sinks under a moonlit ocean, shafts of light sway down from
 * the surface, a whirlpool opens behind you and the water rises in waves…
 * and THALASSA, the celestial sea serpent, spirals up out of the vortex and
 * swims a full circle around you, stars glittering along her back.
 */
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { glowSprite, ringSprite, starSprite } from '../../effects/sprites';
import { waveCount, type PalmTrail } from './motion';
import { drawSerpentBody, spineFromTrail } from './serpent';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
const hash = (i: number) => {
  const x = Math.sin(i * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

export class WaterScene implements AwakenScene {
  readonly element = 'water' as const;
  readonly title = 'THALASSA';
  readonly subtitle = 'The Celestial Sea Serpent · awakened';
  readonly color = '#7fe0ff';
  readonly surgeS = 3.6;
  readonly needsCut = false;
  readonly emergeS = 2.4;
  readonly flightS = 8;
  readonly hint = 'Secret level: wave your casting hand side to side, like the sea!';

  private trail: Vec2[] = [];
  private splashed = false;

  reset() {
    this.trail = [];
    this.splashed = false;
  }

  /** four sweeps (two full waves) wake the sea */
  progress(trail: PalmTrail, f: AwakenFrame) {
    return clamp(waveCount(trail.samples, f.ctx.view.unit) / 4);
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
    sea.addColorStop(0, `rgba(10,70,110,${0.9 * a})`);
    sea.addColorStop(0.45, `rgba(6,40,78,${0.93 * a})`);
    sea.addColorStop(1, `rgba(3,14,38,${0.96 * a})`);
    g.fillStyle = sea;
    g.fillRect(0, 0, v.w, v.h);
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
    // ---- the whirlpool behind the user (grows in the surge, closes once she is out)
    const open = phase === 'surge' ? easeOutCubic(clamp(pt / (this.surgeS * 0.7))) : phase === 'emerge' ? 1 - clamp(pt / this.emergeS) * 0.7 : 0.3;
    if (phase === 'surge' || phase === 'emerge' || phase === 'flight') this.whirlpool(g, f, open * a, t);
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
