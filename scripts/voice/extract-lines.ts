/**
 * Collects every sentence Pip can say, so each can be recorded once.
 *
 *   npx vite-node scripts/voice/extract-lines.ts
 *
 * Writes scripts/voice/lines.json: [{ key, text, tts, style }].
 *
 * Two sources:
 *  1. The personality's line pools, run with every beat and every value their
 *     templates can take (spell, flower, animal, filter, element, hand), so
 *     each sentence comes with the mood it was written in.
 *  2. Every other English sentence in src/show (instructions, lines the spells
 *     hand to Pip). Some of these are never spoken; recording them anyway is
 *     cheaper than missing one.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { GUIDE_POOLS, MAGIC_LINES, MEMORY_POOLS, MILESTONES, POOLS, SHAPE_WORDS } from '../../src/show/fairy/personality';
import type { FairyCue, FairyCueKind } from '../../src/show/fairy/personality';
import { TRICKS } from '../../src/show/tricks';
import { ANIMALS, FLUFFIES } from '../../src/show/hat/animals';
import { FILTERS } from '../../src/show/ghost/faceFilters';
import { SPECIES } from '../../src/effects/flowers/species';
import { lineStyle, sentences, speakable, styleFor, ttsText, voiceKey, type LineMood, type VoiceStyle } from '../../src/audio/voiceText';

// (fileURLToPath, not .pathname: on Windows that gives '/D:/…', which join() mangles)
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const out = new Map<string, { key: string; text: string; tts: string; style: VoiceStyle; from: string }>();

function put(text: string, style: VoiceStyle, from: string) {
  const key = voiceKey(text);
  if (out.has(key) && out.get(key)!.from === 'pool') return;
  out.set(key, { key, text, tts: ttsText(text), style, from });
}
/**
 * A known line is recorded whole (one take sounds more natural than glued
 * sentences). Lines from the spells' code are also recorded sentence by
 * sentence, because Pip builds bigger lines out of them ("Let me help you…").
 */
function add(line: string, mood: LineMood | undefined, from: string, pieces: boolean) {
  const t = speakable(line);
  const ss = sentences(t);
  if (!t.includes('§') && ss.length) put(ss.join(' '), lineStyle(t, mood ?? 'helpful'), from);
  if (!pieces && !t.includes('§')) return;
  // a sentence with no mood is an instruction from a spell: the calm guide voice
  for (const s of ss) if (!s.includes('§')) put(s, styleFor(s, mood ?? 'helpful'), from);
}

// ---- 1. the pools, with every beat and template value
const typesSrc = readFileSync(join(ROOT, 'src/show/fairy/personality.ts'), 'utf8') + readFileSync(join(ROOT, 'src/show/fairy/PipPrank.ts'), 'utf8');
const union = (name: string) => {
  const m = new RegExp(`export type ${name} =([^;]+);`).exec(typesSrc);
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
};
const BEAT_TYPE: Partial<Record<FairyCueKind, string>> = {
  ghost: 'GhostBeat',
  awaken: 'AwakenBeat',
  universe: 'UniverseBeat',
  dragon: 'DragonBeat',
  rose: 'RoseBeat',
  mirror: 'MirrorBeat',
  prank: 'PrankBeat',
  umbrella: 'UmbrellaBeat',
  lantern: 'LanternBeat',
  vanish: 'VanishBeat',
};
const elements = union('AwakenElement');
const values = {
  expected: ['left', 'right'],
  spell: TRICKS.map((t) => t.name),
  species: SPECIES.map((s) => s.name),
  animal: [...ANIMALS, ...FLUFFIES].map((a) => a.name),
  filter: FILTERS.map((f) => f.name),
  creature: ['phoenix', 'dragon'],
  mode: ['guide', 'mischief'],
  instruction: ['§'],
};
for (const kind of Object.keys(POOLS) as FairyCueKind[]) {
  const variants: Record<string, unknown>[] = [{}];
  const expand = (key: string, vals: unknown[]) => {
    const next: Record<string, unknown>[] = [];
    for (const v of variants) for (const x of vals) next.push({ ...v, [key]: x });
    variants.splice(0, variants.length, ...next);
  };
  if (BEAT_TYPE[kind]) expand('beat', union(BEAT_TYPE[kind]!));
  if (kind === 'awaken') expand('element', elements);
  if (kind === 'wrong-hand') expand('expected', values.expected);
  if (kind === 'spell-change') expand('spell', values.spell);
  if (kind === 'flower-transform') expand('species', values.species);
  if (kind === 'animal') expand('animal', values.animal);
  if (kind === 'legend') expand('creature', values.creature);
  if (kind === 'mode') expand('mode', values.mode);
  if (kind === 'ghost') expand('filter', values.filter);
  if (kind === 'struggle' || kind === 'help') expand('instruction', values.instruction);
  if (kind === 'magic') expand('key', Object.keys(MAGIC_LINES));
  if (kind === 'placement') {
    expand('issue', union('PlacementIssue'));
    expand('shape', Object.keys(SHAPE_WORDS));
  }
  for (const v of variants) {
    for (const pool of [POOLS[kind], GUIDE_POOLS[kind]]) {
      if (!pool) continue;
      let lines: { text: string; mood: LineMood }[] = [];
      try {
        lines = pool({ kind, ...v } as FairyCue) ?? [];
      } catch {
        continue;
      }
      for (const l of lines) add(l.text, l.mood, 'pool', false);
    }
  }
}
// ---- the lines that depend on what she remembers (greetings, a spell again, milestones, all guardians)
for (const [name, pool] of Object.entries(MEMORY_POOLS) as [string, (x?: unknown) => { text: string; mood: LineMood }[]][]) {
  const args: unknown[] = /again/i.test(name) ? values.spell : /milestone/i.test(name) ? [...MILESTONES] : [undefined];
  for (const a of args) for (const l of pool(a)) add(l.text, l.mood, 'pool', false);
}
const fromPools = out.size;

// ---- 2. every other English sentence in the show's code
const files: string[] = [];
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) files.push(p);
  }
};
walk(join(ROOT, 'src/show'));
const looksSpoken = (s: string) =>
  s.length >= 6 &&
  / /.test(s) &&
  /[a-z]/.test(s) &&
  /^[A-Z"'‘“…(]|^[a-z]+[,!?]/.test(s) &&
  !/[{}<>=;#\\|`$·/&@]|https?:|\.(png|webp|jpg|mp3|ts|css)\b|rgba?\(|^[A-Z][a-z]+[A-Z]/.test(s) &&
  !/^(M|L|C|Q) ?-?\d/.test(s) &&
  !/^(?:[A-Z][\w'-]*\s*)+$/.test(s); // a Title Like This is a name, not a sentence
for (const f of files) {
  const src = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (looksSpoken(n.text)) add(n.text, undefined, f.slice(ROOT.length).replace(/\\/g, '/'), true);
    } else if (ts.isTemplateExpression(n)) {
      // the fixed parts of a template, with holes where the values go
      const text = n.head.text + n.templateSpans.map((s) => '§' + s.literal.text).join('');
      if (looksSpoken(text.replace(/§/g, 'X'))) add(text, undefined, f.slice(ROOT.length).replace(/\\/g, '/'), true);
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
}

const list = [...out.values()].sort((a, b) => a.key.localeCompare(b.key));
writeFileSync(join(ROOT, 'scripts/voice/lines.json'), JSON.stringify(list, null, 1));
const by: Record<string, number> = {};
for (const l of list) by[l.style] = (by[l.style] ?? 0) + 1;
console.log(`${list.length} sentences (${fromPools} from the line pools)`, by);
