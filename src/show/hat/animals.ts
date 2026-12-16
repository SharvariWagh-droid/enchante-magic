import { cachedSprite } from '../../effects/sprites';

/**
 * The Never-Ending Hat's animals: 19 cute, fluffy, chibi-style creatures.
 *
 * Everything is drawn in code (no pictures). Each animal's body, fur, ears
 * and markings are baked once into a sprite per size; every frame only
 * blits that sprite with squash-and-stretch and draws the parts that move
 * (eyes, mouth, tail, wings, trunk, spout).
 *
 * Local units: `u` = the animal's height. Origin at the feet, y up negative.
 */

export type AnimalId =
  | 'cat'
  | 'duck'
  | 'rabbit'
  | 'tiger'
  | 'panda'
  | 'bear'
  | 'dog'
  | 'pig'
  | 'frog'
  | 'monkey'
  | 'lion'
  | 'dinosaur'
  | 'elephant'
  | 'gorilla'
  | 'whale'
  | 'cow'
  | 'llama'
  | 'butterfly'
  | 'koala';

export type Motion = 'bounce' | 'hop' | 'waddle' | 'float' | 'stomp' | 'swing' | 'flutter';
type Ear = 'tri' | 'round' | 'long' | 'floppy' | 'side' | 'big-side' | 'koala' | 'banana' | 'pig' | 'none';
type Tail = 'curl' | 'long' | 'puff' | 'stub' | 'corkscrew' | 'tuft' | 'thick' | 'none';
type Feature =
  | 'stripes'
  | 'whiskers'
  | 'panda'
  | 'spots'
  | 'mane'
  | 'spikes'
  | 'trunk'
  | 'beak'
  | 'horns'
  | 'snout'
  | 'teeth'
  | 'tongue'
  | 'neck'
  | 'face'
  | 'wings'
  | 'brow'
  | 'frog'
  | 'bignose'
  | 'cheeks';

export interface AnimalDef {
  id: AnimalId;
  name: string;
  /** fur / skin colours: main, light (belly, muzzle), dark (shading), ear inside */
  fur: [string, string, string, string];
  ear: Ear;
  tail: Tail;
  motion: Motion;
  features: Feature[];
  /** fur roughness 0 (smooth skin) … 1 (very fluffy) */
  fluff: number;
  /** head size × */
  head?: number;
  /** custom body (not the chibi rig) */
  special?: 'whale' | 'butterfly';
  /** a one-line personality, used for its idle behaviour and the fairy */
  quirk: string;
}

