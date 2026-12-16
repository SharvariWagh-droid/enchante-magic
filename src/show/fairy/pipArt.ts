/**
 * Pip's look, painted to match the reference (docs/reference/pip-reference.webp):
 * copper-blonde wavy bob with a fringe, a flower crown, pointed ears, big
 * violet-blue eyes, freckles; an off-shoulder pale-pink collar, a magenta
 * bodice with gold filigree and a heart, a leafy green waist, a ruffled pink
 * tutu with magenta gold-edged petal panels, sheer sleeves, iridescent wings,
 * gold lace-up slippers and a twisted gold wand with a crystal star-flower.
 *
 * Units: everything is in multiples of S (Pip's height), origin at her centre,
 * facing right. Static parts are cached sprites; the face, wand arm and legs
 * are drawn live so they can act.
 */
import { cachedSprite } from '../../effects/sprites';

const TAU = Math.PI * 2;

export const PIP = {
  skin: '#fbd9c6',
  skinShade: '#efb9a2',
  hairLight: '#f6c37f',
  hair: '#e0975a',
  hairDark: '#b8683a',
  iris: '#5b5fd6',
  irisLight: '#9d93ff',
  lash: '#3a1d1a',
  magenta: '#c8256e',
  rose: '#f27bb0',
  pink: '#ffb8d6',
  palePink: '#ffe0ec',
  gold: '#f3c95f',
  goldDark: '#b98a2c',
  leaf: '#7fae4a',
  leafDark: '#4f7d2e',
};

/** head centre and size, shared by the sprite and the live face */
export const HEAD = { y: -0.25, rx: 0.1, ry: 0.104 };

// ------------------------------------------------------------------ helpers
function blossom(g: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, centre = '#ffd85c') {
  g.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, TAU);
    g.fill();
  }
  g.fillStyle = centre;
  g.beginPath();
  g.arc(x, y, r * 0.3, 0, TAU);
  g.fill();
}

function leafShape(g: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, ang: number, fill: string, edge?: string, lw = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -w, len, 0);
  g.quadraticCurveTo(len * 0.5, w, 0, 0);
  g.fillStyle = fill;
  g.fill();
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = lw;
    g.stroke();
  }
  g.restore();
}

// ------------------------------------------------------------------ hair behind the head (part of the body sprite)
function hairBack(g: CanvasRenderingContext2D, u: number) {
  const hy = HEAD.y * u;
  const hg = g.createLinearGradient(0, hy - u * 0.14, 0, hy + u * 0.13);
  hg.addColorStop(0, PIP.hairLight);
  hg.addColorStop(0.45, PIP.hair);
  hg.addColorStop(1, PIP.hairDark);
  g.fillStyle = hg;
  // a full wavy bob: crown volume, then waves down to the jaw/shoulders
  g.beginPath();
  g.moveTo(-u * 0.125, hy + u * 0.02);
  g.bezierCurveTo(-u * 0.15, hy - u * 0.12, u * 0.15, hy - u * 0.15, u * 0.128, hy + u * 0.02);
  // right side waves
  g.bezierCurveTo(u * 0.15, hy + u * 0.07, u * 0.1, hy + u * 0.09, u * 0.135, hy + u * 0.125);
  g.bezierCurveTo(u * 0.1, hy + u * 0.15, u * 0.07, hy + u * 0.11, u * 0.06, hy + u * 0.1);
  g.lineTo(-u * 0.06, hy + u * 0.1);
  // left side waves
  g.bezierCurveTo(-u * 0.08, hy + u * 0.12, -u * 0.11, hy + u * 0.155, -u * 0.14, hy + u * 0.12);
  g.bezierCurveTo(-u * 0.105, hy + u * 0.09, -u * 0.155, hy + u * 0.06, -u * 0.125, hy + u * 0.02);
  g.closePath();
  g.fill();
  // strand lines for texture
  g.strokeStyle = 'rgba(150,80,40,0.35)';
  g.lineWidth = Math.max(0.6, u * 0.005);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(s * u * (0.08 + i * 0.015), hy - u * 0.02);
      g.bezierCurveTo(s * u * (0.13 + i * 0.005), hy + u * 0.04, s * u * (0.09 + i * 0.01), hy + u * 0.07, s * u * (0.115 + i * 0.008), hy + u * 0.11);
      g.stroke();
    }
  }
}

