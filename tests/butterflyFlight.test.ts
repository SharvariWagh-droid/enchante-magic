import { describe, expect, it } from 'vitest';
import { flapWings, glideAmount, restWings, spriteOpen } from '../src/show/butterfly/flight';

const TAU = Math.PI * 2;

describe('butterfly wingbeat', () => {
  it('sweeps from raised over the back to below the body and back', () => {
    const angles = Array.from({ length: 200 }, (_, i) => flapWings((i / 200) * TAU).angle);
    expect(Math.max(...angles)).toBeGreaterThan(1.2);
    expect(Math.min(...angles)).toBeLessThan(-0.3);
    // continuous across beats
    expect(Math.abs(flapWings(TAU - 1e-6).angle - flapWings(0).angle)).toBeLessThan(0.01);
  });

  it('has a quicker downstroke than upstroke, and the downstroke lifts the body', () => {
    // lowest point reached at 40% of the beat
    expect(flapWings(0.4 * TAU).angle).toBeLessThan(flapWings(0.3 * TAU).angle);
    expect(flapWings(0.4 * TAU).angle).toBeLessThan(flapWings(0.5 * TAU).angle);
    expect(flapWings(0.2 * TAU).lift).toBeGreaterThan(0);
    expect(flapWings(0.2 * TAU).twist).toBeGreaterThan(0);
  });

  it('holds the wings in a shallow V while gliding', () => {
    for (let i = 0; i < 20; i++) {
      const w = flapWings((i / 20) * TAU, 1);
      expect(w.angle).toBeGreaterThan(0.15);
      expect(w.angle).toBeLessThan(0.4);
      expect(Math.abs(w.lift)).toBe(0);
    }
  });

  it('rests closed over the back and sometimes opens flat', () => {
    const a = Array.from({ length: 100 }, (_, i) => restWings((i / 100) * TAU).angle);
    expect(Math.max(...a)).toBeCloseTo(1.48, 2);
    expect(Math.min(...a)).toBeLessThan(0.15);
  });

  it('maps to a sensible 2D sprite width and glide amount', () => {
    expect(spriteOpen(0)).toBe(1);
    expect(spriteOpen(1.5)).toBeGreaterThanOrEqual(0.08);
    expect(spriteOpen(-0.38)).toBeGreaterThan(0.9);
    for (let t = 0; t < 60; t += 0.7) {
      const g = glideAmount(t, 3);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
    }
  });
});
