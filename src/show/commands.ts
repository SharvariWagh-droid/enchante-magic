import type { TrickId } from '../gestures/gestureConfig';
import type { Element } from './tricks/ElementsTrick';
import type { Intensity } from './ShowEngine';
import type { AnimalId } from './hat/animals';
import type { FilterId } from './ghost/faceFilters';

/**
 * The show's command API: every spell a gesture can cast can also be cast by
 * name. Gestures, keyboard shortcuts, tests — and, later, a voice or AI
 * "magic assistant" — all go through the same small, validated vocabulary,
 * so an assistant can never do anything the UI cannot.
 *
 * See docs/AI_ASSISTANT.md for how a future assistant plugs in.
 */
export type ShowCommand =
  | { type: 'select-spell'; spell: TrickId }
  | { type: 'summon-wand' }
  | { type: 'dismiss-wand' }
  | { type: 'summon-flower' }
  /** species by id ('red-rose', 'stargazer', …) or the next one */
  | { type: 'transform-flower'; species?: string }
  | { type: 'bloom-flower' }
  | { type: 'crown' }
  /** The Living Flower (the spell must be selected): grow it to full bloom / release it */
  | { type: 'grow-living-flower' }
  /** The Never-Ending Hat (the spell must be selected) */
  | { type: 'summon-hat' }
  | { type: 'swing-wand' }
  | { type: 'hat-animal'; animal: AnimalId }
  | { type: 'release-living-flower' }
  /** The Ghost Behind You (the spell must be selected) */
  | { type: 'ghost-skip' }
  | { type: 'ghost-replay' }
  | { type: 'face-filter'; filter: FilterId }
  /** Vanishing spell (the vanish spell must be selected) */
  | { type: 'vanish' }
  | { type: 'reappear' }
  | { type: 'reset' }
  | { type: 'set-element'; element: Element }
  | { type: 'awaken'; element: Element }
  | { type: 'awaken-cut' }
  /** the Grand Finale (the spell must be selected): as if you raised both hands */
  | { type: 'finale-start' }
  /** The Pocket-Sized Universe (the spell must be selected) */
  | { type: 'universe-open' }
  | { type: 'universe-next' }
  | { type: 'universe-close' }
  /** The Dragon Egg (the spell must be selected) */
  | { type: 'dragon-egg' }
  | { type: 'dragon-hatch' }
  | { type: 'dragon-next' }
  | { type: 'dragon-magic' }
  /** boop the hatchling's nose: it grows to full size and shows its power */
  | { type: 'dragon-boop' }
  /** The Enchanted Rose (the spell must be selected) */
  | { type: 'rose-show' }
  | { type: 'rose-bloom' }
  | { type: 'rose-fall' }
  | { type: 'rose-break' }
  | { type: 'rose-fade' }
  /** The Magical Mirror (the spell must be selected) */
  | { type: 'mirror-show' }
  | { type: 'globe-show' }
  | { type: 'globe-weather' }
  | { type: 'finger-heart'; side?: 'left' | 'right' }
  | { type: 'mirror-wipe' }
  | { type: 'mirror-world' }
  | { type: 'mirror-secret' }
  | { type: 'mirror-close' }
  | { type: 'butterfly-transform' }
  | { type: 'butterfly-garden' }
  | { type: 'butterfly-bye' }
  | { type: 'lantern-show' }
  | { type: 'lantern-release' }
  | { type: 'lantern-end' }
  | { type: 'set-quality'; quality: Intensity }
  | { type: 'pause'; paused: boolean }
  /** Pip's Revenge: start one of her secret pranks (or the next one) */
  | { type: 'pip-prank'; prank?: 'teleport' | 'raincloud' | 'fizzle' }
  /** the guided show: Pip hosts the acts in order, then the bow */
  | { type: 'show-start' }
  | { type: 'show-next' }
  | { type: 'show-stop' }


export interface CommandResult {
  ok: boolean;
  /** what happened, in words a person (or an assistant) can repeat */
  message: string;
}

