/**
 * The Snow Globe's weathers. Shaking the globe with BOTH hands turns its little
 * world to the next one (snow, aurora, spring, autumn, a starry night, rain,
 * a fantasy glow), and the weather spills out into the room for a while.
 *
 * Also here: the two-hand shake detector (a wave of one hand does not count).
 */
import { clamp, rand, type Vec2 } from '../../core/math';
import { frostFlake } from '../../effects/elementFx';
import { dropSprite, glowSprite, leafSprite, petalSprite, starSprite } from '../../effects/sprites';
import type { FrameContext } from '../types';

export type ClimateId = 'snow' | 'aurora' | 'spring' | 'autumn' | 'stars' | 'rain' | 'glow';
export type FleckKind = 'snow' | 'petal' | 'leaf' | 'star' | 'rain' | 'mote';

export interface Climate {
  id: ClimateId;
  name: string;
  /** sky, top → horizon */
  sky: [string, string, string];
  /** the ground, top → bottom */
  ground: [string, string, string];
  pine: [string, string];
  /** snow on the branches and the roof */
  snowy: boolean;
  /** 0..1 the aurora's strength */
  aurora: number;
  fleck: FleckKind;
  colours: string[];
  /** how fast its flecks fall (× snow; below zero they rise) */
  fall: number;
  /** flecks settle on the ground (snow, petals, leaves) */
  rests: boolean;
}

export const CLIMATES: Climate[] = [
  { id: 'snow', name: 'Snowfall', sky: ['#0a1430', '#1f3a66', '#5a7fae'], ground: ['#f4f8ff', '#cfdcef', '#8ea6c8'], pine: ['#123526', '#17402e'], snowy: true, aurora: 0.25, fleck: 'snow', colours: ['#ffffff'], fall: 1, rests: true },
  {
    id: 'aurora',
    name: 'Aurora',
    sky: ['#040818', '#0b1d3a', '#1d3d5c'],
    ground: ['#e6f0ff', '#b9cbe6', '#7088b0'],
    pine: ['#0c2a20', '#113427'],
    snowy: true,
    aurora: 1,
    fleck: 'snow',
    colours: ['#ffffff', '#d8fff2'],
    fall: 0.6,
    rests: true,
  },
  {
    id: 'spring',
    name: 'Spring',
    sky: ['#7fb6ff', '#bcd9ff', '#ffe0ef'],
    ground: ['#9be07a', '#6cbf55', '#3f8a3a'],
    pine: ['#2f7a3c', '#3a8c46'],
    snowy: false,
    aurora: 0,
    fleck: 'petal',
    colours: ['#ffc2dc', '#ffe6f0', '#ff9ec7', '#ffffff'],
    fall: 0.55,
    rests: true,
  },
  {
    id: 'autumn',
    name: 'Autumn',
    sky: ['#3b2a5e', '#c8705a', '#ffc27a'],
    ground: ['#d9893f', '#b4602a', '#7a3a1a'],
    pine: ['#3a4a22', '#4b5a26'],
    snowy: false,
    aurora: 0,
    fleck: 'leaf',
    colours: ['#e8622a', '#f29b2c', '#c8381e', '#f6c445'],
    fall: 0.7,
    rests: true,
  },
  {
    id: 'stars',
    name: 'Starry night',
    sky: ['#02030c', '#0b0c2e', '#26215a'],
    ground: ['#3a4a7a', '#283660', '#141c3a'],
    pine: ['#08121e', '#0c1828'],
    snowy: true,
    aurora: 0,
    fleck: 'star',
    colours: ['#fff6c8', '#ffffff', '#cfe0ff'],
    fall: 0.05,
    rests: false,
  },
  {
    id: 'rain',
    name: 'Rain',
    sky: ['#2a3446', '#46546c', '#7a8aa2'],
    ground: ['#5f7c62', '#46604c', '#2c3e34'],
    pine: ['#1e3a2c', '#24463a'],
    snowy: false,
    aurora: 0,
    fleck: 'rain',
    colours: ['#cfe6ff'],
    fall: 5,
    rests: false,
  },
  {
    id: 'glow',
    name: 'Fantasy glow',
    sky: ['#1a0838', '#4a1a7a', '#c25ab8'],
    ground: ['#6a3aa8', '#4a2480', '#2a1050'],
    pine: ['#2a0f4a', '#3a1860'],
    snowy: false,
    aurora: 0.4,
    fleck: 'mote',
    colours: ['#ffd6ff', '#c9a7ff', '#9ff3ff', '#fff1a8'],
    fall: -0.35,
    rests: false,
  },
];

