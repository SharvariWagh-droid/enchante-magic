/**
 * Tools for painting realistic skin into offscreen canvases, once: overlapping
 * shaded scales laid over a curved surface, volume lighting (key light,
 * occlusion, sheen, rim light) and fine grain so nothing looks flat or
 * computer-perfect. Everything here runs only when a sprite is first built.
 */
import { css, mix, shade, type RGB } from '../../effects/color';

export const TAU = Math.PI * 2;

/** small deterministic random numbers, so each dragon looks the same every time */
export function seeded(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `willRead`: its pixels are read back (getImageData): kept in memory, not on the GPU,
 *  where every read-back waits for the GPU */
export function makeCanvas(w: number, h: number, willRead = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d', willRead ? { willReadFrequently: true } : undefined)!];
}

export interface ScalePlace {
  x: number;
  y: number;
  /** width and height of this scale */
  w: number;
  h: number;
  /** 1 where the surface faces the viewer, toward 0 at a silhouette */
  f: number;
}

export interface Skin {
  dark: RGB;
  mid: RGB;
  light: RGB;
}

/**
 * Lay rows of scales (tips pointing down, like roof tiles) over a surface.
 * `place(u, v)` maps a grid position (u across 0..1, v down 0..1) to where
 * that scale sits on the picture, or null to skip it. Rows are painted from
 * the bottom up so each row's tips overlap the row below, as real scales do.
 */
export function paintScales(g: CanvasRenderingContext2D, cols: number, rows: number, place: (u: number, v: number) => ScalePlace | null, skin: Skin, rnd: () => number) {
  for (let r = rows; r >= -1; r--) {
    for (let c = -1; c <= cols; c++) {
      const u = (c + (r & 1 ? 0.5 : 0) + (rnd() - 0.5) * 0.12) / cols;
      const v = (r + (rnd() - 0.5) * 0.1) / rows;
      const p = place(u, v);
      if (!p || p.w < 1.2 || p.h < 1.2) continue;
      scale(g, p, skin, rnd);
    }
  }
}

function scale(g: CanvasRenderingContext2D, p: ScalePlace, skin: Skin, rnd: () => number) {
  const { x, y, w, h, f } = p;
  const t = rnd();
  // natural variation: some scales a little darker, some a little lighter
  const base = t < 0.5 ? mix(skin.mid, skin.dark, (0.5 - t) * 0.7) : mix(skin.mid, skin.light, (t - 0.5) * 0.45);
  g.beginPath();
  g.moveTo(x - w / 2, y - h * 0.35);
  g.bezierCurveTo(x - w / 2, y + h * 0.22, x - w * 0.2, y + h * 0.52, x, y + h * 0.64);
  g.bezierCurveTo(x + w * 0.2, y + h * 0.52, x + w / 2, y + h * 0.22, x + w / 2, y - h * 0.35);
  g.closePath();
  // tucked under the row above (dark) → the exposed, light-catching free edge
  const gr = g.createLinearGradient(x + w * 0.1, y - h * 0.35, x - w * 0.1, y + h * 0.64);
  gr.addColorStop(0, css(shade(base, 0.42)));
  gr.addColorStop(0.5, css(base));
  gr.addColorStop(0.86, css(mix(base, skin.light, 0.5)));
  gr.addColorStop(1, css(mix(base, skin.light, 0.25)));
  g.fillStyle = gr;
  g.fill();
  g.lineWidth = Math.max(0.5, w * 0.035);
  g.strokeStyle = 'rgba(0,0,0,0.38)';
  g.stroke();
  // a glint of wet light on the curve of the scale
  g.fillStyle = `rgba(255,255,255,${0.05 + 0.11 * f})`;
  g.beginPath();
  g.ellipse(x - w * 0.13, y + h * 0.18, w * 0.17, h * 0.09, -0.6, 0, TAU);
  g.fill();
}

export interface Volume {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** where the key light hits, relative to the volume (−1..1) */
  key?: { x: number; y: number };
  /** rim light colour (light from behind, around the silhouette) */
  rim?: string;
  rimA?: number;
  /** how strong the occlusion is (0..1) */
  depth?: number;
  sheen?: number;
}

/**
 * Light a rounded volume that has already been painted: it darkens toward
 * the edges and away from the key light (multiply), adds a soft sheen where
 * the light hits (screen) and a thin rim light. Only touches pixels that
 * are already there (source-atop), so the silhouette is preserved.
 */
export function lightVolume(g: CanvasRenderingContext2D, v: Volume) {
  const key = v.key ?? { x: -0.45, y: -0.55 };
  const depth = v.depth ?? 1;
  const kx = v.cx + v.rx * key.x;
  const ky = v.cy + v.ry * key.y;
  const R = Math.max(v.rx, v.ry) * 2.2;
  const W = g.canvas.width;
  const H = g.canvas.height;
  // multiply also paints the empty pixels, so keep a copy of the silhouette to cut it back out
  const [keep, kg] = makeCanvas(W, H);
  kg.drawImage(g.canvas, 0, 0);
  g.save();
  // occlusion and fall-off: multiply darkens without greying the colours
  g.globalCompositeOperation = 'multiply';
  const sh = g.createRadialGradient(kx, ky, R * 0.04, kx, ky, R);
  sh.addColorStop(0, '#ffffff');
  sh.addColorStop(0.35, mixHex(255, 238, depth));
  sh.addColorStop(0.62, mixHex(255, 150, depth));
  sh.addColorStop(0.85, mixHex(255, 70, depth));
  sh.addColorStop(1, mixHex(255, 35, depth));
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(keep, 0, 0);
  g.restore();
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const s = v.sheen ?? 0.32;
  const sg = g.createRadialGradient(kx, ky, 0, kx, ky, Math.max(v.rx, v.ry) * 0.75);
  sg.addColorStop(0, `rgba(255,250,245,${s})`);
  sg.addColorStop(0.4, `rgba(255,250,245,${s * 0.35})`);
  sg.addColorStop(1, 'rgba(255,250,245,0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, W, H);
  if (v.rim) {
    // light from behind, catching the far edge of the silhouette
    g.translate(v.cx - key.x * v.rx * 0.12, v.cy - key.y * v.ry * 0.12);
    g.scale(1, v.ry / v.rx);
    const rg = g.createRadialGradient(0, 0, v.rx * 0.78, 0, 0, v.rx * 1.02);
    rg.addColorStop(0, hexA(v.rim, 0));
    rg.addColorStop(0.75, hexA(v.rim, (v.rimA ?? 0.5) * 0.6));
    rg.addColorStop(1, hexA(v.rim, v.rimA ?? 0.5));
    g.fillStyle = rg;
    g.fillRect(-v.rx * 2, -v.rx * 2, v.rx * 4, v.rx * 4);
  }
  g.restore();
}

function mixHex(a: number, b: number, t: number) {
  const v = Math.round(a + (b - a) * t);
  return `rgb(${v},${v},${Math.min(255, v + 6)})`;
}

export function hexA(color: string, a: number) {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

let noise: HTMLCanvasElement | null = null;
/** fine grain over the painted pixels, like skin texture and film grain */
export function grain(g: CanvasRenderingContext2D, a = 0.5) {
  if (!noise) {
    const [c, n] = makeCanvas(128, 128);
    const img = n.createImageData(128, 128);
    const rnd = seeded(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const white = rnd() < 0.5;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = white ? 255 : 0;
      img.data[i + 3] = Math.floor(rnd() * 40);
    }
    n.putImageData(img, 0, 0);
    noise = c;
  }
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = a;
  g.fillStyle = g.createPattern(noise, 'repeat')!;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

/** a soft dark blot for contact shadows and ambient occlusion */
let ao: HTMLCanvasElement | null = null;
export function aoSprite() {
  if (ao) return ao;
  const [c, g] = makeCanvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(10,4,12,0.6)');
  gr.addColorStop(0.5, 'rgba(10,4,12,0.3)');
  gr.addColorStop(1, 'rgba(10,4,12,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  ao = c;
  return c;
}
