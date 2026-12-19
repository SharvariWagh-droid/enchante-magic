import { clamp, rand, type Vec2 } from '../../core/math';
import type { TrackedHand } from '../../vision/types';
import type { FrameContext, Trick, TrickStatus } from '../types';

export type ShadowKind = 'bird' | 'bunny' | 'wolf' | 'butterfly';
type Kind = ShadowKind;

interface Puppet {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  born: number;
  /** -1 = facing left, 1 = right */
  dir: number;
  /** the wolf sits and howls before it runs */
  howlUntil: number;
  seed: number;
}

/** finger bones, for drawing a hand's shadow */
const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];
const PALM = [0, 1, 5, 9, 13, 17];


/**
 * SHADOW PUPPETS — a warm lamp light falls across the room and your hands
 * cast soft shadows on the wall behind you. Hold a classic hand-shadow shape
 * still for a moment and the shadow comes alive: a bird flies off, a bunny
 * hops along the floor, a wolf sits, howls at the moon and runs away, and
 * two hands with crossed thumbs make a butterfly.
 */
export class ShadowTrick implements Trick {
  readonly id = 'shadows' as const;
  private puppets: Puppet[] = [];
  private holdKind: Kind | null = null;
  private holdSince = 0;
  private holdAt: Vec2 = { x: 0, y: 0 };
  private lastBorn = -1e9;
  private hinted = false;
  private made = new Set<Kind>();
  private moonUntil = 0;
  /** where the lamp is (stage px); shadows fall away from it */
  private lamp: Vec2 = { x: 0, y: 0 };
  private layer: HTMLCanvasElement | null = null;

  enter() {
    this.reset();
  }
  exit() {
    this.reset();
  }
  reset() {
    this.puppets = [];
    this.holdKind = null;
    this.hinted = false;
    this.made.clear();
    this.moonUntil = 0;
  }

  /** the shape a hand makes, as a shadow puppet */
  private shapeOf(h: TrackedHand): Kind | null {
    const f = h.features;
    const [, ix, mi, ri, pi] = f.extended;
    // bird: all fingertips meet the thumb, like a beak
    if (f.pinchRatio < 0.5 && f.thumbMiddleRatio < 0.6 && !mi && !ri) return 'bird';
    // bunny: two ears up, the rest folded
    if (ix && mi && !ri && !pi) return 'bunny';
    // wolf: a flat hand held sideways (the fingers are the snout)
    const horizontal = Math.abs(Math.cos(h.angle)) > 0.6;
    if (ix && mi && ri && horizontal && f.spreadRatio < 1.1) return 'wolf';
    return null;
  }

  /** for the on-stage hand-sign cards: the shape seen now, how long it has been held (0..1), and the shapes made */
  signs(t: number): { current: Kind | null; hold: number; made: Kind[] } {
    const hold = this.holdKind ? Math.max(0, Math.min(1, (t - this.holdSince) / 900)) : 0;
    return { current: this.holdKind, hold, made: [...this.made] };
  }

