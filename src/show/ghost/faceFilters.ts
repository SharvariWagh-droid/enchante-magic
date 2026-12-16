import type { Vec2 } from '../../core/math';
import { clamp } from '../../core/math';
import type { FaceInfo } from '../../vision/FaceTracker';

/**
 * The ten face filters of the Ghost spell. Each draws cartoon parts anchored
 * to real face landmarks (eyes, nose, mouth, cheeks, forehead), sized by the
 * distance between the eyes and turned with the head's roll, so they stick to
 * the face as it moves, tilts and comes closer.
 *
 * All drawing happens in mirrored *video* px: the caller sets the canvas
 * transform to the stage view first. Everything is a few live paths per frame
 * (no image assets), so a filter costs well under a millisecond.
 */

export type FilterId = 'big-eyes' | 'tiny-nose' | 'moustache' | 'bunny' | 'cat' | 'cheeks' | 'big-smile' | 'crown' | 'ghost-face' | 'alien';

export const FILTERS: { id: FilterId; name: string; icon: string }[] = [
  { id: 'big-eyes', name: 'Big Eyes', icon: '👀' },
  { id: 'tiny-nose', name: 'Tiny Nose', icon: '🔴' },
  { id: 'moustache', name: 'Moustache', icon: '🥸' },
  { id: 'bunny', name: 'Bunny Ears', icon: '🐰' },
  { id: 'cat', name: 'Cat Ears', icon: '🐱' },
  { id: 'cheeks', name: 'Chubby Cheeks', icon: '😊' },
  { id: 'big-smile', name: 'Big Smile', icon: '😁' },
  { id: 'crown', name: 'Tiny Crown', icon: '👑' },
  { id: 'ghost-face', name: 'Ghost Face', icon: '👻' },
  { id: 'alien', name: 'Alien', icon: '👽' },
];

export const filterName = (id: FilterId) => FILTERS.find((f) => f.id === id)?.name ?? id;

const TAU = Math.PI * 2;

const mid = (a: Vec2, b: Vec2, k = 0.5): Vec2 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** move along the face's own axes: `side` toward the screen-right of the face, `up` toward the forehead */
function along(f: FaceInfo, p: Vec2, side: number, up: number): Vec2 {
  const c = Math.cos(f.roll);
  const s = Math.sin(f.roll);
  return { x: p.x + c * side + f.up.x * up, y: p.y + s * side + f.up.y * up };
}

/** begin drawing in face space at `p`: x = across the face, y = down the face */
function at(g: CanvasRenderingContext2D, f: FaceInfo, p: Vec2, scale = 1) {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(f.roll);
  if (scale !== 1) g.scale(scale, scale);
}

