/**
 * The worlds the Magical Mirror can show behind your reflection: real
 * photographs (NASA Image and Video Library, see docs/MIRROR_CREDITS.md),
 * each with its own enchantment of you: colour of light, aura, and what your
 * crown of light is made of.
 */
export type CrownKind = 'flowers' | 'ice' | 'stars' | 'moon' | 'aurora' | 'gold';

export interface MirrorWorld {
  id: string;
  name: string;
  photo: string;
  /** soft-light colour laid over you */
  tint: string;
  /** strength of that grade 0..1 */
  grade: number;
  aura: string;
  /** light catching your edges, from the world's light */
  rim: string;
  /** which side the world's light comes from (-1 left, 1 right) */
  lightX: number;
  crown: CrownKind;
  /** colour of the drifting mist inside the glass */
  mist: string;
  sparkle: string;
}

export const WORLDS: MirrorWorld[] = [
  { id: 'meadow', name: 'the Fae Meadow', photo: 'garden/meadow-pink-wildflowers.webp', tint: '#ffb27a', grade: 0.55, aura: '#ffd27a', rim: '#fff1c8', lightX: -1, crown: 'flowers', mist: '#fff4e0', sparkle: '#ffe09a' },
  { id: 'ice', name: 'the Ice Palace', photo: 'mirror/ice-palace.webp', tint: '#8fd0ff', grade: 0.6, aura: '#a8e6ff', rim: '#effcff', lightX: 1, crown: 'ice', mist: '#e6f7ff', sparkle: '#d8f6ff' },
  { id: 'nebula', name: 'the Starborn Realm', photo: 'universe/19-orion-nebula.webp', tint: '#a184ff', grade: 0.62, aura: '#c99cff', rim: '#ffd4f2', lightX: -1, crown: 'stars', mist: '#e8dcff', sparkle: '#ffd8fa' },
  { id: 'moon', name: 'the Moonlit Dunes', photo: 'lanterns/night-dunes.webp', tint: '#7d8fd0', grade: 0.62, aura: '#cdd8ff', rim: '#ffffff', lightX: 1, crown: 'moon', mist: '#dfe6ff', sparkle: '#f4f7ff' },
  { id: 'aurora', name: 'the Aurora Realm', photo: 'universe/05-aurora-from-orbit.webp', tint: '#62ffb6', grade: 0.5, aura: '#7dffc4', rim: '#d6fff0', lightX: -1, crown: 'aurora', mist: '#dcfff0', sparkle: '#b8ffe0' },
];

export const SECRET_WORLD: MirrorWorld = {
  id: 'secret',
  name: 'the Secret World',
  photo: 'universe/17-mystic-mountain.webp',
  tint: '#ffad66',
  grade: 0.6,
  aura: '#ffcf8a',
  rim: '#fff0d0',
  lightX: 1,
  crown: 'gold',
  mist: '#ffe8cc',
  sparkle: '#ffd98a',
};

const images = new Map<string, HTMLImageElement>();

/** the world's photo, once it has loaded (null until then) */
export function worldPhoto(w: MirrorWorld): HTMLImageElement | null {
  let img = images.get(w.photo);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}${w.photo}`;
    images.set(w.photo, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function preloadWorlds() {
  for (const w of WORLDS) worldPhoto(w);
  worldPhoto(SECRET_WORLD);
}
