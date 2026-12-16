/**
 * The enchanted castle that appears behind you as the rose's petals fall:
 * a great hall at night, painted once per stage size (stone walls, three
 * tall gothic windows full of moonlight with a stained-glass rose window,
 * pillars, red velvet drapes, a marble floor with a red carpet, candelabras),
 * plus a few live layers each frame: candle flames that flicker, moonbeams,
 * and (when the spell is broken) every candle blazing warm gold.
 */
import { flameSprite, glowSprite } from '../../effects/sprites';
import { TAU, makeCanvas, seeded } from '../dragon/texture';

interface Castle {
  key: string;
  canvas: HTMLCanvasElement;
  candles: { x: number; y: number; s: number }[];
  windows: { x: number; top: number; bottom: number; w: number }[];
}

let cached: Castle | null = null;

export function castle(w: number, h: number): Castle {
  const key = `${Math.round(w)}x${Math.round(h)}`;
  if (cached && cached.key === key) return cached;
  const rnd = seeded(31);
  const [c, g] = makeCanvas(w, h);
  const u = Math.min(w, h);
  const floorY = h * 0.78;

  // stone walls
  const wall = g.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#07050f');
  wall.addColorStop(0.55, '#171028');
  wall.addColorStop(1, '#100b1b');
  g.fillStyle = wall;
  g.fillRect(0, 0, w, floorY);
  // masonry: offset rows of blocks, each a little different
  const bh = u * 0.06;
  for (let r = 0, y = 0; y < floorY; r++, y += bh) {
    const bw = u * 0.13;
    for (let x = -(r % 2) * bw * 0.5; x < w; x += bw) {
      const l = 14 + rnd() * 14;
      g.fillStyle = `rgba(${l + 10},${l},${l + 22},${0.35 + rnd() * 0.25})`;
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, y, w, 1.5);
  }

  // three tall gothic windows full of moonlight
  const windows = [
    { x: w * 0.5, top: h * 0.07, bottom: h * 0.6, w: w * 0.2 },
    { x: w * 0.2, top: h * 0.16, bottom: h * 0.56, w: w * 0.12 },
    { x: w * 0.8, top: h * 0.16, bottom: h * 0.56, w: w * 0.12 },
  ];
  for (const win of windows) gothicWindow(g, win, rnd);

  // pillars
  for (const px of [w * 0.06, w * 0.35, w * 0.65, w * 0.94]) {
    const pw = u * 0.07;
    const pg = g.createLinearGradient(px - pw / 2, 0, px + pw / 2, 0);
    pg.addColorStop(0, '#0a0712');
    pg.addColorStop(0.35, '#2e2442');
    pg.addColorStop(0.55, '#3a2f52');
    pg.addColorStop(1, '#0c0915');
    g.fillStyle = pg;
    g.fillRect(px - pw / 2, 0, pw, floorY);
    // fluting and a carved capital
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(px - pw / 2 + (pw * k) / 4, h * 0.12);
      g.lineTo(px - pw / 2 + (pw * k) / 4, floorY - u * 0.04);
      g.stroke();
    }
    g.fillStyle = '#2a2140';
    g.fillRect(px - pw * 0.7, h * 0.1, pw * 1.4, u * 0.03);
    g.fillRect(px - pw * 0.7, floorY - u * 0.04, pw * 1.4, u * 0.04);
  }

  // red velvet drapes at the sides
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : w;
    const dw = w * 0.13;
    const folds = 7;
    for (let k = 0; k < folds; k++) {
      const fx = x0 - side * ((k + 0.5) / folds) * dw;
      const fw = (dw / folds) * 1.5;
      const fg = g.createLinearGradient(fx - fw / 2, 0, fx + fw / 2, 0);
      fg.addColorStop(0, '#24030a');
      fg.addColorStop(0.45, '#8a1428');
      fg.addColorStop(0.6, '#a8203a');
      fg.addColorStop(1, '#2a040c');
      g.fillStyle = fg;
      g.beginPath();
      // gathered at a tie, then flaring to the floor
      const tieY = h * 0.46;
      const pull = side * (k / folds) * dw * 0.35;
      g.moveTo(fx - fw / 2, 0);
      g.lineTo(fx + fw / 2, 0);
      g.quadraticCurveTo(fx + fw / 2 + pull, tieY * 0.7, fx + fw * 0.2 + pull, tieY);
      g.quadraticCurveTo(fx + fw / 2 + pull * 0.4, floorY * 0.95, fx + fw * 0.6, h);
      g.lineTo(fx - fw * 0.6, h);
      g.quadraticCurveTo(fx - fw / 2 + pull * 0.4, floorY * 0.95, fx - fw * 0.2 + pull, tieY);
      g.quadraticCurveTo(fx - fw / 2 + pull, tieY * 0.7, fx - fw / 2, 0);
      g.fill();
    }
    // the gold tie
    g.fillStyle = '#c9973c';
    g.fillRect(side < 0 ? 0 : w - dw * 0.85, h * 0.455, dw * 0.85, u * 0.014);
  }
  // a valance across the top
  const val = g.createLinearGradient(0, 0, 0, h * 0.06);
  val.addColorStop(0, '#3a0610');
  val.addColorStop(1, '#7a1022');
  g.fillStyle = val;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  for (let k = 12; k >= 0; k--) {
    const x = (k / 12) * w;
    g.quadraticCurveTo(x + w / 24, h * 0.075, x, h * 0.04);
  }
  g.closePath();
  g.fill();

  // marble floor, with the moonlight's reflection, and a red carpet
  const fl = g.createLinearGradient(0, floorY, 0, h);
  fl.addColorStop(0, '#1c1428');
  fl.addColorStop(1, '#07050c');
  g.fillStyle = fl;
  g.fillRect(0, floorY, w, h - floorY);
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let k = -10; k <= 10; k++) {
    g.beginPath();
    g.moveTo(w / 2 + k * w * 0.04, floorY);
    g.lineTo(w / 2 + k * w * 0.16, h);
    g.stroke();
  }
  const refl = g.createLinearGradient(0, floorY, 0, h);
  refl.addColorStop(0, 'rgba(140,170,255,0.18)');
  refl.addColorStop(1, 'rgba(140,170,255,0)');
  g.fillStyle = refl;
  g.fillRect(w * 0.42, floorY, w * 0.16, h - floorY);
  g.fillStyle = '#5c0a18';
  g.beginPath();
  g.moveTo(w * 0.45, floorY);
  g.lineTo(w * 0.55, floorY);
  g.lineTo(w * 0.68, h);
  g.lineTo(w * 0.32, h);
  g.closePath();
  g.fill();
  g.strokeStyle = '#b8892e';
  g.lineWidth = u * 0.006;
  g.stroke();

  // candelabras (the flames are drawn live)
  const candles: Castle['candles'] = [];
  for (const cx of [w * 0.27, w * 0.73]) {
    const baseY = floorY + u * 0.02;
    const topY = h * 0.6;
    g.strokeStyle = '#a07a2c';
    g.lineWidth = u * 0.008;
    g.beginPath();
    g.moveTo(cx, baseY);
    g.lineTo(cx, topY);
    g.stroke();
    for (const dx of [-1, 0, 1]) {
      const x = cx + dx * u * 0.05;
      const y = topY - (dx === 0 ? u * 0.03 : 0);
      g.beginPath();
      g.moveTo(cx, topY + u * 0.02);
      g.quadraticCurveTo(x, topY + u * 0.02, x, y);
      g.stroke();
      g.fillStyle = '#efe4cf';
      g.fillRect(x - u * 0.007, y - u * 0.04, u * 0.014, u * 0.04);
      candles.push({ x, y: y - u * 0.045, s: u * 0.03 });
    }
  }

  // darken the edges
  const vg = g.createRadialGradient(w / 2, h * 0.45, u * 0.3, w / 2, h * 0.45, Math.hypot(w, h) * 0.6);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);

  cached = { key, canvas: c, candles, windows };
  return cached;
}

