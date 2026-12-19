import { dist3, type Vec2, type Vec3 } from '../core/math';
import { LM, type HandFeatures, type HandShape } from '../vision/types';

const FINGERS: [number, number, number, number][] = [
  [LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP],
  [LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP],
  [LM.RING_MCP, LM.RING_PIP, LM.RING_DIP, LM.RING_TIP],
  [LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_DIP, LM.PINKY_TIP],
];

function dir(a: Vec3, b: Vec3): Vec3 {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const z = b.z - a.z;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

export function palmSize(lm: Vec3[]): number {
  // wrist → middle knuckle; stays stable whatever the fingers do
  return Math.max(dist3(lm[LM.WRIST], lm[LM.MIDDLE_MCP]), 1e-3);
}

export function palmCenter(lm: Vec3[]): Vec2 {
  const ids = [LM.WRIST, LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP];
  let x = 0;
  let y = 0;
  for (const i of ids) {
    x += lm[i].x;
    y += lm[i].y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

function fingerExtended(lm: Vec3[], [mcp, pip, dip, tip]: [number, number, number, number]) {
  const w = lm[LM.WRIST];
  // The tip must be clearly further from the wrist than the middle joint,
  // and the finger must be reasonably straight.
  const farther = dist3(w, lm[tip]) > dist3(w, lm[pip]) * 1.12;
  const straight = dot(dir(lm[mcp], lm[pip]), dir(lm[pip], lm[tip])) > 0.55;
  const straight2 = dot(dir(lm[pip], lm[dip]), dir(lm[dip], lm[tip])) > 0.4;
  return farther && straight && straight2;
}

function thumbExtended(lm: Vec3[], size: number) {
  const straight = dot(dir(lm[LM.THUMB_MCP], lm[LM.THUMB_IP]), dir(lm[LM.THUMB_IP], lm[LM.THUMB_TIP])) > 0.6;
  const away = dist3(lm[LM.THUMB_TIP], lm[LM.PINKY_MCP]) > dist3(lm[LM.THUMB_IP], lm[LM.PINKY_MCP]) * 1.05;
  const fromIndex = dist3(lm[LM.THUMB_TIP], lm[LM.INDEX_MCP]) > size * 0.55;
  // a thumb folded across the palm (counting "four") rests near the middle knuckle
  const fromMiddle = dist3(lm[LM.THUMB_TIP], lm[LM.MIDDLE_MCP]) > size * 0.6;
  return straight && away && fromIndex && fromMiddle;
}

/** Thresholds are ratios of palm size, so they work at any distance from the camera. */
export const SHAPE_THRESHOLDS = {
  pinchEnter: 0.3,
  spreadRatio: 1.45,
  fistCurl: 1.05,
};

export function computeFeatures(lm: Vec3[]): HandFeatures {
  const size = palmSize(lm);
  const pc = palmCenter(lm);
  const pc3: Vec3 = { x: pc.x, y: pc.y, z: (lm[LM.WRIST].z + lm[LM.MIDDLE_MCP].z) / 2 };
  const ext: [boolean, boolean, boolean, boolean, boolean] = [
    thumbExtended(lm, size),
    fingerExtended(lm, FINGERS[0]),
    fingerExtended(lm, FINGERS[1]),
    fingerExtended(lm, FINGERS[2]),
    fingerExtended(lm, FINGERS[3]),
  ];
  const fingerCount = ext.filter(Boolean).length;
  const pinchRatio = dist3(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / size;
  const thumbMiddleRatio = dist3(lm[LM.THUMB_TIP], lm[LM.MIDDLE_TIP]) / size;
  const spreadRatio = dist3(lm[LM.INDEX_TIP], lm[LM.PINKY_TIP]) / size;
  const curlRatio =
    [LM.INDEX_TIP, LM.MIDDLE_TIP, LM.RING_TIP, LM.PINKY_TIP].reduce((s, i) => s + dist3(lm[i], pc3), 0) / 4 / size;

  const four = ext[1] && ext[2] && ext[3] && ext[4];
  const nonThumb = (ext[1] ? 1 : 0) + (ext[2] ? 1 : 0) + (ext[3] ? 1 : 0) + (ext[4] ? 1 : 0);

  let shape: HandShape = 'other';
  // In a fist the thumb also rests near the index finger, so a pinch also
  // needs the index tip held away from the wrist (thumb + index "OK" ring).
  const indexReach = dist3(lm[LM.INDEX_TIP], lm[LM.WRIST]) / size;
  if (pinchRatio < SHAPE_THRESHOLDS.pinchEnter && indexReach > 1.15) {
    shape = 'pinch';
  } else if (four && spreadRatio > SHAPE_THRESHOLDS.spreadRatio) {
    shape = 'spread';
  } else if (four || (nonThumb >= 3 && ext[0] && curlRatio > 1.4)) {
    shape = 'open';
  } else if (nonThumb === 0 && curlRatio < SHAPE_THRESHOLDS.fistCurl) {
    shape = 'fist';
  } else if (ext[1] && !ext[2] && !ext[3] && !ext[4]) {
    shape = 'point';
  } else if (ext[1] && ext[2] && !ext[3] && !ext[4]) {
    shape = 'peace';
  }

  return {
    indexReach,
    extended: ext,
    fingerCount,
    pinchRatio,
    thumbMiddleRatio,
    spreadRatio,
    curlRatio,
    shape,
  };
}

export const isOpenish = (shape: HandShape) => shape === 'open' || shape === 'spread';
