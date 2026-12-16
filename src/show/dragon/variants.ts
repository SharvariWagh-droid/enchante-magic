/**
 * The five kinds of dragon an egg can hold. Each egg, and the dragon that
 * hatches from it, share one palette. Colours are chosen to read as real
 * reptile skin under warm light (deep base, mid tone, lit edge), with the
 * show's purple / rose-gold family first.
 */
import { hex, type RGB } from '../../effects/color';

export type DragonMagic = 'arcane' | 'fire' | 'frost' | 'bloom' | 'stars';

export interface DragonVariant {
  id: 'amethyst' | 'ember' | 'frost' | 'verdant' | 'celestial';
  name: string;
  /** its own kind of magic (ambient effect, signature burst, halo) */
  magic: DragonMagic;
  /** that magic, in words */
  power: string;
  /** what Pip says when it hatches */
  hello: string;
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
  /** iris */
  iris: RGB;
}

export const VARIANTS: DragonVariant[] = [
  {
    id: 'amethyst',
    magic: 'arcane',
    power: 'arcane runes',
    hello: 'An AMETHYST dragon! It does real arcane magic. Look at those glowing runes!',
    name: 'Amethyst Dragon',
    dark: hex('#1f0b2e'),
    mid: hex('#5d2a80'),
    light: hex('#b77fd6'),
    accent: hex('#e27ab4'),
    belly: hex('#e9c3ae'),
    horn: hex('#efdcc6'),
    glow: '#ff7ad9',
    iris: hex('#ffb12e'),
  },
  {
    id: 'ember',
    magic: 'fire',
    power: 'fire',
    hello: 'An EMBER dragon! Careful… its sneezes are SPICY!',
    name: 'Ember Dragon',
    dark: hex('#2c0806'),
    mid: hex('#8f2213'),
    light: hex('#f0743a'),
    accent: hex('#f2a23a'),
    belly: hex('#efc277'),
    horn: hex('#e6d3b8'),
    glow: '#ff8a1f',
    iris: hex('#ffe04d'),
  },
  {
    id: 'frost',
    magic: 'frost',
    power: 'snow and frost',
    hello: 'A FROST dragon! It’s snowing. Indoors. I LOVE it!',
    name: 'Frost Dragon',
    dark: hex('#0b2238'),
    mid: hex('#2c6f9e'),
    light: hex('#a9dcf5'),
    accent: hex('#8fdcf0'),
    belly: hex('#e2f1f8'),
    horn: hex('#f3f8fb'),
    glow: '#79e4ff',
    iris: hex('#7fd6ff'),
  },
  {
    id: 'verdant',
    magic: 'bloom',
    power: 'blossoms',
    hello: 'A VERDANT dragon! Flowers grow wherever it smiles!',
    name: 'Verdant Dragon',
    dark: hex('#0c2414'),
    mid: hex('#2b6b3c'),
    light: hex('#8fcf6d'),
    accent: hex('#d9b552'),
    belly: hex('#e4dcaa'),
    horn: hex('#d8c6a0'),
    glow: '#b6ff66',
    iris: hex('#ffad2a'),
  },
  {
    id: 'celestial',
    name: 'Celestial Dragon',
    magic: 'stars',
    power: 'starlight',
    hello: 'A CELESTIAL dragon! It’s made of starlight! I’m not crying, YOU’RE crying!',
    dark: hex('#070a22'),
    mid: hex('#1c2c69'),
    light: hex('#7f9ce6'),
    accent: hex('#b99cff'),
    belly: hex('#d6d0ee'),
    horn: hex('#f2dc9c'),
    glow: '#ffe7a0',
    iris: hex('#ffd76a'),
  },
];
