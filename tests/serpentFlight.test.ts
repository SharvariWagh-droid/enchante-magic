import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { SerpentFlight, Trail } from '../src/world/creatures/eastern/flight';

describe('a flying dragon follows the path its head has flown', () => {
  test('points along the trail lie at their distance behind the head, in order', () => {
    const tr = new Trail(0.03, 8.4);
    const h = new THREE.Vector3(0, 0, 0);
    tr.reset(h, new THREE.Vector3(0, -1, 0));
    for (let i = 0; i < 300; i++) {
      h.x += 0.08;
      tr.push(h);
    }
    const ds = [0, 1, 3, 6.6];
    const out = ds.map(() => new THREE.Vector3());
    tr.sample(ds, out);
    for (let k = 0; k < ds.length; k++) expect(out[k].x).toBeCloseTo(h.x - ds[k], 1);
  });

  test('a slow head keeps the trail smooth (no folds)', () => {
    const tr = new Trail(0.03, 8.4);
    const h = new THREE.Vector3();
    tr.reset(h, new THREE.Vector3(0, -1, 0));
    for (let i = 0; i < 600; i++) {
      h.set(Math.sin(i * 0.01) * 4, i * 0.004, Math.cos(i * 0.01) * 4);
      tr.push(h);
    }
    const ds = Array.from({ length: 23 }, (_, i) => i * 0.3);
    const out = ds.map(() => new THREE.Vector3());
    tr.sample(ds, out);
    for (let k = 1; k < ds.length; k++) {
      const gap = out[k].distanceTo(out[k - 1]);
      expect(gap).toBeGreaterThan(0.25);
      expect(gap).toBeLessThan(0.31);
    }
  });

  test('the choreography rises from the ground, displays, then cruises without ever reaching the camera', () => {
    const eye = new THREE.Vector3(0, 1, 8);
    const f = new SerpentFlight({ eye, from: new THREE.Vector3(0, 0, 0), centre: new THREE.Vector3(0, 3, -2), rx: 5, rz: 3, ry: 1, speed: 2.4, rise: 3.6 });
    let minDist = Infinity;
    let roars = 0;
    let breathed = false;
    for (let e = 0; e < 90; e += 1 / 30) {
      const b = f.step(e, 1 / 30);
      if (e < 0.1) expect(b.lead.y).toBeLessThan(0);
      if (b.breath > 0) breathed = true;
      if (b.roarStart) roars++;
      if (e > 7.2) minDist = Math.min(minDist, b.lead.distanceTo(eye));
      expect(Number.isFinite(b.lead.x + b.lead.y + b.lead.z)).toBe(true);
    }
    expect(breathed).toBe(true);
    expect(roars).toBeGreaterThanOrEqual(2);
    expect(minDist).toBeGreaterThan(3.5);
  });

  test('the first lap brings it in to you, before it is sent home', () => {
    const eye = new THREE.Vector3(0, 1, 8);
    const f = new SerpentFlight({ eye, from: new THREE.Vector3(0, 0, 0), centre: new THREE.Vector3(0, 3, -2), rx: 5, rz: 3, ry: 1, speed: 2.4, rise: 3.6 });
    let firstSwoop = -1;
    for (let e = 0; e < 30 && firstSwoop < 0; e += 1 / 30) if (f.step(e, 1 / 30).roarStart && e > 7.2) firstSwoop = e;
    expect(firstSwoop).toBeGreaterThan(7.2);
    expect(firstSwoop).toBeLessThan(11.5);
  });

  test('sent home, it climbs away from you, faster and faster, and a new flight forgets it', () => {
    const eye = new THREE.Vector3(0, 1, 8);
    const f = new SerpentFlight({ eye, from: new THREE.Vector3(0, 0, 0), centre: new THREE.Vector3(0, 3, -2), rx: 5, rz: 3, ry: 1, speed: 2.4, rise: 3.6 });
    let e = 0;
    for (; e < 11; e += 1 / 30) f.step(e, 1 / 30);
    expect(f.leftFor(e)).toBe(-1);
    const start = f.step(e, 1 / 30).lead.clone();
    f.leave(e);
    f.leave(e + 1); // (once: a second call changes nothing)
    const t0 = e;
    const d: number[] = [];
    let last = start.clone();
    for (; e < t0 + 2.2; e += 1 / 30) {
      const p = f.step(e, 1 / 30).lead;
      expect(p.y).toBeGreaterThanOrEqual(last.y - 1e-9);
      d.push(p.distanceTo(last));
      last = p.clone();
    }
    expect(f.leftFor(e)).toBeCloseTo(e - t0, 5);
    expect(last.y - start.y).toBeGreaterThan(3);
    // away from you: farther from the eye than where it began
    expect(last.distanceTo(eye)).toBeGreaterThan(start.distanceTo(eye));
    // gathering speed
    expect(d[d.length - 1]).toBeGreaterThan(d[1] * 2);
    // a new flight (the clock starts over) rises from the ground again
    expect(f.step(0, 1 / 30).lead.y).toBeLessThan(0);
    expect(f.leftFor(0)).toBe(-1);
  });
});
