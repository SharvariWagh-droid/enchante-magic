/**
 * Long flowing bodies for the Awakening's dragons (the Frost Dragon and the
 * Ocean Spirit). The body is a chain of points spaced evenly along the path
 * the head has flown, so it bends exactly where the head turned, then a
 * painted outline with a lighter belly, rows of scales, a highlight and
 * optional dorsal spikes or fins.
 */
import type { Vec2 } from '../../core/math';

/**
 * Points every `seg` px back along `trail` (newest first). If the trail is
 * still shorter than the body, the rest continues in `rest` direction, so
 * an emerging creature trails back into whatever it came out of.
 */
export function spineFromTrail(trail: Vec2[], n: number, seg: number, rest: Vec2): Vec2[] {
  const out: Vec2[] = [];
  if (!trail.length) return out;
  out.push({ ...trail[0] });
  let i = 0;
  let cur = { ...trail[0] };
  let need = seg;
  while (out.length < n) {
    const next = trail[i + 1];
    if (!next) {
      const last = out[out.length - 1];
      out.push({ x: last.x + rest.x * seg, y: last.y + rest.y * seg });
      continue;
    }
    const d = Math.hypot(next.x - cur.x, next.y - cur.y);
    if (d >= need) {
      const k = need / d;
      cur = { x: cur.x + (next.x - cur.x) * k, y: cur.y + (next.y - cur.y) * k };
      out.push({ ...cur });
      need = seg;
    } else {
      need -= d;
      cur = { ...next };
      i++;
    }
  }
  return out;
}

export interface SerpentStyle {
  /** half-width of the body along it (u 0 = head … 1 = tail), in px */
  width: (u: number) => number;
  back: string;
  backDark: string;
  belly: string;
  scale: string;
  highlight: string;
  /** dorsal spikes (crystals, fins…) every `every` points */
  spikes?: { every: number; len: number; draw: (g: CanvasRenderingContext2D, base: Vec2, out: Vec2, len: number, u: number) => void };
  alpha?: number;
}

/** sign that keeps the creature's back on top as it flies */
export function dorsalSign(spine: Vec2[]) {
  if (spine.length < 2) return 1;
  const dx = spine[0].x - spine[1].x;
  // moving right: the normal (-dy, dx) points down, so flip it; moving left: keep it
  return dx >= 0 ? -1 : 1;
}

export function drawSerpentBody(g: CanvasRenderingContext2D, spine: Vec2[], style: SerpentStyle) {
  const n = spine.length;
  if (n < 3) return;
  const sgn = dorsalSign(spine);
  const normals: Vec2[] = spine.map((_, i) => {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(n - 1, i + 1)];
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: (-dy / l) * sgn, y: (dx / l) * sgn };
  });
  const W = spine.map((_, i) => style.width(i / (n - 1)));
  const top = spine.map((p, i) => ({ x: p.x + normals[i].x * W[i], y: p.y + normals[i].y * W[i] }));
  const bot = spine.map((p, i) => ({ x: p.x - normals[i].x * W[i], y: p.y - normals[i].y * W[i] }));
  g.save();
  g.globalAlpha = style.alpha ?? 1;
  g.lineJoin = 'round';
  // dorsal spikes behind the body outline
  if (style.spikes) {
    const sp = style.spikes;
    for (let i = 2; i < n - 2; i += sp.every) {
      const u = i / (n - 1);
      sp.draw(g, top[i], normals[i], sp.len * (1 - u * 0.7), u);
    }
  }
  // body
  const path = new Path2D();
  path.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < n; i++) path.lineTo(top[i].x, top[i].y);
  for (let i = n - 1; i >= 0; i--) path.lineTo(bot[i].x, bot[i].y);
  path.closePath();
  g.fillStyle = style.back;
  g.fill(path);
  // a darker spine stripe, then the pale belly
  g.save();
  g.clip(path);
  g.lineCap = 'round';
  for (let i = 1; i < n; i++) {
    const w = W[i];
    g.strokeStyle = style.backDark;
    g.lineWidth = w * 0.7;
    g.beginPath();
    g.moveTo(spine[i - 1].x + normals[i - 1].x * W[i - 1] * 0.6, spine[i - 1].y + normals[i - 1].y * W[i - 1] * 0.6);
    g.lineTo(spine[i].x + normals[i].x * w * 0.6, spine[i].y + normals[i].y * w * 0.6);
    g.stroke();
    g.strokeStyle = style.belly;
    g.lineWidth = w * 0.85;
    g.beginPath();
    g.moveTo(spine[i - 1].x - normals[i - 1].x * W[i - 1] * 0.55, spine[i - 1].y - normals[i - 1].y * W[i - 1] * 0.55);
    g.lineTo(spine[i].x - normals[i].x * w * 0.55, spine[i].y - normals[i].y * w * 0.55);
    g.stroke();
  }
  // belly plates
  g.strokeStyle = style.scale;
  g.lineWidth = 1;
  for (let i = 1; i < n - 1; i++) {
    const w = W[i];
    const p = spine[i];
    const nn = normals[i];
    g.beginPath();
    g.moveTo(p.x - nn.x * w * 0.15, p.y - nn.y * w * 0.15);
    g.lineTo(p.x - nn.x * w * 0.95, p.y - nn.y * w * 0.95);
    g.stroke();
  }
  // rows of scales on the back
  for (let i = 1; i < n - 1; i++) {
    const w = W[i];
    if (w < 2) continue;
    const p = spine[i];
    const nn = normals[i];
    const a = Math.atan2(nn.y, nn.x);
    for (const off of [0.15, 0.5]) {
      g.beginPath();
      g.arc(p.x + nn.x * w * off, p.y + nn.y * w * off, w * 0.28, a + Math.PI * 0.6, a + Math.PI * 1.4);
      g.stroke();
    }
  }
  // round volume: a core shadow along the belly side, a soft sheen along the
  // upper flank, so the body reads as a lit cylinder, not a flat ribbon
  const along = (off: number) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const p = spine[i];
      const x = p.x + normals[i].x * W[i] * off;
      const y = p.y + normals[i].y * W[i] * off;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
  };
  const wMid = W[Math.floor(n * 0.2)];
  g.lineJoin = 'round';
  along(-0.5);
  g.strokeStyle = 'rgba(10,2,0,0.3)';
  g.lineWidth = wMid * 0.9;
  g.stroke();
  along(-0.85);
  g.strokeStyle = 'rgba(10,2,0,0.35)';
  g.lineWidth = wMid * 0.35;
  g.stroke();
  along(0.35);
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = wMid * 0.45;
  g.stroke();
  g.restore();
  // highlight along the back and a crisp outline
  g.strokeStyle = style.highlight;
  g.lineWidth = Math.max(1, W[Math.floor(n * 0.2)] * 0.12);
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = spine[i];
    const x = p.x + normals[i].x * W[i] * 0.78;
    const y = p.y + normals[i].y * W[i] * 0.78;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.stroke();
  g.strokeStyle = style.backDark;
  g.lineWidth = 1;
  g.stroke(path);
  g.restore();
  return { normals, top, bot, sgn };
}
