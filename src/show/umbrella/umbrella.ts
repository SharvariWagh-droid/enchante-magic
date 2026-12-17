/**
 * A real umbrella, drawn in 3D each frame: eight fabric gores stretched
 * between curved ribs that hinge at the crown (closed: they hang folded along
 * the shaft; open: a taut dome with scalloped hems), lit from the upper left,
 * with a woven-fabric texture, a printed pattern, gold piping, metal rib tips,
 * a ferrule on top and a varnished wooden crook handle. Back gores show the
 * darker underside and its ribs. Returns the canopy's screen silhouette so the
 * rain can land on it.
 */
import { makeCanvas, seeded } from '../dragon/texture';

const TAU = Math.PI * 2;
const RIBS = 8;

export interface UmbrellaPattern {
  id: string;
  name: string;
  /** alternating gore colours */
  gores: string[];
  under: string;
  trim: string;
  rain: string;
  motif: 'stars' | 'roses' | 'glass' | 'aurora' | 'lace';
}

export const PATTERNS: UmbrellaPattern[] = [
  { id: 'midnight', name: 'Midnight Stars', gores: ['#18204f', '#222c66'], under: '#0c1030', trim: '#e7c46a', rain: '#9ad7ff', motif: 'stars' },
  { id: 'rose', name: 'Rose Garden', gores: ['#f4c3d2', '#efb2c5'], under: '#b77a8e', trim: '#d4a35a', rain: '#ffb3d1', motif: 'roses' },
  { id: 'glass', name: 'Stained Glass', gores: ['#8c1230', '#173f8f', '#1d6b45', '#5b2a8a'], under: '#1a0f22', trim: '#2a2026', rain: '#ffffff', motif: 'glass' },
  { id: 'aurora', name: 'Aurora', gores: ['#1b4b5a', '#23345e'], under: '#0d1c28', trim: '#bfe9ff', rain: '#7fffd4', motif: 'aurora' },
  { id: 'lace', name: 'Golden Lace', gores: ['#f3ead8', '#ece0c8'], under: '#a8987a', trim: '#c9965a', rain: '#f3c969', motif: 'lace' },
];

export interface UmbrellaPose {
  /** grip point (the palm), stage px */
  x: number;
  y: number;
  /** size unit: about the hand's size in px */
  U: number;
  /** 0 = folded, 1 = fully open */
  open: number;
  /** canopy spin about the shaft (rad) */
  spin: number;
  /** lean of the whole umbrella in the picture plane (rad, 0 = upright) */
  roll: number;
  pattern: UmbrellaPattern;
  time: number;
  alpha: number;
}

export interface Canopy {
  /** canopy top surface y at screen x (stage px), or null where there is no canopy */
  topAt(x: number): number | null;
  /** the rib tips (where runoff drips from) */
  tips: { x: number; y: number }[];
  left: number;
  right: number;
}

type V3 = [number, number, number];

let weave: HTMLCanvasElement | null = null;
function weavePattern(): HTMLCanvasElement {
  if (weave) return weave;
  const [c, g] = makeCanvas(32, 32);
  const img = g.createImageData(32, 32);
  const rnd = seeded(5);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      // a plain weave: alternating warp/weft, plus slub noise
      const warp = (x + (y >> 1)) % 2 === 0;
      const v = 128 + (warp ? 18 : -18) + (rnd() - 0.5) * 26;
      const o = (y * 32 + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  weave = c;
  return c;
}

const motifCache = new Map<string, HTMLCanvasElement>();
function motifSprite(kind: UmbrellaPattern['motif'], variant = 0): HTMLCanvasElement {
  const key = `${kind}${variant}`;
  const hit = motifCache.get(key);
  if (hit) return hit;
  const N = 64;
  const [c, g] = makeCanvas(N, N);
  g.translate(N / 2, N / 2);
  if (kind === 'stars') {
    g.fillStyle = variant ? '#fff3c8' : '#e7c46a';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 9 : 24;
      const a = (i / 10) * TAU - Math.PI / 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else if (kind === 'roses') {
    // a printed rose: layered petals, two leaves
    g.fillStyle = '#5e8f4e';
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.ellipse(sd * 16, 12, 12, 5, sd * 0.6, 0, TAU);
      g.fill();
    }
    for (let k = 0; k < 4; k++) {
      g.fillStyle = ['#b8324f', '#cf4766', '#e0607c', '#a8243f'][k];
      const r = 18 - k * 4;
      g.beginPath();
      g.arc((k % 2) * 2 - 1, -k, r, 0, TAU);
      g.fill();
    }
    g.strokeStyle = 'rgba(90,10,30,0.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, -2, 6, 0.3, 4.6);
    g.arc(1, -1, 11, 2.4, 6.0);
    g.stroke();
  } else if (kind === 'lace') {
    g.strokeStyle = '#c9965a';
    g.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * TAU);
      g.beginPath();
      g.ellipse(0, -13, 5, 11, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
    g.fillStyle = '#c9965a';
    g.beginPath();
    g.arc(0, 0, 4, 0, TAU);
    g.fill();
  }
  motifCache.set(key, c);
  return c;
}

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shadeCss(h: string, k: number, a = 1) {
  const [r, g, b] = hexRgb(h);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)));
  return `rgba(${f(r)},${f(g)},${f(b)},${a})`;
}

