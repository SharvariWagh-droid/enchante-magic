import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FingerHeartDetector } from '../src/gestures/detectors/FingerHeartDetector';
import { FingerHearts } from '../src/show/heart/fingerHearts';
import type { ParticleSystem } from '../src/effects/ParticleSystem';
import { makeHand } from './helpers';

// a do-nothing 2D canvas, so the sprites can be "painted" under node
beforeAll(() => {
  const ctx: unknown = new Proxy(
    {},
    {
      get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}),
      set: () => true,
    },
  );
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  vi.stubGlobal(
    'Path2D',
    class {
      moveTo() {}
      lineTo() {}
      bezierCurveTo() {}
      quadraticCurveTo() {}
      closePath() {}
      arc() {}
      ellipse() {}
    },
  );
});
afterAll(() => vi.unstubAllGlobals());

describe('finger hearts turn into flowers', () => {
  it('a heart sheds petals, then bursts into blossoms before it fades, and is gone after its life', () => {
    const spawned: { size: number; grow?: number }[] = [];
    const particles = { spawn: (p: { size: number; grow?: number }) => spawned.push(p) } as unknown as ParticleSystem;
    const fh = new FingerHearts();
    fh.spawn(500, 500, 'right', 0.5, 700, 0);
    expect(fh.count).toBe(1);
    let t = 0;
    const blossomsAt: number[] = [];
    while (t < 6.5) {
      const before = spawned.length;
      fh.update(1 / 30, 700, 1, particles, null);
      t += 1 / 30;
      // the blossoms grow as they drift (grow > 1)
      if (spawned.slice(before).some((p) => (p.grow ?? 1) >= 1.8)) blossomsAt.push(t);
    }
    expect(blossomsAt.length).toBeGreaterThan(0);
    // they come near the end of its life, not at its birth
    expect(blossomsAt[0]).toBeGreaterThan(3);
    expect(fh.count).toBe(0);
  });
});

describe('finger heart detection is steady', () => {
  it('one lost frame in the middle of a held pose does not start a second heart', () => {
    const det = new FingerHeartDetector();
    const heart = makeHand('fingerHeart', 'right', 900, 400, 100);
    const open = makeHand('open', 'right', 900, 400, 100);
    let hits = 0;
    // (a pose held longer repeats a heart every FINGER_HEART.repeatMs: stay inside one)
    for (let t = 0; t < 1200; t += 33) {
      const frame = t > 600 && t < 640 ? open : heart;
      hits += det.update({ left: null, right: frame }, t).length;
    }
    expect(hits).toBe(1);
  });
});
