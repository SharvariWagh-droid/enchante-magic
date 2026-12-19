import { describe, expect, it } from 'vitest';
import { FairyCompanion } from '../src/show/fairy/FairyCompanion';
import { makeHand } from './helpers';

const W = 1280;
const H = 720;
const issue = (h: ReturnType<typeof makeHand>) => FairyCompanion.placementIssue(h, W, H);

describe('Guide: hand placement coach', () => {
  it('is happy with a hand in the middle at a normal distance', () => {
    expect(issue(makeHand('open', 'right', 640, 420, 90))).toBeNull();
  });
  it('spots a hand half out of the picture, on the side you see it', () => {
    expect(issue(makeHand('open', 'right', 30, 420, 90))).toBe('cut-left');
    expect(issue(makeHand('open', 'left', 1255, 420, 90))).toBe('cut-right');
    expect(issue(makeHand('open', 'right', 640, 80, 90))).toBe('cut-top');
    expect(issue(makeHand('open', 'right', 640, 700, 90))).toBe('cut-bottom');
  });
  it('spots a hand too far or too close', () => {
    expect(issue(makeHand('open', 'right', 640, 420, 30))).toBe('too-far');
    expect(issue(makeHand('open', 'right', 640, 380, 300))).toBe('too-close');
  });
  it('spots a hand moving too fast', () => {
    expect(issue(makeHand('open', 'right', 640, 420, 90, { vel: { x: 2600, y: 0 } }))).toBe('too-fast');
  });
});