export const ANIMALS: AnimalDef[] = [
  { id: 'cat', name: 'kitten', fur: ['#f4a259', '#ffe2c2', '#c96f2c', '#ffb3c1'], ear: 'tri', tail: 'curl', motion: 'bounce', features: ['stripes', 'whiskers', 'cheeks'], fluff: 0.8, quirk: 'chases sparkles' },
  { id: 'duck', name: 'duckling', fur: ['#ffd84d', '#fff3b0', '#e8b31c', '#ffd84d'], ear: 'none', tail: 'tuft', motion: 'waddle', features: ['beak', 'wings', 'cheeks'], fluff: 0.9, quirk: 'waddles and flaps' },
  { id: 'rabbit', name: 'bunny', fur: ['#fbf4f0', '#ffffff', '#d9cbc6', '#ffb6c8'], ear: 'long', tail: 'puff', motion: 'hop', features: ['teeth', 'whiskers', 'cheeks'], fluff: 1, quirk: 'hops everywhere' },
  { id: 'tiger', name: 'baby tiger', fur: ['#f28c28', '#fff4e0', '#b85a12', '#ffd1b0'], ear: 'round', tail: 'long', motion: 'bounce', features: ['stripes', 'whiskers'], fluff: 0.8, quirk: 'pounces' },
  { id: 'panda', name: 'panda', fur: ['#fbfbf7', '#ffffff', '#cfcfc8', '#2b2b30'], ear: 'round', tail: 'stub', motion: 'stomp', features: ['panda', 'cheeks'], fluff: 0.9, quirk: 'rolls around' },
  { id: 'bear', name: 'bear cub', fur: ['#9a6a43', '#e6c39a', '#6b4528', '#d9a77a'], ear: 'round', tail: 'stub', motion: 'stomp', features: ['bignose'], fluff: 0.9, quirk: 'waves hello' },
  { id: 'dog', name: 'puppy', fur: ['#e8c48f', '#fff1dc', '#b8925c', '#8a5a33'], ear: 'floppy', tail: 'curl', motion: 'bounce', features: ['tongue', 'bignose'], fluff: 0.7, quirk: 'wags its tail' },
  { id: 'pig', name: 'piglet', fur: ['#ffb7c9', '#ffd6e0', '#e88aa3', '#ff9bb5'], ear: 'pig', tail: 'corkscrew', motion: 'bounce', features: ['snout', 'cheeks'], fluff: 0.15, quirk: 'oinks happily' },
  { id: 'frog', name: 'froggy', fur: ['#7ed957', '#d8f7b0', '#4f9e32', '#7ed957'], ear: 'none', tail: 'none', motion: 'hop', features: ['frog', 'cheeks'], fluff: 0, quirk: 'jumps high' },
  { id: 'monkey', name: 'monkey', fur: ['#9b6b4a', '#f2d0b0', '#6a4530', '#f2c0a0'], ear: 'side', tail: 'long', motion: 'swing', features: ['face'], fluff: 0.7, quirk: 'swings its arms' },
  { id: 'lion', name: 'lion cub', fur: ['#f2c260', '#fff0c8', '#c48a2a', '#ffd9a8'], ear: 'round', tail: 'tuft', motion: 'bounce', features: ['mane', 'whiskers', 'bignose'], fluff: 0.8, quirk: 'shakes its mane' },
  { id: 'dinosaur', name: 'baby dinosaur', fur: ['#5fd3a8', '#d8fff0', '#2e9a74', '#5fd3a8'], ear: 'none', tail: 'thick', motion: 'stomp', features: ['spikes', 'cheeks'], fluff: 0, quirk: 'stomps proudly' },
  { id: 'elephant', name: 'baby elephant', fur: ['#a7b6d1', '#dde5f2', '#7686a6', '#f5b8c8'], ear: 'big-side', tail: 'stub', motion: 'stomp', features: ['trunk', 'cheeks'], fluff: 0.1, quirk: 'trumpets' },
  { id: 'gorilla', name: 'baby gorilla', fur: ['#4b4650', '#8f8694', '#2c2830', '#6e6570'], ear: 'side', tail: 'none', motion: 'stomp', features: ['face', 'brow'], fluff: 0.8, quirk: 'drums its chest' },
  { id: 'whale', name: 'little whale', fur: ['#5b8fe8', '#dcecff', '#3a64b8', '#5b8fe8'], ear: 'none', tail: 'none', motion: 'float', features: [], fluff: 0, special: 'whale', quirk: 'swims through the air' },
  { id: 'cow', name: 'calf', fur: ['#fbfaf6', '#ffd1dc', '#d8d4cc', '#ffb3c1'], ear: 'floppy', tail: 'tuft', motion: 'bounce', features: ['spots', 'horns', 'snout'], fluff: 0.4, quirk: 'chews happily' },
  { id: 'llama', name: 'llama', fur: ['#f3e6d0', '#fffaf0', '#cdb89a', '#e8c0a8'], ear: 'banana', tail: 'puff', motion: 'bounce', features: ['neck', 'cheeks'], fluff: 1, quirk: 'stretches its neck' },
  { id: 'butterfly', name: 'butterfly', fur: ['#ff8fd0', '#ffe9a8', '#8b5cf6', '#7fe3ff'], ear: 'none', tail: 'none', motion: 'flutter', features: [], fluff: 0, special: 'butterfly', quirk: 'flutters around' },
  { id: 'koala', name: 'koala', fur: ['#9ea3ad', '#e9ecf1', '#6f7480', '#f4f5f8'], ear: 'koala', tail: 'none', motion: 'bounce', features: ['bignose', 'cheeks'], fluff: 1, quirk: 'gives sleepy hugs' },
];

export const animalById = (id: AnimalId) => ANIMALS.find((a) => a.id === id)!;

// ------------------------------------------------------------ geometry
/** where the head sits (units of u, from the feet) */
export function headCenter(def: AnimalDef): { x: number; y: number; r: number } {
  const r = 0.3 * (def.head ?? 1);
  if (def.features.includes('neck')) return { x: 0.04, y: -0.98, r: r * 0.85 };
  return { x: 0, y: -0.68, r };
}

/** eye positions (local units) */
export function eyePositions(def: AnimalDef): { x: number; y: number; r: number }[] {
  if (def.special === 'whale') return [{ x: 0.3, y: -0.42, r: 0.05 }];
  if (def.special === 'butterfly') return [];
  const h = headCenter(def);
  if (def.features.includes('frog')) return [-1, 1].map((s) => ({ x: h.x + s * 0.15, y: h.y - h.r * 0.95, r: 0.075 }));
  const big = def.features.includes('panda') ? 0.06 : 0.07;
  return [-1, 1].map((s) => ({ x: h.x + s * h.r * 0.42, y: h.y + h.r * 0.02, r: big * (def.head ?? 1) }));
}

