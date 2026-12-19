import type { TrickId } from '../gestures/gestureConfig';
import type { TrickStatus } from './types';

/** one act of the guided show: a spell, and what Pip calls it */
export interface ShowAct {
  trick: TrickId;
  title: string;
}

/** the running order: the strongest spells, building to the finale */
export const SHOW_ACTS: readonly ShowAct[] = [
  { trick: 'butterflies', title: 'Act I · The Butterfly Rain' },
  { trick: 'elements', title: 'Act II · The Five Elements' },
  { trick: 'dragon', title: 'Act III · The Dragon Egg' },
  { trick: 'rose', title: 'Act IV · The Enchanted Rose' },
  { trick: 'finale', title: 'The Grand Finale' },
];

/** after an act's magic is complete, time to enjoy it before the curtain moves on (s) */
export const ENJOY_S = 10;
/** an act with no success by now gets a gentle nudge from Pip (s) */
export const NUDGE_S = 40;
/** …and by now the show moves on, kindly (s) */
export const ACT_MAX_S = 85;
/** the bow at the end (s) */
export const BOW_S = 8;

export type DirectorEvent =
  | { type: 'act'; index: number; act: ShowAct }
  | { type: 'nudge'; index: number }
  | { type: 'move-on'; index: number }
  | { type: 'bow' }
  | { type: 'end' };

export interface DirectorState {
  phase: 'off' | 'act' | 'bow';
  index: number;
  /** seconds */
  startedAt: number;
  doneAt: number | null;
  nudged: boolean;
}

/**
 * The guided show: plays SHOW_ACTS in order. An act moves on ENJOY_S after its
 * magic completes (status.done), or after ACT_MAX_S if it never does; the
 * finale moves on once its own sequence has played. Then the bow, then the end.
 * Pure logic (times in seconds) so it can be tested without a camera.
 */
export class ShowDirector {
  state: DirectorState = { phase: 'off', index: 0, startedAt: 0, doneAt: null, nudged: false };

  constructor(private acts: readonly ShowAct[] = SHOW_ACTS) {}

  get active() {
    return this.state.phase !== 'off';
  }
  get act(): ShowAct | null {
    return this.state.phase === 'act' ? this.acts[this.state.index] : null;
  }
  get total() {
    return this.acts.length;
  }

  start(now: number): DirectorEvent[] {
    return this.goto(0, now);
  }

  stop() {
    this.state = { phase: 'off', index: 0, startedAt: 0, doneAt: null, nudged: false };
  }

  /** the audience (or the performer) asks for the next act */
  skip(now: number): DirectorEvent[] {
    if (this.state.phase === 'act') return this.next(now);
    if (this.state.phase === 'bow') return this.end();
    return [];
  }

  update(now: number, status: TrickStatus | null): DirectorEvent[] {
    const s = this.state;
    if (s.phase === 'off') return [];
    if (s.phase === 'bow') return now - s.startedAt >= BOW_S ? this.end() : [];
    const act = this.acts[s.index];
    if (status?.done && s.doneAt === null) s.doneAt = now;
    const elapsed = now - s.startedAt;
    if (act.trick === 'finale') {
      // the finale has its own timeline: move on once it has fully played
      if (status?.done && (status.progress ?? 0) >= 0.999) return this.next(now);
      if (s.doneAt !== null && now - s.doneAt > 20) return this.next(now);
    } else if (s.doneAt !== null && now - s.doneAt >= ENJOY_S) {
      return this.next(now);
    }
    if (s.doneAt === null) {
      if (elapsed >= ACT_MAX_S) return [{ type: 'move-on', index: s.index }, ...this.next(now)];
      if (elapsed >= NUDGE_S && !s.nudged) {
        s.nudged = true;
        return [{ type: 'nudge', index: s.index }];
      }
    }
    return [];
  }

  private next(now: number): DirectorEvent[] {
    if (this.state.index + 1 < this.acts.length) return this.goto(this.state.index + 1, now);
    this.state = { phase: 'bow', index: this.state.index, startedAt: now, doneAt: null, nudged: false };
    return [{ type: 'bow' }];
  }

  private goto(index: number, now: number): DirectorEvent[] {
    this.state = { phase: 'act', index, startedAt: now, doneAt: null, nudged: false };
    return [{ type: 'act', index, act: this.acts[index] }];
  }

  private end(): DirectorEvent[] {
    this.stop();
    return [{ type: 'end' }];
  }
}
