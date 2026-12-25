/**
 * When Pip remarks on a 3D guardian's big moments (its kingdom tells them as they
 * happen: fire at the sky, a swoop past you, a pounce, a howl, a bow…).
 *
 * The first time each moment comes she has a line for it (they come a few seconds
 * apart, each after the line before has been heard). After that only now and then,
 * further and further apart, so staying with a guardian for minutes is not a
 * running commentary: she watches with you.
 */
export class GuardianChatter {
  private said = new Map<string, number>();
  private lastAt = -Infinity;
  private total = 0;

  constructor(private readonly rand: () => number = Math.random) {}

  reset() {
    this.said.clear();
    this.lastAt = -Infinity;
    this.total = 0;
  }

  /** should Pip remark on `beat` now? (t in seconds; true counts it as said) */
  want(beat: string, t: number): boolean {
    const n = this.said.get(beat) ?? 0;
    const since = t - this.lastAt;
    if (n === 0) {
      // a first time: once the last remark has had time to be heard
      if (since < FIRST_GAP_S) return false;
    } else if (since < REPEAT_GAP_S + REPEAT_STEP_S * Math.min(this.total, 5) || this.rand() > 0.5) return false;
    this.said.set(beat, n + 1);
    this.total++;
    this.lastAt = t;
    return true;
  }
}

/** seconds after a remark before a moment seen for the first time gets its own */
export const FIRST_GAP_S = 4;
/** seconds after a remark before a moment seen before is remarked on again, growing
 *  by REPEAT_STEP_S for each remark already made (up to five) */
export const REPEAT_GAP_S = 20;
export const REPEAT_STEP_S = 8;
