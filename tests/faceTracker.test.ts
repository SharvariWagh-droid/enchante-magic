import { describe, expect, it } from 'vitest';
import { FACE, FaceTracker } from '../src/vision/FaceTracker';
import type { FaceFrame } from '../src/vision/VisionEngine';
import { ScriptedPersonality } from '../src/show/fairy/personality';
import { FILTERS } from '../src/show/ghost/faceFilters';

const frame = { width: 1000, height: 1000 };

/** a symmetric, front-facing synthetic face (normalised, un-mirrored), nose shifted by `noseDx` */
function face(noseDx = 0): FaceFrame {
  const lm = new Float32Array(478 * 3).fill(0.5);
  const set = (i: number, x: number, y: number) => {
    lm[i * 3] = x;
    lm[i * 3 + 1] = y;
  };
  // eyes: set A on the image left, set B on the image right
  set(FACE.EYE_A_OUT, 0.36, 0.45);
  set(FACE.EYE_A_IN, 0.46, 0.45);
  set(FACE.IRIS_A, 0.41, 0.45);
  set(FACE.EYE_A_TOP, 0.41, 0.435);
  set(FACE.EYE_A_BOTTOM, 0.41, 0.465);
  set(FACE.EYE_B_IN, 0.54, 0.45);
  set(FACE.EYE_B_OUT, 0.64, 0.45);
  set(FACE.IRIS_B, 0.59, 0.45);
  set(FACE.EYE_B_TOP, 0.59, 0.435);
  set(FACE.EYE_B_BOTTOM, 0.59, 0.465);
  set(FACE.EDGE_A, 0.3, 0.5);
  set(FACE.EDGE_B, 0.7, 0.5);
  set(FACE.NOSE_TIP, 0.5 + noseDx, 0.52);
  set(FACE.FOREHEAD, 0.5, 0.3);
  set(FACE.CHIN, 0.5, 0.75);
  set(FACE.MOUTH_A, 0.44, 0.62);
  set(FACE.MOUTH_B, 0.56, 0.62);
  set(FACE.LIP_TOP, 0.5, 0.615);
  set(FACE.LIP_BOTTOM, 0.5, 0.625);
  return { lm, blend: { eyeBlinkLeft: 0, eyeBlinkRight: 0, jawOpen: 0, mouthSmileLeft: 0.8, mouthSmileRight: 0.8, browInnerUp: 0, mouthPucker: 0 } };
}

describe('face tracker', () => {
  it('mirrors landmarks and derives a level, front-facing face', () => {
    const t = new FaceTracker();
    t.ingest(face(), 'ready', frame, 0);
    t.tick(1 / 60, 0);
    const f = t.info!;
    expect(f).not.toBeNull();
    // set B (image right) lands on the screen's left after mirroring
    expect(f.eyeL.c.x).toBeCloseTo((1 - 0.59) * 1000, 0);
    expect(f.eyeR.c.x).toBeCloseTo((1 - 0.41) * 1000, 0);
    expect(f.eyeDist).toBeCloseTo(180, 0);
    expect(Math.abs(f.roll)).toBeLessThan(1e-6);
    expect(Math.abs(f.yaw)).toBeLessThan(0.05);
    expect(f.up.y).toBeCloseTo(-1, 5);
    expect(f.smile).toBeGreaterThan(0.9);
    expect(f.mouthOpen).toBeLessThan(0.3);
  });

  it('sees a head turned to the side', () => {
    const t = new FaceTracker();
    t.ingest(face(0.14), 'ready', frame, 0);
    t.tick(1 / 60, 0);
    expect(Math.abs(t.info!.yaw)).toBeGreaterThan(0.62);
  });

  it('eases toward new results instead of jumping, and forgets a lost face', () => {
    const t = new FaceTracker();
    t.ingest(face(), 'ready', frame, 0);
    t.tick(1 / 60, 0);
    const moved = face();
    for (let i = 0; i < moved.lm.length; i += 3) moved.lm[i] -= 0.05; // the face moves 50 px (mirrored: +50)
    t.ingest(moved, 'ready', frame, 30);
    t.tick(1 / 60, 30);
    const x1 = t.info!.nose.x;
    expect(x1).toBeGreaterThan(500);
    expect(x1).toBeLessThan(550);
    for (let i = 0; i < 30; i++) t.tick(1 / 60, 30 + i * 16);
    expect(t.info!.nose.x).toBeCloseTo(550, 0);
    // lost: present flips at once; the drawing stays a short grace after the last sighting
    t.ingest(moved, 'ready', frame, 550);
    t.ingest(null, 'ready', frame, 600);
    expect(t.present).toBe(false);
    expect(t.goneSince).toBe(600);
    t.tick(1 / 60, 700);
    expect(t.info).not.toBeNull();
    t.tick(1 / 60, 1200);
    expect(t.info).toBeNull();
  });
});

describe('ghost spell lines', () => {
  it('tells the story in order, even in Quiet Guide mode, but keeps filter chatter for Mischief', () => {
    const p = new ScriptedPersonality(() => 0);
    const say = (beat: 'psst' | 'behind' | 'turn' | 'reveal' | 'filter', mode: 'mischief' | 'guide') =>
      p.respond({ kind: 'ghost', beat, filter: 'Cat Ears' }, { mode, time: 0 })?.text ?? null;
    expect(say('psst', 'guide')).toBe('Psst! Hey, magician…');
    expect(say('behind', 'guide')).toBe('Don’t panic, but I think something is behind you.');
    expect(say('turn', 'guide')).toBe('Turn around for a second. Go on!');
    expect(say('reveal', 'guide')).toMatch(/BOO|SURPRISE/);
    expect(say('filter', 'guide')).toBeNull();
    expect(say('filter', 'mischief')).toMatch(/Cat Ears/);
  });

  it('offers exactly ten face filters', () => {
    expect(FILTERS).toHaveLength(10);
    expect(new Set(FILTERS.map((f) => f.id)).size).toBe(10);
  });
});