/** a machine-readable description of the vocabulary (for an assistant's tool definition) */
export const COMMAND_SCHEMA = {
  'select-spell': { spell: ['ritual', 'vanish', 'butterflies', 'snowglobe', 'heart', 'elements', 'finale', 'living', 'hat', 'ghost', 'universe', 'dragon', 'rose', 'mirror', 'shadows', 'fireflies'] },
  'summon-wand': {},
  'dismiss-wand': {},
  'summon-flower': {},
  'transform-flower': {
    species: ['red-rose', 'pink-rose', 'white-rose', 'pink-lily', 'white-lily', 'stargazer', 'tulip', 'lotus', 'orchid', 'peony', 'sunflower', 'lavender'],
  },
  'bloom-flower': {},
  crown: {},
  'grow-living-flower': {},
  'release-living-flower': {},
  'summon-hat': {},
  'swing-wand': {},
  'hat-animal': {
    animal: ['cat', 'duck', 'rabbit', 'tiger', 'panda', 'bear', 'dog', 'pig', 'frog', 'monkey', 'lion', 'owl', 'elephant', 'redpanda', 'whale', 'cow', 'llama', 'hedgehog', 'koala', 'foxkit', 'bunny', 'kitten', 'fawn', 'moonpuff', 'wingkit'],
  },
  'ghost-skip': {},
  'ghost-replay': {},
  'face-filter': { filter: ['big-eyes', 'tiny-nose', 'moustache', 'bunny', 'cat', 'cheeks', 'big-smile', 'crown', 'ghost-face', 'alien'] },
  vanish: {},
  reappear: {},
  reset: {},
  'set-element': { element: ['fire', 'ice', 'water', 'nature', 'lightning'] },
  awaken: { element: ['fire', 'ice', 'water', 'nature', 'lightning'] },
  'awaken-cut': {},
  'finale-start': {},
  'universe-open': {},
  'universe-next': {},
  'universe-close': {},
  'dragon-egg': {},
  'dragon-hatch': {},
  'dragon-next': {},
  'dragon-magic': {},
  'dragon-boop': {},
  'rose-show': {},
  'rose-bloom': {},
  'rose-fall': {},
  'rose-break': {},
  'rose-fade': {},
  'pip-prank': { prank: ['teleport', 'raincloud', 'fizzle'] },
  'show-start': {},
  'show-next': {},
  'show-stop': {},
  'mirror-show': {},
  'globe-show': {},
  'globe-weather': {},
  'finger-heart': { side: ['left', 'right'] },
  'mirror-wipe': {},
  'mirror-world': {},
  'mirror-secret': {},
  'mirror-close': {},
  'butterfly-transform': {},
  'butterfly-garden': {},
  'butterfly-bye': {},
  'lantern-show': {},
  'lantern-release': {},
  'lantern-end': {},
  'set-quality': { quality: ['auto', 'low', 'medium', 'high'] },
  pause: { paused: 'boolean' },
} as const;

type Schema = typeof COMMAND_SCHEMA;
/** arguments that may be left out */
const OPTIONAL = new Set(['transform-flower.species', 'pip-prank.prank']);

/**
 * Validate untrusted input (e.g. JSON produced by a language model) into a
 * ShowCommand. Returns the command, or a human-readable reason it was refused.
 * Unknown types, unknown or missing arguments and out-of-vocabulary values
 * are all refused — nothing reaches the engine that the schema does not name.
 */
export function parseCommand(input: unknown): ShowCommand | string {
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input);
    } catch {
      return 'Not valid JSON.';
    }
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'A command must be an object with a "type".';
  const { type, ...args } = input as Record<string, unknown>;
  if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(COMMAND_SCHEMA, type)) {
    return `Unknown command type “${String(type)}”. Known: ${Object.keys(COMMAND_SCHEMA).join(', ')}.`;
  }
  const spec = COMMAND_SCHEMA[type as keyof Schema] as Record<string, readonly string[] | string>;
  for (const k of Object.keys(args)) if (!(k in spec)) return `“${type}” takes no argument “${k}”.`;
  for (const [k, allowed] of Object.entries(spec)) {
    const v = args[k];
    if (v === undefined) {
      if (OPTIONAL.has(`${type}.${k}`)) continue;
      return `“${type}” needs “${k}”.`;
    }
    if (allowed === 'boolean') {
      if (typeof v !== 'boolean') return `“${k}” must be true or false.`;
    } else if (Array.isArray(allowed) && !allowed.includes(v as string)) {
      return `“${k}” must be one of: ${allowed.join(', ')}.`;
    }
  }
  return { type, ...args } as ShowCommand;
}
