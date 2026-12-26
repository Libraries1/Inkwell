import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type FSRS, type Grade } from 'ts-fsrs';
import type { CardDef } from './cards';
import type { LogLine, ReviewLine } from './schema';

export { Rating, State };

export interface CardState {
  card: Card;
  /** All reviews, cram included: drives example rotation. */
  shown: number;
  /** When the card was first studied: its first look, or its first scheduled (srs) review. ISO. */
  startedAt?: string;
  lastReviewId?: string;
}

export function makeScheduler(retention = 0.9): FSRS {
  return fsrs(generatorParameters({ request_retention: retention, enable_fuzz: true, enable_short_term: true }));
}

/** Review lines that count, oldest first: undone lines and their undo markers are dropped. */
export function effectiveReviews(lines: readonly LogLine[]): ReviewLine[] {
  const undone = new Set<string>();
  for (const l of lines) if ('type' in l && l.type === 'undo') undone.add(l.target);
  const seen = new Set<string>();
  const out: ReviewLine[] = [];
  for (const l of lines) {
    if ('type' in l) continue;
    if (undone.has(l.id) || seen.has(l.id)) continue;
    seen.add(l.id);
    out.push(l);
  }
  return out.sort((a, b) => (a.ts === b.ts ? (a.id < b.id ? -1 : 1) : a.ts < b.ts ? -1 : 1));
}

/**
 * Scheduling state is derived from the log: replay every srs review through FSRS.
 * Cram reviews only advance example rotation; a first look also marks the card as started.
 */
export function replay(lines: readonly LogLine[], f: FSRS): Map<string, CardState> {
  const states = new Map<string, CardState>();
  for (const r of effectiveReviews(lines)) {
    const when = new Date(r.ts);
    let st = states.get(r.cardId);
    if (!st) {
      st = { card: createEmptyCard(when), shown: 0 };
      states.set(r.cardId, st);
    }
    st.shown += 1;
    st.lastReviewId = r.id;
    if (r.mode === 'cram') continue;
    st.startedAt ??= r.ts;
    if (r.mode === 'intro') continue;
    st.card = f.next(st.card, when, r.rating as Grade).card;
  }
  return states;
}

/** Start of the study day that contains `now`; the day rolls over at `resetHour` local time. */
export function dayStart(now: Date, resetHour: number): Date {
  const d = new Date(now);
  d.setHours(resetHour, 0, 0, 0);
  if (now < d) d.setDate(d.getDate() - 1);
  return d;
}

export function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

export interface Limits {
  newPerDay: number;
  reviewsPerDay: number;
}

export interface DeckCounts {
  new: number;
  learning: number;
  review: number;
}

export interface QueueOptions {
  now: Date;
  resetHour: number;
  /** Learning cards due within this window are shown early, as Anki does. */
  learnAheadMs?: number;
  newOrder?: 'deck' | 'random';
  /** Seed for random new-card order, so the order is stable within a day. */
  seed?: string;
}

