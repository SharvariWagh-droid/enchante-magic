import type { GestureSettings, TrickId } from '../gestures/gestureConfig';

export type IllustrationKind =
  | 'circle'
  | 'palm'
  | 'stroke'
  | 'twirl'
  | 'palms'
  | 'snap'
  | 'flick'
  | 'spread'
  | 'portal'
  | 'heart'
  | 'fingers'
  | 'raise'
  | 'seed'
  | 'hat'
  | 'ghost'
  | 'galaxy'
  | 'egg'
  | 'rose'
  | 'mirror'
  | 'globe'
  | 'shadow'
  | 'cup';

export type TrickGroupId = 'garden' | 'elements' | 'creatures' | 'worlds' | 'showtime';

export interface TrickInfo {
  id: TrickId;
  name: string;
  /** a short name for the spell list */
  short: string;
  group: TrickGroupId;
  tagline: string;
  hands: string;
  steps: string[];
  tips: string[];
  illustration: IllustrationKind;
  /** shortcut key */
  key: string;
  needs?: ('pose' | 'segmentation' | 'mic')[];
}

/** The spell list's sections, in order, each with its own accent colour (all within the
 *  royal purple and antique gold theme: orchid, gold, copper, violet, pearl; no green or blue). */
export const TRICK_GROUPS: { id: TrickGroupId; name: string; accent: string; tricks: TrickId[] }[] = [
  { id: 'garden', name: 'Garden of Wonders', accent: '#cd90df', tricks: ['ritual', 'living', 'rose', 'butterflies', 'fireflies'] },
  { id: 'elements', name: 'Elements & Hearts', accent: '#d9a650', tricks: ['elements', 'heart'] },
  { id: 'creatures', name: 'Creatures', accent: '#c9806e', tricks: ['dragon', 'hat', 'ghost', 'shadows'] },
  { id: 'worlds', name: 'Other Worlds', accent: '#b294e6', tricks: ['universe', 'snowglobe', 'mirror'] },
  { id: 'showtime', name: 'Showtime', accent: '#d6cee8', tricks: ['vanish', 'finale'] },
];

