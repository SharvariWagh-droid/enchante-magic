/**
 * The Friendly Cloud's art: a soft, real-looking cumulus built from lumpy
 * puffs (each puff a cauliflower of small blobs), shaded like a real cloud —
 * a grey-blue underside in its own shadow, sunlit white tops, a warm rim of
 * light — breathing gently, its mood shown as light glowing inside it; a
 * real rainbow (soft spectral bands, a faint secondary bow); and glassy
 * heart-shaped raindrops.
 */
import { makeCanvas, seeded } from '../dragon/texture';

const TAU = Math.PI * 2;

let puffCache: HTMLCanvasElement[] | null = null;
/** three lumpy puff sprites (white, alpha-soft edges), 128px */
function puffs(): HTMLCanvasElement[] {
  if (puffCache) return puffCache;
  puffCache = [0, 1, 2].map((v) => {
    const N = 128;
    const [c, g] = makeCanvas(N, N);
    const rnd = seeded(300 + v * 13);
    const blob = (x: number, y: number, r: number, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.85})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    };
    blob(64, 66, 44, 1);
    // cauliflower lumps round the edge, smaller toward the bottom
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rnd() * 0.3;
      const up = Math.max(0, -Math.sin(a));
      const r = 14 + rnd() * 10 + up * 6;
      blob(64 + Math.cos(a) * (34 + rnd() * 6), 66 + Math.sin(a) * (30 + rnd() * 6), r, 0.9);
    }
    // fine wispy texture
    const img = g.getImageData(0, 0, N, N);
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 8) continue;
      img.data[i + 3] = Math.max(0, Math.min(255, img.data[i + 3] * (0.9 + rnd() * 0.15)));
    }
    g.putImageData(img, 0, 0);
    return c;
  });
  return puffCache;
}

/** puff layout of the cloud, in cloud radii (x right, y down), fixed */
const LAYOUT: [number, number, number, number][] = [
  // x, y, r, variant
  [-0.62, 0.12, 0.46, 0],
  [0.62, 0.14, 0.44, 1],
  [-0.3, -0.18, 0.56, 2],
  [0.28, -0.24, 0.6, 0],
  [0, 0.12, 0.62, 1],
  [-0.05, -0.42, 0.42, 2],
  [-0.85, 0.24, 0.3, 1],
  [0.86, 0.26, 0.3, 2],
  [0.42, 0.26, 0.42, 0],
  [-0.42, 0.28, 0.42, 1],
];

let shadeCanvas: [HTMLCanvasElement, CanvasRenderingContext2D] | null = null;

/** the cloud body at (x, y) with radius R; `squash` > 1 flattens it, `t` animates the breathing */
export function drawCloudBody(g: CanvasRenderingContext2D, x: number, y: number, R: number, t: number, squash: number, alpha: number) {
  const P = puffs();
  const S = Math.ceil(R * 3.2);
  if (!shadeCanvas || shadeCanvas[0].width < S) shadeCanvas = makeCanvas(S, S);
  const [c, cg] = shadeCanvas;
  cg.setTransform(1, 0, 0, 1, 0, 0);
  cg.clearRect(0, 0, c.width, c.height);
  const ox = S / 2;
  const oy = S / 2;
  const sx = 1 + (squash - 1) * 0.5;
  const sy = 1 / squash;
  const place = (dx: number, dy: number, rr: number, v: number, k: number, lift: number) => {
    const br = 1 + 0.04 * Math.sin(t * 1.6 + dx * 5 + dy * 3);
    const r = rr * R * br * k;
    cg.drawImage(P[v], ox + dx * R * sx - r * 1.15, oy + (dy * R + lift) * sy - r * 1.15, r * 2.3, r * 2.3);
  };
  // 1) the whole cloud in its own shadow colour
  for (const [dx, dy, rr, v] of LAYOUT) place(dx, dy, rr, v, 1, 0);
  cg.globalCompositeOperation = 'source-in';
  const sg = cg.createLinearGradient(0, oy - R, 0, oy + R * 0.8);
  sg.addColorStop(0, '#c3cfe2');
  sg.addColorStop(0.5, '#9fadc6');
  sg.addColorStop(1, '#717f9c');
  cg.fillStyle = sg;
  cg.fillRect(0, 0, S, S);
  // 2) sunlit tops: the same puffs, smaller and lifted, in white
  cg.globalCompositeOperation = 'source-atop';
  for (const [dx, dy, rr, v] of LAYOUT) place(dx - 0.05, dy, rr, v, 0.7, -rr * R * 0.32);
  // 3) a warm rim of light along the top left
  const rg = cg.createLinearGradient(ox - R, oy - R, ox + R * 0.3, oy);
  rg.addColorStop(0, 'rgba(255,236,200,0.55)');
  rg.addColorStop(1, 'rgba(255,236,200,0)');
  cg.fillStyle = rg;
  cg.fillRect(0, 0, S, S);
  cg.globalCompositeOperation = 'source-over';
  g.save();
  g.globalAlpha = alpha;
  g.drawImage(c, 0, 0, S, S, x - ox, y - oy, S, S);
  g.restore();
}