// ------------------------------------------------------------------ head front: face base, ears, fringe, crown
function headFront(g: CanvasRenderingContext2D, u: number) {
  const hy = HEAD.y * u;
  // ears: pointed elf ears poking out of the hair
  for (const s of [-1, 1]) {
    g.fillStyle = PIP.skin;
    g.beginPath();
    g.moveTo(s * u * 0.085, hy - u * 0.005);
    g.quadraticCurveTo(s * u * 0.13, hy - u * 0.03, s * u * 0.155, hy - u * 0.065);
    g.quadraticCurveTo(s * u * 0.13, hy + u * 0.02, s * u * 0.088, hy + u * 0.03);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(240,150,150,0.45)';
    g.beginPath();
    g.moveTo(s * u * 0.095, hy + u * 0.005);
    g.quadraticCurveTo(s * u * 0.125, hy - u * 0.02, s * u * 0.14, hy - u * 0.05);
    g.quadraticCurveTo(s * u * 0.12, hy + u * 0.01, s * u * 0.095, hy + u * 0.02);
    g.fill();
  }
  // face: soft oval with a small chin
  const fg = g.createRadialGradient(-u * 0.02, hy - u * 0.02, u * 0.01, 0, hy, u * 0.11);
  fg.addColorStop(0, '#fff0e6');
  fg.addColorStop(0.7, PIP.skin);
  fg.addColorStop(1, PIP.skinShade);
  g.fillStyle = fg;
  g.beginPath();
  g.moveTo(-u * HEAD.rx, hy - u * 0.01);
  g.bezierCurveTo(-u * HEAD.rx, hy - u * 0.11, u * HEAD.rx, hy - u * 0.11, u * HEAD.rx, hy - u * 0.01);
  g.bezierCurveTo(u * HEAD.rx, hy + u * 0.06, u * 0.04, hy + u * HEAD.ry, 0, hy + u * HEAD.ry);
  g.bezierCurveTo(-u * 0.04, hy + u * HEAD.ry, -u * HEAD.rx, hy + u * 0.06, -u * HEAD.rx, hy - u * 0.01);
  g.fill();
  // freckles across the nose and cheeks
  g.fillStyle = 'rgba(190,110,80,0.45)';
  for (const [fx, fy] of [
    [-0.045, 0.028], [-0.035, 0.036], [-0.055, 0.038], [-0.025, 0.03],
    [0.045, 0.028], [0.035, 0.036], [0.055, 0.038], [0.025, 0.03],
  ]) {
    g.beginPath();
    g.arc(u * fx, hy + u * fy, Math.max(0.4, u * 0.0035), 0, TAU);
    g.fill();
  }
  // fringe: side-swept wavy bangs
  const hg = g.createLinearGradient(0, hy - u * 0.12, 0, hy);
  hg.addColorStop(0, PIP.hairLight);
  hg.addColorStop(1, PIP.hair);
  g.fillStyle = hg;
  g.beginPath();
  g.moveTo(-u * 0.112, hy + u * 0.02);
  g.bezierCurveTo(-u * 0.13, hy - u * 0.1, -u * 0.02, hy - u * 0.14, u * 0.06, hy - u * 0.11);
  g.bezierCurveTo(u * 0.12, hy - u * 0.09, u * 0.125, hy - u * 0.03, u * 0.112, hy + u * 0.02);
  g.bezierCurveTo(u * 0.1, hy - u * 0.03, u * 0.08, hy - u * 0.055, u * 0.055, hy - u * 0.06);
  g.bezierCurveTo(u * 0.045, hy - u * 0.035, u * 0.02, hy - u * 0.03, u * 0.005, hy - u * 0.045);
  g.bezierCurveTo(-u * 0.02, hy - u * 0.03, -u * 0.05, hy - u * 0.035, -u * 0.06, hy - u * 0.055);
  g.bezierCurveTo(-u * 0.08, hy - u * 0.04, -u * 0.1, hy - u * 0.02, -u * 0.112, hy + u * 0.02);
  g.fill();
  // highlight sheen on the hair
  g.strokeStyle = 'rgba(255,240,200,0.6)';
  g.lineWidth = Math.max(0.8, u * 0.008);
  g.beginPath();
  g.arc(-u * 0.01, hy - u * 0.02, u * 0.095, Math.PI * 1.15, Math.PI * 1.45);
  g.stroke();
  // flower crown: a leafy band with pink and white blossoms
  const cy = hy - u * 0.012;
  const R = u * 0.112;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (1.12 + (i / 8) * 0.76);
    const x = Math.cos(a) * R;
    const y = cy + Math.sin(a) * R * 0.92;
    leafShape(g, x, y, u * 0.03, u * 0.009, a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5), i % 2 ? PIP.leaf : PIP.leafDark);
  }
  const blossoms: [number, string][] = [
    [1.2, '#ffffff'], [1.34, '#ff9cc4'], [1.5, '#ffffff'], [1.64, '#ffb3d1'], [1.8, '#ffffff'],
  ];
  for (const [t, c] of blossoms) {
    const a = Math.PI * t;
    blossom(g, Math.cos(a) * R, cy + Math.sin(a) * R * 0.92, u * (c === '#ffffff' ? 0.017 : 0.021), c);
  }
}

