import { VecFilter, clamp, lerp, rand, type Vec2 } from '../../core/math';
import { radialGlow } from '../../effects/draw';
import { frostFlake } from '../../effects/elementFx';
import { glowSprite, starSprite } from '../../effects/sprites';
import { CLIMATES, TwoHandShake, drawGlobeAurora, drawRoomAurora, roomWeather, type Climate } from '../snowglobe/climate';
import type { FrameContext, Trick, TrickStatus } from '../types';

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  /** resting on the snow */
  rest: boolean;
  /** its colour (a petal's pink, a leaf's orange …) and its spin */
  c: string;
  rot: number;
}

type Phase = 'idle' | 'armed' | 'globe' | 'melt';

/** the snowy ground inside the globe, in globe units (radius 1, y down) */
const ground = (x: number) => 0.5 - 0.07 * Math.cos(x * 1.7) + 0.03 * Math.sin(x * 4.1);

/**
 * THE SNOW GLOBE — palms together, then pull them apart: a glass snow globe
 * forms between the hands, a tiny winter inside it, and a tiny you standing
 * in the snow (cut out of the camera live). Shake the hands and the snow
 * swirls up, then drifts down and settles on the ground; shake hard and the
 * snow escapes into the room. Two fists (or letting go) melt it.
 *
 * Shaking it with BOTH hands changes its weather (snow → aurora → spring →
 * autumn → a starry night → rain → a fantasy glow → snow …), and each new
 * weather spills out into the room for a few seconds (snow/climate.ts). A
 * shake of one hand alone only makes the snow dance.
 */
export class SnowGlobeTrick implements Trick {
  readonly id = 'snowglobe' as const;
  phase: Phase = 'idle';
  private center = new VecFilter(1.6, 0.02);
  private pos: Vec2 = { x: 0, y: 0 };
  private prevPos: Vec2 | null = null;
  private vel: Vec2 = { x: 0, y: 0 };
  private R = 0;
  private flakes: Flake[] = [];
  /** 0.. how much shaking just happened (decays) */
  private shake = 0;
  private stillSince = 0;
  private shaken = false;
  private storms = 0;
  private stormAt = 0;
  private bornAt = 0;
  private meltAt = 0;
  private lastShakeLine = -1e9;
  private hinted = false;
  private step = 0;
  /** the weather inside (an index into CLIMATES) */
  private ci = 0;
  private shaker = new TwoHandShake();
  private changedAt = -1e9;
  /** the weather spilling into the room: since when, and how strong */
  private roomAt = -1e9;
  private roomK = 0;
  private loneHinted = false;
  /** a globe made by command (no hands holding it): it stays put until two fists or a reset */
  private commanded = false;

  /** the weather inside the globe now */
  get climate(): Climate {
    return CLIMATES[this.ci];
  }

  enter(ctx: FrameContext) {
    this.reset();
    ctx.gestures.portal.reset();
  }
  exit(ctx: FrameContext) {
    ctx.gestures.portal.reset();
    this.reset();
  }
  reset() {
    this.phase = 'idle';
    this.R = 0;
    this.flakes = [];
    this.shake = 0;
    this.shaken = false;
    this.storms = 0;
    this.prevPos = null;
    this.hinted = false;
    this.step = 0;
    this.ci = 0;
    this.shaker.reset();
    this.changedAt = -1e9;
    this.roomAt = -1e9;
    this.loneHinted = false;
    this.commanded = false;
  }

  // ------------------------------------------------------------ commands
  /** a globe in the middle of the stage, without hands (the command vocabulary) */
  commandShow(ctx: FrameContext): string | null {
    if (this.phase === 'globe') return 'The snow globe is already here.';
    this.phase = 'globe';
    this.commanded = true;
    this.bornAt = ctx.t;
    this.pos = { x: ctx.view.w * 0.5, y: ctx.view.h * 0.45 };
    this.R = ctx.view.unit * 0.26;
    this.seedFlakes(Math.round(160 + 120 * ctx.intensity));
    this.step = Math.max(this.step, 2);
    ctx.sfx('sparkle', 0.7);
    ctx.fairy({ kind: 'magic', key: 'snowglobe:appear' });
    return null;
  }
  /** the next weather, as if both hands had shaken it */
  commandWeather(ctx: FrameContext): string | null {
    if (this.phase !== 'globe') this.commandShow(ctx);
    this.changeClimate(ctx, ctx.t);
    return null;
  }

