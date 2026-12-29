import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEMORY_POOLS, POOLS, ScriptedPersonality } from '../src/show/fairy/personality';
import { PipMemory, lineHash } from '../src/show/fairy/pipMemory';

/** an in-memory localStorage stand-in, shared between "visits" */
function fakeStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const ctx = (mode: 'mischief' | 'guide', time: number) => ({ mode, time });
const noon = () => new Date(2026, 5, 1, 13, 0);
const texts = (ls: { text: string }[]) => ls.map((l) => l.text);

afterEach(() => vi.useRealTimers());

describe('Pip remembers', () => {
  it('introduces herself to a new magician and welcomes a returning one back', () => {
    const store = fakeStore();
    const first = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    const hi = first.respond({ kind: 'hello' }, ctx('mischief', 0))!.text;
    expect(texts(POOLS.hello({ kind: 'hello' }))).toContain(hi);
    expect(texts(POOLS.hello({ kind: 'hello' })).some((t) => /welcome back/i.test(t))).toBe(false);
    first.memory.save();
    const again = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    expect(texts(MEMORY_POOLS.helloBack())).toContain(again.respond({ kind: 'hello' }, ctx('mischief', 0))!.text);
    const guide = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    expect(guide.respond({ kind: 'hello' }, ctx('guide', 0))!.text).toMatch(/Welcome back|Hello again/);
  });

  it('greets someone back after a long time, and night owls', () => {
    const store = fakeStore();
    new ScriptedPersonality(() => 0, new PipMemory(store), () => new Date(2026, 0, 1, 13)).memory.save();
    const later = new ScriptedPersonality(() => 0, new PipMemory(store), () => new Date(2026, 1, 1, 13));
    expect(later.respond({ kind: 'hello' }, ctx('mischief', 0))!.text).toMatch(/ages/);
    const night = new ScriptedPersonality(() => 0, new PipMemory(fakeStore()), () => new Date(2026, 1, 1, 23, 30));
    // (a line never said comes first, and the night greeting is among them)
    const said = new Set<string>();
    for (let i = 0; i < 12; i++) said.add(night.respond({ kind: 'hello' }, ctx('mischief', i * 10))?.text ?? '');
    expect([...said].some((t) => /after dark/.test(t))).toBe(true);
  });

  it('does not open a new visit with the lines from the last one', () => {
    const store = fakeStore();
    const a = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) seen.add(a.respond({ kind: 'success' }, ctx('mischief', i * 10))?.text ?? '');
    a.memory.save();
    const b = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    const next = b.respond({ kind: 'success' }, ctx('mischief', 0))!.text;
    expect(seen.has(next)).toBe(false);
  });

  it('notices a spell chosen again, counts finished spells, and keeps the memory small', () => {
    const p = new ScriptedPersonality(() => 0, new PipMemory(fakeStore()), noon);
    p.noteSpell('Snow Globe');
    p.respond({ kind: 'success' }, ctx('mischief', 0));
    expect(p.respond({ kind: 'spell-change', spell: 'Snow Globe' }, ctx('mischief', 10))!.text).toMatch(/Snow Globe/);
    expect(texts(MEMORY_POOLS.again('Snow Globe'))).toContain(p.respond({ kind: 'spell-change', spell: 'Snow Globe' }, ctx('mischief', 20))!.text);
    expect(texts(MEMORY_POOLS.again('Heart Magic'))).not.toContain(p.respond({ kind: 'spell-change', spell: 'Heart Magic' }, ctx('mischief', 30))!.text);
    p.respond({ kind: 'success' }, ctx('mischief', 40));
    expect(p.respond({ kind: 'success' }, ctx('mischief', 50))!.text).toMatch(/three spells/);
    const m = new PipMemory(fakeStore());
    for (let i = 0; i < 400; i++) m.said(`line ${i}`);
    expect(m.data.recent.length).toBe(160);
    expect(m.recentRank('line 399')).toBe(159);
    expect(m.recentRank('line 0')).toBe(-1);
    expect(lineHash('abc')).toBe(lineHash('abc'));
  });

  it('celebrates meeting all five guardians once, across visits', () => {
    const store = fakeStore();
    const a = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    for (const e of ['fire', 'water', 'nature'] as const) a.respond({ kind: 'awaken', element: e, beat: 'emerge' }, ctx('mischief', 0));
    a.memory.save();
    const b = new ScriptedPersonality(() => 0, new PipMemory(store), noon);
    b.respond({ kind: 'awaken', element: 'ice', beat: 'after' }, ctx('mischief', 0));
    b.respond({ kind: 'awaken', element: 'lightning', beat: 'emerge' }, ctx('mischief', 10));
    expect(b.respond({ kind: 'awaken', element: 'lightning', beat: 'after' }, ctx('mischief', 20))!.text).toMatch(/all five guardians/);
    expect(b.respond({ kind: 'awaken', element: 'fire', beat: 'after' }, ctx('mischief', 30))?.text ?? '').not.toMatch(/all five guardians/);
  });

  it('survives unreadable or blocked storage', () => {
    const bad = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
    const m = new PipMemory(bad);
    m.startVisit();
    m.said('x');
    expect(m.returning).toBe(false);
  });
});