// ------------------------------------------------------------------ the dress
function dress(g: CanvasRenderingContext2D, u: number) {
  // ---- tutu: three tiers of scalloped ruffles, back to front
  const tiers: [number, number, string, string][] = [
    // [hem y, half width, top colour, hem colour]
    [0.215, 0.2, '#ffc2dc', '#ff94c2'],
    [0.18, 0.18, '#ffd1e4', '#ffa3cc'],
    [0.14, 0.15, '#ffe2ee', '#ffb6d6'],
  ];
  for (const [hem, hw, c0, c1] of tiers) {
    const gr = g.createLinearGradient(0, 0, 0, hem * u);
    gr.addColorStop(0, c0);
    gr.addColorStop(1, c1);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-u * 0.04, 0);
    g.bezierCurveTo(-u * hw * 0.9, hem * u * 0.05, -u * hw * 1.05, hem * u * 0.6, -u * hw, hem * u * 0.92);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const x0 = -hw + (2 * hw * i) / n;
      const x1 = -hw + (2 * hw * (i + 1)) / n;
      const mid = (x0 + x1) / 2;
      const yy = hem + 0.012 * Math.cos(mid * 12);
      g.quadraticCurveTo(u * mid, u * (yy + 0.03), u * x1, u * (hem * 0.92 + 0.008 * Math.sin(i)));
    }
    g.bezierCurveTo(u * hw * 1.05, hem * u * 0.6, u * hw * 0.9, hem * u * 0.05, u * 0.04, 0);
    g.closePath();
    g.fill();
    // ruffle folds
    g.strokeStyle = 'rgba(220,90,150,0.28)';
    g.lineWidth = Math.max(0.6, u * 0.004);
    for (let i = 1; i < 8; i++) {
      const x = -hw + (2 * hw * i) / 8;
      g.beginPath();
      g.moveTo(u * x * 0.35, u * 0.01);
      g.quadraticCurveTo(u * x * 0.8, u * hem * 0.5, u * x * 0.98, u * hem * 0.95);
      g.stroke();
    }
  }
  // ---- magenta petal panels with gold edges over the tutu
  const panels: [number, number, number][] = [
    // [angle, length, width]
    [-1.05, 0.1, 0.045],
    [1.05, 0.1, 0.045],
    [-0.55, 0.11, 0.05],
    [0.55, 0.11, 0.05],
    [0, 0.125, 0.05],
  ];
  for (const [a, len, w] of panels) {
    g.save();
    g.translate(0, u * 0.005);
    g.rotate(a);
    const gr = g.createLinearGradient(0, 0, 0, len * u);
    gr.addColorStop(0, '#d8337c');
    gr.addColorStop(1, PIP.magenta);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-u * w * 0.5, 0);
    g.quadraticCurveTo(-u * w, len * u * 0.55, 0, len * u);
    g.quadraticCurveTo(u * w, len * u * 0.55, u * w * 0.5, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = PIP.gold;
    g.lineWidth = Math.max(0.7, u * 0.005);
    g.stroke();
    // a gold swirl on the front panel
    if (a === 0) {
      g.beginPath();
      g.moveTo(0, u * len * 0.25);
      g.bezierCurveTo(u * 0.02, u * len * 0.4, -u * 0.02, u * len * 0.55, 0, u * len * 0.75);
      g.stroke();
    }
    g.restore();
  }
  // ---- leafy green waist with gold edges
  for (const [x, ang] of [[-0.045, 2.6], [-0.02, 2.0], [0.02, 1.15], [0.045, 0.55]] as const) {
    leafShape(g, u * x * 0.3, u * 0.0, u * 0.045, u * 0.014, ang, PIP.leaf, PIP.gold, Math.max(0.5, u * 0.003));
  }
  // ---- bodice: magenta with gold filigree and a heart
  const bg = g.createLinearGradient(-u * 0.05, 0, u * 0.05, 0);
  bg.addColorStop(0, '#a81c5d');
  bg.addColorStop(0.5, '#e0468b');
  bg.addColorStop(1, '#a81c5d');
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(-u * 0.055, -u * 0.112);
  g.quadraticCurveTo(0, -u * 0.095, u * 0.055, -u * 0.112);
  g.lineTo(u * 0.042, -u * 0.01);
  g.lineTo(0, u * 0.025);
  g.lineTo(-u * 0.042, -u * 0.01);
  g.closePath();
  g.fill();
  g.strokeStyle = PIP.gold;
  g.lineWidth = Math.max(0.6, u * 0.0045);
  g.stroke();
  // heart motif and filigree curls
  g.beginPath();
  const hx = 0;
  const hyy = -u * 0.07;
  const hs = u * 0.022;
  g.moveTo(hx, hyy + hs * 0.9);
  g.bezierCurveTo(hx - hs * 1.2, hyy, hx - hs * 0.6, hyy - hs * 0.8, hx, hyy - hs * 0.2);
  g.bezierCurveTo(hx + hs * 0.6, hyy - hs * 0.8, hx + hs * 1.2, hyy, hx, hyy + hs * 0.9);
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * u * 0.008, -u * 0.04);
    g.bezierCurveTo(s * u * 0.03, -u * 0.035, s * u * 0.03, -u * 0.015, s * u * 0.012, -u * 0.012);
    g.stroke();
  }
  // ---- off-shoulder pale pink collar
  const cg = g.createLinearGradient(0, -u * 0.14, 0, -u * 0.1);
  cg.addColorStop(0, '#fff3f8');
  cg.addColorStop(1, '#ffc9de');
  g.fillStyle = cg;
  g.beginPath();
  g.moveTo(-u * 0.095, -u * 0.125);
  g.quadraticCurveTo(-u * 0.05, -u * 0.14, 0, -u * 0.115);
  g.quadraticCurveTo(u * 0.05, -u * 0.14, u * 0.095, -u * 0.125);
  g.quadraticCurveTo(u * 0.1, -u * 0.1, u * 0.07, -u * 0.095);
  g.quadraticCurveTo(u * 0.03, -u * 0.105, 0, -u * 0.09);
  g.quadraticCurveTo(-u * 0.03, -u * 0.105, -u * 0.07, -u * 0.095);
  g.quadraticCurveTo(-u * 0.1, -u * 0.1, -u * 0.095, -u * 0.125);
  g.fill();
  g.strokeStyle = 'rgba(230,140,180,0.6)';
  g.lineWidth = Math.max(0.5, u * 0.003);
  g.stroke();
}

