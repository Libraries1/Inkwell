import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import type { StoredDeck, StoredLog } from '../src/lib/db';
import { allocate, applyAliases, buildTree, forecast, type Claim } from '../src/lib/library';
import { makeScheduler, nextCard, replay } from '../src/lib/scheduler';
import { parseDeckFile, SettingsSchema, type DeckFile, type ReviewLine } from '../src/lib/schema';
import { derive, mergeQueues, type Snapshot } from '../src/lib/store';
import sampleV1 from './fixtures/sample-deck-schema1.json';

const settings = (over: Record<string, unknown> = {}) => SettingsSchema.parse({ deviceId: 'test', ...over });

function file(data: unknown): DeckFile {
  const p = parseDeckFile(data);
  if (!p.ok) throw new Error(p.error);
  return p.value;
}

/** A deck file with `n` simple cloze notes; ids are prefixed so they are unique across decks. */
function deck(id: string, n: number, extra: { priority?: number; confusable?: Record<string, string[]>; typed?: number; cloze2?: boolean } = {}): DeckFile {
  const pre = id.replace(/[^a-z0-9]/g, '_');
  const notes: unknown[] = [];
  for (let i = 0; i < n; i++) {
    const nid = `n_${pre}_${i}`;
    notes.push({
      id: nid,
      type: 'nuance',
      fields: { headword: `w${i}`, ...(extra.confusable?.[nid] ? { confusable_with: extra.confusable[nid] } : {}) },
      examples: [{ id: 'a', text: extra.cloze2 ? `The {{c1::word}} and the {{c2::other}} met.` : `The {{c1::word}} ${i} sat there.`, via: 'crafted' }],
      created: '2026-12-01',
      updated: '2026-12-01',
    });
  }
  for (let i = 0; i < (extra.typed ?? 0); i++) {
    notes.push({ id: `n_${pre}_rw${i}`, type: 'rewrite', fields: { prompt: 'He walked.', models: ['He trudged.'] }, created: '2026-12-01', updated: '2026-12-01' });
  }
  return file({ schema: 2, deck: { id, name: id, ...(extra.priority ? { priority: extra.priority } : {}) }, notes });
}

const info = (id: string, priority: number) => file({ schema: 2, deck: { id, name: id, priority } });

const snap = (files: DeckFile[], log: StoredLog[] = [], over: Record<string, unknown> = {}): Snapshot => ({
  decks: files.map((f) => ({ id: f.deck.id, file: f, source: 'github', hash: '', loadedAt: '' }) as StoredDeck),
  log,
  settings: settings(over),
  problems: [],
});

let seq = 0;
const review = (cardId: string, ts: Date, rating = 3): StoredLog =>
  ({ id: `r_${(++seq).toString().padStart(6, '0')}`, cardId, ts: ts.toISOString(), rating, ms: 4000, example: 0, mode: 'srs', device: 'test', app: 't', synced: 1 }) as StoredLog;

/** Study everything offered today, answering Good, the way a session would: grade, re-derive, next card. */
function studyDay(files: DeckFile[], log: StoredLog[], now: Date, over: Record<string, unknown> = {}): string[] {
  const shown: string[] = [];
  let t = new Date(now);
  for (let guard = 0; guard < 2000; guard++) {
    const d = derive(snap(files, log, over), t);
    const c = nextCard(mergeQueues(d.decks), undefined, () => 0.5);
    if (!c) break;
    shown.push(c.id);
    log.push(review(c.id, t));
    t = new Date(t.getTime() + 30e3);
    // Learning steps come back after minutes: skip ahead when only those are left.
    const after = mergeQueues(derive(snap(files, log, over), t).decks);
    if (after.learning.length + after.review.length + after.new.length === 0 && after.laterToday.length > 0) {
      const next = after.laterToday[0]!.due;
      if (next.getDate() === now.getDate()) t = new Date(next.getTime() + 1000);
    }
  }
  return shown;
}

const LIBRARY: [string, number][] = [
  ['vocabulary', 1], ['traps', 1], ['usage', 2], ['collocations', 2], ['phrasal', 2],
  ['idioms', 3], ['grammar', 3], ['archaic', 3], ['punctuation', 4], ['rhetoric', 4],
];

