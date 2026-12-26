/**
 * Pip's speaking voice.
 *
 * Pip speaks with real recordings made by a neural speech model (see
 * scripts/voice): every line she can say was recorded once, in the delivery
 * that fits it (happy, mischievous, whispered, surprised, calm guide…), and
 * ships as a small mp3 in public/voice. No speech service is called while the
 * show runs, so there is no key to protect, no network wait and no cost.
 *
 * - One line at a time: a new line stops the old one (never overlapping), and
 *   stop() silences her at once (spell change, pause, leaving the show).
 * - Plays through the show's own audio (mute button, compressor), and the
 *   music steps back while she talks.
 * - Recordings are fetched when first needed and kept: the latest few decoded,
 *   the most common ones prefetched while the show is idle. Nothing here runs
 *   on the camera or hand-tracking path; decoding happens off the main thread.
 * - A line with no recording (or if audio fails) falls back to the browser's
 *   own speech, and the caption always carries the line.
 */
import { sound } from './SoundEngine';
import { planLine, planRecordedParts, speakable } from './voiceText';
import { speechFloor } from './speechFloor';

export { speakable };

const BASE = `${import.meta.env.BASE_URL}voice/`;

/** for the fallback only: the most natural browser voices first */
const PREFERRED: { re: RegExp; pitch: number; rate: number }[] = [
  { re: /\bana\b.*natural|natural.*\bana\b/i, pitch: 1.08, rate: 0.94 },
  { re: /maisie.*natural|natural.*maisie/i, pitch: 1.08, rate: 0.94 },
  { re: /(jenny|aria|libby|sonia|emma|ava|michelle|natasha|clara).*natural/i, pitch: 1.22, rate: 0.96 },
  { re: /natural/i, pitch: 1.2, rate: 0.95 },
  { re: /google uk english female/i, pitch: 1.32, rate: 0.94 },
  { re: /google us english/i, pitch: 1.35, rate: 0.94 },
  { re: /samantha|karen|moira|tessa|victoria|fiona/i, pitch: 1.3, rate: 0.94 },
  { re: /female/i, pitch: 1.3, rate: 0.92 },
  { re: /zira|hazel|susan|catherine/i, pitch: 1.28, rate: 0.9 },
];

/** pause between two recordings of one line, seconds */
const GAP = 0.16;
const DECODED_KEEP = 24;

export class PipVoice {
  private synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private sysVoice: SpeechSynthesisVoice | null = null;
  private tune = { pitch: 1.25, rate: 0.92 };
  private enabled = true;
  private muted = false;
  private guide = false;
  private last = '';
  private lastAt = 0;
  /** recording key → length in ms */
  private manifest: Record<string, number> | null = null;
  private raw = new Map<string, Promise<ArrayBuffer>>();
  private decoded = new Map<string, AudioBuffer>();
  private sources: AudioBufferSourceNode[] = [];
  private gen = 0;
  private endTimer: number | null = null;
  speaking = false;
  /** lines that had no recording (debug: inspect().voice) */
  misses: string[] = [];
  /** how the last line was voiced */
  lastMode: 'recorded' | 'browser' | 'none' = 'none';

