import { describe, expect, it } from 'vitest';
import { BodyField, meshBodyLocal, type V3 } from '../src/world/creatures/sdfMesh';
import { reindeerPrims, R_HI, R_LO } from '../src/world/creatures/reindeer/anatomy';
import { dragonBones, dragonPrims, DRAGON_HI, DRAGON_LO } from '../src/world/creatures/eastern/anatomy';
import { foxBones, foxPrims, FOX_HI, FOX_LO } from '../src/world/creatures/fox/anatomy';

const COLORS: V3[] = Array.from({ length: 8 }, (_, i) => [i / 8, 0.5, 0.5] as V3);
const boneIndex = (defs: { name: string }[]) => Object.fromEntries(defs.map((d, i) => [d.name, i])) as Record<string, number>;

/**
 * The narrow-band sampling (only the band round the surface is evaluated finely)
 * must produce exactly the mesh of the full evaluation, for the real anatomies,
 * including their smallest parts (toes, claws, whisker roots).
 */
describe('SDF meshing: narrow band = full evaluation', () => {
  const cases: [string, () => BodyField, V3, V3, number][] = [
    ['deer (SYLVARA/AURELIA)', () => new BodyField(reindeerPrims('aurelia')), R_LO, R_HI, 0.02],
    ['eastern dragon', () => new BodyField(dragonPrims(boneIndex(dragonBones()))), DRAGON_LO, DRAGON_HI, 0.03],
    ['ice fox', () => new BodyField(foxPrims(boneIndex(foxBones()))), FOX_LO, FOX_HI, 0.025],
  ];
  for (const [name, make, lo, hi, cell] of cases) {
    it(name, async () => {
      const field = make();
      const fast = await meshBodyLocal(field, lo, hi, cell, COLORS, true);
      const full = await meshBodyLocal(field, lo, hi, cell, COLORS, false);
      expect(fast.index.length).toBe(full.index.length);
      expect(fast.position.length).toBe(full.position.length);
      let maxDiff = 0;
      for (let i = 0; i < full.position.length; i++) maxDiff = Math.max(maxDiff, Math.abs(full.position[i] - fast.position[i]));
      expect(maxDiff).toBeLessThan(1e-5);
    }, 120000);
  }
});
