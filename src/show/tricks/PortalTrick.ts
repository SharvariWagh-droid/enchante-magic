import { VecFilter, clamp, lerp, pick, rand } from '../../core/math';
import { drawMagicCircle, radialGlow } from '../../effects/draw';
import { glowSprite, starSprite } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Star {
  u: number;
  a: number;
  arm: number;
  size: number;
  color: string;
}

/** MAGIC PORTAL — palms together, then pull apart: a galaxy portal opens. */
export class PortalTrick implements Trick {
  readonly id = 'portal' as const;
  private stars: Star[] = [];
  private center = new VecFilter(1.5, 0.01);
  private pos = { x: 0, y: 0 };
  private r = 0;
  private announced = false;

  constructor() {
    const cols = ['#ffffff', '#c8a8ff', '#ffb3d1', '#9ad7ff', '#f3c969'];
    for (let i = 0; i < 650; i++) {
      const u = Math.pow(Math.random(), 0.7);
      this.stars.push({ u, a: rand(-0.35, 0.35) * (1 - u * 0.5), arm: i % 3, size: rand(0.6, 2.4) * (1.2 - u * 0.5), color: pick(cols) });
    }
  }

  enter() {}
  exit(ctx: FrameContext) {
    ctx.gestures.portal.reset();
  }
  reset() {
    this.r = 0;
  }

  update(ctx: FrameContext, active: boolean) {
    const st = ctx.gestures.portalState;
    let target = 0;
    if (active && (st.phase === 'opening' || st.phase === 'open')) {
      const c = this.center.filter(ctx.map(st.center), ctx.t);
      this.pos = c;
      target = ctx.view.len(st.radius);
      if (st.phase === 'open' && !this.announced) {
        this.announced = true;
        ctx.sfx('portal');
      }
    } else if (active && st.phase === 'armed') {
      this.pos = this.center.filter(ctx.map(st.center), ctx.t);
      target = ctx.view.unit * 0.02;
      this.announced = false;
    } else {
      this.announced = false;
    }
    this.r = lerp(this.r, target, clamp(ctx.dt * (target > this.r ? 8 : 4)));
    if (this.r > 20 && Math.random() < 0.9 * ctx.intensity) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({
        sprite: Math.random() < 0.5 ? starSprite(pick(['#f3c969', '#c8a8ff'])) : glowSprite('#8b5cf6'),
        x: this.pos.x + Math.cos(a) * this.r,
        y: this.pos.y + Math.sin(a) * this.r,
        vx: -Math.sin(a) * 120 + Math.cos(a) * 30,
        vy: Math.cos(a) * 120 + Math.sin(a) * 30,
        size: rand(4, 10),
        max: rand(0.4, 0.9),
        drag: 1.5,
      });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const r = this.r;
    if (r < 3) return;
    const { x, y } = this.pos;
    const time = ctx.t / 1000;
    radialGlow(g, x, y, r * 1.9, '#8b5cf6', 0.55);
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.clip();
    const bg = g.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, '#fff2fb');
    bg.addColorStop(0.08, '#c58bff');
    bg.addColorStop(0.35, '#3a1a7a');
    bg.addColorStop(0.75, '#140a36');
    bg.addColorStop(1, '#05030f');
    g.fillStyle = bg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'lighter';
    // nebula clouds
    for (let i = 0; i < 5; i++) {
      const a = time * 0.4 + i * 1.3;
      const s = r * (0.7 + 0.2 * Math.sin(i));
      g.globalAlpha = 0.25;
      g.drawImage(glowSprite(['#ff6fa8', '#8b5cf6', '#4fb3ff', '#c8a8ff', '#f3c969'][i]), x + Math.cos(a) * r * 0.35 - s / 2, y + Math.sin(a) * r * 0.35 - s / 2, s, s);
    }
    g.globalAlpha = 1;
    // spiral galaxy, inner parts rotate faster
    const scale = r / 160;
    const count = Math.round(this.stars.length * Math.max(ctx.intensity, 0.4));
    for (let i = 0; i < count; i++) {
      const s = this.stars[i];
      const ang = s.arm * ((Math.PI * 2) / 3) + s.u * 4.2 + s.a + time * (0.5 + (1 - s.u) * 1.4);
      const rr = s.u * r * 0.95;
      g.fillStyle = s.color;
      g.globalAlpha = 0.5 + 0.5 * Math.sin(time * 3 + i);
      const sz = s.size * Math.max(scale, 0.6);
      g.fillRect(x + Math.cos(ang) * rr - sz / 2, y + Math.sin(ang) * rr * 0.85 - sz / 2, sz, sz);
    }
    g.globalAlpha = 1;
    g.restore();
    // rim
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(243,201,105,0.9)';
    g.shadowColor = '#c8a8ff';
    g.shadowBlur = r * 0.15;
    g.lineWidth = Math.max(2, r * 0.025);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    drawMagicCircle(g, x, y, r * 1.22, time, 0.55, '#f3c969', '#c8a8ff');
  }

  status(ctx: FrameContext): TrickStatus {
    const st = ctx.gestures.portalState;
    switch (st.phase) {
      case 'armed':
        return { text: 'Now slowly pull your hands apart…', progress: 0, step: 2 };
      case 'opening':
        return { text: 'The portal is opening…', progress: st.openness, step: 3 };
      case 'open':
        return { text: 'The portal is open ✦ bring your palms together to close it', progress: null, step: 3, done: true };
      default:
        if (!ctx.hands.left || !ctx.hands.right) return { text: 'Show both hands to the camera', progress: null, step: 0 };
        return { text: 'Bring both open palms close together and hold', progress: null, step: 1 };
    }
  }
}