/** mouth position */
export function mouthPos(def: AnimalDef) {
  const h = headCenter(def);
  if (def.special === 'whale') return { x: 0.42, y: -0.32 };
  if (def.features.includes('beak')) return { x: h.x, y: h.y + h.r * 0.45 };
  if (def.features.includes('snout')) return { x: h.x, y: h.y + h.r * 0.62 };
  if (def.features.includes('trunk')) return { x: h.x + 0.08, y: h.y + h.r * 0.5 };
  return { x: h.x, y: h.y + h.r * 0.46 };
}

// ------------------------------------------------------------ seeded random
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/**
 * A fluffy blob: gradient-shaded ellipse with a fringe of fur strands and
 * soft inner strands. `fluff` 0 gives smooth skin.
 */
function furBlob(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, base: string, light: string, dark: string, fluff: number, u: number, seed: number) {
  const rand = rng(seed);
  const gr = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, Math.min(rx, ry) * 0.1, cx, cy, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, light);
  gr.addColorStop(0.45, base);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  if (fluff <= 0.05) {
    // smooth skin: a soft rim light instead of fur
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = u * 0.012;
    g.beginPath();
    g.ellipse(cx, cy, rx * 0.92, ry * 0.92, 0, Math.PI * 1.05, Math.PI * 1.55);
    g.stroke();
    return;
  }
  // fringe: short strands pointing outward, so the silhouette reads as fur
  const n = Math.round(60 + 70 * fluff);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.08;
    const ex = cx + Math.cos(a) * rx * 0.95;
    const ey = cy + Math.sin(a) * ry * 0.95;
    const len = u * (0.012 + 0.02 * fluff * (0.5 + rand()));
    const da = a + (rand() - 0.5) * 0.7;
    // lit from the top-left: strands there are lighter
    const lit = Math.cos(a + 2.3);
    g.strokeStyle = lit > 0.3 ? light : lit < -0.4 ? dark : base;
    g.lineWidth = u * (0.012 + 0.01 * rand());
    g.beginPath();
    g.moveTo(ex - Math.cos(a) * len * 0.6, ey - Math.sin(a) * len * 0.6);
    g.quadraticCurveTo(ex + Math.cos(da) * len * 0.5, ey + Math.sin(da) * len * 0.5, ex + Math.cos(da) * len, ey + Math.sin(da) * len);
    g.stroke();
  }
  // inner texture: soft strands following the surface
  g.globalAlpha = 0.22 * fluff;
  for (let i = 0; i < n * 0.8; i++) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand()) * 0.85;
    const x = cx + Math.cos(a) * rx * rr;
    const y = cy + Math.sin(a) * ry * rr;
    g.strokeStyle = rand() < 0.5 ? light : dark;
    g.lineWidth = u * 0.006;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * u * 0.025, y + Math.sin(a) * u * 0.025 + u * 0.01);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
}

/** sprite size relative to u, and where the feet are inside it */
export const SPRITE_W = 1.9;
export const SPRITE_H = 1.75;
export const SPRITE_FOOT_X = 0.95;
export const SPRITE_FOOT_Y = 1.6;

/** The baked body of one animal (everything but eyes, mouth and moving parts). */
export function animalSprite(def: AnimalDef, px: number) {
  const u = Math.max(24, Math.round(px / 8) * 8);
  return cachedSprite(`animal:${def.id}:${u}`, Math.ceil(u * SPRITE_W), (g) => {
    g.translate(u * SPRITE_FOOT_X, u * SPRITE_FOOT_Y);
    g.scale(u, u);
    const U = 1; // after scale(u) one local unit is u px
    if (def.special === 'whale') drawWhaleBody(g, def);
    else if (def.special !== 'butterfly') drawChibi(g, def, U);
  });
}

