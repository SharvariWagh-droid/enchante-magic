/**
 * The alicorn's painted-in-code textures (no external images): a contour
 * feather with its shaft, barbs, splits in the vane and downy base; a lock of
 * fine hair; the eye (a deep blue-violet iris with a horizontal pupil).
 */
import * as THREE from 'three';
import { rng } from '../../Kingdom';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function finish(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** half-width of the vane along the feather (t: 0 base … 1 tip) */
function vane(t: number) {
  const rise = Math.min(1, t / 0.14);
  const rs = rise * rise * (3 - 2 * rise);
  const tip = t > 0.62 ? Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2.4)) : 1;
  return rs * tip;
}

/** base at the bottom of the texture, tip at the top (v = 0 … 1) */
export function featherTexture(): THREE.CanvasTexture {
  const W = 128;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(77);
  const shaft = W * 0.44;
  const yOf = (t: number) => H - t * H;
  // the vane: the outer side narrower than the inner (as in a flight feather)
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    g.lineTo(shaft - vane(t) * W * 0.36, yOf(t));
  }
  for (let i = 60; i >= 0; i--) {
    const t = i / 60;
    g.lineTo(shaft + vane(t) * W * 0.5, yOf(t));
  }
  g.closePath();
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, 'rgb(250,250,255)');
  grad.addColorStop(0.55, 'rgb(246,246,255)');
  grad.addColorStop(0.85, 'rgb(232,232,252)');
  grad.addColorStop(1, 'rgb(214,220,252)');
  g.fillStyle = grad;
  g.fill();
  // barbs: fine lines from the shaft angled toward the tip
  g.save();
  g.clip();
  for (let y = H; y > 0; y -= 1.6) {
    const t = 1 - y / H;
    for (const side of [-1, 1]) {
      const w = vane(t) * W * (side < 0 ? 0.36 : 0.5);
      if (w < 1) continue;
      const shade = r();
      g.strokeStyle = shade < 0.5 ? `rgba(255,255,255,${0.25 + shade * 0.4})` : `rgba(150,150,190,${0.08 + (shade - 0.5) * 0.25})`;
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(shaft, y);
      g.quadraticCurveTo(shaft + side * w * 0.6, y - w * 0.28, shaft + side * w * 1.05, y - w * 0.62);
      g.stroke();
    }
  }
  // the downy base: soft, open barbs
  for (let i = 0; i < 160; i++) {
    const t = r() * 0.16;
    const y = yOf(t);
    const side = r() < 0.5 ? -1 : 1;
    const w = (8 + r() * 30) * (1 - t / 0.2);
    g.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.4})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(shaft, y);
    g.bezierCurveTo(shaft + side * w * 0.4, y - 4 - r() * 8, shaft + side * w * 0.8, y + r() * 8, shaft + side * w, y - r() * 10);
    g.stroke();
  }
  g.restore();
  // splits in the vane, where the barbs part
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) {
    const t = 0.25 + r() * 0.68;
    const side = r() < 0.4 ? -1 : 1;
    const w = vane(t) * W * (side < 0 ? 0.36 : 0.5);
    const y = yOf(t);
    const from = 0.35 + r() * 0.35;
    g.strokeStyle = 'rgba(0,0,0,1)';
    g.lineWidth = 1.2 + r();
    g.beginPath();
    g.moveTo(shaft + side * w * from, y - w * 0.62 * from * from);
    g.lineTo(shaft + side * w * 1.1, y - w * 0.68);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  // the shaft
  for (let i = 0; i < 40; i++) {
    const t0 = i / 40;
    const t1 = (i + 1) / 40;
    g.strokeStyle = `rgba(255,255,255,${0.95 - t0 * 0.4})`;
    g.lineWidth = 3.4 * (1 - t0 * 0.8);
    g.beginPath();
    g.moveTo(shaft, yOf(t0));
    g.lineTo(shaft, yOf(t1));
    g.stroke();
  }
  g.strokeStyle = 'rgba(150,150,200,0.35)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(shaft + 1.6, yOf(0));
  g.lineTo(shaft + 0.6, yOf(0.92));
  g.stroke();
  return finish(c);
}

/** a lock of fine hair: root at the bottom (v = 0), tapering tip at the top */
export function hairTexture(): THREE.CanvasTexture {
  const W = 64;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(31);
  for (let i = 0; i < 260; i++) {
    const x0 = 2 + r() * (W - 4);
    const len = 0.62 + r() * 0.38;
    const v = 205 + Math.floor(r() * 50);
    const a = 0.5 + r() * 0.5;
    g.strokeStyle = `rgba(${v},${v},${Math.min(255, v + 8)},${a})`;
    g.lineWidth = 0.6 + r() * 1.1;
    g.beginPath();
    g.moveTo(x0, H);
    const wav = 1 + r() * 3;
    const ph = r() * 6.28;
    for (let s = 1; s <= 24; s++) {
      const t = (s / 24) * len;
      g.lineTo(x0 + Math.sin(t * 9 + ph) * wav * t + (x0 - W / 2) * -0.25 * t, H - t * H);
    }
    g.stroke();
  }
  // the sides of the lock thin out
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.15)');
  side.addColorStop(0.2, 'rgba(0,0,0,1)');
  side.addColorStop(0.8, 'rgba(0,0,0,1)');
  side.addColorStop(1, 'rgba(0,0,0,0.15)');
  g.fillStyle = side;
  g.fillRect(0, 0, W, H);
  return finish(c);
}

/** equirectangular: the iris is centred on the sphere's +z (u = 0.25, v = 0.5) */
export function eyeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const [c, g] = canvas(W, H);
  const r = rng(5);
  g.fillStyle = 'rgb(10,8,16)';
  g.fillRect(0, 0, W, H);
  const cx = W * 0.25;
  const cy = H * 0.5;
  const R = 38;
  const iris = g.createRadialGradient(cx, cy, 4, cx, cy, R);
  iris.addColorStop(0, 'rgb(20,14,34)');
  iris.addColorStop(0.42, 'rgb(58,40,96)');
  iris.addColorStop(0.75, 'rgb(46,62,140)');
  iris.addColorStop(0.93, 'rgb(28,34,80)');
  iris.addColorStop(1, 'rgb(10,8,16)');
  g.fillStyle = iris;
  g.beginPath();
  g.ellipse(cx, cy, R, R * 0.92, 0, 0, Math.PI * 2);
  g.fill();
  // fibres of the iris
  for (let i = 0; i < 220; i++) {
    const a = r() * Math.PI * 2;
    const r0 = 10 + r() * 8;
    const r1 = r0 + 8 + r() * 20;
    g.strokeStyle = r() < 0.5 ? `rgba(150,140,230,${0.12 + r() * 0.2})` : `rgba(8,6,20,${0.2 + r() * 0.25})`;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.92);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.92);
    g.stroke();
  }
  // the horizontal pupil, with the soft granula above it
  g.fillStyle = 'rgb(3,2,6)';
  g.beginPath();
  g.ellipse(cx, cy + 1, 15, 6.5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(30,22,46,0.9)';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.ellipse(cx + i * 4.5, cy - 5.5, 2.6, 2, 0, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c);
}
