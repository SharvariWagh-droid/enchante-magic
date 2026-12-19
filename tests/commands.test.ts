import { describe, expect, it } from 'vitest';
import { COMMAND_SCHEMA, parseCommand } from '../src/show/commands';
import { SPECIES } from '../src/effects/flowers/species';

describe('command API validation (for a future assistant)', () => {
  it('accepts every well-formed command', () => {
    expect(parseCommand({ type: 'select-spell', spell: 'ritual' })).toEqual({ type: 'select-spell', spell: 'ritual' });
    expect(parseCommand({ type: 'transform-flower' })).toEqual({ type: 'transform-flower' });
    expect(parseCommand({ type: 'transform-flower', species: 'lotus' })).toEqual({ type: 'transform-flower', species: 'lotus' });
    expect(parseCommand('{"type":"pause","paused":true}')).toEqual({ type: 'pause', paused: true });
    expect(parseCommand({ type: 'vanish' })).toEqual({ type: 'vanish' });
  });
  it('refuses anything outside the vocabulary', () => {
    for (const bad of [
      null,
      42,
      'not json',
      [],
      { type: 'delete-everything' },
      { type: 'toString' },
      { type: 'select-spell' },
      { type: 'select-spell', spell: 'stardust' },
      { type: 'set-quality', quality: 'ultra' },
      { type: 'pause', paused: 'yes' },
      { type: 'crown', extra: 1 },
      { type: 'transform-flower', species: 'cactus' },
    ]) {
      expect(typeof parseCommand(bad), JSON.stringify(bad)).toBe('string');
    }
  });
  it('lists exactly the flower species the renderer knows', () => {
    expect([...COMMAND_SCHEMA['transform-flower'].species]).toEqual(SPECIES.map((s) => s.id));
  });
  it('accepts Pip\'s pranks, with or without a name', () => {
    expect(parseCommand({ type: 'pip-prank' })).toEqual({ type: 'pip-prank' });
    expect(parseCommand({ type: 'pip-prank', prank: 'fizzle' })).toEqual({ type: 'pip-prank', prank: 'fizzle' });
    expect(typeof parseCommand({ type: 'pip-prank', prank: 'scary' })).toBe('string');
    expect(parseCommand({ type: 'show-start' })).toEqual({ type: 'show-start' });
    expect(parseCommand({ type: 'show-next' })).toEqual({ type: 'show-next' });
  });
});