const LIGHT: V3 = (() => {
  const v: V3 = [-0.45, -0.8, 0.4];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

export function drawUmbrella(g: CanvasRenderingContext2D, p: UmbrellaPose): Canopy {
  const { U, open: o } = p;
  const shaftLen = U * 3.1;
  const ribLen = U * 2.7;
  // the view: we look at the umbrella from a little above its hem (we see its top)
  const tilt = -0.3;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const cr = Math.cos(p.roll);
  const sr = Math.sin(p.roll);
  // 3D: origin at the crown, X right, Y down, Z toward the viewer
  const crown2D = { x: p.x + sr * shaftLen, y: p.y - cr * shaftLen };
  const proj = (v: V3): [number, number, number] => {
    const y2 = v[1] * ct - v[2] * st;
    const z2 = v[1] * st + v[2] * ct;
    // lean in the picture plane
    const x3 = v[0] * cr - y2 * sr;
    const y3 = v[0] * sr + y2 * cr;
    return [crown2D.x + x3, crown2D.y + y3, z2];
  };
  // ribs hinge at the crown: closed they hang along the shaft; opening, they swing
  // out to nearly horizontal and bend down into a dome
  const th0 = 0.08 + (1.5 - 0.08) * o;
  const bend = Math.max(1e-3, 1.05 * o);
  const ribR = (s: number) => (ribLen * (Math.cos(th0 - bend * s) - Math.cos(th0))) / bend;
  const ribY = (s: number) => (ribLen * (Math.sin(th0) - Math.sin(th0 - bend * s))) / bend;
  const surf = (s: number, v: number, k: number): V3 => {
    const dth = TAU / RIBS;
    const th = p.spin + (k + v) * dth;
    const sag = Math.sin(Math.PI * v);
    // between the ribs the fabric runs on a chord (taut when open, folded in when closed)
    const chord = 1 - (1 - Math.cos(dth / 2)) * sag * o - (1 - o) * 0.55 * sag;
    // the hem scallops up between the rib tips
    const sa = s * (1 - 0.07 * sag * o * s * s);
    const rr = ribR(sa) * chord;
    return [rr * Math.cos(th), ribY(sa), rr * Math.sin(th)];
  };
  const NS = 7;
  const NV = 6;

  type Gore = { k: number; pts: [number, number, number][]; depth: number; facing: number; lit: number; uv: (s: number, v: number) => [number, number, number] };
  const gores: Gore[] = [];
  for (let k = 0; k < RIBS; k++) {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= NS; i++) pts.push(proj(surf(i / NS, 0, k)));
    for (let j = 1; j <= NV; j++) pts.push(proj(surf(1, j / NV, k)));
    for (let i = NS - 1; i >= 0; i--) pts.push(proj(surf(i / NS, 1, k)));
    // outward normal at the gore's middle
    const a = surf(0.6, 0.5, k);
    const b = surf(0.7, 0.5, k);
    const c2 = surf(0.6, 0.6, k);
    const d1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const d2: V3 = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]];
    let n: V3 = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
    // outward = away from the shaft axis and up
    const out: V3 = [a[0], -0.4 * Math.abs(a[1]) - 1, a[2]];
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
    const nl = Math.hypot(...n) || 1;
    n = [n[0] / nl, n[1] / nl, n[2] / nl];
    // into view space for facing
    const nz = n[1] * st + n[2] * ct;
    const lit = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    gores.push({ k, pts, depth: proj(a)[2], facing: nz, lit, uv: (s, v) => proj(surf(s, v, k)) });
  }
  gores.sort((a, b) => a.depth - b.depth);

  g.save();
  g.globalAlpha = p.alpha;
  const back = gores.filter((gr) => gr.facing <= 0.02);
  const front = gores.filter((gr) => gr.facing > 0.02);
  for (const gr of back) drawGore(g, gr, p, false, U);
  // the shaft, from the handle to the crown
  drawShaft(g, p, crown2D, U);
  for (const gr of front) drawGore(g, gr, p, true, U);
  // rib tips (small metal caps) and the ferrule
  const tips: { x: number; y: number }[] = [];
  for (let k = 0; k < RIBS; k++) {
    const t = proj(surf(1, 0, k));
    tips.push({ x: t[0], y: t[1] });
    if (t[2] > -U * 0.3 || o < 0.5) {
      g.fillStyle = '#d8d2c4';
      g.beginPath();
      g.arc(t[0], t[1], U * 0.035, 0, TAU);
      g.fill();
    }
  }
  drawFerrule(g, crown2D, p, U);
  g.restore();

  // the silhouette for the rain: sample the canopy's upper outline
  const xs: number[] = [];
  const ys: number[] = [];
  const all = gores.flatMap((gr) => gr.pts);
  let left = Infinity;
  let right = -Infinity;
  for (const q of all) {
    left = Math.min(left, q[0]);
    right = Math.max(right, q[0]);
  }
  const BINS = 24;
  for (let i = 0; i <= BINS; i++) {
    xs.push(left + ((right - left) * i) / BINS);
    ys.push(Infinity);
  }
  for (const gr of gores) {
    for (let i = 0; i < gr.pts.length; i++) {
      const q = gr.pts[i];
      const bi = Math.round(((q[0] - left) / Math.max(1, right - left)) * BINS);
      if (bi >= 0 && bi <= BINS) ys[bi] = Math.min(ys[bi], q[1]);
    }
  }
  for (let i = 0; i <= BINS; i++) if (!isFinite(ys[i])) ys[i] = ys[Math.max(0, i - 1)];
  return {
    left,
    right,
    tips,
    topAt(x: number) {
      if (o < 0.5 || x < left || x > right) return null;
      const f = ((x - left) / Math.max(1, right - left)) * BINS;
      const i = Math.min(BINS - 1, Math.floor(f));
      const t = f - i;
      return ys[i] * (1 - t) + ys[i + 1] * t;
    },
  };
}

