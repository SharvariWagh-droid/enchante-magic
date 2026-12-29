/**
 * The Never-Ending Hat's animals.
 *
 * By default the hat brings out a cast of small, fluffy magical creatures
 * (FLUFFIES, drawn as living puppets by hat/fluffy.ts: ears wiggle, tails
 * swish, legs run, wings flap). The 19 real photo animals below are kept
 * and come out instead with the `?hatphotos` flag.
 *
 * The photo animals:
 *
 * Each one is a real photograph (CC BY 2.0, from Open Images / Flickr, see
 * docs/HAT_CREDITS.md), cut out along its segmentation mask and served as a
 * transparent WebP from /hat/{id}.webp. Nothing is painted over the photo:
 * no cartoon eyes, no squash and stretch. They move like animals do (a hop,
 * a waddle, a slow stomp, a glide) and they breathe.
 */

export type PhotoId =
  | 'cat'
  | 'duck'
  | 'rabbit'
  | 'tiger'
  | 'panda'
  | 'bear'
  | 'dog'
  | 'pig'
  | 'frog'
  | 'monkey'
  | 'lion'
  | 'owl'
  | 'elephant'
  | 'redpanda'
  | 'whale'
  | 'cow'
  | 'llama'
  | 'hedgehog'
  | 'koala';

/** the fluffy magical creatures (hat/fluffy.ts) */
export type FluffyId = 'foxkit' | 'bunny' | 'kitten' | 'fawn' | 'moonpuff' | 'wingkit';
export type AnimalId = PhotoId | FluffyId;

export type Motion = 'hop' | 'trot' | 'waddle' | 'stomp' | 'float' | 'flutter';

export interface AnimalDef {
  id: AnimalId;
  /** plain name, as Pip says it */
  name: string;
  motion: Motion;
  /** which way the animal in the photo faces */
  facing: 'left' | 'right' | 'front';
  /** photo size in px (the cut-out's bounding box) */
  w: number;
  h: number;
  /** height on stage, × view unit (a mouse-sized frog, an elephant twice its size) */
  size: number;
  /** the photo's background: true for the ones that do not stand on the ground */
  airborne?: boolean;
  quirk: string;
  /** a fluffy puppet creature (drawn by hat/fluffy.ts, not a photo) */
  fluffy?: boolean;
  /** which call it makes (a photo animal's own id when absent) */
  voice?: PhotoId;
}

export const ANIMALS: AnimalDef[] = [
  { id: 'cat', name: 'kitten', motion: 'trot', facing: 'left', w: 560, h: 423, size: 0.17, quirk: 'chases sparkles' },
  { id: 'duck', name: 'duck', motion: 'waddle', facing: 'left', w: 560, h: 427, size: 0.15, quirk: 'waddles about' },
  { id: 'rabbit', name: 'bunny', motion: 'hop', facing: 'front', w: 347, h: 560, size: 0.19, quirk: 'hops everywhere' },
  { id: 'tiger', name: 'white tiger', motion: 'stomp', facing: 'front', w: 560, h: 532, size: 0.3, quirk: 'prowls' },
  { id: 'panda', name: 'panda cub', motion: 'stomp', facing: 'front', w: 521, h: 560, size: 0.22, quirk: 'rolls around' },
  { id: 'bear', name: 'bear', motion: 'stomp', facing: 'front', w: 560, h: 500, size: 0.28, quirk: 'sits like a person' },
  { id: 'dog', name: 'corgi', motion: 'trot', facing: 'left', w: 560, h: 485, size: 0.2, quirk: 'wags its tail' },
  { id: 'pig', name: 'piglet', motion: 'trot', facing: 'left', w: 560, h: 386, size: 0.15, quirk: 'snuffles the floor' },
  { id: 'frog', name: 'tree frog', motion: 'hop', facing: 'front', w: 560, h: 443, size: 0.1, quirk: 'jumps high' },
  { id: 'monkey', name: 'squirrel monkey', motion: 'hop', facing: 'left', w: 560, h: 426, size: 0.17, quirk: 'never sits still' },
  { id: 'lion', name: 'lion', motion: 'stomp', facing: 'front', w: 560, h: 385, size: 0.26, quirk: 'rests like a king' },
  { id: 'owl', name: 'snowy owl', motion: 'flutter', facing: 'right', w: 384, h: 560, size: 0.26, airborne: true, quirk: 'glides around the room' },
  { id: 'elephant', name: 'baby elephant', motion: 'stomp', facing: 'left', w: 560, h: 361, size: 0.27, quirk: 'swings its trunk' },
  { id: 'redpanda', name: 'red panda', motion: 'trot', facing: 'front', w: 560, h: 485, size: 0.18, quirk: 'sits up to look' },
  { id: 'whale', name: 'beluga', motion: 'float', facing: 'right', w: 560, h: 382, size: 0.22, airborne: true, quirk: 'swims through the air' },
  { id: 'cow', name: 'highland calf', motion: 'stomp', facing: 'front', w: 510, h: 560, size: 0.28, quirk: 'chews happily' },
  { id: 'llama', name: 'llama', motion: 'trot', facing: 'front', w: 365, h: 560, size: 0.34, quirk: 'stretches its neck' },
  { id: 'hedgehog', name: 'hedgehog', motion: 'trot', facing: 'left', w: 560, h: 394, size: 0.11, quirk: 'potters about' },
  { id: 'koala', name: 'koala', motion: 'stomp', facing: 'front', w: 519, h: 560, size: 0.2, quirk: 'gives sleepy hugs' },
];

