import { describe, expect, it } from 'vitest';
import { ATMOSPHERES, atmosphereFor } from '../src/gl/atmosphere';

const WORLDS = ['fire', 'ice', 'water', 'nature', 'lightning', 'garden', 'lanterns', 'mirror', 'rose', 'universe'];

describe('world atmospheres', () => {
  it('has a preset for every world a spell draws behind the magician', () => {
    for (const w of WORLDS) expect(atmosphereFor(w), w).not.toBeNull();
    expect(atmosphereFor('nowhere')).toBeNull();
  });

  it('keeps every colour and strength in a display-safe range', () => {
    for (const [id, a] of Object.entries(ATMOSPHERES)) {
      for (const c of [a.mist, a.rayColor, a.motes, a.auroraA, a.auroraB, a.haze]) {
        for (const v of c) {
          expect(v, id).toBeGreaterThanOrEqual(0);
          expect(v, id).toBeLessThanOrEqual(1);
        }
      }
      for (const v of [a.mistAmount, a.rays, a.moteAmount, a.hazeAmount, a.raySun]) {
        expect(v, id).toBeGreaterThanOrEqual(0);
        expect(v, id).toBeLessThanOrEqual(1);
      }
      expect(a.aurora, id).toBeLessThanOrEqual(1.5);
    }
  });
});
