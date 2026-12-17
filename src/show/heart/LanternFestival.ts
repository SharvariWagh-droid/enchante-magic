/**
 * THE FLOATING LANTERN FESTIVAL (inside Heart). Raise both open palms (apart,
 * not a hand-heart): a paper lantern appears between them and its flame
 * catches. Slowly lift your hands: it slips free and floats up, and the world
 * behind you becomes a real starry night (NASA photos of the Florida coast)
 * filling with hundreds of lanterns rising at every depth — tiny blurred ones
 * far away behind you, big glowing ones drifting past in front — flickering
 * softly. Raise both palms again to send another wish. Two fists: the
 * festival fades.
 */
import { clamp, rand, type Vec2 } from '../../core/math';
import { glowSprite, starSprite } from '../../effects/sprites';
import { palmFacing, palmNormal } from '../../gestures/palmOrientation';
import type { TrackedHand } from '../../vision/types';
import type { FrameContext } from '../types';
import { drawFlame, LANTERN_VARIANTS, LH, LW, lanternSprite } from './lanternArt';

const TAU = Math.PI * 2;
const SHOW_S = 0.6;
const LIFT = 1.2; // hand sizes
const FISTS_S = 0.8;
const PHOTOS = ['night-dunes.webp', 'night-sea-oats.webp'];

interface Sky {
  x: number; // 0..1 of width
  y: number; // 0..1 of height
  z: number; // 0 far … 1 near
  vi: number;
  speed: number; // heights per second
  sway: number;
  ph: number;
  fl: number;
}

interface Hero {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  vi: number;
  t0: number;
  ph: number;
}

export type LanternPhase = 'idle' | 'held';

export class LanternFestival {
  phase: LanternPhase = 'idle';
  festK = 0;
  festival = false;
  wishes = 0;
  private hold = 0;
  private fistHold = 0;
  private lostFor = 0;
  private startY = 0;
  lift = 0;
  private held: Hero | null = null;
  private heroes: Hero[] = [];
  private sky: Sky[] = [];
  private photos: (HTMLImageElement | null)[] = [null, null];
  private ready = [false, false];
  private lit = 0;
  /** after a release, the hands must drop or close before the next lantern */
  private armed = true;

  get busy() {
    return this.phase === 'held' || this.hold > 0.15;
  }

  reset() {
    this.phase = 'idle';
    this.festK = 0;
    this.festival = false;
    this.held = null;
    this.heroes = [];
    this.sky = [];
    this.hold = this.fistHold = 0;
    this.wishes = 0;
  }

  // commands
  commandShow(ctx: FrameContext): string | null {
    if (this.phase === 'held') return 'A lantern is already in your hands.';
    const L = ctx.hands.left;
    const R = ctx.hands.right;
    const mid = L && R ? this.mid(ctx, L, R) : { x: ctx.view.w / 2, y: ctx.view.h * 0.62 };
    this.appear(ctx, mid, ctx.view.unit * 0.12);
    return null;
  }
  commandRelease(ctx: FrameContext): string | null {
    if (this.phase !== 'held') this.commandShow(ctx);
    this.release(ctx);
    return null;
  }
  commandEnd(ctx: FrameContext): string | null {
    if (!this.festival && this.phase === 'idle') return 'There is no festival to end.';
    this.end(ctx);
    return null;
  }

