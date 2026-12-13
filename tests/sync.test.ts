import { describe, expect, it } from 'vitest';
import sample from '../src/data/sample-deck.json';
import type { GitHubApi, NewTreeEntry, TreeEntry } from '../src/lib/github';
import type { DeckFile, LogLine, ReviewLine } from '../src/lib/schema';
import { deckIdForPath, emptyMeta, lineId, parseJsonl, pull, push, type SyncMeta, type SyncStore } from '../src/lib/sync';

/** In-memory Git: commits are path→content maps. */
class FakeGitHub implements GitHubApi {
  blobs = new Map<string, string>();
  trees = new Map<string, Map<string, string>>(); // tree sha → path → blob sha
  commits = new Map<string, { tree: string; parent?: string; message: string }>();
  head: string;
  calls: string[] = [];
  private n = 0;
  /** Called once before the next updateHead, to simulate another device pushing. */
  beforeUpdate?: () => void;

  constructor(files: Record<string, string>) {
    this.head = this.commitFiles(files, 'init');
  }
  private id(p: string) {
    return `${p}${++this.n}`;
  }
  /** Content-addressed, like Git: same text, same sha. */
  private blob(text: string) {
    for (const [sha, t] of this.blobs) if (t === text) return sha;
    const id = this.id('b');
    this.blobs.set(id, text);
    return id;
  }
  files(sha = this.head): Record<string, string> {
    const t = this.trees.get(this.commits.get(sha)!.tree)!;
    return Object.fromEntries([...t].map(([p, b]) => [p, this.blobs.get(b)!]));
  }
  commitFiles(files: Record<string, string>, message: string, parent?: string) {
    const t = new Map(Object.entries(files).map(([p, c]) => [p, this.blob(c)]));
    const tid = this.id('t');
    this.trees.set(tid, t);
    const c = this.id('c');
    this.commits.set(c, { tree: tid, parent, message });
    return c;
  }
  /** Another writer (Claude, another device) commits directly to main. */
  externalCommit(change: Record<string, string | null>) {
    const files = this.files();
    for (const [p, c] of Object.entries(change)) {
      if (c === null) delete files[p];
      else files[p] = c;
    }
    this.head = this.commitFiles(files, 'external', this.head);
  }
  async headSha() { this.calls.push('head'); return this.head; }
  async commitTree(sha: string) { return this.commits.get(sha)!.tree; }
  async tree(sha: string): Promise<TreeEntry[]> {
    this.calls.push('tree');
    return [...this.trees.get(sha)!].map(([path, s]) => ({ path, sha: s, type: 'blob' as const, mode: '100644' }));
  }
  async blobText(sha: string) { this.calls.push(`blob:${sha}`); return this.blobs.get(sha)!; }
  async createBlob(text: string) { return this.blob(text); }
  async createTree(base: string, entries: NewTreeEntry[]) {
    const t = new Map(this.trees.get(base)!);
    for (const e of entries) t.set(e.path, e.sha);
    const id = this.id('t');
    this.trees.set(id, t);
    return id;
  }
  async createCommit(message: string, tree: string, parent: string) {
    const c = this.id('c');
    this.commits.set(c, { tree, parent, message });
    return c;
  }
  async updateHead(sha: string) {
    if (this.beforeUpdate) {
      const f = this.beforeUpdate;
      this.beforeUpdate = undefined;
      f();
    }
    if (this.commits.get(sha)!.parent !== this.head) return false;
    this.head = sha;
    return true;
  }
}

class MemoryStore implements SyncStore {
  meta: SyncMeta = emptyMeta();
  log = new Map<string, { line: LogLine; synced: boolean }>();
  decks = new Map<string, { path: string; deck: DeckFile }>();
  async getMeta() { return structuredClone(this.meta); }
  async setMeta(m: SyncMeta) { this.meta = structuredClone(m); }
  async pendingLines() { return [...this.log.values()].filter((x) => !x.synced).map((x) => x.line); }
  async markSynced(ids: string[]) { for (const id of ids) { const x = this.log.get(id); if (x) x.synced = true; } }
  async saveRemoteLines(lines: LogLine[]) { for (const l of lines) this.log.set(lineId(l), { line: l, synced: true }); }
  async putRemoteDeck(path: string, deck: DeckFile) { this.decks.set(deck.deck.id, { path, deck }); }
  async removeRemoteDecksExcept(paths: string[]) { for (const [id, d] of this.decks) if (!paths.includes(d.path)) this.decks.delete(id); }
  add(line: LogLine) { this.log.set(lineId(line), { line, synced: false }); }
}

