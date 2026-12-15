import { clamp, easeInOutCubic, pick, rand } from '../../core/math';
import { VanishCompositor } from '../../effects/VanishCompositor';
import { flameSprite, glowSprite, leafSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import type { FrameContext, Trick, TrickStatus } from '../types';

type Phase = 'visible' | 'vanishing' | 'vanished' | 'appearing';

const VANISH_MS = 2400;
const APPEAR_MS = 2000;

/**
 * VANISHING SPELL — snap to dissolve into flames, sparks, leaves and petals;
 * snap again (or hold both palms open) to reappear.
 */
export class VanishTrick implements Trick {
  readonly id = 'vanish' as const;
  readonly comp = new VanishCompositor();
  phase: Phase = 'visible';
  private t0 = 0;
  private progress = 0;
  available = true;

  /** whether the engine must run segmentation this frame */
  needsSegmentation(active: boolean) {
    return this.available && (active || this.phase !== 'visible');
  }

  /** layer that replaces the camera image, or null to show the raw camera */
  videoLayer(ctx: FrameContext): HTMLCanvasElement | null {
    if (this.phase === 'visible' || !ctx.segmentation) return null;
    return this.comp.compose(ctx.video, this.phase === 'vanishing' || this.phase === 'appearing');
  }

  captureBackground(t: number) {
    this.comp.learnBoostUntil = t + 3500;
  }

  enter() {}
  exit() {}
  reset() {
    this.phase = 'visible';
    this.progress = 0;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    ctx.gestures.vanished = this.phase === 'vanished';
    if (active && this.available) {
      for (const e of ctx.events) {
        const toggle = e.type === 'snap';
        if (toggle && this.phase === 'visible') {
          this.phase = 'vanishing';
          this.t0 = t;
          ctx.sfx('vanish');
          this.flash(ctx);
        } else if (
          this.phase === 'vanished' &&
          ((toggle && ctx.settings.reappearMode === 'same-gesture') || e.type === 'reappear')
        ) {
          this.phase = 'appearing';
          this.t0 = t;
          ctx.sfx('appear');
        }
      }
    }
    if (this.phase === 'vanishing') {
      const k = clamp((t - this.t0) / VANISH_MS);
      this.progress = easeInOutCubic(k);
      if (k >= 1) this.phase = 'vanished';
    } else if (this.phase === 'appearing') {
      const k = clamp((t - this.t0) / APPEAR_MS);
      this.progress = 1 - easeInOutCubic(k);
      if (k >= 1) this.phase = 'visible';
    } else {
      this.progress = this.phase === 'vanished' ? 1 : 0;
    }

    if (ctx.segmentation) {
      const emitting = this.phase === 'vanishing' || this.phase === 'appearing';
      this.comp.process(ctx.video, ctx.segmentation, this.progress, emitting ? 400 * ctx.intensity : 0, t);
      if (emitting) this.emit(ctx, this.phase === 'appearing');
      else if (this.phase === 'vanished' && Math.random() < 0.15 * ctx.intensity) this.shimmer(ctx);
    }
  }

  private toStage(ctx: FrameContext, u: number, v: number) {
    return ctx.map({ x: (1 - u) * ctx.frame.width, y: v * ctx.frame.height });
  }

  private emit(ctx: FrameContext, appearing: boolean) {
    const samples = this.comp.edgeSamples;
    const n = Math.min(samples.length, Math.round(28 * ctx.intensity));
    for (let i = 0; i < n; i++) {
      const s = samples[(Math.random() * samples.length) | 0];
      const p = this.toStage(ctx, s.u, s.v);
      const r = Math.random();
      if (appearing) {
        ctx.particles.spawn({
          sprite: r < 0.5 ? starSprite(pick(['#f3c969', '#ffffff', '#ffd6e8'])) : glowSprite('#f3c969'),
          x: p.x + rand(-30, 30),
          y: p.y + rand(-30, 30),
          vx: rand(-20, 20),
          vy: rand(-30, 10),
          size: rand(5, 14),
          max: rand(0.5, 1.1),
          drag: 2,
          twinkle: 12,
        });
        continue;
      }
      if (r < 0.42) {
        ctx.particles.spawn({
          sprite: flameSprite(Math.random() < 0.5 ? '#ff8a3d' : '#ff5fa2'),
          x: p.x,
          y: p.y,
          vx: rand(-30, 30),
          vy: rand(-170, -70),
          size: rand(16, 34),
          grow: 0.2,
          max: rand(0.5, 1.0),
          drag: 1,
          turb: 120,
          rot: rand(-0.3, 0.3),
        });
      } else if (r < 0.66) {
        ctx.particles.spawn({
          sprite: starSprite('#f3c969'),
          x: p.x,
          y: p.y,
          vx: rand(-140, 140),
          vy: rand(-220, -40),
          gravity: 160,
          size: rand(5, 12),
          max: rand(0.6, 1.4),
          drag: 0.8,
          twinkle: 18,
        });
      } else if (r < 0.83) {
        const [b, t] = pick(PETAL_COLORS);
        ctx.particles.spawn({
          sprite: petalSprite(b, t),
          additive: false,
          x: p.x,
          y: p.y,
          vx: rand(-90, 90),
          vy: rand(-120, -20),
          gravity: 25,
          size: rand(10, 20),
          max: rand(1.6, 3),
          drag: 0.9,
          turb: 90,
          flutter: 0.85,
          vrot: rand(-3, 3),
        });
      } else {
        ctx.particles.spawn({
          sprite: leafSprite(pick(['#5fbf6a', '#8fd08f', '#c9b458'])),
          additive: false,
          x: p.x,
          y: p.y,
          vx: rand(-80, 80),
          vy: rand(-100, -10),
          gravity: 30,
          size: rand(12, 22),
          max: rand(1.6, 3),
          drag: 0.9,
          turb: 90,
          flutter: 0.9,
          vrot: rand(-3, 3),
        });
      }
    }
  }

  private flash(ctx: FrameContext) {
    const box = this.comp.personBox;
    if (!box) return;
    const c = this.toStage(ctx, (box.u0 + box.u1) / 2, (box.v0 + box.v1) / 2);
    for (let i = 0; i < 40 * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      ctx.particles.spawn({ sprite: glowSprite('#ffb347'), x: c.x, y: c.y, vx: Math.cos(a) * rand(100, 400), vy: Math.sin(a) * rand(100, 400), size: rand(10, 30), max: rand(0.4, 0.9), drag: 3 });
    }
  }

  private shimmer(ctx: FrameContext) {
    const box = this.comp.personBox;
    if (!box) return;
    const p = this.toStage(ctx, rand(box.u0, box.u1), rand(box.v0, box.v1));
    ctx.particles.spawn({ sprite: starSprite('#ffffff'), x: p.x, y: p.y, vy: -10, size: rand(4, 9), max: 1.2, alpha: 0.6, twinkle: 10 });
  }

  render() {}

  status(ctx: FrameContext): TrickStatus {
    if (!this.available) return { text: 'Body segmentation could not be loaded on this device', progress: null, step: 0 };
    const cov = this.comp.coverage;
    const method =
      ctx.settings.snapMode === 'flick'
        ? 'hold a fist, then flick your fingers open'
        : 'snap your fingers';
    switch (this.phase) {
      case 'visible':
        if (cov < 0.4) return { text: 'Learning your background… stay still (or use “Capture background”)', progress: cov / 0.4, step: 0 };
        if (ctx.gestures.snap.ready) return { text: 'Snap position detected — snap now!', progress: null, step: 2 };
        return { text: `Ready — ${method} to vanish`, progress: null, step: 1 };
      case 'vanishing':
        return { text: 'Dissolving…', progress: this.progress, step: 3 };
      case 'vanished':
        return {
          text: ctx.settings.reappearMode === 'both-palms' ? 'You are invisible ✦ hold both palms open to return' : `You are invisible ✦ ${method} again to return`,
          progress: ctx.settings.reappearMode === 'both-palms' ? ctx.gestures.holdProgress : null,
          step: 3,
          done: true,
        };
      case 'appearing':
        return { text: 'Reappearing…', progress: 1 - this.progress, step: 3 };
    }
  }
}
