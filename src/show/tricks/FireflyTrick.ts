import { clamp, pick, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { cachedSprite, glowSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';
import { palmFacing, palmNormal } from '../../gestures/palmOrientation';
import { SurprisePicker, playSurprise, type SurpriseKind } from '../fireflies/popSurprises';

interface Fly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** inside a bubble (index), or free */
  bubble: number | null;
  free: boolean;
  /** the hand this firefly keeps company (both open palms), or null */
  home?: 'left' | 'right' | null;
  /** its own little orbit around that hand (palm sizes, rad/s, rad) */
  orbitR?: number;
  orbitW?: number;
  /** seconds until it flits over to the other hand */
  nextHop?: number;
  /** sideways bias while travelling between the hands (an arc, not a beeline) */
  arc?: number;
  /** fades in when it appears out of the air */
  born?: number;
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
  /** the great iridescent bubble, made of gathered fireflies (palms up) */
  great?: boolean;
  /** baby bubbles from Pip's prank */
  baby?: boolean;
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

/**
 * The great bubble: clear, with a thin-film rainbow that swirls around its rim
 * (two counter-rotating conic bands), a bright window highlight and a soft
 * sheen. One conic gradient per band per frame: cheap for one or two bubbles.
 */
function drawGreatBubble(g: CanvasRenderingContext2D, b: Bubble, tMs: number) {
  const t = tMs / 1000;
  const grow = clamp((tMs - b.born) / 900);
  const ease = 1 - (1 - grow) ** 3;
  const r = b.r * (0.25 + 0.75 * ease) * (1 + Math.sin(t * 2.1 + b.id) * 0.015);
  const sx = 1 + Math.sin(t * 1.7 + b.id) * 0.025;
  const sy = 1 - Math.sin(t * 1.7 + b.id) * 0.025;
  g.save();
  g.translate(b.x, b.y);
  g.scale(sx, sy);
  // the body: almost clear, a little brighter at the edge
  const body = g.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
  body.addColorStop(0, 'rgba(255,255,255,0.015)');
  body.addColorStop(0.8, 'rgba(210,235,255,0.07)');
  body.addColorStop(0.96, 'rgba(255,255,255,0.28)');
  body.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = body;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  if ('createConicGradient' in g) {
    g.globalCompositeOperation = 'lighter';
    const band = (rot: number, rad: number, width: number, alpha: number, hues: number[]) => {
      const cg = g.createConicGradient(rot, 0, 0);
      hues.forEach((h, i) => cg.addColorStop(i / (hues.length - 1), `hsla(${h},95%,66%,${alpha})`));
      g.strokeStyle = cg;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, rad, 0, Math.PI * 2);
      g.stroke();
    };
    band(t * 0.6, r * 0.93, r * 0.1, 0.42, [300, 200, 170, 60, 25, 330, 270, 300]);
    band(-t * 0.9 + 1.3, r * 0.83, r * 0.07, 0.2, [190, 280, 320, 40, 140, 190]);
    // a swirl of film colour drifting across the face
    g.globalAlpha = 0.1;
    g.rotate(t * 0.3);
    const sw = g.createLinearGradient(-r, -r * 0.3, r, r * 0.3);
    sw.addColorStop(0, 'hsla(320,90%,70%,0)');
    sw.addColorStop(0.35, 'hsla(190,90%,70%,0.5)');
    sw.addColorStop(0.55, 'hsla(50,95%,70%,0.35)');
    sw.addColorStop(0.75, 'hsla(300,90%,72%,0.4)');
    sw.addColorStop(1, 'hsla(320,90%,70%,0)');
    g.fillStyle = sw;
    g.beginPath();
    g.ellipse(0, r * 0.1, r * 0.7, r * 0.12, 0, 0, Math.PI * 2);
    g.fill();
    g.rotate(-t * 0.3);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  // highlights: a window reflection and a small glint opposite
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.ellipse(-r * 0.42, -r * 0.46, r * 0.2, r * 0.09, -0.75, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.ellipse(-r * 0.2, -r * 0.62, r * 0.05, r * 0.03, -0.75, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(r * 0.48, r * 0.52, r * 0.09, r * 0.04, -0.75, 0, Math.PI * 2);
  g.fill();
  g.restore();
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
  // ---- living fireflies and the great bubble
  /** both palms open: the fireflies keep the hands company */
  private follow = false;
  private followSaid = false;
  /** both palms up, hands apart: the fireflies gather between them (0..1) */
  private gatherK = 0;
  private palmsUp = false;
  private gatherAt: Vec2 = { x: 0, y: 0 };
  /** the great bubble can only form again after the palms leave the pose */
  private greatLatch = false;
  private lastGreat = -1e9;
  private greats = 0;
  private readonly surprises = new SurprisePicker();
  private lastSurprise: SurpriseKind | null = null;
  private palmPos: { left: Vec2 | null; right: Vec2 | null; size: number } = { left: null, right: null, size: 60 };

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
    this.follow = false;
    this.followSaid = false;
    this.gatherK = 0;
    this.palmsUp = false;
    this.greatLatch = false;
    this.lastGreat = -1e9;
    this.greats = 0;
    this.surprises.reset();
    this.lastSurprise = null;
  }

  /** a firefly appears out of the air near a hand (stage px) */
  private spawnNear(p: Vec2, size: number, t: number, home: 'left' | 'right') {
    const a = rand(0, Math.PI * 2);
    const r = size * rand(0.6, 1.6);
    this.flies.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, vx: 0, vy: 0, phase: rand(0, 10), bubble: null, free: true, home, born: t });
  }

  /** the debug hook and tests: whether the living-firefly modes are on */
  get modes() {
    const great = this.bubbles.find((b) => b.great);
    return {
      follow: this.follow,
      palmsUp: this.palmsUp,
      gather: this.gatherK,
      greats: this.greats,
      great: great ? { x: great.x, y: great.y, r: great.r } : null,
      bubbles: this.bubbles.length,
      flies: this.flies.length,
      homed: this.flies.filter((f) => f.home).length,
      pops: this.pops,
      lastSurprise: this.lastSurprise,
    };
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
      // ---- living fireflies: both open palms (not cupped) bring them to your hands;
      // both palms turned UP with the hands apart gathers them between the hands
      const openish = (h: TrackedHand) => h.features.shape === 'open' || h.features.shape === 'spread' || h.features.fingerCount >= 4;
      const up = (h: TrackedHand) => palmFacing(palmNormal(h.lm, h.side), 0.4) === 'up' && h.features.shape !== 'fist';
      const apart = d > 2.6;
      this.palmsUp = !cup && !!l && !!r && apart && up(l) && up(r);
      this.follow = !cup && !this.palmsUp && !!l && !!r && openish(l) && openish(r);
      this.palmPos = { left: l ? ctx.map(l.palm) : null, right: r ? ctx.map(r.palm) : null, size: size ? size * v.scale : this.palmPos.size };
      if (this.follow && !this.followSaid) {
        this.followSaid = true;
        ctx.fairy({ kind: 'magic', key: 'fireflies:follow' });
      }
      if (this.follow || this.palmsUp) {
        // fireflies appear out of the air around your hands, and the free ones come over
        const tf = t / 1000;
        const homed = this.flies.filter((f) => f.bubble === null && f.home).length;
        const wantHomed = Math.round(18 + 18 * ctx.intensity);
        for (let k = 0; k < 2 && homed + k < wantHomed; k++) {
          const side = Math.random() < 0.5 ? 'left' : 'right';
          const p = this.palmPos[side];
          if (p) this.spawnNear(p, this.palmPos.size, tf, side);
        }
        let adopt = 2;
        for (const f of this.flies) {
          if (adopt <= 0) break;
          if (f.bubble !== null || f.home) continue;
          const dl = this.palmPos.left ? Math.hypot(f.x - this.palmPos.left.x, f.y - this.palmPos.left.y) : 1e9;
          const dr = this.palmPos.right ? Math.hypot(f.x - this.palmPos.right.x, f.y - this.palmPos.right.y) : 1e9;
          f.home = dl < dr ? 'left' : 'right';
          adopt--;
        }
      } else {
        for (const f of this.flies) f.home = null;
      }
      if (this.palmsUp && l && r) {
        this.gatherAt = ctx.map({ x: (l.palm.x + r.palm.x) / 2, y: (l.palm.y + r.palm.y) / 2 });
        const R = Math.max(this.palmPos.size * 1.6, v.unit * 0.08);
        const near = this.flies.filter((f) => f.bubble === null && Math.hypot(f.x - this.gatherAt.x, f.y - this.gatherAt.y) < R).length;
        if (!this.greatLatch && near >= 10) this.gatherK = Math.min(1, this.gatherK + dt / 1.8);
        if (this.gatherK >= 1 && !this.greatLatch && t - this.lastGreat > 1500) this.formGreat(ctx, Math.hypot(this.palmPos.left!.x - this.palmPos.right!.x, this.palmPos.left!.y - this.palmPos.right!.y));
      } else {
        this.gatherK = Math.max(0, this.gatherK - dt * 1.5);
        if (!this.palmsUp) this.greatLatch = false;
      }
      // the great bubble rests above your upturned palms, then floats away when you lower them
      for (const b of this.bubbles) {
        if (!b.great) continue;
        if (this.palmsUp) {
          const tx = this.gatherAt.x;
          const ty = this.gatherAt.y - b.r - this.palmPos.size * 0.5;
          b.vx += ((tx - b.x) * 3 - b.vx) * clamp(dt * 3);
          b.vy += ((ty - b.y) * 3 - b.vy) * clamp(dt * 3);
        }
      }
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
        // (only a palm facing the camera: turning the palms up must not blow bubbles)
        const facingCam = palmFacing(palmNormal(h.lm, h.side), 0.4) === 'camera';
        if (!cup && !this.palmsUp && facingCam && grow > 1.22 && h.features.fingerCount >= 4 && t - this.lastBlow > 700) {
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
          if (t - b.born < (b.great ? 1400 : 700)) continue;
          // the great bubble pops only to a fingertip touching its film (not the palms holding it up)
          const reach = b.great ? b.r * 1.02 : b.r * 1.25;
          const byPalm = !b.great && !this.cupped && Math.hypot(palm.x - b.x, palm.y - b.y) < b.r * 1.1;
          if (segDist(prev, tip, b) < reach || byPalm) {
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
          // in the great bubble they drift about inside it, each on its own path
          const k = b.great ? (f.orbitR ?? 0.8) * 0.55 : 0.25;
          const w = b.great ? Math.abs(f.orbitW ?? 1.2) * 0.6 : 2;
          const ease = b.great ? clamp((ctx.t - b.born) / 900) : 1;
          const tx = b.x + Math.cos(f.phase * w) * b.r * k * ease;
          const ty = b.y + Math.sin(f.phase * w * 1.3) * b.r * k * ease;
          if (b.great && ease < 1) {
            f.x += (tx - f.x) * clamp(dt * 6);
            f.y += (ty - f.y) * clamp(dt * 6);
          } else {
            f.x = tx;
            f.y = ty;
          }
          continue;
        }
        f.bubble = null;
        f.free = true;
      }
      // ---- keeping a hand company: each firefly has its own orbit, now and then
      // flits over to the other hand along an arc; a damped spring keeps it smooth
      const hp = f.home && active ? this.palmPos[f.home] : null;
      if (hp && !this.cupped) {
        const S = this.palmPos.size;
        f.orbitR ??= rand(0.35, 1.25);
        f.orbitW ??= rand(0.8, 2.2) * (Math.random() < 0.5 ? -1 : 1);
        f.nextHop ??= rand(2, 7);
        f.arc ??= rand(-1, 1);
        f.nextHop -= dt;
        if (f.nextHop <= 0 && this.palmPos.left && this.palmPos.right && !this.palmsUp) {
          f.home = f.home === 'left' ? 'right' : 'left';
          f.nextHop = rand(3, 8);
          f.arc = rand(0.6, 1.2) * (Math.random() < 0.5 ? -1 : 1);
        }
        let tx: number;
        let ty: number;
        if (this.palmsUp) {
          // gather between the upturned hands, spiralling in as the charge builds
          const rr = S * (1.4 - 1.0 * this.gatherK) * f.orbitR;
          tx = this.gatherAt.x + Math.cos(f.phase * f.orbitW * 1.6) * rr;
          ty = this.gatherAt.y - S * 0.6 + Math.sin(f.phase * f.orbitW * 1.6) * rr * 0.5;
        } else {
          // gather in the palm: a loose, living orbit that breathes in and out
          const rr = S * f.orbitR * (0.85 + 0.25 * Math.sin(f.phase * 0.7));
          tx = hp.x + Math.cos(f.phase * f.orbitW) * rr;
          ty = hp.y - S * 0.35 + Math.sin(f.phase * f.orbitW * 1.3) * rr * 0.65;
        }
        const dx = tx - f.x;
        const dy = ty - f.y;
        const dist = Math.hypot(dx, dy) || 1;
        // travelling: bow out sideways so the trip is an arc
        const bow = dist > S * 1.5 ? (f.arc ?? 0) * Math.min(1, dist / (S * 4)) * 0.9 : 0;
        const ax = dx * 7 - (dy / dist) * bow * dist * 3 - f.vx * 4.2;
        const ay = dy * 7 + (dx / dist) * bow * dist * 3 - f.vy * 4.2;
        f.vx += ax * dt;
        f.vy += ay * dt;
        const vmax = v.unit * 1.6;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > vmax) {
          f.vx *= vmax / sp;
          f.vy *= vmax / sp;
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        continue;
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
      if (b.great && this.palmsUp && active) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        continue;
      }
      b.vx += Math.sin(t / (b.great ? 1400 : 600) + b.id) * (b.great ? 6 : 10) * dt;
      b.vy += ((b.great ? -14 : -25) - b.vy) * clamp(dt * 0.6);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r || b.x > v.w - b.r) b.vx *= -0.8;
      b.x = clamp(b.x, b.r, v.w - b.r);
    }
    // bubbles that float away pop by themselves at the top
    for (const b of [...this.bubbles]) if (b.y < b.r * 0.5 || t - b.born > (b.great ? 30000 : 18000)) this.pop(ctx, b, true);
    this.flies = this.flies.filter((f) => f.x > -200 && f.x < v.w + 200 && f.y > -200 && f.y < v.h + 200);
  }

  private addBubble(t: number, x: number, y: number, vx: number, vy: number, r: number, hasFly: boolean) {
    const b: Bubble = { id: this.nextId++, x, y, vx, vy, r, born: t, spin: rand(0, 6), hasFly };
    this.bubbles.push(b);
    if (this.bubbles.length > 50) this.bubbles.shift();
    return b;
  }

  /** the gathered fireflies merge into one great iridescent bubble */
  private formGreat(ctx: FrameContext, handGap: number) {
    const v = ctx.view;
    const r = clamp(handGap * 0.32, v.unit * 0.09, v.unit * 0.19);
    const x = this.gatherAt.x;
    const y = this.gatherAt.y - r - this.palmPos.size * 0.5;
    const b = this.addBubble(ctx.t, x, y, 0, 0, r, true);
    b.great = true;
    const near = this.flies
      .filter((f) => f.bubble === null)
      .sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y))
      .slice(0, 36);
    for (const f of near) {
      f.bubble = b.id;
      f.free = false;
      f.home = null;
    }
    this.gatherK = 0;
    this.greatLatch = true;
    this.lastGreat = ctx.t;
    this.greats++;
    ctx.sfx('appear', 0.7);
    ctx.sfx('chime', 0.5);
    ctx.fairy({ kind: 'magic', key: this.greats === 1 ? 'fireflies:great' : 'fireflies:great-again' });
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
    if (b.great) {
      // a big soft pop: a crown of droplets and the fireflies scatter free
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        ctx.particles.spawn({ sprite: glowSprite(pick(['#e8f6ff', '#ffd6f4', '#d6fff0'])), x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, gravity: 260, drag: 2, size: rand(4, 8), max: 0.7, additive: true });
      }
      for (const f of this.flies) if (f.free && Math.hypot(f.x - b.x, f.y - b.y) < b.r * 1.5) {
        const a = Math.atan2(f.y - b.y, f.x - b.x);
        f.vx = Math.cos(a) * rand(120, 260);
        f.vy = Math.sin(a) * rand(120, 260);
      }
      ctx.sfx('burst', 0.7);
    } else ctx.sfx('poke', 0.6);
    // Pip may have slipped a surprise inside (never the same twice running, not every pop)
    const dec = b.baby ? { kind: null, speak: false } : this.surprises.decide(ctx.t / 1000, !!b.great);
    if (dec.kind) {
      this.lastSurprise = dec.kind;
      playSurprise(dec.kind, ctx.particles, b.x, b.y, b.r, ctx.view.unit, ctx.intensity, { x: ctx.view.w * 0.82, y: ctx.view.h * 0.2 });
      if (dec.kind === 'party') ctx.sfx('applause', 0.35);
      else if (dec.kind === 'stars') ctx.sfx('stars', 0.5);
      else if (dec.kind === 'butterflies') ctx.sfx('flutter', 0.6);
      else if (dec.kind === 'hearts') ctx.sfx('heart', 0.5);
      else if (dec.kind === 'flowers') ctx.sfx('petal', 0.6);
      else if (dec.kind === 'confetti') ctx.sfx('sparkle', 0.6);
      if (dec.kind === 'prank') {
        // Pip's prank: the bubble splits into giggling baby bubbles that scoot off
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + rand(-0.2, 0.2);
          const baby = this.addBubble(ctx.t, b.x, b.y, Math.cos(a) * rand(160, 300), Math.sin(a) * rand(120, 260) - 60, Math.max(8, b.r * rand(0.22, 0.34)), false);
          baby.baby = true;
        }
        ctx.sfx('giggle', 0.7);
      }
      if (dec.speak) ctx.fairy({ kind: 'magic', key: `fireflies:surprise-${dec.kind}` });
      return;
    }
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
    if (this.pops === 1) ctx.fairy({ kind: 'magic', key: 'fireflies:pop' });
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
      if (this.palmsUp && this.gatherK > 0) radialGlow(g, this.gatherAt.x, this.gatherAt.y - this.palmPos.size * 0.6, v.unit * (0.06 + 0.12 * this.gatherK), '#e8ff8a', 0.15 + 0.35 * this.gatherK);
    }
    // bubbles (behind their fireflies)
    const spr = bubbleSprite();
    for (const b of this.bubbles) {
      if (b.great) {
        drawGreatBubble(g, b, t);
        continue;
      }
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
    const tf = t / 1000;
    for (const f of this.flies) {
      const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(f.phase * 2.4), 3);
      const s = 26 * blink + 6;
      const fade = f.born !== undefined ? clamp((tf - f.born) / 0.6) : 1;
      g.globalAlpha = blink * fade;
      g.drawImage(glow, f.x - s / 2, f.y - s / 2, s, s);
      g.fillStyle = '#fbffe0';
      g.fillRect(f.x - 1.2, f.y - 1.2, 2.4, 2.4);
    }
    g.restore();
  }

  status(): TrickStatus {
    if (this.bubbles.some((b) => b.great)) return { text: 'Touch the giant bubble with one fingertip to pop it!', progress: null, step: 3, done: true };
    if (this.palmsUp) return { text: 'Palms up, hands apart… the fireflies are joining together', progress: this.gatherK, step: 2 };
    if (this.follow) return { text: 'They follow your hands! Now turn both palms up, hands apart', progress: null, step: 1 };
    if (this.cupped && !this.gathered) return { text: 'Keep your hands cupped… the fireflies are coming', progress: null, step: 1 };
    if (this.gathered) return { text: 'Now open your hands!', progress: null, step: 2 };
    if (this.released && this.bubbles.length) return { text: 'Touch a bubble to pop it! Push a palm forward for more bubbles', progress: null, step: 3 };
    return { text: 'Cup both hands together, close to each other', progress: null, step: 0 };
  }
}
