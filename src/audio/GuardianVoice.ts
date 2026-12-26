/**
 * The Element Magic guardians' speaking voices (PYRATHOS, NERATHYS, AURELIA,
 * KAELUM, NIVARA): each has its own recorded voice and six lines (awakening,
 * introduction, greeting, reaction, signature, farewell), made offline like Pip's
 * (scripts/voice/guardians.py) and shipped as small mp3s in public/voice/guardians.
 *
 * - Never blocks the show: recordings are fetched and decoded off the frame, and a
 *   line that is not ready in time is simply skipped (its caption still shows).
 * - Never talks over Pip, nor over itself: a line waits for the floor (Pip is
 *   speaking → it waits; it gives up when it is too late to fit the moment).
 * - Without recordings or audio: the browser's own speech, tuned per guardian; and
 *   when that is missing too, the caption alone.
 * - Plays through the show's own audio (mute button, compressor) and ducks the music.
 */
import LINES from './guardian-lines.json';
import { sound } from './SoundEngine';
import { speechFloor } from './speechFloor';

export type GuardianId = keyof typeof LINES;
export type GuardianLine = 'announce' | 'intro' | 'greet' | 'react' | 'signature' | 'farewell';

const BASE = `${import.meta.env.BASE_URL}voice/guardians/`;

/** the guardians' spoken lines are off (the owner does not want the creatures to speak)
 *  unless the page asks for them with ?guardianspeak; their roars and calls are not lines */
export function guardiansSpeakFrom(search: string): boolean {
  return new URLSearchParams(search).has('guardianspeak');
}
export function guardiansSpeak(): boolean {
  return typeof location !== 'undefined' && guardiansSpeakFrom(location.search);
}

/** the guardian whose awakening shows this title, if it speaks */
export function guardianByTitle(title: string): GuardianId | null {
  const id = title.toLowerCase();
  return id in LINES ? (id as GuardianId) : null;
}

export function guardianText(id: GuardianId, line: GuardianLine): string {
  return LINES[id].lines[line];
}

export class GuardianVoice {
  private manifest: Record<string, number> | null = null;
  private manifestAsked = false;
  private raw = new Map<string, Promise<ArrayBuffer>>();
  private decoded = new Map<string, AudioBuffer>();
  private src: AudioBufferSourceNode | null = null;
  private endsAt = 0;
  private gen = 0;
  /** the caption of the line being spoken, and until when (performance.now ms) */
  caption: { id: GuardianId; text: string; until: number } | null = null;
  lastMode: 'recorded' | 'browser' | 'caption' | 'none' = 'none';
  /** lines spoken (debug: what the show said, in order) */
  readonly said: string[] = [];

  private ensureManifest() {
    if (this.manifestAsked || typeof fetch === 'undefined') return;
    this.manifestAsked = true;
    void fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => (this.manifest = m && typeof m === 'object' ? m : null))
      .catch(() => (this.manifest = null));
  }

  /** fetch a guardian's recordings ahead of its awakening (about 30 kB each) */
  prefetch(id: GuardianId) {
    this.ensureManifest();
    for (const line of Object.keys(LINES[id].lines)) this.fetchRaw(`${id}-${line}`);
  }

  private fetchRaw(k: string) {
    let p = this.raw.get(k);
    if (!p) {
      p = fetch(`${BASE}${k}.mp3`).then((r) => {
        if (!r.ok) throw new Error(`guardian voice ${k}: ${r.status}`);
        return r.arrayBuffer();
      });
      p.catch(() => this.raw.delete(k));
      this.raw.set(k, p);
    }
    return p;
  }

  private async decode(ctx: AudioContext, k: string) {
    const hit = this.decoded.get(k);
    if (hit) return hit;
    const buf = await ctx.decodeAudioData((await this.fetchRaw(k)).slice(0));
    this.decoded.set(k, buf);
    if (this.decoded.size > 12) this.decoded.delete(this.decoded.keys().next().value!);
    return buf;
  }

  /** true while a guardian is speaking */
  get busy() {
    return performance.now() < this.endsAt;
  }

  /** the floor is free: no guardian line and Pip silent */
  get free() {
    return !this.busy && !speechFloor.pipSpeaking();
  }

  /** speak one line now (callers check `free` first); returns its length in ms */
  say(id: GuardianId, line: GuardianLine): number {
    const text = guardianText(id, line);
    const key = `${id}-${line}`;
    const ms = this.manifest?.[key] ?? Math.max(1800, text.length * 70);
    const now = performance.now();
    this.endsAt = now + ms + 250;
    this.caption = { id, text, until: now + ms + 600 };
    if (this.said.length < 60) this.said.push(key);
    const gen = ++this.gen;
    const ctx = sound.ensure();
    const out = sound.voiceOut();
    if (ctx && out && this.manifest && key in this.manifest) {
      this.lastMode = 'recorded';
      sound.duck(true);
      void this.decode(ctx, key)
        .then((buf) => {
          if (gen !== this.gen) return;
          // too late to fit its moment (a slow network): the caption stands alone
          if (performance.now() - now > 1500) return;
          const s = ctx.createBufferSource();
          s.buffer = buf;
          s.connect(out);
          s.start();
          this.src = s;
          s.onended = () => {
            if (this.src === s) {
              this.src = null;
              sound.duck(false);
            }
          };
        })
        .catch(() => {
          if (gen === this.gen) sound.duck(false);
        });
      return ms;
    }
    this.lastMode = this.sayBrowser(id, text) ? 'browser' : 'caption';
    return ms;
  }

  /** the browser's speech, tuned per guardian (deep and slow, or soft and light) */
  private sayBrowser(id: GuardianId, text: string) {
    const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    if (!synth || sound.ctx === null) return false;
    const b = LINES[id].browser;
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    const re = b.prefer === 'male' ? /(male|david|george|guy|ryan|daniel|mark|james)/i : /(female|zira|hazel|susan|libby|sonia|aria|jenny)/i;
    const u = new SpeechSynthesisUtterance(text);
    const v = voices.find((x) => re.test(x.name) && !(b.prefer === 'male' && /female/i.test(x.name)));
    if (v) u.voice = v;
    u.pitch = b.pitch;
    u.rate = b.rate;
    synth.speak(u);
    return true;
  }

  /** silence at once (the awakening ended or was left) */
  stop() {
    this.gen++;
    this.endsAt = 0;
    this.caption = null;
    if (this.src) {
      try {
        this.src.stop();
      } catch {
        /* already stopped */
      }
      this.src = null;
      sound.duck(false);
    }
  }
}

