/**
 * The antique mirror's carved, gilded frame, painted ONCE like a 3D render:
 *
 *  1. a height map: the oval moulding's profile (pearl beads, a cove, a fat
 *     torus, a fillet and a twisted rope) computed per pixel, plus carved
 *     ornaments drawn as soft grey relief (acanthus leaves, cupped roses, a
 *     trailing vine, C-scrolls, a shell crest, a cartouche at the base);
 *  2. per pixel: the normal from that height, then a metallic gold shader —
 *     the reflection vector looks up a studio environment (soft key light,
 *     overhead sky, dark room, a glow from the glass), gold-tinted specular,
 *     cavity occlusion filled with dark antique grime, worn high points
 *     showing the red bole under the gold leaf, faint leaf seams.
 *
 * Also cached: a soft drop shadow and the antique glass (silvering foxing at
 * the edges, a bevel line, a smoky haze).
 */
import { makeCanvas, seeded } from '../dragon/texture';

const TAU = Math.PI * 2;

/** glass semi-axes and frame band width, in art px */
export const GA = 200;
export const GB = 290;
export const GF = 62;
const TOP = 128;
const BOTTOM = 92;
const SIDE = 34;
export const ART_W = 2 * (GA + GF + SIDE);
export const ART_H = GB + GF + TOP + (GB + GF + BOTTOM);
export const ART_CX = ART_W / 2;
export const ART_CY = GB + GF + TOP;

export interface MirrorArt {
  frame: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  glass: HTMLCanvasElement;
}

let cached: MirrorArt | null = null;

export function mirrorArt(): MirrorArt {
  if (cached) return cached;
  cached = finish(artSteps());
  return cached;
}

/** the whole frame, step by step: it pauses (yields) every few milliseconds of work */
function* artSteps(): Generator<void, MirrorArt> {
  const orn = yield* ornamentHeight();
  const frame = yield* shadeFrame(orn);
  yield;
  return { frame, shadow: dropShadow(frame), glass: antiqueGlass() };
}

/** run steps to the end, at once */
function finish<T>(it: Generator<void, T>): T {
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/**
 * Paint the mirror's frame in a quiet moment after the show opens, so choosing
 * the Magic Mirror never stalls (building it takes ~100-160 ms on a laptop).
 */
export function warmMirrorArt() {
  if (cached) return;
  // a few seconds in, in many quiet moments of at most ~8 ms each (in three pieces it still
  // froze the show 0.1-0.5 s, dropping frames of whatever spell was on)
  const later = (f: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 50));
  const it = artSteps();
  const slice = () => {
    if (cached) return;
    const end = performance.now() + 8;
    for (;;) {
      const r = it.next();
      if (r.done) {
        cached ??= r.value;
        return;
      }
      if (performance.now() >= end) break;
    }
    later(slice);
  };
  setTimeout(() => later(slice), 5000);
}

// ------------------------------------------------------------------ helpers

/** a point on the oval at angle th, pushed d px outward along its normal */
function ringPt(th: number, d: number) {
  const c = Math.cos(th);
  const s = Math.sin(th);
  const nx = GB * c;
  const ny = GA * s;
  const nl = Math.hypot(nx, ny) || 1;
  return { x: ART_CX + GA * c + (nx / nl) * d, y: ART_CY + GB * s + (ny / nl) * d, tan: Math.atan2(GB * c, -GA * s), nrm: Math.atan2(ny, nx) };
}

