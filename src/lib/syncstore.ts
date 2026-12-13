import { db, type StoredLog } from './db';
import { hashString } from './ids';
import type { DeckFile, LogLine } from './schema';
import { emptyMeta, lineId, type SyncMeta, type SyncStore } from './sync';

export interface GitHubSettings {
  /** "owner/name" of the data repository. */
  repo: string;
  branch: string;
  token: string;
}

/** Token and repository live in their own key, never in exports. */
export async function getGitHubSettings(): Promise<GitHubSettings | null> {
  return ((await db.kv.get('github'))?.value as GitHubSettings | undefined) ?? null;
}

export async function setGitHubSettings(s: GitHubSettings | null): Promise<void> {
  if (s) await db.kv.put({ key: 'github', value: s });
  else await db.kv.delete('github');
}

export async function resetSyncMeta(): Promise<void> {
  await db.kv.delete('syncMeta');
}

export const dexieSyncStore: SyncStore = {
  async getMeta() {
    return ((await db.kv.get('syncMeta'))?.value as SyncMeta | undefined) ?? emptyMeta();
  },
  async setMeta(meta) {
    await db.kv.put({ key: 'syncMeta', value: meta });
  },
  async pendingLines() {
    const rows = await db.log.where('synced').equals(0).toArray();
    return rows.map(({ synced: _s, ...l }) => l as LogLine);
  },
  async markSynced(ids) {
    await db.transaction('rw', db.log, async () => {
      for (const id of ids) await db.log.update(id, { synced: 1 });
    });
  },
  async saveRemoteLines(lines) {
    if (!lines.length) return;
    await db.log.bulkPut(lines.map((l) => ({ ...l, id: lineId(l), synced: 1 }) as StoredLog));
  },
  async putRemoteDeck(path, deck: DeckFile) {
    await db.decks.put({ id: deck.deck.id, file: deck, source: 'github', path, hash: hashString(JSON.stringify(deck)), loadedAt: new Date().toISOString() });
  },
  async removeRemoteDecksExcept(paths) {
    const keep = new Set(paths);
    const gone = (await db.decks.toArray()).filter((d) => d.source === 'github' && d.path && !keep.has(d.path));
    await db.decks.bulkDelete(gone.map((d) => d.id));
  },
};
