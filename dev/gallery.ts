// Dev tool: renders every flower species at several bloom stages.
import { SPECIES } from '../src/effects/flowers/species';
import { drawFlowerAt } from '../src/effects/flowers/FlowerRenderer';

const params = new URLSearchParams(location.search);
const stages = (params.get('stages') ?? '0,0.5,1').split(',').map(Number);
const cell = Number(params.get('cell') ?? 170);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const only = params.get('only');
const list = only ? SPECIES.filter((s) => only.split(',').includes(s.id)) : SPECIES;
const cols = list.length;
canvas.width = cols * cell;
canvas.height = stages.length * cell + 30;
const g = canvas.getContext('2d')!;
g.fillStyle = '#120a24';
g.fillRect(0, 0, canvas.width, canvas.height);
list.forEach((sp, i) => {
  g.fillStyle = '#f7e7c4';
  g.font = '12px Georgia';
  g.textAlign = 'center';
  g.fillText(sp.name, i * cell + cell / 2, 18);
  stages.forEach((b, j) => {
    g.save();
    g.translate(i * cell + cell / 2, 30 + j * cell + cell * 0.5);
    drawFlowerAt(g, sp, cell * 0.3, { bloom: b, spin: 0.3, roll: 0, time: 0, stem: j === 0, detail: params.has('detail') });
    g.restore();
  });
});
document.title = 'ready';
