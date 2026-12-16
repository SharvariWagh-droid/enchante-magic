/**
 * AURELION, the ancient phoenix: painted side-on, facing right, origin at the
 * body. S is roughly her wingspan. Wings are three rows of feathers (coverts,
 * secondaries, primaries) drawn from one cached feather sprite, so she is
 * detailed but cheap. The flame tail is drawn separately from her flight path.
 */
import type { Vec2 } from '../../core/math';
import { cachedSprite, glowSprite } from '../../effects/sprites';

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** one feather, pointing right; base at the left edge, mid-height */
function featherSprite(tone: 0 | 1 | 2) {
  return cachedSprite(`aur-feather:${tone}`, 128, (g, s) => {
    const h = s * 0.22;
    g.translate(0, s / 2);
    const cols = [
      ['#fff6d2', '#ffd76a', '#ff9a2a', '#e5431a'], // primaries: gold to crimson
      ['#fffbe6', '#ffe08a', '#ffb347', '#ff6a2a'], // secondaries
      ['#fffdf0', '#fff0b8', '#ffd27a', '#ffa64a'], // coverts: pale gold
    ][tone];
    const gr = g.createLinearGradient(0, 0, s, 0);
    gr.addColorStop(0, cols[0]);
    gr.addColorStop(0.35, cols[1]);
    gr.addColorStop(0.75, cols[2]);
    gr.addColorStop(1, cols[3]);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(s * 0.25, -h, s * 0.75, -h * 0.9, s * 0.98, -h * 0.1);
    g.quadraticCurveTo(s, 0, s * 0.97, h * 0.15);
    g.bezierCurveTo(s * 0.7, h * 0.75, s * 0.25, h * 0.7, 0, 0);
    g.fill();
    // barbs
    g.strokeStyle = 'rgba(180,60,20,0.28)';
    g.lineWidth = 1;
    for (let i = 1; i < 12; i++) {
      const x = (i / 12) * s * 0.92;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + s * 0.06, -h * 0.55 * Math.sin((i / 12) * Math.PI));
      g.moveTo(x, 0);
      g.lineTo(x + s * 0.06, h * 0.45 * Math.sin((i / 12) * Math.PI));
      g.stroke();
    }
    // rachis (shaft) and a bright edge
    g.strokeStyle = 'rgba(255,250,220,0.9)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(s * 0.5, -h * 0.08, s * 0.95, -h * 0.05);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,230,0.55)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(s * 0.05, -h * 0.2);
    g.bezierCurveTo(s * 0.3, -h * 0.95, s * 0.75, -h * 0.85, s * 0.97, -h * 0.1);
    g.stroke();
  });
}

export interface AurelionPose {
  /** seconds, for flicker */
  t: number;
  /** wing beat phase (radians) */
  flap: number;
  /** 0 folded … 1 fully unfolded (the reveal) */
  spread: number;
  /** extra light 0..1 */
  glow: number;
}

