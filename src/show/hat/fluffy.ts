/**
 * The Never-Ending Hat's fluffy creatures, drawn as living puppets.
 *
 * Each creature is a set of separate parts (body, head, ears, legs, tail,
 * wings). Every part is painted once into a small cached sprite with soft fur:
 * a shaded fill, short strands inside, and a fluffy fringe of strands around
 * its edge. Each frame the parts are only placed and turned, so ears wiggle,
 * tails swish, legs run and wings flap at the cost of a dozen drawImage calls.
 * The face (big glossy eyes that blink and look about, a nose, a little mouth,
 * blushing cheeks) is drawn live on top.
 *
 * Coordinates: the feet are at (0, 0), up is −y, the creature faces +x, and
 * one unit is the creature's height on stage (the caller scales and flips).
 */
import type { FluffyId } from './animals';

type Pt = [number, number];

interface Coat {
  base: string;
  light: string;
  dark: string;
}

interface Sprite {
  c: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** sprite resolution, px per creature height */
const RES = 240;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// ------------------------------------------------------------ shapes
function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 56): Pt[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

/** a pointed ear (or a leaf-shaped one): base centred on (0,0), tip at (0, −h) */
function earShape(bw: number, h: number, bulge = 0.75, n = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n; // 0 left base → 0.5 tip → 1 right base
    const side = u < 0.5 ? -1 : 1;
    const k = u < 0.5 ? 1 - u * 2 : (u - 0.5) * 2; // 1 at the base, 0 at the tip
    const y = -h * (1 - k);
    const width = bw * Math.pow(k, bulge) * (1 + 0.25 * Math.sin(k * Math.PI));
    out.push([side * width, y]);
  }
  // a rounded base back under the head
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    out.push([Math.cos(a) * bw, Math.sin(a) * bw * 0.35]);
  }
  return out;
}

function smoothPath(g: CanvasRenderingContext2D, pts: Pt[]) {
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[n - 1], pts[0]);
  g.beginPath();
  g.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  g.closePath();
}

function bounds(pts: Pt[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

interface Layer {
  pts: Pt[];
  coat: Coat;
  /** strand length (creature units) */
  len?: number;
  /** strands' flow direction (radians, 0 = +x) */
  flow?: number;
  /** a plain, furless fill (a hoof, a nose, an inner ear) */
  plain?: boolean;
  /** inner strands per square unit */
  dens?: number;
}

/** paint one furry shape */
function paintFur(g: CanvasRenderingContext2D, L: Layer, r: () => number) {
  const { pts, coat } = L;
  const len = L.len ?? 0.03;
  const flow = L.flow ?? Math.PI * 0.6;
  const b = bounds(pts);
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  // a soft shaded fill, lit from the upper left
  const gr = g.createRadialGradient(b.x0 + w * 0.38, b.y0 + h * 0.3, 0, b.x0 + w * 0.45, b.y0 + h * 0.45, Math.max(w, h) * 0.8);
  gr.addColorStop(0, coat.light);
  gr.addColorStop(0.5, coat.base);
  gr.addColorStop(1, coat.dark);
  smoothPath(g, pts);
  g.fillStyle = gr;
  g.fill();
  if (L.plain) return;
  g.lineCap = 'round';
  // strands inside the shape
  g.save();
  smoothPath(g, pts);
  g.clip();
  const n = Math.round(w * h * (L.dens ?? 5200));
  g.lineWidth = 0.0055;
  const fx = Math.cos(flow);
  const fy = Math.sin(flow);
  for (let i = 0; i < n; i++) {
    const x = b.x0 + r() * w;
    const y = b.y0 + r() * h;
    const l = len * (0.45 + r() * 0.6);
    const tw = (r() - 0.5) * 0.7;
    const dx = fx * Math.cos(tw) - fy * Math.sin(tw);
    const dy = fx * Math.sin(tw) + fy * Math.cos(tw);
    const lightSide = (y - b.y0) / h < 0.55 && r() < 0.6;
    g.strokeStyle = lightSide ? coat.light : coat.dark;
    g.globalAlpha = 0.16 + r() * 0.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx * l, y + dy * l);
    g.stroke();
  }
  g.restore();
  // the fluffy fringe: strands that stick out of the edge
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p[0];
    cy += p[1];
  }
  cx /= pts.length;
  cy /= pts.length;
  const step = 0.0055;
  for (let pass = 0; pass < 2; pass++) {
    g.lineWidth = pass === 0 ? 0.009 : 0.005;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const bb = pts[(i + 1) % pts.length];
      const seg = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
      const m = Math.max(1, Math.round(seg / step));
      const tx = (bb[0] - a[0]) / (seg || 1);
      const ty = (bb[1] - a[1]) / (seg || 1);
      let nx = ty;
      let ny = -tx;
      if (nx * (a[0] - cx) + ny * (a[1] - cy) < 0) {
        nx = -nx;
        ny = -ny;
      }
      for (let j = 0; j < m; j++) {
        const u = j / m;
        const px = a[0] + (bb[0] - a[0]) * u;
        const py = a[1] + (bb[1] - a[1]) * u;
        const l = len * (pass === 0 ? 0.45 + r() * 0.65 : 0.3 + r() * 0.4);
        // the strand leans with the fur's flow
        const ox = nx * 0.75 + fx * 0.35 + (r() - 0.5) * 0.5;
        const oy = ny * 0.75 + fy * 0.35 + (r() - 0.5) * 0.5;
        const top = ny < -0.25;
        g.strokeStyle = pass === 1 && top ? coat.light : r() < 0.25 ? coat.dark : coat.base;
        g.globalAlpha = pass === 0 ? 0.95 : 0.75;
        g.beginPath();
        g.moveTo(px - nx * l * 0.5, py - ny * l * 0.5);
        g.quadraticCurveTo(px + ox * l * 0.4 + tx * l * 0.1, py + oy * l * 0.4 + ty * l * 0.1, px + ox * l, py + oy * l);
        g.stroke();
      }
    }
  }
  g.globalAlpha = 1;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w * RES));
  c.height = Math.max(2, Math.ceil(h * RES));
  return c;
}

