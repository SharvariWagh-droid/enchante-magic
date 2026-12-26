/**
 * FIRE — the Phoenix Awakening. Circle the casting hand: the room becomes a
 * volcano at night, lava running down its flanks and a vortex of fire behind
 * you. Cut through it: it splits open and IGNARA, the volcano's own phoenix
 * (crimson and molten gold, the fire kingdom's creature only), rises out of
 * the lava with her wings raised, loops the volcano, cries in a ring of fire,
 * sweeps low over you in a rain of warm sparks and soars away into the night.
 *
 * (Before, this kingdom summoned VORKHAL, the obsidian dragon: dragons now
 * belong to the water kingdom only, so every kingdom has its own creature.)
 */
import { realFlame } from '../../effects/fireTex';
import { clamp, easeInOutCubic, easeOutCubic, lerp, rand, type Vec2 } from '../../core/math';
import { emberSprite, flameTongue } from '../../effects/elementFx';
import { glowSprite } from '../../effects/sprites';
import { circleTurns, type PalmTrail } from './motion';
import { PhoenixLink, preloadPhoenixGL } from '../../gl/phoenix/phoenixLink';
import type { PhoenixPalette } from '../../gl/phoenix/PhoenixGL';
import type { AwakenFrame, AwakenScene } from './types';

const TAU = Math.PI * 2;
/** deterministic per-index noise in 0..1 */
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function bezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** flight timeline (seconds after IGNARA is out) */
const LOOP_S = 3.0;
const CRY_S = 2.0;
const CRY_AT = 0.45; // into the cry
const SWEEP_S = 2.4;

export class PhoenixFireScene implements AwakenScene {
  readonly element = 'fire' as const;
  readonly title: string;
  readonly subtitle: string;
  /** IGNARA is the volcano's crimson phoenix (?phoenix); PYRATHOS's painted fallback flies the Hat's golden one */
  private readonly palette: PhoenixPalette;
  constructor(o: { palette?: PhoenixPalette; title?: string; subtitle?: string } = {}) {
    this.palette = o.palette ?? 'inferno';
    this.title = o.title ?? 'IGNARA';
    this.subtitle = o.subtitle ?? 'The Volcano Phoenix · awakened';
  }
  readonly color = '#ff4a2a';
  readonly surgeS = 2.8;
  readonly needsCut = true;
  readonly emergeS = 2.4;
  readonly flightS = 9.6;
  readonly hint = 'Secret level: move your casting hand in a big circle!';

  private split = 0;
  private born = false;
  private cried = false;
  private pos: Vec2 = { x: 0, y: 0 };
  private heading = -Math.PI / 2;
  private moved = false;
  /** her pose this frame: wings raised (birth / cry), the cry itself, fade */
  private display = 0;
  private cry = 0;
  private alpha = 0;
  /** where her sparks rain down (the user's head, or the middle of the room) */
  private target: Vec2 = { x: 0, y: 0 };
  /** IGNARA in real 3D (WebGL), while she is on stage; a glow is the fallback */
  private gl: PhoenixLink | null = null;

  reset() {
    this.split = 0;
    this.born = false;
    this.cried = false;
    this.moved = false;
    this.display = 0;
    this.cry = 0;
    this.alpha = 0;
    this.gl?.dispose();
    this.gl = null;
  }

  progress(trail: PalmTrail, f: AwakenFrame) {
    return clamp(circleTurns(trail.samples, f.ctx.view.unit) / 1.25);
  }

  private centre(f: AwakenFrame): Vec2 {
    return { x: f.ctx.view.w / 2, y: f.ctx.view.h * 0.42 };
  }

  private ringR(f: AwakenFrame) {
    return f.ctx.view.unit * 0.36;
  }

  private hang(f: AwakenFrame): Vec2 {
    const v = f.ctx.view;
    return { x: v.w * 0.5, y: v.h * 0.24 };
  }

