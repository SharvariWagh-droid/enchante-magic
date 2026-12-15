import { hex, css, mix } from './color';
import type { Vec2 } from '../core/math';

/** Ornate rotating magic circle with an inscription. */
export function drawMagicCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  t: number,
  alpha: number,
  color = '#f3c969',
  accent = '#c8a8ff',
  squash = 1,
) {
  if (alpha <= 0.01 || r < 2) return;
  const c = hex(color);
  const a = hex(accent);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = css(c, 0.9);
  ctx.shadowBlur = Math.min(r * 0.12, 18);
  ctx.lineWidth = Math.max(1, r * 0.012);

  // outer rings
  ctx.strokeStyle = css(c, 0.9);
  for (const k of [1, 0.93, 0.62]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  // ticks
  ctx.save();
  ctx.rotate(t * 0.2);
  for (let i = 0; i < 72; i++) {
    const ang = (i / 72) * Math.PI * 2;
    const l = i % 6 === 0 ? 0.06 : 0.025;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r * 0.93, Math.sin(ang) * r * 0.93);
    ctx.lineTo(Math.cos(ang) * r * (0.93 - l), Math.sin(ang) * r * (0.93 - l));
    ctx.stroke();
  }
  ctx.restore();
  // inscription
  if (r > 60) {
    ctx.save();
    ctx.rotate(-t * 0.15);
    ctx.fillStyle = css(mix(c, [255, 255, 255], 0.3), 0.95);
    ctx.font = `${Math.max(9, r * 0.07)}px Cinzel, "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = '✦ ENCHANTÉ ✦ ARS VIVENDI MAGICA ✦ FLORA ✦ LUX ✦ AMOR ✦ STELLAE ';
    const rr = r * 0.775;
    const chars = [...text];
    for (let i = 0; i < chars.length; i++) {
      const ang = (i / chars.length) * Math.PI * 2;
      ctx.save();
      ctx.rotate(ang);
      ctx.translate(0, -rr);
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
  // two interlocking triangles + square
  ctx.strokeStyle = css(a, 0.85);
  ctx.save();
  ctx.rotate(t * 0.35);
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const ang = off + (i / 3) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(ang) * r * 0.62, Math.sin(ang) * r * 0.62);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.rotate(-t * 0.5);
  ctx.strokeStyle = css(c, 0.7);
  ctx.strokeRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // orbiting nodes
  ctx.fillStyle = css(mix(c, [255, 255, 255], 0.5), 1);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + t * 0.35 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * r * 0.62, Math.sin(ang) * r * 0.62, Math.max(1.5, r * 0.022), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Glowing ribbon through a list of points (newest last). */
export function drawTrail(ctx: CanvasRenderingContext2D, pts: { x: number; y: number; a?: number }[], width: number, color: string, core = '#fffaf0') {
  if (pts.length < 2) return;
  const c = hex(color);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < pts.length; i++) {
      const k = i / (pts.length - 1);
      const a = (pts[i].a ?? 1) * k;
      ctx.strokeStyle = pass === 0 ? css(c, a * 0.45) : css(hex(core), a * 0.9);
      ctx.lineWidth = pass === 0 ? width * (0.4 + k) : width * 0.3 * (0.3 + k);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Jagged lightning bolt by midpoint displacement. */
export function lightningPath(a: Vec2, b: Vec2, roughness: number, depth = 5): Vec2[] {
  let pts: Vec2[] = [a, b];
  let off = roughness;
  for (let d = 0; d < depth; d++) {
    const next: Vec2[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      const m = { x: (p.x + q.x) / 2 + (-dy / l) * (Math.random() - 0.5) * off, y: (p.y + q.y) / 2 + (dx / l) * (Math.random() - 0.5) * off };
      next.push(m, q);
    }
    pts = next;
    off *= 0.55;
  }
  return pts;
}

export function strokeBolt(ctx: CanvasRenderingContext2D, pts: Vec2[], width: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const c = hex(color);
  for (const [w, col] of [
    [width * 4, css(c, 0.18 * alpha)],
    [width * 1.8, css(c, 0.5 * alpha)],
    [width * 0.6, css([255, 255, 255], 0.95 * alpha)],
  ] as [number, string][]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.restore();
}

export function radialGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha <= 0.01 || r <= 1) return;
  const c = hex(color);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(mix(c, [255, 255, 255], 0.4), alpha));
  g.addColorStop(0.35, css(c, alpha * 0.45));
  g.addColorStop(1, css(c, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Soft god-rays radiating from a point. */
export function lightRays(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, alpha: number, color = '#f7e7c4', n = 14) {
  if (alpha <= 0.01) return;
  const c = hex(color);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + t * 0.15 + Math.sin(i * 7.1) * 0.2;
    const w = 0.05 + 0.04 * Math.sin(t * 1.3 + i);
    const len = r * (0.7 + 0.3 * Math.sin(t * 0.9 + i * 2.3));
    const g = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
    g.addColorStop(0, css(c, alpha * 0.35));
    g.addColorStop(1, css(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang - w) * len, Math.sin(ang - w) * len);
    ctx.lineTo(Math.cos(ang + w) * len, Math.sin(ang + w) * len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