function drawChibi(g: CanvasRenderingContext2D, def: AnimalDef, u: number) {
  const [base, light, dark, inner] = def.fur;
  const f = (x: Feature) => def.features.includes(x);
  const h = headCenter(def);
  const seed = def.id.length * 977 + def.id.charCodeAt(0) * 31;
  const limb = f('panda') ? '#2b2b30' : dark;

  // ---- tail (behind)
  drawTail(g, def, u);
  // ---- feet
  for (const s of [-1, 1]) ellipse(g, s * 0.14, -0.04, 0.1, 0.06, limb);
  // ---- body
  if (f('neck')) {
    furBlob(g, 0, -0.32, 0.3, 0.26, base, light, dark, def.fluff, u, seed);
    // long fluffy neck
    furBlob(g, 0.03, -0.62, 0.11, 0.26, base, light, dark, def.fluff, u, seed + 5);
  } else {
    furBlob(g, 0, -0.3, 0.3 + (f('brow') ? 0.04 : 0), 0.28, base, light, dark, def.fluff, u, seed);
  }
  // belly
  if (!f('panda') && !f('spots')) ellipse(g, 0, -0.27, 0.17, 0.16, light);
  // cow spots
  if (f('spots')) {
    const r = rng(seed + 9);
    for (let i = 0; i < 5; i++) ellipse(g, (r() - 0.5) * 0.4, -0.3 + (r() - 0.5) * 0.3, 0.05 + r() * 0.05, 0.04 + r() * 0.04, '#2b2b30', r());
  }
  // arms / wings
  if (f('wings')) {
    for (const s of [-1, 1]) ellipse(g, s * 0.28, -0.33, 0.07, 0.14, dark, s * 0.5);
  } else {
    const big = f('brow') ? 1.4 : 1;
    for (const s of [-1, 1]) ellipse(g, s * 0.26, -0.28, 0.065 * big, 0.11 * big, f('panda') ? '#2b2b30' : base, s * 0.35);
  }
  // tiger / cat stripes on the body
  if (f('stripes')) {
    g.strokeStyle = def.id === 'tiger' ? '#3a2412' : dark;
    g.lineWidth = 0.028;
    g.lineCap = 'round';
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(s * 0.29, -0.42 + i * 0.09);
        g.quadraticCurveTo(s * 0.2, -0.4 + i * 0.09, s * 0.16, -0.43 + i * 0.09);
        g.stroke();
      }
  }

  // ---- mane (behind the head)
  if (f('mane')) {
    furBlob(g, h.x, h.y, h.r * 1.45, h.r * 1.4, '#d9822b', '#f7b24f', '#9a5214', 1, u, seed + 3);
    const r = rng(seed + 4);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ellipse(g, h.x + Math.cos(a) * h.r * 1.3, h.y + Math.sin(a) * h.r * 1.25, h.r * (0.3 + r() * 0.1), h.r * 0.22, i % 2 ? '#c86d1e' : '#e8973a', a);
    }
  }
  // ---- ears (behind the head)
  drawEars(g, def, h, base, inner, dark, seed);
  // ---- head
  furBlob(g, h.x, h.y, h.r * 1.04, h.r * 0.96, base, light, dark, def.fluff, u, seed + 1);
  if (f('spikes')) {
    // a crest of soft spikes over the head and down the back
    g.fillStyle = '#ffb84d';
    for (let i = 0; i < 5; i++) {
      const a = -1.75 - i * 0.32;
      const cx = h.x + Math.cos(a) * h.r * 0.98;
      const cy = h.y + Math.sin(a) * h.r * 0.92;
      g.save();
      g.translate(cx, cy);
      g.rotate(a + Math.PI / 2);
      g.beginPath();
      g.moveTo(-0.04, 0.01);
      g.quadraticCurveTo(-0.01, -0.06, 0, -0.09);
      g.quadraticCurveTo(0.01, -0.06, 0.04, 0.01);
      g.closePath();
      g.fill();
      g.restore();
    }
  }
  if (f('frog')) {
    // eye bumps on top
    for (const s of [-1, 1]) furBlob(g, h.x + s * 0.15, h.y - h.r * 0.92, 0.1, 0.09, base, light, dark, 0, u, seed + 2);
  }
  // face mask (monkey / gorilla)
  if (f('face')) {
    g.fillStyle = light;
    g.beginPath();
    const fy = h.y + h.r * 0.12;
    g.moveTo(h.x, fy - h.r * 0.45);
    g.bezierCurveTo(h.x - h.r * 0.9, fy - h.r * 0.75, h.x - h.r * 0.95, fy + h.r * 0.55, h.x, fy + h.r * 0.72);
    g.bezierCurveTo(h.x + h.r * 0.95, fy + h.r * 0.55, h.x + h.r * 0.9, fy - h.r * 0.75, h.x, fy - h.r * 0.45);
    g.fill();
  }
  if (def.ear === 'floppy') {
    for (const s of [-1, 1]) {
      ellipse(g, h.x + s * h.r * 0.88, h.y + h.r * 0.1, h.r * 0.24, h.r * 0.48, inner, s * -0.3);
      ellipse(g, h.x + s * h.r * 0.86, h.y + h.r * 0.2, h.r * 0.12, h.r * 0.3, 'rgba(255,255,255,0.12)', s * -0.3);
    }
  }
  if (f('brow')) {
    g.strokeStyle = dark;
    g.lineWidth = h.r * 0.12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(h.x - h.r * 0.5, h.y - h.r * 0.25);
    g.quadraticCurveTo(h.x, h.y - h.r * 0.42, h.x + h.r * 0.5, h.y - h.r * 0.25);
    g.stroke();
  }
  // panda eye patches
  if (f('panda')) for (const s of [-1, 1]) ellipse(g, h.x + s * h.r * 0.42, h.y + h.r * 0.05, h.r * 0.22, h.r * 0.3, '#2b2b30', s * -0.5);
  // stripes on the head
  if (f('stripes')) {
    g.strokeStyle = def.id === 'tiger' ? '#3a2412' : dark;
    g.lineWidth = 0.024;
    for (const dx of [-0.08, 0, 0.08]) {
      g.beginPath();
      g.moveTo(h.x + dx, h.y - h.r * 0.95);
      g.lineTo(h.x + dx * 0.7, h.y - h.r * 0.62);
      g.stroke();
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(h.x + s * h.r * 1.0, h.y + h.r * 0.05);
      g.lineTo(h.x + s * h.r * 0.75, h.y + h.r * 0.12);
      g.stroke();
    }
  }
  // muzzle
  const m = mouthPos(def);
  if (!f('frog') && !f('beak') && !f('face') && !f('trunk')) ellipse(g, m.x, m.y - h.r * 0.12, h.r * 0.36, h.r * 0.26, light);
  if (f('cheeks')) for (const s of [-1, 1]) ellipse(g, h.x + s * h.r * 0.62, h.y + h.r * 0.3, h.r * 0.14, h.r * 0.09, 'rgba(255,110,150,0.45)');
  // noses
  if (f('beak')) {
    ellipse(g, m.x, m.y - h.r * 0.05, h.r * 0.34, h.r * 0.14, '#ff9a2e');
    ellipse(g, m.x, m.y - h.r * 0.1, h.r * 0.26, h.r * 0.06, '#ffc066');
  } else if (f('snout')) {
    ellipse(g, m.x, m.y - h.r * 0.22, h.r * 0.3, h.r * 0.2, def.id === 'cow' ? '#ffb3c1' : '#ff9bb5');
    for (const s of [-1, 1]) ellipse(g, m.x + s * h.r * 0.1, m.y - h.r * 0.22, h.r * 0.05, h.r * 0.08, '#b0506a');
  } else if (f('trunk')) {
    g.strokeStyle = base;
    g.lineCap = 'round';
    g.lineWidth = h.r * 0.3;
    g.beginPath();
    g.moveTo(h.x, h.y + h.r * 0.1);
    g.quadraticCurveTo(h.x + h.r * 0.1, h.y + h.r * 0.9, h.x + h.r * 0.55, h.y + h.r * 0.85);
    g.stroke();
    g.strokeStyle = dark;
    g.lineWidth = 0.008;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(h.x + h.r * 0.05, h.y + h.r * (0.35 + i * 0.13), h.r * 0.12, 0.2, Math.PI - 0.2);
      g.stroke();
    }
  } else if (f('bignose') || def.id === 'monkey' || def.id === 'gorilla') {
    const big = def.id === 'koala' ? 1.6 : 1;
    ellipse(g, m.x, m.y - h.r * 0.2, h.r * 0.13 * big, h.r * 0.1 * big * (def.id === 'koala' ? 1.3 : 1), '#2b1d1f');
    ellipse(g, m.x - h.r * 0.04, m.y - h.r * 0.24, h.r * 0.04, h.r * 0.025, 'rgba(255,255,255,0.6)');
  } else if (!f('frog')) {
    // small triangle nose
    g.fillStyle = def.id === 'rabbit' || def.id === 'cat' ? '#ff8fab' : '#3a2a2a';
    g.beginPath();
    g.moveTo(m.x - h.r * 0.08, m.y - h.r * 0.22);
    g.lineTo(m.x + h.r * 0.08, m.y - h.r * 0.22);
    g.lineTo(m.x, m.y - h.r * 0.13);
    g.closePath();
    g.fill();
  }
  if (f('teeth')) {
    g.fillStyle = '#fff';
    g.fillRect(m.x - h.r * 0.07, m.y + h.r * 0.02, h.r * 0.065, h.r * 0.1);
    g.fillRect(m.x + h.r * 0.005, m.y + h.r * 0.02, h.r * 0.065, h.r * 0.1);
  }
  if (f('tongue')) ellipse(g, m.x + h.r * 0.05, m.y + h.r * 0.12, h.r * 0.07, h.r * 0.1, '#ff7a9a');
  if (f('whiskers')) {
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 0.007;
    for (const s of [-1, 1])
      for (const dy of [-0.04, 0.0, 0.04]) {
        g.beginPath();
        g.moveTo(m.x + s * h.r * 0.25, m.y - h.r * 0.12 + dy * 0.5);
        g.lineTo(m.x + s * h.r * 0.8, m.y - h.r * 0.15 + dy);
        g.stroke();
      }
  }
  if (f('horns')) for (const s of [-1, 1]) ellipse(g, h.x + s * h.r * 0.45, h.y - h.r * 0.85, h.r * 0.08, h.r * 0.17, '#f4e2b8', s * 0.4);
  // llama tuft
  if (def.id === 'llama') furBlob(g, h.x, h.y - h.r * 0.85, h.r * 0.45, h.r * 0.28, light, '#ffffff', base, 1, u, seed + 7);
}

