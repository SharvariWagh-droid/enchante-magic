import { describe, expect, it } from 'vitest';
import { HandTracker } from '../src/vision/HandTracker';
import { handPoints } from './helpers';

const raw = (cxNorm: number, label: string) => ({
  label,
  score: 0.9,
  landmarks: handPoints('open').map(([x, y, z]) => ({ x: cxNorm + x * 0.06, y: 0.5 + y * 0.1, z: z * 0.06 })),
});
const frame = { width: 1280, height: 720 };

describe('HandTracker', () => {
  it('mirrors x and keeps MediaPipe labels as the anatomical hand', () => {
    const tr = new HandTracker({ swapHands: false, occlusionGraceMs: 250 });
    // In a raw (un-mirrored) frame the user's left hand is on the image's right.
    const out = tr.update([raw(0.75, 'Left')], frame, 0);
    expect(out.left).not.toBeNull();
    expect(out.left!.palm.x).toBeLessThan(640); // appears on the left of the mirrored preview
  });

  it('can swap labels for cameras that mirror in hardware', () => {
    const tr = new HandTracker({ swapHands: true, occlusionGraceMs: 250 });
    expect(tr.update([raw(0.75, 'Left')], frame, 0).right).not.toBeNull();
  });

  it('disambiguates two hands with the same label by position', () => {
    const tr = new HandTracker({ swapHands: false, occlusionGraceMs: 250 });
    const out = tr.update([raw(0.25, 'Right'), raw(0.75, 'Right')], frame, 0);
    expect(out.left!.palm.x).toBeLessThan(out.right!.palm.x);
  });

  it('holds a hand through brief occlusion, then drops it', () => {
    const tr = new HandTracker({ swapHands: false, occlusionGraceMs: 250 });
    tr.update([raw(0.3, 'Right')], frame, 0);
    expect(tr.update([], frame, 100).right?.stale).toBe(true);
    expect(tr.update([], frame, 400).right).toBeNull();
  });

  it('keeps identity when the label flickers for a frame', () => {
    const tr = new HandTracker({ swapHands: false, occlusionGraceMs: 250 });
    for (let k = 0; k < 5; k++) tr.update([raw(0.3, 'Right')], frame, k * 33);
    const out = tr.update([raw(0.3, 'Left')], frame, 200);
    expect(out.right && !out.right.stale).toBe(true);
  });
});