  update(ctx: FrameContext, active: boolean) {
    const t = ctx.t;
    const dt = Math.min(ctx.dt, 0.05);
    this.lamp = { x: ctx.view.w * 0.08, y: ctx.view.h * 0.1 };
    if (active) {
      const l = ctx.hands.left && !ctx.hands.left.stale ? ctx.hands.left : null;
      const r = ctx.hands.right && !ctx.hands.right.stale ? ctx.hands.right : null;
      if (!this.hinted && (l || r)) {
        this.hinted = true;
        ctx.fairy({ kind: 'magic', key: 'shadows:hint' });
      }
      let kind: Kind | null = null;
      let at: Vec2 | null = null;
      // butterfly: two open hands side by side, thumbs crossed
      if (l && r && Math.hypot(l.palm.x - r.palm.x, l.palm.y - r.palm.y) < (l.size + r.size) * 1.1) {
        const lt = l.lm[4];
        const rt = r.lm[4];
        if (Math.hypot(lt.x - rt.x, lt.y - rt.y) < (l.size + r.size) * 0.45 && l.features.fingerCount >= 4 && r.features.fingerCount >= 4) {
          kind = 'butterfly';
          at = ctx.map({ x: (l.palm.x + r.palm.x) / 2, y: (l.palm.y + r.palm.y) / 2 });
        }
      }
      if (!kind) {
        for (const h of [r, l]) {
          if (!h) continue;
          const k = this.shapeOf(h);
          if (k && Math.hypot(h.vel.x, h.vel.y) < h.size * 3) {
            kind = k;
            at = ctx.map(h.palm);
            break;
          }
        }
      }
      if (kind !== this.holdKind) {
        this.holdKind = kind;
        this.holdSince = t;
      }
      if (at) this.holdAt = this.wallPoint(at, ctx);
      if (kind && t - this.holdSince > 900 && t - this.lastBorn > 1600) {
        this.lastBorn = t;
        this.holdSince = t + 600;
        this.spawn(ctx, kind, this.holdAt);
      }
    }
    for (const p of this.puppets) {
      const age = (t - p.born) / 1000;
      switch (p.kind) {
        case 'bird':
          p.vy -= 30 * dt;
          p.vx += p.dir * 40 * dt;
          break;
        case 'butterfly':
          p.vx = p.dir * 50 + Math.sin(age * 2.2 + p.seed) * 60;
          p.vy = -40 + Math.cos(age * 3 + p.seed) * 40;
          break;
        case 'bunny': {
          // hops along the floor of the wall
          const floor = ctx.view.h * 0.86;
          p.vy += 1400 * dt;
          if (p.y >= floor) {
            p.y = floor;
            p.vy = -rand(380, 520);
          }
          break;
        }
        case 'wolf': {
          const floor = ctx.view.h * 0.86;
          p.y += (floor - p.y) * clamp(dt * 3);
          if (t < p.howlUntil) p.vx = 0;
          else p.vx = p.dir * Math.min(420, Math.abs(p.vx) + 400 * dt);
          break;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    const m = Math.max(ctx.view.w, ctx.view.h) * 0.3;
    this.puppets = this.puppets.filter((p) => p.x > -m && p.x < ctx.view.w + m && p.y > -m && t - p.born < 20000);
  }

  /** a point on the hand → where its shadow falls on the wall (away from the lamp, larger) */
  private wallPoint(p: Vec2, ctx: FrameContext): Vec2 {
    const k = 1.18;
    const L = this.lamp;
    return { x: clamp(L.x + (p.x - L.x) * k, 0, ctx.view.w), y: clamp(L.y + (p.y - L.y) * k, 0, ctx.view.h) };
  }

  private spawn(ctx: FrameContext, kind: Kind, at: Vec2) {
    const dir = at.x < ctx.view.w / 2 ? 1 : -1;
    const size = ctx.view.unit * (kind === 'wolf' ? 0.2 : kind === 'bunny' ? 0.13 : 0.12);
    const p: Puppet = { kind, x: at.x, y: at.y, vx: 0, vy: 0, size, born: ctx.t, dir, howlUntil: 0, seed: rand(0, 10) };
    if (kind === 'bird') {
      p.vx = dir * 120;
      p.vy = -90;
      ctx.sfx('chirp', 0.7);
      ctx.sfx('flap', 0.5);
    } else if (kind === 'bunny') {
      p.vx = dir * 170;
      p.vy = -420;
      ctx.sfx('poke', 0.4);
    } else if (kind === 'wolf') {
      p.howlUntil = ctx.t + 2600;
      this.moonUntil = ctx.t + 9000;
      ctx.sfx('ghost-woo', 0.7);
    } else {
      p.vx = dir * 50;
      ctx.sfx('flutter', 0.6);
    }
    this.puppets.push(p);
    if (this.puppets.length > 8) this.puppets.shift();
    this.made.add(kind);
    ctx.fairy({ kind: 'magic', key: `shadows:${kind}` });
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active && !this.puppets.length) return;
    const t = ctx.t;
    const v = ctx.view;
    if (active) {
      // the lamp: the room dims a little, warm light pools from the corner
      g.save();
      const lg = g.createRadialGradient(this.lamp.x, this.lamp.y, 0, this.lamp.x, this.lamp.y, Math.hypot(v.w, v.h));
      lg.addColorStop(0, 'rgba(255,214,150,0.16)');
      lg.addColorStop(0.45, 'rgba(40,24,20,0.12)');
      lg.addColorStop(1, 'rgba(8,6,16,0.42)');
      g.fillStyle = lg;
      g.fillRect(0, 0, v.w, v.h);
      g.restore();
    }
    // the moon, for the wolf
    if (t < this.moonUntil) {
      const a = clamp((this.moonUntil - t) / 1500) * clamp((t - (this.moonUntil - 9000)) / 1200);
      const mx = v.w * 0.78;
      const my = v.h * 0.18;
      const mr = v.unit * 0.07;
      g.save();
      g.globalAlpha = a;
      const halo = g.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 3);
      halo.addColorStop(0, 'rgba(255,248,220,0.35)');
      halo.addColorStop(1, 'rgba(255,248,220,0)');
      g.fillStyle = halo;
      g.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
      const mg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
      mg.addColorStop(0, '#fffbea');
      mg.addColorStop(1, '#d9d2b8');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, mr, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(150,140,120,0.25)';
      for (const [cx, cy, cr] of [[-0.3, -0.1, 0.22], [0.25, 0.3, 0.15], [0.1, -0.4, 0.1]]) {
        g.beginPath();
        g.arc(mx + cx * mr, my + cy * mr, cr * mr, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    // shadows are painted at a quarter of the size and scaled up: the
    // upscale softens their edges like a real lamp's penumbra, for free
    const q = 3;
    const sw = Math.ceil(v.w / q);
    const sh = Math.ceil(v.h / q);
    this.layer ??= document.createElement('canvas');
    if (this.layer.width !== sw || this.layer.height !== sh) {
      this.layer.width = sw;
      this.layer.height = sh;
    }
    const s = this.layer.getContext('2d')!;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, sw, sh);
    s.setTransform(1 / q, 0, 0, 1 / q, 0, 0);
    s.fillStyle = '#0c0812';
    s.strokeStyle = '#0c0812';
    // the hands' own shadows on the wall
    if (active) {
      for (const h of [ctx.hands.left, ctx.hands.right]) {
        if (!h || h.stale) continue;
        this.handShadow(s, ctx, h);
      }
    }
    for (const p of this.puppets) this.drawPuppet(s, p, t);
    g.save();
    g.globalAlpha = 0.78;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.layer, 0, 0, sw * q, sh * q);
    g.restore();
  }

  private handShadow(g: CanvasRenderingContext2D, ctx: FrameContext, h: TrackedHand) {
    const pts = h.lm.map((q) => this.wallPoint(ctx.map(q), ctx));
    const w = ctx.view.len(h.size) * 0.32;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = w;
    g.beginPath();
    for (const [a, b] of BONES) {
      g.moveTo(pts[a].x, pts[a].y);
      g.lineTo(pts[b].x, pts[b].y);
    }
    g.stroke();
    g.beginPath();
    PALM.forEach((i, k) => (k ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y)));
    g.closePath();
    g.fill();
    g.stroke();
  }

  private drawPuppet(g: CanvasRenderingContext2D, p: Puppet, t: number) {
    const age = (t - p.born) / 1000;
    const S = p.size * clamp(age * 3 + 0.4, 0.4, 1);
    g.save();
    g.translate(p.x, p.y);
    g.scale(p.dir, 1);
    switch (p.kind) {
      case 'bird': {
        const flap = Math.sin(age * 14);
        g.rotate(-0.15);
        g.beginPath();
        g.ellipse(0, 0, S * 0.42, S * 0.17, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(S * 0.38, -S * 0.1, S * 0.13, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(S * 0.48, -S * 0.12);
        g.lineTo(S * 0.68, -S * 0.06);
        g.lineTo(S * 0.48, -S * 0.02);
        g.fill();
        // tail fan
        g.beginPath();
        g.moveTo(-S * 0.35, 0);
        g.lineTo(-S * 0.75, -S * 0.14);
        g.lineTo(-S * 0.72, S * 0.12);
        g.closePath();
        g.fill();
        // wings
        for (const k of [1, 0.7]) {
          g.save();
          g.globalAlpha = k;
          g.beginPath();
          g.moveTo(-S * 0.1, -S * 0.05);
          g.quadraticCurveTo(-S * 0.1, -S * 0.6 * flap * k - S * 0.1, -S * 0.55, -S * 0.75 * flap * k);
          g.quadraticCurveTo(-S * 0.25, -S * 0.25 * flap, S * 0.15, -S * 0.04);
          g.closePath();
          g.fill();
          g.restore();
        }
        break;
      }
      case 'bunny': {
        const air = p.vy < 0 ? 1 : 0;
        g.rotate(air ? -0.12 : 0.05);
        g.beginPath();
        g.ellipse(-S * 0.05, -S * 0.25, S * 0.38, S * 0.26, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(S * 0.32, -S * 0.42, S * 0.17, 0, Math.PI * 2);
        g.fill();
        // ears, flopping back in the air
        for (const k of [0, 1]) {
          g.save();
          g.translate(S * (0.3 + k * 0.06), -S * 0.55);
          g.rotate(-0.25 - air * 0.5 - k * 0.15 + Math.sin(age * 9) * 0.05);
          g.beginPath();
          g.ellipse(0, -S * 0.24, S * 0.06, S * 0.26, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        g.beginPath();
        g.arc(-S * 0.42, -S * 0.3, S * 0.09, 0, Math.PI * 2);
        g.fill();
        // legs
        g.lineWidth = S * 0.08;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(-S * 0.2, -S * 0.1);
        g.lineTo(-S * 0.32 - air * S * 0.15, 0);
        g.moveTo(S * 0.18, -S * 0.1);
        g.lineTo(S * 0.22 + air * S * 0.12, 0);
        g.stroke();
        break;
      }
      case 'wolf': {
        const howl = t < p.howlUntil;
        const run = howl ? 0 : Math.sin(age * 16);
        // body
        g.beginPath();
        g.ellipse(0, -S * 0.42, S * 0.48, S * 0.18, howl ? -0.35 : 0, 0, Math.PI * 2);
        g.fill();
        // legs
        g.lineWidth = S * 0.07;
        g.lineCap = 'round';
        g.beginPath();
        if (howl) {
          g.moveTo(S * 0.25, -S * 0.5);
          g.lineTo(S * 0.3, 0);
          g.moveTo(S * 0.12, -S * 0.45);
          g.lineTo(S * 0.15, 0);
          g.moveTo(-S * 0.3, -S * 0.22);
          g.lineTo(-S * 0.05, -S * 0.02);
        } else {
          for (const [x0, ph] of [[S * 0.3, 0], [S * 0.18, Math.PI], [-S * 0.3, Math.PI], [-S * 0.4, 0]] as [number, number][]) {
            g.moveTo(x0, -S * 0.35);
            g.lineTo(x0 + Math.sin(age * 16 + ph) * S * 0.14, 0);
          }
        }
        g.stroke();
        // head: raised to the moon while it howls
        g.save();
        g.translate(S * 0.42, howl ? -S * 0.75 : -S * 0.55);
        g.rotate(howl ? -0.9 : 0.1 + run * 0.05);
        g.beginPath();
        g.ellipse(0, 0, S * 0.16, S * 0.13, 0, 0, Math.PI * 2);
        g.fill();
        // snout, open while howling
        g.beginPath();
        g.moveTo(S * 0.08, -S * 0.08);
        g.lineTo(S * 0.38, -S * 0.02);
        g.lineTo(S * 0.36, howl ? S * 0.02 : S * 0.04);
        g.lineTo(S * 0.08, S * 0.08);
        g.fill();
        if (howl) {
          g.beginPath();
          g.moveTo(S * 0.1, S * 0.07);
          g.lineTo(S * 0.34, S * 0.1);
          g.lineTo(S * 0.1, S * 0.11);
          g.fill();
        }
        // ears
        g.beginPath();
        g.moveTo(-S * 0.06, -S * 0.1);
        g.lineTo(-S * 0.02, -S * 0.32);
        g.lineTo(S * 0.06, -S * 0.1);
        g.moveTo(-S * 0.14, -S * 0.08);
        g.lineTo(-S * 0.14, -S * 0.28);
        g.lineTo(-S * 0.02, -S * 0.1);
        g.fill();
        g.restore();
        // bushy tail
        g.beginPath();
        g.moveTo(-S * 0.42, -S * 0.48);
        g.quadraticCurveTo(-S * 0.75, -S * (0.45 + run * 0.05), -S * 0.85, -S * 0.2);
        g.quadraticCurveTo(-S * 0.62, -S * 0.32, -S * 0.42, -S * 0.36);
        g.fill();
        break;
      }
      case 'butterfly': {
        const k = 0.25 + 0.75 * Math.abs(Math.sin(age * 9));
        g.rotate(Math.sin(age * 2) * 0.15);
        g.save();
        g.scale(k, 1);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(s * S * 0.26, -S * 0.16, S * 0.26, S * 0.22, s * 0.5, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.ellipse(s * S * 0.18, S * 0.14, S * 0.16, S * 0.14, -s * 0.4, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        g.beginPath();
        g.ellipse(0, 0, S * 0.04, S * 0.24, 0, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = S * 0.02;
        g.beginPath();
        g.moveTo(0, -S * 0.22);
        g.quadraticCurveTo(S * 0.06, -S * 0.36, S * 0.12, -S * 0.4);
        g.moveTo(0, -S * 0.22);
        g.quadraticCurveTo(-S * 0.06, -S * 0.36, -S * 0.12, -S * 0.4);
        g.stroke();
        break;
      }
    }
    g.restore();
  }

  status(): TrickStatus {
    const done = this.made.size;
    if (this.holdKind) return { text: `A ${this.holdKind}! Hold it still…`, progress: null, step: 2 };
    if (done === 0) return { text: 'Make a hand shadow: a bird, a bunny or a wolf', progress: null, step: 1 };
    if (!this.made.has('wolf')) return { text: 'Now try a wolf: flat hand, sideways, thumb up', progress: done / 4, step: 3 };
    if (!this.made.has('butterfly')) return { text: 'Two open hands, thumbs crossed: a butterfly!', progress: done / 4, step: 3 };
    return { text: 'Make another shadow!', progress: 1, step: 3 };
  }
}
