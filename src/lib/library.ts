import { CATALOG } from './catalog';
import { cardsForDeck, isTyped, resolveAlias, APP_ALIASES, type CardDef } from './cards';
import { createEmptyCard, type Card, type FSRS } from 'ts-fsrs';
import { addDays, dayStart, Rating, State, type CardState, type DeckCounts, type Queue } from './scheduler';
import type { DeckFile, DeckInfo, LogLine, Note, ReviewLine, Settings } from './schema';

/* ---------- the deck tree ---------- */

/** A deck file that holds notes: a subdeck, or a top deck without subdecks. */
export interface Leaf {
  id: string;
  file: DeckFile;
  groupId: string;
  cards: CardDef[];
}

/** A top-level deck: its info (from _deck.json, a flat file, or made up from the folder name) and its leaves. */
export interface Group {
  id: string;
  info: DeckInfo;
  priority: 1 | 2 | 3 | 4;
  leaves: Leaf[];
  /** True when the deck has subdecks (or a _deck.json), so it opens a deck page. */
  nested: boolean;
}

export const groupOf = (deckId: string): string => deckId.split('/')[0]!;

function titleFromId(id: string): string {
  const s = id.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Position in the planned library, used when a deck file sets no order. */
function plannedOrder(id: string): number | undefined {
  const [deck, sub] = id.split('/');
  const i = CATALOG.findIndex((d) => d.id === deck);
  if (i < 0) return undefined;
  if (!sub) return i;
  const j = CATALOG[i]!.subdecks.findIndex((s) => s.id === sub);
  return j < 0 ? undefined : j;
}

const byOrder = (a: { id: string; order?: number; name: string }, b: { id: string; order?: number; name: string }) =>
  (a.order ?? plannedOrder(a.id) ?? 1e9) - (b.order ?? plannedOrder(b.id) ?? 1e9) || a.name.localeCompare(b.name);

/** Arrange stored deck files into top decks and their subdecks. */
export function buildTree(files: readonly DeckFile[]): Group[] {
  const groups = new Map<string, { info?: DeckInfo; leaves: Leaf[]; nested: boolean }>();
  const get = (id: string) => {
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { leaves: [], nested: false }));
    return g;
  };
  for (const file of files) {
    const id = file.deck.id;
    const gid = groupOf(id);
    const g = get(gid);
    if (id === gid) g.info = file.deck;
    else g.nested = true;
    if (id === gid && file.notes.length === 0) g.nested = true; // a _deck.json
    if (file.notes.length > 0 || id !== gid) g.leaves.push({ id, file, groupId: gid, cards: cardsForDeck(file) });
  }
  const out: Group[] = [];
  for (const [id, g] of groups) {
    const planned = CATALOG.find((d) => d.id === id);
    const info: DeckInfo = g.info ?? { id, name: planned?.name ?? titleFromId(id), answerMode: 'flip' };
    // The top deck's own notes (a flat file) come first, then subdecks in their order.
    g.leaves.sort((a, b) => (a.id === id ? -1 : b.id === id ? 1 : byOrder(a.file.deck, b.file.deck)));
    const p = info.priority ?? planned?.priority ?? 2;
    out.push({ id, info, priority: p as Group['priority'], leaves: g.leaves, nested: g.nested && g.leaves.some((l) => l.id !== id) });
  }
  return out.sort((a, b) => a.priority - b.priority || byOrder(a.info, b.info));
}

/** Every alias declared by the app and by deck files; deck files win. */
export function collectAliases(files: readonly DeckFile[]): Record<string, string> {
  const out: Record<string, string> = { ...APP_ALIASES };
  for (const f of files) Object.assign(out, f.aliases ?? {});
  return out;
}

/** Rewrite moved card ids in the log, so history recorded under an old id counts for the new card. */
export function applyAliases<T extends LogLine>(lines: readonly T[], aliases: Record<string, string>): T[] {
  if (Object.keys(aliases).length === 0) return lines as T[];
  return lines.map((l) => {
    if ('type' in l) return l;
    const to = resolveAlias(l.cardId, aliases);
    return to === l.cardId ? l : { ...l, cardId: to };
  });
}

