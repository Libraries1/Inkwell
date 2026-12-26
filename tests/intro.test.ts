import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import type { StoredDeck, StoredLog } from '../src/lib/db';
import { nextCard } from '../src/lib/scheduler';
import { parseDeckFile, ReviewLineSchema, SettingsSchema } from '../src/lib/schema';
import { derive, mergeQueues, type Snapshot } from '../src/lib/store';

const p = parseDeckFile(sample);
if (!p.ok) throw new Error(p.error);
const deck = { id: 'sample', file: p.value, source: 'sample', hash: '', loadedAt: '' } as StoredDeck;
const snap = (log: StoredLog[], newPerDay = 15): Snapshot => ({
  decks: [deck], log, settings: SettingsSchema.parse({ deviceId: 't', newPerDay, typedNewPerDay: 0 }), problems: [],
});
let n = 0;
const line = (cardId: string, ts: Date, mode: 'srs' | 'intro', rating: number): StoredLog =>
  ({ id: `r_${++n}`, cardId, ts: ts.toISOString(), rating, ms: 1, example: 0, mode, device: 't', app: 't', synced: 1 }) as StoredLog;
const at = (sec: number, day = 13) => new Date(2026, 11, day, 10, 0, sec);
const queue = (log: StoredLog[], now: Date, limit?: number) => mergeQueues(derive(snap(log, limit), now).decks);

describe('first look', () => {
  const id = 'n_clamber:cloze';
  const intro = line(id, at(0), 'intro', 0);

  it('uses up a new card for the day, and leaves the card ungraded', () => {
    expect(queue([], at(0), 1).new).toHaveLength(1);
    const q = queue([intro], at(5), 1);
    expect(q.new).toHaveLength(0);
    expect(q.counts).toEqual({ new: 0, learning: 1, review: 0 });
    expect(derive(snap([intro]), at(5)).states.get(id)!.card.reps).toBe(0);
  });

  it('lets other cards go first, then asks the card after a minute', () => {
    const soon = queue([intro], at(5));
    expect(soon.soon.map((x) => x.card.id)).toEqual([id]);
    expect(nextCard(soon, id)!.id).not.toBe(id);
    expect(nextCard(queue([intro], at(61)))!.id).toBe(id);
  });

  it('presents at most four cards before asking the oldest of them, however fast they go by', () => {
    const log: StoredLog[] = [];
    const modes: string[] = [];
    let last: string | undefined;
    for (let i = 0; i < 6; i++) {
      const d = derive(snap(log), at(i * 2));
      const c = nextCard(mergeQueues(d.decks), last)!;
      const seen = d.states.get(c.id)?.startedAt;
      modes.push(seen ? 'ask' : 'look');
      log.push(line(c.id, at(i * 2), seen ? 'srs' : 'intro', seen ? 4 : 0));
      if (i === 4) expect(c.id).toBe((log[0] as { cardId: string }).cardId);
      last = c.id;
    }
    expect(modes).toEqual(['look', 'look', 'look', 'look', 'ask', 'look']);
  });

  it('asks it sooner when nothing else is left, and still asks it the next day', () => {
    expect(nextCard(queue([intro], at(5), 1), id)!.id).toBe(id);
    expect(queue([intro], at(0, 14), 0).learning.map((c) => c.id)).toEqual([id]);
  });

  it('starts FSRS at the first real answer, exactly as if the look had not happened', () => {
    const answer = line(id, at(90), 'srs', 3);
    const seen = derive(snap([intro, answer]), at(95)).states.get(id)!;
    const plain = derive(snap([answer]), at(95)).states.get(id)!;
    expect({ ...seen.card }).toEqual({ ...plain.card });
  });

  it('only first-look lines may go without a grade', () => {
    const { synced: _s, ...raw } = intro;
    expect(ReviewLineSchema.safeParse(raw).success).toBe(true);
    expect(ReviewLineSchema.safeParse({ ...raw, mode: 'srs' }).success).toBe(false);
    expect(ReviewLineSchema.safeParse({ ...raw, rating: 3 }).success).toBe(false);
  });
});