function drawEars(g: CanvasRenderingContext2D, def: AnimalDef, h: { x: number; y: number; r: number }, base: string, inner: string, dark: string, seed: number) {
  const r = h.r;
  for (const s of [-1, 1]) {
    g.save();
    switch (def.ear) {
      case 'tri':
        g.fillStyle = base;
        g.beginPath();
        g.moveTo(h.x + s * r * 0.25, h.y - r * 0.75);
        g.lineTo(h.x + s * r * 0.72, h.y - r * 1.28);
        g.lineTo(h.x + s * r * 0.92, h.y - r * 0.4);
        g.closePath();
        g.fill();
        g.fillStyle = inner;
        g.beginPath();
        g.moveTo(h.x + s * r * 0.38, h.y - r * 0.72);
        g.lineTo(h.x + s * r * 0.7, h.y - r * 1.12);
        g.lineTo(h.x + s * r * 0.82, h.y - r * 0.5);
        g.closePath();
        g.fill();
        break;
      case 'round':
        ellipse(g, h.x + s * r * 0.72, h.y - r * 0.75, r * 0.3, r * 0.3, def.id === 'panda' ? '#2b2b30' : base);
        ellipse(g, h.x + s * r * 0.72, h.y - r * 0.72, r * 0.17, r * 0.17, def.id === 'panda' ? '#45454c' : inner);
        break;
      case 'long':
        ellipse(g, h.x + s * r * 0.35, h.y - r * 1.55, r * 0.2, r * 0.68, base, s * 0.12);
        ellipse(g, h.x + s * r * 0.35, h.y - r * 1.5, r * 0.1, r * 0.52, inner, s * 0.12);
        break;
      case 'floppy':
        // drawn in front of the head (see drawFloppyEars)
        break;
      case 'side':
        ellipse(g, h.x + s * r * 1.02, h.y + r * 0.02, r * 0.26, r * 0.26, base);
        ellipse(g, h.x + s * r * 1.02, h.y + r * 0.02, r * 0.15, r * 0.15, inner);
        break;
      case 'big-side':
        ellipse(g, h.x + s * r * 1.05, h.y + r * 0.05, r * 0.6, r * 0.72, base, s * 0.2);
        ellipse(g, h.x + s * r * 1.08, h.y + r * 0.08, r * 0.42, r * 0.54, inner, s * 0.2);
        break;
      case 'koala':
        furBlob(g, h.x + s * r * 0.95, h.y - r * 0.55, r * 0.45, r * 0.42, base, '#ffffff', dark, 1, 1, seed + (s > 0 ? 11 : 12));
        ellipse(g, h.x + s * r * 0.95, h.y - r * 0.52, r * 0.24, r * 0.22, inner);
        break;
      case 'banana':
        ellipse(g, h.x + s * r * 0.45, h.y - r * 1.15, r * 0.13, r * 0.42, base, s * 0.3);
        ellipse(g, h.x + s * r * 0.45, h.y - r * 1.12, r * 0.06, r * 0.3, inner, s * 0.3);
        break;
      case 'pig':
        g.fillStyle = inner;
        g.beginPath();
        g.moveTo(h.x + s * r * 0.3, h.y - r * 0.8);
        g.lineTo(h.x + s * r * 0.85, h.y - r * 1.05);
        g.lineTo(h.x + s * r * 0.85, h.y - r * 0.45);
        g.closePath();
        g.fill();
        break;
      case 'none':
        break;
    }
    g.restore();
  }
}

