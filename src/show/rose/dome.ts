/**
 * The glass dome (a bell jar) and its plinth, painted once per size:
 *
 * - `back`: the far side of the glass, seen through the front (faint);
 * - `front`: the near side: brighter toward the edges (as real glass is),
 *   long specular streaks, a highlight on the cap, a reflected window, the
 *   bright rim at the bottom and a little gold finial on top;
 * - `base`: a dark polished wood plinth with gold bands.
 *
 * Local units: R = the dome's radius; the origin is the centre of the
 * plinth's top; the glass rises to y = −H, H = 2.5 R.
 */
import { TAU, makeCanvas } from '../dragon/texture';

export interface DomeArt {
  R: number;
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  base: HTMLCanvasElement;
  /** where the origin sits in each canvas */
  ox: number;
  oy: number;
}

export const DOME_H = 2.5;

let cached: DomeArt | null = null;

export function domeArt(R: number): DomeArt {
  if (cached && Math.abs(cached.R - R) / R < 0.08) return cached;
  const H = R * DOME_H;
  const W = R * 2.9;
  const Hs = H + R * 1.15;
  const ox = W / 2;
  const oy = H + R * 0.3;
  const glass = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    g.moveTo(-R, 0);
    g.lineTo(-R, -H + R);
    g.arc(0, -H + R, R, Math.PI, 0);
    g.lineTo(R, 0);
    g.closePath();
  };

  // ---------------------------------------------------------- far side of the glass
  const [back, b] = makeCanvas(W, Hs);
  b.translate(ox, oy);
  b.save();
  glass(b);
  b.clip();
  const tint = b.createLinearGradient(-R, 0, R, 0);
  tint.addColorStop(0, 'rgba(200,220,255,0.10)');
  tint.addColorStop(0.5, 'rgba(255,240,250,0.02)');
  tint.addColorStop(1, 'rgba(200,220,255,0.10)');
  b.fillStyle = tint;
  b.fillRect(-R, -H, R * 2, H);
  b.restore();
  // the back half of the bottom rim
  b.strokeStyle = 'rgba(255,255,255,0.22)';
  b.lineWidth = R * 0.025;
  b.beginPath();
  b.ellipse(0, 0, R, R * 0.22, 0, Math.PI, TAU);
  b.stroke();

  // ---------------------------------------------------------- near side of the glass
  const [front, f] = makeCanvas(W, Hs);
  f.translate(ox, oy);
  f.save();
  glass(f);
  f.clip();
  // fresnel: glass looks brighter where you see through it at a grazing angle
  const fr = f.createLinearGradient(-R, 0, R, 0);
  fr.addColorStop(0, 'rgba(255,255,255,0.32)');
  fr.addColorStop(0.12, 'rgba(235,240,255,0.10)');
  fr.addColorStop(0.3, 'rgba(255,255,255,0.0)');
  fr.addColorStop(0.7, 'rgba(255,255,255,0.0)');
  fr.addColorStop(0.88, 'rgba(235,240,255,0.10)');
  fr.addColorStop(1, 'rgba(255,255,255,0.3)');
  f.fillStyle = fr;
  f.fillRect(-R, -H, R * 2, H);
  // the cap, the same way, around the top
  const cap = f.createRadialGradient(0, -H + R, R * 0.55, 0, -H + R, R);
  cap.addColorStop(0, 'rgba(255,255,255,0)');
  cap.addColorStop(1, 'rgba(255,255,255,0.28)');
  f.fillStyle = cap;
  f.fillRect(-R, -H, R * 2, R);
  // long specular streaks of the room's light
  const streak = (x: number, w: number, top: number, bottom: number, a: number) => {
    const sg = f.createLinearGradient(0, top, 0, bottom);
    sg.addColorStop(0, `rgba(255,255,255,0)`);
    sg.addColorStop(0.15, `rgba(255,255,255,${a})`);
    sg.addColorStop(0.7, `rgba(255,255,255,${a * 0.6})`);
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    f.fillStyle = sg;
    f.beginPath();
    f.roundRect(x - w / 2, top, w, bottom - top, w / 2);
    f.fill();
  };
  streak(-R * 0.66, R * 0.11, -H + R * 0.75, -R * 0.2, 0.55);
  streak(-R * 0.47, R * 0.035, -H + R * 0.9, -R * 0.5, 0.35);
  streak(R * 0.74, R * 0.05, -H + R * 1.1, -R * 0.35, 0.22);
  // a window of the room, reflected (small, upper right, bent by the glass)
  f.save();
  f.translate(R * 0.42, -H + R * 1.05);
  f.scale(0.75, 1);
  f.strokeStyle = 'rgba(255,255,255,0.16)';
  f.fillStyle = 'rgba(220,230,255,0.07)';
  f.lineWidth = R * 0.015;
  f.beginPath();
  f.moveTo(-R * 0.14, R * 0.35);
  f.lineTo(-R * 0.14, 0);
  f.quadraticCurveTo(-R * 0.14, -R * 0.2, 0, -R * 0.26);
  f.quadraticCurveTo(R * 0.14, -R * 0.2, R * 0.14, 0);
  f.lineTo(R * 0.14, R * 0.35);
  f.closePath();
  f.fill();
  f.stroke();
  f.beginPath();
  f.moveTo(0, -R * 0.26);
  f.lineTo(0, R * 0.35);
  f.moveTo(-R * 0.14, R * 0.08);
  f.lineTo(R * 0.14, R * 0.08);
  f.stroke();
  f.restore();
  f.restore();
  // the highlight on the cap
  f.lineCap = 'round';
  f.strokeStyle = 'rgba(255,255,255,0.6)';
  f.lineWidth = R * 0.055;
  f.beginPath();
  f.arc(0, -H + R, R * 0.82, Math.PI * 1.17, Math.PI * 1.42);
  f.stroke();
  f.strokeStyle = 'rgba(255,255,255,0.25)';
  f.lineWidth = R * 0.02;
  f.beginPath();
  f.arc(0, -H + R, R * 0.7, Math.PI * 1.2, Math.PI * 1.36);
  f.stroke();
  // the outline, thin and bright
  f.strokeStyle = 'rgba(255,255,255,0.35)';
  f.lineWidth = R * 0.018;
  glass(f);
  f.stroke();
  // the front half of the bottom rim
  f.strokeStyle = 'rgba(255,255,255,0.45)';
  f.lineWidth = R * 0.03;
  f.beginPath();
  f.ellipse(0, 0, R, R * 0.22, 0, 0, Math.PI);
  f.stroke();
  // a gold finial on top
  const fy = -H - R * 0.08;
  const gold = f.createRadialGradient(-R * 0.04, fy - R * 0.04, 0, 0, fy, R * 0.11);
  gold.addColorStop(0, '#fff3c4');
  gold.addColorStop(0.4, '#e0b45a');
  gold.addColorStop(1, '#7a5212');
  f.fillStyle = gold;
  f.beginPath();
  f.arc(0, fy, R * 0.1, 0, TAU);
  f.fill();
  f.fillRect(-R * 0.05, fy + R * 0.06, R * 0.1, R * 0.06);

  // ---------------------------------------------------------- the plinth
  const [base, p] = makeCanvas(W, Hs);
  p.translate(ox, oy);
  const prx = R * 1.28;
  const pry = R * 0.3;
  const ph = R * 0.42;
  // side
  const side = p.createLinearGradient(-prx, 0, prx, 0);
  side.addColorStop(0, '#120604');
  side.addColorStop(0.3, '#4a1f14');
  side.addColorStop(0.45, '#6b2f1d');
  side.addColorStop(0.7, '#2c110a');
  side.addColorStop(1, '#0c0403');
  p.fillStyle = side;
  p.beginPath();
  p.moveTo(-prx, 0);
  p.lineTo(-prx, ph);
  p.ellipse(0, ph, prx, pry, 0, Math.PI, 0, true);
  p.lineTo(prx, 0);
  p.closePath();
  p.fill();
  // gold bands round the side
  for (const [y, w] of [
    [R * 0.06, R * 0.035],
    [ph - R * 0.05, R * 0.05],
  ] as const) {
    const gb = p.createLinearGradient(-prx, 0, prx, 0);
    gb.addColorStop(0, '#5a3a0c');
    gb.addColorStop(0.35, '#f3d48a');
    gb.addColorStop(0.5, '#c9973c');
    gb.addColorStop(1, '#4a2f08');
    p.strokeStyle = gb;
    p.lineWidth = w;
    p.beginPath();
    p.ellipse(0, y, prx, pry, 0, 0, Math.PI);
    p.stroke();
  }
  // top: polished wood catching the light
  const top = p.createRadialGradient(-prx * 0.3, -pry * 0.4, 0, 0, 0, prx);
  top.addColorStop(0, '#7a3a22');
  top.addColorStop(0.6, '#3e180e');
  top.addColorStop(1, '#1c0905');
  p.fillStyle = top;
  p.beginPath();
  p.ellipse(0, 0, prx, pry, 0, 0, TAU);
  p.fill();
  p.strokeStyle = '#d8ab56';
  p.lineWidth = R * 0.03;
  p.stroke();
  // wood grain
  p.save();
  p.beginPath();
  p.ellipse(0, 0, prx, pry, 0, 0, TAU);
  p.clip();
  p.strokeStyle = 'rgba(0,0,0,0.18)';
  p.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    p.beginPath();
    p.ellipse(prx * 0.1, 0, prx * (0.2 + i * 0.07), pry * (0.2 + i * 0.07), 0, 0, TAU);
    p.stroke();
  }
  p.restore();

  cached = { R, back, front, base, ox, oy };
  return cached;
}