/** the face outline as a path, pushed out slightly from the face centre */
function ovalPath(oval: Vec2[], grow: number) {
  let cx = 0;
  let cy = 0;
  for (const p of oval) {
    cx += p.x;
    cy += p.y;
  }
  cx /= oval.length;
  cy /= oval.length;
  const path = new Path2D();
  const pts = oval.map((p) => ({ x: cx + (p.x - cx) * grow, y: cy + (p.y - cy) * grow }));
  // a smooth closed curve through the midpoints
  const n = pts.length;
  const m0 = mid(pts[n - 1], pts[0]);
  path.moveTo(m0.x, m0.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    path.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  path.closePath();
  return { path, c: { x: cx, y: cy } };
}

export interface FilterFrame {
  face: FaceInfo;
  /** the face outline in mirrored video px (FACE_OVAL order) */
  oval: Vec2[];
  t: number;
  /** 0 … 1 pop-in after switching */
  appear: number;
}

export function drawFilter(g: CanvasRenderingContext2D, id: FilterId, fr: FilterFrame) {
  const k = clamp(fr.appear);
  if (k <= 0) return;
  // a springy pop: overshoots a little, then settles
  const pop = k >= 1 ? 1 : 1 - Math.cos(k * Math.PI * 2.5) * Math.exp(-k * 5) * (1 - k);
  g.save();
  g.globalAlpha = clamp(k * 2.5);
  switch (id) {
    case 'big-eyes':
      bigEyes(g, fr, pop);
      break;
    case 'tiny-nose':
      tinyNose(g, fr, pop);
      break;
    case 'moustache':
      moustache(g, fr, pop);
      break;
    case 'bunny':
      bunny(g, fr, pop);
      break;
    case 'cat':
      cat(g, fr, pop);
      break;
    case 'cheeks':
      cheeks(g, fr, pop);
      break;
    case 'big-smile':
      bigSmile(g, fr, pop);
      break;
    case 'crown':
      crown(g, fr, pop);
      break;
    case 'ghost-face':
      ghostFace(g, fr, pop);
      break;
    case 'alien':
      alien(g, fr, pop);
      break;
  }
  g.restore();
}

// ------------------------------------------------------------------ filters

function cartoonEye(g: CanvasRenderingContext2D, f: FaceInfo, eye: FaceInfo['eyeL'], R: number, iris: string, pop: number) {
  const E = f.eyeDist;
  // the pupil follows the real iris, exaggerated
  const off = { x: clamp(((eye.iris.x - eye.c.x) / Math.max(1, eye.w)) * 3.2, -0.45, 0.45), y: clamp(((eye.iris.y - eye.c.y) / Math.max(1, eye.w)) * 3.2, -0.35, 0.35) };
  at(g, f, eye.c, pop);
  const open = clamp(eye.open * 1.25);
  if (open < 0.22) {
    // blinking: a happy closed lid
    g.strokeStyle = '#2a1c2e';
    g.lineWidth = E * 0.05;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, -R * 0.15, R * 0.8, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    g.restore();
    return;
  }
  const ry = R * (0.35 + 0.65 * open);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#2a1c2e';
  g.lineWidth = E * 0.035;
  g.beginPath();
  g.ellipse(0, 0, R, ry, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.save();
  g.beginPath();
  g.ellipse(0, 0, R, ry, 0, 0, TAU);
  g.clip();
  const ix = off.x * R;
  const iy = off.y * R;
  const ir = R * 0.56;
  const grad = g.createRadialGradient(ix, iy, ir * 0.2, ix, iy, ir);
  grad.addColorStop(0, iris);
  grad.addColorStop(1, '#1f2a44');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(ix, iy, ir, 0, TAU);
  g.fill();
  g.fillStyle = '#0c0a12';
  g.beginPath();
  g.arc(ix, iy, ir * 0.5, 0, TAU);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(ix - ir * 0.35, iy - ir * 0.4, ir * 0.28, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(ix + ir * 0.3, iy + ir * 0.3, ir * 0.12, 0, TAU);
  g.fill();
  g.restore();
  g.restore();
}

function bigEyes(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const R = f.eyeDist * 0.4;
  cartoonEye(g, f, f.eyeL, R, '#58b8ff', pop);
  cartoonEye(g, f, f.eyeR, R, '#58b8ff', pop);
}

function tinyNose(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const r = E * 0.15;
  at(g, f, along(f, f.nose, 0, -E * 0.02), pop);
  const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#ffb3c4');
  grad.addColorStop(1, '#e0507a');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, 0, r * 1.15, r, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.ellipse(-r * 0.4, -r * 0.4, r * 0.3, r * 0.2, -0.4, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(110,20,50,0.6)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * r * 0.4, r * 0.45, r * 0.13, r * 0.09, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

function moustache(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const mw = dist(f.mouthL, f.mouthR);
  const W = mw * 0.95;
  const c = mid(f.noseBase, f.lipTop, 0.55);
  at(g, f, c, pop);
  // the ends curl up more with a smile and twitch now and then
  const lift = 0.25 + f.smile * 0.5 + Math.max(0, Math.sin(fr.t * 1.3)) ** 12 * 0.3;
  g.fillStyle = '#4a2c1a';
  g.strokeStyle = '#2b170c';
  g.lineWidth = W * 0.025;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, -W * 0.06);
    g.bezierCurveTo(s * W * 0.35, -W * 0.2, s * W * 0.7, -W * 0.05, s * W * 0.95, -W * (0.18 + lift * 0.3));
    // the curl
    g.bezierCurveTo(s * W * 1.12, -W * (0.3 + lift * 0.3), s * W * 1.1, -W * (0.05 + lift * 0.2), s * W * 0.92, -W * (0.08 + lift * 0.2));
    g.bezierCurveTo(s * W * 0.7, W * 0.14, s * W * 0.3, W * 0.12, 0, W * 0.04);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // a little shine
  g.strokeStyle = 'rgba(255,220,180,0.35)';
  g.lineWidth = W * 0.03;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * W * 0.15, -W * 0.08);
    g.quadraticCurveTo(s * W * 0.4, -W * 0.14, s * W * 0.6, -W * 0.08);
    g.stroke();
  }
  g.restore();
}

function earPath(len: number, wid: number, bend: number) {
  const p = new Path2D();
  p.moveTo(-wid * 0.5, 0);
  p.bezierCurveTo(-wid * 0.75, -len * 0.45, -wid * 0.55 + bend * 0.5, -len * 0.95, bend, -len);
  p.bezierCurveTo(wid * 0.55 + bend * 0.5, -len * 0.95, wid * 0.75, -len * 0.45, wid * 0.5, 0);
  p.closePath();
  return p;
}

function bunny(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const len = E * 1.9 * pop;
  const wid = E * 0.55;
  for (const s of [-1, 1]) {
    const base = along(f, f.forehead, s * E * 0.42, E * 0.15);
    at(g, f, base);
    // one ear flops over; both sway a little
    const sway = Math.sin(fr.t * 2.1 + s) * 0.06;
    g.rotate(s * 0.2 + sway);
    const bend = s === 1 ? wid * (0.8 + Math.sin(fr.t * 1.7) * 0.15) : 0;
    g.fillStyle = '#f7f4f6';
    g.strokeStyle = '#c9bcc4';
    g.lineWidth = E * 0.03;
    const outer = earPath(len, wid, bend);
    g.fill(outer);
    g.stroke(outer);
    g.save();
    g.translate(0, -len * 0.08);
    g.scale(0.55, 0.82);
    g.fillStyle = '#ffb6cc';
    g.fill(earPath(len, wid, bend / 0.55));
    g.restore();
    g.restore();
  }
}

function cat(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const size = E * 0.85 * pop;
  for (const s of [-1, 1]) {
    const base = along(f, f.forehead, s * E * 0.58, -E * 0.05);
    at(g, f, base);
    // a slight outward tilt, and now and then a little twitch
    g.rotate(s * 0.16 + Math.sin(fr.t * 3 + s * 2) ** 20 * s * 0.2);
    g.fillStyle = '#f0a65a';
    g.strokeStyle = '#a8612a';
    g.lineWidth = E * 0.03;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-size * 0.5, 0);
    g.quadraticCurveTo(-size * 0.25, -size * 0.6, 0, -size);
    g.quadraticCurveTo(size * 0.25, -size * 0.6, size * 0.5, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#ffb8c6';
    g.beginPath();
    g.moveTo(-size * 0.28, -size * 0.05);
    g.quadraticCurveTo(-size * 0.12, -size * 0.45, 0, -size * 0.72);
    g.quadraticCurveTo(size * 0.12, -size * 0.45, size * 0.28, -size * 0.05);
    g.closePath();
    g.fill();
    g.restore();
  }
  // nose
  at(g, f, f.nose, pop);
  const r = E * 0.1;
  g.fillStyle = '#ff8fab';
  g.beginPath();
  g.moveTo(-r, -r * 0.5);
  g.quadraticCurveTo(0, -r * 0.9, r, -r * 0.5);
  g.quadraticCurveTo(r * 0.4, r * 0.5, 0, r * 0.6);
  g.quadraticCurveTo(-r * 0.4, r * 0.5, -r, -r * 0.5);
  g.fill();
  g.restore();
  // whiskers: three a side, twitching
  const twitch = Math.sin(fr.t * 2.4) ** 30 * 0.12;
  g.strokeStyle = 'rgba(40,30,30,0.85)';
  g.lineWidth = E * 0.022;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const root = along(f, f.nose, s * E * 0.3, -E * 0.18);
    at(g, f, root);
    for (let i = -1; i <= 1; i++) {
      const a = i * 0.2 + twitch * s;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(s * E * 0.45, i * E * 0.12 + a * E, s * E * 0.95 * pop, i * E * 0.28 + a * E * 2);
      g.stroke();
    }
    g.restore();
  }
}

function cheeks(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const R = E * (0.42 + f.smile * 0.08) * pop;
  for (const [c, s] of [
    [f.cheekL, -1],
    [f.cheekR, 1],
  ] as const) {
    const p = along(f, c, s * E * 0.06, E * 0.02);
    at(g, f, p);
    // a puffy, round cheek
    const puff = 1 + Math.sin(fr.t * 2 + s) * 0.03;
    g.scale(puff, puff);
    const grad = g.createRadialGradient(-s * R * 0.2, -R * 0.25, R * 0.1, 0, 0, R);
    grad.addColorStop(0, 'rgba(255,214,222,0.95)');
    grad.addColorStop(0.6, 'rgba(255,150,175,0.75)');
    grad.addColorStop(1, 'rgba(255,130,160,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath();
    g.ellipse(-s * R * 0.25, -R * 0.35, R * 0.16, R * 0.09, -0.4 * s, 0, TAU);
    g.fill();
    g.restore();
  }
}

function bigSmile(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const mw = dist(f.mouthL, f.mouthR);
  const W = mw * 0.85 * pop;
  const c = mid(mid(f.mouthL, f.mouthR), mid(f.lipTop, f.lipBottom));
  const open = 0.35 + f.mouthOpen * 0.65;
  at(g, f, along(f, c, 0, -mw * 0.04));
  const top = -W * 0.12;
  const depth = W * (0.45 + open * 0.45);
  const mouth = new Path2D();
  mouth.moveTo(-W, top - W * 0.15);
  mouth.quadraticCurveTo(0, top + W * 0.12, W, top - W * 0.15);
  mouth.quadraticCurveTo(W * 0.85, depth, 0, depth);
  mouth.quadraticCurveTo(-W * 0.85, depth, -W, top - W * 0.15);
  mouth.closePath();
  g.fillStyle = '#7a1630';
  g.fill(mouth);
  g.save();
  g.clip(mouth);
  // teeth along the top, tongue at the bottom
  g.fillStyle = '#ffffff';
  g.fillRect(-W, top - W * 0.3, W * 2, W * 0.34 + W * 0.06);
  g.strokeStyle = 'rgba(160,160,180,0.6)';
  g.lineWidth = W * 0.015;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo((i * W) / 4, top - W * 0.2);
    g.lineTo((i * W) / 4, top + W * 0.08);
    g.stroke();
  }
  g.fillStyle = '#ff6f91';
  g.beginPath();
  g.ellipse(0, depth, W * 0.55, W * 0.3 * open + W * 0.08, 0, 0, TAU);
  g.fill();
  g.restore();
  g.strokeStyle = '#4a0a1c';
  g.lineWidth = W * 0.05;
  g.lineJoin = 'round';
  g.stroke(mouth);
  // dimples
  g.lineCap = 'round';
  g.lineWidth = W * 0.04;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * W * 1.02, top - W * 0.12, W * 0.12, s < 0 ? -0.2 * Math.PI : 0.7 * Math.PI, s < 0 ? 0.3 * Math.PI : 1.2 * Math.PI);
    g.stroke();
  }
  g.restore();
}

