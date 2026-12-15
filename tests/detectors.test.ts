import { describe, expect, it } from 'vitest';
import { CircleDetector } from '../src/gestures/detectors/CircleDetector';
import { StrokeDetector } from '../src/gestures/detectors/StrokeDetector';
import { ClapDetector } from '../src/gestures/detectors/ClapDetector';
import { SnapDetector } from '../src/gestures/detectors/SnapDetector';
import { PinchDetector } from '../src/gestures/detectors/PinchDetector';
import { PortalDetector } from '../src/gestures/detectors/PortalDetector';
import { HeartDetector } from '../src/gestures/detectors/HeartDetector';
import { BloomDetector } from '../src/gestures/detectors/BloomDetector';
import { RaiseDetector } from '../src/gestures/detectors/RaiseDetector';
import { ShapeHold } from '../src/gestures/detectors/ShapeHold';
import { FingerCountDetector } from '../src/gestures/detectors/FingerCountDetector';
import { makeHand, withTips } from './helpers';

const FPS = 30;
const dt = 1000 / FPS;

describe('CircleDetector (movement trajectory)', () => {
  const run = (path: (k: number) => { x: number; y: number } | null, frames: number) => {
    const c = new CircleDetector();
    let hit = null;
    for (let k = 0; k < frames && !hit; k++) hit = c.update(path(k), 80, 720, 1000 + k * dt);
    return hit;
  };

  it('detects a drawn circle and its centre', () => {
    const hit = run((k) => {
      const a = (k / 40) * Math.PI * 2;
      return { x: 500 + Math.cos(a) * 120 + Math.sin(k) * 4, y: 300 + Math.sin(a) * 120 };
    }, 60);
    expect(hit).not.toBeNull();
    expect(hit!.radius).toBeGreaterThan(100);
    expect(hit!.radius).toBeLessThan(140);
    expect(Math.abs(hit!.center.x - 500)).toBeLessThan(25);
  });

  it('detects counter-clockwise circles too', () => {
    const hit = run((k) => {
      const a = -(k / 35) * Math.PI * 2;
      return { x: 400 + Math.cos(a) * 90, y: 300 + Math.sin(a) * 90 };
    }, 60);
    expect(hit?.direction).toBe(-1);
  });

  it('survives short pose dropouts at a low frame rate (6 fps)', () => {
    const c = new CircleDetector();
    let hit = null;
    for (let k = 0; k < 40 && !hit; k++) {
      const a = (k / 12) * Math.PI * 2; // 2 s per turn at 6 fps
      const lost = k % 5 === 3 || k % 5 === 4; // two frames (~330 ms) without a pointing hand
      hit = c.update(lost ? null : { x: 480 + Math.cos(a) * 110, y: 300 + Math.sin(a) * 110 }, 70, 540, 1000 + k * 166);
    }
    expect(hit).not.toBeNull();
  });

  it('ignores a raised but still finger', () => {
    expect(run(() => ({ x: 400 + Math.random(), y: 300 + Math.random() }), 120)).toBeNull();
  });

  it('ignores straight lines and back-and-forth waving', () => {
    expect(run((k) => ({ x: 200 + k * 8, y: 300 }), 90)).toBeNull();
    expect(run((k) => ({ x: 400 + Math.sin(k / 4) * 150, y: 300 }), 120)).toBeNull();
  });

  it('ignores a half circle', () => {
    expect(
      run((k) => {
        const a = Math.min(k / 40, 0.5) * Math.PI * 2;
        return { x: 400 + Math.cos(a) * 100, y: 300 + Math.sin(a) * 100 };
      }, 90),
    ).toBeNull();
  });

  it('ignores tiny circles (finger jitter scale)', () => {
    expect(
      run((k) => {
        const a = (k / 20) * Math.PI * 2;
        return { x: 400 + Math.cos(a) * 8, y: 300 + Math.sin(a) * 8 };
      }, 60),
    ).toBeNull();
  });
});