function drawTail(g: CanvasRenderingContext2D, def: AnimalDef, u: number) {
  const [base, light, dark] = def.fur;
  g.save();
  g.lineCap = 'round';
  switch (def.tail) {
    case 'curl':
      g.strokeStyle = base;
      g.lineWidth = 0.07;
      g.beginPath();
      g.moveTo(-0.22, -0.18);
      g.bezierCurveTo(-0.5, -0.2, -0.52, -0.5, -0.38, -0.55);
      g.stroke();
      break;
    case 'long':
      g.strokeStyle = base;
      g.lineWidth = 0.06;
      g.beginPath();
      g.moveTo(-0.22, -0.16);
      g.bezierCurveTo(-0.6, -0.15, -0.55, -0.55, -0.7, -0.6);
      g.stroke();
      if (def.id === 'tiger') {
        g.strokeStyle = '#3a2412';
        g.lineWidth = 0.065;
        g.setLineDash([0.03, 0.06]);
        g.stroke();
        g.setLineDash([]);
      }
      break;
    case 'puff':
      furBlob(g, -0.3, -0.16, 0.09, 0.09, light, '#ffffff', base, 1, u, 77);
      break;
    case 'stub':
      ellipse(g, -0.28, -0.14, 0.06, 0.05, dark);
      break;
    case 'corkscrew':
      g.strokeStyle = dark;
      g.lineWidth = 0.025;
      g.beginPath();
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const x = -0.28 - t * 0.12 + Math.cos(t * 12) * 0.03;
        const y = -0.22 + Math.sin(t * 12) * 0.03;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      break;
    case 'tuft':
      g.strokeStyle = base;
      g.lineWidth = 0.035;
      g.beginPath();
      g.moveTo(-0.24, -0.15);
      g.quadraticCurveTo(-0.45, -0.18, -0.48, -0.32);
      g.stroke();
      ellipse(g, -0.48, -0.34, 0.05, 0.06, def.id === 'lion' ? '#c86d1e' : dark);
      break;
    case 'thick':
      g.fillStyle = base;
      g.beginPath();
      g.moveTo(-0.2, -0.32);
      g.quadraticCurveTo(-0.55, -0.2, -0.62, -0.06);
      g.quadraticCurveTo(-0.4, -0.08, -0.2, -0.12);
      g.closePath();
      g.fill();
      break;
    case 'none':
      break;
  }
  g.restore();
}