// ------------------------------------------------------------ the two-hand shake
interface HandShake {
  p: Vec2 | null;
  v: Vec2;
  e: number;
}

/**
 * Shake energy per hand, from its acceleration (above the tracking jitter); the
 * globe counts a shake only when both hands shake together.
 */
export class TwoHandShake {
  private h: { left: HandShake; right: HandShake } = { left: { p: null, v: { x: 0, y: 0 }, e: 0 }, right: { p: null, v: { x: 0, y: 0 }, e: 0 } };

  reset() {
    for (const s of [this.h.left, this.h.right]) {
      s.p = null;
      s.v = { x: 0, y: 0 };
      s.e = 0;
    }
  }

  /**
   * `left`/`right` palm positions in px (null when the hand is not seen), `R` the
   * globe radius in px (accelerations are measured in globe radii per second²).
   * Returns the energy both hands share and the energy one hand has alone.
   */
  update(left: Vec2 | null, right: Vec2 | null, dt: number, R: number) {
    for (const [s, p] of [
      [this.h.left, left],
      [this.h.right, right],
    ] as const) {
      s.e = Math.max(0, s.e - dt * 1.2);
      if (!p) {
        s.p = null;
        s.e = Math.max(0, s.e - dt * 2);
        continue;
      }
      if (s.p && dt > 0) {
        const vx = (p.x - s.p.x) / dt;
        const vy = (p.y - s.p.y) / dt;
        const a = Math.hypot(vx - s.v.x, vy - s.v.y) / dt / Math.max(R, 1);
        s.v = { x: s.v.x + (vx - s.v.x) * 0.5, y: s.v.y + (vy - s.v.y) * 0.5 };
        if (a > 14) s.e = Math.min(4, s.e + (a - 14) * dt * 0.08);
      }
      s.p = { ...p };
    }
    const both = Math.min(this.h.left.e, this.h.right.e);
    return { both, lone: Math.max(this.h.left.e, this.h.right.e) - both };
  }
}

// ------------------------------------------------------------ the weather in the room
/** the weather spilling out of the globe into the room; k = 0..1 how strong */
export function roomWeather(ctx: FrameContext, c: Climate, k: number, dt: number) {
  const { w, h } = ctx.view;
  const n = (1.5 + 4 * k) * ctx.intensity * dt * 60;
  for (let i = 0; i < n; i++) {
    const col = c.colours[(Math.random() * c.colours.length) | 0];
    switch (c.fleck) {
      case 'snow':
        ctx.particles.spawn({ sprite: frostFlake(), x: rand(0, w), y: -10, vx: rand(-30, 30), vy: rand(40, 110), turb: 40, flutter: 0.4, size: rand(5, 13), max: rand(5, 8), vrot: rand(-1.5, 1.5), additive: true, alpha: 0.9 });
        break;
      case 'petal':
        ctx.particles.spawn({ sprite: petalSprite(col, '#ffffff'), x: rand(0, w), y: -12, vx: rand(-40, 40), vy: rand(30, 70), turb: 50, flutter: 0.9, size: rand(8, 15), max: rand(5, 8), rot: rand(0, 6.28), vrot: rand(-2, 2), alpha: 0.95 });
        break;
      case 'leaf':
        ctx.particles.spawn({ sprite: leafSprite(col), x: rand(0, w), y: -12, vx: rand(-50, 50), vy: rand(40, 90), turb: 60, flutter: 1, size: rand(10, 18), max: rand(5, 8), rot: rand(0, 6.28), vrot: rand(-3, 3), alpha: 0.95 });
        break;
      case 'star':
        if (Math.random() < 0.5) ctx.particles.spawn({ sprite: starSprite(col), x: rand(0, w), y: rand(0, h * 0.55), vx: 0, vy: rand(-4, 4), size: rand(6, 14), max: rand(1.2, 2.4), twinkle: 1, additive: true });
        // now and then a shooting star
        if (Math.random() < 0.02) ctx.particles.spawn({ sprite: glowSprite('#fff6d8'), x: rand(0, w * 0.6), y: rand(0, h * 0.3), vx: rand(500, 800), vy: rand(150, 260), size: rand(6, 9), max: 0.9, additive: true });
        break;
      case 'rain':
        ctx.particles.spawn({ sprite: dropSprite(col), x: rand(0, w), y: -10, vx: rand(-20, 0), vy: rand(650, 900), size: rand(6, 10), max: 1.6, alpha: 0.55 });
        break;
      case 'mote':
        ctx.particles.spawn({ sprite: glowSprite(col), x: rand(0, w), y: h + 10, vx: rand(-20, 20), vy: rand(-80, -40), turb: 30, size: rand(5, 11), max: rand(4, 7), twinkle: 1, additive: true });
        break;
    }
  }
}