describe('StrokeDetector (left hand across the flower)', () => {
  const flower = { center: { x: 600, y: 300 }, radius: 60 };
  it('detects a sweep across the flower', () => {
    const s = new StrokeDetector();
    let hit = null;
    for (let k = 0; k <= 20 && !hit; k++) hit = s.update({ x: 450 + k * 15, y: 310 }, flower, k * dt);
    expect(hit).not.toBeNull();
    expect(hit!.direction.x).toBeGreaterThan(0.9);
  });
  it('ignores a hand that approaches and retreats on the same side', () => {
    const s = new StrokeDetector();
    let hit = null;
    for (let k = 0; k <= 40 && !hit; k++) hit = s.update({ x: 450 + Math.sin(k / 6) * 100, y: 300 }, flower, k * dt);
    expect(hit).toBeNull();
  });
  it('ignores a hand passing far above the flower', () => {
    const s = new StrokeDetector();
    let hit = null;
    for (let k = 0; k <= 20 && !hit; k++) hit = s.update({ x: 450 + k * 15, y: 100 }, flower, k * dt);
    expect(hit).toBeNull();
  });
  it('has a cooldown between transformations', () => {
    const s = new StrokeDetector();
    let hits = 0;
    for (let k = 0; k < 40; k++) {
      const x = k < 20 ? 450 + k * 15 : 750 - (k - 20) * 15;
      if (s.update({ x, y: 300 }, flower, k * 20)) hits++;
    }
    expect(hits).toBe(1);
  });
});

describe('ClapDetector', () => {
  const W = 1280;
  const simulate = (opts: { speedFrames: number; centerX: number; transientAt?: number; requireSound?: boolean }) => {
    const c = new ClapDetector();
    let hit = null;
    const frames = opts.speedFrames + 15;
    for (let k = 0; k < frames && !hit; k++) {
      const t = 1000 + k * dt;
      const p = Math.min(k / opts.speedFrames, 1);
      const half = 350 * (1 - p) + 40;
      const L = makeHand('open', 'left', opts.centerX - half, 400, 90);
      const R = makeHand('open', 'right', opts.centerX + half, 400, 90);
      const tr = opts.transientAt !== undefined && Math.abs(opts.transientAt - t) < dt / 2 ? [t] : [];
      hit = c.update(L, R, W, t, tr, opts.requireSound ?? false);
    }
    return hit;
  };
  it('detects a fast clap in the centre', () => {
    expect(simulate({ speedFrames: 8, centerX: 640 })).not.toBeNull();
  });
  it('uses the sound to confirm when present', () => {
    const hit = simulate({ speedFrames: 8, centerX: 640, transientAt: 1000 + 8 * dt });
    expect(hit?.audio).toBe(true);
  });
  /** frames at ~7 fps; each hand is [x, stale] or missing. The last frame is
   *  repeated for 0.5 s so a pending (sound-optional) clap can resolve. */
  const mergedRun = (frames: { L?: [number, boolean]; R?: [number, boolean] }[]) => {
    const c = new ClapDetector();
    const mk = (side: 'left' | 'right', v?: [number, boolean]) => (v ? { ...makeHand('open', side, v[0], 400, 90), stale: v[1] } : null);
    const seq = [...frames, ...Array(4).fill(frames[frames.length - 1])];
    let hit: ReturnType<ClapDetector["update"]> = null;
    seq.forEach((f, k) => {
      hit = hit ?? c.update(mk('left', f.L), mk('right', f.R), W, 1000 + k * 140, [], false);
    });
    return hit;
  };
  it('detects a fast clap when the hands merge into one detection on contact', () => {
    // apart, then a single detection near the middle while the other hand goes stale
    expect(mergedRun([{ L: [240, false], R: [1040, false] }, { L: [240, true], R: [660, false] }, { R: [655, false] }])).not.toBeNull();
  });
  it('does not mistake one hand leaving the frame for a clap', () => {
    // the right hand vanishes while the left stays where it was
    expect(mergedRun([{ L: [240, false], R: [1040, false] }, { L: [240, false], R: [1040, true] }, { L: [242, false] }])).toBeNull();
  });
  it('does not fire when the hands were never far apart', () => {
    expect(mergedRun([{ L: [560, false], R: [720, false] }, { L: [560, true], R: [640, false] }, { R: [640, false] }])).toBeNull();
  });
  it('rejects a slow approach (hands just moving together)', () => {
    expect(simulate({ speedFrames: 90, centerX: 640 })).toBeNull();
  });
  it('rejects claps far from the centre', () => {
    expect(simulate({ speedFrames: 8, centerX: 120 })).toBeNull();
  });
  it('requires a sound when configured', () => {
    expect(simulate({ speedFrames: 8, centerX: 640, requireSound: true })).toBeNull();
    expect(simulate({ speedFrames: 8, centerX: 640, requireSound: true, transientAt: 1000 + 9 * dt })).not.toBeNull();
  });
});