/** the free (non-wand) arm, reaching back with an open hand and a sheer flared sleeve */
function backArm(g: CanvasRenderingContext2D, u: number) {
  g.strokeStyle = PIP.skin;
  g.lineCap = 'round';
  g.lineWidth = u * 0.026;
  g.beginPath();
  g.moveTo(-u * 0.07, -u * 0.11);
  g.quadraticCurveTo(-u * 0.13, -u * 0.07, -u * 0.18, -u * 0.05);
  g.stroke();
  // hand
  g.fillStyle = PIP.skin;
  g.beginPath();
  g.ellipse(-u * 0.195, -u * 0.048, u * 0.018, u * 0.011, -0.3, 0, TAU);
  g.fill();
  // sheer sleeve
  g.fillStyle = 'rgba(255,220,235,0.55)';
  g.beginPath();
  g.moveTo(-u * 0.07, -u * 0.125);
  g.quadraticCurveTo(-u * 0.12, -u * 0.1, -u * 0.165, -u * 0.085);
  g.lineTo(-u * 0.175, -u * 0.03);
  g.quadraticCurveTo(-u * 0.12, -u * 0.04, -u * 0.075, -u * 0.09);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = Math.max(0.5, u * 0.003);
  g.stroke();
}

/** Pip's static body (everything except wings, face features, legs, wand arm). */
export function pipBodySprite(px: number) {
  const size = Math.max(24, Math.round(px / 4) * 4);
  return cachedSprite(`pip2-body:${size}`, size, (g, s) => {
    g.translate(s / 2, s / 2);
    const u = s;
    hairBack(g, u);
    backArm(g, u);
    // neck and shoulders
    g.fillStyle = PIP.skin;
    g.beginPath();
    g.moveTo(-u * 0.016, -u * 0.17);
    g.lineTo(u * 0.016, -u * 0.17);
    g.lineTo(u * 0.02, -u * 0.125);
    g.quadraticCurveTo(u * 0.06, -u * 0.13, u * 0.085, -u * 0.12);
    g.lineTo(-u * 0.085, -u * 0.12);
    g.quadraticCurveTo(-u * 0.06, -u * 0.13, -u * 0.02, -u * 0.125);
    g.closePath();
    g.fill();
    dress(g, u);
    headFront(g, u);
  });
}

