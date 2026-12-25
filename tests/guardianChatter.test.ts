import { describe, expect, it } from 'vitest';
import { GuardianChatter } from '../src/show/awakening/guardianChatter';
import { guardianBeat, takeGuardianBeats, resetKingdoms } from '../src/world/worldHost';
import { MAGIC_LINES } from '../src/show/fairy/personality';

describe('Pip and the guardians', () => {
  it('remarks on each moment the first time, once the last remark has been heard', () => {
    const c = new GuardianChatter(() => 0);
    expect(c.want('breath', 5)).toBe(true);
    // too soon after the last remark: waits for the next time it comes
    expect(c.want('cruise', 7)).toBe(false);
    expect(c.want('cruise', 10)).toBe(true);
    expect(c.want('swoop', 16)).toBe(true);
  });

  it('comes back to a moment only now and then, further apart each time', () => {
    const c = new GuardianChatter(() => 0);
    c.want('swoop', 0);
    expect(c.want('swoop', 15)).toBe(false);
    expect(c.want('swoop', 29)).toBe(true); // 20 s + 8 s for the one remark made
    expect(c.want('swoop', 50)).toBe(false); // now 20 + 16
    expect(c.want('swoop', 66)).toBe(true);
    // and a coin toss even then
    const shy = new GuardianChatter(() => 0.9);
    shy.want('howl', 0);
    expect(shy.want('howl', 500)).toBe(false);
  });

  it('over ten minutes of a 30-second cycle she speaks a handful of times, not all the time', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const c = new GuardianChatter(rand);
    const cycle: [number, string][] = [
      [4.5, 'prance'],
      [11, 'hunt'],
      [16, 'howl'],
      [21, 'dance'],
      [25.5, 'bow'],
    ];
    let n = 0;
    for (let t0 = 9.6; t0 < 600; t0 += 30) for (const [at, b] of cycle) if (c.want(b, t0 + at)) n++;
    expect(n).toBeGreaterThanOrEqual(5);
    expect(n).toBeLessThanOrEqual(16);
  });

  it('every moment a kingdom can tell has lines for it', () => {
    const told: Record<string, string[]> = {
      fire: ['breath', 'cruise', 'swoop'],
      water: ['breath', 'cruise', 'swoop'],
      lightning: ['call', 'flight', 'land', 'display'],
      ice: ['prance', 'hunt', 'howl', 'dance', 'bow'],
      nature: ['rear', 'stroll', 'graze', 'call', 'bow'],
    };
    for (const [id, beats] of Object.entries(told))
      for (const b of beats) {
        const pool = (MAGIC_LINES as Record<string, { text: string }[]>)[`guardian:${id}-${b}`];
        expect(pool?.length, `guardian:${id}-${b}`).toBeGreaterThanOrEqual(2);
      }
  });

  it('the beats a kingdom tells are taken once, and a flood of them is capped', () => {
    resetKingdoms();
    for (let i = 0; i < 20; i++) guardianBeat('ice', 'howl');
    expect(takeGuardianBeats().length).toBe(6);
    expect(takeGuardianBeats().length).toBe(0);
  });
});
