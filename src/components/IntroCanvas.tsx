import { useEffect, useRef } from 'react';
import { radialGlow } from '../effects/draw';
import { ParticleSystem } from '../effects/ParticleSystem';
import { drawFlowerAt } from '../effects/flowers/FlowerRenderer';
import { speciesById } from '../effects/flowers/species';
import { glowSprite, leafSprite, petalSprite, PETAL_COLORS } from '../effects/sprites';
import { pick, rand } from '../core/math';

/** deterministic random so the garden looks the same on every resize */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/**
 * The enchanted garden, painted once per size: midnight sky, a soft moon
 * haze and two flowering thickets (vines, leaves and procedural roses,
 * lilies, peonies, lavender) framing the lower corners, plus hanging vines.
 */
function paintGarden(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2c1448');
  bg.addColorStop(0.55, '#1e0c32');
  bg.addColorStop(1, '#0c0612');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // moon haze behind the title
  radialGlow(g, w * 0.5, h * 0.3, Math.max(w, h) * 0.55, '#432169', 0.3);
  radialGlow(g, w * 0.5, h * 0.26, Math.min(w, h) * 0.45, '#dad0e6', 0.07);
  radialGlow(g, w * 0.5, h * 0.36, Math.min(w, h) * 0.4, '#c9a65c', 0.05);

  const u = Math.min(w, h);
  const thicket = (x0: number, dir: 1 | -1, seed: number) => {
    const r = rng(seed);
    // stems
    const tips: { x: number; y: number; a: number; d: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const sx = x0 + dir * r() * u * 0.12;
      const len = Math.min(u * (0.22 + r() * 0.38), h * 0.3);
      const lean = dir * (0.2 + r() * 0.7);
      const ex = sx + Math.sin(lean) * len;
      const ey = h - Math.cos(lean) * len;
      const depth = r();
      g.strokeStyle = depth < 0.5 ? 'rgba(28, 58, 38,0.95)' : 'rgba(46, 92, 58,0.95)';
      g.lineWidth = 2 + r() * 2.5;
      g.beginPath();
      g.moveTo(sx, h + 10);
      const cx = sx + dir * len * 0.15;
      const cy = h - len * 0.55;
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
      // leaves along the stem
      for (let k = 0.2; k < 0.95; k += 0.14 + r() * 0.1) {
        const t = k;
        const px = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex;
        const py = (1 - t) * (1 - t) * (h + 10) + 2 * (1 - t) * t * cy + t * t * ey;
        const s = u * (0.035 + r() * 0.03);
        g.save();
        g.translate(px, py);
        g.rotate((r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.8) + lean);
        g.globalAlpha = 0.55 + depth * 0.45;
        g.drawImage(leafSprite(depth < 0.5 ? '#2f6b45' : '#4f9f5a'), -s / 2, -s, s, s * 1.4);
        g.restore();
      }
      tips.push({ x: ex, y: ey, a: lean, d: depth });
    }
    // flowers at the tips (back ones dimmer, for depth)
    const kinds = ['red-rose', 'pink-rose', 'white-rose', 'pink-lily', 'peony', 'white-lily', 'stargazer', 'pink-rose', 'lavender'];
    tips
      .sort((a, b) => a.d - b.d)
      .forEach((tp, i) => {
        const sp = speciesById(kinds[(i + seed) % kinds.length]);
        const R = u * (0.03 + tp.d * 0.035);
        const bloom = i % 4 === 3 ? 0.18 : 0.75 + r() * 0.25;
        g.save();
        g.translate(tp.x, tp.y);
        g.globalAlpha = 0.6 + tp.d * 0.4;
        drawFlowerAt(g, sp, R, { bloom, spin: r() * 6, roll: tp.a * 0.5, time: 0, stem: false });
        g.restore();
      });
    // a cool night tint over the thicket bottom
    const shade = g.createLinearGradient(0, h - u * 0.35, 0, h);
    shade.addColorStop(0, 'rgba(10, 4, 16,0)');
    shade.addColorStop(1, 'rgba(10, 4, 16,0.6)');
    g.fillStyle = shade;
    g.fillRect(dir > 0 ? 0 : x0 - u * 0.6, h - u * 0.35, u * 0.6, u * 0.35);
  };
  thicket(-u * 0.02, 1, 7);
  thicket(w + u * 0.02, -1, 3);

  // hanging vines with tiny blossoms from the top corners
  const r = rng(11);
  for (const [x0, dir] of [
    [0, 1],
    [w, -1],
  ] as const) {
    for (let i = 0; i < 5; i++) {
      const sx = x0 + dir * (r() * u * 0.22);
      const len = u * (0.08 + r() * 0.22);
      g.strokeStyle = 'rgba(40, 80, 52,0.9)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(sx, -5);
      const ex = sx + dir * r() * u * 0.04;
      g.quadraticCurveTo(sx + dir * u * 0.04, len * 0.5, ex, len);
      g.stroke();
      for (let k = 0.25; k <= 1; k += 0.25) {
        const s = u * 0.022;
        g.save();
        g.translate(sx + (ex - sx) * k, len * k);
        g.rotate(dir * (0.8 + r() * 0.6) * (k % 0.5 ? 1 : -1));
        g.drawImage(leafSprite('#3f8f4a'), -s / 2, -s / 2, s, s * 1.3);
        g.restore();
      }
      g.save();
      g.translate(ex, len);
      drawFlowerAt(g, speciesById(i % 2 ? 'lavender' : 'white-rose'), u * 0.014, { bloom: 0.8, spin: r() * 6, roll: 0, time: 0, stem: false });
      g.restore();
    }
  }
  // a vignette: the corners fall away into the night, so the garden has depth
  // (painted once with the garden, nothing per frame)
  const vg = g.createRadialGradient(w * 0.5, h * 0.42, Math.min(w, h) * 0.38, w * 0.5, h * 0.42, Math.hypot(w, h) * 0.62);
  vg.addColorStop(0, 'rgba(6, 2, 11, 0)');
  vg.addColorStop(1, 'rgba(6, 2, 11, 0.5)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  return c;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  rate: number;
}
interface Butterfly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  p: number;
  s: number;
  hue: [string, string];
}

