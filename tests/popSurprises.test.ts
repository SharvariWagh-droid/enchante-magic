import { describe, expect, it } from 'vitest';
import { SURPRISE_KINDS, SURPRISE_RULES, SurprisePicker } from '../src/show/fireflies/popSurprises';

/** a seeded random source, so these runs are repeatable */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("Pip's bubble surprises", () => {
  it('the great bubble always holds a surprise', () => {
    const p = new SurprisePicker(seeded(1));
    for (let i = 0; i < 30; i++) expect(p.decide(i * 0.5, true).kind).not.toBeNull();
  });
  it('small bubbles only sometimes, and never faster than the cooldown', () => {
    const p = new SurprisePicker(seeded(2));
    const at: number[] = [];
    for (let i = 0; i < 400; i++) {
      const t = i * 0.25; // a pop every quarter second for 100 s
      if (p.decide(t, false).kind) at.push(t);
    }
    expect(at.length).toBeGreaterThan(5);
    expect(at.length).toBeLessThan(400 * 0.2);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(SURPRISE_RULES.cooldown);
  });
  it('never repeats one of the last two surprises', () => {
    const p = new SurprisePicker(seeded(3));
    const kinds: string[] = [];
    for (let i = 0; i < 200; i++) kinds.push(p.decide(i * 5, true).kind!);
    for (let i = 1; i < kinds.length; i++) {
      expect(kinds[i]).not.toBe(kinds[i - 1]);
      if (i > 1) expect(kinds[i]).not.toBe(kinds[i - 2]);
    }
  });
  it('uses every kind of surprise (flowers, hearts, party popper, confetti, butterflies, stars, prank)', () => {
    const p = new SurprisePicker(seeded(4));
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(p.decide(i * 5, true).kind!);
    for (const k of SURPRISE_KINDS) expect(seen.has(k)).toBe(true);
  });
  it('Pip speaks about the first surprise, then only now and then (cooldown)', () => {
    const p = new SurprisePicker(seeded(5));
    const first = p.decide(0, true);
    expect(first.speak).toBe(true);
    const spoke: number[] = [0];
    for (let i = 1; i < 120; i++) if (p.decide(i * 1.5, true).speak) spoke.push(i * 1.5);
    for (let i = 1; i < spoke.length; i++) expect(spoke[i] - spoke[i - 1]).toBeGreaterThanOrEqual(SURPRISE_RULES.speakCooldown);
    expect(spoke.length).toBeLessThan(120 / 3);
  });
  it('is repeatable after a reset', () => {
    const p = new SurprisePicker(seeded(6));
    for (let i = 0; i < 10; i++) p.decide(i, true);
    p.reset();
    expect(p.decide(0, true).speak).toBe(true);
  });
});
