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
});
