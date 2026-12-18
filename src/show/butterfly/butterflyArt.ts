/**
 * Realistic butterflies, painted once per species (top-down, wings spread)
 * from the real insects' wing shapes and patterns: radiating veins, the
 * discal cell, dark margins with rows of white spots, scale texture, a soft
 * sheen, a furry thorax, a segmented abdomen and clubbed antennae.
 *
 *   Monarch           Danaus plexippus
 *   Blue Morpho       Morpho peleides (iridescent)
 *   Tiger Swallowtail Papilio glaucus (tails)
 *   Painted Lady      Vanessa cardui
 *   Zebra Longwing    Heliconius charithonia (long narrow wings)
 *   Glasswing         Greta oto (transparent wings)
 */
import { grain, makeCanvas, seeded } from '../dragon/texture';

export type SpeciesId = 'monarch' | 'morpho' | 'swallowtail' | 'painted-lady' | 'zebra' | 'glasswing';
export const SPECIES_IDS: SpeciesId[] = ['monarch', 'morpho', 'swallowtail', 'painted-lady', 'zebra', 'glasswing'];
/** a glow colour per species, for the magical trail */
export const SPECIES_GLOW: Record<SpeciesId, string> = {
  monarch: '#ffb347',
  morpho: '#5ec8ff',
  swallowtail: '#ffe066',
  'painted-lady': '#ffb38a',
  zebra: '#fff3a0',
  glasswing: '#e8f4ff',
};

const S = 200;
const C = S / 2;

interface Shape {
  fore: Path2D;
  hind: Path2D;
  /** where the veins end on the outer margins (right side, sprite coords relative to the body) */
  foreTips: [number, number][];
  hindTips: [number, number][];
}

function shapeFor(id: SpeciesId): Shape {
  const fore = new Path2D();
  const hind = new Path2D();
  if (id === 'zebra') {
    // long, narrow, rounded wings
    fore.moveTo(3, -6);
    fore.bezierCurveTo(30, -30, 72, -52, 90, -50);
    fore.bezierCurveTo(98, -44, 92, -32, 80, -26);
    fore.bezierCurveTo(56, -14, 24, -2, 3, 0);
    fore.closePath();
    hind.moveTo(3, 2);
    hind.bezierCurveTo(30, 0, 66, 4, 70, 14);
    hind.bezierCurveTo(70, 26, 40, 34, 18, 30);
    hind.bezierCurveTo(8, 26, 3, 14, 3, 4);
    hind.closePath();
    return { fore, hind, foreTips: [[88, -48], [86, -38], [78, -28], [62, -20], [44, -12]], hindTips: [[68, 12], [62, 22], [46, 30], [28, 31]] };
  }
  if (id === 'swallowtail') {
    fore.moveTo(3, -6);
    fore.bezierCurveTo(20, -50, 60, -64, 84, -58);
    fore.bezierCurveTo(80, -40, 72, -22, 62, -6);
    fore.bezierCurveTo(40, -2, 20, 0, 3, -1);
    fore.closePath();
    hind.moveTo(3, 1);
    hind.bezierCurveTo(30, -2, 58, 2, 62, 14);
    hind.bezierCurveTo(60, 26, 50, 36, 42, 42);
    // the tail
    hind.lineTo(44, 66);
    hind.quadraticCurveTo(39, 70, 35, 64);
    hind.lineTo(32, 46);
    hind.bezierCurveTo(22, 50, 10, 44, 6, 30);
    hind.bezierCurveTo(3, 20, 3, 10, 3, 3);
    hind.closePath();
    return { fore, hind, foreTips: [[82, -56], [80, -46], [74, -34], [68, -20], [62, -8], [40, -3]], hindTips: [[60, 12], [56, 26], [44, 40], [38, 62], [22, 48], [10, 40]] };
  }
  // the classic nymphalid outline (monarch, morpho, painted lady, glasswing)
  const tall = id === 'glasswing' ? 1.08 : 1;
  fore.moveTo(3, -6);
  fore.bezierCurveTo(18, -46 * tall, 56, -70 * tall, 84, -64 * tall);
  fore.bezierCurveTo(90, -58 * tall, 86, -44 * tall, 80, -34);
  fore.bezierCurveTo(74, -22, 70, -10, 64, -4);
  fore.bezierCurveTo(42, 0, 20, 0, 3, -1);
  fore.closePath();
  hind.moveTo(3, 1);
  hind.bezierCurveTo(30, -4, 66, 0, 70, 16);
  hind.bezierCurveTo(72, 34, 56, 52, 36, 56);
  hind.bezierCurveTo(18, 58, 6, 40, 4, 24);
  hind.bezierCurveTo(3, 14, 3, 8, 3, 3);
  hind.closePath();
  return {
    fore,
    hind,
    foreTips: [[84, -62], [86, -50], [80, -36], [72, -20], [64, -6], [44, -2]],
    hindTips: [[68, 12], [70, 26], [62, 42], [48, 52], [32, 56], [14, 48]],
  };
}