describe('SnapDetector', () => {
  const frames = (seq: ('ready' | 'release' | 'fist' | 'none')[], transientFrame: number | null, mode: 'audio+hand' | 'hand' | 'flick') => {
    const s = new SnapDetector();
    let hit: ReturnType<SnapDetector["update"]> = null;
    seq.forEach((st, k) => {
      if (hit) return;
      const t = 1000 + k * dt;
      const R = st === 'none' ? null : makeHand(st === 'ready' ? 'snapReady' : st === 'release' ? 'snapRelease' : 'fist', 'right', 600, 300, 90, { shapeSince: t });
      hit = s.update({ left: null, right: R }, t, transientFrame === k ? [t] : [], mode);
    });
    return hit;
  };
  it('fires on a sharp sound after the snap position', () => {
    expect(frames(['ready', 'ready', 'ready', 'none', 'none'], 3, 'audio+hand')).not.toBeNull();
  });
  it('ignores sounds when no hand is in the snap position', () => {
    expect(frames(['fist', 'fist', 'release', 'release'], 2, 'audio+hand')).toBeNull();
    expect(frames(['none', 'none', 'none'], 1, 'audio+hand')).toBeNull();
  });
  it('ignores the snap position without a sound', () => {
    expect(frames(['ready', 'ready', 'ready', 'none', 'none', 'none'], null, 'audio+hand')).toBeNull();
  });
  it('visual mode detects press → release', () => {
    expect(frames(['ready', 'ready', 'release'], null, 'hand')).not.toBeNull();
  });
  it('flick mode: fist then open', () => {
    const s = new SnapDetector();
    let t = 1000;
    s.update({ left: null, right: makeHand('fist', 'right', 600, 300, 90, { shapeSince: t - 400 }) }, t, [], 'flick');
    t += 150;
    const r = s.update({ left: null, right: makeHand('spread', 'right', 600, 300, 90, { shapeSince: t }) }, t, [], 'flick');
    expect(r).not.toBeNull();
  });
});

describe('PinchDetector', () => {
  it('starts, holds and ends with hysteresis', () => {
    const p = new PinchDetector();
    const pinch = makeHand('pinch', 'right', 300, 300);
    const open = makeHand('open', 'right', 300, 300);
    expect(p.update(pinch, 0)).toBeNull();
    expect(p.update(pinch, 33)).toBe('start');
    expect(p.update(pinch, 66)).toBe('hold');
    expect(p.update(open, 99)).toBe('end');
  });
  it('survives a brief tracking dropout', () => {
    const p = new PinchDetector();
    const pinch = makeHand('pinch', 'right', 300, 300);
    p.update(pinch, 0);
    p.update(pinch, 33);
    expect(p.update(null, 66)).toBe('hold');
    expect(p.update(null, 300)).toBe('end');
  });
});

describe('PortalDetector', () => {
  it('opens as palms move apart after touching', () => {
    const d = new PortalDetector();
    let t = 0;
    for (let k = 0; k < 12; k++, t += dt) d.update(makeHand('open', 'left', 590, 300), makeHand('open', 'right', 690, 300), t);
    expect(d.state.phase).toBe('armed');
    for (let k = 0; k < 20; k++, t += dt) {
      d.update(makeHand('open', 'left', 590 - k * 12, 300), makeHand('open', 'right', 690 + k * 12, 300), t);
    }
    expect(d.state.phase).toBe('open');
    expect(d.state.radius).toBeGreaterThan(100);
  });
  it('does not open when hands simply appear apart', () => {
    const d = new PortalDetector();
    for (let k = 0; k < 30; k++) d.update(makeHand('open', 'left', 300, 300), makeHand('open', 'right', 900, 300), k * dt);
    expect(d.state.phase).toBe('idle');
  });
});

