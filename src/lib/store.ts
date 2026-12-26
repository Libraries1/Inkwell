import sampleDeck from '../data/sample-deck.json';
import { buildExport, lineId, planImport } from './backup';
import type { CardDef } from './cards';
import { db, getSettingsRaw, saveSettings, type StoredDeck, type StoredLog } from './db';
import { hashString, newDeviceId, newId } from './ids';
import { applyAliases, buildTree, collectAliases, planDay, type Group } from './library';
import { dayStart, effectiveReviews, makeScheduler, replay, type CardState, type Queue } from './scheduler';
import { parseDeckFile, SettingsSchema, type DeckFile, type LogLine, type ReviewLine, type Settings } from './schema';

export const APP_VERSION = __APP_VERSION__;

export interface Problem {
  file: string;
  error: string;
}

export interface Snapshot {
  decks: StoredDeck[];
  log: StoredLog[];
  settings: Settings;
  problems: Problem[];
}

export async function loadSettings(): Promise<Settings> {
  const raw = (await getSettingsRaw()) ?? {};
  const parsed = SettingsSchema.safeParse({ deviceId: newDeviceId(), ...raw });
  const s = parsed.success ? parsed.data : SettingsSchema.parse({ deviceId: (raw as Partial<Settings>).deviceId ?? newDeviceId() });
  if (!raw.deviceId || !parsed.success) await saveSettings(s);
  return s;
}

/** Load the bundled sample deck on first run, and refresh it when a new app version changes it. */
async function ensureSampleDeck(problems: Problem[]): Promise<void> {
  const text = JSON.stringify(sampleDeck);
  const hash = hashString(text);
  const existing = await db.decks.get('sample');
  if (existing && (existing.source !== 'sample' || existing.hash === hash)) return;
  const dismissed = (await db.kv.get('sampleRemoved'))?.value === true;
  if (dismissed && !existing) return;
  const p = parseDeckFile(sampleDeck);
  if (!p.ok) {
    problems.push({ file: 'sample-deck.json', error: p.error });
    return;
  }
  await db.decks.put({ id: p.value.deck.id, file: p.value, source: 'sample', hash, loadedAt: new Date().toISOString() });
}

export async function loadSnapshot(): Promise<Snapshot> {
  const problems: Problem[] = [];
  const settings = await loadSettings();
  await ensureSampleDeck(problems);
  const decks: StoredDeck[] = [];
  for (const d of await db.decks.toArray()) {
    // Stored decks were validated on the way in; re-check in case the schema got stricter.
    const p = parseDeckFile(d.file);
    if (p.ok) decks.push({ ...d, file: p.value });
    else problems.push({ file: `${d.id}.json`, error: p.error });
  }
  decks.sort((a, b) => a.file.deck.name.localeCompare(b.file.deck.name));
  const meta = (await db.kv.get('syncMeta'))?.value as { problems?: Record<string, string> } | undefined;
  for (const [file, error] of Object.entries(meta?.problems ?? {})) problems.push({ file, error });
  const log = await db.log.toArray();
  return { decks, log, settings, problems };
}

export interface ReviewInput {
  cardId: string;
  /** 0 only with mode `intro`. */
  rating: 0 | 1 | 2 | 3 | 4;
  ms: number;
  example: number;
  exampleId?: string;
  mode: 'srs' | 'cram' | 'intro';
  answer?: string;
}

export async function recordReview(input: ReviewInput, settings: Settings, now = new Date()): Promise<StoredLog> {
  const line: ReviewLine = {
    id: newId('r_', now.getTime()),
    cardId: input.cardId,
    ts: now.toISOString(),
    rating: input.rating,
    ms: Math.round(Math.min(input.ms, 10 * 60 * 1000)),
    example: input.example,
    ...(input.exampleId ? { exampleId: input.exampleId } : {}),
    mode: input.mode,
    device: settings.deviceId,
    app: APP_VERSION,
  };
  if (input.answer) line.answer = input.answer;
  const stored: StoredLog = { ...line, synced: 0 };
  await db.log.put(stored);
  return stored;
}

/**
 * Undo a review. A line not yet synced is simply removed; once synced (phase 2),
 * an undo marker is appended instead, so old log lines are never edited.
 */
export async function undoReview(reviewId: string): Promise<void> {
  const line = await db.log.get(reviewId);
  if (!line) return;
  if (line.synced === 0) {
    await db.log.delete(reviewId);
  } else {
    const ts = new Date().toISOString();
    const undoLine = { type: 'undo' as const, target: reviewId, id: newId('u_'), ts, synced: 0 as const };
    await db.log.put(undoLine as StoredLog);
  }
}

export async function updateSettings(s: Settings): Promise<void> {
  await saveSettings(SettingsSchema.parse(s));
}

export async function exportAll(): Promise<string> {
  const snap = await loadSnapshot();
  const log: LogLine[] = snap.log.map(({ synced: _s, ...l }) => l as LogLine);
  return JSON.stringify(buildExport(snap.decks.map((d) => d.file), log, snap.settings), null, 2);
}

export interface ImportResult {
  decks: string[];
  lines: number;
  errors: string[];
}