/** The catalogue shown in the trick selector and the instructions panel. */
export const TRICKS: TrickInfo[] = [
  {
    id: 'ritual',
    short: 'Flower Ritual',
    group: 'garden',
    name: 'Enchanted Flower Ritual',
    tagline: 'Summon a wand, conjure a flower, transform it, bloom it — and be crowned',
    hands: 'LEFT holds the wand · RIGHT holds the flower',
    steps: [
      'Summon Wand — left palm to the camera, extend your left index finger and draw a circle.',
      'Summon Flower — open your right palm: a closed bud appears above it.',
      'Transform Flower — sweep the wand across the closed flower to change its species; sweep again to cycle through all 12 (or tap a species below). Its name shows above it.',
      'Bloom Flower — point the wand at the flower and rotate the wand (twirl your wrist); it unfolds as you twirl.',
      'Create Royal Tiara — after the clap sound, bring both palms together and hold.',
    ],
    tips: [
      'Draw the circle slowly, about the size of your face.',
      'Sweep the wand’s glowing tip right across the flower, side to side.',
      'The clap you hear after the bloom is only a sound effect — the tiara waits for your palms.',
      'Keep your face in view so the tiara sits on your head. Reset (R) starts the ritual again.',
    ],
    illustration: 'circle',
    key: '1',
    needs: ['pose'],
  },
  {
    id: 'vanish',
    short: 'Vanishing Spell',
    group: 'showtime',
    name: 'Vanishing Spell',
    tagline: 'Snap your fingers and dissolve into flames and petals',
    hands: 'EITHER HAND',
    steps: [
      'Stand still for a moment so the stage learns your background.',
      'Press your thumb against your middle finger.',
      'Snap!',
      'You burn away into flames, golden embers and petals — the room stays. Snap again to return.',
    ],
    tips: [
      'For a perfect vanish, use “Capture background” and step out of view for 3 seconds.',
      'Snap detection listens for the snap sound — allow the microphone.',
      'No microphone? Choose “hand only” or “fist flick” in Settings.',
    ],
    illustration: 'snap',
    key: '2',
    needs: ['segmentation', 'mic'],
  },
  {
    id: 'butterflies',
    short: 'Butterflies',
    group: 'garden',
    name: 'Butterflies',
    tagline: 'Butterflies burst from your hands, then a whole garden of them',
    hands: 'BOTH HANDS',
    steps: ['Open both palms toward the camera and hold them: butterflies burst out.', 'Stay still: they land on your fingers and shoulders.', 'Lift both hands high: a butterfly garden.'],
    tips: ['Stay still so the butterflies can land.', 'Spread your fingers to release more butterflies.', 'Two fists to say goodbye.'],
    illustration: 'spread',
    key: '3',
  },
  {
    id: 'snowglobe',
    short: 'Snow Globe',
    group: 'worlds',
    name: 'The Snow Globe',
    tagline: 'A tiny winter between your hands, with a tiny you inside',
    hands: 'BOTH HANDS',
    steps: ['Bring both open palms close together.', 'Slowly pull them apart: a snow globe forms.', 'Shake your hands to make it snow.', 'Shake hard… and see what happens!'],
    tips: ['Hold still and the snow settles slowly.', 'Two fists to melt the globe.'],
    illustration: 'globe',
    key: '4',
  },
  {
    id: 'heart',
    short: 'Heart Magic',
    group: 'elements',
    name: 'Heart Magic',
    tagline: 'Finger hearts, a heart of petals and a lantern festival',
    hands: 'ONE OR BOTH HANDS',
    steps: ['Finger heart: cross your thumb over your index finger (either hand) and a little heart floats up.', 'Hand-heart (index tips together, thumb tips together): a heart of petals.', 'Both open palms: a lantern appears.', 'Slowly lift both hands: the lantern festival.'],
    tips: ['Finger hearts change colour with height: pink up high, red in the middle, purple down low. Your left hand makes pink, your right red.', 'Keep the hand-heart in front of your chest.', 'Hold your palms apart for the lantern.', 'Two fists end the festival.'],
    illustration: 'heart',
    key: '5',
  },
  {
    id: 'elements',
    short: 'Elemental Magic',
    group: 'elements',
    name: 'Elemental Magic',
    tagline: 'Command fire, ice, water, nature and lightning',
    hands: 'LEFT chooses · RIGHT casts',
    steps: [
      'Hold up fingers on your LEFT hand to choose: 1 Fire · 2 Ice · 3 Water · 4 Nature · 5 Lightning.',
      'Hold the count steady for half a second.',
      'Open your RIGHT palm to cast.',
      'Move your right hand to direct the magic.',
    ],
    tips: ['You can also pick an element with the buttons below.', 'Close the right hand to stop casting.'],
    illustration: 'fingers',
    key: '6',
  },
  {
    id: 'living',
    short: 'Living Flower',
    group: 'garden',
    name: 'The Living Flower',
    tagline: 'Hold an invisible seed — and grow a flower between your hands',
    hands: 'BOTH HANDS · palms facing each other',
    steps: [
      'Hold an invisible seed: one palm facing UP underneath, the other palm facing DOWN above it (left below or right below — either works).',
      'Keep holding: a glowing seed sprouts a stem, leaves unfold, a bud forms and blooms.',
      'Move your hands to move it, turn them to turn it, bring them closer to squeeze it, apart to let it grow.',
      'Thrust both hands toward the camera: the flower flies out, bursts, and its petals rain down.',
    ],
    tips: [
      'Keep both hands in view, about a hand-width apart, as if cupping something small.',
      'Choose the flower species with the buttons below before or while it grows.',
      'The release needs both hands to move toward the camera quickly, together.',
    ],
    illustration: 'seed',
    key: '7',
  },
  {
    id: 'hat',
    short: 'Never-Ending Hat',
    group: 'creatures',
    name: 'The Never-Ending Hat',
    tagline: 'Pull fluffy animals out of a magician’s hat — and something legendary',
    hands: 'RIGHT holds the hat · LEFT holds the wand',
    steps: [
      'Open your RIGHT palm toward the camera: a magician’s top hat appears above it.',
      'Summon the wand: LEFT index finger, draw a circle in the air.',
      'Swing the wand quickly: an animal jumps out of the hat. Swing again for another!',
      'Keep going… if the magic misbehaves, swing once more — something legendary is coming.',
    ],
    tips: [
      'A swing is a quick flick of the wand, then a pause.',
      'Move your hand near an animal: it notices you (and wave fast to make it hop).',
      'Reset (R) replays the whole show from the first animal.',
    ],
    illustration: 'hat',
    key: '8',
  },
  {
    id: 'ghost',
    short: 'Ghost Behind You',
    group: 'creatures',
    name: 'The Ghost Behind You',
    tagline: 'Pip is acting suspicious… is something behind you?',
    hands: 'YOUR FACE · then a pinch with either hand',
    steps: [
      'Look at the camera so Pip can see your face.',
      'Listen to Pip… she has something to tell you.',
      'Turn around and look behind you (away from the camera), then turn back.',
      'Enjoy your face filter! Pinch your thumb and index finger to change it, or pick one below.',
    ],
    tips: [
      'Face the camera in good light, about an arm’s length away.',
      '“Turning around” means your face leaves the picture (or turns far to the side) for a moment.',
      'Skip goes straight to the ghost; Replay plays the surprise again.',
    ],
    illustration: 'ghost',
    key: '9',
  },
  {
    id: 'universe',
    short: 'Pocket Universe',
    group: 'worlds',
    name: 'Pocket-Sized Universe',
    tagline: 'Hold a tiny galaxy in your hands — and let it bloom into a whole universe',
    hands: 'BOTH HANDS · palms facing each other',
    steps: [
      'Hold your hands side by side, palms facing each other, a little apart — as if holding a small ball.',
      'Hold still: a tiny galaxy appears and spins between your palms.',
      'Keep holding while Pip chants… a flash, and the universe opens all around you.',
      'Enjoy 20 cosmic places. Swipe a hand sideways to fly to the next one; make two fists to come home.',
    ],
    tips: [
      'Turn your palms sideways toward each other (not flat to the camera), about a hand-width apart.',
      'Once Pip starts chanting you can relax a little: the galaxy holds on for a moment if you slip.',
      'Move your head gently: the stars and planets shift with you (parallax).',
    ],
    illustration: 'galaxy',
    key: 'U',
  },
  {
    id: 'dragon',
    short: 'Dragon Egg',
    group: 'creatures',
    name: 'The Dragon Egg',
    tagline: 'Hold a real dragon egg, keep it warm, and meet the baby that hatches',
    hands: 'BOTH HANDS · together, palms up',
    steps: [
      'Hold both hands together, palms up, as if holding an egg.',
      'Keep it warm: hold your hands still under it. Its heart beats faster, it glows, it shakes and cracks.',
      'It hatches! A baby dragon climbs out and looks at you.',
      'Play: move your hands gently, point a finger near its nose to boop it. Make two fists to let it fly away and get a new egg.',
    ],
    tips: [
      'Keep your hands close together, side by side, at the same height, like a little bowl.',
      'If you let go, the egg floats where it is (magic eggs float). Put your hands back under it to keep warming it.',
      'Every new egg is a different dragon, each with its own magic: Shadow (void), Solar (sunfire), Crystal (shards of light) and Venom (acid).',
      'Boop its nose once it has hatched and it grows into a full-sized dragon that takes to the sky.',
    ],
    illustration: 'egg',
    key: 'E',
  },
  {
    id: 'rose',
    short: 'Enchanted Rose',
    group: 'garden',
    name: 'The Enchanted Rose',
    tagline: 'A cursed rose, a trap of thorns — break free and a castle wakes around you',
    hands: 'ONE HAND to wake it · BOTH ARMS to break free',
    steps: [
      'Raise one open palm toward the camera and hold it: an enchanted rose under a glass dome appears.',
      'Reach out and touch the glass with your hand or a finger: the rose blooms… and curses you.',
      'The room goes dark and thorn vines wind around you while the petals fall (the gems on the stand count them). Push BOTH arms out to the sides, hard, and hold for a moment.',
      'The thorns burst into rose petals and the room becomes an enchanted castle. Make two fists to let it all fade away.',
    ],
    tips: [
      'Keep your hand on the glass while the rose blooms; you can take it away and come back.',
      'Stand back so your upper body is in view: the thorns wrap around it. Arms out wide breaks them, even if your hands leave the picture.',
      'Press R to start again.',
    ],
    illustration: 'rose',
    key: 'O',
  },
  {
    id: 'mirror',
    short: 'Magical Mirror',
    group: 'worlds',
    name: 'The Magical Mirror',
    tagline: 'An antique mirror that shows you as you are in another world',
    hands: 'ONE HAND · open palm, wipe, swipe',
    steps: [
      'Raise one open palm toward the camera and hold it: an antique gilded mirror rises out of the mist beside you.',
      'Its glass is misty: wave your hand over the glass to wipe the mist away and see your enchanted reflection.',
      'Swipe your hand across the glass to visit another world. Touch the glass and it ripples.',
      'Press your palm flat on the glass and hold it still: the mirror reveals its secret world. Two fists close the mirror.',
    ],
    tips: [
      'The mirror always stands beside you, never over your face; if you move over to its side, it glides across.',
      'Your reflection is cut out of the room, so stand where the camera sees your head and shoulders.',
      'There are five worlds: the Fae Meadow, the Ice Palace, the Starborn Realm, the Moonlit Dunes and the Aurora Realm.',
      'Press R to start again.',
    ],
    illustration: 'mirror',
    key: 'I',
  },
  {
    id: 'shadows',
    short: 'Shadow Puppets',
    group: 'creatures',
    name: 'Shadow Puppets',
    tagline: 'Make a hand shadow and it comes alive',
    hands: 'ONE HAND (OR TWO)',
    steps: ['Hold one hand up, side-on to the camera.', 'Bird: touch your thumb to your fingertips, like a beak.', 'Bunny: index and middle finger up, the rest folded.', 'Wolf: flat hand, thumb up for the ear. Hold it still!'],
    tips: ['Hold a shape still for a second to bring it to life.', 'Two open hands with crossed thumbs make a butterfly.'],
    illustration: 'shadow',
    key: 'S',
  },
  {
    id: 'fireflies',
    short: 'Firefly Bubbles',
    group: 'garden',
    name: 'Firefly Bubbles',
    tagline: 'Fireflies follow your hands and become a giant shining bubble',
    hands: 'BOTH HANDS, THEN ONE',
    steps: ['Show both open palms: fireflies come to keep your hands company.', 'Turn both palms up, hands apart: the fireflies gather between them.', 'They join into one giant, shining bubble.', 'Touch a bubble with one fingertip to pop it: Pip may hide a surprise inside!'],
    tips: ['Or cup both hands together, hold, then open them: each firefly floats off in its own little bubble.', 'Push an open palm toward the camera to blow more bubbles.', 'Pip hides flowers, hearts, confetti, butterflies, stars… and the odd prank.'],
    illustration: 'cup',
    key: 'L',
  },
  {
    id: 'finale',
    short: 'Grand Finale',
    group: 'showtime',
    name: 'Grand Finale',
    tagline: 'All the magic at once — the closing spectacle',
    hands: 'BOTH HANDS',
    steps: ['Stand where your face is visible.', 'Raise both hands above your head.', 'Hold them up for a moment.', 'Enjoy the finale!'],
    tips: ['The finale lasts about 15 seconds.'],
    illustration: 'raise',
    key: 'F',
  },
];