/* ---------- sharing out new cards ---------- */

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Share of the daily new cards for each priority level. */
export const LEVEL_WEIGHTS: Record<1 | 2 | 3 | 4, number> = { 1: 0.4, 2: 0.3, 3: 0.2, 4: 0.1 };

export interface Claim {
  id: string;
  priority: 1 | 2 | 3 | 4;
  /** Most new cards this deck could take today. */
  available: number;
}

/**
 * Split `total` new cards among decks: each level gets its weight, decks in a level share equally,
 * whole cards go by largest remainder, and slots a deck cannot use are shared again among the decks that still can.
 * Equal remainders go to the higher level, then the earlier deck; with a `seed` (the day) they rotate instead,
 * so over the days each deck gets its fractional share.
 */
export function allocate(total: number, claims: readonly Claim[], seed?: string): Map<string, number> {
  const got = new Map(claims.map((c) => [c.id, 0]));
  let left = Math.max(0, Math.floor(total));
  for (let round = 0; round < 50 && left > 0; round++) {
    const open = claims.filter((c) => got.get(c.id)! < c.available);
    if (open.length === 0) break;
    const perLevel = new Map<number, number>();
    for (const c of open) perLevel.set(c.priority, (perLevel.get(c.priority) ?? 0) + 1);
    let weightSum = 0;
    for (const lvl of perLevel.keys()) weightSum += LEVEL_WEIGHTS[lvl as 1 | 2 | 3 | 4];
    const quota = open.map((c, i) => {
      const q = (left * LEVEL_WEIGHTS[c.priority]) / weightSum / perLevel.get(c.priority)!;
      return { c, i, q, whole: Math.floor(q), rest: q - Math.floor(q) };
    });
    let spare = left - quota.reduce((s, x) => s + x.whole, 0);
    const tie = (x: (typeof quota)[number]) => (seed === undefined ? x.c.priority * 1e4 + x.i : hash(seed + x.c.id));
    const byRest = [...quota].sort((a, b) => b.rest - a.rest > 1e-9 || a.rest - b.rest > 1e-9 ? b.rest - a.rest : tie(a) - tie(b));
    for (const x of byRest) {
      if (spare <= 0) break;
      x.whole++;
      spare--;
    }
    let used = 0;
    for (const x of quota) {
      const room = x.c.available - got.get(x.c.id)!;
      const take = Math.min(room, x.whole);
      got.set(x.c.id, got.get(x.c.id)! + take);
      used += take;
    }
    if (used === 0) break;
    left -= used;
  }
  return got;
}

/* ---------- the day's plan ---------- */

const DAY = 86400e3;
/** Time between a card's first look and the first time it is asked, so other cards come in between. */
export const INTRO_GAP_MS = 60e3;
/** Notes listed as confusable are introduced at least this many days apart. */
export const CONFUSABLE_GAP_DAYS = 7;
/** A review held back for a sibling or confusable is never more than this many days late. */
export const MAX_BURY_LATE_DAYS = 2;

export interface PlanInput {
  groups: readonly Group[];
  states: Map<string, CardState>;
  /** Today's effective reviews, aliases applied. */
  today: readonly ReviewLine[];
  settings: Pick<Settings, 'newPerDay' | 'typedNewPerDay' | 'typedReviewsPerDay' | 'limits' | 'newOrder' | 'resetHour' | 'deviceId'>;
  now: Date;
  learnAheadMs?: number;
}

export interface DayPlan {
  queues: Map<string, Queue>;
  /** New-card share per top deck, for display and tests. */
  shares: Map<string, number>;
  /** Cards held back today because a sibling or a confusable note is studied today. */
  buried: string[];
}

const emptyQueue = (): Queue => ({ learning: [], soon: [], review: [], new: [], laterToday: [], counts: { new: 0, learning: 0, review: 0 } });

