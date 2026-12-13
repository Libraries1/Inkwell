import type { GitHubApi, NewTreeEntry, TreeEntry } from './github';
import { describeError, LogLineSchema, parseDeckFile, type DeckFile, type LogLine } from './schema';

/** What sync reads and writes on the device; Dexie in the app, memory in tests. */
export interface SyncStore {
  getMeta(): Promise<SyncMeta>;
  setMeta(meta: SyncMeta): Promise<void>;
  /** Log lines not yet confirmed on GitHub. */
  pendingLines(): Promise<LogLine[]>;
  markSynced(ids: string[]): Promise<void>;
  /** Store lines read from GitHub as synced; existing ids are marked synced. */
  saveRemoteLines(lines: LogLine[]): Promise<void>;
  putRemoteDeck(path: string, deck: DeckFile): Promise<void>;
  /** Remove decks that came from GitHub files no longer in the repository. */
  removeRemoteDecksExcept(paths: string[]): Promise<void>;
}

export interface SyncMeta {
  /** Commit of main at the last successful pull. */
  headSha?: string;
  /** Blob sha per tracked path at that commit. */
  blobs: Record<string, string>;
  /** Files that failed validation, by path. */
  problems: Record<string, string>;
  lastSync?: string;
}

export const emptyMeta = (): SyncMeta => ({ blobs: {}, problems: {} });

/** decks/<id>.json, decks/<deck>/_deck.json (deck info) and decks/<deck>/<subdeck>.json. */
const DECK_RE = /^decks\/(?:[^/]+\/)?[^/]+\.json$/;
const REVIEW_RE = /^reviews\/[^/]+\/\d{4}-\d{2}\.jsonl$/;

/** The deck id a deck file's path implies: the path is the id. */
export function deckIdForPath(path: string): string | null {
  const m = path.match(/^decks\/(?:([^/]+)\/)?([^/]+)\.json$/);
  if (!m) return null;
  const [, folder, name] = m;
  if (!folder) return name!;
  return name === '_deck' ? folder : `${folder}/${name}`;
}

export function lineId(l: LogLine): string {
  return 'type' in l ? (l.id ?? `u_${l.target}`) : l.id;
}

export function parseJsonl(text: string): { lines: LogLine[]; bad: number } {
  const lines: LogLine[] = [];
  let bad = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    try {
      const r = LogLineSchema.safeParse(JSON.parse(raw));
      if (r.success) lines.push(r.data);
      else bad++;
    } catch {
      bad++;
    }
  }
  return { lines, bad };
}

export function reviewPath(device: string, ts: string): string {
  return `reviews/${device}/${ts.slice(0, 7)}.jsonl`;
}

export interface PullResult {
  changed: boolean;
  decks: number;
  lines: number;
  headSha: string;
  tree: TreeEntry[];
  treeSha: string;
}

/**
 * Pull: if main moved since the last sync, download only files whose blob changed,
 * validate decks (a failing file keeps its previous version), and merge every device's log.
 */