/**
 * When each guardian speaks during its awakening (times in seconds since it began
 * to emerge). The guardian announces itself and introduces itself once Pip has
 * named it; its signature line follows its big moment (the phoenix's cry, the sea
 * dragon's roar, the stag's call, the wolf's and the fox's howl); it greets you when
 * you raise an open hand to it and reacts when your hand moves with magic (or, with
 * no hand in view, to you standing before it); and it says farewell before it goes.
 */
export class GuardianDirector {
  private id: GuardianId | null = null;
  private done = new Set<GuardianLine>();
  private signatureDue = -1;
  private openFor = 0;
  private lastE = 0;
  private endE = 1e9;
  constructor(readonly voice: GuardianVoice) {}

  get guardian() {
    return this.id;
  }

  begin(id: GuardianId | null) {
    this.voice.stop();
    this.id = id;
    this.done.clear();
    this.signatureDue = -1;
    this.openFor = 0;
    if (id) this.voice.prefetch(id);
  }

  end() {
    this.id = null;
  }

  /** Pip may chat now: the guardian has introduced itself and no line of its own is due soon */
  get pipMayTalk() {
    if (!this.id) return true;
    const left = this.endE - this.lastE;
    return this.done.has('intro') && this.done.has('signature') && this.done.has('react') && left > 9;
  }

  /** the guardian's big moment just happened: its signature line follows */
  bigMoment(e: number) {
    if (this.signatureDue < 0 && !this.done.has('signature')) this.signatureDue = e + 0.9;
  }

  private sayOnce(line: GuardianLine) {
    if (!this.id || this.done.has(line) || !this.voice.free) return false;
    this.done.add(line);
    this.voice.say(this.id, line);
    return true;
  }

  /**
   * One frame of an awakening: `e` seconds since the emerge began, `endE` when the
   * guardian leaves, `palm` the casting hand (open = all fingers out), `moving` the
   * hand's speed in view heights per second.
   */
  step(e: number, endE: number, dt: number, palm: { open: boolean } | null, moving: number) {
    if (!this.id) return;
    if (palm?.open) this.openFor += dt;
    else this.openFor = 0;
    this.lastE = e;
    this.endE = endE;
    const left = endE - e;
    // its farewell comes first when time is short: it must end before Pip's closing line
    if (left < 7) {
      if (!this.done.has('farewell')) this.sayOnce('farewell');
      return;
    }
    if (!this.done.has('announce')) {
      if (e > 0.8) this.sayOnce('announce');
      return;
    }
    if (this.signatureDue >= 0 && e >= this.signatureDue) {
      if (this.sayOnce('signature') || e > this.signatureDue + 4) this.signatureDue = -1;
      if (this.signatureDue >= 0) return;
    }
    if (!this.done.has('intro')) {
      this.sayOnce('intro');
      return;
    }
    // (no big moment came: the signature line anyway, after the introduction)
    if (!this.done.has('signature') && this.signatureDue < 0 && e > 9) this.signatureDue = e;
    if (this.openFor > 0.5 && this.sayOnce('greet')) return;
    if (this.done.has('signature') && !this.done.has('react') && (moving > 0.6 || (this.done.has('greet') && e > 11) || left < 14)) this.sayOnce('react');
  }
}