  wantsSegmentation(active: boolean) {
    return active && (this.phase === 'globe' || this.phase === 'armed');
  }

  private seedFlakes(n: number) {
    this.flakes = [];
    for (let i = 0; i < n; i++) {
      const x = rand(-0.85, 0.85);
      // a fresh globe starts mid-flurry, so you see it snow
      this.flakes.push({ x, y: rand(-0.85, ground(x)), vx: rand(-0.1, 0.1), vy: rand(0, 0.1), s: rand(0.008, 0.02), rest: false, c: '#ffffff', rot: rand(0, 6.28) });
    }
  }

  update(ctx: FrameContext, active: boolean) {
    const t = ctx.t;
    const dt = Math.min(ctx.dt, 0.05);
    if (!active) return;
    const st = ctx.gestures.portalState;
    const l = ctx.hands.left;
    const r = ctx.hands.right;
    const fists = l && r && !l.stale && !r.stale && l.features.shape === 'fist' && r.features.shape === 'fist';

    // (a globe made by command stays until two fists, or until real hands take it)
    if (this.commanded && (fists || st.phase === 'opening' || st.phase === 'open')) this.commanded = false;
    if (this.phase === 'globe' && (fists || (!this.commanded && (st.phase === 'collapse' || st.phase === 'idle')))) {
      this.phase = 'melt';
      this.meltAt = t;
      ctx.sfx('vanish', 0.5);
      ctx.fairy({ kind: 'magic', key: 'snowglobe:bye' });
      // the globe bursts into a puff of snow
      for (let i = 0; i < 40 * ctx.intensity + 10; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(60, 260);
        ctx.particles.spawn({ sprite: frostFlake(), x: this.pos.x + Math.cos(a) * this.R * 0.6, y: this.pos.y + Math.sin(a) * this.R * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, gravity: 120, drag: 1.4, size: rand(6, 14), max: rand(1, 2), vrot: rand(-3, 3), additive: true });
      }
    }
    if (this.phase === 'melt') {
      this.R = lerp(this.R, 0, clamp(dt * 6));
      if (t - this.meltAt > 900) this.reset();
      return;
    }

    const open = st.phase === 'opening' || st.phase === 'open';
    if (this.commanded) {
      // held by magic in the middle of the stage
    } else if (open) {
      const c = this.center.filter(ctx.map(st.center), t);
      // the globe sits between the palms; the hands hold its sides
      const target = clamp(ctx.view.len(st.radius) * 0.92, ctx.view.unit * 0.08, ctx.view.unit * 0.3);
      if (this.phase !== 'globe') {
        this.phase = 'globe';
        this.bornAt = t;
        this.R = target * 0.3;
        this.pos = c;
        this.seedFlakes(Math.round(160 + 120 * ctx.intensity));
        ctx.sfx('sparkle', 0.7);
        ctx.fairy({ kind: 'magic', key: 'snowglobe:appear' });
        this.step = Math.max(this.step, 2);
      }
      this.pos = c;
      this.R = lerp(this.R, target, clamp(dt * 5));
    } else if (st.phase === 'armed') {
      if (this.phase === 'idle') this.phase = 'armed';
      this.pos = this.center.filter(ctx.map(st.center), t);
      this.step = Math.max(this.step, 1);
    } else if (this.phase === 'armed') this.phase = 'idle';

    if (this.phase === 'idle' && !this.hinted && (l || r)) {
      this.hinted = true;
      ctx.fairy({ kind: 'magic', key: 'snowglobe:hint' });
    }
    if (this.phase !== 'globe') {
      this.prevPos = null;
      return;
    }

    // ---- shaking: the globe's acceleration throws the snow about (inertia)
    let ax = 0;
    let ay = 0;
    if (this.prevPos && dt > 0) {
      const vx = (this.pos.x - this.prevPos.x) / dt;
      const vy = (this.pos.y - this.prevPos.y) / dt;
      ax = (vx - this.vel.x) / dt;
      ay = (vy - this.vel.y) / dt;
      this.vel = { x: lerp(this.vel.x, vx, 0.5), y: lerp(this.vel.y, vy, 0.5) };
    }
    this.prevPos = { ...this.pos };
    const R = Math.max(this.R, 1);
    // in globe units per second², ignoring tracking jitter
    const a = Math.hypot(ax, ay) / R;
    const jolt = a > 14 ? a - 14 : 0;
    // a shake counts only when both hands shake (one hand waving is not a shake)
    const handAt = (hd: typeof l) => (hd && !hd.stale ? ctx.map(hd.palm) : null);
    const sh = this.shaker.update(handAt(l), handAt(r), dt, R);
    this.shake = sh.both;
    if (sh.lone > 0.8 && sh.both < 0.15 && !this.loneHinted) {
      this.loneHinted = true;
      ctx.fairy({ kind: 'magic', key: 'snowglobe:twohands' });
    }
    // ---- both hands shook: the weather inside changes (and spills into the room)
    if (this.shake > 0.6 && t - this.changedAt > 3000) this.changeClimate(ctx, t);
    if (jolt > 0) {
      this.stillSince = t;
      const kx = (-ax / R) * dt * 0.06;
      const ky = (-ay / R) * dt * 0.06;
      for (const f of this.flakes) {
        if (f.rest && Math.random() > 0.35 + jolt * 0.02) continue;
        f.rest = false;
        f.vx += kx * rand(0.6, 1.4) + rand(-1, 1) * jolt * 0.004;
        f.vy += ky * rand(0.6, 1.4) - rand(0, 1) * jolt * 0.006;
      }
    }
    if (this.shake > 0.6 && t - this.lastShakeLine > 9000) {
      this.lastShakeLine = t;
      this.shaken = true;
      this.step = Math.max(this.step, 3);
    }
    // ---- shake hard: the weather escapes into the room
    if (this.shake > 2.2 && t - this.stormAt > 6000) {
      this.stormAt = t;
      this.storms++;
      if (this.climate.fleck === 'snow') ctx.fairy({ kind: 'magic', key: 'snowglobe:storm' });
      ctx.sfx('whoosh', 0.6);
    }
    const storm = this.storms > 0 && t - this.stormAt < 7000 ? 1 - (t - this.stormAt) / 7000 : 0;
    const spill = t - this.roomAt < 6000 ? 1 - (t - this.roomAt) / 6000 : 0;
    this.roomK = Math.max(storm, spill * 0.6);
    if (this.roomK > 0) roomWeather(ctx, this.climate, this.roomK, dt);
    // ---- settling quietly after a shake
    if (this.shaken && this.shake < 0.05 && t - this.stillSince > 4500) {
      this.shaken = false;
      ctx.fairy({ kind: 'magic', key: 'snowglobe:settle' });
    }

    // ---- the snow: slow fall through "water", resting on the ground
    const swirl = Math.min(1, this.shake);
    const cl = this.climate;
    const fall = cl.fall;
    for (const f of this.flakes) {
      if (f.rest) continue;
      f.vy += 0.16 * dt * fall;
      f.rot += (f.vx * 6 + 0.6) * dt;
      // a gentle swirl while stirred
      f.vx += -f.y * swirl * 0.25 * dt + Math.sin(t * 0.0013 + f.s * 400) * 0.02 * dt;
      f.vy += f.x * swirl * 0.25 * dt;
      const drag = Math.exp(-dt * 1.6);
      f.vx *= drag;
      f.vy *= drag;
      // terminal speed in the liquid (rain falls fast, the glow's motes rise)
      if (fall >= 0) f.vy = Math.min(f.vy, (0.12 + f.s * 2) * Math.max(1, fall * 0.6));
      else f.vy = Math.max(f.vy, (0.12 + f.s * 2) * fall);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      // the glass
      const d = Math.hypot(f.x, f.y);
      if (d > 0.9) {
        f.x *= 0.9 / d;
        f.y *= 0.9 / d;
        f.vx *= -0.3;
        f.vy *= -0.3;
      }
      const gy = ground(f.x);
      // rain and stars and motes do not settle: they start again (a raindrop at the
      // top, a mote at the ground)
      if (!cl.rests && (f.y >= gy || f.y < -0.88)) {
        f.x = rand(-0.8, 0.8);
        f.y = fall < 0 ? ground(f.x) - 0.02 : rand(-0.88, -0.6);
        f.vx = rand(-0.05, 0.05);
        f.vy = fall < 0 ? -0.05 : 0;
        continue;
      }
      if (f.y >= gy) {
        f.y = gy;
        if (Math.hypot(f.vx, f.vy) < 0.25) {
          f.rest = true;
          f.vx = 0;
          f.vy = 0;
        } else f.vy *= -0.2;
      }
    }
  }

