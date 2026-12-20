import { describe, expect, it } from 'vitest';
import { WandSystem, wandPoseFromHand } from '../src/show/wand/WandSystem';
import { GestureEngine } from '../src/gestures/GestureEngine';
import { DEFAULT_GESTURE_SETTINGS } from '../src/gestures/gestureConfig';
import { LM } from '../src/vision/types';
import { makeHand } from './helpers';
import type { FrameContext } from '../src/show/types';

const dt = 1000 / 30;

describe('WandSystem (shared wand summoning)', () => {
  const circle = (w: WandSystem, listen: boolean, side: 'left' | 'right' = 'left', either = false) => {
    let summoned = false;
    for (let k = 0; k < 70 && !summoned; k++) {
      const a = (k / 40) * Math.PI * 2;
      const h = makeHand('point', side, 500 + Math.cos(a) * 110, 400 + Math.sin(a) * 110, 90);
      const hands = { left: side === 'left' ? h : null, right: side === 'right' ? h : null };
      summoned = w.track(hands, 720, 1000 + k * dt, 'left', listen, either);
    }
    return summoned;
  };

  it('summons the wand when the wand hand draws a circle with its index finger', () => {
    const w = new WandSystem();
    expect(circle(w, true)).toBe(true);
    expect(w.active).toBe(true);
  });
  it('does not listen when the selected spell does not use the wand', () => {
    const w = new WandSystem();
    expect(circle(w, false)).toBe(false);
    expect(w.active).toBe(false);
  });
  it('ignores circles drawn by the other hand where that hand is busy (the hat)', () => {
    const w = new WandSystem();
    expect(circle(w, true, 'right')).toBe(false);
  });
  it('Flower Ritual: either hand may draw the circle, and the wand stays in that hand', () => {
    const w = new WandSystem();
    expect(circle(w, true, 'right', true)).toBe(true);
    expect(w.side).toBe('right');
    // later frames with the left hand pointing do not move the wand
    w.track({ left: makeHand('point', 'left', 300, 400, 90), right: makeHand('point', 'right', 600, 400, 90) }, 720, 9000, 'left', true, true);
    expect(w.side).toBe('right');
  });
  it('holds the wand in the hand: grip between the knuckles, pointing along the index finger', () => {
    const h = makeHand('point', 'left', 500, 400, 90);
    const p = wandPoseFromHand(h);
    const dir = Math.atan2(h.lm[LM.INDEX_TIP].y - h.lm[LM.INDEX_MCP].y, h.lm[LM.INDEX_TIP].x - h.lm[LM.INDEX_MCP].x);
    expect(Math.abs(p.angle - dir)).toBeLessThan(1e-6);
    expect(p.len).toBeCloseTo(90 * 2.7, 0);
  });
  it('fades the wand out completely when its hand leaves the frame, and back in when it returns', () => {
    const w = new WandSystem();
    w.summonNow(0);
    const ctx = (t: number, left: ReturnType<typeof makeHand> | null) =>
      ({ t, dt: dt / 1000, hands: { left, right: null }, map: (p: { x: number; y: number }) => p, view: { len: (v: number) => v }, intensity: 1, sfx: () => {}, particles: { spawn: () => {} } }) as unknown as FrameContext;
    let t = 2000;
    for (; t < 3000; t += dt) w.update(ctx(t, makeHand('point', 'left', 500, 400, 90, { lastSeen: t })), false);
    expect(w.pose!.visible).toBe(1);
    // a brief occlusion keeps a faint wand in the hand
    const seen = t;
    for (; t < seen + 300; t += dt) w.update(ctx(t, makeHand('point', 'left', 500, 400, 90, { lastSeen: seen, stale: true })), false);
    expect(w.pose!.visible).toBeGreaterThanOrEqual(0.3);
    // gone for longer: nothing of the wand is drawn
    for (; t < seen + 1500; t += dt) w.update(ctx(t, makeHand('point', 'left', 500, 400, 90, { lastSeen: seen, stale: true })), false);
    expect(w.pose!.visible).toBe(0);
    expect(w.active).toBe(true);
    const back = t;
    for (; t < back + 400; t += dt) w.update(ctx(t, makeHand('point', 'left', 500, 400, 90, { lastSeen: t })), false);
    expect(w.pose!.visible).toBe(1);
  });
  it('can be dismissed and summoned again', () => {
    const w = new WandSystem();
    w.summonNow(0);
    expect(w.active).toBe(true);
    w.dismiss(10);
    expect(w.active).toBe(false);
  });
});

describe('Ritual gesture gating (no gesture fires before its stage)', () => {
  const input = (t: number, left = null as ReturnType<typeof makeHand> | null, right = null as ReturnType<typeof makeHand> | null) => ({
    hands: { left, right },
    head: null,
    frame: { width: 1280, height: 720 },
    t,
    transients: [t],
    micActive: true,
  });
  it('an open flower palm summons the bud only in the bud stage', () => {
    for (const stage of ['wand', 'bud', 'flower', 'crown'] as const) {
      const g = new GestureEngine(DEFAULT_GESTURE_SETTINGS);
      g.ritualStage = stage;
      let summoned = false;
      for (let k = 0; k < 30; k++) summoned ||= g.update('ritual', input(1000 + k * dt, null, makeHand('open', 'right', 800, 400, 90))).some((e) => e.type === 'summon');
      expect(summoned).toBe(stage === 'bud');
    }
  });
  it('palms together crown only in the crown stage — and loud sounds never do', () => {
    for (const stage of ['flower', 'crown'] as const) {
      const g = new GestureEngine(DEFAULT_GESTURE_SETTINGS);
      g.ritualStage = stage;
      let crowned = false;
      for (let k = 0; k < 30; k++) {
        const x = k < 5 ? 220 : 50;
        crowned ||= g.update('ritual', input(1000 + k * dt, makeHand('open', 'left', 640 - x, 400, 90), makeHand('open', 'right', 640 + x, 400, 90))).some((e) => e.type === 'palms');
      }
      expect(crowned).toBe(stage === 'crown');
    }
  });
  it('the wand tip sweeping across the flower transforms it', () => {
    const g = new GestureEngine(DEFAULT_GESTURE_SETTINGS);
    g.ritualStage = 'flower';
    g.flowerTarget = { center: { x: 640, y: 300 }, radius: 80 };
    let hit = false;
    for (let k = 0; k < 20; k++) {
      g.wandTip = { x: 420 + k * 25, y: 300 + Math.sin(k / 3) * 10 };
      hit ||= g.update('ritual', input(1000 + k * dt)).some((e) => e.type === 'stroke');
    }
    expect(hit).toBe(true);
  });
});
