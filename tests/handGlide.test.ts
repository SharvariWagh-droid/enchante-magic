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

  it('carries a moving hand on between camera results (no stop-and-go), never far past it', () => {
    const g = new HandGlide();
    // results every 140 ms (a busy laptop), the hand moving right at 400 px/s
    let x = 300;
    let t = 0;
    const xs: number[] = [];
    for (let r = 0; r < 6; r++) {
      const h = makeHand('open', 'right', x, 300, 100, { vel: { x: 400, y: 0 }, lastSeen: t });
      for (let f = 0; f < 8; f++) xs.push(g.update({ left: null, right: h }, 1 / 60).right!.palm.x);
      x += 56;
      t += 140;
    }
    // between results it keeps moving forward every drawn frame (the last result's frames)
    const last = xs.slice(-8);
    for (let i = 1; i < last.length; i++) expect(last[i]).toBeGreaterThan(last[i - 1]);
    // and it is never more than one palm ahead of where the hand was last found
    expect(Math.max(...xs) - (x - 56)).toBeLessThan(100 * 1.25);
  });

  it('does not carry a lost (stale) hand on', () => {
    const g = new HandGlide();
    const h = makeHand('open', 'right', 300, 300, 100, { vel: { x: 800, y: 0 }, stale: true });
    g.update({ left: null, right: h }, 1 / 60);
    let out = h;
    for (let i = 0; i < 30; i++) out = g.update({ left: null, right: h }, 1 / 60).right!;
    expect(Math.abs(out.palm.x - h.palm.x)).toBeLessThan(0.5);
  });

  it('snaps when the hand jumps far (a different hand), and lets a lost hand go', () => {
    const g = new HandGlide();
    g.update({ left: null, right: makeHand('open', 'right', 200, 300) }, 1 / 60);
    const far = makeHand('open', 'right', 1100, 300);
    expect(g.update({ left: null, right: far }, 1 / 60).right).toBe(far);
    expect(g.update({ left: null, right: null }, 1 / 60).right).toBeNull();
  });
});