  /** the next weather: the flecks change into its own (snow into petals, leaves, rain …) */
  private changeClimate(ctx: FrameContext, t: number) {
    this.changedAt = t;
    this.roomAt = t;
    this.ci = (this.ci + 1) % CLIMATES.length;
    const c = this.climate;
    this.step = Math.max(this.step, 3);
    for (const f of this.flakes) {
      f.rest = false;
      f.c = c.colours[(Math.random() * c.colours.length) | 0];
      f.vy -= rand(0.1, 0.4);
      f.vx += rand(-0.2, 0.2);
    }
    ctx.sfx('sparkle', 0.8);
    ctx.sfx('chime', 0.5);
    ctx.fairy({ kind: 'magic', key: `snowglobe:${c.id}` as const });
    // a burst of the new weather's light out of the glass
    for (let i = 0; i < 18 * ctx.intensity + 6; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(80, 220);
      ctx.particles.spawn({ sprite: starSprite(c.colours[i % c.colours.length]), x: this.pos.x + Math.cos(a) * this.R, y: this.pos.y + Math.sin(a) * this.R, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.6, size: rand(7, 13), max: rand(0.7, 1.2), additive: true });
    }
  }

  render(g: CanvasRenderingContext2D, ctx: FrameContext, active: boolean) {
    if (!active) return;
    // the aurora spills across the room's sky too
    if (this.phase === 'globe') {
      const auroraK = this.climate.id === 'aurora' ? 0.55 + 0.45 * this.roomK : 0;
      drawRoomAurora(g, ctx.view.w, ctx.view.h, ctx.t, auroraK);
    }
    const t = ctx.t;
    const { x, y } = this.pos;
    if (this.phase === 'armed') {
      // cold light gathering between the palms
      const k = 0.5 + 0.5 * Math.sin(t / 180);
      radialGlow(g, x, y, ctx.view.unit * (0.06 + 0.02 * k), '#cfe8ff', 0.5);
      return;
    }
    const R = this.R;
    if (R < 4) return;
    const born = clamp((t - this.bornAt) / 600);
    this.drawBase(g, x, y, R);
    g.save();
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.clip();
    this.drawWinter(g, ctx, x, y, R);
    this.drawFlecks(g, ctx, x, y, R);
    g.globalAlpha = 1;
    g.restore();
    this.drawGlass(g, x, y, R, born);
  }

