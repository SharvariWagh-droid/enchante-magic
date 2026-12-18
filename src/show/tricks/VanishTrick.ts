import { clamp, easeInOutCubic, pick, rand } from '../../core/math';
import { VanishCompositor } from '../../effects/VanishCompositor';
import { glowSprite, petalSprite, starSprite, PETAL_COLORS } from '../../effects/sprites';
import { emberSprite, flameTongue, smokeSprite } from '../../effects/elementFx';
import type { FrameContext, Trick, TrickStatus } from '../types';

type Phase = 'visible' | 'vanishing' | 'vanished' | 'appearing';

const VANISH_MS = 2400;
const APPEAR_MS = 2000;

/**
 * VANISHING SPELL — snap to burn away into flames, embers and petals (flames
 * travel outward from the silhouette; fully vanished = zero person pixels);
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
    return this.comp.compose(ctx.segSource, this.phase === 'vanishing' || this.phase === 'appearing');
  }

  captureBackground(t: number) {
    this.comp.learnBoostUntil = t + 3500;
  }

  private greeted = false;
  private nudgeAt = 0;
  enter() {
    this.greeted = false;
  }
  exit() {}
  private lastSeg: unknown = null;
  private lastProgress = -1;

  reset() {
    this.phase = 'visible';
    this.progress = 0;
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    ctx.gestures.vanished = this.phase === 'vanished';
    if (active && !this.greeted && this.available) {
      this.greeted = true;
      if (this.phase === 'visible') ctx.fairy({ kind: 'vanish', beat: 'ready' });
    }
    if (active && this.available) {
      for (const e of ctx.events) {
        const toggle = e.type === 'snap';
        if (toggle && this.phase === 'visible') {
          this.startVanish(ctx);
        } else if (
          this.phase === 'vanished' &&
          ((toggle && ctx.settings.reappearMode === 'same-gesture') || e.type === 'reappear')
        ) {
          this.startAppear(ctx);
        }
      }
    }
    if (this.phase === 'vanishing') {
      const k = clamp((t - this.t0) / VANISH_MS);
      this.progress = easeInOutCubic(k);
      if (k >= 1) {
        this.phase = 'vanished';
        this.nudgeAt = t + 16000;
        ctx.fairy({ kind: 'vanish', beat: 'gone' });
      }
    } else if (this.phase === 'appearing') {
      const k = clamp((t - this.t0) / APPEAR_MS);
      this.progress = 1 - easeInOutCubic(k);
      if (k >= 1) {
        this.phase = 'visible';
        ctx.fairy({ kind: 'vanish', beat: 'back' });
      }
    } else {
      this.progress = this.phase === 'vanished' ? 1 : 0;
      // invisible for a while: Pip gets chatty (and a little lonely)
      if (this.phase === 'vanished' && active && t > this.nudgeAt) {
        this.nudgeAt = t + 20000;
        ctx.fairy({ kind: 'vanish', beat: 'still-gone' });
      }
    }

    // other spells also run the mask model (worlds behind you): the per-pixel
    // background pass is only needed while this spell is on stage or mid-effect
    if (ctx.segmentation && (active || this.phase !== 'visible')) {
      const emitting = this.phase === 'vanishing' || this.phase === 'appearing';
      // Re-run the per-pixel pass only for a new mask, or once the dissolve
      // front has moved a visible step (~25 updates/s); otherwise the last
      // result is still exact. The end states are always processed exactly.
      const moved = Math.abs(this.progress - this.lastProgress);
      const endState = (this.progress === 0 || this.progress === 1) && moved > 0;
      if (ctx.segmentation !== this.lastSeg || moved >= 0.02 || endState) {
        this.lastSeg = ctx.segmentation;
        this.lastProgress = this.progress;
        this.comp.process(ctx.segSource, ctx.segmentation, this.progress, emitting ? 400 * ctx.intensity : 0, t);
      }
      if (emitting) this.emit(ctx, this.phase === 'appearing');
      else if (this.phase === 'vanished' && Math.random() < 0.15 * ctx.intensity) this.shimmer(ctx);
    }
  }

  private startVanish(ctx: FrameContext) {
    this.phase = 'vanishing';
    this.t0 = ctx.t;
    this.comp.edgeMode = 'fire';
    ctx.sfx('vanish');
    ctx.fairy({ kind: 'vanish', beat: 'start' });
    this.flash(ctx);
  }

  private startAppear(ctx: FrameContext) {
    this.phase = 'appearing';
    this.t0 = ctx.t;
    this.comp.edgeMode = 'gold';
    ctx.sfx('appear');
  }

  /** command API: returns an error message, or null on success */
  commandVanish(ctx: FrameContext): string | null {
    if (!this.available) return 'Body segmentation is not available on this device.';
    if (this.phase !== 'visible') return 'You are already invisible (or on your way).';
    this.startVanish(ctx);
    return null;
  }

  commandReappear(ctx: FrameContext): string | null {
    if (this.phase !== 'vanished') return 'You are not invisible right now.';
    this.startAppear(ctx);
    return null;
  }

  private toStage(ctx: FrameContext, u: number, v: number) {
    return ctx.map({ x: (1 - u) * ctx.frame.width, y: v * ctx.frame.height });
  }

  private emit(ctx: FrameContext, appearing: boolean) {
    const k = ctx.intensity;
    // stage-relative scale so the effect reads the same on a tablet and a 4K screen
    const sx = clamp(ctx.view.unit / 800, 0.6, 1.6);
    if (appearing) {
      // Reverse spell: golden motes start out in the air and converge onto the
      // re-forming edge, petals drift in and settle.
      const samples = this.comp.edgeSamples;
      const n = Math.min(samples.length, Math.round(26 * k));
      for (let i = 0; i < n; i++) {
        const s = samples[(Math.random() * samples.length) | 0];
        const p = this.toStage(ctx, s.u, s.v);
        const nx = -s.nx;
        const ny = s.ny;
        const dist = rand(60, 160) * sx;
        const life = rand(0.45, 0.75);
        const r = Math.random();
        ctx.particles.spawn({
          sprite: r < 0.45 ? starSprite(pick(['#f3c969', '#fff3d6', '#ffd6e8'])) : r < 0.85 ? emberSprite() : glowSprite('#f3c969'),
          x: p.x + nx * dist,
          y: p.y + ny * dist,
          vx: (-nx * dist) / life,
          vy: (-ny * dist) / life,
          size: rand(5, 13) * sx,
          max: life,
          twinkle: 10,
        });
      }
      return;
    }
    const front = this.comp.edgeSamples;
    const rim = this.comp.outlineSamples;
    const n = Math.min((front.length + rim.length) * 2, Math.round(46 * k));
    for (let i = 0; i < n; i++) {
      const fromRim = rim.length > 0 && (front.length === 0 || Math.random() < 0.3);
      const list = fromRim ? rim : front;
      const s = list[(Math.random() * list.length) | 0];
      const p = this.toStage(ctx, s.u, s.v);
      // outward in stage space (the stage is mirrored)
      const nx = -s.nx;
      const ny = s.ny;
      const r = Math.random();
      if (r < 0.58) {
        // flame tongues lick outward from the silhouette, then rise. Outer
        // (red-orange) tongues are drawn normally so they read on a bright
        // wall; hotter cores are additive.
        const temp: 0 | 1 | 2 = r < 0.12 ? 2 : r < 0.32 ? 1 : 0;
        const sp = rand(50, 140) * sx;
        ctx.particles.spawn({
          sprite: flameTongue(temp),
          additive: temp !== 0,
          x: p.x,
          y: p.y,
          vx: nx * sp + rand(-15, 15),
          vy: ny * sp - rand(80, 170) * sx,
          size: rand(30, 60) * sx * (temp === 2 ? 0.6 : 1),
          grow: 0.4,
          max: rand(0.4, 0.8),
          drag: 1.3,
          turb: 160,
          rot: Math.atan2(nx, -ny) * 0.35 + rand(-0.15, 0.15),
          alpha: temp === 0 ? 0.7 : 0.6,
        });
      } else if (r < 0.8) {
        const sp = rand(90, 260) * sx;
        ctx.particles.spawn({
          sprite: r < 0.68 ? emberSprite() : starSprite('#f3c969'),
          x: p.x,
          y: p.y,
          vx: nx * sp + rand(-30, 30),
          vy: ny * sp - rand(40, 160) * sx,
          gravity: -30,
          size: rand(4, 10) * sx,
          max: rand(0.8, 1.8),
          drag: 1.1,
          turb: 110,
          twinkle: 14,
        });
      } else if (r < 0.95) {
        const [b2, t2] = pick(PETAL_COLORS);
        const sp = rand(60, 160) * sx;
        ctx.particles.spawn({
          sprite: petalSprite(b2, t2),
          additive: false,
          x: p.x,
          y: p.y,
          vx: nx * sp,
          vy: ny * sp - rand(20, 90) * sx,
          gravity: 25,
          size: rand(10, 20) * sx,
          max: rand(1.6, 3),
          drag: 0.9,
          turb: 90,
          flutter: 0.85,
          vrot: rand(-3, 3),
        });
      } else {
        ctx.particles.spawn({
          sprite: smokeSprite(),
          additive: false,
          x: p.x,
          y: p.y,
          vx: nx * 40,
          vy: -rand(30, 70),
          size: rand(30, 60) * sx,
          grow: 1.6,
          max: rand(1, 1.6),
          alpha: 0.18,
          drag: 0.5,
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
