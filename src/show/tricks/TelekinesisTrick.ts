import { AngleFilter, angleDiff, clamp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { glowSprite, starSprite } from '../../effects/sprites';
import type { HandSide } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Crystal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  grabbedBy: HandSide | null;
  rotOffset: number;
  lastActive: number;
}

/**
 * TELEKINESIS — pinch near the floating crystal to grab it, move and turn
 * your wrist to carry and rotate it, release while moving to throw it.
 */
export class TelekinesisTrick implements Trick {
  readonly id = 'telekinesis' as const;
  private c: Crystal | null = null;
  private hist: { x: number; y: number; t: number }[] = [];
  private rotF = new AngleFilter(2, 0.3);
  private hover = 0;
  private throws = 0;

  enter(ctx: FrameContext) {
    if (!this.c) this.c = { x: ctx.view.w * 0.5, y: ctx.view.h * 0.42, vx: 0, vy: 0, rot: 0, vrot: 0.4, grabbedBy: null, rotOffset: 0, lastActive: ctx.t };
  }
  exit() {
    if (this.c) this.c.grabbedBy = null;
  }
  reset() {
    this.c = null;
  }

  private radius(ctx: FrameContext) {
    return ctx.view.unit * 0.065;
  }

  update(ctx: FrameContext, active: boolean) {
    if (!active) return;
    if (!this.c) this.enter(ctx);
    const c = this.c!;
    const { t, dt } = ctx;
    const R = this.radius(ctx);
    const W = ctx.view.w;
    const H = ctx.view.h;

    for (const e of ctx.events) {
      if (e.type !== 'pinch') continue;
      const p = ctx.map(e.point);
      const h = ctx.hands[e.side];
      if (e.phase === 'start' && !c.grabbedBy && h) {
        const reach = R * 1.6 + ctx.view.len(h.size) * 0.6;
        if (Math.hypot(p.x - c.x, p.y - c.y) < reach) {
          c.grabbedBy = e.side;
          c.rotOffset = c.rot - h.angle;
          this.rotF.reset();
          this.hist = [];
          ctx.sfx('grab');
        }
      } else if (e.phase === 'end' && c.grabbedBy === e.side) {
        c.grabbedBy = null;
        const now = this.hist[this.hist.length - 1];
        const old = this.hist.find((q) => now && now.t - q.t <= 120) ?? now;
        if (now && old && now.t > old.t) {
          const k = 1000 / (now.t - old.t);
          c.vx = clamp((now.x - old.x) * k, -2600, 2600);
          c.vy = clamp((now.y - old.y) * k, -2600, 2600);
        }
        if (Math.hypot(c.vx, c.vy) > 250) {
          ctx.sfx('throw');
          this.throws++;
        }
        c.vrot = c.vx / 200;
        c.lastActive = t;
      }
    }

    if (c.grabbedBy) {
      const h = ctx.hands[c.grabbedBy];
      const pt = ctx.gestures.pinch[c.grabbedBy].point;
      if (!h || !pt) {
        c.grabbedBy = null;
      } else {
        const p = ctx.map(pt);
        c.x += (p.x - c.x) * clamp(dt * 18);
        c.y += (p.y - c.y) * clamp(dt * 18);
        const target = this.rotF.filter(h.angle + c.rotOffset, t);
        c.rot += angleDiff(target, c.rot) * clamp(dt * 14);
        c.vx = c.vy = 0;
        this.hist.push({ x: c.x, y: c.y, t });
        this.hist = this.hist.filter((q) => t - q.t < 250);
        c.lastActive = t;
      }
    } else {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vx *= 1 - clamp(dt * 0.7);
      c.vy *= 1 - clamp(dt * 0.7);
      c.rot += c.vrot * dt;
      c.vrot *= 1 - clamp(dt * 0.8);
      // bounce off the stage edges
      if (c.x < R) {
        c.x = R;
        c.vx = Math.abs(c.vx) * 0.75;
      }
      if (c.x > W - R) {
        c.x = W - R;
        c.vx = -Math.abs(c.vx) * 0.75;
      }
      if (c.y < R) {
        c.y = R;
        c.vy = Math.abs(c.vy) * 0.75;
      }
      if (c.y > H - R) {
        c.y = H - R;
        c.vy = -Math.abs(c.vy) * 0.75;
      }
      // drift home when idle
      if (t - c.lastActive > 3500 && Math.hypot(c.vx, c.vy) < 60) {
        c.vx += (W * 0.5 - c.x) * dt * 0.8;
        c.vy += (H * 0.42 + Math.sin(t / 700) * R * 0.3 - c.y) * dt * 0.8;
        c.vrot += (0.4 - c.vrot) * dt;
      }
      const sp = Math.hypot(c.vx, c.vy);
      if (sp > 200) {
        for (let i = 0; i < Math.min(sp / 150, 6) * ctx.intensity; i++)
          ctx.particles.spawn({ sprite: Math.random() < 0.5 ? starSprite(pick(['#c8a8ff', '#f3c969', '#ffb3d1'])) : glowSprite('#8b5cf6'), x: c.x + rand(-R * 0.4, R * 0.4), y: c.y + rand(-R * 0.4, R * 0.4), vx: -c.vx * 0.1 + rand(-30, 30), vy: -c.vy * 0.1 + rand(-30, 30), size: rand(5, 14), max: rand(0.5, 1), drag: 2 });
      }
    }
    // hover highlight when a hand is near
    let near = 0;
    for (const side of ['left', 'right'] as HandSide[]) {
      const pt = ctx.gestures.pinch[side].point;
      const h = ctx.hands[side];
      if (!pt || !h || h.stale) continue;
      const p = ctx.map(pt);
      const reach = R * 1.6 + ctx.view.len(h.size) * 0.6;
      near = Math.max(near, 1 - clamp(Math.hypot(p.x - c.x, p.y - c.y) / (reach * 1.8)));
    }
    this.hover += (near - this.hover) * clamp(dt * 8);
    if (Math.random() < 0.3 * ctx.intensity) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: starSprite('#f7e7c4'), x: c.x + Math.cos(a) * R * 1.3, y: c.y + Math.sin(a) * R * 1.3, vx: -Math.sin(a) * 30, vy: Math.cos(a) * 30, size: rand(3, 7), max: 0.8 });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    const c = this.c;
    if (!c || !active) return;
    const R = this.radius(ctx);
    const time = ctx.t / 1000;
    const bob = c.grabbedBy ? 0 : Math.sin(time * 1.6) * R * 0.08;
    const x = c.x;
    const y = c.y + bob;
    radialGlow(g, x, y, R * (2.6 + this.hover), c.grabbedBy ? '#f3c969' : '#8b5cf6', 0.55 + this.hover * 0.3);
    if (this.hover > 0.05 || c.grabbedBy) {
      g.save();
      g.strokeStyle = `rgba(243,201,105,${0.4 + this.hover * 0.5})`;
      g.lineWidth = 2;
      g.setLineDash([6, 8]);
      g.lineDashOffset = -time * 30;
      g.beginPath();
      g.arc(x, y, R * 1.7, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    // faceted gem (hexagonal bipyramid seen from the side)
    g.save();
    g.translate(x, y);
    g.rotate(c.rot);
    const spin = time * 1.3;
    const facets = 6;
    const ring: Vec2[] = [];
    for (let i = 0; i < facets; i++) {
      const a = (i / facets) * Math.PI * 2 + spin;
      ring.push({ x: Math.cos(a) * R * 0.62, y: Math.sin(a) * R * 0.18 });
    }
    const top = { x: 0, y: -R * 1.05 };
    const bot = { x: 0, y: R * 0.95 };
    const faces: { pts: Vec2[]; z: number; shade: number }[] = [];
    for (let i = 0; i < facets; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % facets];
      const z = (Math.sin((i / facets) * Math.PI * 2 + spin) + Math.sin(((i + 1) / facets) * Math.PI * 2 + spin)) / 2;
      const sh = 0.55 + 0.45 * Math.cos((i / facets) * Math.PI * 2 + spin - 0.6);
      faces.push({ pts: [top, a, b], z, shade: sh });
      faces.push({ pts: [bot, a, b], z, shade: sh * 0.75 });
    }
    faces.sort((p, q) => p.z - q.z);
    for (const f of faces) {
      if (f.z < -0.05) continue;
      const gr = g.createLinearGradient(f.pts[0].x, f.pts[0].y, f.pts[1].x, f.pts[1].y);
      const l = Math.round(150 + 100 * f.shade);
      gr.addColorStop(0, `rgba(${l},${Math.round(l * 0.75)},255,0.92)`);
      gr.addColorStop(1, `rgba(${Math.round(l * 0.85)},${Math.round(l * 0.55)},${Math.round(200 + 55 * f.shade)},0.85)`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(f.pts[0].x, f.pts[0].y);
      g.lineTo(f.pts[1].x, f.pts[1].y);
      g.lineTo(f.pts[2].x, f.pts[2].y);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(255,240,255,0.55)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();
    radialGlow(g, x, y, R * 0.6, '#ffffff', 0.5);
  }

  status(ctx: FrameContext): TrickStatus {
    if (this.c?.grabbedBy) return { text: 'Got it! Move and twist your wrist — release while moving to throw', progress: null, step: 2 };
    if (this.throws) return { text: `Thrown ✦ (${this.throws}) — grab it again!`, progress: null, step: 3, done: true };
    if (!ctx.hands.left && !ctx.hands.right) return { text: 'Show a hand to the camera', progress: null, step: 0 };
    return { text: this.hover > 0.4 ? 'Close enough — pinch to grab!' : 'Move your hand to the floating crystal', progress: this.hover, step: this.hover > 0.4 ? 1 : 0 };
  }
}
