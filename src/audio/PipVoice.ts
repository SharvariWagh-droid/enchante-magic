/**
 * Pip's speaking voice, using the browser's built-in speech synthesis.
 *
 * - One utterance at a time: a new line cancels the old one (no overlap).
 * - The same line is never spoken twice within a few seconds.
 * - Silent when the show is muted or the voice is switched off.
 * - If speech synthesis is missing (or has no voices), nothing happens:
 *   the caption bubble and the aria-live text always carry the line.
 *
 * Voices differ by browser and OS: Pip uses the most natural voice available
 * (see PREFERRED), lifted only a little, and varies her tone per sentence.
 */

/**
 * Best first. The neural "Online (Natural)" voices (Edge, and Chrome on recent
 * Windows) sound human; Ana and Maisie are young voices, just right for a
 * fairy. Google's voices come next. The old desktop voices (Zira, David…)
 * sound robotic, so they are the last resort.
 * `pitch`/`rate` per voice: neural voices need only a touch, a big pitch shift
 * is what makes a voice sound like a machine.
 */
const PREFERRED: { re: RegExp; pitch: number; rate: number }[] = [
  { re: /\bana\b.*natural|natural.*\bana\b/i, pitch: 1.08, rate: 0.94 },
  { re: /maisie.*natural|natural.*maisie/i, pitch: 1.08, rate: 0.94 },
  { re: /(jenny|aria|libby|sonia|emma|ava|michelle|natasha|clara).*natural/i, pitch: 1.22, rate: 0.96 },
  { re: /natural/i, pitch: 1.2, rate: 0.95 },
  { re: /google uk english female/i, pitch: 1.32, rate: 0.94 },
  { re: /google us english/i, pitch: 1.35, rate: 0.94 },
  { re: /samantha|karen|moira|tessa|victoria|fiona/i, pitch: 1.3, rate: 0.94 },
  { re: /female/i, pitch: 1.3, rate: 0.92 },
  { re: /zira|hazel|susan|catherine/i, pitch: 1.28, rate: 0.90 },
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
  private tune = { pitch: 1.25, rate: 0.92 };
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
      for (const pref of PREFERRED) {
        const v = voices.find((x) => pref.re.test(x.name));
        if (v) {
          this.voice = v;
          this.tune = pref;
          return;
        }
      }
      this.voice = voices[0];
      this.tune = { pitch: 1.25, rate: 0.92 };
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
    // sentence by sentence, each with its own little lift: questions rise,
    // exclamations bounce, whispers ("…") slow down. One flat utterance is
    // what makes speech synthesis sound like a machine.
    // shouted words are for the caption: some voices spell CAPITALS out letter by letter
    const spoken = t.replace(/\b[A-Z][A-Z']+\b/g, (w) => (w === 'OK' ? w : w.toLowerCase()))
      // a typed giggle read letter-perfect sounds robotic: say it like a giggle
      .replace(/\b(he){2,}h?\b/gi, 'hee-hee')
      .replace(/\bhaha+\b/gi, 'ha-ha');
    const parts = spoken.match(/[^.!?]+[.!?]*\s*/g)?.map((x) => x.trim()).filter(Boolean) ?? [spoken];
    const n = parts.length;
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      if (this.voice) u.voice = this.voice;
      u.lang = this.voice?.lang ?? 'en-GB';
      const excl = part.endsWith('!');
      const ask = part.endsWith('?');
      const soft = part.endsWith('...') || /^(psst|shh|oh no|sorry|aww)/i.test(part);
      const wobble = (Math.random() - 0.5) * 0.08;
      u.pitch = Math.min(2, this.tune.pitch + (excl ? 0.1 : 0) + (ask ? 0.14 : 0) - (soft ? 0.06 : 0) + wobble);
      u.rate = this.tune.rate + (excl ? 0.03 : 0) - (soft ? 0.08 : 0);
      u.volume = soft ? 0.8 : 0.92;
      if (i === 0) u.onstart = () => (this.speaking = true);
      if (i === n - 1) u.onend = () => (this.speaking = false);
      u.onerror = () => (this.speaking = false);
      this.synth!.speak(u);
    });
    return true;
  }

  stop() {
    if (!this.synth) return;
    this.synth.cancel();
    this.speaking = false;
  }
}
