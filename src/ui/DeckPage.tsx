import type { Derived } from '../lib/store';
import { artFor, badgeFor, Icon, Vignette } from './Art';
import { Counts } from './Home';

interface Props {
  deckId: string;
  derived: Derived;
  go: (p: string) => void;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** A deck's page: what it holds today, a Study button for all of it, and its subdecks. */
export function DeckPage({ deckId, derived, go }: Props) {
  const g = derived.groups.find((x) => x.id === deckId);
  if (!g) {
    return (
      <div class="screen">
        <div class="empty">
          <h2>No such deck</h2>
          <p>This deck is not on this device any more.</p>
          <button class="btn" onClick={() => go('/')}>Back to the library</button>
        </div>
      </div>
    );
  }
  const info = g.group.info;
  const art = artFor(g.id, info.name, info.art);
  const total = g.counts.new + g.counts.learning + g.counts.review;
  const cards = g.leaves.reduce((s, l) => s + l.cards.length, 0);
  return (
    <div class="screen deck-page">
      <header class="header">
        <button class="icon-btn" aria-label="Back to the library" onClick={() => go('/')}>
          <Icon name="back" />
        </button>
        <span class="label">Priority {g.group.priority}</span>
      </header>
      <div class="deck-hero">
        <Vignette kind={art} size={96} />
        <div>
          <h1 class="page-title">{info.name}</h1>
          {info.description && <p class="prose muted">{info.description}</p>}
          <p class="hint">
            {plural(cards, 'card')} · {g.share ? `${g.share} of today's new cards` : 'no new cards today'}
          </p>
        </div>
      </div>
      <button class="btn primary wide split" disabled={total === 0} onClick={() => go(`/study/${encodeURIComponent(g.id)}`)}>
        {total ? `Study ${info.name}` : 'All done here today'}
        {total > 0 && <span class="num">{total}</span>}
      </button>
      <div class="section-head">
        <span class="label">{plural(g.leaves.length, 'subdeck')}</span>
        <span class="legend">New · Learning · Due</span>
      </div>
      <ul class="subdecks">
        {g.leaves.map((l) => {
          const n = l.queue.counts;
          const left = n.new + n.learning + n.review;
          const name = l.id === g.id ? 'Unsorted' : l.deck.deck.name;
          return (
            <li key={l.id}>
              <button class="subdeck grain" disabled={left === 0} onClick={() => go(`/study/${encodeURIComponent(l.id)}`)} aria-label={`Study ${name}`}>
                <Vignette kind={art} size={44} badge={badgeFor(l.id, l.deck.deck.badge)} />
                <span class="name">
                  {name}
                  <small>{plural(l.cards.length, 'card')}</small>
                </span>
                <Counts n={n.new} l={n.learning} r={n.review} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
