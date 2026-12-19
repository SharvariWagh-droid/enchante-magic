import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { cachedSprite, glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Fly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** inside a bubble (index), or free */
  bubble: number | null;
  free: boolean;
}

interface Bubble {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  born: number;
  spin: number;
  hasFly: boolean;
}

/** a soap bubble: clear, a thin-film rainbow rim, a window highlight */
function bubbleSprite() {
  return cachedSprite('soapbubble', 160, (g, s) => {
    const c = s / 2;
    const R = s * 0.46;
    const body = g.createRadialGradient(c, c, R * 0.6, c, c, R);
    body.addColorStop(0, 'rgba(255,255,255,0.02)');
    body.addColorStop(0.85, 'rgba(220,240,255,0.10)');
    body.addColorStop(1, 'rgba(255,255,255,0.35)');
    g.fillStyle = body;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    // thin-film colours swirling around the rim
    if ('createConicGradient' in g) {
      const cg = g.createConicGradient(0.6, c, c);
      const hues = [300, 200, 160, 60, 20, 330, 260, 300];
      hues.forEach((h, i) => cg.addColorStop(i / (hues.length - 1), `hsla(${h},90%,65%,0.55)`));
      g.strokeStyle = cg;
      g.lineWidth = R * 0.09;
      g.beginPath();
      g.arc(c, c, R * 0.95, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.ellipse(c - R * 0.42, c - R * 0.45, R * 0.18, R * 0.09, -0.75, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(c + R * 0.45, c + R * 0.5, R * 0.1, R * 0.05, -0.75, 0, Math.PI * 2);
    g.fill();
  });
}

/** distance from point p to the segment a–b */
function segDist(a: Vec2, b: Vec2, p: Vec2) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = dx * dx + dy * dy;
  const k = L ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L) : 0;
  return Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y);
}

const SURPRISES = ['butterflies', 'stars', 'hearts', 'petals'] as const;

/**
 * FIREFLY BUBBLES — cup both hands and fireflies drift in from the dark to
 * gather in them. Open the hands and every firefly floats away inside its
 * own soap bubble. Touch a bubble with a fingertip and it pops with a
 * surprise; push an open palm toward the camera to blow more bubbles.
 */
export class FireflyTrick implements Trick {
  readonly id = 'fireflies' as const;
  private flies: Fly[] = [];
  private bubbles: Bubble[] = [];
  private nextId = 1;
  private cupped = false;
  private cupSince = 0;
  private cupAt: Vec2 = { x: 0, y: 0 };
  private gathered = false;
  private released = 0;
  private pops = 0;
  private hinted = false;
  private lastBlow = 0;
  private sizeHist = new Map<string, { t: number; s: number }[]>();
  private blowSaid = false;
  /** seconds the cup has been open/lost (the cup survives short tracking drop-outs) */
  private cupLost = 0;
  private prevTip = new Map<string, Vec2>();

  enter() {
    this.reset();
  }
  exit() {
    this.reset();
  }
  reset() {
    this.flies = [];
    this.bubbles = [];
    this.cupped = false;
    this.gathered = false;
    this.released = 0;
    this.pops = 0;
    this.hinted = false;
    this.blowSaid = false;
    this.sizeHist.clear();
    this.prevTip.clear();
    this.cupLost = 0;
  }

  private spawnFly(ctx: FrameContext) {
    const v = ctx.view;
    // from the dark edges of the room, or out of nowhere among the others
    const edge = Math.random();
    const x = edge < 0.35 ? rand(-20, v.w * 0.15) : edge < 0.7 ? rand(v.w * 0.85, v.w + 20) : rand(0, v.w);
    const y = edge < 0.7 ? rand(v.h * 0.1, v.h * 0.95) : rand(v.h * 0.05, v.h * 0.35);
    this.flies.push({ x, y, vx: 0, vy: 0, phase: rand(0, 10), bubble: null, free: true });
  }