describe('sharing out new cards', () => {
  const claim = (id: string, priority: 1 | 2 | 3 | 4, available = 100): Claim => ({ id, priority, available });

  it('gives 40/30/20/10% to the four levels, rounding by largest remainder', () => {
    const got = allocate(15, [claim('a', 1), claim('b', 2), claim('c', 3), claim('d', 4)]);
    expect([...got.values()]).toEqual([6, 5, 3, 1]);
  });

  it('shares a level equally and always hands out exactly the limit', () => {
    const got = allocate(15, LIBRARY.map(([id, p]) => claim(id, p as 1)));
    expect([...got.values()].reduce((s, x) => s + x, 0)).toBe(15);
    expect(got.get('vocabulary')).toBe(3);
    expect(got.get('traps')).toBe(3);
    const level2 = ['usage', 'collocations', 'phrasal'].map((id) => got.get(id)!);
    expect(level2.reduce((s, x) => s + x, 0)).toBeGreaterThanOrEqual(4);
    expect(Math.max(...level2) - Math.min(...level2)).toBeLessThanOrEqual(1);
  });

  it('passes the slots of an empty deck on to decks that can use them', () => {
    const got = allocate(15, [claim('a', 1, 0), claim('b', 2), claim('c', 3, 2), claim('d', 4)]);
    expect(got.get('a')).toBe(0);
    expect(got.get('c')).toBe(2);
    expect([...got.values()].reduce((s, x) => s + x, 0)).toBe(15);
    expect(got.get('b')!).toBeGreaterThan(got.get('d')!);
  });

  it('rotates equal remainders between days, so low-priority decks still get their share over time', () => {
    const claims = [claim('a', 1), claim('b', 1), claim('c', 2), claim('d', 2), claim('e', 2), claim('p', 4), claim('q', 4), claim('r', 4)];
    let lowTotal = 0;
    for (let day = 0; day < 20; day++) {
      const got = allocate(15, claims, `day-${day}`);
      expect([...got.values()].reduce((s, x) => s + x, 0)).toBe(15);
      lowTotal += got.get('p')! + got.get('q')! + got.get('r')!;
    }
    // 10% of 15 a day over 20 days is 30 cards, give or take the rounding.
    expect(lowTotal).toBeGreaterThan(15);
    expect(lowTotal).toBeLessThan(45);
  });

  it('stops at what the decks hold in all', () => {
    expect([...allocate(15, [claim('a', 1, 4), claim('b', 2, 3)]).values()]).toEqual([4, 3]);
  });

  it('shares 15 new cards across a real library tree, subdecks taking turns', () => {
    const files = [
      info('vocabulary', 1), deck('vocabulary/verbs', 30), deck('vocabulary/nouns', 30),
      info('traps', 1), deck('traps/false-friends', 30),
      info('usage', 2), deck('usage/confusables', 30),
      info('grammar', 3), deck('grammar/articles', 30),
      info('punctuation', 4), deck('punctuation/commas', 0), // an empty subdeck
    ];
    const d = derive(snap(files), new Date(2026, 11, 13, 10));
    const total = d.groups.reduce((s, g) => s + g.counts.new, 0);
    expect(total).toBe(15);
    const by = Object.fromEntries(d.groups.map((g) => [g.id, g.counts.new]));
    // Level 1: 6.67 → 7 split over two decks; level 2: 5; level 3: 3; level 4 is empty and passes on.
    expect(by.punctuation).toBe(0);
    expect(by.vocabulary! + by.traps!).toBe(7);
    expect(by.usage).toBe(5);
    expect(by.grammar).toBe(3);
    const verbs = d.decks.find((x) => x.id === 'vocabulary/verbs')!.queue.counts.new;
    const nouns = d.decks.find((x) => x.id === 'vocabulary/nouns')!.queue.counts.new;
    expect(Math.abs(verbs - nouns)).toBeLessThanOrEqual(1);
  });

  it('counts cards already started today against the deck share', () => {
    const files = [deck('a', 40, { priority: 1 }), deck('b', 40, { priority: 2 })];
    const now = new Date(2026, 11, 13, 10);
    const log: StoredLog[] = [];
    studyDay(files, log, now);
    const after = derive(snap(files, log), new Date(2026, 11, 13, 18));
    expect(after.groups.reduce((s, g) => s + g.counts.new, 0)).toBe(0);
    const started = new Set(log.map((l) => (l as ReviewLine).cardId));
    expect(started.size).toBe(15);
  });

  it('honours the global limit from settings and a paused deck', () => {
    const files = [deck('a', 40, { priority: 1 }), deck('b', 40, { priority: 2 })];
    const d = derive(snap(files, [], { newPerDay: 10, limits: { a: { newPerDay: 0 } } }), new Date(2026, 11, 13, 10));
    expect(d.groups.find((g) => g.id === 'a')!.counts.new).toBe(0);
    expect(d.groups.find((g) => g.id === 'b')!.counts.new).toBe(10);
  });
});

