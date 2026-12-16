import { describe, expect, it } from 'vitest';
import { dropOrder } from '../src/effects/flowers/FlowerRenderer';
import { speciesById } from '../src/effects/flowers/species';

describe('Enchanted Rose: the order petals fall in', () => {
  const rose = speciesById('red-rose');
  const order = dropOrder(rose);

  it('gives every petal its own place, outermost ring first', () => {
    const seen: number[] = [];
    for (let li = 0; li < rose.layers.length; li++) for (let i = 0; i < rose.layers[li].count; i++) seen.push(order(li, i));
    const total = rose.layers.reduce((n, l) => n + l.count, 0);
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: total }, (_, k) => k));
    const outer = rose.layers.length - 1;
    for (let i = 0; i < rose.layers[outer].count; i++) expect(order(outer, i)).toBeLessThan(rose.layers[outer].count);
  });

  it('never drops two neighbouring petals one after the other', () => {
    const li = rose.layers.length - 1;
    const c = rose.layers[li].count;
    const byTurn = Array.from({ length: c }, (_, i) => i).sort((a, b) => order(li, a) - order(li, b));
    for (let k = 1; k < c; k++) {
      const d = Math.abs(byTurn[k] - byTurn[k - 1]);
      expect(Math.min(d, c - d)).toBeGreaterThan(1);
    }
  });
});