function wing(g: CanvasRenderingContext2D, S: number, p: AurelionPose, far: boolean) {
  const beat = Math.sin(p.flap);
  // the arm sweeps from up-and-back (upstroke) to down-and-back (downstroke)
  const theta = lerp(-1.95, 1.75, (1 - beat) / 2) * lerp(0.4, 1, p.spread) + (far ? -0.14 : 0);
  // foreshortening: mid-stroke the wing points at the camera and looks short
  const fore = 0.42 + 0.58 * Math.abs(Math.sin(theta));
  const L = S * 0.36 * fore * lerp(0.45, 1, p.spread);
  const shoulder = { x: S * 0.03, y: -S * 0.045 };
  const bend = theta < 0 ? 0.3 : -0.3; // the wrist bends back
  const elbow = { x: shoulder.x + Math.cos(theta) * L * 0.48, y: shoulder.y + Math.sin(theta) * L * 0.48 };
  const tip = { x: elbow.x + Math.cos(theta + bend) * L * 0.58, y: elbow.y + Math.sin(theta + bend) * L * 0.58 };
  // trailing direction: perpendicular to the arm, toward the tail (left)
  const perpA = theta - Math.PI / 2;
  const perpB = theta + Math.PI / 2;
  const back = Math.cos(perpA) < Math.cos(perpB) ? perpA : perpB;
  const along = theta + bend;
  const at = (u: number) => {
    const a = u < 0.5 ? shoulder : elbow;
    const b = u < 0.5 ? elbow : tip;
    const k = u < 0.5 ? u * 2 : (u - 0.5) * 2;
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
  };
  const angAt = (u: number, splay: number) => {
    // inner feathers trail straight back; the primaries rotate toward the tip direction
    const w = Math.pow(u, 1.6) * splay;
    const d = Math.atan2(Math.sin(along) * w + Math.sin(back) * (1 - w), Math.cos(along) * w + Math.cos(back) * (1 - w));
    return d;
  };
  const sp = lerp(0.5, 1, p.spread);
  g.save();
  if (far) g.globalAlpha = 0.7;
  // wing mass under the feathers
  const edge: Vec2[] = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const q = at(u);
    const len = S * (0.12 + 0.16 * Math.sin(u * Math.PI * 0.8)) * sp;
    const d = angAt(u, 0.75);
    edge.push({ x: q.x + Math.cos(d) * len, y: q.y + Math.sin(d) * len });
  }
  const mg = g.createLinearGradient(shoulder.x, shoulder.y, tip.x, tip.y);
  mg.addColorStop(0, '#ffe7a0');
  mg.addColorStop(0.6, '#ffa53a');
  mg.addColorStop(1, '#f0601e');
  g.fillStyle = mg;
  g.beginPath();
  g.moveTo(shoulder.x, shoulder.y);
  g.quadraticCurveTo(elbow.x, elbow.y, tip.x, tip.y);
  for (let i = edge.length - 1; i >= 0; i--) g.lineTo(edge[i].x, edge[i].y);
  g.closePath();
  g.fill();
  const rows: [0 | 1 | 2, number, number, number][] = [
    // [tone, count, length (×S), splay toward the tip]
    [0, 10, 0.3, 0.95],
    [1, 11, 0.2, 0.55],
    [2, 10, 0.11, 0.35],
  ];
  for (const [tone, n, len, splay] of rows) {
    const spr = featherSprite(tone);
    for (let i = 0; i < n; i++) {
      const u = tone === 0 ? 0.35 + 0.65 * (i / (n - 1)) : i / (n - 1);
      const q = at(u);
      const d = angAt(u, splay);
      const fl = S * len * (tone === 0 ? 0.65 + 0.55 * u : 0.8 + 0.25 * Math.sin(u * Math.PI)) * sp;
      const fw = fl * (tone === 2 ? 0.42 : 0.34);
      g.save();
      g.translate(q.x, q.y);
      g.rotate(d);
      g.drawImage(spr, -fl * 0.05, -fw / 2, fl, fw);
      g.restore();
    }
  }
  // fiery glow along the leading edge
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = (far ? 0.2 : 0.38) * (0.6 + 0.4 * p.glow);
  const gs = glowSprite('#ffb347');
  for (let i = 0; i <= 6; i++) {
    const q = at(i / 6);
    const r = S * (0.08 + 0.04 * (i / 6));
    g.drawImage(gs, q.x - r, q.y - r, r * 2, r * 2);
  }
  g.restore();
}

