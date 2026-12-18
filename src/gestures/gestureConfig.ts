import type { HandSide } from '../vision/types';

export type TrickId =
  | 'ritual'
  | 'vanish'
  | 'butterflies'
  | 'snowglobe'
  | 'shadows'
  | 'paint'
  | 'fireflies'
  | 'heart'
  | 'elements'
  | 'finale'
  | 'living'
  | 'hat'
  | 'ghost'
  | 'universe'
  | 'dragon'
  | 'rose'
  | 'mirror';

/** How the Vanishing Spell is cast. */
export type SnapMode =
  /** microphone hears a sharp snap while a hand is in the snap position (most reliable) */
  | 'audio+hand'
  /** landmarks only: thumb + middle finger pressed together, then released quickly */
  | 'hand'
  /** alternative: hold a fist, then flick all fingers open */
  | 'flick';

export type ReappearMode = 'same-gesture' | 'both-palms';

/**
 * The user-configurable part of the gesture mapping. Everything here is
 * exposed in the Settings drawer and persisted to localStorage.
 */
export interface GestureSettings {
  wandHand: HandSide;
  flowerHand: HandSide;
  snapMode: SnapMode;
  reappearMode: ReappearMode;
  /** swap MediaPipe's left/right labels if your camera already mirrors */
  swapHands: boolean;
}

export const DEFAULT_GESTURE_SETTINGS: GestureSettings = {
  wandHand: 'left',
  flowerHand: 'right',
  snapMode: 'audio+hand',
  reappearMode: 'same-gesture',
  swapHands: false,
};

/** Tunable thresholds. Distances are multiples of the palm size unless noted. */
export const THRESHOLDS = {
  occlusionGraceMs: 260,
  circle: {
    /** required sweep (radians) — 330° */
    minSweep: (330 / 180) * Math.PI,
    maxDurationMs: 3200,
    /** radius std-dev / mean radius */
    maxRadiusVariation: 0.38,
    minRadiusPalms: 0.45,
    /** fraction of frame height */
    minRadiusFrame: 0.035,
    maxRadiusFrame: 0.5,
    cooldownMs: 1500,
    /** the path survives brief losses of the pointing pose (blur, misclassified frames) */
    dropoutMs: 650,
    /** largest angle (radians) allowed between consecutive samples — covers low frame rates */
    maxStepRad: 1.6,
  },
  stroke: {
    windowMs: 1300,
    /** start/end must be at least this many flower radii from the flower */
    outside: 0.8,
    /** path must pass within this many flower radii of the flower centre */
    through: 1.25,
    minAngleDeg: 95,
    minTravel: 1.4,
    cooldownMs: 1000,
  },
  /** Royal tiara: both palms brought together (visual only — sounds never trigger it) */
  palms: {
    /** palm sizes between the palm centres that arm the gesture */
    apart: 2.0,
    /** palm centres this close (palm sizes): the palms overlap */
    together: 1.4,
    /** or the hands' closest points this close (palm sizes): they meet edge to edge */
    gap: 0.3,
    /** the touch must be held this long */
    holdMs: 350,
    /** merged-hand case: the hands were this close (palms) just before one detection vanished */
    mergeFrom: 2.2,
    mergedRadius: 1.0,
    mergeMemoryMs: 450,
    cooldownMs: 3000,
  },
  /** Bloom: twirl the wand while it points at the flower */
  twirl: {
    /** accumulated wand rotation (radians) for a full bloom */
    full: 2 * Math.PI,
    /** aim tolerance (radians) beyond the flower's own angular size */
    aimTolerance: 0.45,
  },
  snap: {
    readyRatio: 0.42,
    releaseRatio: 0.72,
    releaseWithinMs: 380,
    audioBeforeMs: 950,
    audioAfterMs: 250,
    flickFistMs: 180,
    flickOpenWithinMs: 450,
    cooldownMs: 1400,
  },
  portal: { closeStart: 1.8, armMs: 220, openAt: 3.0, collapseAt: 1.2 },
  heart: { tipsTouch: 0.75, aboveBy: 0.5, holdMs: 320, cooldownMs: 3500 },
  raise: { holdMs: 650, cooldownMs: 18000 },
  fingerCount: { holdMs: 520 },
  shapes: {
    summonHoldMs: 350,
    dismissHoldMs: 900,
    butterflySpreadMs: 220,
    butterflyFistMs: 260,
  },
};

/**
 * Which recognisers run for each trick. Only the selected trick listens, so
 * gestures belonging to other tricks can never fire by accident.
 */
export const TRICK_GESTURES: Record<TrickId, string[]> = {
  ritual: [
    'circle (wand hand, index finger) → wand',
    'open palm (flower hand) → bud',
    'wand sweep across the flower → transform',
    'twirl the wand at the flower → bloom',
    'both palms together → tiara',
  ],
  vanish: ['snap (sound + hand pose) / alternatives', 'reappear gesture'],
  butterflies: ['open hand', 'wrist twist', 'both palms', 'both hands up', 'spread fingers', 'two fists'],
  snowglobe: ['palms together → apart (a snow globe between the hands)', 'shake the hands → snow swirls; shake hard → it snows in the room', 'both fists → the globe melts'],
  shadows: ['pinch (thumb on fingertips) → bird', 'index + middle up, others folded → bunny', 'flat hand, thumb up → wolf', 'both hands, thumbs crossed → butterfly'],
  paint: ['pinch and move → glowing ink', 'open the hand → the drawing comes alive (star, heart, circle, anything)', 'both fists → clear'],
  fireflies: ['both hands cupped close → fireflies gather', 'open the hands → each firefly floats off in a bubble', 'touch a bubble with a fingertip → pop (surprise)', 'push an open palm toward the camera → blow more bubbles'],
  heart: ['two-hand heart shape', 'both open palms + lift', 'one open palm', 'fist (squeeze the cloud)', 'two fists'],
  elements: ['left-hand finger count (choose)', 'right open palm (cast)'],
  finale: ['both hands raised above head'],
  ghost: ['face looks away (turn around), then back → the ghost', 'pinch (either hand) → next face filter'],
  hat: ['open right palm → hat', 'circle (wand hand, index finger) → wand', 'quick wand swing → an animal (then the fail, the phoenix, the dragon)'],
  mirror: ['raise an open palm toward the camera → an antique mirror rises at the side', 'wave your hand over the glass → wipe the mist away: your enchanted reflection', 'swipe across the glass → another world', 'press your palm flat on the glass and hold → the secret world spills into the room', 'both fists → the mirror closes'],
  rose: ['raise an open palm toward the camera → the enchanted rose in its dome', 'touch the glass (hand or finger) → it blooms', 'petals fall one by one → the castle appears behind you', 'both fists → it fades away'],
  dragon: ['both hands together, palms up (holding an egg) → egg; hold it warm → cracks → hatch', 'point a finger near its nose → boop', 'both fists → it flies away (next egg)'],
  universe: ['palms close together, facing each other (holding a tiny ball) → galaxy → universe', 'quick sideways swipe (either hand) → next place', 'both fists → home'],
  living: ['palms facing (one up, one down, stacked) → seed', 'both hands → move / turn / squeeze', 'both hands thrust toward the camera → release'],
};