function drawWhaleBody(g: CanvasRenderingContext2D, def: AnimalDef) {
  const [base, light, dark] = def.fur;
  // tail fin
  g.fillStyle = dark;
  g.beginPath();
  g.moveTo(-0.38, -0.36);
  g.quadraticCurveTo(-0.62, -0.62, -0.72, -0.56);
  g.quadraticCurveTo(-0.6, -0.42, -0.66, -0.2);
  g.quadraticCurveTo(-0.55, -0.24, -0.38, -0.3);
  g.closePath();
  g.fill();
  // body
  const gr = g.createRadialGradient(-0.05, -0.55, 0.05, 0, -0.38, 0.55);
  gr.addColorStop(0, '#8fb8ff');
  gr.addColorStop(0.5, base);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(0, -0.38, 0.5, 0.3, 0, 0, Math.PI * 2);
  g.fill();
  // pale belly with grooves
  g.fillStyle = light;
  g.beginPath();
  g.ellipse(0.08, -0.26, 0.38, 0.14, 0, 0, Math.PI);
  g.fill();
  g.strokeStyle = 'rgba(120,150,210,0.45)';
  g.lineWidth = 0.008;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse(0.08, -0.25 + i * 0.022, 0.32 - i * 0.04, 0.06, 0, 0.15, Math.PI - 0.15);
    g.stroke();
  }
  // flipper
  g.fillStyle = dark;
  g.beginPath();
  g.ellipse(0.02, -0.22, 0.12, 0.05, 0.6, 0, Math.PI * 2);
  g.fill();
  // cheek
  ellipse(g, 0.3, -0.33, 0.05, 0.03, 'rgba(255,120,170,0.5)');
}

// ------------------------------------------------------------ live parts
export interface AnimalPose {
  /** seconds */
  time: number;
  blink: boolean;
  /** -1..1 look direction */
  lookX: number;
  lookY: number;
  /** mouth open 0..1 (calling) */
  open: number;
  /** happiness: eyes become ^ ^ when > 0.8 */
  joy: number;
  /** wing beat phase (duck, butterfly) */
  flap: number;
}