/** Painted butterfly: four translucent veined wings, slender body, antennae. */
function drawButterfly(g: CanvasRenderingContext2D, b: Butterfly, t: number) {
  const flap = 0.18 + 0.82 * Math.abs(Math.sin(b.p));
  const heading = Math.atan2(b.vy, b.vx) * 0.3;
  g.save();
  g.translate(b.x, b.y);
  g.rotate(heading);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.35;
  g.drawImage(glowSprite(b.hue[0]), -b.s * 1.3, -b.s * 1.3, b.s * 2.6, b.s * 2.6);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.92;
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side * flap, 1);
    // forewing
    const fw = g.createLinearGradient(0, 0, b.s, -b.s * 0.8);
    fw.addColorStop(0, b.hue[1]);
    fw.addColorStop(0.7, b.hue[0]);
    fw.addColorStop(1, 'rgba(255, 244, 214,0.9)');
    g.fillStyle = fw;
    g.beginPath();
    g.moveTo(0, -b.s * 0.05);
    g.bezierCurveTo(b.s * 0.3, -b.s * 0.95, b.s * 1.05, -b.s * 0.9, b.s * 0.95, -b.s * 0.35);
    g.bezierCurveTo(b.s * 0.85, -b.s * 0.05, b.s * 0.4, b.s * 0.05, 0, b.s * 0.05);
    g.fill();
    // hindwing
    g.fillStyle = b.hue[1];
    g.beginPath();
    g.moveTo(0, b.s * 0.05);
    g.bezierCurveTo(b.s * 0.55, b.s * 0.05, b.s * 0.75, b.s * 0.55, b.s * 0.35, b.s * 0.7);
    g.bezierCurveTo(b.s * 0.15, b.s * 0.75, b.s * 0.05, b.s * 0.4, 0, b.s * 0.15);
    g.fill();
    // veins and a gold rim
    g.strokeStyle = 'rgba(255, 236, 190,0.55)';
    g.lineWidth = 0.7;
    g.beginPath();
    for (const k of [0.35, 0.6, 0.85]) {
      g.moveTo(0, 0);
      g.quadraticCurveTo(b.s * 0.4 * k, -b.s * 0.5 * k, b.s * k, -b.s * (0.75 - 0.3 * k));
    }
    g.stroke();
    g.fillStyle = 'rgba(255, 250, 235,0.85)';
    g.beginPath();
    g.arc(b.s * 0.72, -b.s * 0.55, b.s * 0.05, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // body + antennae
  g.fillStyle = '#161a2e';
  g.beginPath();
  g.ellipse(0, b.s * 0.1, b.s * 0.05, b.s * 0.32, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(34, 15, 54,0.9)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(0, -b.s * 0.18);
  g.quadraticCurveTo(-b.s * 0.1, -b.s * 0.45, -b.s * 0.2, -b.s * 0.5 + Math.sin(t * 3) * 1);
  g.moveTo(0, -b.s * 0.18);
  g.quadraticCurveTo(b.s * 0.1, -b.s * 0.45, b.s * 0.2, -b.s * 0.5 + Math.cos(t * 3) * 1);
  g.stroke();
  g.restore();
}

/** Animated welcome background: an enchanted night garden with petals, fireflies, butterflies and light rays. */
export function IntroCanvas({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const ps = new ParticleSystem(reduced ? 150 : 400);
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;
    let dpr = 1;
    let garden: HTMLCanvasElement | null = null;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, reduced ? 1 : 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      garden = w > 0 && h > 0 ? paintGarden(w, h, dpr) : null;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const flies: Firefly[] = [];
    for (let i = 0; i < (reduced ? 12 : 34); i++) flies.push({ x: rand(0, w), y: rand(h * 0.35, h), vx: rand(-10, 10), vy: rand(-8, 8), ph: rand(0, 10), rate: rand(0.6, 1.6) });
    const butterflies: Butterfly[] = [];
    const hues: [string, string][] = [
      ['#e8ddf3', '#b28ddf'],
      ['#f1def6', '#a866c4'],
      ['#fff1c4', '#f3c969'],
    ];
    for (let i = 0; i < (reduced ? 2 : 5); i++) butterflies.push({ x: rand(0, w), y: rand(h * 0.2, h * 0.9), vx: rand(-25, 25), vy: rand(-12, 8), p: rand(0, 10), s: rand(16, 26), hue: pick(hues) });

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      if (Math.random() < (reduced ? 3 : 7) * dt) {
        const [b, tp] = pick(PETAL_COLORS);
        ps.spawn({ sprite: petalSprite(b, tp), additive: false, x: rand(-50, w), y: -20, vx: rand(10, 40), vy: rand(25, 60), gravity: 6, turb: 35, flutter: 0.85, size: rand(10, 18), max: rand(12, 18), vrot: rand(-2, 2), drag: 0.1 });
      }
      ps.update(dt);
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (garden) g.drawImage(garden, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      // soft light rays slanting down through the garden
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const x = w * (0.12 + i * 0.19) + Math.sin(t * 0.13 + i) * w * 0.03;
        const a = 0.05 + 0.03 * Math.sin(t * 0.4 + i * 1.7);
        const gr = g.createLinearGradient(x, 0, x + h * 0.35, h);
        gr.addColorStop(0, `rgba(247, 231, 196,${a})`);
        gr.addColorStop(0.7, `rgba(213, 197, 231,${a * 0.35})`);
        gr.addColorStop(1, 'rgba(213, 197, 231,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - w * 0.02, 0);
        g.lineTo(x + w * (0.035 + 0.01 * i), 0);
        g.lineTo(x + h * 0.35 + w * 0.09, h);
        g.lineTo(x + h * 0.35 - w * 0.02, h);
        g.closePath();
        g.fill();
      }
      // fireflies: warm points that breathe on and off
      for (const f of flies) {
        f.vx += Math.sin(t * 0.8 + f.ph * 3) * 8 * dt;
        f.vy += Math.cos(t * 0.7 + f.ph * 2) * 8 * dt;
        f.vx *= 0.99;
        f.vy *= 0.99;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < -10) f.x = w + 10;
        if (f.x > w + 10) f.x = -10;
        if (f.y < h * 0.2) f.vy += 6 * dt;
        if (f.y > h + 10) f.y = h * 0.4;
        const on = Math.max(0, Math.sin(t * f.rate + f.ph)) ** 3;
        if (on < 0.02) continue;
        const s = 10 + 6 * on;
        g.globalAlpha = on;
        g.drawImage(glowSprite('#e8f59a'), f.x - s, f.y - s, s * 2, s * 2);
        g.globalAlpha = on * 0.9;
        g.fillStyle = '#fffbe0';
        g.fillRect(f.x - 1, f.y - 1, 2, 2);
      }
      g.globalAlpha = 1;
      g.restore();

      ps.render(g, dpr);
      for (const b of butterflies) {
        b.p += dt * 11;
        b.vx += Math.sin(t * 0.6 + b.s) * 14 * dt;
        b.vy += Math.cos(t * 0.8 + b.s) * 12 * dt;
        b.vx = Math.max(-40, Math.min(40, b.vx));
        b.vy = Math.max(-25, Math.min(25, b.vy));
        b.x += b.vx * dt;
        b.y += b.vy * dt + Math.sin(b.p * 0.5) * 0.4;
        if (b.x < -40) b.x = w + 30;
        if (b.x > w + 40) b.x = -30;
        if (b.y < -40) b.y = h + 30;
        if (b.y > h + 40) b.y = -30;
        drawButterfly(g, b, t);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      ps.clear();
    };
  }, [reduced]);
  return <canvas ref={ref} className="intro-canvas" aria-hidden />;
}
