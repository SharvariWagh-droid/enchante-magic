import { describe, expect, it } from 'vitest';
import { ACT_MAX_S, BOW_S, ENJOY_S, NUDGE_S, SHOW_ACTS, ShowDirector } from '../src/show/ShowDirector';
import { MAGIC_LINES } from '../src/show/fairy/personality';
import type { TrickStatus } from '../src/show/types';

const working: TrickStatus = { text: '', progress: null, step: 0 };
const done: TrickStatus = { text: '', progress: null, step: 3, done: true };

describe('ShowDirector (the guided show)', () => {
  it('opens on the first act', () => {
    const d = new ShowDirector();
    expect(d.start(0)).toEqual([{ type: 'act', index: 0, act: SHOW_ACTS[0] }]);
    expect(d.act?.trick).toBe('butterflies');
  });

  it('lets a finished act be enjoyed, then moves on', () => {
    const d = new ShowDirector();
    d.start(0);
    expect(d.update(5, done)).toEqual([]);
    expect(d.update(5 + ENJOY_S - 0.1, working)).toEqual([]); // still enjoying, even if the status flickers
    expect(d.update(5 + ENJOY_S, working)).toEqual([{ type: 'act', index: 1, act: SHOW_ACTS[1] }]);
  });

  it('nudges once, then moves on kindly when an act never succeeds', () => {
    const d = new ShowDirector();
    d.start(0);
    expect(d.update(NUDGE_S, working)).toEqual([{ type: 'nudge', index: 0 }]);
    expect(d.update(NUDGE_S + 1, working)).toEqual([]);
    const ev = d.update(ACT_MAX_S, working);
    expect(ev[0]).toEqual({ type: 'move-on', index: 0 });
    expect(ev[1]).toMatchObject({ type: 'act', index: 1 });
  });

  it('plays the finale through, bows, then ends', () => {
    const d = new ShowDirector();
    d.start(0);
    for (let i = 1; i < SHOW_ACTS.length; i++) d.skip(i);
    expect(d.act?.trick).toBe('finale');
    expect(d.update(10, { ...done, progress: 0.5 })).toEqual([]);
    expect(d.update(11, { ...done, progress: 1 })).toEqual([{ type: 'bow' }]);
    expect(d.state.phase).toBe('bow');
    expect(d.update(11 + BOW_S - 0.1, null)).toEqual([]);
    expect(d.update(11 + BOW_S, null)).toEqual([{ type: 'end' }]);
    expect(d.active).toBe(false);
  });

  it('can be skipped and stopped', () => {
    const d = new ShowDirector();
    d.start(0);
    expect(d.skip(1)).toMatchObject([{ type: 'act', index: 1 }]);
    d.stop();
    expect(d.active).toBe(false);
    expect(d.update(100, done)).toEqual([]);
  });

  it('Pip has an introduction for every act, and the bow', () => {
    const lines = MAGIC_LINES as Record<string, unknown[]>;
    for (const a of SHOW_ACTS) expect(lines[`show:${a.trick}`]?.length).toBeGreaterThan(0);
    expect(lines['show:bow']?.length).toBeGreaterThan(0);
    expect(lines['show:nudge']?.length).toBeGreaterThan(0);
  });
});
