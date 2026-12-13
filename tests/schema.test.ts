import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import sampleV1 from './fixtures/sample-deck-schema1.json';
import { NOTE_TYPES, parseDeckFile } from '../src/lib/schema';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('deck schema', () => {
  it('accepts the sample deck with 20 notes covering every note type', () => {
    const r = parseDeckFile(sample);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.notes).toHaveLength(20);
    expect(new Set(r.value.notes.map((n) => n.type))).toEqual(new Set(NOTE_TYPES.filter((t) => t !== 'vocab_nuance')));
  });

  it('refuses an unknown schema version and says which field failed', () => {
    const bad = clone(sample);
    bad.schema = 3;
    const r = parseDeckFile(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/schema: unsupported schema version 3/);
  });

  it('rejects examples without a cloze and duplicate ids', () => {
    const bad = clone(sample);
    bad.notes[0]!.examples[0] = { id: 'ex1', text: 'No cloze here.', via: 'crafted' };
    bad.notes[1]!.id = bad.notes[0]!.id;
    const r = parseDeckFile(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toMatch(/notes\.0\.examples\.0/);
    }
  });

  it('accepts unknown note types so they can use the plain layout', () => {
    const d = clone(sample);
    d.notes = [{ ...d.notes[0]!, id: 'n_custom', type: 'future_type', examples: [] }];
    expect(parseDeckFile(d).ok).toBe(true);
  });

  it('still reads schema 1: vocab_nuance becomes nuance, string examples get ids ex1, ex2…', () => {
    const r = parseDeckFile(sampleV1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const n = r.value.notes[0]!;
    expect(n.type).toBe('nuance');
    expect(n.examples.map((e) => e.id)).toEqual(['ex1', 'ex2', 'ex3', 'ex4']);
    expect(n.examples[0]!.text).toMatch(/clambered/);
  });

  it('parses its own output again unchanged, as stored decks are re-checked on load', () => {
    for (const src of [sample, sampleV1]) {
      const a = parseDeckFile(src);
      if (!a.ok) throw new Error(a.error);
      const b = parseDeckFile(clone(a.value));
      expect(b.ok && b.value).toEqual(a.value);
    }
  });

  it('accepts nested deck ids and _deck.json files without notes, only in schema 2', () => {
    const info = { schema: 2, deck: { id: 'vocabulary', name: 'Vocabulary', priority: 1, art: 'vocabulary' } };
    const r = parseDeckFile(info);
    expect(r.ok && r.value.notes).toEqual([]);
    const sub = clone(sample);
    sub.deck.id = 'vocabulary/verbs';
    expect(parseDeckFile(sub).ok).toBe(true);
    expect(parseDeckFile({ ...sub, schema: 1 }).ok).toBe(false);
    expect(parseDeckFile({ ...info, deck: { ...info.deck, id: 'a/b/c' } }).ok).toBe(false);
  });

  it('rejects duplicate example ids in a note', () => {
    const bad = clone(sample);
    bad.notes[0]!.examples[1]!.id = 'ex1';
    const r = parseDeckFile(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/duplicate example id ex1/);
  });
});
