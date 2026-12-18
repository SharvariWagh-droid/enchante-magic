/**
 * AURELION, the ancient phoenix: painted side-on, facing right, origin at the
 * body. S is roughly her wingspan. Wings are three rows of feathers (coverts,
 * secondaries, primaries) drawn from one cached feather sprite, so she is
 * detailed but cheap. The flame tail is drawn separately from her flight path.
 */
import type { Vec2 } from '../../core/math';
import { cachedSprite, glowSprite } from '../../effects/sprites';
import { realFlame } from '../../effects/fireTex';

/**
 * A real flame lick with its base at (x, y), burning along `ang` for `len` px
 * (drawn additively, as light). `v` picks the shape; changing it over time
 * makes the fire flicker.
 */
function lick(g: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, temp: 0 | 1 | 2, v: number) {
  g.save();
  g.translate(x, y);
  g.rotate(ang + Math.PI / 2);
  g.drawImage(realFlame(temp, v), -len / 2, -len, len, len);
  g.restore();
}

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** the colours of a legendary bird (the phoenix, the thunderbird) */
export interface BirdPalette {
  id: string;
  /** primaries, secondaries, coverts: base → tip */
  feathers: [string, string, string, string][];
  barb: string;
  rachis: string;
  edge: string;
  /** wing mass under the feathers: shoulder → tip */
  mass: [string, string, string];
  glow: string;
  /** body: back → chest */
  body: [string, string, string];
  breast: string;
  /** crest plumes: root → end */
  crest: [string, string, string];
  head: [string, string, string];
  beak: string;
  beakLine: string;
  eye: string;
  pupil: string;
  eyeLine: string;
  halo: string;
}

export const PHOENIX: BirdPalette = {
  id: 'phoenix',
  feathers: [
    ['#fff6d2', '#ffd76a', '#ff9a2a', '#e5431a'], // primaries: gold to crimson
    ['#fffbe6', '#ffe08a', '#ffb347', '#ff6a2a'], // secondaries
    ['#fffdf0', '#fff0b8', '#ffd27a', '#ffa64a'], // coverts: pale gold
  ],
  barb: 'rgba(180,60,20,0.28)',
  rachis: 'rgba(255,250,220,0.9)',
  edge: 'rgba(255,255,230,0.55)',
  mass: ['#ffe7a0', '#ffa53a', '#f0601e'],
  glow: '#ffb347',
  body: ['#e9561e', '#ffb347', '#fff1c2'],
  breast: 'rgba(230,110,40,0.35)',
  crest: ['#fff6c8', '#ffb02e', 'rgba(255,60,20,0)'],
  head: ['#fffbe8', '#ffd36b', '#f07a26'],
  beak: '#f6c453',
  beakLine: '#a8641c',
  eye: '#ffe9a0',
  pupil: '#3a0c02',
  eyeLine: '#b4230c',
  halo: '#ff8a2a',
};

/** storm-dark plumage with electric-blue edges and a gold beak and eye */
export const THUNDERBIRD: BirdPalette = {
  id: 'thunder',
  feathers: [
    ['#1d1f55', '#2f3f9e', '#5d8fe8', '#d8f0ff'],
    ['#22256a', '#3448a8', '#6a9cf0', '#c8e6ff'],
    ['#2a2f78', '#3d55b8', '#7fb0f5', '#b8dcff'],
  ],
  barb: 'rgba(10,14,50,0.4)',
  rachis: 'rgba(210,235,255,0.85)',
  edge: 'rgba(200,235,255,0.6)',
  mass: ['#2b3080', '#3448a8', '#5d8fe8'],
  glow: '#7fc4ff',
  body: ['#171a48', '#2f3f9e', '#a9cdfa'],
  breast: 'rgba(130,170,255,0.4)',
  crest: ['#ffffff', '#8fd0ff', 'rgba(80,120,255,0)'],
  head: ['#d8ecff', '#4f6fd8', '#1e2366'],
  beak: '#ffd84a',
  beakLine: '#8a6a10',
  eye: '#fff27a',
  pupil: '#141436',
  eyeLine: '#ffd84a',
  halo: '#6fa8ff',
};