let k = 0;
const rev = (device: string, ts = '2026-12-13T03:00:00.000Z'): ReviewLine => ({
  id: `r_${device}_${++k}`, cardId: 'n_clamber:cloze', ts, rating: 3, ms: 4000, example: 0, mode: 'srs', device, app: 'test',
});
const deckText = JSON.stringify(sample);

describe('pull', () => {
  it('maps deck paths to deck ids, subfolders included', () => {
    expect(deckIdForPath('decks/sample.json')).toBe('sample');
    expect(deckIdForPath('decks/vocabulary/_deck.json')).toBe('vocabulary');
    expect(deckIdForPath('decks/vocabulary/verbs.json')).toBe('vocabulary/verbs');
    expect(deckIdForPath('decks/a/b/c.json')).toBeNull();
  });

  it('loads a deck file Claude adds in a subfolder, with its _deck.json, and flags a path that disagrees with the id', async () => {
    const gh = new FakeGitHub({ 'decks/sample.json': deckText });
    const store = new MemoryStore();
    await pull(gh, store);
    const verbs = { ...sample, deck: { id: 'vocabulary/verbs', name: 'Verbs', badge: 'verbs' }, notes: sample.notes.slice(0, 2).map((n) => ({ ...n, id: `${n.id}_v` })) };
    gh.externalCommit({
      'decks/vocabulary/_deck.json': JSON.stringify({ schema: 2, deck: { id: 'vocabulary', name: 'Vocabulary', priority: 1, art: 'vocabulary' } }),
      'decks/vocabulary/verbs.json': JSON.stringify(verbs),
      'decks/vocabulary/nouns.json': JSON.stringify({ ...verbs, deck: { id: 'vocabulary/verbz', name: 'Nouns' } }),
      'decks/vocabulary/deeper/x.json': JSON.stringify(verbs),
    });
    await pull(gh, store);
    expect(store.decks.get('vocabulary/verbs')?.path).toBe('decks/vocabulary/verbs.json');
    expect(store.decks.get('vocabulary')?.deck.notes).toEqual([]);
    expect(store.decks.has('vocabulary/verbz')).toBe(false);
    expect(store.meta.problems['decks/vocabulary/nouns.json']).toMatch(/needs "vocabulary\/nouns"/);
    expect(Object.keys(store.meta.blobs)).not.toContain('decks/vocabulary/deeper/x.json');
  });

  it('loads decks and every device log, and stops early when main has not moved', async () => {
    const other = rev('laptop-a');
    const gh = new FakeGitHub({ 'README.md': '#', 'decks/sample.json': deckText, 'reviews/laptop-a/2026-12.jsonl': JSON.stringify(other) + '\n' });
    const store = new MemoryStore();
    const r = await pull(gh, store);
    expect(r.decks).toBe(1);
    expect(store.decks.has('sample')).toBe(true);
    expect(store.log.get(other.id)?.synced).toBe(true);

    gh.calls = [];
    expect((await pull(gh, store)).changed).toBe(false);
    expect(gh.calls).not.toContain('tree');
  });

  it('downloads only files whose blob changed', async () => {
    const gh = new FakeGitHub({ 'decks/sample.json': deckText, 'reviews/laptop-a/2026-12.jsonl': JSON.stringify(rev('laptop-a')) + '\n' });
    const store = new MemoryStore();
    await pull(gh, store);
    const newDeck = { ...sample, deck: { ...sample.deck, id: 'movement', name: 'Movement' } };
    gh.externalCommit({ 'decks/movement.json': JSON.stringify(newDeck) });
    gh.calls = [];
    await pull(gh, store);
    expect(gh.calls.filter((c) => c.startsWith('blob:'))).toHaveLength(1);
    expect(store.decks.has('movement')).toBe(true);
  });

  it('keeps the previous deck version when a new one fails validation, and names the file', async () => {
    const gh = new FakeGitHub({ 'decks/sample.json': deckText });
    const store = new MemoryStore();
    await pull(gh, store);
    gh.externalCommit({ 'decks/sample.json': JSON.stringify({ ...sample, schema: 7 }) });
    await pull(gh, store);
    expect(store.decks.get('sample')?.deck.schema).toBe(2);
    expect(store.meta.problems['decks/sample.json']).toMatch(/unsupported schema version 7/);
    // Fixed upstream: loads and clears the problem.
    gh.externalCommit({ 'decks/sample.json': deckText.replace('Sample deck', 'Sample deck 2') });
    await pull(gh, store);
    expect(store.decks.get('sample')?.deck.deck.name).toBe('Sample deck 2');
    expect(store.meta.problems['decks/sample.json']).toBeUndefined();
  });

  it('removes a deck whose file was deleted', async () => {
    const gh = new FakeGitHub({ 'decks/sample.json': deckText });
    const store = new MemoryStore();
    await pull(gh, store);
    gh.externalCommit({ 'decks/sample.json': null });
    await pull(gh, store);
    expect(store.decks.size).toBe(0);
  });
});