export interface Queue {
  learning: CardDef[];
  /** Cards shown for the first time moments ago: asked after a short gap, or sooner when nothing else is left. */
  soon: { card: CardDef; due: Date }[];
  review: CardDef[];
  new: CardDef[];
  /** Learning cards due later today, soonest first. */
  laterToday: { card: CardDef; due: Date }[];
  counts: DeckCounts;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** How much of today's limits a deck has used, from today's srs reviews. */
export function usedToday(
  cards: readonly CardDef[],
  states: Map<string, CardState>,
  todayReviews: readonly ReviewLine[],
  start: Date,
): { newIntroduced: number; reviewsDone: number } {
  const ids = new Set(cards.map((c) => c.id));
  let newIntroduced = 0;
  for (const c of cards) {
    const first = states.get(c.id)?.startedAt;
    if (first && new Date(first) >= start) newIntroduced++;
  }
  // A review counts against the review limit when the card was already introduced before today.
  let reviewsDone = 0;
  for (const r of todayReviews) {
    if (r.mode !== 'srs' || !ids.has(r.cardId)) continue;
    const first = states.get(r.cardId)?.startedAt;
    if (first && new Date(first) < start) reviewsDone++;
  }
  return { newIntroduced, reviewsDone };
}

/** Cards to study now for one deck, honoring its daily limits. */
export function buildQueue(
  cards: readonly CardDef[],
  states: Map<string, CardState>,
  todayReviews: readonly ReviewLine[],
  limits: Limits,
  opts: QueueOptions,
): Queue {
  const start = dayStart(opts.now, opts.resetHour);
  const end = addDays(start, 1);
  const ahead = new Date(opts.now.getTime() + (opts.learnAheadMs ?? 20 * 60 * 1000));
  const { newIntroduced, reviewsDone } = usedToday(cards, states, todayReviews, start);

  const learning: { card: CardDef; due: Date }[] = [];
  const laterToday: { card: CardDef; due: Date }[] = [];
  const review: { card: CardDef; due: Date }[] = [];
  const fresh: CardDef[] = [];

  for (const c of cards) {
    const st = states.get(c.id);
    if (!st || st.card.state === State.New) {
      fresh.push(c);
      continue;
    }
    const due = new Date(st.card.due);
    if (st.card.state === State.Learning || st.card.state === State.Relearning) {
      if (due <= ahead) learning.push({ card: c, due });
      else if (due < end) laterToday.push({ card: c, due });
    } else if (due < end) {
      review.push({ card: c, due });
    }
  }

  learning.sort((a, b) => a.due.getTime() - b.due.getTime());
  laterToday.sort((a, b) => a.due.getTime() - b.due.getTime());
  review.sort((a, b) => a.due.getTime() - b.due.getTime() || a.card.order - b.card.order);
  if (opts.newOrder === 'random') {
    const seed = opts.seed ?? start.toISOString();
    fresh.sort((a, b) => hash(seed + a.id) - hash(seed + b.id));
  } else {
    fresh.sort((a, b) => a.order - b.order);
  }

  const reviewLeft = Math.max(0, limits.reviewsPerDay - reviewsDone);
  const newLeft = Math.max(0, limits.newPerDay - newIntroduced);
  const reviewCards = review.slice(0, reviewLeft).map((x) => x.card);
  const newCards = fresh.slice(0, newLeft);

  return {
    learning: learning.map((x) => x.card),
    soon: [],
    review: reviewCards,
    new: newCards,
    laterToday,
    counts: { new: newCards.length, learning: learning.length + laterToday.length, review: reviewCards.length },
  };
}

/** No more than this many first looks wait to be asked before another card is presented. */
export const MAX_WAITING_LOOKS = 4;

/**
 * Next card to show: due learning cards first, then reviews with new cards spread among them.
 * `avoid` skips the card just answered when anything else is available.
 */
export function nextCard(q: Queue, avoid?: string, rng: () => number = Math.random): CardDef | undefined {
  const pick = (list: CardDef[]) => list.find((c) => c.id !== avoid);
  const learningDue = pick(q.learning);
  if (learningDue) return learningDue;
  const soon = q.soon.map((x) => x.card);
  // Enough cards presented for now: ask those before presenting more.
  if (soon.length >= MAX_WAITING_LOOKS) {
    const c = pick(q.review) ?? pick(soon);
    if (c) return c;
  }
  const total = q.review.length + q.new.length;
  if (total > 0) {
    // Show a new card roughly every (reviews/new) reviews, like Anki's "mix with reviews".
    const takeNew = q.new.length > 0 && (q.review.length === 0 || rng() < q.new.length / total);
    const c = takeNew ? pick(q.new) ?? pick(q.review) : pick(q.review) ?? pick(q.new);
    if (c) return c;
  }
  return pick(soon) ?? q.learning[0] ?? q.review[0] ?? q.new[0] ?? soon[0];
}

/** Preview of the next interval for each grade, e.g. { 1: "10m", 3: "3d" }. */
export function previewIntervals(f: FSRS, st: CardState | undefined, now: Date): Record<Grade, string> {
  const card: Card = st ? st.card : createEmptyCard<Card>(now);
  const p = f.repeat(card, now);
  const out = {} as Record<Grade, string>;
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[]) {
    out[g] = formatInterval(new Date(p[g].card.due).getTime() - now.getTime());
  }
  return out;
}

export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min}m`;
  const h = min / 60;
  if (h < 24) return `${Math.round(h)}h`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)}d`;
  const mo = d / 30.4;
  if (mo < 12) return `${mo < 10 ? Math.round(mo * 10) / 10 : Math.round(mo)}mo`;
  const y = d / 365;
  return `${Math.round(y * 10) / 10}y`;
}