describe('typed budget', () => {
  it('gives typed cards 3 new a day outside the weighting', () => {
    const files = [deck('rewrite', 0, { priority: 4, typed: 10 }), deck('a', 40, { priority: 1 })];
    const d = derive(snap(files), new Date(2026, 11, 13, 10));
    expect(d.groups.find((g) => g.id === 'rewrite')!.counts.new).toBe(3);
    expect(d.groups.find((g) => g.id === 'a')!.counts.new).toBe(15);
  });

  it('caps typed reviews at 20 a day; the rest wait', () => {
    const files = [deck('rewrite', 0, { typed: 30 })];
    const old = new Date(2026, 10, 1, 10);
    const log = files[0]!.notes.map((n) => review(`${n.id}:rewrite`, old, 4));
    const d = derive(snap(files, log, { typedNewPerDay: 0 }), new Date(2026, 11, 13, 10));
    expect(d.decks[0]!.queue.counts.review).toBe(20);
  });
});

describe('siblings and confusables', () => {
  it('never starts two cards of one note on the same day', () => {
    const files = [deck('a', 3, { cloze2: true })];
    const day1 = studyDay(files, [], new Date(2026, 11, 13, 10));
    const notesSeen = day1.map((id) => id.split(':')[0]);
    const firstShown = new Map<string, Set<string>>();
    day1.forEach((id, i) => (firstShown.get(notesSeen[i]!) ?? firstShown.set(notesSeen[i]!, new Set()).get(notesSeen[i]!)!).add(id));
    for (const s of firstShown.values()) expect(s.size).toBe(1);
  });

  const pair = () => [deck('usage', 2, { confusable: { n_usage_0: ['n_usage_1'] } })];

  it('introduces confusable notes at least 7 days apart', () => {
    const files = pair();
    const log: StoredLog[] = [];
    const days: Record<number, string[]> = {};
    for (let i = 0; i < 12; i++) days[i] = studyDay(files, log, new Date(2026, 11, 1 + i, 10));
    const firstDay = (note: string) => Number(Object.entries(days).find(([, ids]) => ids.some((id) => id.startsWith(`${note}:`)))![0]);
    expect(firstDay('n_usage_1') - firstDay('n_usage_0')).toBeGreaterThanOrEqual(7);
  });

  it('never shows confusable cards on the same day, over two months of study', () => {
    const files = [
      deck('usage', 6, { confusable: { n_usage_0: ['n_usage_1', 'n_usage_2'], n_usage_3: ['n_usage_4'] } }),
      deck('vocabulary', 4, { confusable: { n_vocabulary_0: ['n_usage_5'] } }),
    ];
    const log: StoredLog[] = [];
    const links = [['n_usage_0', 'n_usage_1'], ['n_usage_0', 'n_usage_2'], ['n_usage_3', 'n_usage_4'], ['n_vocabulary_0', 'n_usage_5']];
    const everSeen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const notes = new Set(studyDay(files, log, new Date(2026, 11, 1 + i, 10)).map((id) => id.split(':')[0]!));
      for (const n of notes) everSeen.add(n);
      for (const [a, b] of links) expect(notes.has(a!) && notes.has(b!), `day ${i}: ${a} and ${b}`).toBe(false);
    }
    expect(everSeen.size).toBe(10);
    expect(log.length).toBeGreaterThan(40);
  });

  it('holds back the second of two confusable reviews due the same day, but never past two days late', () => {
    const files = pair();
    const start = new Date(2026, 11, 1, 10);
    const log = [review('n_usage_0:cloze', start, 4), review('n_usage_1:cloze', new Date(start.getTime() + 60e3), 4)];
    const f = makeScheduler(0.9);
    const states = replay(log, f);
    const due = Math.max(...[...states.values()].map((s) => new Date(s.card.due).getTime()));
    const dueDay = new Date(due + 3600e3);
    const d = derive(snap(files, log), dueDay);
    expect(d.decks[0]!.queue.counts.review).toBe(1);
    expect(d.buried).toHaveLength(1);
    const twoLate = derive(snap(files, log), new Date(due + 2 * 86400e3 + 3600e3));
    expect(twoLate.decks[0]!.queue.counts.review).toBe(2);
  });
});