function gothicWindow(g: CanvasRenderingContext2D, win: { x: number; top: number; bottom: number; w: number }, rnd: () => number) {
  const { x, top, bottom, w } = win;
  const half = w / 2;
  const springY = top + w * 0.75;
  const arch = () => {
    g.beginPath();
    g.moveTo(x - half, bottom);
    g.lineTo(x - half, springY);
    g.quadraticCurveTo(x - half, top + w * 0.15, x, top);
    g.quadraticCurveTo(x + half, top + w * 0.15, x + half, springY);
    g.lineTo(x + half, bottom);
    g.closePath();
  };
  // the glow of moonlight around it
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gl = g.createRadialGradient(x, (top + bottom) / 2, 0, x, (top + bottom) / 2, w * 1.6);
  gl.addColorStop(0, 'rgba(90,120,220,0.25)');
  gl.addColorStop(1, 'rgba(90,120,220,0)');
  g.fillStyle = gl;
  g.fillRect(x - w * 1.6, top - w, w * 3.2, bottom - top + w * 2);
  g.restore();
  // night sky through the glass
  g.save();
  arch();
  g.clip();
  const sky = g.createLinearGradient(0, top, 0, bottom);
  sky.addColorStop(0, '#1a2656');
  sky.addColorStop(0.6, '#3a5098');
  sky.addColorStop(1, '#6f86c8');
  g.fillStyle = sky;
  g.fillRect(x - half, top, w, bottom - top);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
    g.fillRect(x - half + rnd() * w, top + rnd() * (bottom - top) * 0.7, 1.3, 1.3);
  }
  // the moon, in the big window
  if (w > 100) {
    const mg = g.createRadialGradient(x + w * 0.15, top + w * 0.55, 0, x + w * 0.15, top + w * 0.55, w * 0.16);
    mg.addColorStop(0, '#fffdf2');
    mg.addColorStop(0.7, '#e8ecff');
    mg.addColorStop(1, 'rgba(232,236,255,0)');
    g.fillStyle = mg;
    g.beginPath();
    g.arc(x + w * 0.15, top + w * 0.55, w * 0.16, 0, TAU);
    g.fill();
  }
  // stained glass in the arch: a round rose window
  const rr = w * 0.3;
  const ry = top + w * 0.42;
  const colours = ['rgba(200,30,60,0.55)', 'rgba(40,80,200,0.5)', 'rgba(230,180,50,0.5)', 'rgba(120,40,160,0.5)'];
  for (let k = 0; k < 12; k++) {
    g.fillStyle = colours[k % 4];
    g.beginPath();
    g.moveTo(x, ry);
    g.arc(x, ry, rr, (k / 12) * TAU, ((k + 1) / 12) * TAU);
    g.closePath();
    g.fill();
  }
  g.restore();
  // stone tracery: frame, mullions, the rose's spokes
  g.strokeStyle = '#0c0814';
  g.lineWidth = Math.max(2, w * 0.035);
  arch();
  g.stroke();
  g.lineWidth = Math.max(1.5, w * 0.02);
  for (const k of [-1, 0, 1]) {
    g.beginPath();
    g.moveTo(x + k * half * 0.5, springY + w * 0.1);
    g.lineTo(x + k * half * 0.5, bottom);
    g.stroke();
  }
  for (let yy = springY + w * 0.5; yy < bottom; yy += w * 0.45) {
    g.beginPath();
    g.moveTo(x - half, yy);
    g.lineTo(x + half, yy);
    g.stroke();
  }
  g.beginPath();
  g.arc(x, ry, rr, 0, TAU);
  g.stroke();
  for (let k = 0; k < 12; k++) {
    g.beginPath();
    g.moveTo(x, ry);
    g.lineTo(x + Math.cos((k / 12) * TAU) * rr, ry + Math.sin((k / 12) * TAU) * rr);
    g.stroke();
  }
  // a deep sill
  g.fillStyle = '#1c1428';
  g.fillRect(x - half * 1.15, bottom, w * 1.15, w * 0.06);
}