function drawGore(g: CanvasRenderingContext2D, gr: { k: number; pts: [number, number, number][]; lit: number; uv: (s: number, v: number) => [number, number, number] }, p: UmbrellaPose, outside: boolean, U: number) {
  const pat = p.pattern;
  const path = new Path2D();
  path.moveTo(gr.pts[0][0], gr.pts[0][1]);
  for (let i = 1; i < gr.pts.length; i++) path.lineTo(gr.pts[i][0], gr.pts[i][1]);
  path.closePath();
  const crown = gr.uv(0, 0.5);
  const hem = gr.uv(1, 0.5);
  let base = pat.gores[gr.k % pat.gores.length];
  if (pat.motif === 'aurora') {
    // an iridescent silk: each gore's hue drifts with its angle and time
    const h = (gr.k * 40 + p.time * 20) % 360;
    base = `hsl(${h},55%,34%)`;
  }
  const lg = g.createLinearGradient(crown[0], crown[1], hem[0], hem[1]);
  if (outside) {
    const k = 0.62 + 0.62 * gr.lit;
    if (base.startsWith('#')) {
      lg.addColorStop(0, shadeCss(base, k * 1.08));
      lg.addColorStop(0.7, shadeCss(base, k));
      lg.addColorStop(1, shadeCss(base, k * 0.8));
    } else {
      lg.addColorStop(0, base);
      lg.addColorStop(1, base);
    }
  } else {
    // the underside, in the canopy's own shade
    lg.addColorStop(0, shadeCss(pat.under, 0.55));
    lg.addColorStop(1, shadeCss(pat.under, 0.9));
  }
  g.fillStyle = lg;
  g.fill(path);
  g.save();
  g.clip(path);
  if (outside) {
    if (pat.motif === 'aurora') {
      // a sheen band sliding round the silk
      const sh = g.createLinearGradient(crown[0] - U, crown[1], hem[0] + U, hem[1]);
      const ph = (Math.sin(p.time * 0.8 + gr.k) + 1) / 2;
      sh.addColorStop(Math.max(0, ph - 0.25), 'rgba(120,255,220,0)');
      sh.addColorStop(ph, 'rgba(150,255,230,0.35)');
      sh.addColorStop(Math.min(1, ph + 0.25), 'rgba(200,160,255,0)');
      g.fillStyle = sh;
      g.fill(path);
    } else if (pat.motif === 'glass') {
      // translucent glass panels glowing from within, with lead lines
      const gg = g.createRadialGradient(...gr.uv(0.6, 0.5).slice(0, 2) as [number, number], 1, ...gr.uv(0.6, 0.5).slice(0, 2) as [number, number], U * 1.2);
      gg.addColorStop(0, 'rgba(255,255,255,0.35)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gg;
      g.fill(path);
      g.strokeStyle = 'rgba(20,14,18,0.9)';
      g.lineWidth = Math.max(1, U * 0.025);
      for (const s of [0.35, 0.62, 0.85]) {
        g.beginPath();
        for (let j = 0; j <= 6; j++) {
          const q = gr.uv(s, j / 6);
          if (j === 0) g.moveTo(q[0], q[1]);
          else g.lineTo(q[0], q[1]);
        }
        g.stroke();
      }
      const a = gr.uv(0.35, 0.5);
      const b = gr.uv(1, 0.5);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    } else {
      // printed motifs placed on the fabric (they foreshorten with it)
      const spots: [number, number, number][] =
        pat.motif === 'lace'
          ? [[0.45, 0.5, 0.2], [0.72, 0.28, 0.16], [0.72, 0.72, 0.16], [0.9, 0.5, 0.14]]
          : pat.motif === 'roses'
            ? [[0.5, 0.5, 0.3], [0.82, 0.28, 0.22], [0.82, 0.74, 0.22]]
            : [[0.42, 0.45, 0.1], [0.6, 0.7, 0.13], [0.7, 0.3, 0.09], [0.86, 0.55, 0.12], [0.55, 0.22, 0.07], [0.92, 0.2, 0.07]];
      for (const [s, v, sz] of spots) {
        const q = gr.uv(s, v);
        const q2 = gr.uv(s, Math.min(1, v + 0.1));
        const q3 = gr.uv(Math.min(1, s + 0.1), v);
        // the local frame of the fabric (an affine patch)
        const ax = (q2[0] - q[0]) * 10;
        const ay = (q2[1] - q[1]) * 10;
        const bx = (q3[0] - q[0]) * 10;
        const by = (q3[1] - q[1]) * 10;
        const m = motifSprite(pat.motif, (gr.k + Math.round(s * 10)) % 2);
        g.save();
        g.globalAlpha = p.alpha * (pat.motif === 'stars' ? 0.95 : 0.85);
        g.setTransform(g.getTransform().multiply(new DOMMatrix([ax * sz / 64, ay * sz / 64, bx * sz / 64, by * sz / 64, q[0], q[1]])));
        g.drawImage(m, -32, -32);
        g.restore();
      }
    }
    // woven fabric texture
    const pt = g.createPattern(weavePattern(), 'repeat');
    if (pt) {
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = p.alpha * 0.55;
      pt.setTransform(new DOMMatrix().scale(Math.max(0.3, U / 160)));
      g.fillStyle = pt;
      g.fill(path);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = p.alpha;
    }
    // the taut fabric's highlight near the crown, and a crease shadow at each rib
    const hi = gr.uv(0.35, 0.5);
    const hg = g.createRadialGradient(hi[0], hi[1], 0, hi[0], hi[1], U * 1.1);
    hg.addColorStop(0, `rgba(255,255,255,${0.22 * gr.lit})`);
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hg;
    g.fill(path);
  }
  g.restore();
  // ribs: darker seams (outside) or the metal ribs themselves (underside)
  g.lineCap = 'round';
  for (const v of [0, 1]) {
    g.beginPath();
    for (let i = 0; i <= 7; i++) {
      const q = gr.uv(i / 7, v);
      if (i === 0) g.moveTo(q[0], q[1]);
      else g.lineTo(q[0], q[1]);
    }
    g.strokeStyle = outside ? 'rgba(0,0,0,0.28)' : '#6e6a66';
    g.lineWidth = Math.max(0.8, U * (outside ? 0.014 : 0.02));
    g.stroke();
  }
  // the hem piping
  g.beginPath();
  for (let j = 0; j <= 6; j++) {
    const q = gr.uv(1, j / 6);
    if (j === 0) g.moveTo(q[0], q[1]);
    else g.lineTo(q[0], q[1]);
  }
  g.strokeStyle = shadeCss(pat.trim, outside ? 0.8 + 0.5 * gr.lit : 0.6);
  g.lineWidth = Math.max(1, U * 0.03);
  g.stroke();
}

function drawShaft(g: CanvasRenderingContext2D, p: UmbrellaPose, crown: { x: number; y: number }, U: number) {
  const { x, y } = p;
  const w = Math.max(1.5, U * 0.045);
  g.save();
  g.lineCap = 'round';
  // the metal shaft: a cylinder (dark edge, bright stripe)
  const dx = crown.x - x;
  const dy = crown.y - y;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const sg = g.createLinearGradient(x - nx * w, y - ny * w, x + nx * w, y + ny * w);
  sg.addColorStop(0, '#3a3836');
  sg.addColorStop(0.35, '#d9d5cc');
  sg.addColorStop(0.6, '#8a857c');
  sg.addColorStop(1, '#2c2a28');
  g.strokeStyle = sg;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y + U * 0.2);
  g.lineTo(crown.x, crown.y);
  g.stroke();
  // the runner (where the stretchers meet), lower when closed
  const rt = 0.55 + 0.25 * p.open;
  g.fillStyle = '#b9b3a8';
  g.beginPath();
  g.ellipse(x + dx * rt, y + dy * rt, w * 1.3, w * 2.2, Math.atan2(dy, dx) + Math.PI / 2, 0, TAU);
  g.fill();
  // the varnished wooden crook handle below the grip
  const ux = dx / L;
  const uy = dy / L;
  const hx = x - ux * U * 0.35;
  const hy = y - uy * U * 0.35;
  const hg = g.createLinearGradient(hx - U * 0.3, hy, hx + U * 0.3, hy);
  hg.addColorStop(0, '#3b1d0c');
  hg.addColorStop(0.4, '#9a5a2a');
  hg.addColorStop(0.55, '#d8a06a');
  hg.addColorStop(1, '#4a250f');
  g.strokeStyle = hg;
  g.lineWidth = U * 0.13;
  g.beginPath();
  g.moveTo(x + ux * U * 0.15, y + uy * U * 0.15);
  g.lineTo(hx, hy);
  // the crook
  const a0 = Math.atan2(uy, ux) + Math.PI;
  const cx = hx + nx * U * 0.22;
  const cy = hy + ny * U * 0.22;
  g.arc(cx, cy, U * 0.22, a0 - Math.PI / 2 + Math.PI, a0 + Math.PI / 2 + Math.PI, true);
  g.stroke();
  // a gold collar where the wood meets the shaft
  g.fillStyle = '#d9b25a';
  g.beginPath();
  g.ellipse(x + ux * U * 0.15, y + uy * U * 0.15, U * 0.08, U * 0.04, Math.atan2(uy, ux) + Math.PI / 2, 0, TAU);
  g.fill();
  g.restore();
}

