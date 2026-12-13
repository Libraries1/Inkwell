import { useEffect, useState } from 'preact/hooks';
import { onSyncStatus, type SyncStatus } from '../lib/syncer';
import { Seal, type SealState } from './Art';

const LABEL: Record<SyncStatus['state'], string> = {
  off: 'Sync is not set up',
  synced: 'Synced',
  pending: 'Changes waiting to sync',
  offline: 'Offline; will sync later',
  syncing: 'Syncing…',
  error: 'Sync error',
};

export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState<SyncStatus>({ state: 'off', pending: 0 });
  useEffect(() => onSyncStatus(setS), []);
  return s;
}

function sealFor(state: SyncStatus['state']): SealState {
  if (state === 'syncing' || state === 'pending') return 'pending';
  if (state === 'error') return 'error';
  if (state === 'offline') return 'offline';
  return 'synced';
}

/** The wax seal: pressed when synced, half-pressed while changes wait, cracked on error, grey offline. */
export function SyncDot({ onClick }: { onClick: () => void }) {
  const s = useSyncStatus();
  if (s.state === 'off') return null;
  const label = `${LABEL[s.state]}${s.pending && s.state !== 'synced' ? ` (${s.pending})` : ''}`;
  return (
    <button class={`icon-btn sync-${s.state}`} aria-label={`${label}. Sync now`} title={label} onClick={onClick}>
      <Seal state={sealFor(s.state)} size={26} />
    </button>
  );
}
