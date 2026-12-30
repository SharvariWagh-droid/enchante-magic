import { afterEach, describe, expect, it } from 'vitest';
import LINES from '../src/audio/guardian-lines.json';
import MANIFEST from '../public/voice/guardians/manifest.json';
import { GuardianDirector, guardianByTitle, guardiansSpeakFrom, type GuardianId, type GuardianLine, type GuardianVoice } from '../src/audio/GuardianVoice';
import { speechFloor } from '../src/audio/speechFloor';
import { fireGuardianFrom, waterGuardianFrom } from '../src/world/worldHost';

const SLOTS: GuardianLine[] = ['announce', 'intro', 'greet', 'react', 'signature', 'farewell'];
/** the recordings that ship (only their names are needed) */
const FILES = Object.keys(import.meta.glob('../public/voice/guardians/*.mp3', { query: '?url', eager: true })).map((f) => f.split('/').pop());

/** a voice whose lines last `ms` of a simulated clock */
function fakeVoice(ms = 2600) {
  const v = {
    now: 0,
    until: 0,
    said: [] as { line: GuardianLine; at: number; end: number }[],
    get free() {
      return v.now >= v.until && !speechFloor.pipSpeaking();
    },
    get busy() {
      return v.now < v.until;
    },
    lengthOf() {
      return ms;
    },
    say(_id: GuardianId, line: GuardianLine) {
      v.until = v.now + ms;
      v.said.push({ line, at: v.now / 1000, end: (v.now + ms) / 1000 });
      return ms;
    },
    stop() {
      v.until = 0;
    },
    prefetch() {},
  };
  return v;
}

function run(d: GuardianDirector, v: ReturnType<typeof fakeVoice>, endE: number, opts: { moment?: number; openFrom?: number; openTo?: number; pipUntil?: number } = {}) {
  const dt = 1 / 30;
  for (let e = 0; e < endE + 3; e += dt) {
    v.now = e * 1000;
    speechFloor.pipSpeaking = () => e < (opts.pipUntil ?? 0);
    if (opts.moment !== undefined && Math.abs(e - opts.moment) < dt / 2) d.bigMoment(e);
    const open = opts.openFrom !== undefined && e > opts.openFrom && e < (opts.openTo ?? 1e9);
    d.step(e, endE, dt, open ? { open: true } : null, 0);
  }
}

afterEach(() => {
  speechFloor.pipSpeaking = () => false;
});

