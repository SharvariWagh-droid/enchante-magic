import { describe, expect, it } from 'vitest';
import { handsCupped, palmFacing, palmNormal, palmsFacing, seedHold } from '../src/gestures/palmOrientation';
import type { HandSide, TrackedHand } from '../src/vision/types';
import { makeHand } from './helpers';

/** rotate a hand's landmarks about the horizontal (x) axis through its palm centre */
function tiltX(h: TrackedHand, deg: number): TrackedHand {
  const a = (deg * Math.PI) / 180;
  const c = h.palm;
  const lm = h.lm.map((p) => {
    const y = p.y - c.y;
    const z = p.z;
    return { x: p.x, y: c.y + y * Math.cos(a) - z * Math.sin(a), z: y * Math.sin(a) + z * Math.cos(a) };
  });
  return { ...h, lm };
}
const up = (side: HandSide, x: number, y: number) => tiltX(makeHand('open', side, x, y, 90), -90);
const down = (side: HandSide, x: number, y: number) => tiltX(makeHand('open', side, x, y, 90), 90);

describe('palm orientation', () => {
  it('a palm shown to the camera faces the camera, for both hands', () => {
    for (const side of ['left', 'right'] as const) {
      const n = palmNormal(makeHand('open', side, 400, 300).lm, side);
      expect(palmFacing(n)).toBe('camera');
    }
  });

  it('tilting the hand flat reads as palm up / palm down, for both hands', () => {
    for (const side of ['left', 'right'] as const) {
      expect(palmFacing(palmNormal(up(side, 400, 300).lm, side))).toBe('up');
      expect(palmFacing(palmNormal(down(side, 400, 300).lm, side))).toBe('down');
    }
  });

  it('a palm turned away from the camera faces away', () => {
    const h = tiltX(makeHand('open', 'right', 400, 300), 180);
    expect(palmFacing(palmNormal(h.lm, 'right'))).toBe('away');
  });
});

describe('seed hold (palms facing each other)', () => {
  it('left palm up underneath, right palm down above → holding', () => {
    const s = seedHold(up('left', 500, 420), down('right', 520, 250));
    expect(s.ok).toBe(true);
    expect(s.lower).toBe('left');
    expect(s.center.y).toBeGreaterThan(250);
    expect(s.center.y).toBeLessThan(420);
  });

  it('either hand may be the one underneath', () => {
    expect(seedHold(down('left', 500, 250), up('right', 520, 420)).lower).toBe('right');
  });

  it('refuses when both palms face the same way, or the palm-up hand is on top', () => {
    expect(seedHold(up('left', 500, 420), up('right', 520, 250)).ok).toBe(false);
    expect(seedHold(up('left', 500, 250), down('right', 520, 420)).ok).toBe(false);
  });

  it('refuses hands far apart sideways, and palms shown to the camera', () => {
    expect(seedHold(up('left', 100, 420), down('right', 900, 250)).ok).toBe(false);
    expect(seedHold(makeHand('open', 'left', 500, 420), makeHand('open', 'right', 520, 250)).ok).toBe(false);
  });
});

/** rotate a hand's landmarks about the vertical (y) axis through its palm centre */
function turnY(h: TrackedHand, deg: number): TrackedHand {
  const a = (deg * Math.PI) / 180;
  const c = h.palm;
  const lm = h.lm.map((p) => {
    const x = p.x - c.x;
    return { x: c.x + x * Math.cos(a) - p.z * Math.sin(a), y: p.y, z: x * Math.sin(a) + p.z * Math.cos(a) };
  });
  return { ...h, lm };
}

describe('palms facing (the Pocket Universe)', () => {
  // turning the thumb side away from the camera points the palm at the other hand
  const inL = (x: number, y: number) => turnY(makeHand('open', 'left', x, y, 90), 90);
  const inR = (x: number, y: number) => turnY(makeHand('open', 'right', x, y, 90), -90);

  it('palms turned toward each other, side by side and close → ok', () => {
    const l = inL(500, 300);
    const r = inR(700, 300);
    expect(palmNormal(l.lm, 'left').x).toBeGreaterThan(0.3);
    expect(palmNormal(r.lm, 'right').x).toBeLessThan(-0.3);
    expect(palmsFacing(l, r).ok).toBe(true);
  });

  it('palms shown flat to the camera do not count', () => {
    expect(palmsFacing(makeHand('open', 'left', 500, 300, 90), makeHand('open', 'right', 700, 300, 90)).ok).toBe(false);
  });

  it('refuses hands far apart, at different heights, or crossed', () => {
    expect(palmsFacing(inL(100, 300), inR(1000, 300)).ok).toBe(false);
    expect(palmsFacing(inL(500, 100), inR(700, 450)).ok).toBe(false);
    expect(palmsFacing(inL(700, 300), inR(500, 300)).ok).toBe(false);
  });

  it('needs both hands', () => {
    expect(palmsFacing(inL(500, 300), null).hint).toMatch(/both hands/);
  });
});

describe('hands cupped (the Dragon Egg)', () => {
  it('both palms up, side by side and close → holding the egg', () => {
    const c = handsCupped(up('left', 560, 400), up('right', 660, 400));
    expect(c.ok).toBe(true);
    expect(c.center.x).toBeCloseTo(610, 0);
  });

  it('palms shown to the camera also count (forgiving)', () => {
    expect(handsCupped(makeHand('open', 'left', 560, 400, 90), makeHand('open', 'right', 660, 400, 90)).ok).toBe(true);
  });

  it('refuses palms turned down, fists, hands far apart or at different heights', () => {
    expect(handsCupped(down('left', 560, 400), down('right', 660, 400)).hint).toMatch(/palms up/);
    expect(handsCupped(makeHand('fist', 'left', 560, 400, 90), up('right', 660, 400)).ok).toBe(false);
    expect(handsCupped(up('left', 200, 400), up('right', 900, 400)).ok).toBe(false);
    expect(handsCupped(up('left', 560, 250), up('right', 660, 450)).ok).toBe(false);
  });

  it('needs both hands', () => {
    expect(handsCupped(up('left', 560, 400), null).hint).toMatch(/both hands/);
  });
});