describe('HeartDetector', () => {
  const heartHands = () => {
    const L = withTips(makeHand('open', 'left', 520, 360), { 8: { x: 600, y: 240 }, 4: { x: 600, y: 420 } });
    const R = withTips(makeHand('open', 'right', 680, 360), { 8: { x: 610, y: 245 }, 4: { x: 605, y: 425 } });
    return [L, R] as const;
  };
  it('recognises index tips touching above touching thumbs, after a hold', () => {
    const d = new HeartDetector();
    const [L, R] = heartHands();
    let hit = null;
    for (let k = 0; k < 20 && !hit; k++) hit = d.update(L, R, k * dt);
    expect(hit).not.toBeNull();
  });
  it('rejects two separate open hands', () => {
    const d = new HeartDetector();
    let hit = null;
    for (let k = 0; k < 20 && !hit; k++) hit = d.update(makeHand('open', 'left', 400, 300), makeHand('open', 'right', 800, 300), k * dt);
    expect(hit).toBeNull();
  });
});

describe('BloomDetector', () => {
  it('opens when the palm pushes toward the camera', () => {
    const b = new BloomDetector();
    b.start(makeHand('open', 'right', 900, 400, 100), 640);
    expect(b.update(makeHand('open', 'right', 900, 400, 110))).toBeCloseTo(0.5, 1);
    expect(b.update(makeHand('open', 'right', 900, 400, 125))).toBe(1);
  });
  it('opens when the palm moves inward toward the body', () => {
    const b = new BloomDetector();
    b.start(makeHand('open', 'right', 900, 400, 100), 640);
    expect(b.update(makeHand('open', 'right', 1000, 400, 100))).toBe(0); // outward: nothing
    expect(b.update(makeHand('open', 'right', 800, 400, 100))).toBeGreaterThan(0.9);
  });
  it('never closes again', () => {
    const b = new BloomDetector();
    b.start(makeHand('open', 'right', 900, 400, 100), 640);
    b.update(makeHand('open', 'right', 900, 400, 112));
    const p = b.progress;
    b.update(makeHand('open', 'right', 900, 400, 90));
    expect(b.progress).toBeCloseTo(p, 6);
  });
  it('several short pushes keep opening it (pulling back re-arms)', () => {
    const b = new BloomDetector();
    b.start(makeHand('open', 'right', 900, 400, 100), 640);
    b.update(makeHand('open', 'right', 900, 400, 108)); // first push: ~0.4
    const first = b.progress;
    b.update(makeHand('open', 'right', 900, 400, 96)); // pull back
    expect(b.progress).toBe(first);
    b.update(makeHand('open', 'right', 900, 400, 104)); // push again from further away
    expect(b.progress).toBeGreaterThan(first + 0.3);
  });
});

describe('RaiseDetector, ShapeHold and FingerCount', () => {
  it('both hands above the head for a moment triggers once', () => {
    const r = new RaiseDetector();
    const head = { center: { x: 640, y: 300 }, width: 160 } as never;
    let hits = 0;
    for (let k = 0; k < 60; k++) if (r.update(makeHand('open', 'left', 400, 120), makeHand('open', 'right', 880, 120), head, 720, k * dt)) hits++;
    expect(hits).toBe(1);
  });
  it('one raised hand is not enough', () => {
    const r = new RaiseDetector();
    const head = { center: { x: 640, y: 300 }, width: 160 } as never;
    let hits = 0;
    for (let k = 0; k < 60; k++) if (r.update(makeHand('open', 'left', 400, 120), makeHand('open', 'right', 880, 500), head, 720, k * dt)) hits++;
    expect(hits).toBe(0);
  });
  it('ShapeHold fires once per hold', () => {
    const s = new ShapeHold(['fist'], 300);
    let hits = 0;
    for (let k = 0; k < 40; k++) if (s.update(makeHand('fist', 'left', 300, 300, 100, { shapeSince: 0 }), k * dt)) hits++;
    expect(hits).toBe(1);
  });
  it('FingerCount needs a steady count', () => {
    const f = new FingerCountDetector();
    let got: number | null = null;
    for (let k = 0; k < 30 && got === null; k++) got = f.update(makeHand('point', 'left', 300, 300), k * dt);
    expect(got).toBe(1);
  });
});
