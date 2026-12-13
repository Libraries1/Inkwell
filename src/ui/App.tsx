import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { requestPersistence } from '../lib/db';
import type { Settings as S } from '../lib/schema';
import { derive, loadSnapshot, streakDays, updateSettings, type Snapshot } from '../lib/store';
import { refreshSyncStatus, sync } from '../lib/syncer';
import { DeckPage } from './DeckPage';
import { Home } from './Home';
import { Settings } from './Settings';
import { Splash, useSplash } from './Splash';
import { Study } from './Study';
import { applyTheme } from './theme';
import { Welcome } from './Welcome';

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

  /** Sync with GitHub; reload local data when the pull brought anything new. */
  const runSync = useCallback(
    async (push: boolean) => {
      await sync({ push }, refresh);
      await refreshSyncStatus();
    },
    [refresh],
  );

  useEffect(() => {
    void refresh().then(() => runSync(true));
    void requestPersistence().then(setPersisted);
    const onHash = () => setPath(currentPath());
    window.addEventListener('hashchange', onHash);
    // Counts depend on the clock: refresh when the app comes back to the foreground.
    // Pull on return, push on leaving the app.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh().then(() => runSync(false));
      else void runSync(true);
    };
    const onOnline = () => void runSync(true);
    const onOffline = () => void refreshSyncStatus();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Session end: leaving the study screen pushes the reviews just made.
  const [prevPath, setPrevPath] = useState(path);
  useEffect(() => {
    if (prevPath.startsWith('/study/') && !path.startsWith('/study/')) void runSync(true);
    setPrevPath(path);
  }, [path]);

  const derived = useMemo(() => (snap ? derive(snap) : null), [snap, tick]);
  const streak = useMemo(() => (snap ? streakDays(snap.log, snap.settings.resetHour) : 0), [snap, tick]);
  const splash = useSplash();

  // Paint the chosen theme, contrast and text size.
  const look = snap ? `${snap.settings.theme}|${snap.settings.highContrast}|${snap.settings.textScale}` : '';
  useEffect(() => {
    if (snap) applyTheme(snap.settings.theme, snap.settings.highContrast, snap.settings.textScale);
  }, [look]);

  const go = useCallback((p: string) => {
    location.hash = p;
  }, []);

  const save = useCallback(async (s: S) => {
    await updateSettings(s);
    setSnap((cur) => (cur ? { ...cur, settings: s } : cur));
  }, []);

  // Keep the pending count on the dot current after each grade or undo.
  useEffect(() => {
    void refreshSyncStatus();
  }, [snap]);

  if (error) {
    return (
      <div class="screen">
        <div class="empty">
          <h2>The inkwell is stuck</h2>
          <p>Inkwell could not open its local database: {error}</p>
          <p>Close other Inkwell tabs and reload. If you are in a private window, open Inkwell in a normal one.</p>
          <button class="btn primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
  if (!snap || !derived) return <div class="screen" />;

  const view = screen();
  return (
    <>
      {view}
      {splash && <Splash />}
    </>
  );

  function screen() {
  if (!snap || !derived) return null;
  if (!snap.settings.welcomed) return <Welcome settings={snap.settings} save={save} />;

  const deck = path.match(/^\/deck\/([^/]+)$/);
  if (deck?.[1]) return <DeckPage deckId={decodeURIComponent(deck[1])} derived={derived} go={go} />;
  const study = path.match(/^\/study\/(.+)$/);
  if (study?.[1]) {
    return <Study key={study[1]} deckId={decodeURIComponent(study[1])} derived={derived} settings={snap.settings} refresh={refresh} saveSettings={save} go={go} />;
  }
  if (path === '/settings') {
    return <Settings settings={snap.settings} derived={derived} save={save} refresh={refresh} go={go} persisted={persisted} runSync={runSync} path={path} />;
  }
  return <Home derived={derived} problems={snap.problems} settings={snap.settings} streak={streak} path={path} go={go} persisted={persisted} runSync={runSync} />;
  }
}