/** Confusable links, both directions, between notes that exist. */
function confusables(notes: Map<string, Note>): Map<string, Set<string>> {
  const links = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    if (a === b || !notes.has(a) || !notes.has(b)) return;
    (links.get(a) ?? links.set(a, new Set()).get(a)!).add(b);
    (links.get(b) ?? links.set(b, new Set()).get(b)!).add(a);
  };
  for (const n of notes.values()) for (const o of n.fields.confusable_with ?? []) add(n.id, o);
  return links;
}

/**
 * Build every deck's queue for today at once, because the rules cross decks:
 * the global new-card limit is shared out by priority, typed cards have their own budget,
 * siblings never share a day, and confusable notes are kept apart.
 */
export function planDay(input: PlanInput): DayPlan {
  const { groups, states, today, settings, now } = input;
  const start = dayStart(now, settings.resetHour);
  const end = addDays(start, 1);
  const ahead = new Date(now.getTime() + (input.learnAheadMs ?? 20 * 60 * 1000));

  const leaves = groups.flatMap((g) => g.leaves);
  const notes = new Map<string, Note>();
  for (const l of leaves) for (const n of l.file.notes) notes.set(n.id, n);
  const links = confusables(notes);
  const cardInfo = new Map<string, { card: CardDef; leaf: Leaf; group: Group }>();
  for (const g of groups) for (const l of g.leaves) for (const c of l.cards) cardInfo.set(c.id, { card: c, leaf: l, group: g });

  // When each note was first studied, from its cards' first scheduled review.
  const noteFirst = new Map<string, number>();
  for (const [id, st] of states) {
    const info = cardInfo.get(id);
    if (!info || !st.startedAt) continue;
    const t = new Date(st.startedAt).getTime();
    const prev = noteFirst.get(info.card.noteId);
    if (prev === undefined || t < prev) noteFirst.set(info.card.noteId, t);
  }

  // Notes already studied today, and today's usage of each budget.
  const busy = new Set<string>();
  const introducedBy = new Map<string, number>(); // group → non-typed new cards started today
  const reviewsBy = new Map<string, number>(); // leaf or group → reviews done today
  let introduced = 0;
  let typedIntroduced = 0;
  let typedReviews = 0;
  for (const r of today) {
    if (r.mode === 'cram') continue;
    const info = cardInfo.get(r.cardId);
    if (!info) continue;
    busy.add(info.card.noteId);
    const first = states.get(r.cardId)?.startedAt;
    if (first && new Date(first) < start) {
      reviewsBy.set(info.leaf.id, (reviewsBy.get(info.leaf.id) ?? 0) + 1);
      if (info.group.id !== info.leaf.id) reviewsBy.set(info.group.id, (reviewsBy.get(info.group.id) ?? 0) + 1);
      if (isTyped(info.card)) typedReviews++;
    }
  }
  for (const [id, st] of states) {
    const info = cardInfo.get(id);
    if (!info || !st.startedAt || new Date(st.startedAt) < start) continue;
    if (isTyped(info.card)) typedIntroduced++;
    else {
      introduced++;
      introducedBy.set(info.group.id, (introducedBy.get(info.group.id) ?? 0) + 1);
    }
  }

  const queues = new Map<string, Queue>(leaves.map((l) => [l.id, emptyQueue()]));
  const buried: string[] = [];
  const clash = (noteId: string) => busy.has(noteId) || [...(links.get(noteId) ?? [])].some((o) => busy.has(o));

  // 1. Learning cards always stay: they are mid-step. They mark their notes as studied today.
  const reviews: { card: CardDef; due: Date; leaf: Leaf; group: Group }[] = [];
  const fresh = new Map<string, CardDef[]>(); // leaf → new cards in study order
  for (const g of groups) {
    for (const l of g.leaves) {
      const q = queues.get(l.id)!;
      const list: CardDef[] = [];
      for (const c of l.cards) {
        const st = states.get(c.id);
        if (!st?.startedAt) {
          list.push(c);
          continue;
        }
        // Shown for the first time but never asked: due a minute later, on any day.
        if (st.card.state === State.New) {
          const due = new Date(new Date(st.startedAt).getTime() + INTRO_GAP_MS);
          if (due <= now) q.learning.push(c);
          else q.soon.push({ card: c, due });
          busy.add(c.noteId);
          continue;
        }
        const due = new Date(st.card.due);
        if (st.card.state === State.Learning || st.card.state === State.Relearning) {
          if (due <= ahead) q.learning.push(c);
          else if (due < end) q.laterToday.push({ card: c, due });
          else continue;
          busy.add(c.noteId);
        } else if (due < end) {
          reviews.push({ card: c, due, leaf: l, group: g });
        }
      }
      if (settings.newOrder === 'random') {
        const seed = settings.deviceId + start.toISOString();
        list.sort((a, b) => hash(seed + a.id) - hash(seed + b.id));
      } else {
        list.sort((a, b) => a.order - b.order);
      }
      fresh.set(l.id, list);
      q.laterToday.sort((a, b) => a.due.getTime() - b.due.getTime());
    }
  }

  // 2. Reviews, most overdue first. A sibling or confusable already studied today holds a card back,
  // unless that would make it more than two days late.
  const capOf = (id: string, key: 'newPerDay' | 'reviewsPerDay', file?: DeckInfo) => settings.limits[id]?.[key] ?? file?.[key] ?? Infinity;
  reviews.sort((a, b) => a.due.getTime() - b.due.getTime() || a.group.priority - b.group.priority || a.card.order - b.card.order);
  for (const r of reviews) {
    const lateDays = Math.floor((start.getTime() - dayStart(r.due, settings.resetHour).getTime()) / DAY + 0.01);
    if (clash(r.card.noteId) && lateDays < MAX_BURY_LATE_DAYS) {
      buried.push(r.card.id);
      continue;
    }
    const leafDone = reviewsBy.get(r.leaf.id) ?? 0;
    const groupDone = r.group.id !== r.leaf.id ? (reviewsBy.get(r.group.id) ?? 0) : leafDone;
    if (leafDone >= capOf(r.leaf.id, 'reviewsPerDay', r.leaf.file.deck)) continue;
    if (groupDone >= capOf(r.group.id, 'reviewsPerDay', r.group.info)) continue;
    if (isTyped(r.card)) {
      if (typedReviews >= settings.typedReviewsPerDay) continue;
      typedReviews++;
    }
    reviewsBy.set(r.leaf.id, leafDone + 1);
    if (r.group.id !== r.leaf.id) reviewsBy.set(r.group.id, groupDone + 1);
    queues.get(r.leaf.id)!.review.push(r.card);
    busy.add(r.card.noteId);
  }

  // 3. New cards. A note can start when neither it nor a confusable is studied today,
  // and no confusable started in the last 7 days.
  const recent = now.getTime() - CONFUSABLE_GAP_DAYS * DAY;
  const canStart = (c: CardDef) => {
    if (clash(c.noteId)) return false;
    for (const o of links.get(c.noteId) ?? []) {
      const t = noteFirst.get(o);
      if (t !== undefined && t > recent) return false;
    }
    return true;
  };
  const eligible = (leafId: string, typed: boolean) => {
    const seen = new Set<string>();
    return (fresh.get(leafId) ?? []).filter((c) => {
      if (isTyped(c) !== typed || seen.has(c.noteId) || !canStart(c)) return false;
      seen.add(c.noteId);
      return true;
    });
  };
  const take = (c: CardDef, leafId: string) => {
    queues.get(leafId)!.new.push(c);
    busy.add(c.noteId);
  };

  const leafNewLeft = new Map<string, number>();
  for (const l of leaves) {
    const used = l.cards.filter((c) => !isTyped(c) && states.get(c.id)?.startedAt && new Date(states.get(c.id)!.startedAt!) >= start).length;
    leafNewLeft.set(l.id, Math.max(0, capOf(l.id, 'newPerDay', l.groupId === l.id ? undefined : l.file.deck) - used));
  }
  const claims: Claim[] = groups.map((g) => {
    const used = introducedBy.get(g.id) ?? 0;
    const groupCap = capOf(g.id, 'newPerDay', g.info);
    const can = g.leaves.reduce((s, l) => s + Math.min(eligible(l.id, false).length, leafNewLeft.get(l.id)!), 0);
    return { id: g.id, priority: g.priority, available: used + Math.max(0, Math.min(can, groupCap - used)) };
  });
  const shares = allocate(settings.newPerDay, claims, start.toISOString());
  let globalLeft = Math.max(0, settings.newPerDay - introduced);
  for (const g of groups) {
    let left = Math.min(globalLeft, Math.max(0, shares.get(g.id)! - (introducedBy.get(g.id) ?? 0)));
    if (left === 0) continue;
    // Take turns between subdecks so one subdeck cannot use up its deck's share.
    const lists = g.leaves.map((l) => ({ l, cards: eligible(l.id, false), i: 0 }));
    let moved = true;
    while (left > 0 && moved) {
      moved = false;
      for (const x of lists) {
        if (left === 0) break;
        while (x.i < x.cards.length && leafNewLeft.get(x.l.id)! > 0) {
          const c = x.cards[x.i++]!;
          if (!canStart(c)) continue; // a confusable was picked earlier today
          take(c, x.l.id);
          leafNewLeft.set(x.l.id, leafNewLeft.get(x.l.id)! - 1);
          left--;
          globalLeft--;
          moved = true;
          break;
        }
      }
    }
  }

  // 4. Typed new cards: their own small budget, highest-priority decks first.
  let typedLeft = Math.max(0, settings.typedNewPerDay - typedIntroduced);
  for (const g of groups) {
    for (const l of g.leaves) {
      for (const c of eligible(l.id, true)) {
        if (typedLeft === 0) break;
        if (!canStart(c)) continue;
        take(c, l.id);
        typedLeft--;
      }
    }
  }

  for (const q of queues.values()) {
    q.counts = { new: q.new.length, learning: q.learning.length + q.soon.length + q.laterToday.length, review: q.review.length } satisfies DeckCounts;
  }
  return { queues, shares, buried };
}