/** veins: from the wing base through the discal cell to the margin */
function veins(g: CanvasRenderingContext2D, tips: [number, number][], base: [number, number], cell: [number, number], color: string, width: number) {
  g.strokeStyle = color;
  g.lineCap = 'round';
  for (const [x, y] of tips) {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(base[0], base[1]);
    g.quadraticCurveTo(cell[0], cell[1], x, y);
    g.stroke();
  }
  // the discal cell outline
  g.lineWidth = width * 0.9;
  g.beginPath();
  g.moveTo(base[0], base[1]);
  g.lineTo(cell[0], cell[1] - 6);
  g.lineTo(cell[0] + 6, cell[1] + 4);
  g.lineTo(base[0], base[1] + 2);
  g.stroke();
}

/** a dark border band along the outer margin with white spots inside it */
function border(g: CanvasRenderingContext2D, wing: Path2D, color: string, width: number, spots: [number, number, number][], spotColor = '#ffffff') {
  g.save();
  g.clip(wing);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke(wing);
  g.fillStyle = spotColor;
  for (const [x, y, r] of spots) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** spots along a margin: n points between two of its corners, set `inset` px inward */
function marginSpots(a: [number, number], b: [number, number], n: number, r: number, inset: [number, number]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out.push([a[0] + (b[0] - a[0]) * t + inset[0], a[1] + (b[1] - a[1]) * t + inset[1], r * (0.75 + 0.5 * ((i * 7) % 3) / 2)]);
  }
  return out;
}

