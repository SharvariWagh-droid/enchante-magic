import { describe, expect, it } from 'vitest';
import { ScriptedPersonality, type FairyCue } from '../src/show/fairy/personality';

const ctx = (mode: 'mischief' | 'guide', time: number) => ({ mode, time });

describe('fairy personality', () => {
  it('reacts to cues in Mischievous mode', () => {
    const p = new ScriptedPersonality(() => 0);
    const l = p.respond({ kind: 'success' }, ctx('mischief', 0));
    expect(l?.text).toBe('OH MY STARS! THAT WAS BEAUTIFUL!');
    expect(l?.action).toBe('celebrate');
    expect(p.respond({ kind: 'wrong-hand', expected: 'right' }, ctx('mischief', 1))?.text).toMatch(/right/);
  });

  it('stays silent in Quiet Guide mode unless asked', () => {
    const p = new ScriptedPersonality();
    const unsolicited: FairyCue[] = [
      { kind: 'step' },
      { kind: 'success' },
      { kind: 'idle' },
      { kind: 'poke' },
      { kind: 'wrong-hand', expected: 'left' },
      { kind: 'struggle', instruction: 'x' },
      { kind: 'animal', animal: 'panda' },
      { kind: 'spell-change', spell: 'Hat' },
    ];
    for (const c of unsolicited) expect(p.respond(c, ctx('guide', 100))).toBeNull();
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