/* ---------- review-load forecast ---------- */

export interface ForecastDay {
  day: number;
  reviews: number;
  newCards: number;
}

/**
 * Expected reviews per day for the next `days` days if every card is answered Good:
 * the cards already started, plus `newPerDay` new cards a day while unstarted cards last.
 * An estimate: real days with lapses run a little higher.
 */
export function forecast(
  cards: readonly CardDef[],
  states: Map<string, CardState>,
  f: FSRS,
  opts: { now: Date; resetHour: number; newPerDay: number; days?: number },
): ForecastDay[] {
  const days = opts.days ?? 30;
  const start = dayStart(opts.now, opts.resetHour).getTime();
  const horizon = start + days * DAY;
  const out: ForecastDay[] = Array.from({ length: days }, (_, day) => ({ day, reviews: 0, newCards: 0 }));
  const dayOf = (t: number) => Math.max(0, Math.floor((t - start) / DAY));

  const run = (card: Card, from: number) => {
    let c = card;
    let t = Math.max(from, new Date(c.due).getTime());
    for (let guard = 0; guard < 200 && t < horizon; guard++) {
      out[dayOf(t)]!.reviews++;
      c = f.next(c, new Date(t), Rating.Good).card;
      t = Math.max(t + 60e3, new Date(c.due).getTime());
    }
  };

  let unstarted = 0;
  for (const c of cards) {
    const st = states.get(c.id);
    if (!st?.startedAt) unstarted++;
    else run(st.card, opts.now.getTime());
  }
  for (let d = 0; d < days && unstarted > 0; d++) {
    const n = Math.min(opts.newPerDay, unstarted);
    unstarted -= n;
    out[d]!.newCards = n;
    const t = start + d * DAY + 10 * 3600e3;
    for (let i = 0; i < n; i++) {
      const first = f.next(createEmptyCard(new Date(t)), new Date(t), Rating.Good).card;
      run(first, t + 60e3);
    }
  }
  return out;
}
