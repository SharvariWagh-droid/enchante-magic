import { afterEach, describe, expect, it, vi } from 'vitest';
import { KINGDOMS_3D, kingdomReady, kingdomStatus, requestKingdom, resetKingdoms, setKingdomLoader, setKingdomStatus, stormGuardianFrom } from '../src/world/worldHost';
import { qualityFor, rng } from '../src/world/Kingdom';

afterEach(() => resetKingdoms());

describe('the storm peaks\' guardian', () => {
  it('is KERAVYN the storm wolf; ?kaelum or ?griffin still shows the griffin', () => {
    expect(stormGuardianFrom('')).toBe('wolf');
    expect(stormGuardianFrom('?debug&quality=low')).toBe('wolf');
    expect(stormGuardianFrom('?kaelum')).toBe('kaelum');
    expect(stormGuardianFrom('?debug&griffin')).toBe('kaelum');
  });
});

describe('kingdom host', () => {
  it('queues requests made before the renderer exists, then hands them over once', () => {
    requestKingdom('nature');
    requestKingdom('nature');
    const load = vi.fn((id: string) => setKingdomStatus(id as 'nature', 'loading'));
    setKingdomLoader(load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('nature');
    // already loading: no second request
    requestKingdom('nature');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('ignores kingdoms without a 3D world (they keep the painted one)', () => {
    const load = vi.fn();
    setKingdomLoader(load);
    for (const id of ['fire', 'ice', 'water', 'lightning'] as const) {
      if (!KINGDOMS_3D.has(id)) requestKingdom(id);
    }
    expect(load).not.toHaveBeenCalled();
  });

  it('is ready only after the renderer says so; a failure is not retried', () => {
    const load = vi.fn();
    setKingdomLoader(load);
    expect(kingdomReady('nature')).toBe(false);
    setKingdomStatus('nature', 'ready');
    expect(kingdomReady('nature')).toBe(true);
    expect(kingdomReady(null)).toBe(false);
    setKingdomStatus('nature', 'failed');
    requestKingdom('nature');
    expect(load).not.toHaveBeenCalled();
    expect(kingdomStatus('nature')).toBe('failed');
  });
});

describe('kingdom quality and layout', () => {
  it('scales density and shadows with the tier', () => {
    expect(qualityFor(2)).toMatchObject({ shadows: true, shadowSize: 2048, density: 1 });
    expect(qualityFor(1).density).toBeLessThan(1);
    expect(qualityFor(0).shadows).toBe(false);
  });
  it('lays out the same forest every visit', () => {
    const a = rng(7);
    const b = rng(7);
    const xs = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs);
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
  });
});
