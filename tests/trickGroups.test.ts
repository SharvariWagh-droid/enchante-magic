import { describe, expect, it } from 'vitest';
import { TRICKS, TRICK_GROUPS } from '../src/show/tricks';

describe('spell list', () => {
  it('lists every experience exactly once, in its own section', () => {
    const listed = TRICK_GROUPS.flatMap((g) => g.tricks);
    expect([...listed].sort()).toEqual(TRICKS.map((t) => t.id).sort());
    expect(new Set(listed).size).toBe(listed.length);
    for (const g of TRICK_GROUPS) for (const id of g.tricks) expect(TRICKS.find((t) => t.id === id)!.group).toBe(g.id);
  });
  it('gives every experience its own key, clear of the reserved shortcuts', () => {
    const keys = TRICKS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(['R', 'M', 'H', 'D', 'P', 'G', 'A', 'V', 'X', ' ']).not.toContain(k);
  });
});