export type CloudFace = 'happy' | 'wow' | 'sleepy' | 'squeeze' | 'love' | 'sad' | 'dizzy';

/**
 * No cartoon face: the cloud's mood shows the way a real cloud's would,
 * as light glowing inside it (warm when happy, rosy when it loves you,
 * bright when surprised, none when sad).
 */
export function drawCloudMood(g: CanvasRenderingContext2D, x: number, y: number, R: number, face: CloudFace, t: number, alpha: number) {
  const col = face === 'love' || face === 'squeeze' ? '255,170,200' : face === 'wow' ? '255,255,255' : face === 'happy' ? '255,236,190' : face === 'dizzy' ? '220,200,255' : null;
  if (!col) return;
  const k = (face === 'love' || face === 'squeeze' ? 0.5 : 0.32) * (0.85 + 0.15 * Math.sin(t * 2.2)) * alpha;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y + R * 0.05, 0, x, y + R * 0.05, R * 0.85);
  gr.addColorStop(0, `rgba(${col},${k})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y + R * 0.05, R * 0.85, 0, TAU);
  g.fill();
  g.restore();
}

const bowCache = new Map<number, HTMLCanvasElement>();
/** the rainbow, painted once per radius bucket (blurred offscreen, never on the live canvas) */
function bowSprite(r: number): HTMLCanvasElement {
  const key = Math.max(16, Math.round(r / 12) * 12);
  const hit = bowCache.get(key);
  if (hit) return hit;
  const bands = ['#ff3b3b', '#ff9a2e', '#ffe14d', '#4cd964', '#3fa9ff', '#5a5cff', '#a35bff'];
  const w = key * 0.035;
  const outer = key * 1.3 + bands.length * w * 1.3 + w * 2;
  const S = Math.ceil(outer * 2 + 8);
  const [raw, rg] = makeCanvas(S, S);
  const cx = S / 2;
  rg.lineCap = 'butt';
  bands.forEach((col, i) => {
    rg.globalAlpha = 0.55;
    rg.strokeStyle = col;
    rg.lineWidth = w * 1.25;
    rg.beginPath();
    rg.arc(cx, cx, key - i * w, 0, TAU);
    rg.stroke();
  });
  // the secondary bow: reversed colours, wider, much fainter
  bands.forEach((col, i) => {
    rg.globalAlpha = 0.14;
    rg.strokeStyle = col;
    rg.lineWidth = w * 1.6;
    rg.beginPath();
    rg.arc(cx, cx, key * 1.3 + i * w * 1.3, 0, TAU);
    rg.stroke();
  });
  const [c, g] = makeCanvas(S, S);
  g.filter = `blur(${Math.max(1, w * 0.35)}px)`;
  g.drawImage(raw, 0, 0);
  bowCache.set(key, c);
  if (bowCache.size > 24) bowCache.delete(bowCache.keys().next().value!);
  return c;
}

/** a real rainbow: soft spectral bands (screen-blended) and a faint secondary bow, between angles a0..a1 */
export function drawRainbow(g: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number, alpha: number) {
  if (alpha <= 0.01) return;
  const spr = bowSprite(r);
  const k = r / Math.max(16, Math.round(r / 12) * 12);
  const S = spr.width * k;
  g.save();
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, S, a0, a1);
  g.closePath();
  g.clip();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = alpha;
  g.drawImage(spr, x - S / 2, y - S / 2, S, S);
  g.restore();
}

const dropCache = new Map<string, HTMLCanvasElement>();
/** a glassy heart-shaped raindrop (64px): clear water with a pink tint, highlight and refraction edge */
export function heartDrop(tint = '#ff9cc0'): HTMLCanvasElement {
  const hit = dropCache.get(tint);
  if (hit) return hit;
  const N = 64;
  const [c, g] = makeCanvas(N, N);
  const p = new Path2D();
  p.moveTo(32, 54);
  p.bezierCurveTo(6, 36, 8, 12, 22, 12);
  p.bezierCurveTo(28, 12, 31, 16, 32, 20);
  p.bezierCurveTo(33, 16, 36, 12, 42, 12);
  p.bezierCurveTo(56, 12, 58, 36, 32, 54);
  p.closePath();
  const gr = g.createRadialGradient(36, 38, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.35)');
  gr.addColorStop(0.6, `${tint}66`);
  gr.addColorStop(1, `${tint}dd`);
  g.fillStyle = gr;
  g.fill(p);
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 1.5;
  g.stroke(p);
  // highlight
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath();
  g.ellipse(21, 21, 4, 6, -0.6, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath();
  g.arc(40, 42, 2.5, 0, TAU);
  g.fill();
  dropCache.set(tint, c);
  return c;
}
