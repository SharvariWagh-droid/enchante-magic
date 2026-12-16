import type { Vec2 } from '../../core/math';
import { clamp } from '../../core/math';
import { glowSprite } from '../../effects/sprites';

/**
 * "Boo", the friendliest ghost in the castle: a round, glowing, translucent
 * little sheet ghost. Drawn live with a handful of paths (cheap); nothing about
 * it is meant to be scary — big shiny eyes, blush, a tiny smile.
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
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.lean * 0.22);

  // soft aura
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.35 * p.alpha;
  const gs = r * 4.2;
  g.drawImage(glowSprite('#c9d8ff'), -gs / 2, -gs / 2 + r * 0.2, gs, gs);
  g.globalCompositeOperation = 'source-over';

  // ---- body: a dome with a wavy, fluttering hem
  const squash = 1 + Math.sin(t * 2.2) * 0.03;
  g.scale(1 / squash, squash);
  const hemY = r * 1.15;
  const body = new Path2D();
  body.moveTo(-r, 0);
  body.arc(0, 0, r, Math.PI, 0);
  body.bezierCurveTo(r * 1.02, r * 0.45, r * 1.08, hemY * 0.8, r * 1.05, hemY);
  const scallops = 4;
  const w = (r * 2.1) / scallops;
  for (let i = 0; i < scallops; i++) {
    const x0 = r * 1.05 - i * w;
    const wob = Math.sin(t * 5 + i * 1.7) * r * 0.08;
    body.quadraticCurveTo(x0 - w * 0.5, hemY + r * 0.28 + wob, x0 - w, hemY + (i === scallops - 1 ? 0 : Math.sin(t * 5 + i) * r * 0.04));
  }
  body.bezierCurveTo(-r * 1.08, hemY * 0.8, -r * 1.02, r * 0.45, -r, 0);
  body.closePath();

  const grad = g.createRadialGradient(-r * 0.3, -r * 0.45, r * 0.1, 0, r * 0.2, r * 1.5);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(242,240,255,0.95)');
  grad.addColorStop(1, 'rgba(206,214,255,0.75)');
  g.globalAlpha = 0.88 * p.alpha;
  g.fillStyle = grad;
  g.fill(body);
  g.globalAlpha = 0.5 * p.alpha;
  g.strokeStyle = '#b9c3ff';
  g.lineWidth = Math.max(1, r * 0.04);
  g.stroke(body);

  // ---- little arms
  g.globalAlpha = 0.9 * p.alpha;
  g.fillStyle = '#f3f2ff';
  // arm angle: + raises the arm (outward-up), 0 hangs it sideways
  const rest = 0.3 + Math.sin(t * 2) * 0.1;
  const raise = (side: number) => (p.mood === 'boo' ? 1.1 : p.mood === 'wave' && side === 1 ? 0.6 + Math.sin(t * 9) * 0.6 : -rest);
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * r * 0.95, r * 0.45);
    g.rotate(-s * raise(s));
    g.beginPath();
    g.ellipse(s * r * 0.2, 0, r * 0.28, r * 0.17, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.45 * p.alpha;
    g.stroke();
    g.globalAlpha = 0.9 * p.alpha;
    g.restore();
  }

  // ---- face
  g.globalAlpha = p.alpha;
  const lx = p.look ? clamp((p.look.x - p.x) / (r * 8), -1, 1) : p.facing * 0.3;
  const ly = p.look ? clamp((p.look.y - p.y) / (r * 8), -1, 1) : 0;
  const ex = r * 0.36;
  const ey = -r * 0.08;
  const eyeR = r * (p.mood === 'boo' ? 0.2 : 0.17);
  const closed = p.mood === 'giggle' || p.blink > 0.5;
  for (const s of [-1, 1]) {
    const cx = s * ex + lx * r * 0.08;
    const cy = ey + ly * r * 0.06;
    if (closed) {
      // happy closed eyes: ^ ^
      g.strokeStyle = '#2b2440';
      g.lineWidth = r * 0.07;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(cx, cy + eyeR * 0.4, eyeR * 0.75, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      continue;
    }
    g.fillStyle = '#231c38';
    g.beginPath();
    g.ellipse(cx, cy, eyeR * 0.85, eyeR * 1.1, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx - eyeR * 0.3, cy - eyeR * 0.4, eyeR * 0.36, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cx + eyeR * 0.3, cy + eyeR * 0.35, eyeR * 0.16, 0, TAU);
    g.fill();
  }
  // blush
  g.fillStyle = 'rgba(255,150,190,0.55)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * r * 0.58 + lx * r * 0.05, r * 0.2, r * 0.16, r * 0.09, 0, 0, TAU);
    g.fill();
  }
  // mouth
  const mx = lx * r * 0.07;
  const my = r * 0.24;
  g.fillStyle = '#3a2440';
  g.strokeStyle = '#3a2440';
  g.lineWidth = r * 0.06;
  g.lineCap = 'round';
  if (p.mood === 'boo') {
    g.beginPath();
    g.ellipse(mx, my + r * 0.04, r * 0.13, r * 0.17, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ff8fb1';
    g.beginPath();
    g.ellipse(mx, my + r * 0.14, r * 0.07, r * 0.05, 0, 0, TAU);
    g.fill();
  } else if (p.mood === 'giggle' || p.mood === 'happy' || p.mood === 'wave') {
    g.beginPath();
    g.arc(mx, my - r * 0.02, r * (p.mood === 'giggle' ? 0.13 : 0.1), 0.15 * Math.PI, 0.85 * Math.PI);
    if (p.mood === 'giggle') g.fill();
    else g.stroke();
  } else if (p.mood === 'shy') {
    g.beginPath();
    g.moveTo(mx - r * 0.07, my);
    g.quadraticCurveTo(mx, my + r * 0.05, mx + r * 0.07, my);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(mx, my + r * 0.02, r * 0.05, 0, TAU);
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