  constructor() {
    // (the guardians of Element Magic wait for her to finish)
    speechFloor.pipSpeaking = () => this.speaking || (this.lastMode === 'browser' && !!this.synth?.speaking);
    if (typeof window === 'undefined') return;
    void fetch(`${BASE}manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => (this.manifest = m && typeof m === 'object' ? m : null))
      .catch(() => (this.manifest = null));
    if (this.synth) {
      const pick = () => {
        const voices = this.synth!.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
        if (!voices.length) return;
        for (const pref of PREFERRED) {
          const v = voices.find((x) => pref.re.test(x.name));
          if (v) {
            this.sysVoice = v;
            this.tune = pref;
            return;
          }
        }
        this.sysVoice = voices[0];
      };
      pick();
      this.synth.addEventListener?.('voiceschanged', pick);
    }
  }

  get available() {
    return true;
  }

  get voiceName() {
    return this.manifest ? 'Pip (recorded)' : (this.sysVoice?.name ?? null);
  }

  get recordings() {
    return this.manifest ? Object.keys(this.manifest).length : 0;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.stop();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stop();
  }

  /** Guide mode: a touch slower and calmer */
  setGuide(on: boolean) {
    this.guide = on;
  }

  private has = (k: string) => !!this.manifest && k in this.manifest;

  /** how long a line takes to say, in ms (0 if it has no recording) */
  durationMs(text: string) {
    const plan = this.manifest ? planLine(text, this.has) : null;
    if (!plan) return 0;
    const rate = this.guide ? 0.97 : 1;
    return plan.reduce((a, k) => a + this.manifest![k], 0) / rate + (plan.length - 1) * GAP * 1000;
  }

  /** fetch the recordings of these lines ahead of time (compressed, small) */
  prefetch(lines: string[]) {
    if (!this.manifest) return;
    for (const l of lines) for (const k of planLine(l, this.has) ?? []) this.fetchRaw(k);
  }

  private fetchRaw(k: string) {
    let p = this.raw.get(k);
    if (!p) {
      p = fetch(`${BASE}${k}.mp3`).then((r) => {
        if (!r.ok) throw new Error(`voice ${k}: ${r.status}`);
        return r.arrayBuffer();
      });
      p.catch(() => this.raw.delete(k));
      this.raw.set(k, p);
    }
    return p;
  }

  private async decode(ctx: AudioContext, k: string) {
    const hit = this.decoded.get(k);
    if (hit) {
      this.decoded.delete(k);
      this.decoded.set(k, hit);
      return hit;
    }
    // decodeAudioData detaches its input, so decode a copy and keep the original
    const buf = await ctx.decodeAudioData((await this.fetchRaw(k)).slice(0));
    this.decoded.set(k, buf);
    while (this.decoded.size > DECODED_KEEP) this.decoded.delete(this.decoded.keys().next().value!);
    return buf;
  }

  /** speak a line; returns false when the line is caption-only */
  say(text: string) {
    if (!this.enabled || this.muted) return false;
    const t = speakable(text);
    if (!t) return false;
    const now = performance.now();
    if (t === this.last && now - this.lastAt < 6000) return false;
    this.last = t;
    this.lastAt = now;
    this.stop();
    if (this.manifest) {
      // ONE voice everywhere: her recordings only. A sentence without a recording
      // (a line made up on the spot) is shown as a caption, never spoken by the
      // browser's different-sounding voice.
      const plan = planLine(t, this.has) ?? planRecordedParts(t, this.has);
      if (!planLine(t, this.has) && this.misses.length < 50 && !this.misses.includes(t)) this.misses.push(t);
      if (!plan.length) return false;
      void this.playRecorded(plan);
      return true;
    }
    // no recordings could be loaded at all: the browser's voice is the only voice
    return this.sayBrowser(t);
  }

  private async playRecorded(keys: string[]) {
    const ctx = sound.ensure();
    const out = sound.voiceOut();
    const gen = ++this.gen;
    if (!ctx || !out) return;
    this.speaking = true;
    this.lastMode = 'recorded';
    sound.duck(true);
    let bufs: AudioBuffer[];
    try {
      bufs = await Promise.all(keys.map((k) => this.decode(ctx, k)));
    } catch {
      if (gen === this.gen) {
        this.speaking = false;
        sound.duck(false);
      }
      return;
    }
    if (gen !== this.gen) return; // a newer line, or stop(), came first
    const rate = this.guide ? 0.97 : 1;
    let at = ctx.currentTime + 0.02;
    for (const b of bufs) {
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = rate;
      src.connect(out);
      src.start(at);
      this.sources.push(src);
      at += b.duration / rate + GAP;
    }
    const ms = (at - GAP - ctx.currentTime) * 1000;
    this.endTimer = window.setTimeout(() => {
      if (gen !== this.gen) return;
      this.sources = [];
      this.speaking = false;
      sound.duck(false);
    }, ms + 60);
  }

  /** the browser's own voice, for lines without a recording */
  private sayBrowser(t: string) {
    if (!this.synth) return false;
    this.lastMode = 'browser';
    this.synth.cancel();
    const spoken = t
      .replace(/\b[A-Z][A-Z']+\b/g, (w) => (w === 'OK' ? w : w.toLowerCase()))
      .replace(/\b(he){2,}h?\b/gi, 'hee-hee')
      .replace(/\bhaha+\b/gi, 'ha-ha');
    const parts = spoken.match(/[^.!?]+[.!?]*\s*/g)?.map((x) => x.trim()).filter(Boolean) ?? [spoken];
    const n = parts.length;
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      if (this.sysVoice) u.voice = this.sysVoice;
      u.lang = this.sysVoice?.lang ?? 'en-GB';
      const excl = part.endsWith('!');
      const ask = part.endsWith('?');
      const soft = part.endsWith('...') || /^(psst|shh|oh no|sorry|aww)/i.test(part);
      u.pitch = Math.min(2, this.tune.pitch + (excl ? 0.1 : 0) + (ask ? 0.14 : 0) - (soft ? 0.06 : 0));
      u.rate = (this.tune.rate + (excl ? 0.03 : 0) - (soft ? 0.08 : 0)) * (this.guide ? 0.92 : 1);
      u.volume = soft ? 0.8 : 0.92;
      if (i === 0) u.onstart = () => (this.speaking = true);
      if (i === n - 1) u.onend = () => (this.speaking = false);
      u.onerror = () => (this.speaking = false);
      this.synth!.speak(u);
    });
    return true;
  }

  stop() {
    this.gen++;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* not started yet */
      }
    }
    this.sources = [];
    if (this.endTimer !== null) clearTimeout(this.endTimer);
    this.endTimer = null;
    this.synth?.cancel();
    if (this.speaking) sound.duck(false);
    this.speaking = false;
  }
}
