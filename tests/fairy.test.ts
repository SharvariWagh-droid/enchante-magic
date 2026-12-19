import { describe, expect, it } from 'vitest';
import { GUIDE_POOLS, ScriptedPersonality, type FairyCue } from '../src/show/fairy/personality';

const ctx = (mode: 'mischief' | 'guide', time: number) => ({ mode, time });

describe('fairy personality', () => {
  it('reacts to cues in Mischievous mode', () => {
    const p = new ScriptedPersonality(() => 0);
    const l = p.respond({ kind: 'success' }, ctx('mischief', 0));
    expect(l?.text).toBe('OH MY STARS! THAT WAS BEAUTIFUL!');
    expect(l?.action).toBe('celebrate');
    expect(p.respond({ kind: 'wrong-hand', expected: 'right' }, ctx('mischief', 1))?.text).toMatch(/right/);
  });

  it('Guide mode coaches calmly but skips chatter', () => {
    const p = new ScriptedPersonality();
    const chatter: FairyCue[] = [
      { kind: 'idle' },
      { kind: 'poke' },
      { kind: 'struggle', instruction: 'x' },
      { kind: 'animal', animal: 'panda' },
    ];
    for (const c of chatter) expect(p.respond(c, ctx('guide', 100))).toBeNull();
    // the Guide speaks up about where your hand is, and praises in her calm voice
    expect(p.respond({ kind: 'placement', issue: 'cut-left' }, ctx('guide', 100))?.text).toMatch(/left edge|half of your hand/);
    expect(p.respond({ kind: 'placement', issue: 'shape', shape: 'fist' }, ctx('guide', 110))?.text).toMatch(/closed fist/);
    expect(GUIDE_POOLS.step!({ kind: 'step' }).map((l) => l.text)).toContain(p.respond({ kind: 'step' }, ctx('guide', 100))?.text);
    expect(p.respond({ kind: 'wrong-hand', expected: 'left' }, ctx('guide', 100))?.text).toMatch(/left/);
    expect(p.respond({ kind: 'help', instruction: 'Open your right palm' }, ctx('guide', 100))?.text).toMatch(/Open your right palm$/);
    expect(p.respond({ kind: 'mode', mode: 'guide' }, ctx('guide', 100))?.text).toMatch(/Guide mode|guide|show you/);
  });

  it('does not nag: cooldowns per kind, and no line twice in a row', () => {
    const p = new ScriptedPersonality();
    expect(p.respond({ kind: 'idle' }, ctx('mischief', 0))).not.toBeNull();
    expect(p.respond({ kind: 'idle' }, ctx('mischief', 10))).toBeNull();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) seen.push(p.respond({ kind: 'step' }, ctx('mischief', 100 + i * 10))!.text);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });
});