const grey = (v: number) => {
  const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${c},${c},${c})`;
};

/** a rounded tube along a path: stacked strokes, wide+low to thin+high */
function tube(g: CanvasRenderingContext2D, path: (g: CanvasRenderingContext2D) => void, width: number, peak: number) {
  g.save();
  g.globalCompositeOperation = 'lighten';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const n = 7;
  for (let k = 0; k < n; k++) {
    const f = 1 - k / n;
    g.lineWidth = Math.max(0.6, width * f);
    g.strokeStyle = grey(peak * Math.sqrt(1 - f * f * 0.92));
    g.beginPath();
    path(g);
    g.stroke();
  }
  g.restore();
}

/** a groove cut into the relief */
function groove(g: CanvasRenderingContext2D, path: (g: CanvasRenderingContext2D) => void, width: number, depth: number) {
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.lineCap = 'round';
  g.lineWidth = width;
  g.strokeStyle = grey(1 - depth);
  g.beginPath();
  path(g);
  g.stroke();
  g.restore();
}

/**
 * A domed shape: the outline is filled again and again, shrinking toward its
 * centre line, brighter each time (the blur afterwards melts the terraces).
 */
function dome(g: CanvasRenderingContext2D, outline: (k: number) => { x: number; y: number }[], peak: number, layers = 9) {
  g.save();
  g.globalCompositeOperation = 'lighten';
  for (let i = 0; i < layers; i++) {
    const k = 1 - i / layers;
    const pts = outline(k);
    g.fillStyle = grey(peak * Math.sqrt(1 - k * k * 0.96));
    g.beginPath();
    pts.forEach((p, j) => (j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.fill();
  }
  g.restore();
}

interface LeafSpec {
  x: number;
  y: number;
  ang: number;
  len: number;
  wid: number;
  lobes: number;
  curl: number;
  peak?: number;
}

/** an acanthus leaf: serrated lobes pointing to the tip, a curling spine, a midrib and side veins */
function leaf(g: CanvasRenderingContext2D, L: LeafSpec) {
  const dx = Math.cos(L.ang);
  const dy = Math.sin(L.ang);
  const px = -dy;
  const py = dx;
  const spine = (t: number) => {
    const c = L.curl * L.len * t * t;
    return { x: L.x + dx * L.len * t + px * c, y: L.y + dy * L.len * t + py * c };
  };
  const normalAt = (t: number) => {
    const a = spine(Math.max(0, t - 0.01));
    const b = spine(Math.min(1, t + 0.01));
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  };
  const half = (t: number) => {
    const f = (t * L.lobes) % 1;
    const lobe = 0.62 + 0.38 * Math.pow(f, 0.7);
    return L.wid * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.75) * lobe;
  };
  const N = 40;
  dome(
    g,
    (k) => {
      const left: { x: number; y: number }[] = [];
      const right: { x: number; y: number }[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const s = spine(t);
        const n = normalAt(t);
        const w = half(t) * k;
        left.push({ x: s.x + n.x * w, y: s.y + n.y * w });
        right.push({ x: s.x - n.x * w, y: s.y - n.y * w });
      }
      return left.concat(right.reverse());
    },
    L.peak ?? 0.85,
  );
  // midrib
  groove(
    g,
    (gg) => {
      for (let i = 1; i <= 34; i++) {
        const s = spine(0.06 + (i / 34) * 0.84);
        if (i === 1) gg.moveTo(s.x, s.y);
        else gg.lineTo(s.x, s.y);
      }
    },
    Math.max(1, L.wid * 0.09),
    0.32,
  );
  // side veins toward each lobe tip
  for (let j = 0; j < L.lobes; j++) {
    const t = (j + 0.92) / L.lobes;
    if (t > 0.95) continue;
    const s0 = spine(t - 0.12);
    const s1 = spine(t);
    const n = normalAt(t);
    const w = half(t) * 0.8;
    for (const side of [1, -1]) {
      groove(
        g,
        (gg) => {
          gg.moveTo(s0.x, s0.y);
          gg.quadraticCurveTo(s1.x, s1.y, s1.x + n.x * w * side, s1.y + n.y * w * side);
        },
        Math.max(0.8, L.wid * 0.05),
        0.2,
      );
    }
  }
}

/** a carved rose: two rings of cupped petals and a pearled heart */
function rosette(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, peak = 0.95) {
  const ring = (n: number, rr: number, pr: number, off: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const a = rot + off + (i / n) * TAU;
      const cx = x + Math.cos(a) * rr;
      const cy = y + Math.sin(a) * rr;
      dome(
        g,
        (k) => {
          const pts: { x: number; y: number }[] = [];
          for (let j = 0; j < 22; j++) {
            const u = (j / 22) * TAU;
            // a petal: rounder at the tip, narrow at the heart, a notch in the rim
            const notch = 1 - 0.12 * Math.pow(Math.max(0, Math.cos(u)), 18);
            const ex = Math.cos(u) * pr * 1.05 * notch * k;
            const ey = Math.sin(u) * pr * 0.82 * (0.75 + 0.25 * Math.cos(u)) * k;
            pts.push({ x: cx + ex * Math.cos(a) - ey * Math.sin(a), y: cy + ex * Math.sin(a) + ey * Math.cos(a) });
          }
          return pts;
        },
        h,
      );
      // cupped: the middle of the petal is hollowed, the rim stays high
      g.save();
      g.globalCompositeOperation = 'multiply';
      const cg = g.createRadialGradient(cx - Math.cos(a) * pr * 0.1, cy - Math.sin(a) * pr * 0.1, 0, cx, cy, pr * 0.62);
      cg.addColorStop(0, grey(0.72));
      cg.addColorStop(1, grey(1));
      g.fillStyle = cg;
      g.beginPath();
      g.arc(cx, cy, pr * 0.62, 0, TAU);
      g.fill();
      g.restore();
    }
  };
  ring(5, r * 0.55, r * 0.5, 0, peak * 0.78);
  ring(5, r * 0.3, r * 0.34, Math.PI / 5, peak * 0.9);
  // heart: a ball ringed with tiny pearls
  dome(
    g,
    (k) => {
      const pts = [];
      for (let j = 0; j < 20; j++) pts.push({ x: x + Math.cos((j / 20) * TAU) * r * 0.2 * k, y: y + Math.sin((j / 20) * TAU) * r * 0.2 * k });
      return pts;
    },
    peak,
  );
  for (let j = 0; j < 9; j++) {
    const a = rot + (j / 9) * TAU;
    const bx = x + Math.cos(a) * r * 0.24;
    const by = y + Math.sin(a) * r * 0.24;
    dome(
      g,
      (k) => {
        const pts = [];
        for (let i = 0; i < 10; i++) pts.push({ x: bx + Math.cos((i / 10) * TAU) * r * 0.05 * k, y: by + Math.sin((i / 10) * TAU) * r * 0.05 * k });
        return pts;
      },
      peak,
      5,
    );
  }
}

/** a C-scroll: a fat tapering tube that winds into a spiral eye */
function scroll(g: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, turns: number, dir: 1 | -1, width: number, peak = 0.9) {
  const pts: { x: number; y: number; w: number }[] = [];
  const N = 70;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = a0 + dir * t * turns * TAU;
    const rr = r * (1 - 0.78 * t);
    pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, w: width * (1 - 0.55 * t) });
  }
  // draw as short segments so the tube tapers
  for (let i = 0; i < N; i += 2) {
    const p = pts[i];
    const q = pts[Math.min(N, i + 3)];
    tube(
      g,
      (gg) => {
        gg.moveTo(p.x, p.y);
        gg.lineTo(q.x, q.y);
      },
      p.w,
      peak,
    );
  }
  // the spiral eye
  const e = pts[N];
  dome(
    g,
    (k) => {
      const o = [];
      for (let j = 0; j < 14; j++) o.push({ x: e.x + Math.cos((j / 14) * TAU) * width * 0.55 * k, y: e.y + Math.sin((j / 14) * TAU) * width * 0.55 * k });
      return o;
    },
    peak,
    6,
  );
  // a groove running along the scroll
  groove(
    g,
    (gg) => {
      for (let i = 2; i < N - 4; i++) {
        const p = pts[i];
        if (i === 2) gg.moveTo(p.x, p.y);
        else gg.lineTo(p.x, p.y);
      }
    },
    Math.max(1, width * 0.12),
    0.25,
  );
}

/** the shell crowning the crest: ridged fan with a scalloped rim */
function shell(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const ribs = 13;
  const span = 2.3;
  dome(
    g,
    (k) => {
      const pts = [{ x, y }];
      for (let i = 0; i <= 60; i++) {
        const a = -Math.PI / 2 - span / 2 + (i / 60) * span;
        const sc = 1 - 0.07 * Math.pow(Math.abs(Math.sin(((i / 60) * ribs * Math.PI))), 0.6);
        pts.push({ x: x + Math.cos(a) * r * k * sc, y: y + Math.sin(a) * r * k * sc });
      }
      return pts;
    },
    0.88,
    10,
  );
  for (let i = 0; i <= ribs; i++) {
    const a = -Math.PI / 2 - span / 2 + (i / ribs) * span;
    tube(
      g,
      (gg) => {
        gg.moveTo(x + Math.cos(a) * r * 0.12, y + Math.sin(a) * r * 0.12);
        gg.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
      },
      r * 0.085,
      1,
    );
  }
}

// ------------------------------------------------------------------ the relief

function* ornamentHeight(): Generator<void, HTMLCanvasElement> {
  // (read back whole by shadeFrame: on the GPU that one read took 1.8 s on an Iris Xe)
  const [c, g] = makeCanvas(ART_W, ART_H, true);
  g.fillStyle = '#000';
  g.fillRect(0, 0, ART_W, ART_H);
  const rnd = seeded(41);
  const mid = GF * 0.5;

  // a trailing vine along the torus, crossing the band in long waves
  const vine = (from: number, to: number, side: number) => {
    tube(
      g,
      (gg) => {
        const n = 90;
        for (let i = 0; i <= n; i++) {
          const th = from + ((to - from) * i) / n;
          const p = ringPt(th, mid + Math.sin(i * 0.42 + side) * GF * 0.2);
          if (i === 0) gg.moveTo(p.x, p.y);
          else gg.lineTo(p.x, p.y);
        }
      },
      5,
      0.62,
    );
  };
  const top = -Math.PI / 2;
  const bottom = Math.PI / 2;
  vine(top + 0.42, bottom - 0.38, 0);
  yield;
  vine(top - 0.42, -Math.PI * 1.5 + 0.38, 1.3);
  yield;

  // motifs along the band: roses alternating with pairs of leaves
  const skip = (th: number) => {
    const n = ((th % TAU) + TAU) % TAU;
    const near = (a: number, w: number) => Math.abs(((n - a + Math.PI * 3) % TAU) - Math.PI) < w;
    return near(TAU * 0.75, 0.46) || near(Math.PI / 2, 0.4) || near(0, 0.17) || near(Math.PI, 0.17);
  };
  const N = 26;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU + 0.05;
    if (skip(th)) continue;
    const p = ringPt(th, mid);
    if (i % 2 === 0) rosette(g, p.x, p.y, GF * 0.4, rnd() * TAU, 0.95);
    else {
      for (const dir of [1, -1]) {
        leaf(g, { x: p.x, y: p.y, ang: p.tan + (dir > 0 ? 0 : Math.PI) + dir * 0.18, len: GF * 0.72, wid: GF * 0.2, lobes: 3, curl: dir * 0.35, peak: 0.82 });
      }
    }
    if (i % 4 === 3) yield;
  }
  yield;

  // the sides: a rose in a collar of leaves
  for (const th of [0, Math.PI]) {
    const p = ringPt(th, mid + 4);
    for (let j = 0; j < 4; j++) {
      const a = p.nrm + (j < 2 ? -1 : 1) * (Math.PI / 2) + (j % 2 ? 0.55 : -0.55) * (j < 2 ? 1 : -1);
      leaf(g, { x: p.x, y: p.y, ang: a, len: GF * 0.75, wid: GF * 0.2, lobes: 3, curl: 0.3 * (j % 2 ? 1 : -1), peak: 0.8 });
    }
    rosette(g, p.x, p.y, GF * 0.46, 0.3, 1);
    yield;
  }

  // ---- the crest: shell, C-scrolls, leaves streaming along the top, a rose
  const ct = ringPt(top, GF * 0.55);
  const shY = ct.y - GF * 0.05;
  for (const dir of [1, -1] as const) {
    // long acanthus sprays along the top of the ring
    for (let j = 0; j < 3; j++) {
      const p = ringPt(top + dir * (0.12 + j * 0.13), GF * (0.45 + j * 0.05));
      leaf(g, { x: p.x, y: p.y, ang: p.tan + (dir > 0 ? 0 : Math.PI) - dir * 0.25, len: GF * (1.25 - j * 0.22), wid: GF * (0.3 - j * 0.04), lobes: 4, curl: dir * -0.3, peak: 0.86 });
    }
    // big C-scrolls either side of the shell
    scroll(g, ART_CX + dir * GF * 1.3, shY - GF * 0.5, GF * 0.62, dir > 0 ? Math.PI * 1.05 : -0.05, 0.85, dir > 0 ? 1 : -1, GF * 0.2);
    // leaves curling up out of the scrolls
    leaf(g, { x: ART_CX + dir * GF * 0.55, y: shY - GF * 0.15, ang: -Math.PI / 2 + dir * 0.85, len: GF * 1.05, wid: GF * 0.24, lobes: 4, curl: -dir * 0.45, peak: 0.9 });
    // buds on stems
    const bx = ART_CX + dir * GF * 2.05;
    const by = shY + GF * 0.18;
    tube(
      g,
      (gg) => {
        gg.moveTo(ART_CX + dir * GF * 1.45, shY + GF * 0.35);
        gg.quadraticCurveTo(ART_CX + dir * GF * 1.8, shY + GF * 0.42, bx, by);
      },
      4,
      0.7,
    );
    rosette(g, bx, by, GF * 0.24, dir, 0.85);
    yield;
  }
  shell(g, ART_CX, shY + GF * 0.05, GF * 1.6);
  yield;
  // a crowning finial
  dome(
    g,
    (k) => {
      const pts = [];
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * TAU;
        pts.push({ x: ART_CX + Math.cos(a) * GF * 0.2 * k, y: shY - GF * 1.72 + Math.sin(a) * GF * 0.3 * k });
      }
      return pts;
    },
    0.95,
  );
  leaf(g, { x: ART_CX, y: shY - GF * 1.6, ang: -Math.PI / 2, len: GF * 0.55, wid: GF * 0.14, lobes: 2, curl: 0, peak: 0.95 });
  rosette(g, ART_CX, ct.y + GF * 0.12, GF * 0.6, 0.2, 1);
  yield;

  // ---- the base: a cartouche of S-scrolls, a rose and hanging leaves
  const cb = ringPt(bottom, GF * 0.55);
  for (const dir of [1, -1] as const) {
    scroll(g, cb.x + dir * GF * 0.95, cb.y + GF * 0.55, GF * 0.45, dir > 0 ? -Math.PI * 0.6 : -Math.PI * 0.4, 0.8, dir > 0 ? 1 : -1, GF * 0.18);
    for (let j = 0; j < 2; j++) {
      const p = ringPt(bottom - dir * (0.14 + j * 0.13), GF * 0.5);
      leaf(g, { x: p.x, y: p.y, ang: p.tan + (dir > 0 ? Math.PI : 0) + dir * 0.2, len: GF * (0.95 - j * 0.2), wid: GF * 0.24, lobes: 3, curl: dir * 0.3, peak: 0.84 });
    }
    leaf(g, { x: cb.x + dir * GF * 0.2, y: cb.y + GF * 0.5, ang: Math.PI / 2 + dir * 0.45, len: GF * 0.95, wid: GF * 0.22, lobes: 3, curl: dir * 0.4, peak: 0.86 });
    yield;
  }
  leaf(g, { x: cb.x, y: cb.y + GF * 0.55, ang: Math.PI / 2, len: GF * 0.85, wid: GF * 0.2, lobes: 3, curl: 0, peak: 0.88 });
  rosette(g, cb.x, cb.y + GF * 0.1, GF * 0.5, 0.6, 1);

  yield;
  // melt the terraces into smooth relief (read back whole by shadeFrame: kept in memory, not
  // on the GPU, whose first read-back of it froze the show ~0.5 s)
  const [b, bg] = makeCanvas(ART_W, ART_H, true);
  bg.filter = 'blur(1.3px)';
  bg.drawImage(c, 0, 0);
  bg.filter = 'none';
  return b;
}

// ------------------------------------------------------------------ the gold shader

function noise2(seed: number) {
  const rnd = seeded(seed);
  const S = 64;
  const tab = new Float32Array(S * S);
  for (let i = 0; i < tab.length; i++) tab[i] = rnd();
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number) => tab[(((j % S) + S) % S) * S + (((i % S) + S) % S)];
    const a = at(xi, yi);
    const b2 = at(xi + 1, yi);
    const c2 = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return a + (b2 - a) * ux + (c2 - a) * uy + (a - b2 - c2 + d) * ux * uy;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the moulding's cross-section, s = 0 at the glass, 1 at the outer edge; th along the oval */
function profile(s: number, th: number): number {
  if (s < 0 || s > 1) return 0;
  let z = 0.18 + 0.12 * smooth(0, 0.03, s);
  // pearl beads round the sight edge
  const nb = 150;
  const u = ((th / TAU) * nb) % 1;
  const bu = (u - 0.5) * 2.1;
  const bv = (s - 0.065) / 0.042;
  const bead = 1 - bu * bu - bv * bv;
  if (bead > 0) z = Math.max(z, 0.3 + 0.3 * Math.sqrt(bead));
  // the cove
  if (s > 0.11 && s < 0.22) z = Math.max(z, 0.32 - 0.12 * Math.sin((Math.PI * (s - 0.11)) / 0.11));
  // the torus (the carvings sit on it)
  if (s >= 0.2 && s <= 0.8) z = Math.max(z, 0.3 + 0.45 * Math.sin((Math.PI * (s - 0.2)) / 0.6));
  // the fillet
  if (s > 0.79 && s < 0.85) z = Math.max(z, 0.3);
  // a twisted rope
  if (s >= 0.84 && s <= 0.97) {
    const v = (s - 0.905) / 0.065;
    const twist = 0.62 + 0.38 * Math.cos(TAU * (((th / TAU) * 190) % 1) + v * 2.4);
    z = Math.max(z, 0.28 + 0.32 * Math.sqrt(Math.max(0, 1 - v * v)) * twist);
  }
  if (s > 0.97) z = Math.min(z, 0.28 * (1 - (s - 0.97) / 0.03) + 0.05);
  return z;
}

function* shadeFrame(ornC: HTMLCanvasElement): Generator<void, HTMLCanvasElement> {
  const W = ART_W;
  const H = ART_H;
  // (read in bands, a pause between each)
  const orn = new Uint8ClampedArray(W * H * 4);
  const og = ornC.getContext('2d', { willReadFrequently: true })!;
  for (let y0 = 0; y0 < H; y0 += 160) {
    const band = og.getImageData(0, y0, W, Math.min(160, H - y0)).data;
    orn.set(band, y0 * W * 4);
    yield;
  }
  // height + coverage per pixel
  const hgt = new Float32Array(W * H);
  const cov = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = x + 0.5 - ART_CX;
      const dy = y + 0.5 - ART_CY;
      const r = Math.hypot(dx / GA, dy / GB);
      const local = Math.hypot(dx, dy) / Math.max(1e-6, r);
      const d = (r - 1) * local;
      const s = d / GF;
      const th = Math.atan2(dy / GB, dx / GA);
      const ring = smooth(-0.6, 0.6, d) * (1 - smooth(GF - 0.6, GF + 0.6, d));
      const o = orn[i * 4] / 255;
      const oc = smooth(0.03, 0.1, o);
      hgt[i] = (ring > 0 ? profile(Math.max(0, Math.min(1, s)), th) * ring : 0) + o * 0.95;
      cov[i] = Math.max(ring, oc);
    }
    if (y % 48 === 47) yield;
  }
  yield;
  // a wide blur of the height: cavities are where the surface sits below it
  const wide = boxBlur(hgt, W, H, 7);
  yield;
  const n1 = noise2(7);
  const n2 = noise2(19);
  const [c, g] = makeCanvas(W, H);
  const img = g.createImageData(W, H);
  const out = img.data;
  const DEPTH = 15;
  // lights (screen space: x right, y down, z toward the viewer)
  const key = norm3(-0.55, -0.75, 0.55);
  const fill = norm3(0.75, -0.2, 0.6);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const a = cov[i];
      if (a <= 0.002) continue;
      const hx = (hgt[i + 1] - hgt[i - 1]) * DEPTH * 0.5;
      const hy = (hgt[i + W] - hgt[i - W]) * DEPTH * 0.5;
      let nx = -hx;
      let ny = -hy;
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      // reflection of the view ray (0,0,1)
      const rx = 2 * nz * nx;
      const ry = 2 * nz * ny;
      const rz = 2 * nz * nz - 1;
      // environment: bright overhead, a dark room below, a soft key, a warm fill
      const sky = Math.pow(Math.max(0, -ry * 0.8 + rz * 0.35), 1.4);
      const floor = Math.max(0, ry) * 0.06;
      const rk = Math.max(0, rx * key[0] + ry * key[1] + rz * key[2]);
      const rf = Math.max(0, rx * fill[0] + ry * fill[1] + rz * fill[2]);
      // the glass glows: surfaces facing the opening catch its light
      const dxg = ART_CX - x;
      const dyg = ART_CY - y;
      const gl = Math.hypot(dxg, dyg) || 1;
      const toGlass = Math.max(0, (rx * dxg) / gl + (ry * dyg) / gl);
      const env = 0.14 + floor + 0.72 * sky + 2.4 * Math.pow(rk, 26) + 0.5 * Math.pow(rk, 4) + 0.35 * Math.pow(rf, 6) + 0.25 * Math.pow(toGlass, 3);
      const diff = Math.max(0, nx * key[0] + ny * key[1] + nz * key[2]);
      // gold leaf: subtly varying tone, with faint seams between the leaves
      const v = n1(x / 38, y / 38) * 0.6 + n1(x / 9, y / 9) * 0.4;
      const seam = Math.min((x + 3) % 26, (y + 11) % 26) < 1 ? 0.93 : 1;
      let r = (1.0 - 0.06 * v) * seam;
      let gg = (0.76 + 0.05 * v) * seam;
      let b = (0.36 + 0.08 * v) * seam;
      // reflected colour (metal tints its own reflections), a touch of white in the hottest spec
      const hot = Math.pow(rk, 60) * 0.9;
      r = r * env + hot * 0.35;
      gg = gg * env + hot * 0.3;
      b = b * env + hot * 0.18;
      // cavities: occlusion + dark antique grime (bitumen in the recesses)
      const cav = smooth(0.0, 0.12, wide[i] - hgt[i]);
      const occ = 1 - 0.75 * cav;
      r = r * occ + cav * 0.1;
      gg = gg * occ + cav * 0.055;
      b = b * occ + cav * 0.02;
      // wear: the highest edges rubbed through to the red bole
      const high = smooth(0.06, 0.2, hgt[i] - wide[i]);
      const worn = high * smooth(0.68, 0.9, n2(x / 7, y / 7)) * 0.45;
      if (worn > 0) {
        const bole = 0.25 + 0.75 * diff;
        r = r * (1 - worn) + worn * 0.5 * bole;
        gg = gg * (1 - worn) + worn * 0.22 * bole;
        b = b * (1 - worn) + worn * 0.12 * bole;
      }
      // dust settled on upward-facing ledges
      const dust = Math.max(0, -ny) * 0.07 * n1(x / 3, y / 3);
      r += dust * 0.6;
      gg += dust * 0.55;
      b += dust * 0.45;
      // filmic shoulder
      const tm = (q: number) => q / (1 + q * 0.35) * 1.12;
      const o = i * 4;
      out[o] = Math.min(255, tm(r) * 255);
      out[o + 1] = Math.min(255, tm(gg) * 255);
      out[o + 2] = Math.min(255, tm(b) * 255);
      out[o + 3] = Math.round(a * 255);
    }
    if (y % 32 === 31) yield;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

function boxBlur(src: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * W + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = acc * k;
      acc += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = acc * k;
      acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
    }
  }
  return out;
}

// ------------------------------------------------------------------ shadow + glass

function dropShadow(frame: HTMLCanvasElement): HTMLCanvasElement {
  const pad = 40;
  const [c, g] = makeCanvas(ART_W + pad * 2, ART_H + pad * 2);
  g.filter = 'blur(16px)';
  g.drawImage(frame, pad + 10, pad + 18);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgba(0,0,0,0.75)';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** the old glass over the reflection: foxed silvering at the edge, a bevel, a faint haze */
function antiqueGlass(): HTMLCanvasElement {
  const W = GA * 2 + 8;
  const H = GB * 2 + 8;
  const [c, g] = makeCanvas(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const rnd = seeded(77);
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, GA + 2, GB + 2, 0, 0, TAU);
  g.clip();
  // smoky edge
  g.save();
  g.translate(cx, cy);
  g.scale(1, GB / GA);
  const eg = g.createRadialGradient(0, 0, GA * 0.55, 0, 0, GA);
  eg.addColorStop(0, 'rgba(20,16,10,0)');
  eg.addColorStop(0.8, 'rgba(26,20,12,0.22)');
  eg.addColorStop(1, 'rgba(18,12,6,0.6)');
  g.fillStyle = eg;
  g.fillRect(-GA, -GA, GA * 2, GA * 2);
  g.restore();
  // foxing: clusters of dark, slightly brown spots where the silver has failed
  for (let i = 0; i < 420; i++) {
    const a = rnd() * TAU;
    const rr = 1 - Math.pow(rnd(), 2.4) * 0.32;
    const x = cx + Math.cos(a) * GA * rr;
    const y = cy + Math.sin(a) * GB * rr;
    const s = 0.6 + Math.pow(rnd(), 3) * 7;
    const sg = g.createRadialGradient(x, y, 0, x, y, s);
    const al = 0.18 + rnd() * 0.4;
    sg.addColorStop(0, `rgba(${30 + rnd() * 30},${22 + rnd() * 16},${10},${al})`);
    sg.addColorStop(0.6, `rgba(40,30,14,${al * 0.5})`);
    sg.addColorStop(1, 'rgba(40,30,14,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.arc(x, y, s, 0, TAU);
    g.fill();
  }
  // tiny bright pin-holes in the silvering
  for (let i = 0; i < 90; i++) {
    const a = rnd() * TAU;
    const rr = 1 - Math.pow(rnd(), 1.6) * 0.25;
    g.fillStyle = `rgba(255,245,220,${0.25 + rnd() * 0.4})`;
    g.beginPath();
    g.arc(cx + Math.cos(a) * GA * rr, cy + Math.sin(a) * GB * rr, 0.5 + rnd() * 0.8, 0, TAU);
    g.fill();
  }
  g.restore();
  // the bevel: a lit hairline just inside the frame, brighter top-left
  g.save();
  g.lineWidth = 3;
  const bl = g.createLinearGradient(0, 0, W, H);
  bl.addColorStop(0, 'rgba(255,250,235,0.75)');
  bl.addColorStop(0.5, 'rgba(255,250,235,0.12)');
  bl.addColorStop(1, 'rgba(255,250,235,0.4)');
  g.strokeStyle = bl;
  g.beginPath();
  g.ellipse(cx, cy, GA - 4, GB - 4, 0, 0, TAU);
  g.stroke();
  g.restore();
  return c;
}
