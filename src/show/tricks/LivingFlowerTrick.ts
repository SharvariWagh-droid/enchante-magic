import { VecFilter, clamp, easeOutBack, easeOutCubic, lerp, pick, rand, smoothstep, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { FlowerRenderer } from '../../effects/flowers/FlowerRenderer';
import { FlowerLink, preloadFlowerGL } from '../../gl/flowers/flowerLink';
import { SPECIES } from '../../effects/flowers/species';
import { glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import { seedHold } from '../../gestures/palmOrientation';
import type { FrameContext, Trick, TrickStatus } from '../types';

/**
 * THE LIVING FLOWER
 *
 * Hold an invisible seed between your palms — one palm up, one palm down,
 * one hand above the other. A glowing seed appears, sprouts a stem, unfolds
 * its leaves, forms a bud and blooms. While you hold it, the flower follows
 * your hands: move them to move it, turn them to turn it, bring them closer
 * to squeeze it and apart to let it grow. Thrust both hands toward the
 * camera to release it: it shoots forward, bursts into its own petals, and
 * hundreds of petals rain down over the stage.
 */

type Phase = 'idle' | 'growing' | 'released' | 'raining';

/** growth timeline (seconds of holding) */
const T_SEED = 1.1;
const T_STEM = 2.7;
const T_LEAF0 = 2.0;
const T_LEAF1 = 3.6;
const T_BUD = 4.2;
const T_BLOOM = 6.8;
const SEED_HOLD_MS = 450;
const RAIN_S = 6.5;

interface Leaf {
  at: number; // position along the stem 0..1
  side: 1 | -1;
  len: number; // × flower radius
  delay: number; // seconds after T_LEAF0
}

const LEAVES: Leaf[] = [
  { at: 0.32, side: -1, len: 1.05, delay: 0 },
  { at: 0.5, side: 1, len: 0.95, delay: 0.45 },
  { at: 0.66, side: -1, len: 0.75, delay: 0.9 },
];

export class LivingFlowerTrick implements Trick {
  readonly id = 'living' as const;
  phase: Phase = 'idle';
  species = SPECIES.findIndex((s) => s.id === 'pink-rose');
  /** seconds of growth earned while holding */
  grown = 0;
  private holdSince: number | null = null;
  private lastHint = 'Show both hands';
  private head: Vec2 = { x: 0, y: 0 }; // flower head, stage px
  private R = 40;
  private rot = 0;
  private squash = 1;
  private axis0: number | null = null;
  private gap0 = 1;
  private posF = new VecFilter(1.2, 0.01);
  private rotF = 0;
  private held = false;
  private lastSeen = 0;
  private sizeHist: { t: number; l: number; r: number }[] = [];
  private releaseAt = 0;
  private rainUntil = 0;
  private flash = 0;
  private renderer = new FlowerRenderer();
  /** the flower head in real 3D on the WebGL layer (the 2D one is the fallback) */
  private gl: FlowerLink | null = null;
  private glUsed = false;
  private rainAcc = 0;
  /** where the flower flies when thrown (stage px) */
  private throwFrom: Vec2 = { x: 0, y: 0 };
  private bloomedNotified = false;

  get speciesName() {
    return SPECIES[this.species].name;
  }
  /** 0..1 openness of the flower head */
  get bloom() {
    return smoothstep(T_BUD, T_BLOOM, this.grown);
  }

  enter() {
    this.reset();
    preloadFlowerGL();
  }
  exit() {
    this.holdSince = null;
    this.gl?.dispose();
    this.gl = null;
  }
  reset() {
    this.phase = 'idle';
    this.grown = 0;
    this.holdSince = null;
    this.axis0 = null;
    this.held = false;
    this.sizeHist = [];
    this.bloomedNotified = false;
    this.posF.reset();
  }

  chooseSpecies(i: number) {
    this.species = clamp(Math.round(i), 0, SPECIES.length - 1);
  }

  // ---- commands (assistants, tests): same rules as the gestures
  commandGrow(ctx: FrameContext): string | null {
    if (this.phase === 'released' || this.phase === 'raining') return 'The petals are still falling — wait a moment.';
    if (this.phase === 'growing' && this.grown >= T_BLOOM) return 'The flower is already in full bloom.';
    if (this.phase === 'idle') this.startSeed(ctx, { x: ctx.view.w / 2, y: ctx.view.h * 0.62 }, ctx.view.unit * 0.3);
    this.grown = T_BLOOM;
    return null;
  }
  commandRelease(ctx: FrameContext): string | null {
    if (this.phase !== 'growing' || this.grown < T_BUD) return 'Grow a flower first (it must at least have a bud).';
    this.release(ctx);
    return null;
  }

  private startSeed(ctx: FrameContext, center: Vec2, gap: number) {
    this.phase = 'growing';
    this.grown = 0;
    this.bloomedNotified = false;
    this.head = { ...center };
    this.R = clamp(gap * 0.32, ctx.view.unit * 0.06, ctx.view.unit * 0.2);
    this.posF.reset();
    ctx.sfx('summon', 0.6);
    ctx.gestures.note('Seed held ✦ a seed appears', ctx.t);
  }

  update(ctx: FrameContext, active: boolean) {
    const now = ctx.t / 1000;
    this.flash = Math.max(0, this.flash - ctx.dt * 2.5);
    if (this.phase === 'raining' || this.phase === 'released') this.updateRelease(ctx, now);
    if (!active) return;
    const { left, right } = ctx.hands;
    const hold = seedHold(left, right);
    this.lastHint = hold.hint;

    if (this.phase === 'idle') {
      if (hold.ok) {
        this.holdSince ??= ctx.t;
        ctx.gestures.holdProgress = clamp((ctx.t - this.holdSince) / SEED_HOLD_MS);
        if (ctx.t - this.holdSince >= SEED_HOLD_MS) this.startSeed(ctx, ctx.map(hold.center), ctx.view.len(hold.gap));
      } else this.holdSince = null;
      return;
    }
    if (this.phase !== 'growing') return;

    // ---- the flower follows the two hands
    const both = left && right && !left.stale && !right.stale;
    this.held = !!both;
    if (both) {
      this.lastSeen = now;
      const a = ctx.map(left!.palm);
      const b = ctx.map(right!.palm);
      const mid = this.posF.filter({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ctx.t);
      const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      // the axis through the palms: its turn since the seed appeared = the flower's turn
      const lower = hold.lower ?? (a.y > b.y ? 'left' : 'right');
      const lo = lower === 'left' ? a : b;
      const hi = lower === 'left' ? b : a;
      const axis = Math.atan2(lo.x - hi.x, lo.y - hi.y); // 0 when stacked vertically
      if (this.axis0 === null) {
        this.axis0 = axis;
        this.gap0 = gap;
      }
      let d = axis - this.axis0;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.rotF = lerp(this.rotF, clamp(-d, -1.4, 1.4), clamp(ctx.dt * 10));
      this.rot = this.rotF;
      // closer = squeezed, apart = grows (relative to the gap when the seed appeared)
      const k = clamp(gap / this.gap0, 0.45, 1.9);
      this.squash = lerp(this.squash, k, clamp(ctx.dt * 8));
      this.head = mid;
      // growth continues while the seed is held between the hands
      this.grown = Math.min(T_BLOOM + 1, this.grown + ctx.dt);
      if (!this.bloomedNotified && this.grown >= T_BLOOM) {
        this.bloomedNotified = true;
        ctx.sfx('bloom');
        ctx.gestures.note(`${this.speciesName} bloomed`, ctx.t);
        ctx.fairy({ kind: 'step' });
        this.sparkle(ctx, this.headPos(), 40);
      }
      // ---- thrust: both hands rush toward the camera (their image grows fast)
      this.sizeHist.push({ t: now, l: left!.size, r: right!.size });
      while (this.sizeHist.length && now - this.sizeHist[0].t > 0.45) this.sizeHist.shift();
      const first = this.sizeHist[0];
      if (this.grown >= T_BUD && first && now - first.t > 0.12) {
        const gl = left!.size / first.l;
        const gr = right!.size / first.r;
        if (gl > 1.17 && gr > 1.17) this.release(ctx);
      }
    } else {
      this.sizeHist = [];
      // let go for long: the flower drifts gently where it was (no growth)
      if (now - this.lastSeen > 0.4) this.rot = lerp(this.rot, 0, clamp(ctx.dt * 1.5));
    }
    if (Math.random() < 0.35 * ctx.intensity) this.pollen(ctx);
  }

  private headPos(): Vec2 {
    return { ...this.head };
  }

  private release(ctx: FrameContext) {
    this.phase = 'released';
    this.releaseAt = ctx.t / 1000;
    this.throwFrom = this.headPos();
    ctx.sfx('whoosh', 1);
    ctx.gestures.note('Thrust ✦ flower released', ctx.t);
  }

  private updateRelease(ctx: FrameContext, now: number) {
    const e = now - this.releaseAt;
    if (this.phase === 'released' && e >= 0.5) {
      // BURST: the flower comes apart into its own petals
      this.phase = 'raining';
      this.rainUntil = now + RAIN_S;
      this.flash = 1;
      ctx.sfx('burst', 1.1);
      ctx.sfx('bloom', 0.8);
      ctx.fairy({ kind: 'success' });
      this.burst(ctx);
    }
    if (this.phase === 'raining') {
      // petals fall from the top of the stage: varied size, spin, speed and drift
      const rate = (this.rainUntil > now ? 140 : 0) * (0.35 + 0.65 * ctx.intensity);
      this.rainAcc += rate * ctx.dt;
      const colors = this.petalColors();
      const w = ctx.view.w;
      while (this.rainAcc >= 1) {
        this.rainAcc -= 1;
        const [b, t] = pick(colors);
        const size = rand(8, 26) * (ctx.view.unit / 700 + 0.4);
        ctx.particles.spawn({
          sprite: petalSprite(b, t),
          x: rand(-20, w + 20),
          y: rand(-60, -10),
          vx: rand(-30, 30),
          vy: rand(45, 130) * (size > 20 ? 0.8 : 1),
          size,
          max: rand(6, 9.5),
          grow: 1,
          gravity: rand(4, 14),
          drag: 0.15,
          flutter: rand(0.6, 1.6),
          turb: rand(10, 40),
          vrot: rand(-3, 3),
          additive: false,
          alpha: rand(0.75, 1),
        });
      }
      if (now > this.rainUntil + 3) {
        this.phase = 'idle';
        this.grown = 0;
        this.holdSince = null;
        this.axis0 = null;
      }
    }
  }

  private petalColors(): [string, string][] {
    const sp = SPECIES[this.species];
    const c: [string, string][] = sp.layers.map((l) => [l.base, l.tip]);
    return c.length ? c : sp.particles.map((p) => [p, '#ffffff'] as [string, string]);
  }

  private burst(ctx: FrameContext) {
    const p = this.throwPos(ctx, 0.5);
    const colors = this.petalColors();
    const n = Math.round(120 * (0.4 + 0.6 * ctx.intensity));
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(160, 620);
      const [b, t] = pick(colors);
      ctx.particles.spawn({
        sprite: petalSprite(b, t),
        x: p.x + Math.cos(a) * 10,
        y: p.y + Math.sin(a) * 10,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 60,
        size: rand(14, 34) * (ctx.view.unit / 700 + 0.4),
        max: rand(2.4, 4.2),
        drag: 1.4,
        gravity: 60,
        flutter: 1.2,
        turb: 30,
        vrot: rand(-8, 8),
        additive: false,
      });
    }
    for (let i = 0; i < 40 * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(80, 420);
      ctx.particles.spawn({ sprite: starSprite('#fff4d6'), x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: rand(8, 20), max: rand(0.6, 1.3), drag: 2.4, twinkle: 9 });
    }
  }

  /** the thrown flower's flight: forward (bigger) toward the middle of the stage */
  private throwPos(ctx: FrameContext, e: number): Vec2 {
    const k = easeOutCubic(clamp(e / 0.5));
    return { x: lerp(this.throwFrom.x, ctx.view.w / 2, k * 0.6), y: lerp(this.throwFrom.y, ctx.view.h * 0.42, k * 0.6) };
  }

  private pollen(ctx: FrameContext) {
    const sp = SPECIES[this.species];
    const p = this.headPos();
    ctx.particles.spawn({
      sprite: glowSprite(pick(sp.particles)),
      x: p.x + rand(-this.R, this.R),
      y: p.y + rand(-this.R, this.R * 0.4),
      vx: rand(-12, 12),
      vy: rand(-40, -14),
      size: rand(3, 7),
      max: rand(1, 2),
      twinkle: 6,
    });
  }

  private sparkle(ctx: FrameContext, p: Vec2, n: number) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(40, 200);
      ctx.particles.spawn({ sprite: starSprite(pick(SPECIES[this.species].particles)), x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 2, size: rand(6, 14), max: rand(0.6, 1.3) });
    }
  }

  // ------------------------------------------------------------ render
  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    this.glUsed = false;
    this.renderScene(g, ctx, active);
    if (!this.glUsed) this.gl?.hide();
  }

  /** draws the flower head in 3D when it can; false → the caller draws it in 2D */
  private drawGL(p: Vec2, R: number, bloom: number, spin: number, roll: number, time: number, alpha: number) {
    this.gl ??= new FlowerLink();
    const sp = SPECIES[this.species];
    if (!this.gl.canDraw(sp)) return false;
    this.gl.update(sp, { x: p.x, y: p.y, R, bloom, spin, roll, time, stem: false, alpha });
    this.glUsed = true;
    return true;
  }

  private renderScene(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    const now = ctx.t / 1000;
    if (this.flash > 0) radialGlow(g, ctx.view.w / 2, ctx.view.h * 0.42, ctx.view.unit * 0.9, '#fff0f6', this.flash * (ctx.reducedMotion ? 0.2 : 0.55));
    if (this.phase === 'raining') {
      // the floral atmosphere: a soft rose light that lingers while petals fall
      const k = clamp((this.rainUntil + 3 - now) / 3);
      radialGlow(g, ctx.view.w / 2, ctx.view.h * 0.2, ctx.view.unit * 1.1, SPECIES[this.species].glow, 0.14 * k);
      return;
    }
    if (!active) return;
    if (this.phase === 'released') {
      this.renderThrown(g, ctx, now - this.releaseAt);
      return;
    }
    if (this.phase === 'idle') {
      if (this.holdSince !== null) {
        // the seed starts to glow before it appears
        const { left, right } = ctx.hands;
        if (left && right) {
          const a = ctx.map(left.palm);
          const b = ctx.map(right.palm);
          const k = clamp((ctx.t - this.holdSince) / SEED_HOLD_MS);
          radialGlow(g, (a.x + b.x) / 2, (a.y + b.y) / 2, ctx.view.unit * 0.08 * k, '#fff2b0', 0.6 * k);
        }
      }
      return;
    }
    this.renderPlant(g, ctx, now);
  }

  private renderPlant(g: CanvasRenderingContext2D, ctx: FrameContext, now: number) {
    const gr = this.grown;
    const R = this.R;
    const head = this.head;
    const sway = this.held ? 0 : Math.sin(now * 1.4) * 0.04;
    g.save();
    // the whole plant turns about its head (between the hands) and squeezes along its stem
    g.translate(head.x, head.y);
    g.rotate(this.rot + sway);
    const sq = this.squash;
    g.scale(Math.pow(sq, 0.45), Math.pow(sq, 0.9));

    // ---- the seed
    const seedK = clamp(gr / T_SEED);
    const seedFade = 1 - smoothstep(T_STEM * 0.6, T_STEM, gr);
    if (seedFade > 0) this.drawSeed(g, R, seedK, seedFade, now);

    // ---- the stem grows down from the head toward the lower hand… drawn from the foot up
    const stemK = smoothstep(T_SEED * 0.7, T_STEM, gr);
    const L = R * 2.3;
    if (stemK > 0) this.drawStem(g, R, L, stemK, now);
    // ---- leaves unfold along it
    for (const leaf of LEAVES) {
      const k = smoothstep(T_LEAF0 + leaf.delay, T_LEAF1 + leaf.delay * 0.5, gr);
      if (k <= 0 || leaf.at > stemK) continue;
      this.drawLeaf(g, R, L, leaf, k, now);
    }
    g.restore();

    // ---- bud → bloom (the real procedural flower of the chosen species)
    const budK = smoothstep(T_BUD - 0.9, T_BUD, gr);
    if (budK > 0) {
      const dpr = ctx.view.dpr;
      const Rf = R * (0.55 + 0.45 * easeOutBack(budK)) * (0.75 + 0.25 * this.bloom) * Math.pow(sq, 0.6);
      // the head sits at the top of the stem: in the plant's rotated frame (0, -L*stemK*… ) — here the stem top is the head itself
      radialGlow(g, head.x, head.y, Rf * (1.8 + this.bloom), SPECIES[this.species].glow, (0.15 + 0.3 * this.bloom) * budK);
      if (this.drawGL(head, Rf, this.bloom, now * 0.2, this.rot + sway, now, budK)) return;
      const img = this.renderer.render(SPECIES[this.species], Rf * dpr, { bloom: this.bloom, spin: now * 0.2, roll: 0, time: now, stem: false, detail: true });
      const s = img.width / dpr;
      g.save();
      g.translate(head.x, head.y);
      g.rotate(this.rot + sway);
      g.globalAlpha = budK;
      g.drawImage(img, -s / 2, -s / 2, s, s);
      g.restore();
    }
  }

  private drawSeed(g: CanvasRenderingContext2D, R: number, k: number, fade: number, now: number) {
    const r = R * 0.22 * easeOutBack(k);
    if (r < 0.5) return;
    g.save();
    g.globalAlpha = fade;
    g.globalCompositeOperation = 'lighter';
    const gs = r * (7 + Math.sin(now * 5) * 0.8);
    g.drawImage(glowSprite('#ffe9a0'), -gs / 2, -gs / 2, gs, gs);
    g.globalCompositeOperation = 'source-over';
    const grd = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.2);
    grd.addColorStop(0, '#fffbe0');
    grd.addColorStop(0.45, '#e9d27a');
    grd.addColorStop(1, '#8a6a2a');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(0, 0, r * 0.8, r, 0.2, 0, Math.PI * 2);
    g.fill();
    // a crack of green light as it sprouts
    if (k >= 1) {
      g.strokeStyle = `rgba(190,255,150,${0.8 * fade})`;
      g.lineWidth = Math.max(1, r * 0.12);
      g.beginPath();
      g.moveTo(-r * 0.2, -r * 0.8);
      g.lineTo(r * 0.05, -r * 0.2);
      g.lineTo(-r * 0.1, r * 0.3);
      g.stroke();
    }
    g.restore();
  }

  /** the stem: from the foot (0, L) up to the head (0, 0), growing upward */
  private drawStem(g: CanvasRenderingContext2D, R: number, L: number, k: number, now: number) {
    const N = 18;
    const bend = R * 0.18;
    const pts: Vec2[] = [];
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * k; // 0 = foot
      const y = L - u * L;
      const x = Math.sin(u * Math.PI) * bend * Math.sin(now * 0.8 + 1) + Math.sin(u * 7 + now) * R * 0.01;
      pts.push({ x, y });
    }
    const w0 = R * 0.11;
    g.save();
    const grd = g.createLinearGradient(-w0, 0, w0, 0);
    grd.addColorStop(0, '#2f6b2a');
    grd.addColorStop(0.45, '#7cc25a');
    grd.addColorStop(1, '#2a5a24');
    g.fillStyle = grd;
    g.beginPath();
    // outline as a tapered ribbon
    for (let i = 0; i <= N; i++) {
      const p = pts[i];
      const w = w0 * (1 - 0.45 * (i / N)) + 0.5;
      if (i === 0) g.moveTo(p.x - w, p.y);
      else g.lineTo(p.x - w, p.y);
    }
    for (let i = N; i >= 0; i--) {
      const p = pts[i];
      const w = w0 * (1 - 0.45 * (i / N)) + 0.5;
      g.lineTo(p.x + w, p.y);
    }
    g.closePath();
    g.fill();
    // highlight
    g.strokeStyle = 'rgba(210,255,180,0.35)';
    g.lineWidth = Math.max(0.8, w0 * 0.25);
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x - w0 * 0.3, p.y) : g.moveTo(p.x - w0 * 0.3, p.y)));
    g.stroke();
    // growing tip glow
    const tip = pts[N];
    radialGlow(g, tip.x, tip.y, R * 0.35, '#c8ff9a', 0.5 * (1 - smoothstep(0.9, 1, k)));
    g.restore();
  }

  private drawLeaf(g: CanvasRenderingContext2D, R: number, L: number, leaf: Leaf, k: number, now: number) {
    const y = L - leaf.at * L;
    const len = R * leaf.len * (0.25 + 0.75 * easeOutBack(k));
    const wid = len * 0.36 * k;
    // unfolding: from pressed against the stem (pointing up) to spread out
    const ang = leaf.side * lerp(0.15, 1.05, easeOutCubic(k)) + Math.sin(now * 1.3 + leaf.at * 5) * 0.05;
    g.save();
    g.translate(leaf.side * R * 0.06, y);
    g.rotate(-ang);
    const grd = g.createLinearGradient(0, 0, 0, -len);
    grd.addColorStop(0, '#2e6b2a');
    grd.addColorStop(0.5, '#5fae49');
    grd.addColorStop(1, '#9ad97a');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.25, wid * 0.9, -len * 0.75, 0, -len);
    g.bezierCurveTo(-wid * 0.9, -len * 0.75, -wid, -len * 0.25, 0, 0);
    g.fill();
    // midrib and veins
    g.strokeStyle = 'rgba(220,255,200,0.55)';
    g.lineWidth = Math.max(0.7, R * 0.012);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(wid * 0.1, -len * 0.5, 0, -len * 0.97);
    for (let i = 1; i <= 4; i++) {
      const v = -len * (i / 5.2);
      g.moveTo(0, v);
      g.lineTo(wid * 0.7, v - len * 0.12);
      g.moveTo(0, v);
      g.lineTo(-wid * 0.7, v - len * 0.12);
    }
    g.stroke();
    g.restore();
  }

  private renderThrown(g: CanvasRenderingContext2D, ctx: FrameContext, e: number) {
    // it shoots toward the viewer: grows fast, brightens, then (at 0.5 s) bursts
    const k = clamp(e / 0.5);
    const p = this.throwPos(ctx, e);
    const scale = 1 + 1.8 * k * k;
    const dpr = ctx.view.dpr;
    const Rf = this.R * scale;
    radialGlow(g, p.x, p.y, Rf * 2.4, '#ffffff', 0.25 + 0.5 * k);
    if (this.drawGL(p, Rf, Math.max(this.bloom, 0.6), e * 4, e * 2, e, 1 - k * 0.15)) return;
    const img = this.renderer.render(SPECIES[this.species], Rf * dpr, { bloom: Math.max(this.bloom, 0.6), spin: e * 4, roll: e * 2, time: e, stem: false });
    const s = img.width / dpr;
    g.save();
    g.globalAlpha = 1 - k * 0.15;
    g.drawImage(img, p.x - s / 2, p.y - s / 2, s, s);
    g.restore();
  }

  status(ctx: FrameContext): TrickStatus {
    const species = this.speciesName;
    const base = { species, speciesLive: this.phase === 'growing', focus: this.phase === 'growing' ? { x: this.head.x, y: this.head.y, r: this.R } : null };
    switch (this.phase) {
      case 'idle': {
        const n = (ctx.hands.left ? 1 : 0) + (ctx.hands.right ? 1 : 0);
        if (this.holdSince !== null) return { ...base, step: 0, text: 'Hold still… a seed is forming between your palms', progress: clamp((ctx.t - this.holdSince) / SEED_HOLD_MS) };
        if (n < 2) return { ...base, step: 0, text: 'Raise both hands: one palm up underneath, the other palm down above it', progress: null };
        return { ...base, step: 0, text: `${this.lastHint} — as if holding an invisible seed`, progress: null };
      }
      case 'growing': {
        const g = this.grown;
        if (g < T_STEM) return { ...base, step: 1, text: this.held ? 'Keep holding… the seed is sprouting' : 'Bring both hands back around the seed', progress: clamp(g / T_BLOOM) };
        if (g < T_BLOOM) return { ...base, step: 1, text: this.held ? 'Leaves unfold… a bud forms… keep holding' : 'Hold the plant between your hands to let it grow', progress: clamp(g / T_BLOOM) };
        return { ...base, step: 2, text: 'In full bloom ✿ Move, turn, squeeze or stretch it — then thrust both hands toward the camera to release it', progress: null };
      }
      case 'released':
        return { ...base, step: 3, text: 'Released!', progress: null };
      default:
        return { ...base, step: 3, text: 'A rain of petals ✿ Hold a new seed to grow another', progress: null, done: true };
    }
  }
}

