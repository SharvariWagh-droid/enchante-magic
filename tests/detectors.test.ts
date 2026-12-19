import { describe, expect, it } from 'vitest';
import { CircleDetector } from '../src/gestures/detectors/CircleDetector';
import { StrokeDetector } from '../src/gestures/detectors/StrokeDetector';
import { PalmsTogetherDetector } from '../src/gestures/detectors/PalmsTogetherDetector';
import { SnapDetector } from '../src/gestures/detectors/SnapDetector';
import { PortalDetector } from '../src/gestures/detectors/PortalDetector';
import { HeartDetector } from '../src/gestures/detectors/HeartDetector';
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

  it('accepts a wobbly hand-drawn circle that does not quite close (~310°)', () => {
    const hit = run((k) => {
      if (k > 36) return null;
      const a = (k / 36) * (310 / 360) * Math.PI * 2;
      const r = 110 * (1 + 0.12 * Math.sin(a * 3));
      return { x: 500 + Math.cos(a) * r, y: 300 + Math.sin(a) * r };
    }, 40);
    expect(hit).not.toBeNull();
  });

  it('does not take a back-and-forth wave for a circle', () => {
    const hit = run((k) => ({ x: 500 + Math.sin(k / 5) * 150, y: 300 + Math.sin(k / 2.5) * 6 }), 120);
    expect(hit).toBeNull();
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

describe('PalmsTogetherDetector (royal tiara)', () => {
  /** frames at ~15 fps; each hand is [x, stale] or missing */
  const run = (frames: { L?: [number, boolean]; R?: [number, boolean] }[]) => {
    const d = new PalmsTogetherDetector();
    const mk = (side: 'left' | 'right', v?: [number, boolean]) => (v ? { ...makeHand('open', side, v[0], 400, 90), stale: v[1] } : null);
    let hit: ReturnType<PalmsTogetherDetector['update']> = null;
    frames.forEach((f, k) => {
      hit = hit ?? d.update(mk('left', f.L), mk('right', f.R), 1000 + k * 66);
    });
    return hit;
  };
  const apart = { L: [300, false], R: [700, false] } as const;
  const together = { L: [470, false], R: [560, false] } as const;
  const hold = (f: object, n: number) => Array(n).fill(f);

  it('fires after the palms come together from apart and stay together', () => {
    expect(run([...hold(apart, 3), ...hold(together, 8)] as never)).not.toBeNull();
  });
  it('needs the hold: a brief touch is not enough', () => {
    expect(run([...hold(apart, 3), ...hold(together, 3), ...hold(apart, 4)] as never)).toBeNull();
  });
  it('does not fire if the hands start (and stay) close together', () => {
    expect(run(hold(together, 20) as never)).toBeNull();
  });
  it('ignores sounds entirely: nothing fires while the hands stay apart', () => {
    expect(run(hold(apart, 30) as never)).toBeNull();
  });
  it('counts two touching hands merging into one detection', () => {
    const near = { L: [430, false], R: [600, false] };
    expect(run([...hold(apart, 3), near, ...hold({ R: [515, false] }, 8)] as never)).not.toBeNull();
  });
  it('does not mistake one hand leaving the frame for a touch', () => {
    expect(run([...hold(apart, 3), ...hold({ L: [300, false] }, 10)] as never)).toBeNull();
  });
});

describe('FingerCountDetector (Elements: choosing an element)', () => {
  const flicker = (good: number, bad: number, every: number) => (k: number) => (k % every === every - 1 ? bad : good);
  const run = (count: (k: number) => number, frames: number) => {
    const f = new FingerCountDetector();
    const got: number[] = [];
    for (let k = 0; k < frames; k++) {
      const h = makeHand('open', 'left', 300, 300);
      const r = f.update({ ...h, features: { ...h.features, shape: 'open', fingerCount: count(k) } }, k * dt);
      if (r !== null) got.push(r);
    }
    return got;
  };
  it('a count that flickers for a frame now and then still gets chosen', () => {
    expect(run(flicker(3, 2, 4), 45)).toEqual([3]);
  });
  it('a passing count on the way from 1 to 3 is not chosen', () => {
    expect(run((k) => (k < 25 ? 1 : k < 28 ? 2 : 3), 70)).toEqual([1, 3]);
  });
  it('a count that never settles chooses nothing', () => {
    expect(run((k) => 1 + (k % 3), 60)).toEqual([]);
  });
});
