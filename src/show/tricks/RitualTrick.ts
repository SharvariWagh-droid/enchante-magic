import { VecFilter, clamp, easeOutBack, lerp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { FlowerRenderer } from '../../effects/flowers/FlowerRenderer';
import { FlowerLink, preloadFlowerGL } from '../../gl/flowers/flowerLink';
import { SPECIES, type FlowerSpecies } from '../../effects/flowers/species';
import { glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import { THRESHOLDS } from '../../gestures/gestureConfig';
import type { RitualStage } from '../../gestures/GestureEngine';
import { LM } from '../../vision/types';
import { TiaraEffect } from '../ritual/TiaraEffect';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Flower {
  species: number;
  /** displayed openness 0..1 (eases toward `target`) */
  bloom: number;
  /** openness earned by twirling the wand */
  target: number;
  bornAt: number;
  pos: Vec2 | null;
  R: number;
  bloomedAt: number | null;
  fading: number | null;
  transition: { from: number; fromBloom: number; t0: number } | null;
  transforms: number;
  /** when the closed bud last "peeked" open to show its new species */
  peekAt: number;
}

const TRANSITION_MS = 850;
/** after the bloom, the clap sound plays; the tiara listens only after it */
const CLAP_DELAY_MS = 700;
const CROWN_LISTEN_MS = 600;

export const RITUAL_STEPS = ['Summon Wand', 'Summon Flower', 'Transform Flower', 'Bloom Flower', 'Create Royal Tiara'] as const;

/**
 * THE ENCHANTED FLOWER RITUAL — one continuous performance:
 *
 *  A. Wand hand: draw a circle with the index finger → the royal wand appears (shared WandSystem).
 *  B. Flower hand: open palm → a closed bud appears above it and follows it.
 *  C. Sweep the wand across the bud → it transforms into the next species (12).
 *  D. Point the wand at the flower and twirl it → the flower unfolds, gradually.
 *  E. A clap *sound effect* plays; then bring both palms together and hold →
 *     petals explode, swirl around the head and gather into a tiara on it.
 *
 * Each stage only listens for its own gesture (`gestures.ritualStage`), so a
 * later gesture can never fire early, and the clap sound can never start the
 * tiara (the tiara needs the visual two-palm gesture).
 */
export class RitualTrick implements Trick {
  readonly id = 'ritual' as const;
  readonly usesWand = true;
  stage: RitualStage = 'wand';
  private f: Flower | null = null;
  private posF = new VecFilter(2.6, 0.06);
  private handLen = 0;
  private main = new FlowerRenderer();
  private prev = new FlowerRenderer();
  /** the same two flowers in real 3D on the WebGL layer (the 2D ones are the fallback) */
  private glMain: FlowerLink | null = null;
  private glPrev: FlowerLink | null = null;
  private nextSpecies = 0;
  readonly tiara = new TiaraEffect();
  private clapAt: number | null = null;
  private crownFrom = 0;
  private aimed = false;

  get speciesName() {
    return this.f && this.f.fading === null ? SPECIES[this.f.species].name : null;
  }
  /** the species shown now, or the one the next bud will be */
  get currentSpecies() {
    const i = this.f && this.f.fading === null ? this.f.species : this.nextSpecies;
    return { index: i, id: SPECIES[i].id, name: SPECIES[i].name, live: !!(this.f && this.f.fading === null) };
  }
  /** choose the species (picker / command): transforms the flower, or sets the next bud */
  chooseSpecies(ctx: FrameContext, index: number) {
    if (this.f && this.f.fading === null) {
      if (this.f.species === index) return true;
      return this.transform(ctx, index);
    }
    this.nextSpecies = index;
    return true;
  }
  get isAimed() {
    return this.aimed;
  }
  get flowerPos() {
    return this.f?.pos ?? null;
  }
  get bloomProgress() {
    return this.f?.target ?? 0;
  }

  /** index into RITUAL_STEPS of the stage the performer is on */
  get stepIndex(): number {
    switch (this.stage) {
      case 'wand':
        return 0;
      case 'bud':
        return 1;
      case 'flower':
        return this.f && (this.f.transforms > 0 || this.f.target > 0.04) ? 3 : 2;
      default:
        return 4;
    }
  }

  enter(ctx: FrameContext) {
    ctx.gestures.ritualStage = this.stage;
    preloadFlowerGL();
  }
  exit(ctx: FrameContext) {
    ctx.gestures.ritualStage = 'done';
    this.glMain?.dispose();
    this.glPrev?.dispose();
    this.glMain = this.glPrev = null;
  }
  private hideGL() {
    this.glMain?.hide();
    this.glPrev?.hide();
  }

  reset() {
    this.stage = 'wand';
    this.f = null;
    this.posF.reset();
    this.handLen = 0;
    this.tiara.reset();
    this.clapAt = null;
    this.nextSpecies = 0;
    this.hideGL();
  }

  private armWave = 0;

  /** Reset the ritual and put the wand away (used by the Reset button through ShowEngine). */
  restart(ctx: FrameContext) {
    this.reset();
    ctx.wand.dismiss(ctx.t);
    ctx.gestures.reset();
    ctx.gestures.ritualStage = 'wand';
  }

  private setStage(ctx: FrameContext, s: RitualStage) {
    this.stage = s;
    ctx.gestures.ritualStage = s;
  }

  /** transform the flower to another species (gesture or command) */
  transform(ctx: FrameContext, to?: number) {
    const f = this.f;
    if (!f || f.fading !== null || f.transition) return false;
    const from = f.species;
    f.species = to ?? (from + 1) % SPECIES.length;
    this.nextSpecies = f.species;
    f.transition = { from, fromBloom: f.bloom, t0: ctx.t };
    f.transforms++;
    f.peekAt = ctx.t;
    ctx.sfx('transform');
    if (f.pos) {
      this.sparkle(ctx, f.pos, f.R, 55, ['#ffffff', ...SPECIES[f.species].particles]);
      ctx.wand.power = 1;
    }
    ctx.gestures.note(`Transformed → ${SPECIES[f.species].name}`, ctx.t);
    ctx.fairy({ kind: 'flower-transform', species: SPECIES[f.species].name });
    return true;
  }

  // ---- direct actions (command API: assistants, tests). Each respects the ritual's order.
  commandSummonFlower(ctx: FrameContext): string | null {
    if (!ctx.wand.ready) return 'The wand must be summoned first.';
    if (this.f && this.f.fading === null) return 'A flower is already here.';
    this.summonBud(ctx);
    if (!this.f!.pos) this.f!.pos = { x: ctx.view.w * 0.65, y: ctx.view.h * 0.45 };
    this.f!.R = Math.max(this.f!.R, ctx.view.unit * 0.09);
    return null;
  }
  commandBloom(): string | null {
    if (!this.f || this.f.fading !== null) return 'There is no flower to bloom.';
    this.f.target = 1;
    return null;
  }
  commandCrown(ctx: FrameContext): string | null {
    if (this.stage !== 'crown') {
      if (this.f && this.f.fading === null && this.f.target >= 1) return 'The flower is still blooming — wait for the clap, then try again.';
      return 'The tiara comes after the flower has bloomed.';
    }
    this.startTiara(ctx, { x: ctx.view.w / 2, y: ctx.view.h * 0.7 });
    return null;
  }

  private summonBud(ctx: FrameContext) {
    this.f = { species: this.nextSpecies, bloom: 0, target: 0, bornAt: ctx.t, pos: null, R: 40, bloomedAt: null, fading: null, transition: null, transforms: 0, peekAt: -1e9 };
    this.posF.reset();
    this.handLen = 0;
    ctx.sfx('summon', 0.7);
    this.setStage(ctx, 'flower');
  }

  private startTiara(ctx: FrameContext, at: Vec2) {
    const colors: [string, string][] = [];
    const f = this.f;
    if (f && f.fading === null) {
      const sp = SPECIES[f.species];
      for (const l of sp.layers) colors.push([l.base, l.tip]);
      // the flower itself bursts into the storm
      if (f.pos) this.burst(ctx, f.pos, sp.layers[0]?.base ?? '#ff9ec4', sp.layers[0]?.tip ?? '#ffd6e8', 90);
      f.fading = ctx.t;
      ctx.gestures.flowerTarget = null;
    }
    this.tiara.start(ctx, at, colors);
    this.setStage(ctx, 'done');
  }

  update(ctx: FrameContext, active: boolean) {
    const { t } = ctx;
    this.tiara.update(ctx);
    if (!active) return;
    const wand = ctx.wand;

    // ---- A: the wand
    // the flower stage opens once the wand is fully formed (an early palm can't be swallowed)
    if (this.stage === 'wand' && wand.ready) this.setStage(ctx, 'bud');
    if (this.stage !== 'wand' && this.stage !== 'done' && !wand.active) {
      // the wand was put away mid-ritual: start over from the wand
      this.setStage(ctx, 'wand');
    }

    for (const e of ctx.events) {
      if (e.type === 'summon' && this.stage === 'bud' && wand.ready) this.summonBud(ctx);
      else if (e.type === 'stroke' && (this.stage === 'flower' || this.stage === 'crown')) this.transform(ctx);
      else if (e.type === 'palms' && this.stage === 'crown' && t >= this.crownFrom) this.startTiara(ctx, ctx.map(e.at));
    }

    const f = this.f;
    if (!f) return;
    if (f.fading !== null) {
      if (t - f.fading > 700) this.f = null;
      return;
    }

    // ---- B: the bud follows the open flower hand (and waits in the air when the hand leaves)
    const h = ctx.hands[ctx.settings.flowerHand];
    // it rides only on an open palm, so a hand that is closed — or the wand hand briefly
    // mislabelled as the flower hand — can't drag it away
    const open = h && !h.stale && (h.features.shape === 'open' || h.features.shape === 'spread');
    let carrying = !!open;
    if (h && !h.stale && !open && f.pos && this.handLen > 0) {
      // a relaxed or half-closed flower hand still holds the flower, as long as
      // it is the same hand (near where the flower sits), not the wand hand
      const near = Math.hypot(ctx.map(h.palm).x - f.pos.x, ctx.map(h.palm).y - f.pos.y);
      carrying = near < ctx.view.len(this.handLen) * 3.2;
    }
    if (h && carrying && this.stage !== 'done') {
      const up = { x: h.lm[LM.MIDDLE_MCP].x - h.lm[LM.WRIST].x, y: h.lm[LM.MIDDLE_MCP].y - h.lm[LM.WRIST].y };
      const ul = Math.hypot(up.x, up.y) || 1;
      // in-picture hand size: steadier than palmSize (whose depth part swings as the hand tilts)
      this.handLen = lerp(this.handLen || ul, ul, 0.25);
      const R = this.handLen * (0.6 + 0.35 * f.bloom);
      // the flower sits on the fingertips: its base just above the middle fingertip line
      const lift = this.handLen * 1.05 + R * 0.7;
      const anchor = { x: h.palm.x + (up.x / ul) * lift, y: h.palm.y + (up.y / ul) * lift };
      f.pos = this.posF.filter(ctx.map(anchor), t);
      f.R = lerp(f.R, ctx.view.len(R), 0.2);
      ctx.gestures.flowerTarget = { center: anchor, radius: Math.max(h.size * 0.95, 30) };
    }
    // (without the hand the flower simply waits where it was, floating — see render)

    // ---- D: twirl the wand at the flower to bloom it
    this.aimed = false;
    if (this.stage === 'flower' && f.pos && !f.transition && t - f.bornAt > 600) {
      this.aimed = wand.aimAt(f.pos, f.R, THRESHOLDS.twirl.aimTolerance);
      if (this.aimed && wand.twirl > 0) {
        f.target = Math.min(1, f.target + wand.twirl / THRESHOLDS.twirl.full);
        wand.power = Math.max(wand.power, 0.8);
        if (Math.random() < 0.6 * ctx.intensity) this.pollen(ctx, f, true);
      }
      // waving the whole arm (fast tip, no wand rotation) doesn't bloom anything:
      // after a while of that, the fairy suggests turning the wrist instead
      const speed = Math.hypot(wand.tipVelocity.x, wand.tipVelocity.y);
      if (f.target < 1 && speed > ctx.view.unit * 0.9 && wand.twirl === 0) this.armWave += ctx.dt;
      else this.armWave = Math.max(0, this.armWave - ctx.dt * 0.5);
      if (this.armWave > 1.6) {
        this.armWave = 0;
        ctx.fairy({ kind: 'rotate-wrist' });
      }
    }
    const rate = f.target > f.bloom ? 1.6 : 3;
    f.bloom = lerp(f.bloom, f.target, clamp(ctx.dt * rate));
    if (f.bloomedAt === null && f.target >= 1 && f.bloom > 0.96) {
      f.bloomedAt = t;
      ctx.sfx('bloom');
      ctx.gestures.note(`${SPECIES[f.species].name} bloomed`, t);
      if (f.pos) this.sparkle(ctx, f.pos, f.R, 80, ['#f3c969', ...SPECIES[f.species].particles]);
      this.clapAt = t + CLAP_DELAY_MS;
    }
    // ---- E: the clap sound effect, then wait for the palms
    if (this.clapAt !== null && t >= this.clapAt) {
      this.clapAt = null;
      ctx.sfx('clap');
      ctx.gestures.palms.reset();
      this.crownFrom = t + CROWN_LISTEN_MS;
      this.setStage(ctx, 'crown');
    }
    if (f.transition && t - f.transition.t0 > TRANSITION_MS) f.transition = null;
    if (f.pos && f.bloom > 0.35 && Math.random() < 0.45 * ctx.intensity) this.pollen(ctx, f, false);
    // a gentle shimmer of pollen around the bud
    if (f.pos && f.bloom < 0.35 && Math.random() < 0.18 * ctx.intensity) this.pollen(ctx, f, false);
  }

  private pollen(ctx: FrameContext, f: Flower, rising: boolean) {
    const sp = SPECIES[f.species];
    const p = f.pos!;
    ctx.particles.spawn({
      sprite: glowSprite(Math.random() < 0.6 ? '#f3c969' : pick(sp.particles)),
      x: p.x + rand(-f.R * 0.5, f.R * 0.5),
      y: p.y + rand(-f.R * 0.4, f.R * 0.2),
      vx: rand(-15, 15),
      vy: rising ? rand(-70, -30) : rand(-40, -12),
      size: rand(3, 8),
      max: rand(1.2, 2.4),
      turb: 30,
      drag: 0.3,
      twinkle: 8,
    });
  }

  private burst(ctx: FrameContext, p: Vec2, base: string, tip: string, n: number) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(60, 320);
      ctx.particles.spawn({
        sprite: petalSprite(base, tip),
        additive: false,
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 80,
        gravity: 60,
        drag: 1.1,
        size: rand(10, 20),
        max: rand(1.6, 2.8),
        flutter: 0.8,
        vrot: rand(-4, 4),
        turb: 70,
      });
    }
  }

  private sparkle(ctx: FrameContext, p: Vec2, R: number, n: number, colors: string[]) {
    for (let i = 0; i < n * ctx.intensity; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(40, 220);
      ctx.particles.spawn({
        sprite: Math.random() < 0.5 ? starSprite(pick(colors)) : glowSprite(pick(colors)),
        x: p.x + Math.cos(a) * R * 0.3,
        y: p.y + Math.sin(a) * R * 0.3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 2,
        size: rand(6, 16),
        max: rand(0.7, 1.5),
        vrot: rand(-3, 3),
      });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    this.tiara.render(g, ctx);
    const f = this.f;
    if (!active || !f || !f.pos) {
      this.hideGL();
      return;
    }
    const { t } = ctx;
    const time = t / 1000;
    const dpr = ctx.view.dpr;
    const appear = easeOutBack(clamp((t - f.bornAt) / 800));
    const fade = f.fading !== null ? 1 - clamp((t - f.fading) / 600) : 1;
    const R = f.R * appear;
    if (R < 2) {
      this.hideGL();
      return;
    }
    const sp = SPECIES[f.species];
    const hand = ctx.hands[ctx.settings.flowerHand];
    const pos = hand && !hand.stale && (hand.features.shape === 'open' || hand.features.shape === 'spread') ? f.pos : { x: f.pos.x, y: f.pos.y + Math.sin(time * 1.6) * R * 0.06 };

    if (this.aimed && ctx.wand.twirl > 0) ctx.wand.beam(g, pos, 0.8, time);
    radialGlow(g, pos.x, pos.y, R * (2 + f.bloom), sp.glow, (0.16 + 0.28 * f.bloom + (this.aimed ? 0.12 : 0)) * fade);
    if (f.bloomedAt !== null) radialGlow(g, pos.x, pos.y, R * 1.4, '#f3c969', (0.2 + 0.1 * Math.sin(time * 3)) * fade);

    // a closed bud briefly "peeks" open after a transformation, so its new
    // species (colour, petal form, centre) is recognisable before it blooms
    const peek = 0.45 * Math.sin(Math.PI * clamp((t - f.peekAt - TRANSITION_MS * 0.5) / 1600));
    const shown = f.bloom < 0.45 && peek > 0 ? Math.max(f.bloom, peek) : f.bloom;
    const pose = { bloom: shown, spin: time * 0.25, roll: Math.sin(time * 0.9) * 0.06, time, stem: true, detail: true };
    const blit = (canvas: HTMLCanvasElement, alpha: number, scale: number) => {
      const s = (canvas.width / dpr) * scale;
      g.globalAlpha = alpha * fade;
      g.drawImage(canvas, pos.x - s / 2, pos.y - s / 2, s, s);
      g.globalAlpha = 1;
    };
    this.glMain ??= new FlowerLink();
    this.glPrev ??= new FlowerLink();
    // a flower in 3D when the WebGL layer is up, else the 2D drawing
    const draw = (link: FlowerLink, r2d: FlowerRenderer, species: FlowerSpecies, bloom: number, alpha: number, scale: number) => {
      if (link.canDraw(species)) {
        link.update(species, { x: pos.x, y: pos.y, R: R * scale, bloom, spin: pose.spin, roll: pose.roll, time, stem: true, alpha: alpha * fade });
      } else {
        link.hide();
        blit(r2d.render(species, R * dpr, { ...pose, bloom }), alpha, scale);
      }
    };
    if (f.transition) {
      // the old flower folds and shrinks into light while the new one grows out of it
      const k = clamp((t - f.transition.t0) / TRANSITION_MS);
      const from = SPECIES[f.transition.from];
      draw(this.glPrev, this.prev, from, f.transition.fromBloom * (1 - k), 1 - k, 1 - k * 0.45);
      draw(this.glMain, this.main, sp, shown * clamp(k * 1.3), k, 0.55 + 0.45 * easeOutBack(k));
      radialGlow(g, pos.x, pos.y, R * 1.8, '#ffffff', Math.sin(k * Math.PI) * 0.85 * fade);
    } else {
      this.glPrev.hide();
      draw(this.glMain, this.main, sp, shown, 1, 1);
    }
    if (f.bloom < 0.3) radialGlow(g, pos.x, pos.y - R * 0.2, R * 0.6, '#fff4d6', 0.22 * (0.6 + 0.4 * Math.sin(time * 4)) * fade);
    if (this.stage === 'flower' || this.stage === 'crown') this.renderSpeciesLabel(g, ctx, sp, pos, R, fade);
  }

  /** "✿ PINK LILY" above the flower: always the species actually being drawn */
  private renderSpeciesLabel(g: CanvasRenderingContext2D, ctx: FrameContext, sp: FlowerSpecies, pos: Vec2, R: number, fade: number) {
    const fs = clamp(ctx.view.unit * 0.026, 12, 18);
    const text = `✿ ${sp.name.toUpperCase()}`;
    g.save();
    g.font = `600 ${fs}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    const w = g.measureText(text).width + fs * 1.4;
    const h = fs * 1.7;
    const x = clamp(pos.x - w / 2, 6, ctx.view.w - w - 6);
    const y = clamp(pos.y - R * 1.35 - h, 6, ctx.view.h - h - 6);
    g.globalAlpha = 0.92 * fade;
    g.fillStyle = 'rgba(16,8,34,0.72)';
    g.strokeStyle = sp.glow;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(x, y, w, h, h / 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#fff3d6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + h / 2 + 1);
    g.restore();
  }

  status(ctx: FrameContext): TrickStatus {
    const step = this.stepIndex;
    const cur = this.currentSpecies;
    const species = cur.name;
    const speciesLive = cur.live;
    const wandSide = ctx.settings.wandHand;
    const flowerSide = ctx.settings.flowerHand;
    const f0 = this.f && this.f.fading === null ? this.f : null;
    const focus = f0?.pos ? { x: f0.pos.x, y: f0.pos.y, r: f0.R } : null;
    const base = { step, species, speciesLive, focus };
    switch (this.stage) {
      case 'wand': {
        // either hand may draw the circle (the flower then goes to the other one)
        const h = ctx.hands[wandSide] ?? ctx.hands[wandSide === 'left' ? 'right' : 'left'];
        if (ctx.wand.phase === 'materialising') return { ...base, text: 'The wand is materialising…', progress: 1 };
        const expect = { side: wandSide, shapes: ['point' as const], label: `${wandSide} index finger: draw a circle` };
        if (!h) return { ...base, expect, text: 'Raise one hand, palm toward the camera', progress: null };
        if (!ctx.wand.pointer) return { ...base, expect, text: 'Point one index finger up, like a wand', progress: null };
        return { ...base, expect, text: 'Draw a full circle in the air with your fingertip…', progress: ctx.wand.progress };
      }
      case 'bud': {
        if (!ctx.wand.ready) return { ...base, text: 'The wand is materialising…', progress: 1 };
        const h = ctx.hands[flowerSide];
        const expect = { side: flowerSide, shapes: ['open' as const, 'spread' as const], label: `${flowerSide} palm open` };
        if (!h) return { ...base, expect, text: `Wand ready ✦ Now show your ${flowerSide} hand, palm open`, progress: null };
        return { ...base, expect, text: `Hold your ${flowerSide} palm open to summon a bud…`, progress: ctx.gestures.holdProgress };
      }
      case 'flower': {
        const f = this.f!;
        if (f.transition) return { ...base, text: `Transforming into ${SPECIES[f.species].name}…`, progress: null };
        const bloomHint = this.aimed ? 'Twirl the wand to open it…' : 'Point the wand at the flower and twirl your wrist to bloom it';
        if (step === 2) return { ...base, text: `A closed ${SPECIES[f.species].name} bud ✦ Sweep the wand across it to change species — or ${bloomHint.toLowerCase()}`, progress: null };
        return { ...base, text: `${bloomHint} (sweep across it to change species)`, progress: f.target };
      }
      case 'crown': {
        const p = ctx.gestures.palms;
        if (!ctx.hands.left || !ctx.hands.right) return { ...base, text: 'In full bloom ✿ Show both hands, then bring your palms together', progress: null };
        if (!p.isArmed) return { ...base, text: 'Hold your hands apart, then bring both palms together', progress: null };
        return { ...base, text: 'Bring both palms together and hold them there…', progress: p.progress };
      }
      default: {
        const s = this.tiara.elapsed(ctx.t);
        if (s !== null && !this.tiara.formed) return { ...base, text: 'Petals are swirling around you…', progress: clamp(s / 4) };
        return { ...base, text: 'Your royal floral tiara ♛  (Reset to perform the ritual again)', progress: null, done: true };
      }
    }
  }
}