function crown(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const bob = Math.sin(fr.t * 2.2) * E * 0.08;
  const p = along(f, f.forehead, 0, E * 0.85 + bob);
  at(g, f, p, pop);
  g.rotate(Math.sin(fr.t * 1.3) * 0.1);
  const W = E * 0.6;
  const H = E * 0.55;
  const path = new Path2D();
  path.moveTo(-W, 0);
  path.lineTo(-W * 1.05, -H);
  path.lineTo(-W * 0.5, -H * 0.45);
  path.lineTo(0, -H * 1.25);
  path.lineTo(W * 0.5, -H * 0.45);
  path.lineTo(W * 1.05, -H);
  path.lineTo(W, 0);
  path.closePath();
  const grad = g.createLinearGradient(0, -H * 1.2, 0, 0);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.5, '#f2c240');
  grad.addColorStop(1, '#b37a10');
  g.fillStyle = grad;
  g.fill(path);
  g.strokeStyle = '#8a5a08';
  g.lineWidth = E * 0.025;
  g.lineJoin = 'round';
  g.stroke(path);
  g.fillStyle = '#d9a52a';
  g.fillRect(-W, -H * 0.18, W * 2, H * 0.22);
  // gems
  const gems: [number, number, string][] = [
    [0, -H * 0.07, '#ff4d8d'],
    [-W * 0.55, -H * 0.07, '#4dc3ff'],
    [W * 0.55, -H * 0.07, '#4dc3ff'],
  ];
  for (const [x, y, c] of gems) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, E * 0.06, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath();
    g.arc(x - E * 0.02, y - E * 0.02, E * 0.02, 0, TAU);
    g.fill();
  }
  // tip pearls that twinkle
  for (const [x, y, ph] of [
    [-W * 1.05, -H, 0],
    [0, -H * 1.25, 1.3],
    [W * 1.05, -H, 2.6],
  ]) {
    g.fillStyle = '#fffbe8';
    g.beginPath();
    g.arc(x, y, E * (0.045 + Math.max(0, Math.sin(fr.t * 3 + ph)) * 0.02), 0, TAU);
    g.fill();
  }
  g.restore();
}

