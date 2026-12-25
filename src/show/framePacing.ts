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

export function judgeFrames(intervals: readonly number[], workMs: number, paced = false): Verdict {
  if (intervals.length < 8) return 'ok';
  const s = [...intervals].sort((a, b) => a - b);
  const q = (k: number) => s[Math.min(s.length - 1, Math.floor(s.length * k))];
  const med = q(0.5);
  const p90 = q(0.9);
  // the browser hands out a steady ~30 fps (energy saver / power plan) and we
  // are nowhere near using it up: lowering quality would not help at all
  // our own 30 fps pacing (see shouldPace): 33 ms is the plan, not a load. Only
  // frames that miss it (or work that cannot fit it) lower the quality; it never
  // steps up while paced (that would oscillate), pacing is re-tested instead
  if (paced) return med > 40 || workMs > 28 ? 'slow' : 'ok';
  if (med >= 29 && med <= 37 && p90 - med < 7 && workMs < 15) return 'capped';
  if (med > 24 || workMs > 24) return 'slow'; // under ~42 fps
  if (med < 19 && p90 < 27) return 'smooth'; // ~60 fps (or more), few hitches
  return 'ok';
}

/**
 * A machine that cannot hold ~45 fps in a scene (an integrated GPU with a 3D
 * kingdom) looks smoother at a steady 30 than jittering between 20 and 40, and
 * the GPU time it frees goes to hand tracking (MediaPipe shares the GPU).
 * `intervals`: recent frame intervals (ms).
 */
export function shouldPace(intervals: ArrayLike<number>): boolean {
  if (intervals.length < 30) return false;
  let sum = 0;
  for (let i = 0; i < intervals.length; i++) sum += intervals[i];
  return sum / intervals.length > 22;
}
