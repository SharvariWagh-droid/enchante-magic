import { AngleFilter, VecFilter, clamp, easeOutBack, easeOutCubic, rand, type Vec2 } from '../../core/math';
import { drawMagicCircle, drawTrail, radialGlow } from '../../effects/draw';
import { glowSprite, starSprite } from '../../effects/sprites';
import { LM } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Burst {
  center: Vec2;
  radius: number;
  t0: number;
}

/**
 * MAGIC WAND — draw a circle with the wand hand's index finger; an ornate
 * golden wand materialises in that hand and follows it.
 */
export class WandTrick implements Trick {
  readonly id = 'wand' as const;
  private pointerTrail: { x: number; y: number; t: number }[] = [];
  private bursts: Burst[] = [];
  private wand: { appearAt: number; dismissAt: number | null } | null = null;
  private grip = new VecFilter(1.6, 0.01);
  private angle = new AngleFilter(1.4, 0.4);
  private pose: { grip: Vec2; angle: number; len: number; visible: number } | null = null;
  private tipTrail: { x: number; y: number; t: number }[] = [];
  private lastTip: Vec2 | null = null;

  get hasWand() {
    return !!this.wand && this.wand.dismissAt === null;
  }

  enter() {
    this.pointerTrail = [];
  }
  exit() {
    this.pointerTrail = [];
  }
  reset() {
    this.wand = null;
    this.bursts = [];
    this.pointerTrail = [];
    this.tipTrail = [];
    this.pose = null;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    if (active) {
      for (const e of ctx.events) {
        if (e.type === 'circle') {
          const c = ctx.map(e.center);
          const r = ctx.view.len(e.radius);
          this.bursts.push({ center: c, radius: r, t0: t });
          ctx.sfx('summon');
          const n = Math.round(70 * ctx.intensity);
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2;
            const sp = rand(60, 220);
            ctx.particles.spawn({
              sprite: i % 2 ? starSprite('#f3c969') : glowSprite('#c8a8ff'),
              x: c.x + Math.cos(a) * r,
              y: c.y + Math.sin(a) * r,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              size: rand(8, 22),
              max: rand(0.8, 1.6),
              drag: 1.8,
              vrot: rand(-3, 3),
            });
          }
          if (!this.hasWand) this.wand = { appearAt: t + 350, dismissAt: null };
          this.pointerTrail = [];
        } else if (e.type === 'dismiss' && this.hasWand) {
          this.wand!.dismissAt = t;
          ctx.sfx('whoosh');
          this.shatter(ctx);
        }
      }
      // fingertip trail while pointing
      const p = ctx.gestures.pointer;
      if (p) {
        const s = ctx.map(p);
        this.pointerTrail.push({ x: s.x, y: s.y, t });
      }
    }
    this.pointerTrail = this.pointerTrail.filter((q) => t - q.t < 1400);
    this.bursts = this.bursts.filter((b) => t - b.t0 < 1600);