/** one feather, pointing right; base at the left edge, mid-height */
function featherSprite(tone: 0 | 1 | 2, pal: BirdPalette = PHOENIX) {
  return cachedSprite(`aur-feather:${pal.id}:${tone}`, 128, (g, s) => {
    const h = s * 0.22;
    g.translate(0, s / 2);
    const cols = pal.feathers[tone];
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
    g.strokeStyle = pal.barb;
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
    g.strokeStyle = pal.rachis;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(s * 0.5, -h * 0.08, s * 0.95, -h * 0.05);
    g.stroke();
    g.strokeStyle = pal.edge;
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

function wing(g: CanvasRenderingContext2D, S: number, p: AurelionPose, far: boolean, pal: BirdPalette) {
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
  mg.addColorStop(0, pal.mass[0]);
  mg.addColorStop(0.6, pal.mass[1]);
  mg.addColorStop(1, pal.mass[2]);
  g.fillStyle = mg;
  // the phoenix's wing is mostly fire: its solid mass is only a glowing haze
  const fiery = pal.id === 'phoenix';
  if (fiery) g.globalAlpha *= 0.45;
  g.beginPath();
  g.moveTo(shoulder.x, shoulder.y);
  g.quadraticCurveTo(elbow.x, elbow.y, tip.x, tip.y);
  for (let i = edge.length - 1; i >= 0; i--) g.lineTo(edge[i].x, edge[i].y);
  g.closePath();
  g.fill();
  if (fiery) g.globalAlpha = far ? 0.45 : 0.7;
  const rows: [0 | 1 | 2, number, number, number][] = [
    // [tone, count, length (×S), splay toward the tip]
    [0, 10, 0.3, 0.95],
    [1, 11, 0.2, 0.55],
    [2, 10, 0.11, 0.35],
  ];
  for (const [tone, n, len, splay] of rows) {
    const spr = featherSprite(tone, pal);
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
  // the phoenix's feathers are on fire: a real flame lick streams from each
  // primary and secondary, flickering (the shapes change ~12×/s)
  if (pal.id === 'phoenix') {
    g.globalCompositeOperation = 'lighter';
    const fk = Math.floor(p.t * 12);
    for (const [tone, n, len, splay] of rows) {
      if (tone === 2) continue;
      for (let i = 0; i < n; i++) {
        const u = tone === 0 ? 0.35 + 0.65 * (i / (n - 1)) : i / (n - 1);
        const q = at(u);
        const d = angAt(u, splay);
        const fl = S * len * (tone === 0 ? 0.65 + 0.55 * u : 0.8 + 0.25 * Math.sin(u * Math.PI)) * sp;
        g.globalAlpha = (far ? 0.35 : 0.6) * (tone === 0 ? 1 : 0.8);
        lick(g, q.x + Math.cos(d) * fl * 0.25, q.y + Math.sin(d) * fl * 0.25, d, fl * 1.25, tone === 0 ? 0 : 1, fk + i * 3 + tone * 5);
      }
    }
    g.globalAlpha = 1;
  }
  // fiery glow along the leading edge
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = (far ? 0.2 : 0.38) * (0.6 + 0.4 * p.glow);
  const gs = glowSprite(pal.glow);
  for (let i = 0; i <= 6; i++) {
    const q = at(i / 6);
    const r = S * (0.08 + 0.04 * (i / 6));
    g.drawImage(gs, q.x - r, q.y - r, r * 2, r * 2);
  }
  g.restore();
}

function body(g: CanvasRenderingContext2D, S: number, p: AurelionPose, pal: BirdPalette) {
  // tail coverts: a short fan of long golden plumes behind the body
  const sp = featherSprite(0, pal);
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
  bg.addColorStop(0, pal.body[0]);
  bg.addColorStop(0.45, pal.body[1]);
  bg.addColorStop(1, pal.body[2]);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-S * 0.15, S * 0.01);
  g.bezierCurveTo(-S * 0.08, -S * 0.08, S * 0.12, -S * 0.09, S * 0.17, -S * 0.06);
  g.bezierCurveTo(S * 0.2, -S * 0.02, S * 0.14, S * 0.07, S * 0.02, S * 0.07);
  g.bezierCurveTo(-S * 0.06, S * 0.07, -S * 0.12, S * 0.04, -S * 0.15, S * 0.01);
  g.fill();
  // volume: a soft highlight on top and shadow under the belly, so the body reads round
  const vg = g.createRadialGradient(S * 0.04, -S * 0.05, S * 0.005, S * 0.02, 0, S * 0.18);
  vg.addColorStop(0, 'rgba(255,255,240,0.55)');
  vg.addColorStop(0.5, 'rgba(255,255,240,0)');
  vg.addColorStop(1, 'rgba(60,10,0,0.35)');
  g.fillStyle = vg;
  g.beginPath();
  g.moveTo(-S * 0.15, S * 0.01);
  g.bezierCurveTo(-S * 0.08, -S * 0.08, S * 0.12, -S * 0.09, S * 0.17, -S * 0.06);
  g.bezierCurveTo(S * 0.2, -S * 0.02, S * 0.14, S * 0.07, S * 0.02, S * 0.07);
  g.bezierCurveTo(-S * 0.06, S * 0.07, -S * 0.12, S * 0.04, -S * 0.15, S * 0.01);
  g.fill();
  if (pal.id === 'phoenix') {
    // her body burns: licks of real fire stream back off her back and tail
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fk = Math.floor(p.t * 12);
    for (let i = 0; i < 6; i++) {
      const x = S * (0.12 - i * 0.05);
      const y = -S * (0.05 - i * 0.008);
      g.globalAlpha = 0.5;
      lick(g, x, y, Math.PI + 0.35 + Math.sin(p.t * 4 + i) * 0.1, S * (0.12 + i * 0.02), i < 2 ? 2 : 1, fk + i * 7);
    }
    for (let i = 0; i < 5; i++) {
      g.globalAlpha = 0.55;
      lick(g, -S * 0.12, S * 0.01, Math.PI + (i - 2) * 0.18 + Math.sin(p.t * 3 + i) * 0.06, S * (0.3 + 0.05 * (2 - Math.abs(i - 2))), i === 2 ? 1 : 0, fk + i * 11);
    }
    g.restore();
  }
  // scaled breast feathers (the phoenix's breast is flame, not scales)
  g.strokeStyle = pal.id === 'phoenix' ? 'rgba(0,0,0,0)' : pal.breast;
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
    cg.addColorStop(0, pal.crest[0]);
    cg.addColorStop(0.5, pal.crest[1]);
    cg.addColorStop(1, pal.crest[2]);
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
  hg.addColorStop(0, pal.head[0]);
  hg.addColorStop(0.6, pal.head[1]);
  hg.addColorStop(1, pal.head[2]);
  g.fillStyle = hg;
  g.beginPath();
  g.ellipse(hx, hy, S * 0.04, S * 0.027, -0.12, 0, TAU);
  g.fill();
  // hooked golden beak
  g.fillStyle = pal.beak;
  g.beginPath();
  g.moveTo(hx + S * 0.032, hy - S * 0.012);
  g.quadraticCurveTo(hx + S * 0.085, hy - S * 0.008, hx + S * 0.078, hy + S * 0.02);
  g.quadraticCurveTo(hx + S * 0.06, hy + S * 0.008, hx + S * 0.034, hy + S * 0.012);
  g.closePath();
  g.fill();
  g.strokeStyle = pal.beakLine;
  g.lineWidth = Math.max(0.6, S * 0.003);
  g.stroke();
  // almond eye: molten gold iris, dark slit, a crimson eye-line sweeping back
  g.fillStyle = pal.eye;
  g.beginPath();
  g.moveTo(hx + S * 0.002, hy - S * 0.005);
  g.quadraticCurveTo(hx + S * 0.014, hy - S * 0.014, hx + S * 0.024, hy - S * 0.006);
  g.quadraticCurveTo(hx + S * 0.014, hy + S * 0.002, hx + S * 0.002, hy - S * 0.005);
  g.fill();
  g.fillStyle = pal.pupil;
  g.beginPath();
  g.ellipse(hx + S * 0.014, hy - S * 0.006, S * 0.0022, S * 0.0045, 0, 0, TAU);
  g.fill();
  g.strokeStyle = pal.eyeLine;
  g.lineWidth = Math.max(0.8, S * 0.0035);
  g.beginPath();
  g.moveTo(hx + S * 0.026, hy - S * 0.007);
  g.quadraticCurveTo(hx + S * 0.01, hy - S * 0.016, hx - S * 0.03, hy - S * 0.012);
  g.stroke();
}

/** The phoenix (or another legendary bird, by palette) at the current origin, facing right. */
export function drawAurelion(g: CanvasRenderingContext2D, S: number, p: AurelionPose, pal: BirdPalette = PHOENIX) {
  // halo of firelight
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.22 + 0.25 * p.glow;
  const r = S * 0.6;
  g.drawImage(glowSprite(pal.halo), -r, -r, r * 2, r * 2);
  g.restore();
  wing(g, S, p, true, pal);
  body(g, S, p, pal);
  wing(g, S, p, false, pal);
}

/**
 * Long flowing flame streamers along her flight path (world space).
 * `trail[0]` is the newest point (at the body).
 */
export function drawFlameTail(g: CanvasRenderingContext2D, trail: Vec2[], S: number, t: number) {
  if (trail.length < 3) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const fk = Math.floor(t * 12);
  // real flame licks along her path, each pointing back the way she came,
  // shrinking and cooling toward the end of the tail
  for (let i = 1; i < trail.length - 1; i += 2) {
    const q = trail[i];
    const next = trail[i + 1];
    const ang = Math.atan2(next.y - q.y, next.x - q.x);
    const k = i / trail.length;
    const len = S * (0.2 - 0.12 * k);
    g.globalAlpha = 0.55 * (1 - k);
    const wob = Math.sin(i * 0.5 + t * 6) * S * 0.015;
    lick(g, q.x + Math.sin(ang) * wob, q.y - Math.cos(ang) * wob, ang, len, k < 0.25 ? 1 : 0, fk + i);
  }
  g.restore();
}
