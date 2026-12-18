import type { Vec2 } from '../../core/math';
import { clamp } from '../../core/math';
import { glowSprite } from '../../effects/sprites';

/**
 * "Boo", the friendliest ghost in the castle — drawn as a real-feeling
 * apparition rather than a cartoon: a translucent veil of cold light with a
 * soft hood, slow-flowing folds, wispy sleeves and a hem that dissolves into
 * smoke trails. The face is only two soft shadowed hollows with a glint of
 * light (never scary), and a dark open "O" when it says boo.
 */

export type GhostMood = 'happy' | 'boo' | 'giggle' | 'shy' | 'curious' | 'wave';

export interface GhostPose {
  x: number;
  y: number;
  /** body radius in px */
  r: number;
  t: number;
  /** 0 … 1 */
  alpha: number;
  mood: GhostMood;
  /** where the eyes look (stage px) */
  look: Vec2 | null;
  /** −1 … 1 lean (from motion) */
  lean: number;
  /** 0 … 1 eyes closed */
  blink: number;
  /** +1 faces right, −1 faces left (only the eyes shift) */
  facing: number;
}

const TAU = Math.PI * 2;

export function drawGhost(g: CanvasRenderingContext2D, p: GhostPose) {
  if (p.alpha <= 0.01) return;
  const { r, t } = p;
  const A = p.alpha;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.lean * 0.22);

  // cold aura around it
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.3 * A;
  const gs = r * 4.6;
  g.drawImage(glowSprite('#bcd0ff'), -gs / 2, -gs / 2 + r * 0.4, gs, gs);

  // ---- the veil: hood, shoulders, a robe that widens and dissolves
  const sway = (k: number) => Math.sin(t * 1.7 + k * 2.1) * r * 0.08 * k;
  const hem = r * 2.1;
  const veil = new Path2D();
  veil.moveTo(-r * 0.92, r * 0.1);
  veil.bezierCurveTo(-r * 1.0, -r * 0.75, -r * 0.5, -r * 1.12, 0, -r * 1.1);
  veil.bezierCurveTo(r * 0.5, -r * 1.12, r * 1.0, -r * 0.75, r * 0.92, r * 0.1);
  veil.bezierCurveTo(r * 1.15 + sway(0.5), r * 0.9, r * 1.35 + sway(0.8), r * 1.5, r * 1.1 + sway(1), hem);
  // ragged, smoky hem
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x0 = r * 1.1 - ((i + 1) * r * 2.2) / n;
    const dip = hem + Math.sin(t * 2.3 + i * 1.9) * r * 0.12 + (i % 2 ? -r * 0.18 : r * 0.08);
    veil.quadraticCurveTo(x0 + r * 0.2 + sway(1), dip + r * 0.12, x0 + sway(1), dip);
  }
  veil.bezierCurveTo(-r * 1.35 + sway(0.8), r * 1.5, -r * 1.15 + sway(0.5), r * 0.9, -r * 0.92, r * 0.1);
  veil.closePath();
  const vg = g.createLinearGradient(0, -r * 1.1, 0, hem + r * 0.2);
  vg.addColorStop(0, 'rgba(240,246,255,0.95)');
  vg.addColorStop(0.35, 'rgba(214,226,255,0.75)');
  vg.addColorStop(0.75, 'rgba(170,190,240,0.35)');
  vg.addColorStop(1, 'rgba(150,170,230,0)');
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = 0.85 * A;
  g.fillStyle = vg;
  g.fill(veil);
  // an inner light, brightest in the hood
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.35 * A;
  const ig = g.createRadialGradient(0, -r * 0.4, 0, 0, -r * 0.2, r * 1.3);
  ig.addColorStop(0, 'rgba(255,255,255,0.9)');
  ig.addColorStop(1, 'rgba(200,215,255,0)');
  g.fillStyle = ig;
  g.fill(veil);

  // ---- smoke trailing from the hem, drifting
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * r * 0.6;
    const L = r * (0.9 + 0.3 * Math.sin(t * 1.3 + i));
    const wg = g.createLinearGradient(0, hem - r * 0.3, 0, hem + L);
    wg.addColorStop(0, 'rgba(200,215,255,0.22)');
    wg.addColorStop(1, 'rgba(200,215,255,0)');
    g.globalAlpha = A;
    g.fillStyle = wg;
    g.beginPath();
    g.moveTo(x - r * 0.4, hem - r * 0.3);
    g.bezierCurveTo(x - r * 0.45 + sway(1.4), hem + L * 0.4, x - r * 0.15 + sway(2), hem + L * 0.8, x + sway(2), hem + L);
    g.bezierCurveTo(x + r * 0.15 + sway(2), hem + L * 0.8, x + r * 0.45 + sway(1.4), hem + L * 0.4, x + r * 0.4, hem - r * 0.3);
    g.closePath();
    g.fill();
  }

  // ---- wispy sleeves (raised high for BOO, one waving for 'wave')
  const raise = (side: number) => (p.mood === 'boo' ? 1.15 : p.mood === 'wave' && side === 1 ? 0.7 + Math.sin(t * 9) * 0.5 : -0.25 + Math.sin(t * 2 + side) * 0.08);
  g.globalCompositeOperation = 'screen';
  for (const sd of [-1, 1]) {
    g.save();
    g.translate(sd * r * 0.8, r * 0.3);
    g.rotate(-sd * raise(sd));
    const L = r * 0.95;
    const sl = g.createLinearGradient(0, 0, sd * L, 0);
    sl.addColorStop(0, 'rgba(225,234,255,0.8)');
    sl.addColorStop(1, 'rgba(200,215,255,0)');
    g.globalAlpha = A;
    g.fillStyle = sl;
    g.beginPath();
    g.moveTo(0, -r * 0.2);
    g.quadraticCurveTo(sd * L * 0.6, -r * 0.25 + Math.sin(t * 3 + sd) * r * 0.05, sd * L, -r * 0.05);
    g.quadraticCurveTo(sd * L * 0.7, r * 0.25, 0, r * 0.22);
    g.closePath();
    g.fill();
    g.restore();
  }

  // ---- the face: two soft shadowed hollows with a glint of light
  g.globalCompositeOperation = 'source-over';
  const lx = p.look ? clamp((p.look.x - p.x) / (r * 8), -1, 1) : p.facing * 0.3;
  const ly = p.look ? clamp((p.look.y - p.y) / (r * 8), -1, 1) : 0;
  const ey = -r * 0.42 + ly * r * 0.05;
  const squint = p.mood === 'giggle' ? 0.35 : 1 - p.blink * 0.85;
  const big = p.mood === 'boo' ? 1.2 : 1;
  for (const sd of [-1, 1]) {
    const cx = sd * r * 0.3 + lx * r * 0.08;
    const eh = r * 0.2 * big * squint;
    const ew = r * 0.14 * big;
    const eg = g.createRadialGradient(cx, ey, 0, cx, ey, Math.max(ew, eh) * 1.25);
    eg.addColorStop(0, 'rgba(30,36,70,0.85)');
    eg.addColorStop(0.7, 'rgba(50,60,110,0.45)');
    eg.addColorStop(1, 'rgba(80,95,160,0)');
    g.globalAlpha = A;
    g.fillStyle = eg;
    g.beginPath();
    g.ellipse(cx, ey, ew * 1.25, Math.max(eh * 1.25, r * 0.04), 0, 0, TAU);
    g.fill();
    if (squint > 0.5) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.8 * A;
      g.fillStyle = 'rgba(200,225,255,1)';
      g.beginPath();
      g.arc(cx + lx * r * 0.03 - r * 0.02, ey - eh * 0.25, r * 0.025, 0, TAU);
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
  }
  // a dark open mouth only for BOO (and a small one when it is curious)
  if (p.mood === 'boo' || p.mood === 'curious') {
    const mw = p.mood === 'boo' ? r * 0.15 : r * 0.06;
    const mh = p.mood === 'boo' ? r * 0.22 : r * 0.07;
    const my = -r * 0.02;
    const mg = g.createRadialGradient(lx * r * 0.06, my, 0, lx * r * 0.06, my, mh * 1.2);
    mg.addColorStop(0, 'rgba(25,30,60,0.85)');
    mg.addColorStop(1, 'rgba(60,75,130,0)');
    g.globalAlpha = A;
    g.fillStyle = mg;
    g.beginPath();
    g.ellipse(lx * r * 0.06, my, mw * 1.2, mh * 1.2, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** A small rounded speech bubble (the ghost says only a word or two). */
export function drawBubble(g: CanvasRenderingContext2D, x: number, y: number, text: string, size: number, alpha: number, tailLeft: boolean) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha = alpha;
  g.font = `700 ${size}px "Cormorant Garamond", Georgia, serif`;
  const w = g.measureText(text).width + size * 1.1;
  const h = size * 1.6;
  const bx = x - w / 2;
  const by = y - h;
  g.fillStyle = 'rgba(255,255,255,0.94)';
  g.strokeStyle = '#b9c3ff';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(bx, by, w, h, h / 2);
  g.fill();
  g.stroke();
  g.beginPath();
  const tx = tailLeft ? bx + w * 0.25 : bx + w * 0.75;
  g.moveTo(tx - size * 0.3, by + h - 1);
  g.lineTo(tx + (tailLeft ? -size * 0.35 : size * 0.35), by + h + size * 0.5);
  g.lineTo(tx + size * 0.3, by + h - 1);
  g.fill();
  g.fillStyle = '#3a2d5c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, by + h / 2 + 1);
  g.restore();
}
