import { hex, css, mix, shade } from './color';

/**
 * Pre-rendered particle sprites. Drawing a cached canvas with drawImage is far
 * cheaper than building gradients/paths per particle per frame.
 */
const cache = new Map<string, HTMLCanvasElement>();

export function cachedSprite(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  cache.set(key, c);
  return c;
}

export function glowSprite(color: string) {
  return cachedSprite(`glow:${color}`, 64, (g, s) => {
    const rgb = hex(color);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, css(mix(rgb, [255, 255, 255], 0.7), 1));
    gr.addColorStop(0.18, css(rgb, 0.85));
    gr.addColorStop(0.5, css(rgb, 0.25));
    gr.addColorStop(1, css(rgb, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

export function starSprite(color: string) {
  return cachedSprite(`star:${color}`, 64, (g, s) => {
    const rgb = hex(color);
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.6);
    gr.addColorStop(0, css(rgb, 0.7));
    gr.addColorStop(1, css(rgb, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    g.fillStyle = css(mix(rgb, [255, 255, 255], 0.75), 1);
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? c * 0.95 : c * 0.12;
      g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  });
}

export function petalSprite(base: string, tip: string) {
  return cachedSprite(`petal:${base}:${tip}`, 64, (g, s) => {
    const b = hex(base);
    const t = hex(tip);
    g.translate(s / 2, s / 2);
    const path = new Path2D();
    path.moveTo(0, s * 0.42);
    path.bezierCurveTo(s * 0.42, s * 0.2, s * 0.36, -s * 0.36, s * 0.04, -s * 0.44);
    path.quadraticCurveTo(0, -s * 0.38, -s * 0.04, -s * 0.44);
    path.bezierCurveTo(-s * 0.36, -s * 0.36, -s * 0.42, s * 0.2, 0, s * 0.42);
    const gr = g.createLinearGradient(0, s * 0.42, 0, -s * 0.44);
    gr.addColorStop(0, css(shade(b, 0.8)));
    gr.addColorStop(0.5, css(mix(b, t, 0.5)));
    gr.addColorStop(1, css(shade(t, 1.15)));
    g.fillStyle = gr;
    g.fill(path);
    // soft rim light and midrib
    g.strokeStyle = css(shade(t, 1.4), 0.35);
    g.lineWidth = 1.2;
    g.stroke(path);
    g.strokeStyle = css(shade(b, 0.7), 0.25);
    g.beginPath();
    g.moveTo(0, s * 0.38);
    g.quadraticCurveTo(s * 0.03, 0, 0, -s * 0.3);
    g.stroke();
  });
}

export function leafSprite(color: string) {
  return cachedSprite(`leaf:${color}`, 64, (g, s) => {
    const c = hex(color);
    g.translate(s / 2, s / 2);
    g.rotate(-0.4);
    const path = new Path2D();
    path.moveTo(0, s * 0.46);
    path.quadraticCurveTo(s * 0.34, 0, 0, -s * 0.46);
    path.quadraticCurveTo(-s * 0.34, 0, 0, s * 0.46);
    const gr = g.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
    gr.addColorStop(0, css(shade(c, 0.65)));
    gr.addColorStop(0.5, css(shade(c, 1.1)));
    gr.addColorStop(1, css(shade(c, 0.8)));
    g.fillStyle = gr;
    g.fill(path);
    g.strokeStyle = css(shade(c, 1.4), 0.5);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, s * 0.44);
    g.lineTo(0, -s * 0.4);
    for (let i = -3; i <= 3; i++) {
      g.moveTo(0, i * s * 0.1);
      g.lineTo((i % 2 ? 1 : -1) * s * 0.14, i * s * 0.1 - s * 0.08);
    }
    g.stroke();
  });
}

export function flameSprite(color: string) {
  return cachedSprite(`flame:${color}`, 64, (g, s) => {
    const c = hex(color);
    g.translate(s / 2, s / 2);
    const gr = g.createRadialGradient(0, s * 0.12, 0, 0, 0, s * 0.45);
    gr.addColorStop(0, css([255, 250, 220], 1));
    gr.addColorStop(0.3, css(c, 0.9));
    gr.addColorStop(0.7, css(shade(c, 0.6), 0.35));
    gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -s * 0.48);
    g.bezierCurveTo(s * 0.3, -s * 0.15, s * 0.32, s * 0.3, 0, s * 0.42);
    g.bezierCurveTo(-s * 0.32, s * 0.3, -s * 0.3, -s * 0.15, 0, -s * 0.48);
    g.fill();
  });
}

export function crystalSprite(color: string) {
  return cachedSprite(`crystal:${color}`, 64, (g, s) => {
    const c = hex(color);
    g.translate(s / 2, s / 2);
    g.strokeStyle = css(mix(c, [255, 255, 255], 0.6), 0.95);
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.shadowColor = css(c, 1);
    g.shadowBlur = 8;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -s * 0.4);
      g.moveTo(0, -s * 0.22);
      g.lineTo(s * 0.09, -s * 0.3);
      g.moveTo(0, -s * 0.22);
      g.lineTo(-s * 0.09, -s * 0.3);
      g.stroke();
      g.restore();
    }
  });
}

export function dropSprite(color: string) {
  return cachedSprite(`drop:${color}`, 64, (g, s) => {
    const c = hex(color);
    g.translate(s / 2, s / 2);
    const gr = g.createRadialGradient(-s * 0.08, s * 0.05, 0, 0, s * 0.1, s * 0.3);
    gr.addColorStop(0, css([240, 250, 255], 0.95));
    gr.addColorStop(0.5, css(c, 0.75));
    gr.addColorStop(1, css(shade(c, 0.6), 0.1));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -s * 0.4);
    g.bezierCurveTo(s * 0.26, -s * 0.05, s * 0.28, s * 0.32, 0, s * 0.34);
    g.bezierCurveTo(-s * 0.28, s * 0.32, -s * 0.26, -s * 0.05, 0, -s * 0.4);
    g.fill();
  });
}