/** paint layers (in part coordinates, the part's pivot at the origin) into a sprite */
function sprite(seed: number, layers: Layer[], extra?: (g: CanvasRenderingContext2D, r: () => number) => void): Sprite | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const L of layers) {
    const b = bounds(L.pts);
    const pad = (L.len ?? 0.03) * 1.3 + 0.01;
    x0 = Math.min(x0, b.x0 - pad);
    y0 = Math.min(y0, b.y0 - pad);
    x1 = Math.max(x1, b.x1 + pad);
    y1 = Math.max(y1, b.y1 + pad);
  }
  const w = x1 - x0;
  const h = y1 - y0;
  const c = makeCanvas(w, h);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  g.scale(RES, RES);
  g.translate(-x0, -y0);
  const r = rng(seed);
  for (const L of layers) paintFur(g, L, r);
  extra?.(g, r);
  return { c, x: x0, y: y0, w, h };
}

// ------------------------------------------------------------ the cast
interface Face {
  /** eye centres, in head radii from the head's centre */
  eyes: [Pt, Pt];
  eyeR: number;
  iris: string;
  nose: Pt | null;
  noseColor: string;
  blush: string;
  /** a little mark on the forehead (the moon-puff's star) */
  star?: boolean;
}

interface Species {
  id: FluffyId;
  /** body pivot (its centre) and the head's centre and radius */
  body: Pt;
  head: Pt;
  headR: number;
  /** hips: near front, far front, near back, far back (x, y), legs reach the ground */
  hips: Pt[];
  legW: number;
  ears: { at: [Pt, Pt]; rot: [number, number]; kind: 'pointy' | 'long' | 'leaf' | 'tuft' };
  tail: { at: Pt; kind: 'brush' | 'puff' | 'string' | 'flick' | 'none' };
  wings: Pt | null;
  face: Face;
  coat: Coat;
}

const C = {
  fox: { base: '#e8772f', light: '#ffb871', dark: '#a9451a' },
  foxCream: { base: '#fff1e2', light: '#ffffff', dark: '#e9d2bd' },
  sock: { base: '#3b2521', light: '#5d3d35', dark: '#1f1311' },
  bunny: { base: '#f2e5dc', light: '#ffffff', dark: '#cdb7ab' },
  pink: { base: '#ffb3c6', light: '#ffd6e1', dark: '#f08aa6' },
  kitten: { base: '#aab2c8', light: '#e4e8f2', dark: '#6d7590' },
  white: { base: '#f7f3f1', light: '#ffffff', dark: '#d6ccd0' },
  fawn: { base: '#b9692f', light: '#e39d5f', dark: '#7a3c16' },
  hoof: { base: '#3a2418', light: '#5a3a28', dark: '#1e120a' },
  puff: { base: '#c7b6ff', light: '#f5f0ff', dark: '#8a74d8' },
  puffBelly: { base: '#efe9ff', light: '#ffffff', dark: '#cbbff2' },
  wingkit: { base: '#fbf4ec', light: '#ffffff', dark: '#dac7b6' },
  feather: { base: '#e4d9ff', light: '#fbf8ff', dark: '#a892e6' },
} satisfies Record<string, Coat>;