describe('migration to schema 2', () => {
  it("keeps the sample deck's history unchanged", () => {
    const v1 = file(sampleV1);
    const v2 = file(sample);
    const t0 = new Date(2026, 11, 1, 9);
    const log: StoredLog[] = [];
    v1.notes.slice(0, 12).forEach((n, i) => {
      const id = n.type === 'rewrite' ? `${n.id}:rewrite` : `${n.id}:cloze`;
      log.push(review(id, new Date(t0.getTime() + i * 60e3), 3));
      log.push(review(id, new Date(t0.getTime() + 86400e3 * 2 + i * 60e3), (i % 4) + 1));
    });
    const now = new Date(2026, 11, 13, 10);
    const a = derive(snap([v1], log), now);
    const b = derive(snap([v2], log), now);
    expect([...b.states.entries()]).toEqual([...a.states.entries()]);
    expect(b.decks[0]!.cards.map((c) => c.id)).toEqual(a.decks[0]!.cards.map((c) => c.id));
    expect(b.decks[0]!.queue.counts.review).toBe(a.decks[0]!.queue.counts.review);
  });

  it('maps moved card ids before replay so their history carries over', () => {
    const moved = file({ ...JSON.parse(JSON.stringify(sample)), aliases: { 'n_old:cloze': 'n_clamber:cloze' } });
    const log = [review('n_old:cloze', new Date(2026, 11, 1, 9))];
    const d = derive(snap([moved], log), new Date(2026, 11, 13, 10));
    expect(d.states.get('n_clamber:cloze')?.shown).toBe(1);
    expect(d.states.has('n_old:cloze')).toBe(false);
    expect((applyAliases(log, { 'n_old:cloze': 'a', a: 'b', b: 'a' })[0] as ReviewLine).cardId).toBe('b');
  });
});

describe('deck tree', () => {
  it('groups subdecks under their deck, makes up a missing _deck.json, and orders by priority', () => {
    const tree = buildTree([deck('grammar/articles', 2), info('vocabulary', 1), deck('vocabulary/verbs', 2), deck('flat', 2, { priority: 2 })]);
    expect(tree.map((g) => g.id)).toEqual(['vocabulary', 'flat', 'grammar']);
    expect(tree[2]!.info.name).toBe('Grammar');
    expect(tree[0]!.nested).toBe(true);
    expect(tree[1]!.nested).toBe(false);
  });
});

describe('forecast', () => {
  it('adds new cards each day while unstarted cards last, and their reviews later', () => {
    const files = [deck('a', 40)];
    const d = derive(snap(files), new Date(2026, 11, 13, 10));
    const days = forecast(d.decks[0]!.cards, d.states, makeScheduler(0.9), { now: new Date(2026, 11, 13, 10), resetHour: 4, newPerDay: 15 });
    expect(days).toHaveLength(30);
    expect(days.map((x) => x.newCards).slice(0, 4)).toEqual([15, 15, 10, 0]);
    expect(days.slice(1, 10).some((x) => x.reviews > 0)).toBe(true);
  });
});
