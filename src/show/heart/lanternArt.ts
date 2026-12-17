/**
 * Real sky lanterns (Kongming lanterns), painted once per variant: a tall
 * rice-paper bag on a thin bamboo frame, glowing from the flame inside —
 * brightest near the open base, the warm light falling off toward the top —
 * with paper fibres, soft wrinkles, horizontal seams, faint vertical frame
 * ribs, the wire cross and the burning fuel cell at the bottom. A blurred
 * copy of each is kept for far lanterns (depth of field).
 */
import { makeCanvas, seeded } from '../dragon/texture';

export const LW = 120;
export const LH = 170;

interface Variant {
  /** paper colour in the light, mid, and at the top (in shadow) */
  hot: string;
  mid: string;
  top: string;
}

const VARIANTS: Variant[] = [
  { hot: '#fff1b8', mid: '#ff9a2e', top: '#8a2c0c' },
  { hot: '#fff4c8', mid: '#ffb347', top: '#93400f' },
  { hot: '#ffe9b0', mid: '#ff8a3a', top: '#7d2412' },
  { hot: '#fff0d0', mid: '#ff7b54', top: '#7a1f24' },
];
export const LANTERN_VARIANTS = VARIANTS.length;

const cache = new Map<string, HTMLCanvasElement>();

function outline(): Path2D {
  // wider at the top shoulder, tapering to the open base
  const p = new Path2D();
  const cx = LW / 2;
  p.moveTo(cx - 30, LH - 18);
  p.bezierCurveTo(cx - 44, LH * 0.62, cx - 52, LH * 0.3, cx - 48, 26);
  p.quadraticCurveTo(cx - 44, 10, cx, 8);
  p.quadraticCurveTo(cx + 44, 10, cx + 48, 26);
  p.bezierCurveTo(cx + 52, LH * 0.3, cx + 44, LH * 0.62, cx + 30, LH - 18);
  p.quadraticCurveTo(cx, LH - 12, cx - 30, LH - 18);
  p.closePath();
  return p;
}

function paint(vi: number): HTMLCanvasElement {
  const v = VARIANTS[vi % VARIANTS.length];
  const [c, g] = makeCanvas(LW, LH);
  const rnd = seeded(101 + vi * 7);
  const cx = LW / 2;
  const body = outline();
  // the paper lit from inside: hot at the base, falling off upward and to the sides
  const vg = g.createLinearGradient(0, LH - 14, 0, 6);
  vg.addColorStop(0, v.hot);
  vg.addColorStop(0.28, v.mid);
  vg.addColorStop(0.75, v.top);
  vg.addColorStop(1, '#3d1306');
  g.fillStyle = vg;
  g.fill(body);
  g.save();
  g.clip(body);
  // the flame's glow inside, a bright core low in the middle
  const rg = g.createRadialGradient(cx, LH - 30, 2, cx, LH - 40, 70);
  rg.addColorStop(0, 'rgba(255,250,220,0.95)');
  rg.addColorStop(0.35, 'rgba(255,200,110,0.55)');
  rg.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, LW, LH);
  // the sides are thicker paper seen edge-on: darker
  const sg = g.createLinearGradient(cx - 52, 0, cx + 52, 0);
  sg.addColorStop(0, 'rgba(60,15,0,0.55)');
  sg.addColorStop(0.22, 'rgba(60,15,0,0)');
  sg.addColorStop(0.78, 'rgba(60,15,0,0)');
  sg.addColorStop(1, 'rgba(60,15,0,0.6)');
  g.fillStyle = sg;
  g.fillRect(0, 0, LW, LH);
  // vertical frame ribs and the paper seams (seen as darker lines against the light)
  g.strokeStyle = 'rgba(90,30,5,0.35)';
  g.lineWidth = 1;
  for (const f of [-0.55, -0.18, 0.18, 0.55]) {
    g.beginPath();
    g.moveTo(cx + f * 46, 14);
    g.bezierCurveTo(cx + f * 54, LH * 0.35, cx + f * 46, LH * 0.65, cx + f * 32, LH - 16);
    g.stroke();
  }
  g.strokeStyle = 'rgba(110,40,8,0.22)';
  for (const y of [LH * 0.3, LH * 0.55, LH * 0.78]) {
    g.beginPath();
    g.moveTo(0, y + rnd() * 3);
    g.quadraticCurveTo(cx, y + 5, LW, y + rnd() * 3);
    g.stroke();
  }
  // soft wrinkles in the paper
  for (let i = 0; i < 26; i++) {
    const x = cx + (rnd() - 0.5) * 80;
    const y = 20 + rnd() * (LH - 50);
    const l = 6 + rnd() * 18;
    const a = Math.PI / 2 + (rnd() - 0.5) * 0.9;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,240,200,0.14)' : 'rgba(80,25,5,0.16)';
    g.lineWidth = 1 + rnd() * 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // rice-paper fibres
  const img = g.getImageData(0, 0, LW, LH);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) continue;
    const n = (rnd() - 0.5) * 10;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n * 0.9));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n * 0.7));
  }
  g.putImageData(img, 0, 0);
  g.restore();
  // a faint rim of light on the edges (translucent paper)
  g.strokeStyle = 'rgba(255,210,140,0.35)';
  g.lineWidth = 1.2;
  g.stroke(body);
  // the open base: a dark mouth, the bamboo ring, the wire cross and the fuel cell
  g.fillStyle = 'rgba(40,12,2,0.85)';
  g.beginPath();
  g.ellipse(cx, LH - 16, 30, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#6b4a2a';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(cx, LH - 16, 30, 6, 0, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(60,50,45,0.9)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(cx - 29, LH - 16);
  g.lineTo(cx + 29, LH - 16);
  g.moveTo(cx - 12, LH - 21);
  g.lineTo(cx + 12, LH - 11);
  g.stroke();
  g.fillStyle = '#e8dcc0';
  g.fillRect(cx - 5, LH - 19, 10, 6);
  return c;
}

/** a lantern sprite (LW x LH); `far` gives the blurred copy */
export function lanternSprite(vi: number, far = false): HTMLCanvasElement {
  const key = `${vi % VARIANTS.length}${far ? 'f' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let c = paint(vi);
  if (far) {
    const [b, g] = makeCanvas(LW, LH);
    g.filter = 'blur(3px)';
    g.drawImage(c, 0, 0);
    c = b;
  }
  cache.set(key, c);
  return c;
}

/** the flame inside, drawn live (it flickers): `k` 0..1 brightness */
export function drawFlame(g: CanvasRenderingContext2D, x: number, y: number, h: number, t: number, k: number) {
  const fl = 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.3);
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'lighter';
  const r = h * 0.5 * fl;
  const og = g.createRadialGradient(0, -r * 0.4, 0, 0, -r * 0.4, r * 1.6);
  og.addColorStop(0, `rgba(255,220,140,${0.8 * k})`);
  og.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = og;
  g.beginPath();
  g.arc(0, -r * 0.4, r * 1.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = `rgba(255,245,210,${0.95 * k})`;
  g.beginPath();
  g.moveTo(0, -h * fl);
  g.quadraticCurveTo(h * 0.28, -h * 0.3, 0, 0);
  g.quadraticCurveTo(-h * 0.28, -h * 0.3, 0, -h * fl);
  g.fill();
  g.fillStyle = `rgba(120,170,255,${0.6 * k})`;
  g.beginPath();
  g.ellipse(0, -h * 0.08, h * 0.1, h * 0.12, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