/** draw the castle (k = 0..1 how far it has appeared; lit = 0..1 the spell broken, every candle ablaze) */
export function drawCastle(g: CanvasRenderingContext2D, w: number, h: number, t: number, k: number, lit: number) {
  if (k <= 0.01) return;
  const c = castle(w, h);
  g.save();
  g.globalAlpha = k;
  g.drawImage(c.canvas, 0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  // moonbeams falling through the windows
  for (const win of c.windows) {
    const sway = Math.sin(t * 0.3 + win.x) * 0.02;
    const bg = g.createLinearGradient(win.x, win.top, win.x + w * 0.1, h);
    bg.addColorStop(0, `rgba(150,180,255,${0.1 * k})`);
    bg.addColorStop(1, 'rgba(150,180,255,0)');
    g.globalAlpha = 1;
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(win.x - win.w * 0.4, win.top + win.w * 0.5);
    g.lineTo(win.x + win.w * 0.4, win.top + win.w * 0.5);
    g.lineTo(win.x + win.w * 1.4 + w * sway, h);
    g.lineTo(win.x - win.w * 0.2 + w * sway, h);
    g.closePath();
    g.fill();
  }
  // candle flames, flickering
  for (let i = 0; i < c.candles.length; i++) {
    const cd = c.candles[i];
    const fl = 0.85 + 0.15 * Math.sin(t * 11 + i * 2.1) + 0.08 * Math.sin(t * 23 + i);
    const s = cd.s * fl * (1 + lit * 0.4);
    g.globalAlpha = k;
    g.drawImage(flameSprite('#ffb347'), cd.x - s / 2, cd.y - s * 0.75, s, s * 1.3);
    g.globalAlpha = k * (0.35 + 0.4 * lit) * fl;
    const hr = cd.s * (3 + lit * 3);
    g.drawImage(glowSprite('#ffb347'), cd.x - hr, cd.y - hr, hr * 2, hr * 2);
  }
  // the spell broken: warm golden light fills the hall
  if (lit > 0.01) {
    g.globalAlpha = lit * 0.35 * k;
    const wg = g.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.7);
    wg.addColorStop(0, 'rgba(255,200,120,0.6)');
    wg.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = wg;
    g.fillRect(0, 0, w, h);
  }
  g.restore();
}
