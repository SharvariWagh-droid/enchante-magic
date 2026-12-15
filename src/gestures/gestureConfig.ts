import type { HandSide } from '../vision/types';

export type TrickId =
  | 'wand'
  | 'flower'
  | 'tiara'
  | 'vanish'
  | 'butterflies'
  | 'stardust'
  | 'portal'
  | 'heart'
  | 'elements'
  | 'telekinesis'
  | 'finale';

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
  /** clap needs an audible clap as well as the hand motion */
  clapRequiresSound: boolean;
  /** swap MediaPipe's left/right labels if your camera already mirrors */
  swapHands: boolean;
}

export const DEFAULT_GESTURE_SETTINGS: GestureSettings = {
  wandHand: 'left',
  flowerHand: 'right',
  snapMode: 'audio+hand',
  reappearMode: 'same-gesture',
  clapRequiresSound: false,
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
  clap: {
    /** hands must travel from `apart` to `together` palm-lengths within `maxApproachMs` (a fast, deliberate clap) */
    apart: 2.8,
    together: 1.3,
    maxApproachMs: 350,
    audioWindowMs: 320,
    centerBand: [0.18, 0.82] as [number, number],
    cooldownMs: 2500,
    /** merged-hand clap: the surviving hand must land this close (palms) to where both were converging */
    mergedRadius: 0.9,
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
  pinch: { enter: 0.3, exit: 0.46 },
  portal: { closeStart: 1.8, armMs: 220, openAt: 3.0, collapseAt: 1.2 },
  heart: { tipsTouch: 0.75, aboveBy: 0.5, holdMs: 320, cooldownMs: 3500 },
  bloom: { pushGrowth: 0.2, inwardPalms: 0.9 },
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
  wand: ['circle (wand hand)', 'fist hold (dismiss)'],
  flower: ['open palm (summon)', 'push / move inward (bloom)', 'stroke across flower (transform)', 'fist hold (dismiss)'],
  tiara: ['clap (hands + optional sound)'],
  vanish: ['snap (sound + hand pose) / alternatives', 'reappear gesture'],
  butterflies: ['spread fingers', 'fist'],
  stardust: ['pinch', 'release'],
  portal: ['palms together → apart'],
  heart: ['two-hand heart shape'],
  elements: ['left-hand finger count (choose)', 'right open palm (cast)'],
  telekinesis: ['pinch near crystal (grab)', 'wrist roll (rotate)', 'release (throw)'],
  finale: ['both hands raised above head'],
};
