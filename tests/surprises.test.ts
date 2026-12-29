import { describe, expect, it } from 'vitest';
import { GIFT_CHANCE, GuardianGift } from '../src/show/awakening/guardianGift';
import { MAGIC_LINES } from '../src/show/fairy/personality';

describe('surprises', () => {
  it('a guardian leaves a gift only on a lucky roll', () => {
    const g = new GuardianGift();
    expect(g.offer('fire', 0, GIFT_CHANCE + 0.01)).toBe(false);
    expect(g.active).toBe(false);
    expect(g.offer('water', 0, 0)).toBe(true);
    expect(g.active).toBe(true);
    g.reset();
    expect(g.active).toBe(false);
  });
  it('Pip has a line for every gift and for a shiny hat creature', () => {
    for (const el of ['fire', 'water', 'nature', 'ice', 'lightning']) expect(MAGIC_LINES[`gift:${el}` as keyof typeof MAGIC_LINES]).toBeTruthy();
    expect(MAGIC_LINES['hat:shiny'].length).toBeGreaterThan(0);
  });
});
