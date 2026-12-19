/**
 * Judges a window of frame intervals for the automatic quality.
 *
 * The old rule (mean interval over 1.5 s) ratcheted quality down and rarely
 * back up: one shader-compile stall when a spell opens pushed the mean over the
 * limit, and a 60 Hz screen averages ~16.7 ms with jitter, so "under 17.5 ms
 * for 12 s" almost never came. A battery-saving 30 fps cap (Chrome's Energy
 * Saver on laptops) also looked "slow" though the work per frame was small.
 *
 * Now: the MEDIAN interval (a stall is one frame, not the median), and a steady
 * 30 fps cadence with little work per frame is recognised as a cap, not a load.
 */
export type Verdict = 'slow' | 'smooth' | 'ok' | 'capped';

export function judgeFrames(intervals: readonly number[], workMs: number): Verdict {
  if (intervals.length < 8) return 'ok';
  const s = [...intervals].sort((a, b) => a - b);
  const q = (k: number) => s[Math.min(s.length - 1, Math.floor(s.length * k))];
  const med = q(0.5);
  const p90 = q(0.9);
  // the browser hands out a steady ~30 fps (energy saver / power plan) and we
  // are nowhere near using it up: lowering quality would not help at all
  if (med >= 29 && med <= 37 && p90 - med < 7 && workMs < 15) return 'capped';
  if (med > 24 || workMs > 24) return 'slow'; // under ~42 fps
  if (med < 19 && p90 < 27) return 'smooth'; // ~60 fps (or more), few hitches
  return 'ok';
}
