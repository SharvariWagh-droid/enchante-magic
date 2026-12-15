/**
 * Pooled 2D particle system. Particles live in stage (CSS px) space.
 * Additive particles (light, sparks) and normal ones (petals, leaves) are
 * drawn in two batches to minimise canvas state changes.
 */
export interface Anchor {
  x: number;
  y: number;
  /** multiplies local offsets */
  scale: number;
  angle: number;
}

export interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  /** end size multiplier */
  grow: number;
  rot: number;
  vrot: number;
  sprite: CanvasImageSource;
  additive: boolean;
  drag: number;
  gravity: number;
  turb: number;
  /** 0..1 amount of 3D "flip" flutter (petals, leaves) */
  flutter: number;
  phase: number;
  alpha: number;
  /** spring toward anchor-local target */
  target: { anchor: Anchor; ox: number; oy: number; k: number; shrink: boolean } | null;
  /** orbit around anchor */
  orbit: { anchor: Anchor; r: number; w: number; rTarget: number; ry: number } | null;
  /** twinkle frequency (0 = none) */
  twinkle: number;
  /** owner tag, so effects can safely re-target particles they spawned (pool reuse) */
  tag: number;
}

export type ParticleInit = Partial<Omit<Particle, 'alive'>> & { sprite: CanvasImageSource; x: number; y: number };

export class ParticleSystem {
  private pool: Particle[] = [];
  private live: Particle[] = [];
  max: number;
  time = 0;

  constructor(max = 2500) {
    this.max = max;
  }

  get count() {
    return this.live.length;
  }

  spawn(init: ParticleInit): Particle | null {
    if (this.live.length >= this.max) return null;
    const p: Particle = this.pool.pop() ?? ({} as Particle);
    p.alive = true;
    p.x = init.x;
    p.y = init.y;
    p.vx = init.vx ?? 0;
    p.vy = init.vy ?? 0;
    p.max = init.max ?? 1.5;
    p.life = init.life ?? p.max;
    p.size = init.size ?? 10;
    p.grow = init.grow ?? 1;
    p.rot = init.rot ?? Math.random() * Math.PI * 2;
    p.vrot = init.vrot ?? 0;
    p.sprite = init.sprite;
    p.additive = init.additive ?? true;
    p.drag = init.drag ?? 0.5;
    p.gravity = init.gravity ?? 0;
    p.turb = init.turb ?? 0;
    p.flutter = init.flutter ?? 0;
    p.phase = init.phase ?? Math.random() * 100;
    p.alpha = init.alpha ?? 1;
    p.target = init.target ?? null;
    p.orbit = init.orbit ?? null;
    p.twinkle = init.twinkle ?? 0;
    p.tag = init.tag ?? 0;
    this.live.push(p);
    return p;
  }

  forEach(fn: (p: Particle) => void) {
    this.live.forEach(fn);
  }

  clear() {
    for (const p of this.live) {
      p.alive = false;
      p.target = p.orbit = null;
      this.pool.push(p);
    }
    this.live = [];
  }

  update(dt: number) {
    this.time += dt;
    const t = this.time;
    const live = this.live;
    let w = 0;
    for (let i = 0; i < live.length; i++) {
      const p = live[i];
      p.life -= dt;
      if (p.life <= 0 || !p.alive) {
        p.alive = false;
        p.target = p.orbit = null;
        this.pool.push(p);
        continue;
      }
      if (p.orbit) {
        const o = p.orbit;
        o.r += (o.rTarget - o.r) * Math.min(dt * 1.2, 1);
        p.phase += o.w * dt;
        const s = o.anchor.scale;
        const tx = o.anchor.x + Math.cos(p.phase) * o.r * s;
        const ty = o.anchor.y + Math.sin(p.phase) * o.r * s * o.ry;
        p.vx += (tx - p.x) * 6 * dt;
        p.vy += (ty - p.y) * 6 * dt;
        p.vx *= 1 - Math.min(dt * 4, 0.9);
        p.vy *= 1 - Math.min(dt * 4, 0.9);
      } else if (p.target) {
        const g = p.target;
        const a = g.anchor;
        const c = Math.cos(a.angle);
        const s = Math.sin(a.angle);
        const tx = a.x + (g.ox * c - g.oy * s) * a.scale;
        const ty = a.y + (g.ox * s + g.oy * c) * a.scale;
        p.vx += (tx - p.x) * g.k * dt;
        p.vy += (ty - p.y) * g.k * dt;
        const damp = 1 - Math.min(dt * Math.sqrt(g.k) * 1.6, 0.95);
        p.vx *= damp;
        p.vy *= damp;
      } else {
        p.vy += p.gravity * dt;
        if (p.turb) {
          p.vx += Math.sin(p.y * 0.012 + t * 1.7 + p.phase) * p.turb * dt;
          p.vy += Math.cos(p.x * 0.011 + t * 1.3 + p.phase) * p.turb * dt;
        }
        const d = 1 - Math.min(p.drag * dt, 0.95);
        p.vx *= d;
        p.vy *= d;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      live[w++] = p;
    }
    live.length = w;
  }

  render(ctx: CanvasRenderingContext2D, dpr: number, globalAlpha = 1) {
    const t = this.time;
    for (const pass of [false, true]) {
      ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const p of this.live) {
        if (p.additive !== pass) continue;
        const age = 1 - p.life / p.max;
        // fade in over the first 10%, out over the last 35%
        let a = p.alpha * Math.min(age / 0.1, 1) * Math.min(p.life / (p.max * 0.35), 1);
        if (p.twinkle) a *= 0.55 + 0.45 * Math.sin(t * p.twinkle + p.phase);
        let size = p.size * (1 + (p.grow - 1) * age);
        if (p.target?.shrink) {
          const g = p.target;
          const a2 = g.anchor;
          const d = Math.hypot(p.x - a2.x, p.y - a2.y);
          size *= Math.min(1, 0.25 + d / (80 * a2.scale + 1));
        }
        if (a <= 0.01 || size <= 0.2) continue;
        ctx.globalAlpha = Math.min(a, 1) * globalAlpha;
        const c = Math.cos(p.rot) * size * dpr;
        const s = Math.sin(p.rot) * size * dpr;
        const fx = p.flutter ? 1 - p.flutter + p.flutter * Math.abs(Math.cos(t * 5 + p.phase)) : 1;
        ctx.setTransform(c * fx, s * fx, -s, c, p.x * dpr, p.y * dpr);
        ctx.drawImage(p.sprite, -0.5, -0.5, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