const SPECIES: Record<FluffyId, Species> = {
  foxkit: {
    id: 'foxkit',
    body: [-0.08, -0.33],
    head: [0.24, -0.64],
    headR: 0.235,
    hips: [[0.12, -0.27], [0.05, -0.28], [-0.24, -0.27], [-0.3, -0.28]],
    legW: 0.055,
    ears: { at: [[0.13, -0.84], [0.33, -0.85]], rot: [-0.35, 0.3], kind: 'pointy' },
    tail: { at: [-0.34, -0.36], kind: 'brush' },
    wings: null,
    face: { eyes: [[-0.02, -0.06], [0.48, -0.08]], eyeR: 0.18, iris: '#6b3510', nose: [1.26, 0.26], noseColor: '#2a1712', blush: 'rgba(255,120,120,0.35)' },
    coat: C.fox,
  },
  bunny: {
    id: 'bunny',
    body: [-0.05, -0.3],
    head: [0.15, -0.6],
    headR: 0.23,
    hips: [[0.12, -0.12], [0.06, -0.12], [-0.12, -0.12], [-0.2, -0.12]],
    legW: 0.06,
    ears: { at: [[0.06, -0.8], [0.22, -0.81]], rot: [-0.25, 0.12], kind: 'long' },
    tail: { at: [-0.3, -0.26], kind: 'puff' },
    wings: null,
    face: { eyes: [[-0.08, -0.02], [0.48, -0.02]], eyeR: 0.2, iris: '#3a2030', nose: [0.68, 0.3], noseColor: '#f27a9b', blush: 'rgba(255,130,160,0.4)' },
    coat: C.bunny,
  },
  kitten: {
    id: 'kitten',
    body: [-0.08, -0.31],
    head: [0.22, -0.62],
    headR: 0.24,
    hips: [[0.1, -0.25], [0.04, -0.26], [-0.22, -0.25], [-0.28, -0.26]],
    legW: 0.05,
    ears: { at: [[0.07, -0.81], [0.34, -0.82]], rot: [-0.3, 0.28], kind: 'pointy' },
    tail: { at: [-0.32, -0.38], kind: 'string' },
    wings: null,
    face: { eyes: [[-0.1, -0.02], [0.48, -0.03]], eyeR: 0.21, iris: '#2f6f6a', nose: [0.62, 0.28], noseColor: '#f08aa0', blush: 'rgba(255,140,170,0.38)' },
    coat: C.kitten,
  },
  fawn: {
    id: 'fawn',
    body: [-0.08, -0.45],
    head: [0.26, -0.8],
    headR: 0.19,
    hips: [[0.1, -0.4], [0.04, -0.41], [-0.22, -0.4], [-0.28, -0.41]],
    legW: 0.04,
    ears: { at: [[0.14, -0.92], [0.36, -0.93]], rot: [-1.05, 0.95], kind: 'leaf' },
    tail: { at: [-0.32, -0.52], kind: 'flick' },
    wings: null,
    face: { eyes: [[-0.06, -0.06], [0.5, -0.07]], eyeR: 0.23, iris: '#3b1d0c', nose: [1.02, 0.34], noseColor: '#24140c', blush: 'rgba(255,130,120,0.3)' },
    coat: C.fawn,
  },
  moonpuff: {
    id: 'moonpuff',
    body: [0, -0.42],
    head: [0, -0.44],
    headR: 0.34,
    hips: [],
    legW: 0,
    ears: { at: [[-0.15, -0.74], [0.15, -0.74]], rot: [-0.5, 0.5], kind: 'tuft' },
    tail: { at: [0, 0], kind: 'none' },
    wings: [-0.26, -0.5],
    face: { eyes: [[-0.32, -0.02], [0.32, -0.02]], eyeR: 0.2, iris: '#4b2c8a', nose: null, noseColor: '#000', blush: 'rgba(255,150,200,0.45)', star: true },
    coat: C.puff,
  },
  wingkit: {
    id: 'wingkit',
    body: [-0.08, -0.31],
    head: [0.22, -0.62],
    headR: 0.24,
    hips: [[0.1, -0.25], [0.04, -0.26], [-0.22, -0.25], [-0.28, -0.26]],
    legW: 0.05,
    ears: { at: [[0.07, -0.81], [0.34, -0.82]], rot: [-0.3, 0.28], kind: 'pointy' },
    tail: { at: [-0.32, -0.38], kind: 'string' },
    wings: [-0.16, -0.46],
    face: { eyes: [[-0.1, -0.02], [0.48, -0.03]], eyeR: 0.21, iris: '#5a3d9a', nose: [0.62, 0.28], noseColor: '#f08aa0', blush: 'rgba(255,140,170,0.4)' },
    coat: C.wingkit,
  },
};

