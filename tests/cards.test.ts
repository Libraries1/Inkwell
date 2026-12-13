import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import { cardsForDeck, pickExample } from '../src/lib/cards';
import { parseDeckFile, type DeckFile } from '../src/lib/schema';

const deck = (() => {
  const r = parseDeckFile(sample);
  if (!r.ok) throw new Error(r.error);
  return r.value as DeckFile;
})();

describe('cards from notes', () => {
  const cards = cardsForDeck(deck);

  it('uses <noteId>:<template> ids', () => {
    expect(cards.map((c) => c.id)).toContain('n_clamber:cloze');
    expect(cards.map((c) => c.id)).toContain('n_tense_door:rewrite');
  });

  it('makes one card per cloze number', () => {
    const lest = cards.filter((c) => c.noteId === 'n_lest').map((c) => c.id);
    expect(lest).toEqual(['n_lest:cloze', 'n_lest:cloze2']);
  });

  it('skips suspended notes', () => {
    const d = structuredClone(deck);
    d.notes[0]!.suspended = true;
    expect(cardsForDeck(d).some((c) => c.noteId === d.notes[0]!.id)).toBe(false);
  });

  it('rotates examples on each review', () => {
    const c = cards.find((x) => x.id === 'n_clamber:cloze')!;
    expect([0, 1, 2, 3, 4].map((k) => pickExample(c, k))).toEqual([0, 1, 2, 3, 0]);
  });
});