/** one iridescent wing; root at the bottom-left corner */
export function pipWingSprite(px: number) {
  const size = Math.max(16, Math.round(px / 4) * 4);
  return cachedSprite(`pip2-wing:${size}`, size, (g, s) => {
    g.translate(s * 0.06, s * 0.94);
    const path = new Path2D();
    path.moveTo(0, 0);
    path.bezierCurveTo(s * 0.02, -s * 0.5, s * 0.45, -s * 0.98, s * 0.78, -s * 0.9);
    path.bezierCurveTo(s * 0.98, -s * 0.82, s * 0.82, -s * 0.42, 0, 0);
    // pearly base
    const gr = g.createLinearGradient(0, 0, s * 0.8, -s * 0.85);
    gr.addColorStop(0, 'rgba(255,200,235,0.6)');
    gr.addColorStop(0.3, 'rgba(255,236,190,0.45)');
    gr.addColorStop(0.55, 'rgba(225,245,255,0.34)');
    gr.addColorStop(0.8, 'rgba(190,215,255,0.42)');
    gr.addColorStop(1, 'rgba(245,200,255,0.55)');
    g.fillStyle = gr;
    g.fill(path);
    // iridescent sheen patches
    g.save();
    g.clip(path);
    for (const [x, y, r, c] of [
      [0.55, -0.7, 0.22, 'rgba(255,245,180,0.55)'],
      [0.35, -0.45, 0.18, 'rgba(190,240,235,0.35)'],
      [0.7, -0.82, 0.12, 'rgba(255,170,230,0.5)'],
      [0.2, -0.25, 0.14, 'rgba(180,200,255,0.4)'],
    ] as const) {
      const sg = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
      sg.addColorStop(0, c);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.fillRect(-s, -s * 2, s * 3, s * 3);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = Math.max(1, s * 0.012);
    g.stroke(path);
    // white branching veins
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = Math.max(0.6, s * 0.006);
    for (const [cx, cy, ex, ey] of [
      [s * 0.2, -s * 0.45, s * 0.72, -s * 0.9],
      [s * 0.3, -s * 0.35, s * 0.88, -s * 0.74],
      [s * 0.32, -s * 0.22, s * 0.75, -s * 0.45],
      [s * 0.1, -s * 0.4, s * 0.45, -s * 0.85],
    ]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
    }
    // cross veins (cells)
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      g.beginPath();
      g.moveTo(s * 0.1 * t + s * 0.35 * t, -s * 0.85 * t);
      g.quadraticCurveTo(s * 0.55 * t, -s * 0.55 * t, s * 0.75 * t, -s * 0.5 * t);
      g.stroke();
    }
  });
}

/** a soap bubble with a highlight, for her trail */
export function bubbleSprite() {
  return cachedSprite('pip2-bubble', 48, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, s * 0.3, c, c, s * 0.48);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.75, 'rgba(255,220,250,0.25)');
    gr.addColorStop(1, 'rgba(200,240,255,0.7)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(c, c, s * 0.46, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.ellipse(c - s * 0.16, c - s * 0.18, s * 0.08, s * 0.05, -0.6, 0, TAU);
    g.fill();
  });
}

// ------------------------------------------------------------------ live parts
export type PipMood = 'happy' | 'excited' | 'surprised' | 'laughing' | 'worried' | 'sly' | 'helpful' | 'sleepy';