  update(ctx: FrameContext, active: boolean) {
    const t = ctx.t;
    const dt = Math.min(ctx.dt, 0.05);
    const v = ctx.view;
    if (active) {
      const l = ctx.hands.left && !ctx.hands.left.stale ? ctx.hands.left : null;
      const r = ctx.hands.right && !ctx.hands.right.stale ? ctx.hands.right : null;
      if (!this.hinted && (l || r)) {
        this.hinted = true;
        ctx.fairy({ kind: 'magic', key: 'fireflies:hint' });
      }
      // a whole swarm of fireflies wanders about the room (more stream in while you cup your hands)
      const want = Math.round((this.cupped ? 45 : 28) + 30 * ctx.intensity);
      let free = this.flies.filter((f) => f.bubble === null).length;
      for (let k = 0; free < want && k < 3; k++, free++) this.spawnFly(ctx);
      const size = l && r ? (l.size + r.size) / 2 : 0;
      const d = l && r ? Math.hypot(l.palm.x - r.palm.x, l.palm.y - r.palm.y) / size : 99;
      // hysteresis: close to cup, clearly apart to open
      const near = l && r && l.features.shape !== 'fist' && r.features.shape !== 'fist' && d < (this.cupped ? 2.9 : 2.3);
      if (near) this.cupLost = 0;
      else this.cupLost += dt;
      // the cup stays through a short tracking drop-out; it opens once both hands are seen apart,
      // and is quietly forgotten if the hands are gone for a while
      const opened = !!(l && r) && this.cupLost > 0.2;
      const gone = this.cupLost > 1.2;
      const cup = this.cupped ? !(opened || gone) : !!near;
      if (cup && l && r) this.cupAt = ctx.map({ x: (l.palm.x + r.palm.x) / 2, y: (l.palm.y + r.palm.y) / 2 - size * 0.2 });
      if (cup) {
        if (!this.cupped) {
          this.cupped = true;
          this.cupSince = t;
        }
        if (!this.gathered && t - this.cupSince > 1200) {
          this.gathered = true;
          ctx.fairy({ kind: 'magic', key: 'fireflies:gather' });
          ctx.sfx('sparkle', 0.5);
        }
      } else if (this.cupped) {
        this.cupped = false;
        // opened: the gathered fireflies float off, each in a bubble
        const caught = this.flies.filter((f) => f.bubble === null && Math.hypot(f.x - this.cupAt.x, f.y - this.cupAt.y) < v.unit * 0.3);
        if (this.gathered && caught.length >= 3 && opened) {
          for (const f of caught.slice(0, 30)) {
            const b = this.addBubble(t, f.x, f.y, rand(-150, 150), rand(-170, -50), v.unit * rand(0.04, 0.07), true);
            f.bubble = b.id;
            f.free = false;
          }
          this.released++;
          ctx.sfx('appear', 0.6);
          ctx.fairy({ kind: 'magic', key: 'fireflies:release' });
        }
        this.gathered = false;
      }
      // blow: an open palm pushed toward the camera grows fast in the picture
      for (const h of [l, r]) {
        if (!h) continue;
        const hist = this.sizeHist.get(h.side) ?? [];
        hist.push({ t, s: h.size });
        while (hist.length && t - hist[0].t > 350) hist.shift();
        this.sizeHist.set(h.side, hist);
        const grow = hist.length > 3 ? h.size / hist[0].s : 1;
        if (!cup && grow > 1.22 && h.features.fingerCount >= 4 && t - this.lastBlow > 700) {
          this.lastBlow = t;
          this.blow(ctx, h);
        }
      }
      // pop: a fingertip (or the palm) touches a bubble; the finger's path since the last frame
      // counts too, so a quick jab does not pass through a bubble between two frames
      for (const h of [l, r]) {
        if (!h) continue;
        const tip = ctx.map(h.lm[8]);
        const prev = this.prevTip.get(h.side) ?? tip;
        this.prevTip.set(h.side, tip);
        const palm = ctx.map(h.palm);
        for (const b of this.bubbles) {
          if (t - b.born < 700) continue;
          const reach = b.r * 1.25;
          if (segDist(prev, tip, b) < reach || (!this.cupped && Math.hypot(palm.x - b.x, palm.y - b.y) < b.r * 1.1)) {
            this.pop(ctx, b);
            break;
          }
        }
      }
    }
    // ---- fireflies
    for (const f of this.flies) {
      f.phase += dt;
      if (f.bubble !== null) {
        const b = this.bubbles.find((x) => x.id === f.bubble);
        if (b) {
          f.x = b.x + Math.cos(f.phase * 2) * b.r * 0.25;
          f.y = b.y + Math.sin(f.phase * 2.6) * b.r * 0.25;
          continue;
        }
        f.bubble = null;
        f.free = true;
      }
      let tx = f.x + Math.cos(f.phase * 0.7) * 40;
      let ty = f.y + Math.sin(f.phase * 0.9) * 30;
      if (this.cupped && active) {
        tx = this.cupAt.x + Math.cos(f.phase * 1.9) * v.unit * 0.05;
        ty = this.cupAt.y + Math.sin(f.phase * 2.3) * v.unit * 0.03;
      }
      const pull = this.cupped ? 2.2 : 0.6;
      f.vx += ((tx - f.x) * pull - f.vx) * clamp(dt * 2);
      f.vy += ((ty - f.y) * pull - f.vy) * clamp(dt * 2);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    // ---- bubbles drift up with a wobble, bounce off the edges
    for (const b of this.bubbles) {
      b.vx += Math.sin(t / 600 + b.id) * 10 * dt;
      b.vy += (-25 - b.vy) * clamp(dt * 0.6);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r || b.x > v.w - b.r) b.vx *= -0.8;
      b.x = clamp(b.x, b.r, v.w - b.r);
    }
    // bubbles that float away pop by themselves at the top
    for (const b of [...this.bubbles]) if (b.y < b.r * 0.5 || t - b.born > 18000) this.pop(ctx, b, true);
    this.flies = this.flies.filter((f) => f.x > -200 && f.x < v.w + 200 && f.y > -200 && f.y < v.h + 200);
  }

