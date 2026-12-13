import { useEffect, useState } from 'preact/hooks';
import { onSyncStatus, type SyncStatus } from '../lib/syncer';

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

export function SyncDot({ onClick }: { onClick: () => void }) {
  const s = useSyncStatus();
  if (s.state === 'off') return null;
  const label = `${LABEL[s.state]}${s.pending && s.state !== 'synced' ? ` (${s.pending})` : ''}`;
  return (
    <button class="icon-btn" aria-label={`${label}. Sync now`} title={label} onClick={onClick}>
      <span class={`dot dot-${s.state}`} />
    </button>
  );
}