function paintWings(g: CanvasRenderingContext2D, id: SpeciesId, sh: Shape) {
  const { fore, hind } = sh;
  const fill = (p: Path2D, stops: [number, string][], r = 90) => {
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, r);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr;
    g.fill(p);
  };
  switch (id) {
    case 'monarch': {
      fill(hind, [[0, '#7a3208'], [0.25, '#d9620f'], [0.7, '#f0861c'], [1, '#f6a03a']]);
      fill(fore, [[0, '#7a3208'], [0.3, '#dc6a12'], [0.75, '#f08a22'], [1, '#f7a540']]);
      g.save();
      g.clip(fore);
      veins(g, sh.foreTips, [3, -3], [40, -20], '#1a0d06', 3.2);
      // the black apex with white and orange spots
      g.fillStyle = '#140904';
      g.beginPath();
      g.ellipse(78, -54, 22, 16, -0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f9c27a';
      for (const [x, y] of [[66, -52], [72, -46], [62, -44]]) {
        g.beginPath();
        g.ellipse(x, y, 3.2, 2.2, -0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      border(g, fore, '#140904', 14, [...marginSpots([82, -60], [66, -6], 7, 1.6, [-3, 0]), ...marginSpots([82, -60], [66, -6], 6, 1.2, [-7, 2]), ...marginSpots([10, -36], [70, -66], 6, 1.3, [2, 4])]);
      g.save();
      g.clip(hind);
      veins(g, sh.hindTips, [3, 2], [30, 14], '#1a0d06', 3);
      g.restore();
      border(g, hind, '#140904', 12, [...marginSpots([70, 18], [16, 52], 9, 1.5, [-4, -3]), ...marginSpots([70, 18], [16, 52], 8, 1.2, [-8, -6])]);
      break;
    }
    case 'morpho': {
      const blue: [number, string][] = [[0, '#0b1a4a'], [0.2, '#1240b8'], [0.55, '#1f7af0'], [0.8, '#4cc2ff'], [1, '#2a5fd0']];
      fill(hind, blue, 80);
      fill(fore, blue, 88);
      g.save();
      g.clip(fore);
      veins(g, sh.foreTips, [3, -3], [40, -20], 'rgba(5,15,50,0.55)', 1.4);
      g.restore();
      border(g, fore, '#06070d', 20, [...marginSpots([84, -60], [70, -14], 4, 2.2, [-6, 0]), [76, -54, 2.6], [64, -60, 2]]);
      border(g, fore, '#06070d', 6, []);
      g.save();
      g.clip(hind);
      veins(g, sh.hindTips, [3, 2], [30, 14], 'rgba(5,15,50,0.55)', 1.3);
      g.restore();
      border(g, hind, '#06070d', 12, marginSpots([70, 20], [20, 54], 5, 1.7, [-4, -3]));
      break;
    }
    case 'swallowtail': {
      const yel: [number, string][] = [[0, '#6b5410'], [0.25, '#e9c434'], [0.7, '#f7dc55'], [1, '#fbe679']];
      fill(hind, yel, 80);
      fill(fore, yel, 90);
      g.save();
      g.clip(fore);
      // the tiger stripes
      g.fillStyle = '#16120a';
      for (const [x, w] of [[14, 5], [30, 4], [46, 5], [60, 3]] as const) {
        g.beginPath();
        g.moveTo(x - 1, -70);
        g.lineTo(x + w, -70);
        g.lineTo(x + w * 0.5 + 3, -12 - x * 0.3);
        g.lineTo(x, -14 - x * 0.3);
        g.closePath();
        g.fill();
      }
      veins(g, sh.foreTips, [3, -3], [38, -22], '#16120a', 1.8);
      g.restore();
      border(g, fore, '#16120a', 13, marginSpots([82, -54], [62, -8], 7, 2.2, [-3, 0]), '#f7dc55');
      g.save();
      g.clip(hind);
      g.fillStyle = '#16120a';
      g.fillRect(0, 0, 9, 60);
      veins(g, sh.hindTips, [3, 2], [28, 12], '#16120a', 1.8);
      g.restore();
      border(g, hind, '#16120a', 15, [...marginSpots([60, 14], [30, 44], 5, 2.6, [-4, -2])], '#f7dc55');
      // blue scales and the orange eye-spot near the tail
      g.save();
      g.clip(hind);
      g.fillStyle = 'rgba(80,140,255,0.85)';
      for (const [x, y] of [[50, 30], [42, 38], [34, 42], [24, 42]]) {
        g.beginPath();
        g.ellipse(x, y, 3.4, 2.2, -0.6, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f08a22';
      g.beginPath();
      g.ellipse(14, 42, 4.5, 3.2, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      break;
    }
    case 'painted-lady': {
      fill(hind, [[0, '#4a2a18'], [0.3, '#c86a3a'], [0.75, '#f0956a'], [1, '#f3a57c']], 80);
      fill(fore, [[0, '#4a2a18'], [0.3, '#d0703e'], [0.7, '#f19a6c'], [1, '#f4ab82']], 90);
      g.save();
      g.clip(fore);
      // black apex with white spots, a black bar across the middle
      g.fillStyle = '#1b120d';
      g.beginPath();
      g.moveTo(44, -70);
      g.lineTo(96, -70);
      g.lineTo(96, -28);
      g.quadraticCurveTo(68, -40, 50, -50);
      g.closePath();
      g.fill();
      g.beginPath();
      g.ellipse(46, -22, 16, 7, -0.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fbf3ea';
      for (const [x, y, r] of [[66, -54, 4.5], [76, -48, 3], [80, -58, 2.6], [84, -42, 2.2], [58, -46, 2.4]]) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      veins(g, sh.foreTips, [3, -3], [40, -20], 'rgba(30,15,8,0.7)', 1.3);
      g.restore();
      border(g, fore, '#1b120d', 6, []);
      g.save();
      g.clip(hind);
      veins(g, sh.hindTips, [3, 2], [30, 14], 'rgba(30,15,8,0.7)', 1.2);
      // the row of small eye-spots
      for (let i = 0; i < 5; i++) {
        const x = 62 - i * 10;
        const y = 30 + i * 5;
        g.fillStyle = '#1b120d';
        g.beginPath();
        g.arc(x, y, 3.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#7aa7d8';
        g.beginPath();
        g.arc(x, y, 1.6, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      border(g, hind, '#1b120d', 9, marginSpots([70, 20], [18, 54], 7, 1.6, [-3, -2]), '#f4d6be');
      break;
    }
    case 'zebra': {
      g.fillStyle = '#0d0b10';
      g.fill(fore);
      g.fill(hind);
      g.save();
      g.clip(fore);
      g.strokeStyle = '#f6e27a';
      g.lineCap = 'round';
      g.lineWidth = 6;
      for (const [x0, y0, x1, y1] of [[10, -14, 70, -44], [18, -6, 86, -36], [40, -30, 80, -48]]) {
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
      g.restore();
      g.save();
      g.clip(hind);
      g.strokeStyle = '#f6e27a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(8, 10);
      g.lineTo(62, 12);
      g.stroke();
      g.fillStyle = '#f6e27a';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(60 - i * 8, 22 + i * 1.4, 1.5, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      break;
    }
    case 'glasswing': {
      // clear wings: a faint tint, brown veins and borders, a white bar on the forewing
      g.fillStyle = 'rgba(225,235,245,0.18)';
      g.fill(fore);
      g.fill(hind);
      g.save();
      g.clip(fore);
      veins(g, sh.foreTips, [3, -3], [40, -20], 'rgba(70,40,25,0.9)', 1.4);
      g.restore();
      border(g, fore, '#3d2416', 8, []);
      g.save();
      g.clip(fore);
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(60, -66);
      g.lineTo(78, -44);
      g.stroke();
      g.strokeStyle = '#3d2416';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(40, -2);
      g.lineTo(42, -24);
      g.stroke();
      g.restore();
      g.save();
      g.clip(hind);
      veins(g, sh.hindTips, [3, 2], [30, 14], 'rgba(70,40,25,0.9)', 1.3);
      g.restore();
      border(g, hind, '#3d2416', 7, []);
      break;
    }
  }
}

function paintBody(g: CanvasRenderingContext2D, id: SpeciesId) {
  const dark = id === 'swallowtail' || id === 'painted-lady' ? '#2a1d12' : '#121014';
  // abdomen: segmented, tapering
  const ag = g.createLinearGradient(-4, 0, 4, 0);
  ag.addColorStop(0, dark);
  ag.addColorStop(0.45, '#5a4a40');
  ag.addColorStop(1, dark);
  g.fillStyle = ag;
  g.beginPath();
  g.ellipse(0, 22, 3.6, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 0.7;
  for (let y = 6; y < 42; y += 4.5) {
    g.beginPath();
    g.moveTo(-3, y);
    g.quadraticCurveTo(0, y + 1.4, 3, y);
    g.stroke();
  }
  // thorax: furry
  const tg = g.createRadialGradient(-1, -6, 1, 0, -4, 8);
  tg.addColorStop(0, '#6a5a50');
  tg.addColorStop(1, dark);
  g.fillStyle = tg;
  g.beginPath();
  g.ellipse(0, -4, 5.2, 9, 0, 0, Math.PI * 2);
  g.fill();
  if (id === 'monarch') {
    g.fillStyle = '#ffffff';
    for (const [x, y] of [[-2, -8], [2, -8], [-2.5, -2], [2.5, -2]]) {
      g.beginPath();
      g.arc(x, y, 0.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  // head with eyes
  g.fillStyle = dark;
  g.beginPath();
  g.arc(0, -15, 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(160,150,140,0.5)';
  g.beginPath();
  g.arc(-2, -16, 1.3, 0, Math.PI * 2);
  g.arc(2, -16, 1.3, 0, Math.PI * 2);
  g.fill();
  // antennae with clubs
  g.strokeStyle = dark;
  g.lineWidth = 0.9;
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.moveTo(sd * 1.5, -18);
    g.quadraticCurveTo(sd * 6, -34, sd * 13, -40);
    g.stroke();
    g.fillStyle = dark;
    g.beginPath();
    g.ellipse(sd * 13.5, -40.5, 1.6, 2.4, sd * 0.7, 0, Math.PI * 2);
    g.fill();
  }
}

const cache = new Map<string, HTMLCanvasElement>();

/** the whole butterfly, wings spread, 200x200, body centred, head up */
export function butterflySprite(id: SpeciesId): HTMLCanvasElement {
  return paintButterfly(id, true);
}

/** the wings alone (for the 3D butterflies, which have a real body), same layout */
export function butterflyWings(id: SpeciesId): HTMLCanvasElement {
  return paintButterfly(id, false);
}

function paintButterfly(id: SpeciesId, body: boolean): HTMLCanvasElement {
  const key = `${id}:${body}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, g] = makeCanvas(S, S);
  const sh = shapeFor(id);
  const rnd = seeded(id.length * 31);
  for (const side of [1, -1]) {
    // one side painted in its own layer, then mirrored onto the sprite
    const [lc, lg] = makeCanvas(S, S);
    lg.translate(C, C);
    paintWings(lg, id, sh);
    // scale texture: fine striations radiating from the body + grain
    lg.save();
    lg.globalCompositeOperation = 'source-atop';
    lg.strokeStyle = 'rgba(255,255,255,0.05)';
    lg.lineWidth = 0.6;
    for (let i = 0; i < 120; i++) {
      const a = -1.5 + rnd() * 2.9;
      const r0 = 10 + rnd() * 20;
      lg.beginPath();
      lg.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      lg.lineTo(Math.cos(a) * (r0 + 30 + rnd() * 40), Math.sin(a) * (r0 + 30 + rnd() * 40));
      lg.stroke();
    }
    // a soft sheen across the wings (light from the upper left)
    const sg = lg.createLinearGradient(0, -70, 40, 40);
    sg.addColorStop(0, id === 'morpho' ? 'rgba(180,240,255,0.35)' : 'rgba(255,255,255,0.16)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0)');
    sg.addColorStop(1, 'rgba(0,0,0,0.18)');
    lg.fillStyle = sg;
    lg.fillRect(-C, -C, S, S);
    lg.restore();
    grain(lg, id === 'glasswing' ? 0.1 : 0.32);
    // a fine dark outline
    lg.strokeStyle = id === 'glasswing' ? 'rgba(60,35,20,0.8)' : 'rgba(10,6,4,0.75)';
    lg.lineWidth = 0.9;
    lg.stroke(sh.fore);
    lg.stroke(sh.hind);
    g.save();
    g.translate(C, C);
    g.scale(side, 1);
    g.drawImage(lc, -C, -C);
    g.restore();
  }
  if (body) {
    g.save();
    g.translate(C, C);
    paintBody(g, id);
    g.restore();
  }
  cache.set(key, c);
  return c;
}
