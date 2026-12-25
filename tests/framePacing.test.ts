import { describe, expect, it } from 'vitest';
import { judgeFrames, shouldPace } from '../src/show/framePacing';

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

describe('30 fps pacing on slow machines', () => {
  it('paces when the recent average is under ~45 fps, not when the machine keeps up', () => {
    expect(shouldPace(Array(60).fill(40))).toBe(true); // 25 fps
    expect(shouldPace(Array(60).fill(25))).toBe(true); // 40 fps
    expect(shouldPace(Array(60).fill(16.7))).toBe(false); // 60 fps
    expect(shouldPace(Array(60).fill(20))).toBe(false); // 50 fps
    expect(shouldPace(Array(10).fill(50))).toBe(false); // too few frames to judge
  });

  it('treats steady 33 ms frames as the plan while paced, but still reacts to real overload', () => {
    const steady = Array(40).fill(33.4);
    expect(judgeFrames(steady, 20, true)).toBe('ok');
    expect(judgeFrames(steady, 20, false)).toBe('slow');
    expect(judgeFrames(Array(40).fill(50), 20, true)).toBe('slow');
    expect(judgeFrames(steady, 31, true)).toBe('slow');
    // never steps quality up while paced (it would oscillate)
    expect(judgeFrames(steady, 5, true)).toBe('ok');
  });
});