describe('push', () => {
  it('writes pending lines to this device’s monthly files in one commit', async () => {
    const gh = new FakeGitHub({ 'README.md': '#' });
    const store = new MemoryStore();
    store.add(rev('phone-a', '2026-11-30T23:00:00.000Z'));
    store.add(rev('phone-a', '2026-12-01T01:00:00.000Z'));
    store.add({ type: 'undo', target: 'r_x', id: 'u_1', ts: '2026-12-02T00:00:00.000Z' });
    const before = gh.head;
    const r = await push(gh, store, 'phone-a');
    expect(r.pushed).toBe(3);
    expect(gh.commits.get(gh.head)!.parent).toBe(before);
    const files = gh.files();
    expect(parseJsonl(files['reviews/phone-a/2026-11.jsonl']!).lines).toHaveLength(1);
    expect(parseJsonl(files['reviews/phone-a/2026-12.jsonl']!).lines).toHaveLength(2);
    expect(await store.pendingLines()).toHaveLength(0);
    // Nothing pending: no new commit.
    const head = gh.head;
    expect((await push(gh, store, 'phone-a')).pushed).toBe(0);
    expect(gh.head).toBe(head);
  });

  it('appends to an existing file without duplicating lines', async () => {
    const old = rev('phone-a');
    const gh = new FakeGitHub({ 'reviews/phone-a/2026-12.jsonl': JSON.stringify(old) + '\n' });
    const store = new MemoryStore();
    store.add(old); // e.g. pushed but not marked before the app closed
    store.add(rev('phone-a'));
    await push(gh, store, 'phone-a');
    expect(parseJsonl(gh.files()['reviews/phone-a/2026-12.jsonl']!).lines).toHaveLength(2);
  });

  it('rebuilds the commit on the new head when main moved, losing nothing', async () => {
    const gh = new FakeGitHub({ 'README.md': '#' });
    const store = new MemoryStore();
    const mine = rev('phone-a');
    store.add(mine);
    const laptop = rev('laptop-a');
    gh.beforeUpdate = () => gh.externalCommit({ 'reviews/laptop-a/2026-12.jsonl': JSON.stringify(laptop) + '\n' });
    await push(gh, store, 'phone-a');
    const files = gh.files();
    expect(files['reviews/laptop-a/2026-12.jsonl']).toBeDefined();
    expect(parseJsonl(files['reviews/phone-a/2026-12.jsonl']!).lines.map(lineId)).toEqual([mine.id]);
    expect(store.log.get(laptop.id)?.synced).toBe(true);
    expect(store.log.get(mine.id)?.synced).toBe(true);
  });

  it('merges phone and laptop logs on both devices', async () => {
    const gh = new FakeGitHub({ 'decks/sample.json': deckText });
    const phone = new MemoryStore();
    const laptop = new MemoryStore();
    const p1 = rev('phone-a');
    const l1 = rev('laptop-a');
    phone.add(p1);
    laptop.add(l1);
    await push(gh, phone, 'phone-a');
    await push(gh, laptop, 'laptop-a');
    await pull(gh, phone);
    for (const s of [phone, laptop]) {
      expect([...s.log.keys()].sort()).toEqual([l1.id, p1.id].sort());
    }
  });
});
