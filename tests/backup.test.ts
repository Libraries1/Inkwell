import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import { buildExport, planImport } from '../src/lib/backup';
import { parseDeckFile, SettingsSchema, type DeckFile, type ReviewLine } from '../src/lib/schema';

const deck = (parseDeckFile(sample) as { ok: true; value: DeckFile }).value;
const line: ReviewLine = { id: 'r_1', cardId: 'n_clamber:cloze', ts: '2026-12-13T03:12:44Z', rating: 3, ms: 5400, example: 2, mode: 'srs', device: 'phone-a', app: '0.1.0' };
const settings = SettingsSchema.parse({ deviceId: 'phone-a' });

describe('export and import', () => {
  it('round-trips a full backup and skips known reviews', () => {
    const text = JSON.stringify(buildExport([deck], [line], settings));
    const fresh = planImport(text, new Set());
    expect(fresh.decks).toHaveLength(1);
    expect(fresh.lines).toHaveLength(1);
    expect(fresh.settings?.deviceId).toBe('phone-a');
    expect(planImport(text, new Set(['r_1'])).lines).toHaveLength(0);
  });

  it('imports a single deck file', () => {
    const p = planImport(JSON.stringify(sample), new Set());
    expect(p.decks[0]?.deck.id).toBe('sample');
  });

  it('imports a JSON Lines review log', () => {
    const text = [JSON.stringify(line), JSON.stringify({ ...line, id: 'r_2' }), '{"type":"undo","target":"r_2"}'].join('\n');
    const p = planImport(text, new Set());
    expect(p.lines).toHaveLength(3);
  });

  it('reports an invalid deck by name', () => {
    expect(() => planImport(JSON.stringify({ ...sample, schema: 9 }), new Set())).toThrow(/sample: schema/);
  });
});
