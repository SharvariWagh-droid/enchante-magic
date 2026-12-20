/**
 * Text helpers shared by Pip's recorded voice (PipVoice) and the offline
 * recording tools (scripts/voice). Both sides must split and key a line in
 * exactly the same way, so it lives in one place.
 *
 * A line is spoken sentence by sentence: every sentence is its own short
 * recording, named by a hash of its text. A line made of several sentences
 * plays them in order with a natural breath between them; a line built from
 * a template (an animal's name, a spell's name) finds its sentences as long
 * as each one was recorded.
 */

/** emoji, symbols and stage directions are not read aloud */
export function speakable(text: string) {
  return text
    .replace(/\*[^*]*\*/g, ' ')
    .replace(/\([^)]*\)/g, (m) => m.slice(1, -1)) // asides are spoken, softly
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2726}\u{273F}\u{2740}]/gu, ' ')
    .replace(/\u{FE0F}/gu, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/—|–/g, ', ')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

/** sentences of an already speakable line, keeping their end punctuation */
export function sentences(t: string): string[] {
  const out: string[] = [];
  const re = /[^.!?]+(?:[.!?]+["']?|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const s = m[0].trim();
    if (!s) continue;
    // a lone ellipsis or a stray mark joins the previous sentence
    if (!/[a-z0-9]/i.test(s)) {
      if (out.length) out[out.length - 1] += s;
      continue;
    }
    out.push(s);
  }
  return out;
}

/**
 * One delivery for a whole line: a whispered or startled opening sets the
 * tone for the line, otherwise the line's mood does.
 */
export function lineStyle(line: string, mood?: LineMood): VoiceStyle {
  const ss = sentences(line);
  const first = ss[0] ?? line;
  const s0 = styleFor(first, mood);
  if (s0 === 'whisper' || s0 === 'surprised' || s0 === 'fail') return s0;
  const any = ss.map((s) => styleFor(s, mood));
  if (any.includes('mischief')) return 'mischief';
  return styleFor(ss[ss.length - 1] ?? line, mood);
}

/**
 * The recordings that make up a line: the whole line when it was recorded as
 * one, otherwise the longest recorded runs of its sentences, in order.
 * Returns null when any part has no recording.
 */
export function planLine(line: string, has: (key: string) => boolean): string[] | null {
  const t = speakable(line);
  if (!t) return null;
  const whole = voiceKey(t);
  if (has(whole)) return [whole];
  const ss = sentences(t);
  const keys: string[] = [];
  for (let i = 0; i < ss.length; ) {
    let found = false;
    for (let j = ss.length; j > i; j--) {
      const k = voiceKey(ss.slice(i, j).join(' '));
      if (has(k)) {
        keys.push(k);
        i = j;
        found = true;
        break;
      }
    }
    if (!found) return null;
  }
  return keys;
}

/**
 * The recorded parts of a line whose every sentence is not recorded: the sentences
 * (or runs of sentences) that have a recording, in order; the rest stay caption-only.
 * Pip only ever speaks in her one recorded voice.
 */
export function planRecordedParts(line: string, has: (key: string) => boolean): string[] {
  const t = speakable(line);
  if (!t) return [];
  const ss = sentences(t);
  const keys: string[] = [];
  for (let i = 0; i < ss.length; ) {
    let next = i + 1;
    for (let j = ss.length; j > i; j--) {
      const k = voiceKey(ss.slice(i, j).join(' '));
      if (has(k)) {
        keys.push(k);
        next = j;
        break;
      }
    }
    i = next;
  }
  return keys;
}

/** the recording's key: case and spacing do not matter */
export function normSentence(s: string) {
  return s.toLowerCase().replace(/\s+/g, ' ').replace(/\s+([.!?,])/g, '$1').trim();
}

/** FNV-1a, 32 bit, as 7 base-36 characters */
export function voiceKey(s: string) {
  const n = normSentence(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < n.length; i++) {
    h ^= n.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

export type VoiceStyle = 'warm' | 'happy' | 'excited' | 'surprised' | 'mischief' | 'whisper' | 'encourage' | 'guide' | 'fail';

/** the mood a line was written with (personality.ts) */
export type LineMood = 'happy' | 'excited' | 'surprised' | 'laughing' | 'worried' | 'sly' | 'helpful' | 'sleepy';

/**
 * How a sentence is delivered. The sentence's own words win (a "Psst" is
 * always whispered, a "WAIT, WHAT?!" always surprised); otherwise the mood
 * of the line it was written in decides.
 */
export function styleFor(sentence: string, mood?: LineMood): VoiceStyle {
  const s = sentence.trim();
  if (/^(psst|shh+|shhh)/i.test(s) || /\bsecret\b|\bwhisper/i.test(s)) return 'whisper';
  if (/^(wait|what|whoa|woah|oh my stars|omg)\b/i.test(s) || /\?!|!\?/.test(s) || /\b[A-Z]{4,}\b.*!/.test(s)) return 'surprised';
  if (/^(oh no|oops|oopsie|uh oh)/i.test(s)) return 'fail';
  if (/\b(he){2,}h?\b|hee-hee|\bhaha|\bhehe/i.test(s)) return 'mischief';
  switch (mood) {
    case 'excited':
      return 'excited';
    case 'surprised':
      return 'surprised';
    case 'laughing':
    case 'sly':
      return 'mischief';
    case 'worried':
      return 'encourage';
    case 'helpful':
      return /!$/.test(s) ? 'encourage' : 'guide';
    case 'sleepy':
      return 'whisper';
    case 'happy':
      return /!$/.test(s) ? 'happy' : 'warm';
  }
  if (/!$/.test(s)) return 'happy';
  return 'warm';
}

/**
 * What the speech model is given: written emphasis becomes spoken emphasis.
 * SHOUTED words are written in lower case (a model would spell them out
 * letter by letter); typed giggles and stretched words become sounds.
 */
export function ttsText(sentence: string) {
  return sentence
    .replace(/\b(he){3,}h?\b/gi, 'hehehe')
    .replace(/\bhee-hee\b/gi, 'hee hee')
    .replace(/\bha(ha)+\b/gi, 'hahaha')
    .replace(/\bya+y+\b/gi, 'yaaay')
    .replace(/\bo{2,}h+\b/gi, 'ooooh')
    .replace(/\bno{3,}\b/gi, 'noooo')
    .replace(/\bhello{3,}\b/gi, 'hellooo')
    .replace(/\b([A-Z][A-Z']*[A-Z])\b/g, (w) => (w === 'OK' ? w : w.toLowerCase()))
    .replace(/!{2,}/g, '!')
    .replace(/\?!+/g, '?!');
}