  /** the falling (or rising) things of the weather: snow, petals, leaves, stars, rain, motes */
  private drawFlecks(g: CanvasRenderingContext2D, ctx: FrameContext, x: number, y: number, R: number) {
    const kind = this.climate.fleck;
    const t = ctx.t;
    if (kind === 'mote' || kind === 'star') {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const f of this.flakes) {
        const tw = 0.55 + 0.45 * Math.sin(t / 260 + f.s * 900);
        const sz = Math.max(2, f.s * R * (kind === 'mote' ? 3.2 : 2.4)) * tw;
        g.globalAlpha = 0.9;
        g.drawImage(kind === 'mote' ? glowSprite(f.c) : starSprite(f.c), x + f.x * R - sz, y + f.y * R - sz, sz * 2, sz * 2);
      }
      g.restore();
      return;
    }
    if (kind === 'rain') {
      g.strokeStyle = 'rgba(210,232,255,0.7)';
      g.lineWidth = Math.max(1, R * 0.008);
      g.beginPath();
      for (const f of this.flakes) {
        const px = x + f.x * R;
        const py = y + f.y * R;
        g.moveTo(px, py);
        g.lineTo(px - f.vx * R * 0.05, py - Math.max(0.04, f.vy * 0.08) * R);
      }
      g.stroke();
      return;
    }
    for (const f of this.flakes) {
      const sz = Math.max(1, f.s * R);
      const px = x + f.x * R;
      const py = y + f.y * R;
      g.globalAlpha = f.rest ? 0.95 : 0.88;
      g.fillStyle = kind === 'snow' ? '#ffffff' : f.c;
      g.beginPath();
      if (kind === 'snow') g.arc(px, py, sz, 0, Math.PI * 2);
      // a petal or a leaf: a small spinning oval (it flattens as it turns)
      else g.ellipse(px, py, sz * (kind === 'leaf' ? 1.9 : 1.5), sz * 0.8 * Math.max(0.25, Math.abs(Math.cos(f.rot))), f.rot * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** the scene inside: its weather's sky, pines, a cottage, the ground and a tiny you */
  private drawWinter(g: CanvasRenderingContext2D, ctx: FrameContext, x: number, y: number, R: number) {
    const cl = this.climate;
    const sky = g.createLinearGradient(0, y - R, 0, y + R * 0.5);
    sky.addColorStop(0, cl.sky[0]);
    sky.addColorStop(0.6, cl.sky[1]);
    sky.addColorStop(1, cl.sky[2]);
    g.fillStyle = sky;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    // the sky's own things: an aurora, a moon and stars, rain clouds, a sun
    if (cl.id === 'stars') {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 26; i++) {
        const sx = x + (((i * 73) % 100) / 50 - 1) * R * 0.9;
        const sy = y - R * 0.95 + ((i * 37) % 60) / 100 * R;
        g.globalAlpha = 0.5 + 0.5 * Math.sin(ctx.t / 400 + i);
        g.fillRect(sx, sy, Math.max(1, R * 0.012), Math.max(1, R * 0.012));
      }
      g.globalAlpha = 1;
      radialGlow(g, x - R * 0.45, y - R * 0.5, R * 0.35, '#fff3c8', 0.4);
      g.fillStyle = '#fff6dc';
      g.beginPath();
      g.arc(x - R * 0.45, y - R * 0.5, R * 0.1, 0, Math.PI * 2);
      g.fill();
    } else if (cl.id === 'rain') {
      g.fillStyle = 'rgba(40,48,64,0.75)';
      for (const [cx2, cy2, cr] of [[-0.5, -0.75, 0.32], [0, -0.82, 0.38], [0.5, -0.74, 0.3]] as const) {
        g.beginPath();
        g.ellipse(x + cx2 * R, y + cy2 * R, cr * R, cr * R * 0.45, 0, 0, Math.PI * 2);
        g.fill();
      }
    } else if (cl.id === 'spring' || cl.id === 'autumn') {
      radialGlow(g, x + R * 0.5, y - R * 0.35, R * 0.45, cl.id === 'spring' ? '#fff6c0' : '#ffb060', 0.5);
    }
    drawGlobeAurora(g, x, y, R, ctx.t, cl.aurora * (0.8 + 0.2 * Math.sin(ctx.t / 900)));
    // pines on the far hill
    const pine = (px: number, py: number, h: number, c: string) => {
      g.fillStyle = c;
      for (let k = 0; k < 3; k++) {
        const w = h * (0.42 - k * 0.1);
        const top = py - h * (0.45 + k * 0.28);
        g.beginPath();
        g.moveTo(px, top - h * 0.18);
        g.lineTo(px - w, top + h * 0.32);
        g.lineTo(px + w, top + h * 0.32);
        g.closePath();
        g.fill();
      }
      // snow on the branches
      if (!cl.snowy) return;
      g.fillStyle = 'rgba(235,245,255,0.85)';
      g.beginPath();
      g.moveTo(px, py - h * 1.01);
      g.lineTo(px - h * 0.08, py - h * 0.86);
      g.lineTo(px + h * 0.08, py - h * 0.86);
      g.fill();
    };
    pine(x - R * 0.62, y + R * 0.28, R * 0.42, cl.pine[0]);
    pine(x - R * 0.42, y + R * 0.32, R * 0.3, cl.pine[1]);
    pine(x + R * 0.66, y + R * 0.27, R * 0.38, cl.pine[0]);
    // a cottage with a warm window
    const cx = x + R * 0.36;
    const cy = y + R * 0.34;
    const cw = R * 0.24;
    g.fillStyle = '#4a2c1e';
    g.fillRect(cx - cw / 2, cy - cw * 0.55, cw, cw * 0.55);
    g.fillStyle = cl.snowy ? '#eef4ff' : '#7a3326';
    g.beginPath();
    g.moveTo(cx - cw * 0.65, cy - cw * 0.5);
    g.lineTo(cx, cy - cw * 0.95);
    g.lineTo(cx + cw * 0.65, cy - cw * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffcf6a';
    g.fillRect(cx - cw * 0.3, cy - cw * 0.38, cw * 0.18, cw * 0.16);
    g.fillRect(cx + cw * 0.08, cy - cw * 0.38, cw * 0.18, cw * 0.16);
    radialGlow(g, cx, cy - cw * 0.3, cw * 0.9, '#ffb84a', 0.35);
    // snowy ground with blue shadow
    g.beginPath();
    g.moveTo(x - R, y + R);
    for (let i = 0; i <= 24; i++) {
      const u = -1 + (i / 24) * 2;
      g.lineTo(x + u * R, y + ground(u) * R);
    }
    g.lineTo(x + R, y + R);
    g.closePath();
    const sn = g.createLinearGradient(0, y + R * 0.4, 0, y + R);
    sn.addColorStop(0, cl.ground[0]);
    sn.addColorStop(0.5, cl.ground[1]);
    sn.addColorStop(1, cl.ground[2]);
    g.fillStyle = sn;
    g.fill();
    // spring flowers and glowing mushrooms dot the ground
    if (cl.id === 'spring' || cl.id === 'glow') {
      for (let i = 0; i < 14; i++) {
        const u = -0.85 + (i / 13) * 1.7;
        if (Math.abs(u) < 0.18) continue;
        const fx = x + u * R;
        const fy = y + ground(u) * R + R * (0.04 + ((i * 29) % 10) / 100);
        const c = cl.colours[i % cl.colours.length];
        if (cl.id === 'glow') radialGlow(g, fx, fy, R * 0.06, c, 0.6);
        g.fillStyle = c;
        g.beginPath();
        g.arc(fx, fy, Math.max(1.2, R * 0.018), 0, Math.PI * 2);
        g.fill();
      }
    }
    // a tiny you, standing in the snow (or a snowman while there is no mask yet)
    const cut = ctx.person();
    if (cut) {
      const fw = ctx.frame.width;
      const fh = ctx.frame.height;
      const h = R * 0.95;
      const w = (h * fw) / fh;
      const bottom = y + ground(0) * R + R * 0.04;
      g.save();
      g.translate(x, bottom);
      g.scale(-1, 1);
      g.drawImage(cut, -w / 2, -h, w, h);
      g.restore();
      // cold moonlight on the tiny you
      g.save();
      g.globalCompositeOperation = 'soft-light';
      g.fillStyle = 'rgba(120,160,230,0.35)';
      g.fillRect(x - w / 2, bottom - h, w, h);
      g.restore();
    } else this.drawSnowman(g, x, y + ground(0) * R, R);
  }

  private drawSnowman(g: CanvasRenderingContext2D, x: number, gy: number, R: number) {
    const ball = (cy: number, r: number) => {
      const gr = g.createRadialGradient(x - r * 0.35, cy - r * 0.4, r * 0.1, x, cy, r);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.7, '#e3ebf6');
      gr.addColorStop(1, '#9fb3cf');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, cy, r, 0, Math.PI * 2);
      g.fill();
    };
    const r1 = R * 0.16;
    const r2 = R * 0.12;
    const r3 = R * 0.085;
    ball(gy - r1 * 0.85, r1);
    ball(gy - r1 * 1.7 - r2 * 0.7, r2);
    const hy = gy - r1 * 1.7 - r2 * 1.5 - r3 * 0.6;
    ball(hy, r3);
    g.fillStyle = '#ff8a2a';
    g.beginPath();
    g.moveTo(x, hy);
    g.lineTo(x + r3 * 0.9, hy + r3 * 0.12);
    g.lineTo(x, hy + r3 * 0.24);
    g.fill();
    g.fillStyle = '#b3242f';
    g.fillRect(x - r2 * 0.9, hy + r3 * 0.75, r2 * 1.8, r3 * 0.35);
  }

