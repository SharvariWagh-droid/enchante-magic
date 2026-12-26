/**
 * The textures of NIVARA's armour, painted in code once (no image files): engraved
 * silver filigree (colour, bump and roughness), the ice-blue runes that glow in it, a
 * plain glowing trim for the unruned plates, and the blue cloth of its drape with a
 * silver-embroidered hem.
 */
import * as THREE from 'three';

const W = 512;
const H = 256;

function canvas(w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, x: c.getContext('2d')! };
}

/** a small deterministic random (the same armour every time) */
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** filigree: rows of curling scrolls between two engraved borders */
function filigree(x: CanvasRenderingContext2D, line: string, w: number) {
  x.strokeStyle = line;
  x.lineWidth = w;
  x.lineCap = 'round';
  for (const y of [10, 22, H - 22, H - 10]) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(W, y);
    x.stroke();
  }
  for (let row = 0; row < 3; row++) {
    const cy = 60 + row * 68;
    for (let i = 0; i < 9; i++) {
      const cx = i * 64 + (row % 2) * 32;
      const dir = i % 2 ? 1 : -1;
      x.beginPath();
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * Math.PI * 3.2;
        const r = 26 * (1 - k / 46);
        const px = cx + Math.cos(a * dir) * r;
        const py = cy + Math.sin(a * dir) * r * 0.7;
        if (k) x.lineTo(px, py);
        else x.moveTo(px, py);
      }
      x.stroke();
      // a leaf off each scroll
      x.beginPath();
      x.ellipse(cx + dir * 22, cy - 18, 9, 4, dir * 0.7, 0, Math.PI * 2);
      x.stroke();
    }
  }
}

/** angular runes, glowing ice-blue, in a band down the middle of a plate */
function runes(x: CanvasRenderingContext2D) {
  const r = rand(77);
  x.strokeStyle = 'rgb(150,225,255)';
  x.shadowColor = 'rgb(90,190,255)';
  x.shadowBlur = 8;
  x.lineWidth = 3.2;
  x.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const cx = 22 + i * 42;
    const cy = H / 2;
    x.beginPath();
    x.moveTo(cx, cy - 22);
    x.lineTo(cx, cy + 22);
    for (let k = 0; k < 3; k++) {
      const y0 = cy - 20 + r() * 40;
      const side = r() < 0.5 ? -1 : 1;
      x.moveTo(cx, y0);
      x.lineTo(cx + side * (8 + r() * 8), y0 + (r() - 0.5) * 22);
    }
    x.stroke();
  }
  // the glowing inlay of the borders
  x.lineWidth = 2;
  for (const y of [16, H - 16]) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(W, y);
    x.stroke();
  }
}

export function armorTextures() {
  const engraveC = canvas();
  {
    const x = engraveC.x;
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgb(214,218,228)');
    g.addColorStop(0.5, 'rgb(236,238,244)');
    g.addColorStop(1, 'rgb(206,210,222)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    filigree(x, 'rgb(128,134,150)', 3);
    // the runes' channels are cut into the metal too
    x.globalAlpha = 0.6;
    x.filter = 'grayscale(1) brightness(0.4)';
    runes(x);
    x.filter = 'none';
    x.globalAlpha = 1;
  }
  const roughC = canvas();
  {
    const x = roughC.x;
    x.fillStyle = 'rgb(70,70,70)';
    x.fillRect(0, 0, W, H);
    filigree(x, 'rgb(190,190,190)', 4);
  }
  const runesC = canvas();
  {
    const x = runesC.x;
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, H);
    runes(x);
  }
  const trimC = canvas();
  {
    const x = trimC.x;
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgb(120,200,255)';
    x.lineWidth = 2;
    for (const y of [16, H - 16]) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(W, y);
      x.stroke();
    }
  }
  const clothC = canvas();
  {
    const x = clothC.x;
    x.fillStyle = 'rgb(28,70,150)';
    x.fillRect(0, 0, W, H);
    // a woven pattern of small diamonds
    x.strokeStyle = 'rgba(110,170,255,0.35)';
    x.lineWidth = 1.5;
    for (let i = 0; i < W; i += 24)
      for (let j = 0; j < H; j += 24) {
        x.beginPath();
        x.moveTo(i + 12, j + 4);
        x.lineTo(i + 20, j + 12);
        x.lineTo(i + 12, j + 20);
        x.lineTo(i + 4, j + 12);
        x.closePath();
        x.stroke();
      }
    // the hem either side (where it hangs down its flanks): silver embroidery
    for (const x0 of [0, W - 30]) {
      x.fillStyle = 'rgb(16,40,96)';
      x.fillRect(x0, 0, 30, H);
      x.strokeStyle = 'rgb(200,215,240)';
      x.lineWidth = 2;
      x.beginPath();
      for (let j = 0; j <= H; j += 8) x.lineTo(x0 + 15 + Math.sin(j * 0.4) * 8, j);
      x.stroke();
    }
  }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const engrave = tex(engraveC.c, true);
  const rough = tex(roughC.c, false);
  const run = tex(runesC.c, true);
  const trim = tex(trimC.c, true);
  const cloth = tex(clothC.c, true);
  return { engrave, rough, runes: run, trim, cloth, all: [engrave, rough, run, trim, cloth] };
}
