import { describe, expect, it } from 'vitest';
import { FINGER_HEART, FingerHeartDetector, fingerHeartScore } from '../src/gestures/detectors/FingerHeartDetector';
import { heartColorFor } from '../src/show/heart/fingerHearts';
import { makeHand } from './helpers';

const L = (shape: Parameters<typeof makeHand>[0], opts = {}) => makeHand(shape, 'left', 300, 400, 100, opts);
const R = (shape: Parameters<typeof makeHand>[0], opts = {}) => makeHand(shape, 'right', 900, 400, 100, opts);

/** run the detector over `ms` of frames at 30 fps; returns every hit with its time */
function run(det: FingerHeartDetector, frames: { left: ReturnType<typeof L> | null; right: ReturnType<typeof R> | null }, from: number, ms: number) {
  const hits: { t: number; side: string }[] = [];
  for (let t = from; t <= from + ms; t += 33) for (const h of det.update(frames, t)) hits.push({ t, side: h.side });
  return hits;
}

describe('finger heart pose (single hand)', () => {
  it('scores the crossed thumb-and-index pose high, on either hand', () => {
    expect(fingerHeartScore(L('fingerHeart')).score).toBeGreaterThan(FINGER_HEART.enter);
    expect(fingerHeartScore(R('fingerHeart')).score).toBeGreaterThan(FINGER_HEART.enter);
  });
  it.each(['open', 'spread', 'fist', 'point', 'pinch', 'tuckedPinch', 'snapReady', 'snapRelease'] as const)('does not mistake %s for a finger heart', (shape) => {
    expect(fingerHeartScore(R(shape)).score).toBeLessThan(FINGER_HEART.enter);
    expect(fingerHeartScore(L(shape)).score).toBeLessThan(FINGER_HEART.enter);
  });
  it('ignores a poorly tracked or stale hand', () => {
    expect(fingerHeartScore(R('fingerHeart', { score: 0.4 })).score).toBe(0);
    expect(fingerHeartScore(R('fingerHeart', { stale: true })).score).toBe(0);
  });
  it('works at any distance from the camera (scale invariant)', () => {
    for (const size of [40, 100, 260]) expect(fingerHeartScore(makeHand('fingerHeart', 'right', 600, 400, size)).score).toBeGreaterThan(FINGER_HEART.enter);
  });
  it('places the heart between the crossed fingertips, above the palm', () => {
    const h = R('fingerHeart');
    const { at } = fingerHeartScore(h);
    expect(at.y).toBeLessThan(h.palm.y - h.size * 0.5);
  });
});

describe('FingerHeartDetector (debounce, hysteresis, cooldown)', () => {
  it('needs a short hold before the first heart (no single-frame flukes)', () => {
    const det = new FingerHeartDetector();
    expect(det.update({ left: null, right: R('fingerHeart') }, 0)).toHaveLength(0);
    const hits = run(det, { left: null, right: R('fingerHeart') }, 33, 300);
    expect(hits).toHaveLength(1);
    expect(hits[0].t).toBeGreaterThanOrEqual(FINGER_HEART.holdMs);
  });
  it('left and right hands make their own hearts, independently', () => {
    const det = new FingerHeartDetector();
    const left = run(det, { left: L('fingerHeart'), right: R('open') }, 0, 400);
    expect(left.map((h) => h.side)).toEqual(['left']);
    const det2 = new FingerHeartDetector();
    const both = run(det2, { left: L('fingerHeart'), right: R('fingerHeart') }, 0, 400);
    expect(both.map((h) => h.side).sort()).toEqual(['left', 'right']);
  });
  it('keeps making hearts, spaced out, while the pose is held', () => {
    const det = new FingerHeartDetector();
    const hits = run(det, { left: null, right: R('fingerHeart') }, 0, 4000);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(hits.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < hits.length; i++) expect(hits[i].t - hits[i - 1].t).toBeGreaterThanOrEqual(FINGER_HEART.repeatMs);
  });
  it('a repeated gesture makes another heart, but not faster than the cooldown', () => {
    const det = new FingerHeartDetector();
    let t = 0;
    const hits: number[] = [];
    // make the heart, open the hand, make it again, quickly, several times
    for (let k = 0; k < 6; k++) {
      for (const h of run(det, { left: null, right: R('fingerHeart') }, t, 250)) hits.push(h.t);
      t += 283;
      run(det, { left: null, right: R('open') }, t, 100);
      t += 133;
    }
    expect(hits.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < hits.length; i++) expect(hits[i] - hits[i - 1]).toBeGreaterThanOrEqual(FINGER_HEART.cooldownMs);
  });
  it('one wobbly frame does not end the pose (hysteresis) or start a second heart', () => {
    const det = new FingerHeartDetector();
    const a = run(det, { left: null, right: R('fingerHeart') }, 0, 300);
    det.update({ left: null, right: R('fingerHeart', { score: 0.55 }) }, 333); // a dropped frame
    const b = run(det, { left: null, right: R('fingerHeart') }, 366, 300);
    expect(a.length + b.length).toBe(1);
  });
  it('a fist, an open hand, a pinch and pointing never make hearts', () => {
    for (const shape of ['fist', 'open', 'pinch', 'tuckedPinch', 'point'] as const) {
      const det = new FingerHeartDetector();
      expect(run(det, { left: L(shape), right: R(shape) }, 0, 3000)).toHaveLength(0);
    }
  });
});

describe('finger heart colours', () => {
  it('pink high, red in the middle, purple low (with gentle variety)', () => {
    for (let i = 0; i < 20; i++) {
      expect(heartColorFor(0.1, 'left', i).family).toMatch(/pink|lavender|peach|gold|rainbow/);
      expect(heartColorFor(0.5, 'right', i).family).toMatch(/red|peach|gold|rainbow|pink/);
      expect(heartColorFor(0.9, 'right', i).family).toMatch(/purple|blue|lavender|rainbow/);
    }
  });
  it('mostly uses the colour of the height band', () => {
    const count = (y: number, fam: string) => Array.from({ length: 100 }, (_, i) => heartColorFor(y, 'right', i)).filter((c) => c.family === fam).length;
    expect(count(0.1, 'pink')).toBeGreaterThan(55);
    expect(count(0.5, 'red')).toBeGreaterThan(55);
    expect(count(0.9, 'purple')).toBeGreaterThan(55);
  });
  it('each hand starts in its own colour in the middle band: left pink, right red', () => {
    expect(heartColorFor(0.5, 'left', 0).family).toBe('pink');
    expect(heartColorFor(0.5, 'right', 0).family).toBe('red');
  });
});
