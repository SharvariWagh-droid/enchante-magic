import type { GestureSettings, TrickId } from '../gestures/gestureConfig';

export type IllustrationKind =
  | 'circle'
  | 'palm-bloom'
  | 'stroke'
  | 'clap'
  | 'snap'
  | 'flick'
  | 'spread'
  | 'pinch'
  | 'portal'
  | 'heart'
  | 'fingers'
  | 'grab'
  | 'raise';

export interface TrickInfo {
  id: TrickId;
  name: string;
  tagline: string;
  hands: string;
  steps: string[];
  tips: string[];
  illustration: IllustrationKind;
  /** shortcut key */
  key: string;
  needs?: ('pose' | 'segmentation' | 'mic')[];
}

/** The catalogue shown in the trick selector and the instructions panel. */
export const TRICKS: TrickInfo[] = [
  {
    id: 'wand',
    name: 'Magic Wand',
    tagline: 'Draw a circle of light to summon your wand',
    hands: 'LEFT HAND',
    steps: ['Raise your left hand.', 'Extend only your index finger.', 'Draw a full circle in the air.', 'Your golden wand appears in your hand.'],
    tips: ['Draw slowly and make the circle about the size of your face.', 'Hold a fist for 1 second to put the wand away.'],
    illustration: 'circle',
    key: '1',
  },
  {
    id: 'flower',
    name: 'Flower Bloom',
    tagline: 'Grow a living flower in your palm — and change its species',
    hands: 'RIGHT HAND (+ LEFT to transform)',
    steps: [
      'Open your right palm towards the camera.',
      'A glowing bud appears above it.',
      'Push your palm towards the camera or move it inward.',
      'Watch it bloom — then sweep your left hand across it to transform it.',
    ],
    tips: ['12 species: roses, lilies, tulip, lotus, orchid, peony, sunflower, lavender.', 'Sweep the left hand all the way across the flower, side to side.', 'Hold a right fist for 1 second to release the flower.'],
    illustration: 'palm-bloom',
    key: '2',
  },
  {
    id: 'tiara',
    name: 'Royal Tiara',
    tagline: 'A clap releases a storm of petals that crowns you',
    hands: 'BOTH HANDS',
    steps: ['Hold both hands apart, about shoulder width.', 'Bring them together quickly in the centre.', 'Clap once.', 'Petals swirl around you and become a floral tiara.'],
    tips: ['Keep your face in view so the tiara can find your head.', 'An audible clap makes detection even more certain.'],
    illustration: 'clap',
    key: '3',
    needs: ['pose'],
  },
  {
    id: 'vanish',
    name: 'Vanishing Spell',
    tagline: 'Snap your fingers and dissolve into flames and petals',
    hands: 'EITHER HAND',
    steps: [
      'Stand still for a moment so the stage learns your background.',
      'Press your thumb against your middle finger.',
      'Snap!',
      'You dissolve into flames, sparks, leaves and petals. Snap again to return.',
    ],
    tips: [
      'For a perfect vanish, use “Capture background” and step out of view for 3 seconds.',
      'Snap detection listens for the snap sound — allow the microphone.',
      'No microphone? Choose “hand only” or “fist flick” in Settings.',
    ],
    illustration: 'snap',
    key: '4',
    needs: ['segmentation', 'mic'],
  },
  {
    id: 'butterflies',
    name: 'Butterflies',
    tagline: 'Spread your fingers to release glowing butterflies',
    hands: 'EITHER HAND',
    steps: ['Open your hand.', 'Spread your fingers wide.', 'Butterflies flutter from your fingertips.', 'Close your fist to turn them into stardust.'],
    tips: ['Keep spreading to release more.', 'They follow your hands around.'],
    illustration: 'spread',
    key: '5',
  },
  {
    id: 'stardust',
    name: 'Stardust',
    tagline: 'Gather starlight between your fingers, then let it fly',
    hands: 'EITHER HAND',
    steps: ['Pinch your thumb and index finger together.', 'Hold — stars gather between your fingers.', 'Move your hand while pinching to aim.', 'Release the pinch to scatter the stars.'],
    tips: ['The longer you hold, the bigger the burst.', 'Flick your hand as you release to throw the stars.'],
    illustration: 'pinch',
    key: '6',
  },
  {
    id: 'portal',
    name: 'Magic Portal',
    tagline: 'Pull open a swirling galaxy between your palms',
    hands: 'BOTH HANDS',
    steps: ['Bring both open palms close together.', 'Hold them there for a moment.', 'Slowly move your hands apart.', 'A galaxy portal opens between them.'],
    tips: ['Bring your hands back together to close the portal.', 'The portal grows with the distance between your hands.'],
    illustration: 'portal',
    key: '7',
  },
  {
    id: 'heart',
    name: 'Floral Heart',
    tagline: 'Shape a heart with your hands to bloom a heart of petals',
    hands: 'BOTH HANDS',
    steps: ['Touch your index fingertips together at the top.', 'Touch your thumb tips together at the bottom.', 'Hold the heart shape still.', 'A giant heart of petals blooms.'],
    tips: ['Keep the heart in front of your chest, facing the camera.'],
    illustration: 'heart',
    key: '8',
  },
  {
    id: 'elements',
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
    key: '9',
  },
  {
    id: 'telekinesis',
    name: 'Telekinesis',
    tagline: 'Grab the floating crystal with your mind — and throw it',
    hands: 'EITHER HAND',
    steps: ['Move your hand near the floating crystal.', 'Pinch to grab it.', 'Move and turn your wrist to carry and rotate it.', 'Release the pinch while moving to throw it.'],
    tips: ['A fast release throws harder.', 'The crystal drifts back to the centre after a while.'],
    illustration: 'grab',
    key: '0',
  },
  {
    id: 'finale',
    name: 'Grand Finale',
    tagline: 'All the magic at once — the closing spectacle',
    hands: 'BOTH HANDS',
    steps: ['Stand where your face is visible.', 'Raise both hands above your head.', 'Hold them up for a moment.', 'Enjoy the finale!'],
    tips: ['The finale lasts about 15 seconds.'],
    illustration: 'raise',
    key: 'F',
  },
];

export const trickInfo = (id: TrickId) => TRICKS.find((t) => t.id === id)!;

/**
 * The catalogue entry adapted to the user's gesture settings, so the panel
 * never describes a gesture that is not the one actually being listened for.
 */
export function trickInfoFor(id: TrickId, settings: GestureSettings): TrickInfo {
  const base = trickInfo(id);
  const swap = (side: string) => (side === 'LEFT' ? 'RIGHT' : 'LEFT');
  const wand = settings.wandHand.toUpperCase();
  const flower = settings.flowerHand.toUpperCase();
  if (id === 'wand') {
    return { ...base, hands: `${wand} HAND`, steps: base.steps.map((s) => s.replace('your left hand', `your ${settings.wandHand} hand`)) };
  }
  if (id === 'flower') {
    return {
      ...base,
      hands: `${flower} HAND (+ ${swap(flower)} to transform)`,
      steps: base.steps.map((s) => s.replace('your right palm', `your ${settings.flowerHand} palm`).replace('your left hand', `your ${swap(flower).toLowerCase()} hand`)),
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
          `You dissolve into flames, sparks, leaves and petals. ${back || 'Flick again to return.'}`,
        ],
      };
    }
    if (back) return { ...base, steps: [...base.steps.slice(0, 3), `You dissolve into flames, sparks, leaves and petals. ${back}`] };
  }
  return base;
}