  private mid(ctx: FrameContext, L: TrackedHand, R: TrackedHand): Vec2 {
    const a = ctx.map(L.palm);
    const b = ctx.map(R.palm);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private appear(ctx: FrameContext, at: Vec2, size: number) {
    this.phase = 'held';
    this.held = { x: at.x, y: at.y, vx: 0, vy: 0, size, vi: this.wishes % LANTERN_VARIANTS, t0: ctx.t, ph: rand(0, TAU) };
    this.startY = at.y;
    this.lift = 0;
    this.lit = 0;
    this.lostFor = 0;
    ctx.sfx('lantern');
    ctx.fairy({ kind: 'lantern', beat: this.festival ? 'wish' : 'appear' });
    this.loadPhotos();
  }

  private release(ctx: FrameContext) {
    const h = this.held;
    if (!h) return;
    h.vy = -ctx.view.unit * 0.09;
    h.vx = rand(-8, 8);
    h.t0 = ctx.t;
    this.heroes.push(h);
    this.held = null;
    this.phase = 'idle';
    this.hold = 0;
    this.wishes++;
    this.armed = false;
    ctx.sfx('festival');
    for (let i = 0; i < 26 * ctx.intensity; i++) {
      const a = rand(0, TAU);
      ctx.particles.spawn({ sprite: starSprite('#ffd27a'), x: h.x, y: h.y, vx: Math.cos(a) * rand(20, 120), vy: Math.sin(a) * rand(20, 120) - 30, drag: 1.6, size: rand(4, 9), max: rand(0.8, 1.6), twinkle: 10 });
    }
    if (!this.festival) {
      this.festival = true;
      ctx.fairy({ kind: 'lantern', beat: 'release' });
      // the sky fills over a few seconds: lanterns start below and rise
      const n = Math.round(70 + 170 * ctx.intensity);
      this.sky = [];
      for (let i = 0; i < n; i++) this.sky.push(this.newSky(rand(1.02, 2.4)));
    }
  }

  private end(ctx: FrameContext) {
    this.festival = false;
    this.phase = 'idle';
    if (this.held) {
      this.heroes.push(this.held);
      this.held = null;
    }
    ctx.sfx('stars', 0.6);
    ctx.fairy({ kind: 'lantern', beat: 'bye' });
  }

  private newSky(y: number): Sky {
    const z = Math.pow(Math.random(), 2.2);
    return { x: rand(-0.05, 1.05), y, z, vi: Math.floor(rand(0, LANTERN_VARIANTS)), speed: rand(0.025, 0.05) * (0.6 + 0.8 * z), sway: rand(0.004, 0.012), ph: rand(0, TAU), fl: rand(1.5, 4) };
  }

  private loadPhotos() {
    PHOTOS.forEach((f, i) => {
      if (this.photos[i]) return;
      const img = new Image();
      img.src = `${import.meta.env.BASE_URL}lanterns/${f}`;
      this.photos[i] = img;
      img.decode().then(
        () => (this.ready[i] = true),
        () => (this.photos[i] = null),
      );
    });
  }

  update(ctx: FrameContext, active: boolean, blocked: boolean) {
    const { dt, t } = ctx;
    const v = ctx.view;
    if (active) {
      const L = ctx.hands.left && !ctx.hands.left.stale ? ctx.hands.left : null;
      const R = ctx.hands.right && !ctx.hands.right.stale ? ctx.hands.right : null;
      const openUp = (h: TrackedHand | null): h is TrackedHand => !!h && (h.features.shape === 'open' || h.features.shape === 'spread') && palmFacing(palmNormal(h.lm, h.side)) !== 'down';
      const two = openUp(L) && openUp(R);
      if (!two) this.armed = true;
      if (this.phase === 'idle') {
        const apart = this.armed && two && Math.hypot(L!.palm.x - R!.palm.x, L!.palm.y - R!.palm.y) > (L!.size + R!.size) * 0.65;
        this.hold = apart && !blocked ? this.hold + dt : Math.max(0, this.hold - dt * 2);
        if (this.hold >= SHOW_S) {
          const m = this.mid(ctx, L!, R!);
          this.appear(ctx, { x: m.x, y: m.y - v.len((L!.size + R!.size) / 2) * 0.4 }, this.sizeFor(ctx, L!, R!));
        }
      } else if (this.phase === 'held' && this.held) {
        const h = this.held;
        if (L && R) {
          this.lostFor = 0;
          const m = this.mid(ctx, L, R);
          const hs = v.len((L.size + R.size) / 2);
          const tx = m.x;
          const ty = m.y - hs * 0.4;
          h.x += (tx - h.x) * Math.min(1, dt * 12);
          h.y += (ty - h.y) * Math.min(1, dt * 12);
          h.size += (this.sizeFor(ctx, L, R) - h.size) * Math.min(1, dt * 6);
          this.lift = Math.max(0, (this.startY - ty) / hs);
          // lifting the hands: the lantern pulls upward and slips free
          if (this.lift >= LIFT) this.release(ctx);
          else if (t - h.t0 > 6000 && this.lift < 0.3 && Math.random() < dt * 0.25) ctx.fairy({ kind: 'lantern', beat: 'hint-lift' });
        } else {
          // the hands dropped: it slips away and floats up on its own (forgiving)
          this.lostFor += dt;
          if (this.lostFor > 1.2) this.release(ctx);
        }
      }
      // two fists end the festival
      const fists = !!L && !!R && L.features.shape === 'fist' && R.features.shape === 'fist';
      this.fistHold = fists && (this.festival || this.phase === 'held') ? this.fistHold + dt : 0;
      if (this.fistHold >= FISTS_S) {
        this.fistHold = 0;
        this.end(ctx);
      }
    } else if (this.festival || this.phase === 'held') {
      this.festival = false;
      this.phase = 'idle';
      this.held = null;
    }

    this.lit = clamp(this.lit + dt * 1.2);
    this.festK = clamp(this.festK + dt * (this.festival ? 0.35 : -0.6));
    for (const h of this.heroes) {
      h.y += h.vy * dt;
      h.x += (h.vx + Math.sin((t - h.t0) / 900 + h.ph) * 12) * dt;
      h.vy = Math.max(-v.unit * 0.16, h.vy - v.unit * 0.02 * dt);
      h.size *= 1 - dt * 0.06;
    }
    this.heroes = this.heroes.filter((h) => h.y > -h.size * 3);
    for (const s of this.sky) {
      s.y -= s.speed * dt;
      s.x += Math.sin(t / 1000 * 0.4 + s.ph) * s.sway * dt;
      if (s.y < -0.15) {
        if (this.festival) Object.assign(s, this.newSky(rand(1.05, 1.3)));
      }
    }
    if (!this.festival && this.festK <= 0) this.sky = this.sky.filter((s) => s.y > -0.15);
    // embers drifting up from the held lantern
    if (this.held && Math.random() < dt * 6 * ctx.intensity) ctx.particles.spawn({ sprite: glowSprite('#ffb347'), x: this.held.x + rand(-4, 4), y: this.held.y, vy: rand(-60, -20), vx: rand(-10, 10), size: rand(3, 6), max: rand(0.6, 1.2), alpha: 0.8 });
  }

  private sizeFor(ctx: FrameContext, L: TrackedHand, R: TrackedHand) {
    const d = Math.hypot(ctx.map(L.palm).x - ctx.map(R.palm).x, ctx.map(L.palm).y - ctx.map(R.palm).y);
    return clamp(d * 0.42, ctx.view.unit * 0.08, ctx.view.unit * 0.2);
  }

  /** the night sky + the far lanterns, behind the person */
  renderBehind(g: CanvasRenderingContext2D, ctx: FrameContext): boolean {
    if (this.festK <= 0.001) return false;
    const v = ctx.view;
    const s = ctx.t / 1000;
    g.save();
    g.globalAlpha = this.festK;
    const cycle = 30;
    const ph = (s % (cycle * 2)) / cycle;
    const which = ph < 1 ? 0 : 1;
    const fade = clamp(((ph % 1) - 0.85) / 0.15);
    const draw = (i: number, a: number) => {
      const img = this.photos[i];
      if (!img || !this.ready[i] || a <= 0) return false;
      const z = 1.05 + 0.04 * ((s % cycle) / cycle);
      const sc = Math.max(v.w / img.naturalWidth, v.h / img.naturalHeight) * z;
      g.globalAlpha = this.festK * a;
      g.drawImage(img, (v.w - img.naturalWidth * sc) / 2, (v.h - img.naturalHeight * sc) / 2, img.naturalWidth * sc, img.naturalHeight * sc);
      return true;
    };
    if (!draw(which, 1)) {
      const gr = g.createLinearGradient(0, 0, 0, v.h);
      gr.addColorStop(0, '#05060f');
      gr.addColorStop(1, '#1d1420');
      g.fillStyle = gr;
      g.fillRect(0, 0, v.w, v.h);
    }
    draw(1 - which, fade);
    // the lanterns warm the whole sky a little
    g.globalAlpha = this.festK;
    g.globalCompositeOperation = 'soft-light';
    const wg = g.createLinearGradient(0, v.h, 0, 0);
    wg.addColorStop(0, 'rgba(255,150,60,0.7)');
    wg.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = wg;
    g.fillRect(0, 0, v.w, v.h);
    g.globalCompositeOperation = 'source-over';
    for (const l of this.sky) if (l.z < 0.6) this.drawSky(g, ctx, l);
    g.restore();
    return true;
  }

  private drawSky(g: CanvasRenderingContext2D, ctx: FrameContext, l: Sky) {
    const v = ctx.view;
    const s = ctx.t / 1000;
    const h = v.unit * (0.012 + 0.13 * l.z * l.z + 0.02 * l.z);
    const x = l.x * v.w;
    const y = l.y * v.h;
    const flick = 0.82 + 0.18 * Math.sin(s * l.fl + l.ph) * Math.sin(s * l.fl * 2.3);
    let a = this.festK * (0.55 + 0.45 * l.z);
    // near lanterns turn see-through while they drift across the face
    if (l.z >= 0.6 && ctx.head) {
      const hc = ctx.map(ctx.head.center);
      const hr = v.len(ctx.head.width) * 0.9 + h * 0.5;
      a *= 0.25 + 0.75 * clamp((Math.hypot(x - hc.x, y - hc.y) - hr) / (hr * 0.5));
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a * 0.5 * flick;
    const gs = h * 3.2;
    g.drawImage(glowSprite('#ff9a3c'), x - gs / 2, y - gs / 2 + h * 0.2, gs, gs);
    g.globalCompositeOperation = 'source-over';
    if (h < 7) {
      // far away: just a warm point of light
      g.globalAlpha = a * flick;
      g.fillStyle = '#ffd08a';
      g.beginPath();
      g.arc(x, y, Math.max(0.8, h * 0.35), 0, TAU);
      g.fill();
    } else {
      g.globalAlpha = a * (0.85 + 0.15 * flick);
      const w = (h * LW) / LH;
      g.drawImage(lanternSprite(l.vi, l.z < 0.35), x - w / 2, y - h / 2, w, h);
    }
    g.restore();
  }

  private drawHero(g: CanvasRenderingContext2D, ctx: FrameContext, h: Hero, alpha: number) {
    const s = ctx.t / 1000;
    const H = h.size * 1.45;
    const W = (H * LW) / LH;
    const flick = 0.85 + 0.15 * Math.sin(s * 9 + h.ph) * Math.sin(s * 3.1);
    const sway = Math.sin(s * 1.3 + h.ph) * 0.05;
    g.save();
    g.translate(h.x, h.y);
    g.rotate(sway);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * 0.55 * flick * this.lit;
    const gs = H * 3;
    g.drawImage(glowSprite('#ff9a3c'), -gs / 2, -gs / 2 + H * 0.15, gs, gs);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = alpha * (0.35 + 0.65 * this.lit);
    g.drawImage(lanternSprite(h.vi), -W / 2, -H / 2, W, H);
    drawFlame(g, 0, H / 2 - H * 0.105, H * 0.1, s + h.ph, alpha * this.lit);
    g.restore();
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext) {
    // the near lanterns drift in front of the person
    if (this.festK > 0) for (const l of this.sky) if (l.z >= 0.6) this.drawSky(g, ctx, l);
    for (const h of this.heroes) this.drawHero(g, ctx, h, 1);
    if (this.held) this.drawHero(g, ctx, this.held, clamp((ctx.t - this.held.t0) / 500));
  }

  get heldPos() {
    return this.held ? { x: this.held.x, y: this.held.y, r: this.held.size } : null;
  }
  get skyCount() {
    return this.sky.length;
  }
  get holdProgress() {
    return clamp(this.hold / SHOW_S);
  }
  get liftProgress() {
    return clamp(this.lift / LIFT);
  }
}
