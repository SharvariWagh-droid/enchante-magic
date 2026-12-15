import type { Vec2, Vec3 } from '../core/math';

export type HandSide = 'left' | 'right';

/** Static hand shapes recognised from a single frame of landmarks. */
export type HandShape = 'open' | 'spread' | 'fist' | 'point' | 'pinch' | 'peace' | 'other';

export interface HandFeatures {
  /** index-tip to wrist distance divided by palm size */
  indexReach: number;
  /** thumb, index, middle, ring, pinky */
  extended: [boolean, boolean, boolean, boolean, boolean];
  fingerCount: number;
  /** thumb-tip to index-tip distance divided by palm size */
  pinchRatio: number;
  /** thumb-tip to middle-tip distance divided by palm size (snap preparation) */
  thumbMiddleRatio: number;
  /** index-tip to pinky-tip distance divided by palm size (finger spread) */
  spreadRatio: number;
  /** average fingertip distance to palm centre divided by palm size */
  curlRatio: number;
  shape: HandShape;
}

/**
 * A hand as seen by the rest of the app. All coordinates are in *mirrored
 * video pixels*: x grows to the right of the mirrored preview, so the user's
 * right hand appears on the right of the screen like a real mirror.
 */
export interface TrackedHand {
  side: HandSide;
  /** 21 smoothed landmarks */
  lm: Vec3[];
  score: number;
  /** wrist → middle-finger knuckle length in px; the unit for all thresholds */
  size: number;
  palm: Vec2;
  /** palm velocity in px/s */
  vel: Vec2;
  /** angle (rad) of wrist → middle knuckle, screen space */
  angle: number;
  features: HandFeatures;
  /** true while the hand is briefly occluded and we are holding its last pose */
  stale: boolean;
  lastSeen: number;
  /** how long (ms) the current shape has been held */
  shapeSince: number;
}

export interface HeadState {
  center: Vec2;
  /** approximate head width in px */
  width: number;
  /** roll angle in radians (0 = upright) */
  roll: number;
  /** point on top of the head, where a tiara sits */
  crown: Vec2;
  nose: Vec2;
  shoulderY: number | null;
  wrists: { left: Vec2 | null; right: Vec2 | null };
  /** person bounding box in mirrored video px */
  body: { x: number; y: number; w: number; h: number } | null;
  confidence: number;
  lastSeen: number;
}

export interface FrameInfo {
  width: number;
  height: number;
}

export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

export const FINGER_TIPS = [4, 8, 12, 16, 20] as const;

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