interface Parts {
  body: Sprite | null;
  head: Sprite | null;
  ear: Sprite | null;
  earFar: Sprite | null;
  leg: Sprite | null;
  legFar: Sprite | null;
  tail: Sprite | null;
  /** the beads of a long, thin tail */
  bead: Sprite | null;
  beadTip: Sprite | null;
  wing: Sprite | null;
}

const darker = (c: Coat): Coat => ({ base: c.dark, light: c.base, dark: c.dark });

function buildParts(sp: Species): Parts {
  const id = sp.id;
  const seed = id.length * 7919 + id.charCodeAt(0) * 131;
  const coat = sp.coat;
  const R = sp.headR;
  // ---- body (pivot at its centre)
  const bodyLayers: Layer[] = [];
  let bodyExtra: ((g: CanvasRenderingContext2D, r: () => number) => void) | undefined;
  if (id === 'moonpuff') {
    bodyLayers.push({ pts: ellipse(0, 0, 0.36, 0.34), coat, len: 0.06, flow: Math.PI / 2, dens: 3000 });
    bodyLayers.push({ pts: ellipse(0.02, 0.15, 0.2, 0.14), coat: C.puffBelly, len: 0.04, flow: Math.PI / 2, dens: 2500 });
  } else if (id === 'bunny') {
    bodyLayers.push({ pts: ellipse(0, 0, 0.26, 0.23, -0.15), coat, len: 0.04, flow: Math.PI * 0.75 });
    bodyLayers.push({ pts: ellipse(0.12, 0.06, 0.12, 0.15), coat: C.white, len: 0.03 });
    // the big back foot rests on the ground
    bodyLayers.push({ pts: ellipse(-0.06, 0.26, 0.15, 0.05), coat, len: 0.025 });
  } else {
    if (id === 'fawn') bodyLayers.push({ pts: ellipse(0.24, -0.17, 0.075, 0.17, 0.55), coat, len: 0.022, flow: Math.PI * 0.6 });
    const rx = id === 'fawn' ? 0.27 : 0.29;
    const ry = id === 'fawn' ? 0.15 : 0.18;
    bodyLayers.push({ pts: ellipse(0, 0, rx, ry, 0.04), coat, len: id === 'fawn' ? 0.022 : 0.035, flow: Math.PI * 0.92 });
    const chest = id === 'foxkit' ? C.foxCream : id === 'fawn' ? { base: '#d9a070', light: '#f3cfa4', dark: '#b4743f' } : C.white;
    // (the fox kit's cream bib sits high on its chest, under its chin, not low like a sock)
    const bib = id === 'foxkit' ? ellipse(rx * 0.7, -ry * 0.08, rx * 0.26, ry * 0.58, -0.55) : ellipse(rx * 0.62, ry * 0.25, rx * 0.32, ry * 0.7, -0.3);
    bodyLayers.push({ pts: bib, coat: chest, len: 0.032, flow: Math.PI / 2, dens: 3600 });
    if (id === 'fawn')
      bodyExtra = (g, r) => {
        // the fawn's white spots along its back
        g.fillStyle = '#fff6ea';
        for (let i = 0; i < 14; i++) {
          const u = i / 13;
          const x = -rx * 0.75 + u * rx * 1.35 + (r() - 0.5) * 0.02;
          const y = -ry * (0.45 - (i % 2) * 0.28) + (r() - 0.5) * 0.015;
          g.globalAlpha = 0.85;
          g.beginPath();
          g.ellipse(x, y, 0.016 + r() * 0.006, 0.011, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      };
    if (id === 'kitten')
      bodyExtra = (g) => {
        // soft tabby stripes
        g.strokeStyle = coat.dark;
        g.lineCap = 'round';
        g.globalAlpha = 0.45;
        g.lineWidth = 0.022;
        for (const x of [-0.18, -0.08, 0.02]) {
          g.beginPath();
          g.moveTo(x - 0.02, -ry * 0.95);
          g.quadraticCurveTo(x + 0.03, -ry * 0.4, x, -ry * 0.05);
          g.stroke();
        }
        g.globalAlpha = 1;
      };
  }
  const body = sprite(seed + 1, bodyLayers, bodyExtra);
  // ---- head (pivot at its centre)
  const headLayers: Layer[] = [];
  let headExtra: ((g: CanvasRenderingContext2D, r: () => number) => void) | undefined;
  if (id !== 'moonpuff') {
    headLayers.push({ pts: ellipse(0, 0, R * 1.02, R * 0.94), coat, len: 0.03, flow: Math.PI * 0.55 });
    // fluffy cheeks
    headLayers.push({ pts: ellipse(R * 0.2, R * 0.42, R * 0.85, R * 0.45), coat: id === 'foxkit' ? C.foxCream : id === 'fawn' ? coat : id === 'bunny' ? C.white : C.white, len: 0.03, flow: Math.PI * 0.5, dens: 3600 });
    // the fox kit's pointed snout: russet above, cream beneath (a fox, not a kitten)
    if (id === 'foxkit') {
      headLayers.push({ pts: ellipse(R * 0.8, R * 0.2, R * 0.52, R * 0.26, 0.12), coat, len: 0.02, flow: 0, dens: 3200 });
      headLayers.push({ pts: ellipse(R * 0.86, R * 0.34, R * 0.44, R * 0.16, 0.16), coat: C.foxCream, len: 0.015, dens: 3000 });
    }
    if (id === 'fawn') headLayers.push({ pts: ellipse(R * 0.75, R * 0.3, R * 0.42, R * 0.26, 0.15), coat: { base: '#5a3420', light: '#8a5838', dark: '#3a2010' }, len: 0.015, dens: 3000 });
    if (id === 'kitten')
      headExtra = (g) => {
        g.strokeStyle = coat.dark;
        g.lineCap = 'round';
        g.globalAlpha = 0.5;
        g.lineWidth = 0.016;
        for (const x of [-0.04, 0.03, 0.1]) {
          g.beginPath();
          g.moveTo(x + R * 0.1, -R * 0.9);
          g.lineTo(x + R * 0.12, -R * 0.55);
          g.stroke();
        }
        g.globalAlpha = 1;
      };
  }
  const head = headLayers.length ? sprite(seed + 2, headLayers, headExtra) : null;
  // ---- ears (pivot at the base)
  const inner = id === 'fawn' ? { base: '#f2c9b4', light: '#ffe6d8', dark: '#d79c84' } : C.pink;
  let earPts: Pt[];
  let innerPts: Pt[];
  if (sp.ears.kind === 'long') {
    earPts = earShape(0.06, 0.34, 0.35);
    innerPts = earShape(0.03, 0.27, 0.35).map(([x, y]) => [x, y - 0.02] as Pt);
  } else if (sp.ears.kind === 'leaf') {
    earPts = earShape(0.055, 0.2, 0.4);
    innerPts = earShape(0.03, 0.15, 0.4).map(([x, y]) => [x, y - 0.015] as Pt);
  } else if (sp.ears.kind === 'tuft') {
    earPts = earShape(0.06, 0.1, 0.6);
    innerPts = [];
  } else {
    earPts = earShape(0.075, 0.16, 0.8);
    innerPts = earShape(0.04, 0.1, 0.8).map(([x, y]) => [x, y - 0.012] as Pt);
  }
  const earCoat = coat;
  const earExtra =
    id === 'foxkit'
      ? (g: CanvasRenderingContext2D) => {
          // dark ear tips
          g.save();
          smoothPath(g, earPts);
          g.clip();
          g.fillStyle = '#3b2521';
          g.fillRect(-0.1, -0.2, 0.2, 0.07);
          g.restore();
        }
      : undefined;
  const earLayers: Layer[] = [{ pts: earPts, coat: earCoat, len: sp.ears.kind === 'tuft' ? 0.04 : 0.016 }];
  if (innerPts.length) earLayers.push({ pts: innerPts, coat: inner, len: 0.012, dens: 2600 });
  const ear = sprite(seed + 3, earLayers, earExtra);
  const earFarLayers = earLayers.map((L) => ({ ...L, coat: L.coat === earCoat ? darker(earCoat) : L.coat }));
  const earFar = sprite(seed + 4, earFarLayers, earExtra);
  // ---- legs (pivot at the hip, they reach down to the ground)
  let leg: Sprite | null = null;
  let legFar: Sprite | null = null;
  if (sp.hips.length) {
    const L = -sp.hips[0][1];
    const lw = sp.legW;
    const legPts = ellipse(0, L / 2, lw, L / 2 + lw * 0.25);
    const foot: Layer | null =
      id === 'foxkit'
        ? { pts: ellipse(0, L - lw * 0.7, lw * 1.02, L * 0.3), coat: C.sock, len: 0.014 }
        : id === 'fawn'
          ? { pts: ellipse(0, L - lw * 0.5, lw * 0.8, lw * 0.75), coat: C.hoof, plain: true }
          : id === 'bunny'
            ? { pts: ellipse(0.015, L - lw * 0.4, lw * 1.2, lw * 0.65), coat: C.white, len: 0.014 }
            : { pts: ellipse(0.01, L - lw * 0.45, lw * 1.05, lw * 0.6), coat: C.white, len: 0.014 };
    const legCoat = coat;
    leg = sprite(seed + 5, [{ pts: legPts, coat: legCoat, len: id === 'fawn' ? 0.01 : 0.018, flow: Math.PI / 2 }, foot]);
    legFar = sprite(seed + 6, [{ pts: legPts, coat: darker(legCoat), len: id === 'fawn' ? 0.01 : 0.018, flow: Math.PI / 2 }, { ...foot, coat: foot.coat === C.white ? darker(C.white) : foot.coat }]);
  }
  // ---- tail (pivot at its root, it points back along −x)
  let tail: Sprite | null = null;
  let bead: Sprite | null = null;
  let beadTip: Sprite | null = null;
  if (sp.tail.kind === 'brush')
    tail = sprite(seed + 7, [
      { pts: ellipse(-0.2, -0.04, 0.22, 0.085, -0.25), coat, len: 0.04, flow: Math.PI },
      { pts: ellipse(-0.37, -0.09, 0.075, 0.06, -0.25), coat: C.foxCream, len: 0.035, flow: Math.PI },
    ]);
  else if (sp.tail.kind === 'puff') tail = sprite(seed + 7, [{ pts: ellipse(-0.02, 0, 0.065, 0.06), coat: C.white, len: 0.035 }]);
  else if (sp.tail.kind === 'flick')
    tail = sprite(seed + 7, [
      { pts: ellipse(-0.04, -0.02, 0.05, 0.03, -0.5), coat, len: 0.015 },
      { pts: ellipse(-0.04, 0.0, 0.035, 0.018, -0.5), coat: { base: '#fff6ea', light: '#ffffff', dark: '#e8d6c0' }, len: 0.012 },
    ]);
  else if (sp.tail.kind === 'string') {
    bead = sprite(seed + 8, [{ pts: ellipse(0, 0, 0.042, 0.04), coat, len: 0.02 }]);
    beadTip = sprite(seed + 9, [{ pts: ellipse(0, 0, 0.04, 0.038), coat: id === 'kitten' ? darker(coat) : C.pink, len: 0.022 }]);
  }
  // ---- wings (pivot at the root, they spread up and back)
  let wing: Sprite | null = null;
  if (sp.wings) {
    const k = id === 'moonpuff' ? 1.05 : 1.45;
    const layers: Layer[] = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.55 - i * 0.2;
      const l = (0.2 - i * 0.022) * k;
      layers.push({ pts: ellipse(Math.cos(a) * l * 0.55, Math.sin(a) * l * 0.55, l * 0.55, 0.035 * k, a), coat: C.feather, len: 0.012 });
    }
    layers.push({ pts: ellipse(-0.03 * k, -0.06 * k, 0.07 * k, 0.05 * k, -0.6), coat: C.feather, len: 0.02 });
    wing = sprite(seed + 10, layers);
  }
  return { body, head, ear, earFar, leg, legFar, tail, bead, beadTip, wing };
}

const cache = new Map<FluffyId, Parts>();
function parts(id: FluffyId): Parts {
  let p = cache.get(id);
  if (!p) {
    p = buildParts(SPECIES[id]);
    cache.set(id, p);
  }
  return p;
}

/** paint the creatures' parts ahead of time, one per idle moment, so the first pop does not stutter */
export function preloadFluffies(ids: FluffyId[]) {
  if (typeof window === 'undefined') return;
  const todo = ids.filter((id) => !cache.has(id));
  const next = () => {
    const id = todo.shift();
    if (!id) return;
    parts(id);
    schedule(next);
  };
  const schedule = (f: () => void) => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(f, { timeout: 600 });
    else setTimeout(f, 30);
  };
  schedule(next);
}

