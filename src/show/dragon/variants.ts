/**
 * The four kinds of dragon an egg can hold. Each egg, and the dragon that
 * hatches from it, share one palette; each has a power of its own, and grows
 * into a full-sized 3D dragon (DragonGL palette of the same name) when you
 * boop its nose:
 *
 * - SHADOW: black scales, violet void-fire;
 * - SOLAR: molten-gold scales, a sun-flare;
 * - CRYSTAL: amethyst scales, a storm of crystal shards;
 * - VENOM: emerald-black scales, a cloud of acid mist.
 */
import { hex, type RGB } from '../../effects/color';

export type DragonMagic = 'void' | 'sun' | 'shards' | 'acid';

export interface DragonVariant {
  id: 'shadow' | 'solar' | 'crystal' | 'venom';
  name: string;
  /** its own kind of magic (ambient effect, signature burst, halo, full-grown breath) */
  magic: DragonMagic;
  /** that magic, in words */
  power: string;
  /** what Pip says when it hatches */
  hello: string;
  /** what Pip says when it grows to full size */
  ascend: string;
  /** scales: shadowed base, body colour, lit edge */
  dark: RGB;
  mid: RGB;
  light: RGB;
  /** frills and wing membrane */
  accent: RGB;
  /** belly plates */
  belly: RGB;
  /** horns and claws */
  horn: RGB;
  /** the magic inside the egg (patterns, cracks, breath) */
  glow: string;
  /** a second, hotter colour of the same magic */
  glow2: string;
  /** iris */
  iris: RGB;
}

export const VARIANTS: DragonVariant[] = [
  {
    id: 'shadow',
    name: 'Shadow Dragon',
    magic: 'void',
    power: 'void-fire',
    hello: 'A Shadow Dragon. Black as a moonless sky… and its fire burns violet. Do not let the size fool you.',
    ascend: 'There it is. The shadow it was always going to become. Violet fire, from the void itself.',
    dark: hex('#050309'),
    mid: hex('#1b1226'),
    light: hex('#4b3a66'),
    accent: hex('#5a2a8a'),
    belly: hex('#2c2238'),
    horn: hex('#1a1520'),
    glow: '#a64dff',
    glow2: '#e0b3ff',
    iris: hex('#c78bff'),
  },
  {
    id: 'solar',
    name: 'Solar Dragon',
    magic: 'sun',
    power: 'the sun-flare',
    hello: 'A Solar Dragon. Scales of molten gold. It hatched warm, because it carries a small sun inside.',
    ascend: 'Shield your eyes. A Solar Dragon at full size breathes the light of a dying star.',
    dark: hex('#4a2606'),
    mid: hex('#b8740f'),
    light: hex('#ffd36b'),
    accent: hex('#ff9b1f'),
    belly: hex('#ffe6a8'),
    horn: hex('#fff1c8'),
    glow: '#ffb02e',
    glow2: '#fff3c0',
    iris: hex('#fff0a0'),
  },
  {
    id: 'crystal',
    name: 'Crystal Dragon',
    magic: 'shards',
    power: 'a crystal-shard storm',
    hello: 'A Crystal Dragon. Amethyst scales, sharp as cut glass. Listen… it rings when it breathes.',
    ascend: 'Every scale is a blade now. Hear that? That is a storm of crystal, and it sings.',
    dark: hex('#1d0a33'),
    mid: hex('#5b2a91'),
    light: hex('#c9a2ff'),
    accent: hex('#9b5cff'),
    belly: hex('#e3d4ff'),
    horn: hex('#f2eaff'),
    glow: '#c08bff',
    glow2: '#f0e4ff',
    iris: hex('#e7d0ff'),
  },
  {
    id: 'venom',
    name: 'Venom Dragon',
    magic: 'acid',
    power: 'acid mist',
    hello: 'A Venom Dragon. Emerald and black. Beautiful… just keep your fingers away from its breath.',
    ascend: 'Do not breathe in. The Venom Dragon is awake, and its mist eats through stone.',
    dark: hex('#020804'),
    mid: hex('#0d2e17'),
    light: hex('#2f8a45'),
    accent: hex('#1c6b2e'),
    belly: hex('#56702c'),
    horn: hex('#1b2414'),
    glow: '#7dff3a',
    glow2: '#e0ff9a',
    iris: hex('#c8ff3a'),
  },
];