  private addBubble(t: number, x: number, y: number, vx: number, vy: number, r: number, hasFly: boolean) {
    const b: Bubble = { id: this.nextId++, x, y, vx, vy, r, born: t, spin: rand(0, 6), hasFly };
    this.bubbles.push(b);
    if (this.bubbles.length > 50) this.bubbles.shift();
    return b;
  }

  private blow(ctx: FrameContext, h: TrackedHand) {
    const p = ctx.map(h.palm);
    const dir = p.x < ctx.view.w / 2 ? 1 : -1;
    for (let i = 0; i < 6; i++) {
      this.addBubble(ctx.t, p.x, p.y, dir * rand(60, 220), rand(-160, -40), ctx.view.unit * rand(0.025, 0.06), false);
    }
    ctx.sfx('chime', 0.4);
    if (!this.blowSaid) {
      this.blowSaid = true;
      ctx.fairy({ kind: 'magic', key: 'fireflies:blow' });
    }
  }

  private pop(ctx: FrameContext, b: Bubble, quiet = false) {
    this.bubbles = this.bubbles.filter((x) => x !== b);
    // a ring of droplets
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.particles.spawn({ sprite: glowSprite('#e8f6ff'), x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, gravity: 300, drag: 2, size: rand(3, 6), max: 0.5, additive: true });
    }
    for (const f of this.flies) if (f.bubble === b.id) {
      f.bubble = null;
      f.free = true;
      f.vx = rand(-80, 80);
      f.vy = rand(-120, -40);
    }
    if (quiet) return;
    this.pops++;
    ctx.sfx('poke', 0.6);
    const kind = pick([...SURPRISES]);
    const n = 10 + Math.round(10 * ctx.intensity);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(40, 180);
      const base = { x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, max: rand(1.2, 2.2) };
      if (kind === 'stars') ctx.particles.spawn({ ...base, sprite: starSprite(pick(['#fff3b0', '#ffd27a', '#ffffff'])), size: rand(6, 14), additive: true, drag: 1.2 });
      else if (kind === 'hearts') ctx.particles.spawn({ ...base, sprite: glowSprite('#ff7aa8'), size: rand(8, 16), additive: true, drag: 1.4, gravity: -30 });
      else if (kind === 'petals') ctx.particles.spawn({ ...base, sprite: petalSprite(pick(['#ff8fb8', '#ffffff', '#f6c26b']), '#fff6fb'), additive: false, size: rand(10, 18), gravity: 80, turb: 70, flutter: 0.85, drag: 1 });
      else ctx.particles.spawn({ ...base, sprite: petalSprite(pick(['#ff9d3d', '#5aa8ff', '#ffd23d']), '#1a1208'), additive: false, size: rand(12, 20), gravity: -20, turb: 120, flutter: 0.95, drag: 0.6, max: rand(2, 3) });
    }
    if (this.pops === 1 || Math.random() < 0.3) ctx.fairy({ kind: 'magic', key: 'fireflies:pop' });
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active && !this.bubbles.length) return;
    const t = ctx.t;
    const v = ctx.view;
    if (active) {
      // a warm summer evening: the room dims a little
      g.fillStyle = 'rgba(10,14,30,0.28)';
      g.fillRect(0, 0, v.w, v.h);
      if (this.cupped) radialGlow(g, this.cupAt.x, this.cupAt.y, v.unit * (this.gathered ? 0.2 : 0.1), '#e8ff8a', this.gathered ? 0.4 : 0.2);
    }
    // bubbles (behind their fireflies)
    const spr = bubbleSprite();
    for (const b of this.bubbles) {
      const grow = clamp((t - b.born) / 300);
      const s = b.r * 2 * (0.6 + 0.4 * grow);
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.spin + t / 4000);
      // a gentle wobble of the soap film
      g.scale(1 + Math.sin(t / 220 + b.id) * 0.03, 1 - Math.sin(t / 220 + b.id) * 0.03);
      g.drawImage(spr, -s / 2, -s / 2, s, s);
      g.restore();
    }
    // fireflies: a tiny bright core in a soft green-gold glow, blinking slowly
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glow = glowSprite('#d8ff6a');
    for (const f of this.flies) {
      const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(f.phase * 2.4), 3);
      const s = 26 * blink + 6;
      g.globalAlpha = blink;
      g.drawImage(glow, f.x - s / 2, f.y - s / 2, s, s);
      g.fillStyle = '#fbffe0';
      g.fillRect(f.x - 1.2, f.y - 1.2, 2.4, 2.4);
    }
    g.restore();
  }

  status(): TrickStatus {
    if (this.cupped && !this.gathered) return { text: 'Keep your hands cupped… the fireflies are coming', progress: null, step: 1 };
    if (this.gathered) return { text: 'Now open your hands!', progress: null, step: 2 };
    if (this.released && this.bubbles.length) return { text: 'Touch a bubble to pop it! Push a palm forward for more bubbles', progress: null, step: 3 };
    return { text: 'Cup both hands together, close to each other', progress: null, step: 0 };
  }
}
