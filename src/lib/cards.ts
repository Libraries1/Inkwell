import { clozeNumbers } from './cloze';
import type { DeckFile, Note } from './schema';
import { NOTE_TYPES } from './schema';

export type Template = 'cloze' | 'rewrite' | 'basic';

export interface CardDef {
  /** `<noteId>:<template>`; extra cloze numbers add the number, e.g. `n_x:cloze2`. */
  id: string;
  noteId: string;
  deckId: string;
  template: Template;
  /** Cloze number for cloze cards. */
  n: number;
  /** Indexes into note.examples that this card can show. */
  exampleIdx: number[];
  /** Position in the deck, for "deck order" of new cards. */
  order: number;
}

export function cardsForNote(note: Note, deckId: string, startOrder = 0): CardDef[] {
  const base = { noteId: note.id, deckId };
  if (note.type === 'rewrite') {
    return [{ ...base, id: `${note.id}:rewrite`, template: 'rewrite', n: 0, exampleIdx: [], order: startOrder }];
  }
  if (!(NOTE_TYPES as readonly string[]).includes(note.type)) {
    return [{ ...base, id: `${note.id}:basic`, template: 'basic', n: 0, exampleIdx: note.examples.map((_, i) => i), order: startOrder }];
  }
  const byN = new Map<number, number[]>();
  note.examples.forEach((ex, i) => {
    for (const n of clozeNumbers(ex.text)) {
      const list = byN.get(n) ?? [];
      list.push(i);
      byN.set(n, list);
    }
  });
  return [...byN.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, idx], k) => ({
      ...base,
      id: n === 1 ? `${note.id}:cloze` : `${note.id}:cloze${n}`,
      template: 'cloze' as const,
      n,
      exampleIdx: idx,
      order: startOrder + k,
    }));
}

export function cardsForDeck(file: DeckFile): CardDef[] {
  const out: CardDef[] = [];
  for (const note of file.notes) {
    if (note.suspended) continue;
    out.push(...cardsForNote(note, file.deck.id, out.length));
  }
  return out;
}

/**
 * Rotating examples: the k-th review of a card shows the k-th example (mod count),
 * so each review recalls the item in a new context. Returns an index into note.examples.
 */
export function pickExample(card: CardDef, priorReviews: number): number {
  if (card.exampleIdx.length === 0) return 0;
  return card.exampleIdx[priorReviews % card.exampleIdx.length] ?? 0;
}

/** Text of example `i` of a note ('' when missing). */
export function exampleText(note: Note, i: number): string {
  return note.examples[i]?.text ?? '';
}

/** Card templates answered by typing, which have their own daily budget. */
export function isTyped(card: CardDef): boolean {
  return card.template === 'rewrite';
}

/**
 * Card ids that moved (old id to new id). Deck files can add their own with `aliases`;
 * this table holds moves made by the app itself. Empty today: schema 2 kept every card id.
 */
export const APP_ALIASES: Record<string, string> = {};

/** Follow alias chains to the current id; a cycle stops at the last id before it repeats. */
export function resolveAlias(id: string, aliases: Record<string, string>): string {
  const seen = new Set<string>([id]);
  let cur = id;
  for (;;) {
    const next = aliases[cur];
    if (!next || seen.has(next)) return cur;
    seen.add(next);
    cur = next;
  }
}