export async function pull(api: GitHubApi, store: SyncStore): Promise<PullResult> {
  const meta = await store.getMeta();
  const head = await api.headSha();
  const treeSha = await api.commitTree(head);
  if (meta.headSha === head) {
    return { changed: false, decks: 0, lines: 0, headSha: head, tree: [], treeSha };
  }
  const tree = await api.tree(treeSha);
  const blobs: Record<string, string> = {};
  const problems: Record<string, string> = { ...meta.problems };
  const deckPaths: string[] = [];
  let decks = 0;
  let lines = 0;

  for (const e of tree) {
    if (e.type !== 'blob') continue;
    const isDeck = DECK_RE.test(e.path);
    const isLog = REVIEW_RE.test(e.path);
    if (!isDeck && !isLog) continue;
    if (isDeck) deckPaths.push(e.path);
    if (meta.blobs[e.path] === e.sha) {
      blobs[e.path] = e.sha;
      continue;
    }
    const text = await api.blobText(e.sha);
    if (isDeck) {
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch (err) {
        problems[e.path] = `not valid JSON (${err instanceof Error ? err.message : String(err)})`;
        // Keep the old sha so the file is retried once it changes again.
        if (meta.blobs[e.path]) blobs[e.path] = meta.blobs[e.path]!;
        continue;
      }
      const p = parseDeckFile(data);
      const expected = deckIdForPath(e.path);
      const error = !p.ok ? p.error : p.value.deck.id !== expected ? `deck.id is "${p.value.deck.id}" but this path needs "${expected}"` : null;
      if (error || !p.ok) {
        problems[e.path] = error ?? 'invalid';
        if (meta.blobs[e.path]) blobs[e.path] = meta.blobs[e.path]!;
        continue;
      }
      delete problems[e.path];
      await store.putRemoteDeck(e.path, p.value);
      decks++;
    } else {
      const parsed = parseJsonl(text);
      if (parsed.bad) problems[e.path] = `${parsed.bad} line(s) could not be read and were skipped`;
      else delete problems[e.path];
      await store.saveRemoteLines(parsed.lines);
      lines += parsed.lines.length;
    }
    blobs[e.path] = e.sha;
  }

  for (const p of Object.keys(problems)) if (!tree.some((e) => e.path === p)) delete problems[p];
  await store.removeRemoteDecksExcept(deckPaths);
  await store.setMeta({ ...meta, headSha: head, blobs, problems, lastSync: new Date().toISOString() });
  return { changed: true, decks, lines, headSha: head, tree, treeSha };
}

export interface PushResult {
  pushed: number;
  commit?: string;
}

/**
 * Push: append pending lines to this device's monthly log files in one commit
 * (blobs → tree → commit → move main). If main moved meanwhile, pull and rebuild.
 */
export async function push(api: GitHubApi, store: SyncStore, device: string, opts: { attempts?: number; appVersion?: string } = {}): Promise<PushResult> {
  const attempts = opts.attempts ?? 4;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const pulled = await pull(api, store);
    const pending = await store.pendingLines();
    if (pending.length === 0) return { pushed: 0 };

    const tree = pulled.changed ? pulled.tree : await api.tree(pulled.treeSha);
    const shaByPath = new Map(tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));

    // Group by target file. Only this device writes its own files, so appending cannot lose data.
    const byPath = new Map<string, LogLine[]>();
    for (const l of pending) {
      const ts = l.ts ?? new Date().toISOString();
      const path = reviewPath(device, ts);
      const list = byPath.get(path) ?? [];
      list.push(l);
      byPath.set(path, list);
    }

    const entries: NewTreeEntry[] = [];
    const sent: string[] = [];
    for (const [path, lines] of byPath) {
      const oldSha = shaByPath.get(path);
      const old = oldSha ? await api.blobText(oldSha) : '';
      const present = new Set(parseJsonl(old).lines.map(lineId));
      const fresh = lines.filter((l) => !present.has(lineId(l)));
      sent.push(...lines.map(lineId));
      if (fresh.length === 0) continue;
      const body = (old && !old.endsWith('\n') ? `${old}\n` : old) + fresh.map((l) => JSON.stringify(l)).join('\n') + '\n';
      entries.push({ path, mode: '100644', type: 'blob', sha: await api.createBlob(body) });
    }

    if (entries.length === 0) {
      await store.markSynced(sent);
      return { pushed: 0 };
    }

    const newTree = await api.createTree(pulled.treeSha, entries);
    const n = sent.length;
    const commit = await api.createCommit(`reviews: ${device}, ${n} line${n === 1 ? '' : 's'}${opts.appVersion ? ` (app ${opts.appVersion})` : ''}`, newTree, pulled.headSha);
    if (await api.updateHead(commit)) {
      await store.markSynced(sent);
      // Our own commit only touched our files; record it as synced so the next pull skips it.
      const meta = await store.getMeta();
      const blobs = { ...meta.blobs };
      for (const e of entries) blobs[e.path] = e.sha;
      await store.setMeta({ ...meta, headSha: commit, blobs, lastSync: new Date().toISOString() });
      return { pushed: n, commit };
    }
    // main moved: loop pulls the new head and rebuilds the commit on it.
  }
  throw new Error('GitHub kept changing during sync. Try again in a moment.');
}

export { describeError };