/** the ritual's diagram follows the stage being performed */
export const RITUAL_ILLUSTRATIONS: IllustrationKind[] = ['circle', 'palm', 'stroke', 'twirl', 'palms'];

export const trickInfo = (id: TrickId) => TRICKS.find((t) => t.id === id)!;

/**
 * The catalogue entry adapted to the user's gesture settings, so the panel
 * never describes a gesture that is not the one actually being listened for.
 */
export function trickInfoFor(id: TrickId, settings: GestureSettings): TrickInfo {
  const base = trickInfo(id);
  if (id === 'ritual') {
    const w = settings.wandHand;
    const f = settings.flowerHand;
    return {
      ...base,
      hands: `${w.toUpperCase()} holds the wand · ${f.toUpperCase()} holds the flower`,
      steps: base.steps.map((s) => s.replace(/left (palm|index)/g, `${w} $1`).replace('right palm', `${f} palm`)),
    };
  }
  if (id === 'vanish') {
    const back = settings.reappearMode === 'both-palms' ? 'Hold both palms open to return.' : '';
    if (settings.snapMode === 'flick') {
      return {
        ...base,
        illustration: 'flick',
        steps: [
          base.steps[0],
          'Make a fist and hold it for a moment.',
          'Flick all your fingers open, fast.',
          `You burn away into flames, golden embers and petals. ${back || 'Flick again to return.'}`,
        ],
      };
    }
    if (back) return { ...base, steps: [...base.steps.slice(0, 3), `You burn away into flames, golden embers and petals. ${back}`] };
  }
  return base;
}