/** eyes, mouth and other moving parts, in the same local frame as the sprite (u px per unit) */
export function drawAnimalLive(g: CanvasRenderingContext2D, def: AnimalDef, u: number, pose: AnimalPose) {
  if (def.special === 'butterfly') {
    drawButterfly(g, def, u, pose);
    return;
  }
  g.save();
  g.scale(u, u);
  for (const e of eyePositions(def)) {
    const r = e.r;
    if (pose.blink || pose.joy > 0.8) {
      g.strokeStyle = '#2b1d1f';
      g.lineWidth = 0.018;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(e.x, e.y + r * 0.3, r * 0.7, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      continue;
    }
    if (def.features.includes('frog')) ellipse(g, e.x, e.y, r * 1.15, r * 1.15, '#ffffff');
    ellipse(g, e.x + pose.lookX * r * 0.2, e.y + pose.lookY * r * 0.15, r, r * 1.12, '#1e1418');
    // sparkly highlights: what makes them cute
    ellipse(g, e.x - r * 0.3 + pose.lookX * r * 0.15, e.y - r * 0.38, r * 0.38, r * 0.38, '#ffffff');
    ellipse(g, e.x + r * 0.32, e.y + r * 0.35, r * 0.15, r * 0.15, 'rgba(255,255,255,0.9)');
  }
  // mouth
  const m = mouthPos(def);
  const h = headCenter(def);
  if (!def.features.includes('beak') && !def.features.includes('trunk')) {
    g.strokeStyle = '#4a2a2e';
    g.lineWidth = 0.014;
    g.lineCap = 'round';
    if (pose.open > 0.15) {
      ellipse(g, m.x, m.y + h.r * 0.06, h.r * 0.12, h.r * 0.14 * pose.open + h.r * 0.03, '#7a2a3a');
      ellipse(g, m.x, m.y + h.r * 0.12 * pose.open, h.r * 0.07, h.r * 0.05 * pose.open, '#ff7a9a');
    } else if (def.features.includes('frog')) {
      g.beginPath();
      g.arc(m.x, m.y - h.r * 0.2, h.r * 0.55, 0.35, Math.PI - 0.35);
      g.stroke();
    } else {
      // a little "w" smile
      const w = h.r * 0.12;
      g.beginPath();
      g.arc(m.x - w / 2, m.y, w / 2, 0.1, Math.PI - 0.1);
      g.arc(m.x + w / 2, m.y, w / 2, 0.1, Math.PI - 0.1);
      g.stroke();
    }
  } else if (def.features.includes('beak') && pose.open > 0.15) {
    ellipse(g, m.x, m.y + h.r * 0.08, h.r * 0.24, h.r * 0.08 * pose.open, '#e8761a');
  }
  g.restore();
}

function drawButterfly(g: CanvasRenderingContext2D, def: AnimalDef, u: number, pose: AnimalPose) {
  const [a, b, c, d] = def.fur;
  const open = 0.25 + 0.75 * Math.abs(Math.cos(pose.flap));
  g.save();
  g.translate(0, -u * 0.5);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s * open, 1);
    const up = new Path2D();
    up.moveTo(0, -u * 0.02);
    up.bezierCurveTo(u * 0.12, -u * 0.42, u * 0.5, -u * 0.46, u * 0.46, -u * 0.16);
    up.bezierCurveTo(u * 0.44, -u * 0.03, u * 0.2, u * 0.02, 0, 0);
    const lo = new Path2D();
    lo.moveTo(0, u * 0.02);
    lo.bezierCurveTo(u * 0.32, u * 0.04, u * 0.38, u * 0.3, u * 0.22, u * 0.34);
    lo.bezierCurveTo(u * 0.12, u * 0.38, u * 0.04, u * 0.2, 0, u * 0.04);
    for (const [p, y0, y1, c0, c1] of [
      [up, -u * 0.4, 0, c, a],
      [lo, 0, u * 0.34, a, d],
    ] as [Path2D, number, number, string, string][]) {
      const gr = g.createLinearGradient(0, y0, u * 0.4, y1);
      gr.addColorStop(0, c0);
      gr.addColorStop(0.6, c1);
      gr.addColorStop(1, b);
      g.fillStyle = gr;
      g.fill(p);
      g.strokeStyle = 'rgba(60,20,80,0.6)';
      g.lineWidth = u * 0.012;
      g.stroke(p);
    }
    ellipse(g, u * 0.3, -u * 0.22, u * 0.05, u * 0.05, '#ffffff');
    ellipse(g, u * 0.2, u * 0.2, u * 0.035, u * 0.035, b);
    g.restore();
  }
  // fuzzy body + head + antennae
  ellipse(g, 0, u * 0.06, u * 0.045, u * 0.2, '#3a2150');
  ellipse(g, 0, -u * 0.17, u * 0.07, u * 0.07, '#4a2a66');
  ellipse(g, -u * 0.025, -u * 0.18, u * 0.018, u * 0.022, '#ffffff');
  ellipse(g, u * 0.025, -u * 0.18, u * 0.018, u * 0.022, '#ffffff');
  g.strokeStyle = '#3a2150';
  g.lineWidth = u * 0.012;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * u * 0.03, -u * 0.22);
    g.quadraticCurveTo(s * u * 0.08, -u * 0.36, s * u * 0.13, -u * 0.37);
    g.stroke();
    ellipse(g, s * u * 0.13, -u * 0.37, u * 0.02, u * 0.02, '#ffe9a8');
  }
  g.restore();
}
