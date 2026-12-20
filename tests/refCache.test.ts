import { describe, expect, it } from 'vitest';
import { RefCache } from '../src/gl/assets/refCache';

const later = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 5));

describe('RefCache (asset sharing and disposal)', () => {
  it('loads once for two users and disposes after the last release', async () => {
    const c = new RefCache<{ id: number }>();
    let loads = 0;
    const disposed: number[] = [];
    const load = () => {
      loads++;
      return later({ id: 7 });
    };
    const a = await c.acquire('dragon', load, (v) => disposed.push(v.id));
    const b = await c.acquire('dragon', load, (v) => disposed.push(v.id));
    expect(a).toBe(b);
    expect(loads).toBe(1);
    expect(c.refs('dragon')).toBe(2);
    c.release('dragon');
    expect(disposed).toEqual([]);
    c.release('dragon');
    expect(disposed).toEqual([7]);
    expect(c.size).toBe(0);
  });

  it('frees an asset whose users all left while it was loading', async () => {
    const c = new RefCache<number>();
    const disposed: number[] = [];
    const p = c.acquire('sky', () => later(3), (v) => disposed.push(v));
    c.release('sky');
    await p;
    expect(disposed).toEqual([3]);
    expect(c.size).toBe(0);
  });

  it('forgets a failed load so it can be retried', async () => {
    const c = new RefCache<number>();
    await expect(c.acquire('x', () => Promise.reject(new Error('404')), () => {})).rejects.toThrow('404');
    expect(c.size).toBe(0);
    await expect(c.acquire('x', () => later(1), () => {})).resolves.toBe(1);
  });

  it('clear() disposes everything', async () => {
    const c = new RefCache<number>();
    const disposed: number[] = [];
    await c.acquire('a', () => later(1), (v) => disposed.push(v));
    await c.acquire('b', () => later(2), (v) => disposed.push(v));
    c.clear();
    expect(disposed.sort()).toEqual([1, 2]);
    expect(c.size).toBe(0);
  });
});
