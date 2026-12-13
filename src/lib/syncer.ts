import { db } from './db';
import { GitHubError, parseRepo, RestGitHub, type GitHubApi } from './github';
import { pull, push } from './sync';
import { dexieSyncStore, getGitHubSettings } from './syncstore';
import { getAppVersion } from './version';

export type SyncState = 'off' | 'synced' | 'pending' | 'offline' | 'syncing' | 'error';

export interface SyncStatus {
  state: SyncState;
  message?: string;
  lastSync?: string;
  pending: number;
}

type Listener = (s: SyncStatus) => void;

let status: SyncStatus = { state: 'off', pending: 0 };
const listeners = new Set<Listener>();
let running: Promise<void> | null = null;
let again: { push: boolean } | null = null;

function set(s: Partial<SyncStatus>) {
  status = { ...status, ...s };
  for (const l of listeners) l(status);
}

export function onSyncStatus(l: Listener): () => void {
  listeners.add(l);
  l(status);
  return () => listeners.delete(l);
}

export function syncStatus(): SyncStatus {
  return status;
}

async function api(): Promise<{ api: GitHubApi; device: string } | null> {
  const gh = await getGitHubSettings();
  const r = gh && parseRepo(gh.repo);
  if (!gh?.token || !r) return null;
  const settings = (await db.kv.get('settings'))?.value as { deviceId?: string } | undefined;
  return { api: new RestGitHub({ ...r, branch: gh.branch || 'main', token: gh.token }), device: settings?.deviceId ?? 'device' };
}

/** Recompute the dot without talking to GitHub: pending count, offline, not set up. */
export async function refreshSyncStatus(): Promise<void> {
  const pending = await db.log.where('synced').equals(0).count();
  const meta = await dexieSyncStore.getMeta();
  const configured = (await api()) !== null;
  if (!configured) return set({ state: 'off', pending, message: undefined });
  if (status.state === 'syncing') return set({ pending });
  if (status.state === 'error') return set({ pending });
  if (typeof navigator !== 'undefined' && !navigator.onLine) return set({ state: 'offline', pending, lastSync: meta.lastSync });
  set({ state: pending ? 'pending' : 'synced', pending, lastSync: meta.lastSync, message: undefined });
}

/**
 * Pull, and with `push` also send pending reviews. Calls made while a sync runs
 * are folded into one follow-up run. `onPulled` runs when new data arrived.
 */
export function sync(opts: { push: boolean }, onPulled?: () => void | Promise<void>): Promise<void> {
  if (running) {
    again = { push: (again?.push ?? false) || opts.push };
    return running;
  }
  running = (async () => {
    try {
      const conn = await api();
      if (!conn) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        set({ state: 'offline' });
        return;
      }
      set({ state: 'syncing', message: undefined });
      const before = (await dexieSyncStore.getMeta()).headSha;
      if (opts.push) {
        await push(conn.api, dexieSyncStore, conn.device, { appVersion: getAppVersion() });
      } else {
        await pull(conn.api, dexieSyncStore);
      }
      const after = await dexieSyncStore.getMeta();
      status.state = 'synced';
      if (after.headSha !== before) await onPulled?.();
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      const msg = e instanceof GitHubError || e instanceof Error ? e.message : String(e);
      set({ state: offline ? 'offline' : 'error', message: offline ? undefined : msg });
      return;
    } finally {
      running = null;
    }
    await refreshSyncStatus();
    if (again) {
      const next = again;
      again = null;
      await sync(next, onPulled);
    }
  })();
  return running;
}

/** Clear an error so the next refresh shows the real state. */
export function clearSyncError(): void {
  if (status.state === 'error') status = { ...status, state: 'synced', message: undefined };
}
