import { describe, expect, it } from 'vitest';
import { TransientAnalyzer } from '../src/audio/TransientAnalyzer';

const SR = 48000;
const N = 8192;

/** deterministic noise */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296 - 0.5;
  };
}

function signal(fill: (i: number, t: number) => number) {
  const b = new Float32Array(N);
  for (let i = 0; i < N; i++) b[i] = fill(i, i / SR);
  return b;
}

const r = rng(42);
const quietRoom = (i: number) => r() * 0.004 + 0 * i;
const at = 0.08; // event at 80 ms into the window

const snap = signal((i, t) => {
  const d = t - at;
  if (d < 0) return quietRoom(i);
  // bright, very short burst (~3–6 kHz content)
  return quietRoom(i) + Math.exp(-d / 0.006) * (0.5 * Math.sin(2 * Math.PI * 3200 * d) + 0.6 * r());
});
const voice = signal((i, t) => {
  const env = Math.min(Math.max((t - 0.05) / 0.03, 0), 1);
  return quietRoom(i) + env * 0.3 * (Math.sin(2 * Math.PI * 180 * t) + 0.5 * Math.sin(2 * Math.PI * 360 * t) + 0.25 * Math.sin(2 * Math.PI * 540 * t));
});
const thump = signal((i, t) => {
  const d = t - at;
  return quietRoom(i) + (d < 0 ? 0 : Math.exp(-d / 0.02) * 0.7 * Math.sin(2 * Math.PI * 70 * d));
});
const steadyNoise = signal(() => r() * 0.3);

const fresh = () => {
  const a = new TransientAnalyzer(SR);
  // learn the quiet background first
  for (let k = 0; k < 40; k++) a.analyze(signal(quietRoom), k * 16);
  return a;
};

describe('TransientAnalyzer', () => {
  it('detects a finger snap and timestamps it', () => {
    const a = fresh();
    const now = 1000;
    const t = a.analyze(snap, now);
    expect(t).not.toBeNull();
    const expected = now - ((N - at * SR) / SR) * 1000;
    expect(Math.abs(t! - expected)).toBeLessThan(3);
  });
  it('reports the same snap only once across overlapping windows', () => {
    const a = fresh();
    expect(a.analyze(snap, 1000)).not.toBeNull();
    expect(a.analyze(snap, 1000)).toBeNull();
  });
  it('ignores speech-like sustained sounds', () => {
    expect(fresh().analyze(voice, 1000)).toBeNull();
  });
  it('ignores low thumps (desk knocks, footsteps)', () => {
    expect(fresh().analyze(thump, 1000)).toBeNull();
  });
  it('ignores steady noise (fans, music beds)', () => {
    const a = fresh();
    let hits = 0;
    for (let k = 0; k < 20; k++) if (a.analyze(steadyNoise, 2000 + k * 200)) hits++;
    expect(hits).toBe(0);
  });
});
