import { useEffect, useRef } from 'react';
import { drawMagicCircle, radialGlow } from '../effects/draw';
import { ParticleSystem } from '../effects/ParticleSystem';
import { glowSprite, petalSprite, starSprite, PETAL_COLORS } from '../effects/sprites';
import { pick, rand } from '../core/math';

/** Animated background for the welcome screen: petals, fireflies, butterflies, a glowing magic circle. */
export function IntroCanvas({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const ps = new ParticleSystem(reduced ? 250 : 700);
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, reduced ? 1 : 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const flies: { x: number; y: number; p: number; s: number; vx: number; vy: number; c: string }[] = [];
    for (let i = 0; i < (reduced ? 3 : 7); i++)
      flies.push({ x: rand(0, w), y: rand(h * 0.3, h), p: rand(0, 10), s: rand(18, 30), vx: rand(-30, 30), vy: rand(-20, 10), c: pick(['#ff8fc0', '#c8a8ff', '#f3c969']) });

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      if (Math.random() < (reduced ? 4 : 10) * dt) {
        const [b, tp] = pick(PETAL_COLORS);
        ps.spawn({ sprite: petalSprite(b, tp), additive: false, x: rand(-50, w), y: -20, vx: rand(10, 50), vy: rand(30, 80), gravity: 8, turb: 40, flutter: 0.85, size: rand(10, 20), max: rand(10, 16), vrot: rand(-2, 2), drag: 0.1 });
      }
      if (Math.random() < (reduced ? 6 : 16) * dt) {
        ps.spawn({ sprite: Math.random() < 0.7 ? glowSprite(pick(['#f3c969', '#ffd6e8', '#c8a8ff'])) : starSprite('#fff4d6'), x: rand(0, w), y: rand(0, h), vx: rand(-8, 8), vy: rand(-14, -2), turb: 14, size: rand(4, 10), max: rand(4, 8), twinkle: rand(2, 6), drag: 0.1 });
      }
      ps.update(dt);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.hypot(w, h) * 0.65);
      bg.addColorStop(0, '#2a1250');
      bg.addColorStop(0.45, '#160a30');
      bg.addColorStop(1, '#07030f');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      const R = Math.min(w, h) * 0.36;
      radialGlow(g, w / 2, h * 0.45, R * 1.4, '#8b5cf6', 0.35);
      drawMagicCircle(g, w / 2, h * 0.45, R, t * 0.6, 0.55, '#f3c969', '#c8a8ff');
      drawMagicCircle(g, w / 2, h * 0.45, R * 0.55, -t * 0.9, 0.35, '#ffb3d1', '#f3c969');
      ps.render(g, dpr);
      // butterflies
      for (const f of flies) {
        f.p += dt * 12;
        f.vx += Math.sin(t * 0.7 + f.s) * 10 * dt;
        f.vy += Math.cos(t * 0.9 + f.s) * 10 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt + Math.sin(t * 2 + f.s) * 0.3;
        if (f.x < -40) f.x = w + 30;
        if (f.x > w + 40) f.x = -30;
        if (f.y < -40) f.y = h + 30;
        if (f.y > h + 40) f.y = -30;
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(f.p));
        g.save();
        g.translate(f.x, f.y);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(glowSprite(f.c), -f.s, -f.s, f.s * 2, f.s * 2);
        g.globalCompositeOperation = 'source-over';
        g.scale(flap, 1);
        g.fillStyle = f.c;
        g.globalAlpha = 0.9;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse((s * f.s) / 3, -f.s / 6, f.s / 3, f.s / 4, s * 0.5, 0, Math.PI * 2);
          g.ellipse((s * f.s) / 4, f.s / 5, f.s / 5, f.s / 6, -s * 0.5, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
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
