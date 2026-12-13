import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../lib/schema';
import type { Derived, Problem } from '../lib/store';
import { mergeQueues } from '../lib/store';
import { artFor, Icon, Logo, Raven, Vignette, type Mood } from './Art';
import { SyncDot, useSyncStatus } from './SyncDot';
import { TabBar } from './TabBar';

let waved = false; // the raven waves once per visit

export function Counts({ n, l, r }: { n: number; l: number; r: number }) {
  const c = (v: number, cls: string, name: string) => (
    <span class={`${cls} ${v ? '' : 'zero'}`} aria-label={`${v} ${name}`}>
      <i />
      <span class="num">{v}</span>
    </span>
  );
  return (
    <span class="counts">
      {c(n, 'n', 'new')}
      {c(l, 'l', 'learning')}
      {c(r, 'r', 'due')}
    </span>
  );
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function summary(n: number, l: number, r: number): string {
  if (n + l + r === 0) return 'Nothing is due. Come back tomorrow, or rest the quill.';
  const minutes = Math.max(5, Math.ceil(((r + l) * 10 + n * 25) / 60 / 5) * 5);
  const parts = [r + l ? plural(r + l, 'review') : '', n ? plural(n, 'new card') : ''].filter(Boolean);
  return `${parts.join(' and ')} wait for you, about ${minutes} minutes.`;
}

interface Props {
  derived: Derived;
  problems: Problem[];
  settings: Settings;
  streak: number;
  path: string;
  go: (p: string) => void;
  persisted: boolean | null;
  runSync: (push: boolean) => Promise<void>;
}

export function Home({ derived, problems, settings, streak, path, go, persisted, runSync }: Props) {
  const sync = useSyncStatus();
  const all = mergeQueues(derived.decks).counts;
  const total = all.new + all.learning + all.review;
  const [mood, setMood] = useState<Mood>(waved ? 'idle' : 'hello');
  useEffect(() => {
    if (waved) return;
    waved = true;
    const t = setTimeout(() => setMood('idle'), 2200);
    return () => clearTimeout(t);
  }, []);
  const showRaven = settings.companion !== 'off';

  return (
    <div class="screen tabs">
      <header class="header">
        <div class="brand">
          <Logo size={38} />
          <span class="wordmark">Inkwell</span>
        </div>
        <div class="status">
          {streak > 0 && (
            <span class="icon-btn streak" role="img" aria-label={`${streak} days in a row`} title={`${streak} days in a row`}>
              <Icon name="candle" size={22} />
              <span class="num">{streak}</span>
            </span>
          )}
          <SyncDot onClick={() => void runSync(true)} />
        </div>
      </header>

      {problems.map((p) => (
        <div class="banner" key={p.file} role="alert">
          <span>
            <b>{p.file}</b> could not be loaded{p.file.startsWith('decks/') ? '; the previous version is kept' : ''}. {p.error}
          </span>
        </div>
      ))}
      {sync.state === 'error' && sync.message && (
        <div class="banner" role="alert">
          <span>
            <b>Sync failed.</b> {sync.message}
          </span>
        </div>
      )}
      {persisted === false && <div class="notice">Add Inkwell to your home screen so the browser keeps your reviews safe.</div>}

      <div class="greeting panel grain">
        {showRaven ? <Raven mood={mood} size={84} /> : <span style={{ width: '0.5rem' }} />}
        <div class="greeting-text">
          <span class="label">{greeting()}</span>
          <p>{summary(all.new, all.learning, all.review)}</p>
        </div>
      </div>

      <button class="btn primary wide split" disabled={total === 0} onClick={() => go('/study/all')}>
        {total ? 'Study everything' : 'All done for today'}
        {total > 0 && <span class="num">{total}</span>}
      </button>

      {derived.groups.length === 0 ? (
        <div class="empty">
          {showRaven && <Raven mood="thinking" size={96} />}
          <h2>An empty shelf</h2>
          <p>No decks yet. Connect GitHub sync or import a deck file in Settings, and your library appears here.</p>
          <button class="btn" onClick={() => go('/settings')}>
            Open Settings
          </button>
        </div>
      ) : (
        <>
          <div class="section-head">
            <span class="label">Library · {plural(derived.groups.length, 'deck')}</span>
            <span class="legend">New · Learning · Due</span>
          </div>
          <ul class="tiles">
            {derived.groups.map((g) => {
              const info = g.group.info;
              const subs = g.leaves.filter((l) => l.id !== g.id).length;
              return (
                <li key={g.id}>
                  <button
                    class="tile grain"
                    onClick={() => go(g.group.nested ? `/deck/${g.id}` : `/study/${g.id}`)}
                    aria-label={g.group.nested ? `Open ${info.name}, ${plural(subs, 'subdeck')}` : `Study ${info.name}`}
                  >
                    <Vignette kind={artFor(g.id, info.name, info.art)} size={64} />
                    <span class="name">{info.name}</span>
                    {g.group.nested && <span class="sub">{plural(subs, 'subdeck')}</span>}
                    <Counts n={g.counts.new} l={g.counts.learning} r={g.counts.review} />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <TabBar path={path} go={go} />
    </div>
  );
}
