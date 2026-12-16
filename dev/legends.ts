// Dev tool: the Elemental Awakening legends, large, at several wing-beat phases.
import { drawAurelion, drawFlameTail } from '../src/show/awakening/aurelion';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const dpr = 2;
const W = 1400;
const H = 900;
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.style.width = `${W}px`;
const g = canvas.getContext('2d')!;
g.scale(dpr, dpr);
const bg = g.createLinearGradient(0, 0, 0, H);
bg.addColorStop(0, '#2a0b0b');
bg.addColorStop(1, '#0d0612');
g.fillStyle = bg;
g.fillRect(0, 0, W, H);
const which = new URLSearchParams(location.search).get('l') ?? 'aurelion';
if (which === 'aurelion') {
  // a hero pose with its tail along an arc
  const trail = Array.from({ length: 40 }, (_, i) => ({ x: 560 - i * 14, y: 360 + Math.sin(i * 0.12) * 50 + i * 3 }));
  drawFlameTail(g, trail, 700, 0.3);
  g.save();
  g.translate(560, 360);
  drawAurelion(g, 700, { t: 0.3, flap: -1.2, spread: 1, glow: 0.6 });
  g.restore();
  [-1.57, 0, 1.57, 3.14].forEach((flap, i) => {
    g.save();
    g.translate(1000 + (i % 2) * 220, 200 + Math.floor(i / 2) * 260);
    drawAurelion(g, 300, { t: i, flap, spread: 1, glow: 0.4 });
    g.restore();
  });
  // unfolding
  [0, 0.5].forEach((spread, i) => {
    g.save();
    g.translate(1000 + i * 220, 760);
    drawAurelion(g, 240, { t: 0, flap: -1.2, spread, glow: 0.3 });
    g.restore();
  });
}
document.title = 'ready';
