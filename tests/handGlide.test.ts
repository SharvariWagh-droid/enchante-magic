import { describe, expect, it } from 'vitest';
import { HandGlide } from '../src/vision/handGlide';
import { makeHand } from './helpers';

describe('HandGlide (smooth hands for drawing)', () => {
  it('shows a new hand exactly where it was found', () => {
    const g = new HandGlide();
    const h = makeHand('open', 'right', 300, 300);
    expect(g.update({ left: null, right: h }, 1 / 60).right).toBe(h);
  });

  it('glides toward the latest result between camera frames instead of jumping', () => {
    const g = new HandGlide();
    const a = makeHand('open', 'right', 300, 300);
    g.update({ left: null, right: a }, 1 / 60);
    const b = makeHand('open', 'right', 340, 300);
    const xs: number[] = [];
    for (let i = 0; i < 12; i++) xs.push(g.update({ left: null, right: b }, 1 / 60).right!.palm.x);
    // it moves every drawn frame, always forward, never past the hand, and arrives
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    expect(xs[0]).toBeGreaterThan(a.palm.x);
    expect(xs[0]).toBeLessThan(b.palm.x);
    expect(b.palm.x - xs[xs.length - 1]).toBeLessThan(1.5);
  });

  it('keeps the tracked hand\u2019s shape, features and staleness (gestures are unchanged)', () => {
    const g = new HandGlide();
    g.update({ left: makeHand('open', 'left', 300, 300), right: null }, 1 / 60);
    const fist = makeHand('fist', 'left', 310, 300);
    const out = g.update({ left: fist, right: null }, 1 / 60).left!;
    expect(out.features).toBe(fist.features);
    expect(out.stale).toBe(fist.stale);
    expect(out.palm.x).toBeLessThan(fist.palm.x);
  });

  it('snaps when the hand jumps far (a different hand), and lets a lost hand go', () => {
    const g = new HandGlide();
    g.update({ left: null, right: makeHand('open', 'right', 200, 300) }, 1 / 60);
    const far = makeHand('open', 'right', 1100, 300);
    expect(g.update({ left: null, right: far }, 1 / 60).right).toBe(far);
    expect(g.update({ left: null, right: null }, 1 / 60).right).toBeNull();
  });
});
