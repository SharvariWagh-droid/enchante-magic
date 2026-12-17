/**
 * The Friendly Cloud's art: a soft, real-looking cumulus built from lumpy
 * puffs (each puff a cauliflower of small blobs), shaded like a real cloud —
 * a grey-blue underside in its own shadow, sunlit white tops, a warm rim of
 * light — breathing gently; a sweet face on it (glossy eyes that blink, a
 * mouth, blush) with expressions; a real rainbow (soft spectral bands, a
 * faint secondary bow); and glassy heart-shaped raindrops.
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

/** the face, centred at (x, y); `look` is where the eyes look (-1..1), `blink` 0 open … 1 shut */
export function drawCloudFace(g: CanvasRenderingContext2D, x: number, y: number, R: number, face: CloudFace, look: { x: number; y: number }, blink: number, t: number, alpha: number) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y + R * 0.08);
  const ex = R * 0.26;
  const er = R * 0.085;
  // blush
  for (const sd of [-1, 1]) {
    const bg = g.createRadialGradient(sd * R * 0.42, R * 0.13, 0, sd * R * 0.42, R * 0.13, R * 0.16);
    bg.addColorStop(0, face === 'love' ? 'rgba(255,110,150,0.65)' : 'rgba(255,140,170,0.5)');
    bg.addColorStop(1, 'rgba(255,140,170,0)');
    g.fillStyle = bg;
    g.beginPath();
    g.arc(sd * R * 0.42, R * 0.13, R * 0.16, 0, TAU);
    g.fill();
  }
  g.lineCap = 'round';
  g.strokeStyle = '#3a3550';
  g.fillStyle = '#2c2840';
  g.lineWidth = Math.max(1.5, R * 0.035);
  for (const sd of [-1, 1]) {
    const cx = sd * ex;
    if (face === 'squeeze') {
      // > <
      g.beginPath();
      g.moveTo(cx - sd * er, -er);
      g.lineTo(cx + sd * er * 0.6, 0);
      g.lineTo(cx - sd * er, er);
      g.stroke();
    } else if (face === 'happy' && blink > 0.5) {
      g.beginPath();
      g.arc(cx, er * 0.4, er, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    } else if (face === 'love') {
      // heart eyes
      g.fillStyle = '#ff4f7e';
      const s = er * 1.3;
      g.beginPath();
      g.moveTo(cx, s * 0.7);
      g.bezierCurveTo(cx - s * 1.3, -s * 0.1, cx - s * 0.5, -s * 1.1, cx, -s * 0.35);
      g.bezierCurveTo(cx + s * 0.5, -s * 1.1, cx + s * 1.3, -s * 0.1, cx, s * 0.7);
      g.fill();
      g.fillStyle = '#2c2840';
    } else if (face === 'dizzy') {
      g.beginPath();
      for (let a = 0; a < TAU * 1.6; a += 0.3) {
        const r = (a / (TAU * 1.6)) * er * 1.1;
        const px = cx + Math.cos(a + t * 6 * sd) * r;
        const py = Math.sin(a + t * 6 * sd) * r;
        if (a === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    } else {
      // glossy eyes (with a lid for blinking or sleepiness)
      const big = face === 'wow' ? 1.3 : 1;
      const lid = face === 'sleepy' ? Math.max(blink, 0.55) : blink;
      const h = er * big * (1 - lid * 0.92);
      g.fillStyle = '#2c2840';
      g.beginPath();
      g.ellipse(cx + look.x * er * 0.3, look.y * er * 0.3, er * 0.85 * big, Math.max(0.6, h), 0, 0, TAU);
      g.fill();
      if (h > er * 0.4) {
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.beginPath();
        g.arc(cx + look.x * er * 0.3 - er * 0.28, look.y * er * 0.3 - h * 0.38, er * 0.28 * big, 0, TAU);
        g.fill();
        g.beginPath();
        g.arc(cx + look.x * er * 0.3 + er * 0.25, look.y * er * 0.3 + h * 0.3, er * 0.12 * big, 0, TAU);
        g.fill();
      }
      if (face === 'sad') {
        g.beginPath();
        g.moveTo(cx - sd * er * 1.1, -er * 1.5);
        g.lineTo(cx + sd * er * 0.6, -er * 1.9);
        g.stroke();
      }
    }
  }
  // mouth
  const my = R * 0.17;
  g.beginPath();
  if (face === 'wow') {
    g.fillStyle = '#5a2c40';
    g.ellipse(0, my + R * 0.02, R * 0.06, R * 0.075, 0, 0, TAU);
    g.fill();
  } else if (face === 'sad') {
    g.arc(0, my + R * 0.1, R * 0.08, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  } else if (face === 'sleepy') {
    g.ellipse(0, my, R * 0.035, R * 0.025, 0, 0, TAU);
    g.stroke();
  } else if (face === 'squeeze' || face === 'love' || face === 'happy') {
    // an open smile with a little tongue
    g.fillStyle = '#5a2c40';
    g.moveTo(-R * 0.1, my - R * 0.01);
    g.quadraticCurveTo(0, my + R * 0.16, R * 0.1, my - R * 0.01);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff8fa6';
    g.beginPath();
    g.ellipse(0, my + R * 0.06, R * 0.045, R * 0.025, 0, 0, TAU);
    g.fill();
  } else {
    g.moveTo(-R * 0.08, my);
    g.quadraticCurveTo(0, my + R * 0.08, R * 0.08, my);
    g.stroke();
  }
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