export async function importText(text: string, opts: { restoreSettings?: boolean } = {}): Promise<ImportResult> {
  const existing = new Set((await db.log.toCollection().primaryKeys()) as string[]);
  const plan = planImport(text, existing);
  await db.transaction('rw', db.decks, db.log, db.kv, async () => {
    for (const d of plan.decks) {
      await db.decks.put({ id: d.deck.id, file: d, source: 'import', hash: hashString(JSON.stringify(d)), loadedAt: new Date().toISOString() });
    }
    // Imported lines came from a backup; keep them unsynced so phase 2 can push any that GitHub lacks.
    await db.log.bulkPut(plan.lines.map((l) => ({ ...l, id: lineId(l), synced: 0 as const })));
    if (opts.restoreSettings && plan.settings) {
      const current = await loadSettings();
      await saveSettings(SettingsSchema.parse({ ...current, ...plan.settings }));
    }
  });
  return { decks: plan.decks.map((d) => d.deck.name), lines: plan.lines.length, errors: plan.errors };
}

export async function removeDeck(id: string): Promise<void> {
  await db.decks.delete(id);
  if (id === 'sample') await db.kv.put({ key: 'sampleRemoved', value: true });
}

/* ---------- derived study state ---------- */

export interface DeckView {
  /** The deck file's id: a top deck (`usage`) or a subdeck (`usage/confusables`). */
  id: string;
  groupId: string;
  deck: DeckFile;
  cards: CardDef[];
  queue: Queue;
}

export interface GroupView {
  id: string;
  group: Group;
  /** Deck views of its subdecks (or of the deck itself when it has none). */
  leaves: DeckView[];
  counts: Queue['counts'];
  /** Today's share of the global new-card limit. */
  share: number;
}

export interface Derived {
  states: Map<string, CardState>;
  /** Every deck file that holds notes, in library order. */
  decks: DeckView[];
  groups: GroupView[];
  cardById: Map<string, { card: CardDef; deck: DeckFile }>;
  buried: string[];
}

export function derive(snap: Snapshot, now = new Date()): Derived {
  const f = makeScheduler(snap.settings.retention);
  const files = snap.decks.map((d) => d.file);
  // Moved card ids are mapped before replay, so history recorded under an old id carries over.
  const lines = applyAliases(snap.log as LogLine[], collectAliases(files));
  const states = replay(lines, f);
  const start = dayStart(now, snap.settings.resetHour);
  const today = effectiveReviews(lines).filter((r) => new Date(r.ts) >= start);
  const tree = buildTree(files);
  const plan = planDay({ groups: tree, states, today, settings: snap.settings, now });
  const cardById = new Map<string, { card: CardDef; deck: DeckFile }>();
  const decks: DeckView[] = [];
  const groups: GroupView[] = tree.map((g) => {
    const leaves = g.leaves.map((l) => {
      for (const c of l.cards) cardById.set(c.id, { card: c, deck: l.file });
      const v: DeckView = { id: l.id, groupId: g.id, deck: l.file, cards: l.cards, queue: plan.queues.get(l.id)! };
      decks.push(v);
      return v;
    });
    const counts = { new: 0, learning: 0, review: 0 };
    for (const v of leaves) {
      counts.new += v.queue.counts.new;
      counts.learning += v.queue.counts.learning;
      counts.review += v.queue.counts.review;
    }
    return { id: g.id, group: g, leaves, counts, share: plan.shares.get(g.id) ?? 0 };
  });
  return { states, decks, groups, cardById, buried: plan.buried };
}

/** Deck views that a study session for `deckId` covers: all, a top deck with its subdecks, or one subdeck. */
export function viewsFor(derived: Derived, deckId: string): DeckView[] {
  if (deckId === 'all') return derived.decks;
  return derived.decks.filter((d) => d.id === deckId || d.groupId === deckId);
}

/** One queue for a session over several decks; the day's plan already applied every limit. */
export function mergeQueues(views: DeckView[]): Queue {
  const q: Queue = { learning: [], soon: [], review: [], new: [], laterToday: [], counts: { new: 0, learning: 0, review: 0 } };
  for (const v of views) {
    q.learning.push(...v.queue.learning);
    q.soon.push(...v.queue.soon);
    q.review.push(...v.queue.review);
    q.new.push(...v.queue.new);
    q.laterToday.push(...v.queue.laterToday);
    q.counts.new += v.queue.counts.new;
    q.counts.learning += v.queue.counts.learning;
    q.counts.review += v.queue.counts.review;
  }
  q.soon.sort((a, b) => a.due.getTime() - b.due.getTime());
  q.laterToday.sort((a, b) => a.due.getTime() - b.due.getTime());
  return q;
}

/** Days in a row with at least one review, counting today if you studied, else ending yesterday. */
export function streakDays(log: readonly StoredLog[], resetHour: number, now = new Date()): number {
  const days = new Set<number>();
  for (const r of effectiveReviews(log as unknown as LogLine[])) days.add(dayStart(new Date(r.ts), resetHour).getTime());
  let day = dayStart(now, resetHour);
  if (!days.has(day.getTime())) day = dayStart(new Date(day.getTime() - 12 * 3600e3), resetHour);
  let n = 0;
  while (days.has(day.getTime())) {
    n++;
    // Step back one calendar day and re-anchor at the reset hour (handles DST changes).
    day = dayStart(new Date(day.getTime() - 12 * 3600e3), resetHour);
  }
  return n;
}