function ghostFace(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const { path } = ovalPath(fr.oval, 1.04 * pop);
  g.save();
  const grad = g.createRadialGradient(f.center.x, f.center.y - E * 0.3, E * 0.2, f.center.x, f.center.y, f.height * 0.75);
  grad.addColorStop(0, 'rgba(255,255,255,0.93)');
  grad.addColorStop(0.7, 'rgba(236,238,255,0.86)');
  grad.addColorStop(1, 'rgba(200,210,255,0.6)');
  g.fillStyle = grad;
  g.shadowColor = 'rgba(190,205,255,0.9)';
  g.shadowBlur = E * 0.4;
  g.fill(path);
  g.restore();
  // big dark ghost eyes that follow the real eye openness
  for (const e of [f.eyeL, f.eyeR]) {
    at(g, f, e.c, pop);
    const ry = E * 0.24 * (0.25 + 0.75 * clamp(e.open * 1.3));
    g.fillStyle = '#1d1830';
    g.beginPath();
    g.ellipse(0, 0, E * 0.17, ry, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(-E * 0.05, -ry * 0.4, E * 0.045, 0, TAU);
    g.fill();
    g.restore();
  }
  // the mouth follows the real mouth ("ooooh")
  const mc = mid(f.lipTop, f.lipBottom);
  at(g, f, mc, pop);
  g.fillStyle = '#1d1830';
  g.beginPath();
  g.ellipse(0, 0, E * (0.12 + f.mouthOpen * 0.05), E * (0.06 + f.mouthOpen * 0.22), 0, 0, TAU);
  g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,160,200,0.45)';
  for (const c of [f.cheekL, f.cheekR]) {
    at(g, f, c, pop);
    g.beginPath();
    g.ellipse(0, 0, E * 0.18, E * 0.1, 0, 0, TAU);
    g.fill();
    g.restore();
  }
}

