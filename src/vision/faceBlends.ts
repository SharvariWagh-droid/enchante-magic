/**
 * Blendshapes the face filters react to (a small subset of MediaPipe's 52).
 * Kept apart from VisionEngine so the main bundle can use them without
 * pulling in MediaPipe (which runs in the vision worker).
 */
export const FACE_BLENDS = ['eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'browInnerUp', 'mouthPucker'] as const;
export type FaceBlend = (typeof FACE_BLENDS)[number];