// ------------------------------------------------------------ drawing
export interface FluffyPose {
  t: number;
  /** 0..1 walking or running */
  gait: number;
  /** 0..1 in the air (a leap): legs tuck, ears stream back */
  air: number;
  /** where it looks, −1..1 (already in its own facing) */
  lookX: number;
  lookY: number;
  joy: number;
  fear: number;
  /** 0..1 an ear wiggle right now */
  earWiggle: number;
  /** flying creatures flap all the time */
  flying: boolean;
  still: boolean;
  seed: number;
}

function place(g: CanvasRenderingContext2D, s: Sprite | null, x: number, y: number, rot = 0, sx = 1, sy = 1) {
  if (!s) return;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  g.drawImage(s.c, s.x, s.y, s.w, s.h);
  g.restore();
}

/** draw a fluffy creature; the caller has put its feet at the origin and scaled one unit to its height */
export function drawFluffy(g: CanvasRenderingContext2D, id: FluffyId, p: FluffyPose) {
  const sp = SPECIES[id];
  const P = parts(id);
  if (!P.body) return;
  const t = p.still ? 0 : p.t;
  const sin = Math.sin;
  const gait = p.still ? 0 : p.gait;
  const fearK = p.fear;
  // a little bounce in its step
  const stepT = t * (id === 'fawn' ? 8 : 11);
  const bob = -Math.abs(sin(stepT)) * 0.025 * gait - p.air * 0.02;
  const [bx, by0] = sp.body;
  const by = by0 + bob + (id === 'moonpuff' ? sin(t * 2.2) * 0.012 : 0);
  // ---- wing behind
  const flap = p.flying ? sin(t * (id === 'moonpuff' ? 9 : 12) + p.seed) : sin(t * 1.4 + p.seed) * 0.15;
  if (sp.wings && P.wing) place(g, P.wing, sp.wings[0] + 0.04, sp.wings[1] + bob - 0.01, -0.25 - flap * 0.55, 0.85, 0.85);
  // ---- tail
  const wag = sin(t * (2.4 + p.joy * 5) + p.seed) * (0.22 + p.joy * 0.25) * (1 - fearK * 0.7);
  const tuck = fearK * 0.8;
  if (sp.tail.kind === 'string' && P.bead) {
    // a long thin tail: a chain of fluffy beads along a swaying curve
    const [tx, ty] = sp.tail.at;
    let x = tx;
    let y = ty + bob;
    let a = Math.PI + 0.9 - tuck * 1.6;
    for (let i = 0; i < 8; i++) {
      const s = i === 7 ? P.beadTip : P.bead;
      place(g, s, x, y, 0, 1 - i * 0.03, 1 - i * 0.03);
      a += (0.18 + sin(t * 2.6 + p.seed - i * 0.5) * 0.22 + p.joy * 0.05) * (i > 1 ? 1 : 0.3);
      x += Math.cos(a) * 0.045;
      y += Math.sin(a) * 0.045;
    }
  } else if (P.tail) {
    // the fox's brush curls up behind it, the fawn's little tail flicks up
    const base = sp.tail.kind === 'brush' ? 0.5 : sp.tail.kind === 'flick' ? 0.9 : 0;
    const flick = sp.tail.kind === 'flick' ? Math.max(0, sin(t * 7 + p.seed)) * 0.5 : 0;
    place(g, P.tail, sp.tail.at[0], sp.tail.at[1] + bob, base + wag + flick - tuck);
  }
  // ---- legs: the far pair first, then the body, then the near pair
  const legRot = (i: number) => {
    if (p.air > 0.05) return (i < 2 ? -0.7 : 0.8) * p.air;
    const ph = i === 0 || i === 3 ? 0 : Math.PI;
    return sin(stepT + ph) * 0.55 * gait;
  };
  const hip = (i: number) => {
    const h = sp.hips[i];
    return [h[0], h[1] + bob] as const;
  };
  if (P.legFar) {
    for (const i of [1, 3]) {
      const [x, y] = hip(i);
      place(g, P.legFar, x, y, legRot(i));
    }
  }
  place(g, P.body, bx, by, id === 'moonpuff' ? sin(t * 1.3) * 0.04 : 0);
  if (P.leg) {
    for (const i of [0, 2]) {
      const [x, y] = hip(i);
      place(g, P.leg, x, y, legRot(i));
    }
  }
  // ---- head: ears behind it, then the head, then the face
  const nod = sin(t * 2.1 + p.seed) * 0.03 + p.lookY * 0.12;
  const turn = p.lookX * 0.03;
  const hx = sp.head[0] + turn;
  const hy = sp.head[1] + bob * 1.2 + sin(t * 2.6 + p.seed) * 0.006;
  const neck: Pt = id === 'moonpuff' ? [hx, hy] : [hx - 0.08, hy + sp.headR * 0.8];
  g.save();
  g.translate(neck[0], neck[1]);
  g.rotate(nod);
  g.translate(hx - neck[0], hy - neck[1]);
  // ears: a twitch now and then, a wiggle when happy, flat back when afraid, streaming in a leap
  for (const e of [0, 1]) {
    const [ex, ey] = sp.ears.at[e];
    const twitchPh = (t * 0.23 + p.seed * 0.37 + e * 0.5) % 1;
    const twitch = twitchPh < 0.05 ? sin((twitchPh / 0.05) * Math.PI) * 0.3 : 0;
    const wig = sin(t * 26 + e * 1.7) * 0.28 * p.earWiggle;
    const back = -(fearK * 0.9 + p.air * 0.5) * (sp.ears.kind === 'long' ? 1.2 : 0.6);
    const droop = sp.ears.kind === 'long' ? sin(t * 1.6 + e) * 0.06 : 0;
    const rot = sp.ears.rot[e] + twitch * (e ? 1 : -1) + wig + back + droop;
    place(g, e === 0 ? P.ear : P.earFar, ex - hx, ey - hy, rot);
  }
  if (P.head) place(g, P.head, 0, 0);
  drawFace(g, sp, p, t);
  g.restore();
  // ---- the near wing over the body
  if (sp.wings && P.wing) place(g, P.wing, sp.wings[0], sp.wings[1] + bob, -0.1 - flap * 0.7);
}

