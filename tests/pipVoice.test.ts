import { describe, expect, it } from 'vitest';
import { speakable } from '../src/audio/PipVoice';

describe('Pip voice text', () => {
  it('drops stage directions and emoji, keeps the words', () => {
    expect(speakable('Hellooo? Is this glass? *tap tap*')).toBe('Hellooo? Is this glass?');
    expect(speakable('✿ PINK LILY 🌸 yay!')).toBe('PINK LILY yay!');
  });
  it('turns an ellipsis into a pause', () => {
    expect(speakable('Oh no…')).toBe('Oh no...');
  });
});
