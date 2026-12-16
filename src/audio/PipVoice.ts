/**
 * Pip's speaking voice, using the browser's built-in speech synthesis.
 *
 * - One utterance at a time: a new line cancels the old one (no overlap).
 * - The same line is never spoken twice within a few seconds.
 * - Silent when the show is muted or the voice is switched off.
 * - If speech synthesis is missing (or has no voices), nothing happens:
 *   the caption bubble and the aria-live text always carry the line.
 *
 * Voices differ by browser and OS, so Pip is pitched up and sped up a little
 * from the best available English female voice to sound small and cheerful.
 */

const PREFERRED = [
  /aria/i,
  /jenny/i,
  /zira/i,
  /samantha/i,
  /google uk english female/i,
  /google us english/i,
  /female/i,
  /victoria/i,
  /karen/i,
  /moira/i,
  /tessa/i,
];

/** emoji, symbols and stage directions are not read aloud */
export function speakable(text: string) {
  return text
    .replace(/\*[^*]*\*/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2726}\u{273F}\u{2740}]/gu, ' ')
    .replace(/\u{FE0F}/gu, '')
    .replace(/…/g, '... ')
    .replace(/\s+/g, ' ')
    .trim();
}

export class PipVoice {
  private synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private voice: SpeechSynthesisVoice | null = null;
  private enabled = true;
  private muted = false;
  private last = '';
  private lastAt = 0;
  speaking = false;

  constructor() {
    if (!this.synth) return;
    const pick = () => {
      const voices = this.synth!.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
      if (!voices.length) return;
      for (const re of PREFERRED) {
        const v = voices.find((x) => re.test(x.name));
        if (v) {
          this.voice = v;
          return;
        }
      }
      this.voice = voices[0];
    };
    pick();
    this.synth.addEventListener?.('voiceschanged', pick);
  }

  get available() {
    return !!this.synth;
  }

  get voiceName() {
    return this.voice?.name ?? null;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.stop();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stop();
  }

  /** speak a line; returns false when the line is caption-only */
  say(text: string) {
    if (!this.synth || !this.enabled || this.muted) return false;
    const t = speakable(text);
    if (!t) return false;
    const now = performance.now();
    if (t === this.last && now - this.lastAt < 6000) return false;
    this.last = t;
    this.lastAt = now;
    this.synth.cancel(); // never overlap
    const u = new SpeechSynthesisUtterance(t);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang ?? 'en-GB';
    u.pitch = 1.75;
    u.rate = 1.08;
    u.volume = 0.9;
    u.onstart = () => (this.speaking = true);
    u.onend = u.onerror = () => (this.speaking = false);
    this.synth.speak(u);
    return true;
  }

  stop() {
    if (!this.synth) return;
    this.synth.cancel();
    this.speaking = false;
  }
}
