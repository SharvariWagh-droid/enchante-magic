// Dev tool: renders the royal wand at several sizes, angles and reveal stages.
import { drawRoyalWand } from '../src/effects/wand/royalWand';

const canvas = document.getElementById('c') as HTMLCanvasElement;
canvas.width = 1200;
canvas.height = 760;
const g = canvas.getContext('2d')!;
g.fillStyle = '#1a0f2e';
g.fillRect(0, 0, canvas.width, canvas.height);
drawRoyalWand(g, { x: 300, y: 130 }, 0, 760, 1, 1, 0.3);
g.save();
g.translate(-1500, -40);
g.scale(2.5, 2.5);
drawRoyalWand(g, { x: 300, y: 130 }, 0, 760, 1, 1, 0.3);
g.restore();
drawRoyalWand(g, { x: 200, y: 330 }, -0.35, 420, 1, 1, 1.1, 1);
drawRoyalWand(g, { x: 760, y: 470 }, -1.1, 260, 1, 1, 2);
drawRoyalWand(g, { x: 950, y: 470 }, -2.2, 180, 1, 1, 2.5);
drawRoyalWand(g, { x: 150, y: 680 }, 0, 300, 0.35, 1, 0);
drawRoyalWand(g, { x: 600, y: 700 }, 0.2, 300, 0.75, 1, 0);
document.title = 'ready';