    // wand follows the hand
    if (this.wand) {
      if (this.wand.dismissAt !== null && t - this.wand.dismissAt > 600) {
        this.wand = null;
        this.pose = null;
        this.grip.reset();
        this.angle.reset();
        return;
      }
      const h = ctx.hands[ctx.settings.wandHand];
      if (h) {
        const lm = h.lm;
        const gripV = { x: (lm[LM.INDEX_MCP].x + lm[LM.THUMB_MCP].x) / 2, y: (lm[LM.INDEX_MCP].y + lm[LM.THUMB_MCP].y) / 2 };
        const indexDir = { x: lm[LM.INDEX_TIP].x - lm[LM.INDEX_MCP].x, y: lm[LM.INDEX_TIP].y - lm[LM.INDEX_MCP].y };
        const handDir = { x: lm[LM.INDEX_MCP].x - lm[LM.WRIST].x, y: lm[LM.INDEX_MCP].y - lm[LM.WRIST].y };
        const dir = h.features.extended[1] ? indexDir : handDir;
        const g = this.grip.filter(ctx.map(gripV), t);
        const a = this.angle.filter(Math.atan2(dir.y, dir.x), t);
        const vis = this.pose ? Math.min(this.pose.visible + ctx.dt * 4, 1) : 0;
        this.pose = { grip: g, angle: a, len: ctx.view.len(h.size) * 2.7, visible: h.stale ? Math.max(vis - ctx.dt * 6, 0.3) : vis };
      } else if (this.pose) {
        this.pose.visible = Math.max(this.pose.visible - ctx.dt * 2, 0);
      }
      // sparkles from the tip
      if (this.pose && this.pose.visible > 0.2 && t > this.wand.appearAt) {
        const tip = this.tip();
        const speed = this.lastTip ? Math.hypot(tip.x - this.lastTip.x, tip.y - this.lastTip.y) / Math.max(ctx.dt, 1e-3) : 0;
        this.lastTip = tip;
        this.tipTrail.push({ x: tip.x, y: tip.y, t });
        const rate = (2 + Math.min(speed / 60, 14)) * ctx.intensity;
        for (let i = 0; i < rate; i++) {
          if (Math.random() > 0.6 + 0.4 * Math.min(rate, 1)) continue;
          ctx.particles.spawn({
            sprite: Math.random() < 0.5 ? starSprite(Math.random() < 0.5 ? '#f3c969' : '#ffd6e8') : glowSprite('#f3c969'),
            x: tip.x + rand(-4, 4),
            y: tip.y + rand(-4, 4),
            vx: rand(-40, 40),
            vy: rand(-30, 50),
            gravity: 40,
            size: rand(5, 14),
            max: rand(0.6, 1.4),
            drag: 1.2,
            vrot: rand(-4, 4),
            twinkle: 14,
          });
        }
      }
    }
    this.tipTrail = this.tipTrail.filter((q) => t - q.t < 380);
  }

  private tip(): Vec2 {
    const p = this.pose!;
    const bob = Math.sin(performance.now() / 500) * p.len * 0.015;
    return { x: p.grip.x + Math.cos(p.angle) * p.len * 0.78 + Math.cos(p.angle + Math.PI / 2) * bob, y: p.grip.y + Math.sin(p.angle) * p.len * 0.78 + Math.sin(p.angle + Math.PI / 2) * bob };
  }

  private shatter(ctx: FrameContext) {
    if (!this.pose) return;
    const p = this.pose;
    for (let i = 0; i < 50 * ctx.intensity; i++) {
      const k = rand(-0.2, 0.78);
      ctx.particles.spawn({
        sprite: starSprite('#f3c969'),
        x: p.grip.x + Math.cos(p.angle) * p.len * k,
        y: p.grip.y + Math.sin(p.angle) * p.len * k,
        vx: rand(-120, 120),
        vy: rand(-160, 40),
        gravity: 120,
        size: rand(6, 14),
        max: rand(0.8, 1.5),
      });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    const { t } = ctx;
    const time = t / 1000;
    // circle being drawn
    if (this.pointerTrail.length > 1) {
      drawTrail(
        g,
        this.pointerTrail.map((q) => ({ x: q.x, y: q.y, a: 1 - (t - q.t) / 1400 })),
        10,
        '#c8a8ff',
      );
      const last = this.pointerTrail[this.pointerTrail.length - 1];
      radialGlow(g, last.x, last.y, 26, '#f3c969', 0.7);
    }
    for (const b of this.bursts) {
      const k = (t - b.t0) / 1600;
      drawMagicCircle(g, b.center.x, b.center.y, b.radius * (0.9 + easeOutCubic(k) * 0.9), time * 2, (1 - k) * 0.95);
      radialGlow(g, b.center.x, b.center.y, b.radius * 2.2 * (0.5 + k), '#f3c969', (1 - k) * 0.5);
    }
    if (this.wand && this.pose && this.pose.visible > 0.01) {
      const appear = clamp((t - this.wand.appearAt) / 900);
      if (appear <= 0) return;
      const dis = this.wand.dismissAt !== null ? 1 - clamp((t - this.wand.dismissAt) / 400) : 1;
      if (this.tipTrail.length > 2) drawTrail(g, this.tipTrail.map((q) => ({ x: q.x, y: q.y, a: 1 - (t - q.t) / 380 })), 9, '#f3c969');
      drawWand(g, this.pose.grip, this.pose.angle, this.pose.len, easeOutBack(appear), this.pose.visible * dis, time);
    }
  }

  status(ctx: FrameContext): TrickStatus {
    const h = ctx.hands[ctx.settings.wandHand];
    if (this.hasWand) return { text: 'Your wand is summoned ✦ wave it around! (hold a fist 1s to put it away)', progress: null, step: 3, done: true };
    if (!h) return { text: `Show your ${ctx.settings.wandHand} hand to the camera`, progress: null, step: 0 };
    if (!ctx.gestures.pointer) return { text: 'Point with only your index finger', progress: null, step: 1 };
    return { text: 'Draw a circle in the air…', progress: ctx.gestures.holdProgress, step: 2 };
  }
}

