import { describe, expect, it } from 'vitest';
import { circleTurns, pushRatio, riseAmount, swipe, waveCount, type PalmSample } from '../src/show/awakening/motion';

const U = 800; // stage unit (px)
const track = (n: number, f: (i: number) => Partial<PalmSample>, dt = 33): PalmSample[] =>
  Array.from({ length: n }, (_, i) => ({ t: i * dt, x: 400, y: 400, size: 100, ...f(i) }));

describe('awakening palm motions', () => {
  it('counts circles, and ignores a still or jittering hand', () => {
    const circle = track(60, (i) => ({ x: 400 + Math.cos(i * 0.2) * 90, y: 400 + Math.sin(i * 0.2) * 90 }));
    expect(circleTurns(circle, U)).toBeGreaterThan(1.7);
    const jitter = track(60, (i) => ({ x: 400 + Math.cos(i * 2.1) * 8, y: 400 + Math.sin(i * 1.3) * 8 }));
    expect(circleTurns(jitter, U)).toBeLessThan(0.3);
    // back-and-forth along a line is not a circle
    const line = track(60, (i) => ({ x: 400 + Math.sin(i * 0.3) * 120 }));
    expect(circleTurns(line, U)).toBeLessThan(0.3);
  });

  it('counts side-to-side waves', () => {
    const wave = track(90, (i) => ({ x: 400 + Math.sin(i * 0.25) * 140 }));
    expect(waveCount(wave, U)).toBeGreaterThanOrEqual(5);
    const small = track(90, (i) => ({ x: 400 + Math.sin(i * 0.25) * 20 }));
    expect(waveCount(small, U)).toBe(0);
  });

  it('measures a rise from low to high', () => {
    const rise = track(40, (i) => ({ y: 700 - i * 12 }));
    expect(riseAmount(rise, U)).toBeGreaterThan(0.55);
    const fall = track(40, (i) => ({ y: 200 + i * 12 }));
    expect(riseAmount(fall, U)).toBe(0);
  });

  it('measures a push toward the camera', () => {
    const push = track(20, (i) => ({ size: 80 + i * 3 }));
    expect(pushRatio(push)).toBeGreaterThan(1.6);
  });

  it('detects a fast sideways cut, not a slow drift or a vertical move', () => {
    const cut = track(10, (i) => ({ x: 300 + i * 40 }), 25);
    expect(swipe(cut, U)).toBe(1);
    const slow = track(10, (i) => ({ x: 300 + i * 6 }), 33);
    expect(swipe(slow, U)).toBe(0);
    const down = track(10, (i) => ({ y: 200 + i * 40 }), 25);
    expect(swipe(down, U)).toBe(0);
  });
});