/** aurora ribbons across the top of the room (green, turquoise, blue, violet, soft pink) */
export function drawRoomAurora(g: CanvasRenderingContext2D, w: number, h: number, t: number, k: number) {
  if (k <= 0.01) return;
  const bands = [
    ['rgba(80,255,160,', 0.16, 0.0],
    ['rgba(70,240,220,', 0.22, 1.3],
    ['rgba(90,150,255,', 0.28, 2.4],
    ['rgba(170,110,255,', 0.2, 3.6],
    ['rgba(255,150,210,', 0.32, 4.7],
  ] as const;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [c, yk, ph] of bands) {
    const y0 = h * yk;
    const amp = h * 0.05;
    const thick = h * 0.13;
    const gr = g.createLinearGradient(0, y0 - thick, 0, y0 + thick * 0.4);
    gr.addColorStop(0, `${c}0)`);
    gr.addColorStop(0.7, `${c}${(0.22 * k).toFixed(3)})`);
    gr.addColorStop(1, `${c}0)`);
    g.fillStyle = gr;
    g.beginPath();
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const y = y0 + Math.sin(i * 0.7 + t * 0.0006 + ph) * amp + Math.sin(i * 0.23 + t * 0.0011 + ph * 2) * amp * 0.6;
      if (i === 0) g.moveTo(x, y - thick);
      else g.lineTo(x, y - thick);
    }
    for (let i = steps; i >= 0; i--) {
      const x = (i / steps) * w;
      const y = y0 + Math.sin(i * 0.7 + t * 0.0006 + ph) * amp + Math.sin(i * 0.23 + t * 0.0011 + ph * 2) * amp * 0.6;
      g.lineTo(x, y + thick * 0.4);
    }
    g.closePath();
    g.fill();
  }
  g.restore();
}

/** the aurora inside the globe: the same five colours as ribbons over its sky */
export function drawGlobeAurora(g: CanvasRenderingContext2D, x: number, y: number, R: number, t: number, k: number) {
  if (k <= 0.01) return;
  const cols = ['80,255,160', '70,240,220', '90,150,255', '170,110,255', '255,150,210'];
  g.save();
  g.globalCompositeOperation = 'lighter';
  cols.forEach((c, i) => {
    const yy = y - R * (0.7 - i * 0.1);
    const a = clamp(k) * (0.32 - i * 0.03);
    const gr = g.createLinearGradient(0, yy - R * 0.2, 0, yy + R * 0.08);
    gr.addColorStop(0, `rgba(${c},0)`);
    gr.addColorStop(0.75, `rgba(${c},${a.toFixed(3)})`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.beginPath();
    for (let j = 0; j <= 10; j++) {
      const u = -1 + j / 5;
      const yv = yy + Math.sin(u * 2.4 + t * 0.0009 + i) * R * 0.06;
      if (j === 0) g.moveTo(x + u * R, yv - R * 0.2);
      else g.lineTo(x + u * R, yv - R * 0.2);
    }
    for (let j = 10; j >= 0; j--) {
      const u = -1 + j / 5;
      const yv = yy + Math.sin(u * 2.4 + t * 0.0009 + i) * R * 0.06;
      g.lineTo(x + u * R, yv + R * 0.08);
    }
    g.closePath();
    g.fill();
  });
  g.restore();
}
