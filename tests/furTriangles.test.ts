import { describe, expect, it } from 'vitest';
import { FUR_MIN, furTriangles } from '../src/world/creatures/guardian/rig';

describe('furTriangles (fur shells keep only triangles that can grow fur)', () => {
  it('keeps a triangle when any corner reaches the minimum fur length', () => {
    const index = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const fur = [0, 0, FUR_MIN, 0, 0, 0, 0.01, 0.02, 0.03];
    expect(Array.from(furTriangles(index, fur))).toEqual([0, 1, 2, 6, 7, 8]);
  });

  it('drops triangles whose three corners are all below it (they never draw a pixel)', () => {
    const fur = [0, FUR_MIN * 0.99, 0.001];
    expect(furTriangles([0, 1, 2], fur).length).toBe(0);
  });

  it('keeps every triangle of a fully furred body, in order', () => {
    const index = new Uint32Array([2, 1, 0, 0, 1, 3]);
    expect(Array.from(furTriangles(index, [0.01, 0.01, 0.01, 0.01]))).toEqual([2, 1, 0, 0, 1, 3]);
  });
});