function drawFace(g: CanvasRenderingContext2D, sp: Species, p: FluffyPose, t: number) {
  const f = sp.face;
  const R = sp.headR;
  const lx = p.lookX * 0.06 * R;
  const ly = p.lookY * 0.05 * R;
  // blink every few seconds (a quick double blink sometimes)
  const bp = (t * 0.27 + p.seed * 0.61) % 1;
  const blink = p.still ? 0 : bp < 0.03 ? 1 - Math.abs(bp / 0.015 - 1) : 0;
  const happy = p.joy > 0.8 && p.fear < 0.2;
  // rosy cheeks
  g.fillStyle = f.blush;
  for (const [ex, ey] of f.eyes) {
    g.beginPath();
    g.ellipse(ex * R + lx - R * 0.04, ey * R + R * 0.33, R * 0.2, R * 0.11, 0, 0, Math.PI * 2);
    g.fill();
  }
  const er = f.eyeR * R;
  for (let i = 0; i < 2; i++) {
    const [ex, ey] = f.eyes[i];
    const x = ex * R + lx;
    const y = ey * R + ly;
    const s = i === 1 ? 0.92 : 1; // the far eye a touch smaller
    if (happy) {
      // happy closed eyes: ^ ^
      g.strokeStyle = '#2a1626';
      g.lineWidth = er * 0.28;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(x, y + er * 0.3, er * 0.7 * s, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      continue;
    }
    const open = 1 - blink;
    if (open < 0.2) {
      g.strokeStyle = '#2a1626';
      g.lineWidth = er * 0.22;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - er * 0.8 * s, y);
      g.quadraticCurveTo(x, y + er * 0.35, x + er * 0.8 * s, y);
      g.stroke();
      continue;
    }
    const ry = er * 1.12 * s * (p.fear > 0.4 ? 1.12 : 1) * open;
    const rx = er * 0.92 * s;
    const eg = g.createLinearGradient(x, y - ry, x, y + ry);
    eg.addColorStop(0, '#120a14');
    eg.addColorStop(0.55, '#1d1220');
    eg.addColorStop(1, f.iris);
    g.fillStyle = eg;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    // the glossy shine (the big one stays put, the eye moves under it)
    const px = p.lookX * er * 0.12;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(x - rx * 0.3 + px, y - ry * 0.38, rx * 0.34, ry * 0.3 * open, -0.3, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(x + rx * 0.32 + px, y + ry * 0.36, rx * 0.14, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
  // nose and a tiny mouth
  if (f.nose) {
    const nx = f.nose[0] * R + lx;
    const ny = f.nose[1] * R + ly;
    g.fillStyle = f.noseColor;
    g.beginPath();
    g.ellipse(nx, ny, R * 0.09, R * 0.065, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    g.ellipse(nx - R * 0.025, ny - R * 0.025, R * 0.03, R * 0.018, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(60,30,40,0.8)';
    g.lineWidth = R * 0.035;
    g.lineCap = 'round';
    g.beginPath();
    const my = ny + R * 0.12;
    const open = p.joy > 0.6 ? R * 0.05 : 0;
    g.moveTo(nx - R * 0.13, my);
    g.quadraticCurveTo(nx - R * 0.065, my + R * 0.08 + open, nx, my);
    g.quadraticCurveTo(nx + R * 0.065, my + R * 0.08 + open, nx + R * 0.13, my);
    g.stroke();
  } else {
    // the moon-puff's little smile
    g.strokeStyle = 'rgba(70,40,110,0.85)';
    g.lineWidth = R * 0.04;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(lx, R * 0.2 + ly, R * (p.joy > 0.6 ? 0.12 : 0.08), 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  }
  if (f.star) {
    // a glowing star on its forehead that twinkles
    const tw = 0.75 + Math.sin(t * 3 + p.seed) * 0.25;
    const x = lx;
    const y = -R * 0.5;
    const s = R * 0.19 * tw;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(x, y, 0, x, y, s * 3);
    gl.addColorStop(0, 'rgba(255,236,170,0.9)');
    gl.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = gl;
    g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
    g.restore();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? s * 0.45 : s;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  }
}

/** for tests: every creature has a full set of parts and a face */
export const FLUFFY_SPECIES = SPECIES;
