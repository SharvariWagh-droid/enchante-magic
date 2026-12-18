import { css, hex, mix, shade } from './color';
import { cachedSprite } from './sprites';
import { realFlame } from './fireTex';
import type { Vec2 } from '../core/math';

/**
 * Sprites and drawing helpers for the elemental spells. Everything is either
 * a cached sprite (drawImage, GPU-composited) or a handful of paths per frame.
 */

/**
 * A flame lick: a real-looking, turbulent piece of fire (see fireTex.ts),
 * a different shape each call. temp 0 = cool outer red, 1 = body, 2 = hot core.
 */
export function flameTongue(temp: 0 | 1 | 2) {
  return realFlame(temp);
}

export function emberSprite() {
  return cachedSprite('ember', 32, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,250,220,1)');
    gr.addColorStop(0.25, 'rgba(255,190,80,0.9)');
    gr.addColorStop(0.6, 'rgba(255,90,20,0.25)');
    gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

export function smokeSprite() {
  return cachedSprite('smoke', 64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(90,80,90,0.3)');
    gr.addColorStop(0.6, 'rgba(80,70,80,0.12)');
    gr.addColorStop(1, 'rgba(40,30,40,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

export function mistSprite(color: string) {
  return cachedSprite(`mist:${color}`, 64, (g, s) => {
    const c = hex(color);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, css(c, 0.32));
    gr.addColorStop(0.7, css(c, 0.1));
    gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

/** six-armed frost flake with side branches */
export function frostFlake() {
  return cachedSprite('flake', 48, (g, s) => {
    g.translate(s / 2, s / 2);
    g.strokeStyle = 'rgba(235,250,255,0.95)';
    g.lineWidth = 1.4;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -s * 0.42);
      for (const k of [0.18, 0.3]) {
        g.moveTo(0, -s * k);
        g.lineTo(s * 0.08, -s * (k + 0.08));
        g.moveTo(0, -s * k);
        g.lineTo(-s * 0.08, -s * (k + 0.08));
      }
      g.stroke();
      g.restore();
    }
  });
}

/** shard of ice, axis along -y: base at (0,0), tip at (0,-1) in local units */
export function drawIceShard(g: CanvasRenderingContext2D, base: Vec2, angle: number, len: number, width: number, alpha: number, seed: number) {
  if (len < 1 || alpha <= 0) return;
  g.save();
  g.translate(base.x, base.y);
  g.rotate(angle + Math.PI / 2);
  g.globalAlpha = alpha;
  const w = width;
  const shoulder = 0.68 + 0.1 * Math.sin(seed * 12.9);
  // faceted hexagonal prism: left facet darker, right facet lighter, translucent
  const left = new Path2D();
  left.moveTo(0, 0);
  left.lineTo(-w, -len * 0.08);
  left.lineTo(-w * 0.9, -len * shoulder);
  left.lineTo(0, -len);
  left.closePath();
  const right = new Path2D();
  right.moveTo(0, 0);
  right.lineTo(w, -len * 0.08);
  right.lineTo(w * 0.85, -len * shoulder);
  right.lineTo(0, -len);
  right.closePath();
  const gl = g.createLinearGradient(-w, 0, 0, -len);
  gl.addColorStop(0, 'rgba(60,140,210,0.55)');
  gl.addColorStop(1, 'rgba(170,225,255,0.55)');
  g.fillStyle = gl;
  g.fill(left);
  const gr = g.createLinearGradient(w, 0, 0, -len);
  gr.addColorStop(0, 'rgba(150,215,255,0.5)');
  gr.addColorStop(1, 'rgba(235,250,255,0.75)');
  g.fillStyle = gr;
  g.fill(right);
  // bright edges and a central ridge
  g.strokeStyle = 'rgba(240,252,255,0.85)';
  g.lineWidth = Math.max(0.8, w * 0.08);
  g.stroke(left);
  g.stroke(right);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = Math.max(0.6, w * 0.06);
  g.beginPath();
  g.moveTo(w * 0.35, -len * 0.15);
  g.lineTo(w * 0.2, -len * 0.75);
  g.stroke();
  g.restore();
}

/** flowing water ribbon along points: a clear body with a darker meniscus at its
 *  edges, specular streaks that travel with the flow, and foam at the leading tip */
export function drawWaterRibbon(g: CanvasRenderingContext2D, pts: Vec2[], width: number, alpha: number, flow = 0) {
  if (pts.length < 3) return;
  const n = pts.length;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  const nx: number[] = [];
  const ny: number[] = [];
  const ws: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const k = i / (n - 1);
    const w = width * Math.sin(Math.PI * Math.min(k * 1.15, 1)) * (0.7 + 0.3 * Math.sin(k * 9 - flow * 3));
    nx.push(-dy / l);
    ny.push(dx / l);
    ws.push(w);
    left.push({ x: pts[i].x - (dy / l) * w, y: pts[i].y + (dx / l) * w });
    right.push({ x: pts[i].x + (dy / l) * w, y: pts[i].y - (dx / l) * w });
  }
  const path = new Path2D();
  path.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < n; i++) path.lineTo(left[i].x, left[i].y);
  for (let i = n - 1; i >= 0; i--) path.lineTo(right[i].x, right[i].y);
  path.closePath();
  const along = (off: number, from = 0, to = n) => {
    g.beginPath();
    for (let i = from; i < to; i++) {
      const x = pts[i].x + nx[i] * ws[i] * off;
      const y = pts[i].y + ny[i] * ws[i] * off;
      if (i === from) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  };
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // clear body: deep at the source, thinning to near-transparent
  const gr = g.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
  gr.addColorStop(0, 'rgba(18,70,120,0.42)');
  gr.addColorStop(0.5, 'rgba(40,120,170,0.3)');
  gr.addColorStop(1, 'rgba(150,210,235,0.18)');
  g.fillStyle = gr;
  g.fill(path);
  // meniscus: water looks darker where you see through more of it, at the edges
  g.strokeStyle = 'rgba(8,40,80,0.45)';
  g.lineWidth = Math.max(1, width * 0.09);
  g.stroke(path);
  g.save();
  g.clip(path);
  along(-0.55);
  g.strokeStyle = 'rgba(6,35,70,0.25)';
  g.lineWidth = width * 0.5;
  g.stroke();
  g.restore();
  g.globalCompositeOperation = 'lighter';
  // travelling specular streaks (the dashes move along the stream)
  const seg = Math.max(6, width * 1.6);
  g.setLineDash([seg, seg * 0.7]);
  g.lineDashOffset = -flow * width * 9;
  along(0.45);
  g.strokeStyle = 'rgba(220,245,255,0.55)';
  g.lineWidth = Math.max(1, width * 0.16);
  g.stroke();
  g.setLineDash([seg * 0.4, seg * 1.3]);
  g.lineDashOffset = -flow * width * 12 + seg * 0.5;
  along(-0.2);
  g.strokeStyle = 'rgba(200,240,255,0.3)';
  g.lineWidth = Math.max(1, width * 0.1);
  g.stroke();
  g.setLineDash([]);
  // a steady glint on the near edge
  along(0.72, 1, n - 2);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = Math.max(0.8, width * 0.06);
  g.stroke();
  // foam where the stream breaks up
  g.fillStyle = 'rgba(235,248,255,0.5)';
  for (let i = n - 5; i < n; i++) {
    if (i < 0) continue;
    const r = Math.max(0.8, width * (0.12 + 0.08 * Math.sin(i * 7.3 + flow * 11)));
    g.beginPath();
    g.arc(pts[i].x + nx[i] * ws[i] * Math.sin(i * 3.1 + flow * 7) * 0.6, pts[i].y + ny[i] * ws[i] * Math.sin(i * 3.1 + flow * 7) * 0.6, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** branching lightning: main path plus forks */
export function lightningTree(a: Vec2, b: Vec2, rough: number, forks: number, rand: () => number, depth = 5): Vec2[][] {
  const main = midpoint(a, b, rough, depth, rand);
  const out = [main];
  for (let i = 0; i < forks; i++) {
    const k = Math.floor(main.length * (0.25 + rand() * 0.5));
    const p = main[k];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) * (0.25 + rand() * 0.3);
    const ang = Math.atan2(dy, dx) + (rand() < 0.5 ? -1 : 1) * (0.4 + rand() * 0.6);
    out.push(midpoint(p, { x: p.x + Math.cos(ang) * L, y: p.y + Math.sin(ang) * L }, rough * 0.5, depth - 1, rand));
  }
  return out;
}

function midpoint(a: Vec2, b: Vec2, rough: number, depth: number, rand: () => number): Vec2[] {
  let pts: Vec2[] = [a, b];
  let off = rough;
  for (let d = 0; d < depth; d++) {
    const next: Vec2[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      next.push({ x: (p.x + q.x) / 2 + (-dy / l) * (rand() - 0.5) * off, y: (p.y + q.y) / 2 + (dx / l) * (rand() - 0.5) * off }, q);
    }
    pts = next;
    off *= 0.55;
  }
  return pts;
}

export function strokeArc(g: CanvasRenderingContext2D, pts: Vec2[], width: number, color: string, alpha: number) {
  const c = hex(color);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const path = new Path2D();
  pts.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  for (const [w, col] of [
    [width * 6, css(shade(c, 0.8), 0.1 * alpha)],
    [width * 2.6, css(c, 0.4 * alpha)],
    [width, css(mix(c, [255, 255, 255], 0.6), 0.85 * alpha)],
    [width * 0.4, css([255, 255, 255], alpha)],
  ] as [number, string][]) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.stroke(path);
  }
  g.restore();
}
