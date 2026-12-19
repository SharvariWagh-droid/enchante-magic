import { describe, expect, it } from 'vitest';
import { pushingOut, ThornVines } from '../src/show/rose/thorns';

describe('rose thorn trap', () => {
  it('breaks free only with the arms pushed wide', () => {
    expect(pushingOut(0.3, 0.12)).toBe(false);
    expect(pushingOut(0.62, 0)).toBe(true);
    // far from the camera: hands close in the frame, but wide for the size of the person
    expect(pushingOut(0.4, 0.08)).toBe(true);
    // a tiny (misdetected) head does not make a small spread count
    expect(pushingOut(0.28, 0.017)).toBe(false);
  });
  it('vines grow from the floor up and stay round the body', () => {
    const v = new ThornVines();
    const body = { cx: 400, top: 300, bottom: 700, hw: 120 };
    v.grow = 0;
    expect(v.points(body, 0)).toHaveLength(0);
    v.grow = 1;
    const pts = v.points(body, 0).flat();
    expect(pts.length).toBeGreaterThan(100);
    for (const p of pts) {
      expect(Math.abs(p.x - 400)).toBeLessThan(120 * 1.6);
      expect(p.y).toBeGreaterThan(250);
      expect(p.y).toBeLessThan(760);
    }
  });
});