/** Eyes, brows and mouth. lx/ly in −1..1 is where she looks. */
export function drawPipFace(g: CanvasRenderingContext2D, S: number, mood: PipMood, blink: boolean, laughing: boolean, lx: number, ly: number) {
  const hy = HEAD.y * S;
  const ex = S * 0.043;
  const ey = hy + S * 0.005;
  g.save();
  g.lineCap = 'round';
  // rosy cheeks
  g.fillStyle = 'rgba(255,120,150,0.33)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * S * 0.066, hy + S * 0.04, S * 0.022, S * 0.014, 0, 0, TAU);
    g.fill();
  }
  // brows (copper)
  g.strokeStyle = PIP.hairDark;
  g.lineWidth = Math.max(0.8, S * 0.007);
  for (const s of [-1, 1]) {
    const lift = mood === 'surprised' ? -0.012 : mood === 'worried' ? 0 : mood === 'sly' && s > 0 ? 0.006 : -0.004;
    g.beginPath();
    if (mood === 'worried') {
      g.moveTo(s * S * 0.062, ey - S * 0.042);
      g.lineTo(s * S * 0.024, ey - S * 0.05);
    } else {
      g.arc(s * ex, ey - S * 0.02 + S * lift, S * 0.026, Math.PI * 1.25, Math.PI * 1.75);
    }
    g.stroke();
  }
  for (const s of [-1, 1]) {
    const cx = s * ex;
    if (blink || laughing || mood === 'sleepy') {
      g.strokeStyle = PIP.lash;
      g.lineWidth = Math.max(1, S * 0.009);
      g.beginPath();
      if (laughing) g.arc(cx, ey + S * 0.008, S * 0.02, Math.PI * 1.1, Math.PI * 1.9);
      else g.arc(cx, ey - S * 0.004, S * 0.02, Math.PI * 0.1, Math.PI * 0.9);
      g.stroke();
      continue;
    }
    const big = mood === 'surprised' ? 1.2 : mood === 'excited' ? 1.08 : 1;
    const rw = S * 0.021 * big;
    const rh = S * 0.027 * big * (mood === 'sly' && s > 0 ? 0.6 : 1);
    // white of the eye
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(cx, ey, rw, rh, 0, 0, TAU);
    g.fill();
    // violet-blue iris following the look
    const ix = cx + lx * rw * 0.3;
    const iy = ey + ly * rh * 0.22 + rh * 0.08;
    const ir = rw * 0.78;
    const ig = g.createRadialGradient(ix, iy + ir * 0.3, ir * 0.1, ix, iy, ir);
    ig.addColorStop(0, PIP.irisLight);
    ig.addColorStop(0.65, PIP.iris);
    ig.addColorStop(1, '#2c2a7a');
    g.fillStyle = ig;
    g.save();
    g.beginPath();
    g.ellipse(cx, ey, rw, rh, 0, 0, TAU);
    g.clip();
    g.beginPath();
    g.ellipse(ix, iy, ir, ir * 1.12, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#1a1035';
    g.beginPath();
    g.arc(ix, iy, ir * 0.45, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ix - ir * 0.35, iy - ir * 0.42, ir * 0.34, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(ix + ir * 0.32, iy + ir * 0.35, ir * 0.14, 0, TAU);
    g.fill();
    g.restore();
    // upper lash line with a flick at the outer corner
    g.strokeStyle = PIP.lash;
    g.lineWidth = Math.max(1, S * 0.008);
    g.beginPath();
    g.ellipse(cx, ey, rw * 1.02, rh * 1.02, 0, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
    g.beginPath();
    g.moveTo(cx + s * rw * 0.95, ey - rh * 0.4);
    g.lineTo(cx + s * rw * 1.3, ey - rh * 0.75);
    g.stroke();
  }
  // tiny nose
  g.strokeStyle = 'rgba(200,120,100,0.6)';
  g.lineWidth = Math.max(0.6, S * 0.005);
  g.beginPath();
  g.arc(S * 0.003, hy + S * 0.035, S * 0.006, Math.PI * 0.1, Math.PI * 0.9);
  g.stroke();
  // mouth
  const my = hy + S * 0.058;
  g.lineWidth = Math.max(0.8, S * 0.007);
  g.strokeStyle = '#9b2f52';
  if (mood === 'surprised') {
    g.fillStyle = '#9b2f52';
    g.beginPath();
    g.ellipse(0, my + S * 0.006, S * 0.011, S * 0.015, 0, 0, TAU);
    g.fill();
  } else if (mood === 'worried' || mood === 'sleepy') {
    g.beginPath();
    g.arc(0, my + S * 0.018, S * 0.014, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  } else if (mood === 'sly') {
    g.beginPath();
    g.moveTo(-S * 0.018, my);
    g.quadraticCurveTo(S * 0.008, my + S * 0.014, S * 0.026, my - S * 0.01);
    g.stroke();
  } else {
    // the big open grin from the reference: dark mouth, a row of teeth, a pink tongue
    const w = laughing || mood === 'excited' ? S * 0.03 : S * 0.024;
    const d = laughing || mood === 'excited' ? S * 0.034 : S * 0.024;
    g.save();
    g.beginPath();
    g.moveTo(-w, my - S * 0.004);
    g.quadraticCurveTo(0, my + d * 1.7, w, my - S * 0.004);
    g.quadraticCurveTo(0, my + S * 0.004, -w, my - S * 0.004);
    g.closePath();
    g.fillStyle = '#7a1f3a';
    g.fill();
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(-w, my - S * 0.004, w * 2, d * 0.32);
    g.fillStyle = '#ef7a93';
    g.beginPath();
    g.ellipse(0, my + d * 0.9, w * 0.55, d * 0.35, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  g.restore();
}

/** Legs with gold lace-up ballet slippers. */
export function drawPipLegs(g: CanvasRenderingContext2D, S: number, now: number, sit: number) {
  g.save();
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    const swing = Math.sin(now * (sit > 0.5 ? 3 : 5) + side) * 0.12;
    const hip = { x: side * S * 0.035, y: S * 0.18 };
    // flying pose from the reference: one knee bent back, one leg down
    const bend = side > 0 ? 0.06 : -0.02;
    const knee = { x: hip.x + side * S * 0.01 + sit * S * 0.08 - bend * S, y: hip.y + S * (0.085 - sit * 0.04) };
    const foot = { x: knee.x + swing * S * 0.22 + sit * S * 0.02 - bend * S * 0.5, y: knee.y + S * (0.075 + sit * 0.025) };
    g.strokeStyle = PIP.skin;
    g.lineWidth = Math.max(1.6, S * 0.03);
    g.beginPath();
    g.moveTo(hip.x, hip.y);
    g.quadraticCurveTo(knee.x, knee.y, foot.x, foot.y);
    g.stroke();
    // slipper
    g.fillStyle = PIP.gold;
    g.beginPath();
    g.ellipse(foot.x + S * 0.012, foot.y + S * 0.004, S * 0.024, S * 0.014, 0.35, 0, TAU);
    g.fill();
    // criss-cross laces up the ankle
    g.strokeStyle = PIP.goldDark;
    g.lineWidth = Math.max(0.5, S * 0.004);
    for (let i = 0; i < 2; i++) {
      const yy = foot.y - S * (0.012 + i * 0.014);
      g.beginPath();
      g.moveTo(foot.x - S * 0.012, yy);
      g.lineTo(foot.x + S * 0.012, yy - S * 0.01);
      g.moveTo(foot.x + S * 0.012, yy);
      g.lineTo(foot.x - S * 0.012, yy - S * 0.01);
      g.stroke();
    }
  }
  g.restore();
}

/** a crystal star-flower: six pale petals around a glowing gold heart */
export function starFlowerSprite() {
  return cachedSprite('pip2-starflower', 64, (g, s) => {
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * TAU);
      const gr = g.createLinearGradient(0, 0, 0, -s * 0.42);
      gr.addColorStop(0, 'rgba(255,230,245,0.95)');
      gr.addColorStop(0.6, 'rgba(255,190,225,0.85)');
      gr.addColorStop(1, 'rgba(235,240,255,0.9)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(s * 0.07, -s * 0.2);
      g.lineTo(0, -s * 0.44);
      g.lineTo(-s * 0.07, -s * 0.2);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -s * 0.4);
      g.stroke();
      g.restore();
    }
    const cg = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.12);
    cg.addColorStop(0, '#fffbe0');
    cg.addColorStop(1, PIP.gold);
    g.fillStyle = cg;
    g.beginPath();
    g.arc(0, 0, s * 0.1, 0, TAU);
    g.fill();
  });
}

/**
 * The wand arm: sheer sleeve, hand and the twisted gold wand with the crystal
 * star-flower. Returns the tip position (in local units) for her sparkle trail.
 */
export function drawPipWandArm(g: CanvasRenderingContext2D, S: number, now: number, raised: boolean) {
  const sway = Math.sin(now * 3) * 0.04;
  const shoulder = { x: S * 0.07, y: -S * 0.115 };
  const hand = raised ? { x: S * 0.17, y: -S * 0.3 } : { x: S * 0.17, y: -S * (0.12 + sway) };
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = PIP.skin;
  g.lineWidth = Math.max(1.4, S * 0.026);
  g.beginPath();
  g.moveTo(shoulder.x, shoulder.y);
  g.quadraticCurveTo(S * 0.15, -S * 0.08 - (raised ? S * 0.08 : 0), hand.x, hand.y);
  g.stroke();
  // sheer flared sleeve over the upper arm
  g.fillStyle = 'rgba(255,220,235,0.55)';
  g.beginPath();
  g.moveTo(shoulder.x - S * 0.005, shoulder.y - S * 0.012);
  g.lineTo((shoulder.x + hand.x) / 2 + S * 0.02, (shoulder.y + hand.y) / 2 - S * 0.03);
  g.lineTo((shoulder.x + hand.x) / 2 + S * 0.035, (shoulder.y + hand.y) / 2 + S * 0.025);
  g.lineTo(shoulder.x + S * 0.005, shoulder.y + S * 0.02);
  g.closePath();
  g.fill();
  // the wand: two twisted gold strands
  const ang = raised ? -1.25 : -1.0 + Math.sin(now * 2.2) * 0.25;
  const L = S * 0.2;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const tip = { x: hand.x + dx * L, y: hand.y + dy * L };
  g.lineWidth = Math.max(0.8, S * 0.009);
  for (const ph of [0, Math.PI]) {
    g.strokeStyle = ph ? PIP.goldDark : PIP.gold;
    g.beginPath();
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const off = Math.sin(t * Math.PI * 5 + ph) * S * 0.007;
      const x = hand.x - dx * S * 0.03 + dx * (L + S * 0.03) * t - dy * off;
      const y = hand.y - dy * S * 0.03 + dy * (L + S * 0.03) * t + dx * off;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
  // hand over the wand
  g.fillStyle = PIP.skin;
  g.beginPath();
  g.arc(hand.x, hand.y, S * 0.016, 0, TAU);
  g.fill();
  // crystal star-flower
  const fs = S * (0.11 + 0.01 * Math.sin(now * 6));
  g.save();
  g.translate(tip.x, tip.y);
  g.rotate(now * 0.8);
  g.drawImage(starFlowerSprite(), -fs / 2, -fs / 2, fs, fs);
  g.restore();
  g.restore();
  return tip;
}

export interface PipPose {
  now: number;
  /** wing-beat phase */
  flap: number;
  /** 0 flying … 1 perched */
  sitting: number;
  mood: PipMood;
  blink: boolean;
  laughing: boolean;
  /** where she looks, −1..1 */
  lx: number;
  ly: number;
  /** wand raised (celebrating, poking) */
  raised: boolean;
}

function drawPipWings(g: CanvasRenderingContext2D, S: number, dpr: number, flap: number, sitting: number) {
  const ws = pipWingSprite(Math.round(S * 0.6 * dpr));
  const sz = S * 0.6;
  const open = 0.45 + 0.55 * Math.abs(Math.cos(flap)); // foreshortening of the beat
  for (const side of [1, -1]) {
    for (const lower of [false, true]) {
      g.save();
      g.translate(side * S * 0.025, -S * 0.1);
      g.scale(side, 1);
      const base = lower ? 1.15 : -0.3;
      g.rotate(base + (lower ? 0.1 : -0.12) * Math.sin(flap) - sitting * (lower ? 0.2 : -0.35));
      g.scale(open * (1 - sitting * 0.35) * (lower ? 0.62 : 1), lower ? 0.55 : 1);
      g.globalAlpha = lower ? 0.8 : 0.9;
      g.drawImage(ws, -sz * 0.06, -sz * 0.94, sz, sz);
      g.restore();
    }
  }
}

/** The whole fairy at the current origin, facing right, S tall. */
export function drawPip(g: CanvasRenderingContext2D, S: number, dpr: number, p: PipPose) {
  drawPipWings(g, S, dpr, p.flap, p.sitting);
  drawPipLegs(g, S, p.now, p.sitting);
  g.drawImage(pipBodySprite(Math.round(S * dpr)), -S / 2, -S / 2, S, S);
  drawPipFace(g, S, p.mood, p.blink, p.laughing, p.lx, p.ly);
  return drawPipWandArm(g, S, p.now, p.raised);
}
