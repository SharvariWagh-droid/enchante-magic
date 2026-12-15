/**
 * Detects short, sharp, broadband sounds (finger snaps, claps) in a sliding
 * window of microphone samples, while ignoring speech, music and hums.
 *
 * A candidate peak must:
 *  - be loud in absolute terms and relative to the background level,
 *  - rise abruptly (onset ratio against the 25 ms before it),
 *  - carry high-frequency energy (first-difference energy ratio),
 *  - die away quickly (a snap is over in ~30 ms; a voice is not).
 */
export interface TransientConfig {
  minPeak: number;
  minOverBackground: number;
  minOnsetRatio: number;
  minHighFreqRatio: number;
  maxSustainRatio: number;
  refractoryMs: number;
}

export const DEFAULT_TRANSIENT_CONFIG: TransientConfig = {
  minPeak: 0.06,
  minOverBackground: 6,
  minOnsetRatio: 5,
  minHighFreqRatio: 0.12,
  maxSustainRatio: 0.45,
  refractoryMs: 140,
};

function rms(buf: Float32Array, from: number, to: number) {
  let s = 0;
  const a = Math.max(0, from);
  const b = Math.min(buf.length, to);
  for (let i = a; i < b; i++) s += buf[i] * buf[i];
  return b > a ? Math.sqrt(s / (b - a)) : 0;
}

export class TransientAnalyzer {
  private background = 0.01;
  private lastPeakT = -Infinity;
  /** latest metrics, for the debug panel */
  level = 0;

  constructor(
    public sampleRate: number,
    public cfg: TransientConfig = DEFAULT_TRANSIENT_CONFIG,
  ) {}

  /**
   * @param buf most recent samples (oldest first)
   * @param nowMs time corresponding to the end of `buf`
   * @returns timestamp (ms) of a newly detected transient, or null
   */
  analyze(buf: Float32Array, nowMs: number): number | null {
    const sr = this.sampleRate;
    const ms = (m: number) => Math.round((m / 1000) * sr);
    const n = buf.length;
    const lo = ms(30);
    const hi = n - ms(65);
    if (hi <= lo) return null;

    let peak = 0;
    let p = -1;
    for (let i = lo; i < hi; i++) {
      const v = Math.abs(buf[i]);
      if (v > peak) {
        peak = v;
        p = i;
      }
    }
    const windowRms = rms(buf, 0, n);
    this.level = windowRms;
    const tPeak = nowMs - ((n - p) / sr) * 1000;

    const loudEnough = peak >= this.cfg.minPeak && peak >= this.background * this.cfg.minOverBackground;
    if (!loudEnough || p < 0) {
      // only learn the background from non-transient windows
      this.background = this.background * 0.97 + Math.max(windowRms, 0.002) * 0.03;
      return null;
    }
    if (tPeak - this.lastPeakT < this.cfg.refractoryMs) return null;

    const pre = rms(buf, p - ms(28), p - ms(3));
    const atPeak = rms(buf, p - ms(1), p + ms(5));
    const after = rms(buf, p + ms(30), p + ms(60));
    const onset = atPeak / Math.max(pre, 1e-4);
    const sustain = after / Math.max(atPeak, 1e-6);

    let e = 0;
    let ed = 0;
    for (let i = Math.max(1, p - ms(2)); i < Math.min(n, p + ms(10)); i++) {
      e += buf[i] * buf[i];
      const d = buf[i] - buf[i - 1];
      ed += d * d;
    }
    const hf = ed / Math.max(e, 1e-9);

    if (onset >= this.cfg.minOnsetRatio && hf >= this.cfg.minHighFreqRatio && sustain <= this.cfg.maxSustainRatio) {
      this.lastPeakT = tPeak;
      return tPeak;
    }
    return null;
  }
}
