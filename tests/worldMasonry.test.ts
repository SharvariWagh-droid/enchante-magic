import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { basaltCluster, basaltField, basaltSpire } from '../src/world/kingdoms/fire/basalt';
import { columnBase, columnCapital, columnShaft, kelpGeometry, voussoirArch } from '../src/world/kingdoms/water/temple';
import { boulderGeometry } from '../src/world/kingdoms/rocks';

const finite = (g: THREE.BufferGeometry) => {
  const a = g.attributes.position.array as ArrayLike<number>;
  for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false;
  const n = g.attributes.normal?.array as ArrayLike<number> | undefined;
  if (n) for (let i = 0; i < n.length; i++) if (!Number.isFinite(n[i])) return false;
  return true;
};
const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('basalt spires', () => {
  it('are rock-shaped: about unit height, a flared foot, a narrow broken tip, finite normals', () => {
    for (const seed of [1, 2, 7, 40]) {
      const g = basaltSpire(seed, true);
      expect(finite(g)).toBe(true);
      const b = box(g);
      expect(b.min.y).toBeCloseTo(0, 3);
      expect(b.max.y).toBeGreaterThan(0.9);
      expect(b.max.y).toBeLessThanOrEqual(1.0001);
      // the foot is wider than a unit cone's, but not wildly
      expect(b.max.x - b.min.x).toBeGreaterThan(1.6);
      expect(b.max.x - b.min.x).toBeLessThan(4);
    }
  });

  it('are welded into one smooth surface (the ring seam closes)', () => {
    const g = basaltSpire(3, true);
    // a 30 × 28 cylinder with caps welded: one vertex per (ring, segment) plus the two cap centres
    expect(g.attributes.position.count).toBe(30 * 29 + 2);
  });

  it('a big spire stands among lesser pinnacles', () => {
    for (const seed of [1, 5, 9]) {
      const c = basaltCluster(seed, true);
      expect(finite(c)).toBe(true);
      expect(c.attributes.position.count).toBeGreaterThan(basaltSpire(seed, true).attributes.position.count * 1.2);
      expect(box(c).max.y).toBeLessThanOrEqual(1.0001);
    }
  });

  it('each spire of a field has its own shape, merged into one geometry', () => {
    const m = [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(5, 0, 0)];
    const f = basaltField(m, false, 10);
    expect(f.attributes.position.count).toBe(basaltCluster(10, false).attributes.position.count + basaltCluster(11, false).attributes.position.count);
    const a = basaltSpire(10, false).attributes.position.array;
    const b = basaltSpire(11, false).attributes.position.array;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
    expect(diff).toBeGreaterThan(1);
  });
});

describe('the drowned temple', () => {
  it('shafts are fluted, and a broken one splinters at its top', () => {
    const whole = columnShaft(false);
    const broken = columnShaft(true, 3);
    expect(finite(whole) && finite(broken)).toBe(true);
    expect(box(whole).max.y).toBeCloseTo(1, 5);
    const bb = box(broken);
    expect(bb.max.y).toBeLessThan(1);
    expect(bb.max.y).toBeGreaterThan(0.85);
    // flutes: the radius along the foot ring varies between the ridges and the grooves
    const p = whole.attributes.position;
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getY(i)) < 1e-6) {
        const r = Math.hypot(p.getX(i), p.getZ(i));
        if (r > 0.1) {
          lo = Math.min(lo, r);
          hi = Math.max(hi, r);
        }
      }
    expect(hi).toBeCloseTo(0.48, 3);
    expect(lo).toBeLessThan(0.48 * 0.95);
  });

  it('base and capital sit on their origin and keep normals', () => {
    for (const g of [columnBase(), columnCapital()]) {
      expect(finite(g)).toBe(true);
      expect(g.attributes.normal).toBeTruthy();
      expect(box(g).min.y).toBeCloseTo(0, 5);
    }
  });

  it('the arch is wedge stones round a keystone', () => {
    const g = voussoirArch(3.2, 0.7, 0.8, 13);
    expect(finite(g)).toBe(true);
    // 13 stones × 6 faces × 2 triangles × 3 vertices
    expect(g.attributes.position.count).toBe(13 * 36);
    const b = box(g);
    expect(b.max.y).toBeGreaterThan(3.2 + 0.35);
    expect(b.min.y).toBeGreaterThan(-0.01);
  });

  it('kelp is a stem with blades, unit height', () => {
    const g = kelpGeometry();
    expect(finite(g)).toBe(true);
    const b = box(g);
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.max.y).toBeGreaterThan(0.95);
    expect(b.max.y).toBeLessThan(1.15);
    // blades reach out from the stem
    expect(b.max.x - b.min.x).toBeGreaterThan(0.1);
    expect(g.attributes.uv).toBeTruthy();
  });
});

describe('rocks', () => {
  it('a boulder is one smooth welded surface of about unit radius, flattened as asked', () => {
    const flat = boulderGeometry(2);
    const tall = boulderGeometry(7, 1);
    expect(finite(flat) && finite(tall)).toBe(true);
    // an icosahedron of detail 3 welded: 10 × 4² + 2 vertices
    expect(tall.attributes.position.count).toBe(162);
    const bf = box(flat);
    const bt = box(tall);
    expect(bt.max.x).toBeGreaterThan(0.6);
    expect(bt.max.x).toBeLessThan(1.5);
    expect(bf.max.y - bf.min.y).toBeLessThan((bt.max.y - bt.min.y) * 0.85);
  });
});
