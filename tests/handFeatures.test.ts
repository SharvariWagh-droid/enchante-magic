import { describe, expect, it } from 'vitest';
import { makeHand } from './helpers';

describe('static hand shapes', () => {
  it.each([
    ['open', 'open'],
    ['spread', 'spread'],
    ['fist', 'fist'],
    ['point', 'point'],
    ['pinch', 'pinch'],
  ] as const)('%s is classified as %s', (synth, expected) => {
    for (const side of ['left', 'right'] as const) {
      expect(makeHand(synth, side, 400, 300).features.shape).toBe(expected);
    }
  });

  it('counts fingers', () => {
    expect(makeHand('open', 'right', 300, 300).features.fingerCount).toBe(5);
    expect(makeHand('point', 'right', 300, 300).features.fingerCount).toBe(1);
    expect(makeHand('fist', 'right', 300, 300).features.fingerCount).toBe(0);
  });

  it('is scale invariant', () => {
    expect(makeHand('pinch', 'right', 300, 300, 40).features.shape).toBe('pinch');
    expect(makeHand('fist', 'right', 300, 300, 250).features.shape).toBe('fist');
  });

  it('a fist is never a pinch', () => {
    expect(makeHand('fist', 'left', 300, 300).features.shape).not.toBe('pinch');
  });

  it('snap position presses thumb to middle finger', () => {
    const f = makeHand('snapReady', 'right', 300, 300).features;
    expect(f.thumbMiddleRatio).toBeLessThan(0.42);
    expect(makeHand('open', 'right', 300, 300).features.thumbMiddleRatio).toBeGreaterThan(0.72);
  });
});