/** Ornate golden wand: handle with gem pommel, spiral filigree, glowing star tip. */
export function drawWand(g: CanvasRenderingContext2D, grip: Vec2, angle: number, len: number, reveal: number, alpha: number, time: number) {
  const L = len;
  const butt = -0.22 * L;
  const tipX = 0.78 * L * Math.min(reveal, 1.05);
  g.save();
  g.globalAlpha = alpha;
  g.translate(grip.x, grip.y);
  g.rotate(angle);
  g.translate(0, Math.sin(time * 2) * L * 0.012);

  // shaft (ivory with violet sheen), cylindrical shading
  const shaft = new Path2D();
  const w0 = L * 0.032;
  const w1 = L * 0.013;
  shaft.moveTo(0, -w0);
  shaft.lineTo(tipX, -w1);
  shaft.lineTo(tipX, w1);
  shaft.lineTo(0, w0);
  shaft.closePath();
  const sg = g.createLinearGradient(0, -w0, 0, w0);
  sg.addColorStop(0, '#fff6e2');
  sg.addColorStop(0.35, '#e9d6ff');
  sg.addColorStop(0.7, '#9b7bd4');
  sg.addColorStop(1, '#4b2d7f');
  g.fillStyle = sg;
  g.fill(shaft);
  // gold spiral filigree
  g.save();
  g.clip(shaft);
  g.strokeStyle = 'rgba(243,201,105,0.95)';
  g.lineWidth = Math.max(1, L * 0.006);
  g.beginPath();
  for (let x = 0; x < tipX; x += L * 0.06) {
    g.moveTo(x, -w0);
    g.quadraticCurveTo(x + L * 0.03, 0, x + L * 0.06, w0);
  }
  g.stroke();
  g.restore();

  // handle
  const hg = g.createLinearGradient(0, -L * 0.05, 0, L * 0.05);
  hg.addColorStop(0, '#fff1c4');
  hg.addColorStop(0.4, '#f3c969');
  hg.addColorStop(1, '#8a5a12');
  g.fillStyle = hg;
  g.beginPath();
  g.moveTo(butt, -L * 0.03);
  g.quadraticCurveTo(butt * 0.5, -L * 0.048, L * 0.03, -L * 0.036);
  g.lineTo(L * 0.03, L * 0.036);
  g.quadraticCurveTo(butt * 0.5, L * 0.048, butt, L * 0.03);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(90,50,10,0.6)';
  g.lineWidth = Math.max(0.8, L * 0.004);
  for (const x of [butt * 0.8, butt * 0.45, butt * 0.1, L * 0.03]) {
    g.beginPath();
    g.moveTo(x, -L * 0.045);
    g.lineTo(x, L * 0.045);
    g.stroke();
  }
  // gem pommel
  const pg = g.createRadialGradient(butt - L * 0.01, -L * 0.01, 0, butt, 0, L * 0.05);
  pg.addColorStop(0, '#ffe6ff');
  pg.addColorStop(0.4, '#b06ad8');
  pg.addColorStop(1, '#3b0f6b');
  g.fillStyle = pg;
  g.beginPath();
  g.arc(butt - L * 0.02, 0, L * 0.042, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // glowing tip
  if (reveal > 0.6) {
    const tx = grip.x + Math.cos(angle) * tipX;
    const ty = grip.y + Math.sin(angle) * tipX;
    const pulse = 0.8 + 0.2 * Math.sin(time * 6);
    radialGlow(g, tx, ty, L * 0.32 * pulse, '#f3c969', 0.75 * alpha);
    radialGlow(g, tx, ty, L * 0.12, '#ffffff', 0.9 * alpha);
    g.save();
    g.globalAlpha = alpha;
    g.translate(tx, ty);
    g.rotate(time * 1.5);
    const s = L * 0.16 * pulse;
    g.drawImage(starSprite('#fff4d6'), -s / 2, -s / 2, s, s);
    g.restore();
  }
}