/** a clear water bead: see-through centre, dark meniscus rim, a sharp window
 *  highlight on top and a caustic crescent of focused light underneath */
export function waterBeadSprite() {
  return cachedSprite('waterbead', 64, (g, s) => {
    const c = s / 2;
    const R = s * 0.42;
    const body = g.createRadialGradient(c, c, R * 0.2, c, c, R);
    body.addColorStop(0, 'rgba(150,200,230,0.12)');
    body.addColorStop(0.75, 'rgba(60,120,170,0.28)');
    body.addColorStop(0.95, 'rgba(10,40,80,0.7)');
    body.addColorStop(1, 'rgba(10,40,80,0)');
    g.fillStyle = body;
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    const caus = g.createRadialGradient(c + R * 0.15, c + R * 0.5, 0, c + R * 0.15, c + R * 0.5, R * 0.5);
    caus.addColorStop(0, 'rgba(220,250,255,0.75)');
    caus.addColorStop(1, 'rgba(220,250,255,0)');
    g.fillStyle = caus;
    g.beginPath();
    g.arc(c, c, R * 0.92, 0.15 * Math.PI, 0.85 * Math.PI);
    g.arc(c, c - R * 0.1, R * 0.8, 0.85 * Math.PI, 0.15 * Math.PI, true);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.ellipse(c - R * 0.35, c - R * 0.4, R * 0.2, R * 0.12, -0.6, 0, Math.PI * 2);
    g.fill();
  });
}

export function ringSprite(color: string) {
  return cachedSprite(`ring:${color}`, 128, (g, s) => {
    const c = hex(color);
    const gr = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    gr.addColorStop(0, css(c, 0));
    gr.addColorStop(0.75, css(mix(c, [255, 255, 255], 0.5), 0.9));
    gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

export const PETAL_COLORS: [string, string][] = [
  ['#c2185b', '#ff7aa8'],
  ['#ff8fb8', '#ffe0ec'],
  ['#e8d7ff', '#ffffff'],
  ['#b06ad8', '#f1c6ff'],
  ['#ff6f91', '#ffd1dc'],
  ['#f6c26b', '#fff1cc'],
  ['#d81b60', '#ffa1c4'],
];
