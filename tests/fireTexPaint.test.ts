import { describe, expect, it } from 'vitest';
import { flamePixels, SIZE } from '../src/effects/fireTexPaint';

describe('fire textures (painted in a worker)', () => {
  it('paints the same flame lick every time, with real flame in it', () => {
    const a = flamePixels(1, 3);
    const b = flamePixels(1, 3);
    expect(a.length).toBe(SIZE * SIZE * 4);
    expect(Array.from(a)).toEqual(Array.from(b));
    let lit = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] > 40) lit++;
    expect(lit).toBeGreaterThan(SIZE * SIZE * 0.05);
  });
});
