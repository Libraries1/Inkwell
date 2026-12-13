import { describe, expect, it } from 'vitest';
import { answersMatch, clozeAnswer, clozeNumbers, fillCloze, parseCloze } from '../src/lib/cloze';

describe('cloze', () => {
  it('parses answers and hints', () => {
    expect(parseCloze('He {{c1::flinched::moved back}} at once.')).toEqual([
      { kind: 'text', text: 'He ' },
      { kind: 'cloze', n: 1, answer: 'flinched', hint: 'moved back' },
      { kind: 'text', text: ' at once.' },
    ]);
  });

  it('fills every cloze for audio', () => {
    expect(fillCloze('Speak softly, {{c1::lest}} the guards {{c2::hear}} you.')).toBe('Speak softly, lest the guards hear you.');
  });

  it('lists cloze numbers and joins split answers', () => {
    const s = "Don't {{c1::brush}} me {{c1::off}}, {{c2::please}}.";
    expect(clozeNumbers(s)).toEqual([1, 2]);
    expect(clozeAnswer(s, 1)).toBe('brush … off');
  });

  it('compares typed answers forgivingly', () => {
    expect(answersMatch('  Clambered! ', 'clambered')).toBe(true);
    expect(answersMatch('at my wits end', "at my wits' end")).toBe(true);
    expect(answersMatch("at my wits’ end", "at my wits' end")).toBe(true);
    expect(answersMatch('climbed', 'clambered')).toBe(false);
    expect(answersMatch('', 'x')).toBe(false);
  });
});