  /**
   * IGNARA's flight, in seconds since she appeared (emerge + flight): where she
   * is, how high her wings are raised (display), her cry and her fade.
   */
  private path(f: AwakenFrame, e: number): { p: Vec2; display: number; cry: number; alpha: number } {
    const v = f.ctx.view;
    const c = this.centre(f);
    const h = this.hang(f);
    if (e < this.emergeS) {
      // she rises out of the split, wings raised, as if born from the lava
      const q = easeOutCubic(e / this.emergeS);
      return { p: { x: c.x, y: lerp(c.y + v.h * 0.14, c.y - v.h * 0.06, q) }, display: 1, cry: 0, alpha: clamp(e / 0.4) };
    }
    let s = e - this.emergeS;
    if (s < LOOP_S) {
      // one great loop over the volcano
      const q = easeInOutCubic(s / LOOP_S);
      const a = -Math.PI / 2 - q * TAU;
      const start = { x: c.x, y: c.y - v.h * 0.06 };
      const ring = { x: h.x + Math.cos(a) * v.w * 0.33, y: h.y + v.h * 0.12 + Math.sin(a) * v.h * 0.13 };
      const blend = clamp(q * 4) * (1 - clamp((q - 0.8) / 0.2));
      const end = clamp((q - 0.8) / 0.2);
      return {
        p: { x: lerp(lerp(start.x, ring.x, blend), h.x, end), y: lerp(lerp(start.y, ring.y, blend), h.y, end) },
        display: 1 - clamp(q * 5) + end,
        cry: 0,
        alpha: 1,
      };
    }
    s -= LOOP_S;
    if (s < CRY_S) {
      // she faces you, wings high, and cries: a ring of fire rolls out of her
      const cry = clamp((s - CRY_AT + 0.1) / 0.15) * (1 - clamp((s - CRY_S + 0.35) / 0.3));
      return { p: { x: h.x, y: h.y + Math.sin(s * 3) * v.h * 0.008 }, display: 1, cry, alpha: 1 };
    }
    s -= CRY_S;
    if (s < SWEEP_S) {
      // a low sweep over your head, raining warm sparks, and up the other side
      const q = easeInOutCubic(s / SWEEP_S);
      const T = this.target;
      return {
        p: bezier(h, { x: v.w * 0.02, y: v.h * 0.3 }, { x: lerp(v.w * 0.2, T.x, 0.5), y: T.y - v.h * 0.2 }, { x: v.w * 0.82, y: v.h * 0.3 }, q),
        display: 0,
        cry: 0,
        alpha: 1,
      };
    }
    s -= SWEEP_S;
    const rest = Math.max(0.5, this.flightS - LOOP_S - CRY_S - SWEEP_S);
    const q = easeInOutCubic(clamp(s / rest));
    // and away, high over the volcano and out of the night sky
    return { p: bezier({ x: v.w * 0.82, y: v.h * 0.3 }, { x: v.w * 0.95, y: v.h * 0.1 }, { x: v.w * 0.6, y: -v.h * 0.05 }, { x: v.w * 0.3, y: -v.h * 0.35 }, q), display: 0, cry: 0, alpha: 1 - clamp((q - 0.65) / 0.35) };
  }

  /** world px per bird unit: she grows out of the lava, and is biggest as she sweeps over you */
  private size(f: AwakenFrame, e: number) {
    const u = f.ctx.view.unit * 0.36;
    if (e < this.emergeS) return u * lerp(0.45, 1, easeOutCubic(e / this.emergeS));
    const s = e - this.emergeS - LOOP_S - CRY_S;
    const near = s > 0 && s < SWEEP_S ? Math.sin((s / SWEEP_S) * Math.PI) * 0.55 : 0;
    return u * (1 + near);
  }

