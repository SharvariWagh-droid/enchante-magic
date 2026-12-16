// Dev tool: draws Pip large, in every mood and at in-app size, to compare with
// docs/reference/pip-reference.webp.
import { drawPip, type PipMood } from '../src/show/fairy/pipArt';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const dpr = 2;
canvas.width = 1400 * dpr;
canvas.height = 900 * dpr;
canvas.style.width = '1400px';
const g = canvas.getContext('2d')!;
g.scale(dpr, dpr);
const bg = g.createLinearGradient(0, 0, 0, 900);
bg.addColorStop(0, '#2f5a3c');
bg.addColorStop(1, '#173023');
g.fillStyle = bg;
g.fillRect(0, 0, 1400, 900);
const pose = (mood: PipMood, extra: Partial<Parameters<typeof drawPip>[3]> = {}) => ({
  now: 0.6, flap: 0.4, sitting: 0, mood, blink: false, laughing: false, lx: 0, ly: 0, raised: false, ...extra,
});
const at = (x: number, y: number, S: number, p: ReturnType<typeof pose>) => {
  g.save();
  g.translate(x, y);
  drawPip(g, S, dpr, p);
  g.restore();
};
at(330, 450, 760, pose('happy'));
const moods: PipMood[] = ['happy', 'excited', 'surprised', 'laughing', 'worried', 'sly', 'helpful', 'sleepy'];
moods.forEach((m, i) => at(760 + (i % 4) * 160, 150 + Math.floor(i / 4) * 230, 200, pose(m, { laughing: m === 'laughing', raised: m === 'excited' })));
// in-app sizes
[60, 80, 100, 118].forEach((S, i) => at(800 + i * 140, 700, S, pose('happy', { flap: i })));
at(800 + 4 * 140, 700, 90, pose('happy', { sitting: 1 }));
document.title = 'ready';
