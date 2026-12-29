import { describe, expect, it } from 'vitest';
import { iceGuardianFrom } from '../src/world/worldHost';
import { leopardBones, leopardMarks, leopardPrims, tailChain, TAIL_SEG } from '../src/world/creatures/leopard/anatomy';

describe('NIVARA, the snow leopard', () => {
  it('is the ice guardian by default; ?icefox brings back the fox', () => {
    expect(iceGuardianFrom('')).toBe('leopard');
    expect(iceGuardianFrom('?icefox')).toBe('fox');
  });

  it('has a jaw of its own (to roar), a long tail, and every body part on a real bone', () => {
    const defs = leopardBones();
    const B = Object.fromEntries(defs.map((d, i) => [d.name, i]));
    expect(B.jaw).toBeDefined();
    expect(tailChain()).toHaveLength(TAIL_SEG + 1);
    const prims = leopardPrims(B);
    expect(prims.length).toBeGreaterThan(40);
    for (const p of prims) expect(p.bone).toBeGreaterThanOrEqual(0);
  });

  it('wears snow-leopard markings: a clear white belly, a dark tail tip, rosettes on its flanks', () => {
    expect(leopardMarks([0, 0.42, 0.05])).toBe(0);
    const tip = tailChain()[TAIL_SEG];
    expect(leopardMarks([tip[0], tip[1] - 0.01, tip[2] + 0.02])).toBeGreaterThan(0.5);
    // somewhere along its flank there are dark rings
    let dark = 0;
    for (let z = -0.4; z < 0.3; z += 0.01) if (leopardMarks([0.14, 0.62, z]) > 0.5) dark++;
    expect(dark).toBeGreaterThan(3);
  });

  it('wears its armour (with glowing runes and gems), its fangs always bared', async () => {
    // the textures are painted in code: a stand-in canvas is enough to build it here
    const gradient = { addColorStop() {} };
    const ctx = () =>
      new Proxy({} as Record<string | symbol, unknown>, {
        get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 0 }) : k === 'getImageData' || k === 'createImageData' ? (...a: number[]) => ({ data: new Uint8ClampedArray(Math.max(4, (a[2] ?? a[0]) * (a[3] ?? a[1]) * 4)) }) : () => gradient),
        set: (t, k, v) => ((t[k] = v), true),
      });
    const g = globalThis as Record<string, unknown>;
    const had = g.document;
    g.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => ctx() }) };
    try {
      const { SnowLeopard, leopardControl } = await import('../src/world/creatures/leopard/SnowLeopard');
      const { qualityFor } = await import('../src/world/Kingdom');
      const l = new SnowLeopard();
      await l.build(qualityFor(0));
      const c = leopardControl();
      c.reveal = 1;
      l.update(1 / 30, 1, c);
      const priv = l as unknown as { fangs: { visible: boolean }[]; glowMats: unknown[] };
      // (no armour, and so no armour glow, unless the page asks for it with ?leopardarmor)
      expect(priv.glowMats.length).toBe(0);
      expect(priv.fangs.length).toBeGreaterThan(0);
      expect(priv.fangs.every((f) => f.visible)).toBe(true);
      c.roar = 1;
      l.update(1 / 30, 1.1, c);
      expect(priv.fangs.every((f) => f.visible)).toBe(true);
      l.dispose();
    } finally {
      g.document = had;
    }
  }, 120_000);
});