  update(f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    const k = ctx.intensity;
    const c = this.centre(f);
    const R = this.ringR(f);
    const v = ctx.view;
    // load the 3D phoenix while the vortex burns, so she is ready to rise out of it
    if (phase === 'surge' || phase === 'cut' || phase === 'split') preloadPhoenixGL();
    if (phase !== 'emerge' && phase !== 'flight' && this.gl) {
      this.gl.dispose();
      this.gl = null;
    }
    if (phase === 'split') this.split = easeInOutCubic(clamp(pt / 0.9));
    else if (phase === 'emerge' || phase === 'flight') this.split = 1;
    else if (phase === 'after' || phase === 'idle' || phase === 'tease') this.split = Math.max(0, this.split - ctx.dt);

    // ash and embers rise from the lava the whole time
    if (phase !== 'tease' && Math.random() < (1.4 * f.env + 0.1) * k) {
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: rand(0, v.w),
        y: v.h + 6,
        vx: rand(-20, 20),
        vy: rand(-160, -60),
        size: rand(3, 8),
        max: rand(2, 4),
        turb: 40,
        twinkle: 6,
      });
    }
    // embers spiral into the vortex while it burns
    if ((phase === 'surge' || phase === 'cut') && Math.random() < 0.9 * k) {
      const a = rand(0, TAU);
      const r = R * rand(1.1, 1.8);
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: c.x + Math.cos(a) * r,
        y: c.y + Math.sin(a) * r,
        vx: -Math.sin(a) * 140 - Math.cos(a) * 60,
        vy: Math.cos(a) * 140 - Math.sin(a) * 60,
        size: rand(4, 10),
        max: rand(0.8, 1.6),
        twinkle: 8,
      });
    }

    if (phase !== 'emerge' && phase !== 'flight') {
      this.alpha = 0;
      return;
    }
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    this.target = ctx.head ? ctx.map(ctx.head.center) : { x: v.w / 2, y: v.h * 0.55 };
    const w = this.path(f, e);
    const p = w.p;
    const dx = p.x - this.pos.x;
    const dy = p.y - this.pos.y;
    if (this.moved && Math.hypot(dx, dy) > 0.8) this.heading = Math.atan2(dy, dx);
    this.pos = p;
    this.moved = true;
    this.display = w.display;
    this.cry = w.cry;
    this.alpha = w.alpha;
    const S = this.size(f, e);
    if (!this.born) {
      // her birth: a fountain of fire out of the split
      this.born = true;
      ctx.sfx('phoenix', 1);
      ctx.sfx('whoosh', 0.8);
      for (let i = 0; i < Math.round(40 * k + 16); i++) {
        const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
        const sp = rand(220, 620);
        ctx.particles.spawn({ sprite: emberSprite(), x: c.x + rand(-1, 1) * R * 0.3, y: c.y + v.h * 0.1, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, size: rand(4, 10), max: rand(0.8, 1.6), drag: 1.1, gravity: 160, twinkle: 8 });
      }
    }
    if (!this.cried && w.cry > 0.5) {
      // THE CRY: a ring of fire rolls out of her, and the sky glows
      this.cried = true;
      ctx.sfx('phoenix', 1.3);
      ctx.sfx('element', 0.8);
      ctx.fairy({ kind: 'magic', key: 'awaken:phoenix-cry' });
      for (let i = 0; i < Math.round(36 * k + 18); i++) {
        const a = (i / Math.round(36 * k + 18)) * TAU;
        ctx.particles.spawn({ sprite: flameTongue(i % 3 === 0 ? 2 : 1), x: p.x + Math.cos(a) * S * 0.4, y: p.y + Math.sin(a) * S * 0.3, vx: Math.cos(a) * 420, vy: Math.sin(a) * 300, size: v.unit * rand(0.05, 0.09), grow: 1.2, max: rand(0.5, 0.8), drag: 1.8, rot: a + Math.PI / 2, vrot: 0 });
      }
    }
    // the sweep: warm sparks rain down around you (a blessing, never a burn)
    const sweep = e - this.emergeS - LOOP_S - CRY_S;
    if (sweep > 0 && sweep < SWEEP_S && Math.random() < 2.2 * k) {
      ctx.particles.spawn({ sprite: emberSprite(), x: p.x + rand(-1, 1) * S * 0.6, y: p.y + rand(0, 0.4) * S, vx: rand(-40, 40), vy: rand(40, 160), gravity: 90, size: rand(4, 9), max: rand(1, 1.8), turb: 30, twinkle: 8 });
    }
    // heat sheds off her wings as embers, the whole time
    if (Math.random() < 1.2 * k)
      ctx.particles.spawn({
        sprite: emberSprite(),
        x: p.x + rand(-1, 1) * S * 0.8,
        y: p.y + rand(-0.4, 0.6) * S * 0.5,
        vx: -dx * 2 + rand(-50, 50),
        vy: rand(-90, -20),
        size: rand(3, 7),
        max: rand(0.8, 1.6),
        turb: 30,
        twinkle: 8,
      });
  }

  renderBehind(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, env, phase, pt } = f;
    if (env <= 0.001 && phase === 'idle') return;
    const v = ctx.view;
    const t = ctx.t / 1000;
    const a = env * f.behind;
    // ---- a night sky choked with ash, lit red from below
    const sky = g.createLinearGradient(0, 0, 0, v.h);
    sky.addColorStop(0, `rgba(8,4,6,${0.94 * a})`);
    sky.addColorStop(0.45, `rgba(34,10,10,${0.9 * a})`);
    sky.addColorStop(0.8, `rgba(96,22,8,${0.82 * a})`);
    sky.addColorStop(1, `rgba(150,40,8,${0.78 * a})`);
    g.fillStyle = sky;
    g.fillRect(0, 0, v.w, v.h);
    this.drawVolcano(g, f, t, a);
    // ---- fire along the ground (low: it is the edge of the lava field)
    g.save();
    g.globalCompositeOperation = 'lighter';
    const n = Math.round(12 + 12 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * v.w;
      const flick = 0.65 + 0.35 * Math.sin(t * (5 + hash(i) * 4) + i * 1.7);
      const h = v.h * (0.1 + 0.12 * hash(i + 50)) * flick * env;
      const w = (v.w / n) * 2.2;
      g.globalAlpha = 0.7 * f.behind;
      g.drawImage(realFlame(i % 3 === 0 ? 0 : 1, i * 3 + Math.floor(t * 10)), x - w / 2, v.h - h * 1.15, w, h * 1.3);
    }
    g.restore();
    // ---- the vortex
    if (phase === 'surge' || phase === 'cut' || phase === 'split' || (phase === 'emerge' && pt < 1.2)) {
      const grow = phase === 'surge' ? easeOutCubic(pt / this.surgeS) : 1;
      const fade = phase === 'emerge' ? 1 - pt / 1.2 : 1;
      this.drawVortex(g, f, grow * fade, t);
    }
  }

  /** a volcano on the horizon: black rock, a burning crater and lava running down it */
  private drawVolcano(g: CanvasRenderingContext2D, f: AwakenFrame, t: number, a: number) {
    const v = f.ctx.view;
    const base = v.h * 0.88;
    const cx = v.w * 0.74;
    const top = v.h * 0.34;
    const halfTop = v.w * 0.05;
    const halfBase = v.w * 0.42;
    // the far ridge
    g.save();
    g.globalAlpha = a;
    g.fillStyle = '#120807';
    g.beginPath();
    g.moveTo(0, base);
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * v.w;
      g.lineTo(x, v.h * (0.66 + 0.06 * hash(i + 70)));
    }
    g.lineTo(v.w, v.h);
    g.lineTo(0, v.h);
    g.closePath();
    g.fill();
    // the cone, with a ragged outline
    const cone = new Path2D();
    cone.moveTo(cx - halfBase, base);
    const steps = 9;
    for (let i = 1; i <= steps; i++) {
      const q = i / steps;
      cone.lineTo(lerp(cx - halfBase, cx - halfTop, q) + (hash(i) - 0.5) * v.w * 0.02, lerp(base, top, Math.pow(q, 0.8)) + (hash(i + 9) - 0.5) * v.h * 0.02);
    }
    cone.lineTo(cx - halfTop * 0.4, top + v.h * 0.015);
    cone.lineTo(cx + halfTop * 0.3, top + v.h * 0.01);
    for (let i = steps; i >= 1; i--) {
      const q = i / steps;
      cone.lineTo(lerp(cx + halfBase, cx + halfTop, q) + (hash(i + 20) - 0.5) * v.w * 0.02, lerp(base, top, Math.pow(q, 0.8)) + (hash(i + 29) - 0.5) * v.h * 0.02);
    }
    cone.lineTo(cx + halfBase, base);
    cone.closePath();
    const rock = g.createLinearGradient(0, top, 0, base);
    rock.addColorStop(0, '#1c0d0a');
    rock.addColorStop(1, '#090404');
    g.fillStyle = rock;
    g.fill(cone);
    g.restore();
    // crater glow, lava rivers and a column of smoke-lit fire
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pulse = 0.8 + 0.2 * Math.sin(t * 2.3);
    const gr = v.unit * 0.42;
    g.globalAlpha = 0.65 * a * pulse;
    g.drawImage(glowSprite('#ff5a14'), cx - gr, top - gr * 0.8, gr * 2, gr * 2);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let r = 0; r < 5; r++) {
      const side = r % 2 ? 1 : -1;
      const path = new Path2D();
      const x0 = cx + side * halfTop * (0.2 + 0.25 * hash(r + 40));
      path.moveTo(x0, top + v.h * 0.02);
      const len = 0.45 + 0.5 * hash(r + 44);
      const spread = halfBase * (0.25 + 0.55 * hash(r + 48));
      // a lava flow: one smooth meander down the slope, not a zig-zag
      let px = x0;
      let py = top + v.h * 0.02;
      for (let j = 1; j <= 6; j++) {
        const q = (j / 6) * len;
        const y = lerp(top, base, q);
        const x = cx + side * lerp(halfTop * 0.4, spread, q) + Math.sin(j * 1.3 + r * 2) * v.w * 0.006;
        path.quadraticCurveTo(px, (py + y) / 2, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      path.lineTo(px, py);
      const flow = 0.8 + 0.2 * Math.sin(t * 2 + r * 2);
      g.globalAlpha = 0.22 * a * flow;
      g.strokeStyle = '#c42a04';
      g.lineWidth = v.unit * 0.03;
      g.stroke(path);
      g.globalAlpha = 0.45 * a * flow;
      g.strokeStyle = '#ff6a14';
      g.lineWidth = v.unit * 0.008;
      g.stroke(path);
      g.globalAlpha = 0.35 * a * flow;
      g.strokeStyle = '#ffc070';
      g.lineWidth = v.unit * 0.0025;
      g.stroke(path);
    }
    // a fountain of fire and glowing smoke out of the crater
    for (let i = 0; i < 3; i++) {
      const h = v.h * (0.07 + 0.05 * hash(i + 90)) * (0.75 + 0.25 * Math.sin(t * 5 + i * 2));
      const w = halfTop * 1.3;
      g.globalAlpha = 0.6 * a;
      g.drawImage(realFlame(i === 1 ? 2 : 1, i * 7 + Math.floor(t * 10)), cx - w / 2 + (i - 1) * halfTop * 0.5, top - h * 0.95, w, h * 1.1);
    }
    g.restore();
  }

  private drawVortex(g: CanvasRenderingContext2D, f: AwakenFrame, strength: number, t: number) {
    const c = this.centre(f);
    const R = this.ringR(f) * (0.4 + 0.6 * strength);
    const gap = this.split * R * 1.5;
    const k = f.ctx.intensity;
    g.save();
    g.globalCompositeOperation = 'lighter';
    // a deep glowing eye
    const core = R * 0.75;
    g.globalAlpha = 0.4 * strength * f.behind;
    g.drawImage(glowSprite('#ff6a1a'), c.x - core, c.y - core, core * 2, core * 2);
    // a blade of light where it splits
    if (this.split > 0) {
      const lw = R * (0.08 + 0.5 * this.split);
      const lg = g.createLinearGradient(c.x - lw, 0, c.x + lw, 0);
      lg.addColorStop(0, 'rgba(255,160,80,0)');
      lg.addColorStop(0.5, `rgba(255,230,190,${0.95 * f.behind})`);
      lg.addColorStop(1, 'rgba(255,160,80,0)');
      g.globalAlpha = 1;
      g.fillStyle = lg;
      g.fillRect(c.x - lw, c.y - R * 1.7, lw * 2, R * 3.4);
    }
    // spiral arms of fire: long flame streaks stretched along the swirl
    const arms = 6;
    const per = Math.round(10 + 8 * k);
    for (let arm = 0; arm < arms; arm++) {
      for (let i = 0; i < per; i++) {
        const u = i / (per - 1); // 0 inside … 1 outside
        const ang = (arm / arms) * TAU + u * 2.6 - t * 2.1;
        const r = R * (0.28 + 0.95 * u);
        const side = Math.cos(ang) < 0 ? -1 : 1;
        const x = c.x + Math.cos(ang) * r + side * gap;
        const y = c.y + Math.sin(ang) * r * 0.9;
        const tang = ang - Math.PI / 2 + 0.35;
        const len = R * (0.22 + 0.28 * u) * (0.8 + 0.4 * hash(arm * 31 + i));
        const wid = len * 0.7;
        const temp = (u < 0.35 ? 2 : u < 0.7 ? 1 : 0) as 0 | 1 | 2;
        g.globalAlpha = (0.55 + 0.4 * (1 - u)) * strength * f.behind;
        g.save();
        g.translate(x, y);
        g.rotate(tang);
        g.drawImage(realFlame(temp, arm * 5 + i + Math.floor(t * 10)), -wid / 2, -len / 2, wid, len);
        g.restore();
      }
    }
    g.restore();
  }

  renderFront(g: CanvasRenderingContext2D, f: AwakenFrame) {
    const { ctx, phase, pt } = f;
    if (phase !== 'emerge' && phase !== 'flight') {
      if (this.gl) {
        this.gl.dispose();
        this.gl = null;
      }
      return;
    }
    const v = ctx.view;
    const e = phase === 'emerge' ? pt : this.emergeS + pt;
    const t = ctx.t / 1000;
    const S = this.size(f, e);
    if (this.alpha > 0.01) {
      this.gl ??= new PhoenixLink(this.palette);
      if (this.gl.ready) {
        this.gl.update({ x: this.pos.x, y: this.pos.y, heading: this.heading, size: S, e, t, dt: ctx.dt, alpha: this.alpha, display: this.display });
      } else {
        // without WebGL (or while she loads): a living flame where she flies
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = this.alpha * 0.85;
        g.drawImage(glowSprite('#ff5a1a'), this.pos.x - S * 1.3, this.pos.y - S * 1.3, S * 2.6, S * 2.6);
        g.globalAlpha = this.alpha * 0.7;
        g.drawImage(realFlame(2, Math.floor(t * 12)), this.pos.x - S * 0.35, this.pos.y - S * 0.9, S * 0.7, S * 1.2);
        g.restore();
      }
    }
    // the cry: rings of fire rolling out of her, and the night sky glows red for a moment
    if (this.cry > 0.02) {
      const m = this.gl?.beakTip() ?? { x: this.pos.x, y: this.pos.y - S * 0.6 };
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.2 + i / 3) % 1;
        g.strokeStyle = `rgba(255,${Math.round(120 + 90 * (1 - k))},60,${(1 - k) * 0.7 * this.cry})`;
        g.lineWidth = Math.max(2, S * 0.03 * (1 - k));
        g.beginPath();
        g.ellipse(m.x, m.y + S * 0.3, S * (0.3 + 2.2 * k), S * (0.18 + 1.2 * k), 0, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 0.14 * this.cry * (ctx.reducedMotion ? 0.4 : 1);
      g.fillStyle = '#ff4a10';
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
  }
}
