import Dexie, { type EntityTable } from 'dexie';
import type { DeckFile, LogLine, Settings } from './schema';

export interface StoredDeck {
  id: string;
  file: DeckFile;
  /** Where the deck came from: the bundled sample, a file import, or (phase 2) GitHub. */
  source: 'sample' | 'import' | 'github';
  /** Content hash of the file, to skip reloading an unchanged sample. */
  hash: string;
  loadedAt: string;
  /** Path in the data repository, for decks pulled from GitHub. */
  path?: string;
}

export type StoredLog = LogLine & {
  /** Key for every line, review or undo. */
  id: string;
  /** 0 until a sync pushes the line (phase 2). */
  synced: 0 | 1;
};

export interface KV {
  key: string;
  value: unknown;
}

export class InkwellDB extends Dexie {
  decks!: EntityTable<StoredDeck, 'id'>;
  log!: EntityTable<StoredLog, 'id'>;
  kv!: EntityTable<KV, 'key'>;

  constructor(name = 'inkwell') {
    super(name);
    this.version(1).stores({
      decks: 'id',
      log: 'id, cardId, ts, synced',
      kv: 'key',
    });
  }
}

export const db = new InkwellDB();

export async function getSettingsRaw(): Promise<Partial<Settings> | undefined> {
  return (await db.kv.get('settings'))?.value as Partial<Settings> | undefined;
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.kv.put({ key: 'settings', value: s });
}

/** Ask the browser not to evict our data (matters most on iPhone). */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