/**
 * The countdown: a gem for each petal along the front of the plinth, lit
 * while that petal is still on the rose. `x, y` = the plinth's top centre.
 */
export function drawPetalGems(g: CanvasRenderingContext2D, x: number, y: number, R: number, total: number, left: number, t: number) {
  const prx = R * 1.28;
  const pry = R * 0.3;
  g.save();
  for (let i = 0; i < total; i++) {
    const a = Math.PI * (0.12 + (0.76 * i) / (total - 1));
    const gx = x + Math.cos(Math.PI - a) * prx * 0.98;
    const gy = y + R * 0.22 + Math.sin(a) * pry;
    const lit = i < left;
    const r = R * 0.045;
    g.fillStyle = lit ? '#ff2d4b' : '#2a0a10';
    g.beginPath();
    g.arc(gx, gy, r, 0, TAU);
    g.fill();
    g.strokeStyle = '#d8ab56';
    g.lineWidth = Math.max(1, R * 0.012);
    g.stroke();
    if (lit) {
      g.fillStyle = 'rgba(255,230,230,0.8)';
      g.beginPath();
      g.arc(gx - r * 0.3, gy - r * 0.3, r * 0.3, 0, TAU);
      g.fill();
      g.globalCompositeOperation = 'lighter';
      const tw = 0.25 + 0.15 * Math.sin(t * 3 + i);
      const gg = g.createRadialGradient(gx, gy, 0, gx, gy, r * 3);
      gg.addColorStop(0, `rgba(255,60,90,${tw})`);
      gg.addColorStop(1, 'rgba(255,60,90,0)');
      g.fillStyle = gg;
      g.fillRect(gx - r * 3, gy - r * 3, r * 6, r * 6);
      g.globalCompositeOperation = 'source-over';
    }
  }
  g.restore();
}