  /** a turned wooden base with a gold band, under the globe */
  private drawBase(g: CanvasRenderingContext2D, x: number, y: number, R: number) {
    const top = y + R * 0.8;
    const h = R * 0.42;
    const w1 = R * 0.78;
    const w2 = R * 0.95;
    g.save();
    const wood = g.createLinearGradient(x - w2, 0, x + w2, 0);
    wood.addColorStop(0, '#2a140b');
    wood.addColorStop(0.35, '#6b3a1f');
    wood.addColorStop(0.55, '#8a5030');
    wood.addColorStop(1, '#22100a');
    g.fillStyle = wood;
    g.beginPath();
    g.moveTo(x - w1, top);
    g.lineTo(x + w1, top);
    g.lineTo(x + w2, top + h);
    g.lineTo(x - w2, top + h);
    g.closePath();
    g.fill();
    g.beginPath();
    g.ellipse(x, top + h, w2, R * 0.08, 0, 0, Math.PI);
    g.fill();
    const gold = g.createLinearGradient(x - w1, 0, x + w1, 0);
    gold.addColorStop(0, '#6b4a12');
    gold.addColorStop(0.4, '#f3d27a');
    gold.addColorStop(0.6, '#fff1b8');
    gold.addColorStop(1, '#6b4a12');
    g.fillStyle = gold;
    g.fillRect(x - w1 * 1.04, top + h * 0.12, w1 * 2.08, h * 0.16);
    g.restore();
  }

