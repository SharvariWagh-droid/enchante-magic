import { describe, expect, it } from 'vitest';
import { judgeFrames } from '../src/show/framePacing';

const fill = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));

describe('judgeFrames (automatic quality)', () => {
  it('60 fps with jitter and one shader stall is smooth, not slow', () => {
    const iv = fill(120, (i) => 16.7 + ((i % 5) - 2) * 0.8);
    iv[40] = 400;
    expect(judgeFrames(iv, 6)).toBe('smooth');
  });
  it('a steady 30 fps power-saving cap with little work is recognised as a cap', () => {
    expect(judgeFrames(fill(60, (i) => 33.3 + (i % 3) - 1), 5)).toBe('capped');
  });
  it('30 fps because the work takes too long is slow', () => {
    expect(judgeFrames(fill(60, () => 33.3), 30)).toBe('slow');
  });
  it('really slow frames are slow', () => {
    expect(judgeFrames(fill(50, (i) => 40 + (i % 7) * 3), 12)).toBe('slow');
  });
  it('a few samples are not judged', () => {
    expect(judgeFrames([100, 100], 50)).toBe('ok');
  });
});
