import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { requestPersistence } from '../lib/db';
import type { Settings as S } from '../lib/schema';
import { derive, loadSnapshot, updateSettings, type Snapshot } from '../lib/store';
import { Home } from './Home';
import { Settings } from './Settings';
import { Study } from './Study';

function currentPath(): string {
  return location.hash.replace(/^#/, '') || '/';
}

export function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState(currentPath());
  const [tick, setTick] = useState(0);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSnap(await loadSnapshot());
      setTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
    void requestPersistence().then(setPersisted);
    const onHash = () => setPath(currentPath());
    window.addEventListener('hashchange', onHash);
    // Counts depend on the clock: refresh when the app comes back to the foreground.
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const derived = useMemo(() => (snap ? derive(snap) : null), [snap, tick]);

  const go = useCallback((p: string) => {
    location.hash = p;
  }, []);

  const save = useCallback(async (s: S) => {
    await updateSettings(s);
    setSnap((cur) => (cur ? { ...cur, settings: s } : cur));
  }, []);

  if (error) {
    return (
      <div class="screen">
        <div class="banner">Inkwell could not open its local database: {error}</div>
      </div>
    );
  }
  if (!snap || !derived) return <div class="screen" />;

  const study = path.match(/^\/study\/([^/]+)$/);
  if (study?.[1]) {
    return <Study key={study[1]} deckId={decodeURIComponent(study[1])} derived={derived} settings={snap.settings} refresh={refresh} saveSettings={save} go={go} />;
  }
  if (path === '/settings') {
    return <Settings settings={snap.settings} derived={derived} save={save} refresh={refresh} go={go} persisted={persisted} />;
  }
  return <Home derived={derived} problems={snap.problems} go={go} persisted={persisted} />;
}
