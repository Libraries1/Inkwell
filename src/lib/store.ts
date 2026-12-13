import sampleDeck from '../data/sample-deck.json';
import { buildExport, lineId, planImport } from './backup';
import { cardsForDeck, type CardDef } from './cards';
import { db, getSettingsRaw, saveSettings, type StoredDeck, type StoredLog } from './db';
import { hashString, newDeviceId, newId } from './ids';
import { buildQueue, dayStart, effectiveReviews, makeScheduler, replay, type CardState, type Limits, type Queue } from './scheduler';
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
  rating: 1 | 2 | 3 | 4;
  ms: number;
  example: number;
  mode: 'srs' | 'cram';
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
  deck: DeckFile;
  cards: CardDef[];
  limits: Limits;
  queue: Queue;
}

export interface Derived {
  states: Map<string, CardState>;
  decks: DeckView[];
  cardById: Map<string, { card: CardDef; deck: DeckFile }>;
}

export function derive(snap: Snapshot, now = new Date()): Derived {
  const f = makeScheduler(snap.settings.retention);
  const lines = snap.log as LogLine[];
  const states = replay(lines, f);
  const start = dayStart(now, snap.settings.resetHour);
  const today = effectiveReviews(lines).filter((r) => new Date(r.ts) >= start);
  const cardById = new Map<string, { card: CardDef; deck: DeckFile }>();
  const decks = snap.decks.map((d) => {
    const cards = cardsForDeck(d.file);
    for (const c of cards) cardById.set(c.id, { card: c, deck: d.file });
    const o = snap.settings.limits[d.id];
    const limits: Limits = {
      newPerDay: o?.newPerDay ?? d.file.deck.newPerDay,
      reviewsPerDay: o?.reviewsPerDay ?? d.file.deck.reviewsPerDay,
    };
    const queue = buildQueue(cards, states, today, limits, {
      now,
      resetHour: snap.settings.resetHour,
      newOrder: snap.settings.newOrder,
      seed: snap.settings.deviceId + start.toISOString(),
    });
    return { deck: d.file, cards, limits, queue };
  });
  return { states, decks, cardById };
}

/** One queue for "Study all": each deck keeps its own limits. */
export function mergeQueues(views: DeckView[]): Queue {
  const q: Queue = { learning: [], review: [], new: [], laterToday: [], counts: { new: 0, learning: 0, review: 0 } };
  for (const v of views) {
    q.learning.push(...v.queue.learning);
    q.review.push(...v.queue.review);
    q.new.push(...v.queue.new);
    q.laterToday.push(...v.queue.laterToday);
    q.counts.new += v.queue.counts.new;
    q.counts.learning += v.queue.counts.learning;
    q.counts.review += v.queue.counts.review;
  }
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