/**
 * The fluffy cast. w × h is the puppet's box (for the stage layout), size its
 * height on stage × view unit.
 */
export const FLUFFIES: AnimalDef[] = [
  { id: 'foxkit', name: 'fox kit', motion: 'trot', facing: 'right', w: 130, h: 100, size: 0.22, quirk: 'has the zoomies', fluffy: true, voice: 'redpanda' },
  { id: 'bunny', name: 'bunny', motion: 'hop', facing: 'right', w: 100, h: 100, size: 0.21, quirk: 'hops everywhere', fluffy: true, voice: 'rabbit' },
  { id: 'kitten', name: 'kitten', motion: 'trot', facing: 'right', w: 120, h: 100, size: 0.2, quirk: 'chases sparkles', fluffy: true, voice: 'cat' },
  { id: 'fawn', name: 'baby deer', motion: 'trot', facing: 'right', w: 105, h: 100, size: 0.27, quirk: 'springs about', fluffy: true, voice: 'llama' },
  { id: 'moonpuff', name: 'moon-puff', motion: 'float', facing: 'right', w: 100, h: 100, size: 0.2, airborne: true, quirk: 'floats and glows', fluffy: true, voice: 'owl' },
  { id: 'wingkit', name: 'winged kitten', motion: 'flutter', facing: 'right', w: 140, h: 100, size: 0.2, airborne: true, quirk: 'flies loops', fluffy: true, voice: 'cat' },
];

export const animalById = (id: AnimalId) => ANIMALS.find((a) => a.id === id) ?? FLUFFIES.find((a) => a.id === id)!;

/** the call an animal makes */
export const voiceOf = (def: AnimalDef): PhotoId => def.voice ?? (def.id as PhotoId);

/** the photo animals come out only with `?hatphotos` */
export const hatPhotosFrom = (search: string) => new URLSearchParams(search).has('hatphotos');

// ------------------------------------------------------------ photos
const photos = new Map<PhotoId, HTMLImageElement>();

/** the animal's photo (null until it has loaded) */
export function animalPhoto(id: PhotoId): HTMLImageElement | null {
  let img = photos.get(id);
  if (!img) {
    if (typeof Image === 'undefined') return null;
    img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}hat/${id}.webp`;
    photos.set(id, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** start loading every photo (called when the hat trick opens) */
export function preloadAnimals() {
  for (const a of ANIMALS) animalPhoto(a.id as PhotoId);
}
