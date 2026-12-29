import { describe, expect, it } from 'vitest';
import { ANIMALS, FLUFFIES, animalById, hatPhotosFrom, voiceOf } from '../src/show/hat/animals';
import { FLUFFY_SPECIES } from '../src/show/hat/fluffy';
import { COMMAND_SCHEMA } from '../src/show/commands';

describe('the Never-Ending Hat fluffy cast', () => {
  it('every fluffy creature has a puppet and a call', () => {
    expect(FLUFFIES.length).toBeGreaterThanOrEqual(6);
    for (const f of FLUFFIES) {
      expect(f.fluffy).toBe(true);
      expect(FLUFFY_SPECIES[f.id as keyof typeof FLUFFY_SPECIES]).toBeTruthy();
      expect(ANIMALS.some((a) => a.id === voiceOf(f))).toBe(true);
      expect(animalById(f.id)).toBe(f);
    }
  });
  it('photo animals keep their own calls and stay reachable', () => {
    for (const a of ANIMALS) {
      expect(voiceOf(a)).toBe(a.id);
      expect(animalById(a.id)).toBe(a);
    }
  });
  it('the photos come out only with ?hatphotos', () => {
    expect(hatPhotosFrom('')).toBe(false);
    expect(hatPhotosFrom('?hatphotos')).toBe(true);
  });
  it('the hat-animal command accepts the fluffy creatures', () => {
    const allowed: readonly string[] = COMMAND_SCHEMA['hat-animal'].animal;
    for (const f of FLUFFIES) expect(allowed).toContain(f.id);
  });
});
