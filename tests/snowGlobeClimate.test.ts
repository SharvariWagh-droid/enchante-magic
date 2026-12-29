import { describe, expect, it } from 'vitest';
import { CLIMATES, TwoHandShake } from '../src/show/snowglobe/climate';
import { MAGIC_LINES } from '../src/show/fairy/personality';

/** run 1.5 s of hands at 60 fps; `shakeL`/`shakeR` = that hand shakes (±60 px at 5 Hz) */
function run(shakeL: boolean, shakeR: boolean, R = 120) {
  const s = new TwoHandShake();
  let out = { both: 0, lone: 0 };
  for (let i = 0; i < 90; i++) {
    const t = i / 60;
    const d = Math.sin(t * Math.PI * 2 * 5) * 60;
    out = s.update({ x: 400 + (shakeL ? d : 0), y: 300 }, { x: 700 + (shakeR ? d : 0), y: 300 }, 1 / 60, R);
  }
  return out;
}

describe('snow globe weather', () => {
  it('a shake of both hands counts', () => {
    expect(run(true, true).both).toBeGreaterThan(0.6);
  });
  it('one hand shaking alone does not', () => {
    const r = run(true, false);
    expect(r.both).toBeLessThan(0.05);
    expect(r.lone).toBeGreaterThan(0.6);
  });
  it('still hands do nothing', () => {
    const r = run(false, false);
    expect(r.both + r.lone).toBe(0);
  });
  it('every weather has its own line from Pip, and they differ', () => {
    expect(new Set(CLIMATES.map((c) => c.id)).size).toBe(CLIMATES.length);
    for (const c of CLIMATES) expect(MAGIC_LINES[`snowglobe:${c.id}` as keyof typeof MAGIC_LINES]).toBeTruthy();
    expect(CLIMATES.map((c) => c.id)).toEqual(['snow', 'aurora', 'spring', 'autumn', 'stars', 'rain', 'glow']);
  });
});
