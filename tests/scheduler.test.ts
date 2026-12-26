import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import type { CardDef } from '../src/lib/cards';
import { buildQueue, dayStart, effectiveReviews, formatInterval, makeScheduler, nextCard, previewIntervals, replay } from '../src/lib/scheduler';
import type { LogLine, ReviewLine } from '../src/lib/schema';

let seq = 0;
function rev(cardId: string, ts: string, rating: number, mode: 'srs' | 'cram' = 'srs'): ReviewLine {
  seq++;
  return { id: `r_${String(seq).padStart(4, '0')}`, cardId, ts, rating, ms: 3000, example: 0, mode, device: 'test', app: 'test' };
}

function card(id: string, order: number): CardDef {
  return { id, noteId: id.split(':')[0]!, deckId: 'd', template: 'cloze', n: 1, exampleIdx: [0], order };
}

const f = makeScheduler(0.9);

describe('replay', () => {
  it('derives state from the log', () => {
    const log = [rev('a:cloze', '2026-12-01T10:00:00Z', 3), rev('a:cloze', '2026-12-01T10:10:00Z', 3)];
    const st = replay(log, f).get('a:cloze')!;
    expect(st.card.reps).toBe(2);
    expect(st.shown).toBe(2);
    expect(st.startedAt).toBe('2026-12-01T10:00:00Z');
  });

  it('is independent of log order and drops duplicates', () => {
    const a = rev('a:cloze', '2026-12-01T10:00:00Z', 3);
    const b = rev('a:cloze', '2026-12-02T10:00:00Z', 1);
    const one = replay([a, b], f).get('a:cloze')!.card;
    const two = replay([b, a, a], f).get('a:cloze')!.card;
    expect(two).toEqual(one);
  });

  it('ignores cram reviews for scheduling but counts them for example rotation', () => {
    const log = [rev('a:cloze', '2026-12-01T10:00:00Z', 3), rev('a:cloze', '2026-12-01T11:00:00Z', 1, 'cram')];
    const st = replay(log, f).get('a:cloze')!;
    expect(st.card.reps).toBe(1);
    expect(st.shown).toBe(2);
  });

  it('applies undo markers', () => {
    const a = rev('a:cloze', '2026-12-01T10:00:00Z', 3);
    const b = rev('a:cloze', '2026-12-01T10:10:00Z', 1);
    const log: LogLine[] = [a, b, { type: 'undo', target: b.id }];
    expect(effectiveReviews(log).map((r) => r.id)).toEqual([a.id]);
    expect(replay(log, f).get('a:cloze')!.card.lapses).toBe(0);
  });
});

describe('daily limits', () => {
  const now = new Date(2026, 11, 13, 20, 0, 0);
  const cards = Array.from({ length: 10 }, (_, i) => card(`n_${i}:cloze`, i));

  it('starts the day at the reset hour', () => {
    expect(dayStart(new Date(2026, 11, 13, 3, 0), 4)).toEqual(new Date(2026, 11, 12, 4, 0));
    expect(dayStart(new Date(2026, 11, 13, 5, 0), 4)).toEqual(new Date(2026, 11, 13, 4, 0));
  });

  it('limits new cards and counts those introduced today', () => {
    const q0 = buildQueue(cards, new Map(), [], { newPerDay: 6, reviewsPerDay: 200 }, { now, resetHour: 4 });
    expect(q0.counts.new).toBe(6);
    expect(q0.new.map((c) => c.order)).toEqual([0, 1, 2, 3, 4, 5]);

    const today = [rev('n_0:cloze', new Date(2026, 11, 13, 19, 0).toISOString(), 3), rev('n_1:cloze', new Date(2026, 11, 13, 19, 1).toISOString(), 1)];
    const states = replay(today, f);
    const q1 = buildQueue(cards, states, today, { newPerDay: 6, reviewsPerDay: 200 }, { now, resetHour: 4 });
    expect(q1.counts.new).toBe(4);
    expect(q1.counts.learning).toBe(2);
  });

  it('limits reviews', () => {
    // Introduce all cards long ago so they are due reviews today.
    const old = cards.map((c, i) => rev(c.id, new Date(2026, 10, 1, 10, i).toISOString(), 4));
    const states = replay(old, f);
    for (const st of states.values()) expect(st.card.state).toBe(State.Review);
    const later = new Date(2027, 5, 1, 12, 0);
    const q = buildQueue(cards, states, [], { newPerDay: 6, reviewsPerDay: 3 }, { now: later, resetHour: 4 });
    expect(q.counts.review).toBe(3);
    expect(q.counts.new).toBe(0);
  });

  it('shows due learning cards first and avoids repeating the last card', () => {
    const today = [rev('n_0:cloze', new Date(2026, 11, 13, 19, 0).toISOString(), 1)];
    const states = replay(today, f);
    const q = buildQueue(cards, states, today, { newPerDay: 6, reviewsPerDay: 200 }, { now: new Date(2026, 11, 13, 19, 1), resetHour: 4 });
    expect(nextCard(q, undefined, () => 0)?.id).toBe('n_0:cloze');
    expect(nextCard(q, 'n_0:cloze', () => 0)?.id).toBe('n_1:cloze');
  });
});

describe('intervals', () => {
  it('previews an interval for each grade', () => {
    const p = previewIntervals(f, undefined, new Date('2026-12-13T10:00:00Z'));
    expect(p[1]).toMatch(/m$/);
    expect(Object.keys(p)).toHaveLength(4);
  });

  it('formats intervals', () => {
    expect(formatInterval(10 * 60000)).toBe('10m');
    expect(formatInterval(3 * 86400000)).toBe('3d');
    expect(formatInterval(400 * 86400000)).toBe('1.1y');
  });
});
