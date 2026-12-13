import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import { NOTE_TYPES, parseDeckFile } from '../src/lib/schema';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('deck schema', () => {
  it('accepts the sample deck with 20 notes covering every note type', () => {
    const r = parseDeckFile(sample);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.notes).toHaveLength(20);
    expect(new Set(r.value.notes.map((n) => n.type))).toEqual(new Set(NOTE_TYPES));
  });

  it('refuses an unknown schema version and says which field failed', () => {
    const bad = clone(sample);
    bad.schema = 2;
    const r = parseDeckFile(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/schema: unsupported schema version 2/);
  });

  it('rejects examples without a cloze and duplicate ids', () => {
    const bad = clone(sample);
    bad.notes[0]!.examples[0] = 'No cloze here.';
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
});