function alien(g: CanvasRenderingContext2D, fr: FilterFrame, pop: number) {
  const f = fr.face;
  const E = f.eyeDist;
  const { path } = ovalPath(fr.oval, 1.03 * pop);
  g.save();
  const grad = g.createRadialGradient(f.center.x, f.center.y - E * 0.4, E * 0.2, f.center.x, f.center.y, f.height * 0.75);
  grad.addColorStop(0, 'rgba(170,255,150,0.78)');
  grad.addColorStop(1, 'rgba(70,190,90,0.72)');
  g.fillStyle = grad;
  g.fill(path);
  g.restore();
  // huge glossy almond eyes, slanted outward
  for (const [e, s] of [
    [f.eyeL, -1],
    [f.eyeR, 1],
  ] as const) {
    at(g, f, along(f, e.c, s * E * 0.04, E * 0.02), pop);
    g.rotate(s * 0.45);
    const ry = E * 0.22 * (0.3 + 0.7 * clamp(e.open * 1.3));
    g.fillStyle = '#0b0f14';
    g.beginPath();
    g.ellipse(0, 0, E * 0.36, ry, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(150,220,255,0.75)';
    g.beginPath();
    g.ellipse(-E * 0.12, -ry * 0.35, E * 0.08, ry * 0.25, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  // a tiny mouth
  at(g, f, mid(f.lipTop, f.lipBottom), pop);
  g.strokeStyle = '#1f4a22';
  g.lineWidth = E * 0.04;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(0, 0, E * 0.08, E * (0.02 + f.mouthOpen * 0.1), 0, 0, TAU);
  g.stroke();
  g.restore();
  // bobbing antennae
  for (const s of [-1, 1]) {
    const base = along(f, f.forehead, s * E * 0.3, -E * 0.05);
    const sway = Math.sin(fr.t * 2.5 + s) * E * 0.15;
    const tip = along(f, f.forehead, s * E * 0.65 + sway, E * 1.25 * pop);
    g.strokeStyle = '#4fb85b';
    g.lineWidth = E * 0.05;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(base.x, base.y);
    const ctl = along(f, f.forehead, s * E * 0.35, E * 0.8);
    g.quadraticCurveTo(ctl.x, ctl.y, tip.x, tip.y);
    g.stroke();
    const glow = 0.7 + Math.sin(fr.t * 4 + s) * 0.3;
    g.fillStyle = `rgba(200,255,120,${glow})`;
    g.shadowColor = '#d7ff7a';
    g.shadowBlur = E * 0.3;
    g.beginPath();
    g.arc(tip.x, tip.y, E * 0.11, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
  }
}