describe('guardian voices', () => {
  it('every guardian has its seven lines (six + the Grand Finale), each recorded', () => {
    const man = MANIFEST as Record<string, number>;
    for (const [id, g] of Object.entries(LINES)) {
      const all: GuardianLine[] = [...SLOTS, 'finale'];
      expect(Object.keys(g.lines).sort()).toEqual([...all].sort());
      for (const slot of all) {
        const key = `${id}-${slot}`;
        expect(man[key], key).toBeGreaterThan(500);
        expect(FILES, key).toContain(`${key}.mp3`);
      }
    }
  });

  it('the five guardians speak; other creatures (alternates) stay silent', () => {
    expect(['PYRATHOS', 'NERATHYS', 'AURELIA', 'KAELUM', 'NIVARA'].map(guardianByTitle)).toEqual(['pyrathos', 'nerathys', 'aurelia', 'kaelum', 'nivara']);
    for (const t of ['IGNARA', 'VORKHAL', 'VAELOR', 'ELARIA']) expect(guardianByTitle(t)).toBeNull();
  });

  it('a whole awakening (about fifteen seconds): who it is, its signature after its big moment, a greeting, then farewell before it goes', () => {
    const v = fakeVoice();
    const d = new GuardianDirector(v as unknown as GuardianVoice);
    d.begin('pyrathos');
    const endE = 2.6 + 13 + 1.2;
    run(d, v, endE, { moment: 4, openFrom: 6, openTo: 8 });
    const order = v.said.map((s) => s.line);
    expect(order).toEqual(['announce', 'signature', 'greet', 'farewell']);
    // never two lines at once
    for (let i = 1; i < v.said.length; i++) expect(v.said[i].at).toBeGreaterThanOrEqual(v.said[i - 1].end - 1e-6);
    // the farewell is over before Pip's closing line (when the flight ends, 1.2 s before endE)
    const bye = v.said.at(-1)!;
    expect(bye.end).toBeLessThanOrEqual(endE - 1.2 + 1e-6);
  });

  it('with the real recordings and Pip gasping first, every guardian says who it is, its signature and its farewell in time', () => {
    for (const id of Object.keys(LINES) as GuardianId[]) {
      const man = MANIFEST as Record<string, number>;
      const v = fakeVoice();
      v.say = (gid: GuardianId, line: GuardianLine) => {
        const ms = man[`${gid}-${line}`] + 250;
        v.until = v.now + ms;
        v.said.push({ line, at: v.now / 1000, end: (v.now + ms) / 1000 });
        return ms;
      };
      (v as unknown as { lengthOf: (g: GuardianId, l: GuardianLine) => number }).lengthOf = (g, l) => man[`${g}-${l}`];
      const d = new GuardianDirector(v as unknown as GuardianVoice);
      d.begin(id);
      const endE = 2.4 + 13 + 1.2;
      run(d, v, endE, { pipUntil: 2.5, moment: 8.8 });
      const said = v.said.map((x) => x.line);
      expect(said[0], id).toBe('announce');
      expect(said, id).toContain('signature');
      expect(said.at(-1), id).toBe('farewell');
      for (let i = 1; i < v.said.length; i++) expect(v.said[i].at, id).toBeGreaterThanOrEqual(v.said[i - 1].end - 1e-6);
      expect(v.said.at(-1)!.end, id).toBeLessThanOrEqual(endE - 1.2 + 0.3);
    }
  });

  it('waits for Pip to finish before it speaks', () => {
    const v = fakeVoice();
    const d = new GuardianDirector(v as unknown as GuardianVoice);
    d.begin('nivara');
    run(d, v, 21, { pipUntil: 4.5 });
    expect(v.said[0].line).toBe('announce');
    expect(v.said[0].at).toBeGreaterThanOrEqual(4.5);
  });

  it('Pip waits while the guardian has lines to say, and chats freely again once it has gone', () => {
    const v = fakeVoice();
    const d = new GuardianDirector(v as unknown as GuardianVoice);
    d.begin('kaelum');
    expect(d.pipMayTalk).toBe(false);
    const endE = 21;
    let mayNearEnd = false;
    const dt = 1 / 30;
    for (let e = 0; e < endE; e += dt) {
      v.now = e * 1000;
      d.step(e, endE, dt, null, 0);
      if (e > endE - 8) mayNearEnd ||= d.pipMayTalk;
    }
    expect(mayNearEnd).toBe(false);
    d.end();
    expect(d.pipMayTalk).toBe(true);
  });

  it('a new awakening silences the old guardian', () => {
    const v = fakeVoice();
    const d = new GuardianDirector(v as unknown as GuardianVoice);
    d.begin('aurelia');
    v.now = 1000;
    d.step(1, 21, 1 / 30, null, 0);
    expect(v.free).toBe(false);
    d.begin(null);
    expect(v.free).toBe(true);
    d.step(2, 21, 1 / 30, null, 0);
    expect(v.said.length).toBe(1);
  });
});

describe('the fire and water guardians', () => {
  it('PYRATHOS is the Hat phoenix unless ?firedragon; NERATHYS is the Dragon Egg dragon unless ?seaserpent', () => {
    expect(fireGuardianFrom('')).toBe('phoenix');
    expect(fireGuardianFrom('?debug&firedragon')).toBe('dragon');
    expect(waterGuardianFrom('')).toBe('egg');
    expect(waterGuardianFrom('?seaserpent')).toBe('serpent');
  });
});

describe('guardian speech switch', () => {
  it('lets the guardians speak unless ?guardianquiet silences them', () => {
    expect(guardiansSpeakFrom('')).toBe(true);
    expect(guardiansSpeakFrom('?debug&icefox')).toBe(true);
    expect(guardiansSpeakFrom('?guardianquiet')).toBe(false);
    expect(guardiansSpeakFrom('?debug&guardianquiet')).toBe(false);
  });
});