function drawFerrule(g: CanvasRenderingContext2D, crown: { x: number; y: number }, p: UmbrellaPose, U: number) {
  const ux = Math.sin(p.roll);
  const uy = -Math.cos(p.roll);
  const tx = crown.x + ux * U * 0.42;
  const ty = crown.y + uy * U * 0.42;
  g.save();
  g.lineCap = 'round';
  const fg = g.createLinearGradient(crown.x - U * 0.05, crown.y, crown.x + U * 0.05, crown.y);
  fg.addColorStop(0, '#6b5320');
  fg.addColorStop(0.45, '#f5dc8a');
  fg.addColorStop(1, '#7a5e22');
  g.strokeStyle = fg;
  g.lineWidth = U * 0.06;
  g.beginPath();
  g.moveTo(crown.x, crown.y);
  g.lineTo(tx, ty);
  g.stroke();
  g.fillStyle = '#f5dc8a';
  g.beginPath();
  g.arc(tx, ty, U * 0.045, 0, TAU);
  g.fill();
  // the top notch cap
  g.fillStyle = shadeCss(p.pattern.trim, 0.9);
  g.beginPath();
  g.ellipse(crown.x, crown.y, U * 0.12, U * 0.05, p.roll, 0, TAU);
  g.fill();
  g.restore();
}