function body(g: CanvasRenderingContext2D, S: number, p: AurelionPose) {
  // tail coverts: a short fan of long golden plumes behind the body
  const sp = featherSprite(0);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i - 2) * 0.16 + Math.sin(p.t * 3 + i) * 0.05;
    const l = S * (0.28 + 0.06 * (2 - Math.abs(i - 2)));
    g.save();
    g.translate(-S * 0.1, S * 0.01);
    g.rotate(a);
    g.drawImage(sp, 0, -l * 0.1, l, l * 0.2);
    g.restore();
  }
  // body: a sleek teardrop, pale gold chest to crimson back
  const bg = g.createLinearGradient(0, -S * 0.08, 0, S * 0.08);
  bg.addColorStop(0, '#e9561e');
  bg.addColorStop(0.45, '#ffb347');
  bg.addColorStop(1, '#fff1c2');
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-S * 0.15, S * 0.01);
  g.bezierCurveTo(-S * 0.08, -S * 0.08, S * 0.12, -S * 0.09, S * 0.17, -S * 0.06);
  g.bezierCurveTo(S * 0.2, -S * 0.02, S * 0.14, S * 0.07, S * 0.02, S * 0.07);
  g.bezierCurveTo(-S * 0.06, S * 0.07, -S * 0.12, S * 0.04, -S * 0.15, S * 0.01);
  g.fill();
  // scaled breast feathers
  g.strokeStyle = 'rgba(230,110,40,0.35)';
  g.lineWidth = Math.max(0.6, S * 0.003);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 5; i++) {
      const x = S * (0.11 - i * 0.04 - r * 0.02);
      const y = S * (0.0 + r * 0.022);
      g.beginPath();
      g.arc(x, y, S * 0.014, 0.2, Math.PI - 0.2);
      g.stroke();
    }
  }
  // neck up to the head
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(S * 0.12, -S * 0.07);
  g.quadraticCurveTo(S * 0.2, -S * 0.12, S * 0.25, -S * 0.12);
  g.lineTo(S * 0.26, -S * 0.08);
  g.quadraticCurveTo(S * 0.2, -S * 0.04, S * 0.16, -S * 0.02);
  g.closePath();
  g.fill();
  const hx = S * 0.27;
  const hy = -S * 0.105;
  // flame crest: plumes streaming back from the head, flickering
  for (let i = 0; i < 5; i++) {
    const f = Math.sin(p.t * 9 + i * 1.7) * 0.06;
    const len = S * (0.12 + 0.03 * Math.sin(p.t * 5 + i));
    const a = Math.PI + 0.55 + i * 0.12 + f;
    const cg = g.createLinearGradient(hx, hy, hx + Math.cos(a) * len, hy + Math.sin(a) * len);
    cg.addColorStop(0, '#fff6c8');
    cg.addColorStop(0.5, '#ffb02e');
    cg.addColorStop(1, 'rgba(255,60,20,0)');
    g.strokeStyle = cg;
    g.lineCap = 'round';
    g.lineWidth = S * (0.018 - i * 0.002);
    g.beginPath();
    g.moveTo(hx, hy - S * 0.02);
    g.quadraticCurveTo(hx + Math.cos(a + 0.4) * len * 0.5, hy + Math.sin(a + 0.4) * len * 0.5 - S * 0.02, hx + Math.cos(a) * len, hy + Math.sin(a) * len - S * 0.02);
    g.stroke();
  }
  // head
  const hg = g.createRadialGradient(hx - S * 0.01, hy - S * 0.01, S * 0.005, hx, hy, S * 0.045);
  hg.addColorStop(0, '#fffbe8');
  hg.addColorStop(0.6, '#ffd36b');
  hg.addColorStop(1, '#f07a26');
  g.fillStyle = hg;
  g.beginPath();
  g.ellipse(hx, hy, S * 0.04, S * 0.027, -0.12, 0, TAU);
  g.fill();
  // hooked golden beak
  g.fillStyle = '#f6c453';
  g.beginPath();
  g.moveTo(hx + S * 0.032, hy - S * 0.012);
  g.quadraticCurveTo(hx + S * 0.085, hy - S * 0.008, hx + S * 0.078, hy + S * 0.02);
  g.quadraticCurveTo(hx + S * 0.06, hy + S * 0.008, hx + S * 0.034, hy + S * 0.012);
  g.closePath();
  g.fill();
  g.strokeStyle = '#a8641c';
  g.lineWidth = Math.max(0.6, S * 0.003);
  g.stroke();
  // almond eye: molten gold iris, dark slit, a crimson eye-line sweeping back
  g.fillStyle = '#ffe9a0';
  g.beginPath();
  g.moveTo(hx + S * 0.002, hy - S * 0.005);
  g.quadraticCurveTo(hx + S * 0.014, hy - S * 0.014, hx + S * 0.024, hy - S * 0.006);
  g.quadraticCurveTo(hx + S * 0.014, hy + S * 0.002, hx + S * 0.002, hy - S * 0.005);
  g.fill();
  g.fillStyle = '#3a0c02';
  g.beginPath();
  g.ellipse(hx + S * 0.014, hy - S * 0.006, S * 0.0022, S * 0.0045, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#b4230c';
  g.lineWidth = Math.max(0.8, S * 0.0035);
  g.beginPath();
  g.moveTo(hx + S * 0.026, hy - S * 0.007);
  g.quadraticCurveTo(hx + S * 0.01, hy - S * 0.016, hx - S * 0.03, hy - S * 0.012);
  g.stroke();
}

/** The phoenix at the current origin, facing right. */
export function drawAurelion(g: CanvasRenderingContext2D, S: number, p: AurelionPose) {
  // halo of firelight
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.22 + 0.25 * p.glow;
  const r = S * 0.6;
  g.drawImage(glowSprite('#ff8a2a'), -r, -r, r * 2, r * 2);
  g.restore();
  wing(g, S, p, true);
  body(g, S, p);
  wing(g, S, p, false);
}

/**
 * Long flowing flame streamers along her flight path (world space).
 * `trail[0]` is the newest point (at the body).
 */
export function drawFlameTail(g: CanvasRenderingContext2D, trail: Vec2[], S: number, t: number) {
  if (trail.length < 3) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  const cols = ['#ff3d12', '#ff8a1e', '#ffd36b', '#ff8a1e', '#ff3d12'];
  for (let f = 0; f < 5; f++) {
    const off = (f - 2) * S * 0.025;
    for (let seg = 0; seg < 3; seg++) {
      // three passes, thinning and fading toward the end of the tail
      const i0 = Math.floor((trail.length * seg) / 3);
      const i1 = Math.min(trail.length - 1, Math.floor((trail.length * (seg + 1)) / 3) + 1);
      g.beginPath();
      for (let i = i0; i <= i1; i++) {
        const q = trail[i];
        const prev = trail[Math.max(0, i - 1)];
        const nx = -(q.y - prev.y);
        const ny = q.x - prev.x;
        const l = Math.hypot(nx, ny) || 1;
        const wob = Math.sin(i * 0.3 + t * 7 + f) * S * 0.02 * (i / 8);
        const spread = off * (1 + i * 0.05) + wob;
        const x = q.x + (nx / l) * spread;
        const y = q.y + (ny / l) * spread;
        if (i === i0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = cols[f];
      g.globalAlpha = (f === 2 ? 0.7 : 0.45) * (1 - seg / 3);
      g.lineWidth = S * (f === 2 ? 0.05 : 0.03) * (1 - seg * 0.28);
      g.stroke();
    }
  }
  g.restore();
}
