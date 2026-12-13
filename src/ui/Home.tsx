import type { Derived, Problem } from '../lib/store';
import { mergeQueues } from '../lib/store';

function Count({ n, cls }: { n: number; cls: string }) {
  return <span class={n ? cls : 'zero'}>{n}</span>;
}

export function Home({ derived, problems, go, persisted }: { derived: Derived; problems: Problem[]; go: (p: string) => void; persisted: boolean | null }) {
  const all = mergeQueues(derived.decks).counts;
  const anything = all.new + all.learning + all.review > 0;
  return (
    <div class="screen">
      <div class="topbar">
        <h1>Inkwell</h1>
        <button class="icon-btn" aria-label="Settings" onClick={() => go('/settings')}>
          ⚙
        </button>
      </div>
      {problems.map((p) => (
        <div class="banner" key={p.file}>
          <b>{p.file}</b> could not be loaded: {p.error}
        </div>
      ))}
      {persisted === false && (
        <div class="notice">Add Inkwell to your home screen so the browser keeps your reviews safe.</div>
      )}
      {derived.decks.length === 0 ? (
        <div class="notice">No decks yet. Import a deck file in Settings.</div>
      ) : (
        <>
          <div class="legend">
            <span style={{ color: 'var(--new)' }}>New</span>
            <span style={{ color: 'var(--learn)' }}>Learning</span>
            <span style={{ color: 'var(--review)' }}>Review</span>
          </div>
          <ul class="decks">
            {derived.decks.map((d) => (
              <li key={d.deck.deck.id}>
                <button class="deck" onClick={() => go(`/study/${d.deck.deck.id}`)}>
                  <span class="name">
                    {d.deck.deck.name}
                    <span class="desc">{d.cards.length} cards</span>
                  </span>
                  <span class="counts">
                    <Count n={d.queue.counts.new} cls="n" />
                    <Count n={d.queue.counts.learning} cls="l" />
                    <Count n={d.queue.counts.review} cls="r" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div class="spacer" />
      <div class="bottom">
        <button class="btn primary wide show" disabled={!anything} onClick={() => go('/study/all')}>
          {anything ? 'Study all' : 'All done for today'}
        </button>
      </div>
    </div>
  );
}