  /** the glass: darker where you look through more of it, a window reflection, a caustic */
  private drawGlass(g: CanvasRenderingContext2D, x: number, y: number, R: number, born: number) {
    g.save();
    const edge = g.createRadialGradient(x, y, R * 0.7, x, y, R);
    edge.addColorStop(0, 'rgba(200,230,255,0)');
    edge.addColorStop(0.85, 'rgba(170,210,245,0.18)');
    edge.addColorStop(1, 'rgba(230,245,255,0.55)');
    g.fillStyle = edge;
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'lighter';
    // window reflection, top left
    g.globalAlpha = 0.5;
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.ellipse(x - R * 0.42, y - R * 0.5, R * 0.22, R * 0.11, -0.7, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.9;
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = Math.max(1.5, R * 0.025);
    g.lineCap = 'round';
    g.beginPath();
    g.arc(x, y, R * 0.9, Math.PI * 1.08, Math.PI * 1.38);
    g.stroke();
    // a caustic on the bottom right where light focuses through the water
    g.globalAlpha = 0.35;
    g.lineWidth = Math.max(1, R * 0.05);
    g.strokeStyle = 'rgba(220,240,255,0.6)';
    g.beginPath();
    g.arc(x, y, R * 0.86, Math.PI * 0.12, Math.PI * 0.42);
    g.stroke();
    // forming: a shimmer runs over the new glass
    if (born < 1) {
      g.globalAlpha = 1 - born;
      g.drawImage(glowSprite('#cfe8ff'), x - R * 1.3, y - R * 1.3, R * 2.6, R * 2.6);
    }
    g.restore();
    // thin crisp rim
    g.strokeStyle = 'rgba(235,248,255,0.55)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.stroke();
  }

  status(ctx: FrameContext): TrickStatus {
    const focus = this.phase === 'globe' ? { x: this.pos.x, y: this.pos.y, r: this.R * 1.3 } : null;
    void ctx;
    switch (this.phase) {
      case 'armed':
        return { text: 'Now slowly pull your hands apart…', progress: null, step: 1 };
      case 'globe':
        if (this.step >= 3) return { text: `${this.climate.name}! Shake BOTH hands again for the next weather · two fists melt it`, progress: clamp(this.shake / 0.6), step: 3, focus };
        return { text: 'Shake BOTH hands to change the weather', progress: clamp(this.shake / 0.6), step: 2, focus };
      case 'melt':
        return { text: 'The globe melts away…', progress: null, step: 3, handsFree: true };
      default:
        return { text: 'Bring both open palms close together', progress: null, step: 0 };
    }
  }
}
