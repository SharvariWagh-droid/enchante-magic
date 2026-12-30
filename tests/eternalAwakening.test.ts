import { describe, expect, it } from 'vitest';
import LINES from '../src/audio/guardian-lines.json';
import MANIFEST from '../public/voice/guardians/manifest.json';
import { CENTRE_FROM, ENDING, FINALE, POWER_AFTER } from '../src/world/kingdoms/finale/finaleTimeline';
import { KINGDOMS_3D } from '../src/world/worldHost';
import { ATMOSPHERES } from '../src/gl/atmosphere';
import { COMMAND_SCHEMA, parseCommand } from '../src/show/commands';
import { classicFinaleFrom } from '../src/show/tricks/FinaleTrick';
import { MAGIC_LINES } from '../src/show/fairy/personality';
import { clearOfFace } from '../src/show/finale/EternalAwakening';

const GUARDIANS = ['kaelum', 'nivara', 'aurelia', 'nerathys', 'pyrathos'] as const;

describe('the Eternal Awakening', () => {
  it('brings the guardians one after another, unites them, then the bow, then the title', () => {
    const order = [...GUARDIANS.map((g) => FINALE[g]), FINALE.unite, FINALE.farewell, FINALE.logo, FINALE.end];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
    // every guardian has shown its power before they all unite
    for (const g of GUARDIANS) expect(FINALE[g] + POWER_AFTER[g]).toBeLessThan(FINALE.unite);
  });

  it('gives every guardian a recorded finale line', () => {
    const manifest = MANIFEST as Record<string, number>;
    for (const g of GUARDIANS) {
      expect(LINES[g].lines.finale, g).toBeTruthy();
      expect(manifest[`${g}-finale`], g).toBeGreaterThan(500);
    }
  });

  it('is a 3D realm with its own atmosphere, a command, and Pip lines', () => {
    expect(KINGDOMS_3D.has('finale')).toBe(true);
    expect(ATMOSPHERES.finale).toBeTruthy();
    expect(COMMAND_SCHEMA['finale-start']).toEqual({});
    expect(parseCommand({ type: 'finale-start' })).toEqual({ type: 'finale-start' });
    expect(MAGIC_LINES['finale:gather'].length).toBeGreaterThan(0);
    expect(MAGIC_LINES['finale:bow'].length).toBeGreaterThan(0);
  });

  it('keeps the classic finale behind ?classicfinale', () => {
    expect(classicFinaleFrom('?classicfinale')).toBe(true);
    expect(classicFinaleFrom('?debug')).toBe(false);
  });

  it('keeps the flying guardians off the face, without jumps', () => {
    const face = { x0: 560, x1: 850, y0: 250, y1: 520 };
    const halfW = 200;
    const down = 120;
    let last: number | null = null;
    for (let x = 0; x <= 1400; x += 2) {
      const p = clearOfFace(face, { x, y: 300 }, halfW, down, 0.8);
      expect(p.x).toBe(x);
      // anything whose wings reach over the face column stays above the head
      const reach = Math.abs(x - 705) - halfW;
      if (reach < (face.x1 - face.x0) / 2 - halfW * 0.15) expect(p.y + down).toBeLessThanOrEqual(face.y0 + 1e-6);
      // far to the side it is left alone
      if (Math.abs(x - 705) > 145 + halfW * 1.65) expect(p.y).toBe(300);
      // and it moves smoothly (2 px across: never more than a few px up or down)
      if (last !== null) expect(Math.abs(p.y - last)).toBeLessThan(4);
      last = p.y;
    }
    // already above the head: unchanged
    expect(clearOfFace(face, { x: 705, y: 100 }, halfW, down).y).toBe(100);
    // hovering just beside the head (the narrow band): clear of the face, left where it is
    expect(clearOfFace(face, { x: 850 + halfW * 1.2, y: 300 }, halfW, down).y).toBe(300);
  });

  it('begins cleanly: you slide to the middle only once the realm covers the room', () => {
    expect(CENTRE_FROM).toBeGreaterThan(FINALE.realmIn * 0.8);
    expect(CENTRE_FROM).toBeLessThan(FINALE.realmIn);
  });

  it('ends cleanly: the title is gone before you slide back, and you are back before the room returns', () => {
    expect(ENDING.titleGone).toBeGreaterThanOrEqual(ENDING.slideBack);
    expect(ENDING.slideBack).toBeGreaterThan(ENDING.realmOut);
    // the guardians bow under the title for a while before it goes
    expect(FINALE.end - ENDING.titleGone - 0.6 - FINALE.logo).toBeGreaterThan(1.5);
  });

  it('leaves the title a clear sky: the flyers have left before it appears, and it stays a while', () => {
    // the phoenix starts leaving 0.4 s after the farewell; the title comes after that
    expect(FINALE.logo).toBeGreaterThan(FINALE.farewell + 0.4);
    expect(FINALE.end - FINALE.logo).toBeGreaterThanOrEqual(4);
  });
});
