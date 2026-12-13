import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { forecast, LEVEL_WEIGHTS } from '../lib/library';
import { makeScheduler } from '../lib/scheduler';
import type { Settings } from '../lib/schema';
import type { Derived } from '../lib/store';

interface Props {
  settings: Settings;
  derived: Derived;
  set: (patch: Partial<Settings>) => void;
}

const clampInt = (v: string, max: number): number | undefined => {
  if (v.trim() === '') return undefined;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : undefined;
};

/** Thirty bars of expected reviews a day, with the average and the busiest day. */
function ForecastChart({ days }: { days: { reviews: number; newCards: number }[] }) {
  const max = Math.max(10, ...days.map((d) => d.reviews + d.newCards));
  const w = 300;
  const h = 96;
  const bw = w / days.length;
  const total = days.map((d) => d.reviews + d.newCards);
  const avg = Math.round(total.reduce((s, x) => s + x, 0) / days.length);
  const peak = Math.max(...total);
  return (
    <figure class="forecast">
      <svg viewBox={`0 0 ${w} ${h + 14}`} role="img" aria-label={`Next 30 days: about ${avg} cards a day, busiest day ${peak}`}>
        <line x1="0" x2={w} y1={h - (avg / max) * h} y2={h - (avg / max) * h} class="avg" />
        {days.map((d, i) => {
          const rh = (d.reviews / max) * h;
          const nh = (d.newCards / max) * h;
          return (
            <g key={i}>
              <rect x={i * bw + 1} width={bw - 2} y={h - rh} height={rh} rx="1.5" class="rev" />
              {nh > 0 && <rect x={i * bw + 1} width={bw - 2} y={h - rh - nh} height={nh} rx="1.5" class="new" />}
            </g>
          );
        })}
        <text x="0" y={h + 12}>today</text>
        <text x={w} y={h + 12} text-anchor="end">30 days</text>
      </svg>
      <figcaption>
        About <b class="num">{avg}</b> cards a day, busiest day <b class="num">{peak}</b>. Estimate, assuming you remember most cards.
        <span class="key">
          <i class="rev" /> reviews <i class="new" /> new
        </span>
      </figcaption>
    </figure>
  );
}

export function DailyLimits({ settings, derived, set }: Props) {
  const [draft, setDraft] = useState(settings.newPerDay);
  const f = useMemo(() => makeScheduler(settings.retention), [settings.retention]);
  const cards = useMemo(() => derived.decks.flatMap((d) => d.cards.filter((c) => c.template !== 'rewrite')), [derived]);
  const days = useMemo(
    () => forecast(cards, derived.states, f, { now: new Date(), resetHour: settings.resetHour, newPerDay: draft }),
    [cards, derived, f, draft, settings.resetHour],
  );

  const setCap = (id: string, key: 'newPerDay' | 'reviewsPerDay', value: number | undefined) => {
    const cur = { ...(settings.limits[id] ?? {}) };
    if (value === undefined) delete cur[key];
    else cur[key] = value;
    const limits = { ...settings.limits };
    if (cur.newPerDay === undefined && cur.reviewsPerDay === undefined) delete limits[id];
    else limits[id] = cur;
    set({ limits });
  };

  return (
    <section class="grain">
      <h2>Daily cards</h2>
      <label for="npd">New cards a day: {draft}</label>
      <input id="npd" type="range" min={0} max={60} step={1} value={draft} onInput={(e) => setDraft(Number((e.target as HTMLInputElement).value))} />
      <ForecastChart days={days} />
      {draft !== settings.newPerDay && (
        <div class="inline">
          <button class="btn primary" onClick={() => set({ newPerDay: draft })}>
            Use {draft} a day
          </button>
          <button class="btn" onClick={() => setDraft(settings.newPerDay)}>
            Keep {settings.newPerDay}
          </button>
        </div>
      )}
      <p class="hint">
        Shared out by deck priority: {Object.values(LEVEL_WEIGHTS).map((w) => `${w * 100}%`).join(', ')} to levels 1 to 4. A deck with nothing new passes its share on.
      </p>

      <div class="limits two">
        <label for="tn">Typed new cards a day</label>
        <input id="tn" type="number" min={0} max={50} inputMode="numeric" value={settings.typedNewPerDay} onChange={(e) => set({ typedNewPerDay: clampInt((e.target as HTMLInputElement).value, 50) ?? 0 })} />
        <label for="tr">Typed reviews a day, at most</label>
        <input id="tr" type="number" min={0} max={500} inputMode="numeric" value={settings.typedReviewsPerDay} onChange={(e) => set({ typedReviewsPerDay: clampInt((e.target as HTMLInputElement).value, 500) ?? 0 })} />
      </div>
      <p class="hint">Rewrites take a minute each, so they have their own small budget; extra typed reviews wait for the next day.</p>

      {derived.groups.length > 0 && (
        <>
          <label>Per deck, on this device</label>
          <div class="limits">
            <span class="h">Deck</span>
            <span class="h">Today</span>
            <span class="h">New cap</span>
            <span class="h">Review cap</span>
            {derived.groups.map((g) => {
              const own = settings.limits[g.id] ?? {};
              return (
                <Fragment key={g.id}>
                  <span>
                    {g.group.info.name} <small class="muted">P{g.group.priority}</small>
                  </span>
                  <span class="num">{g.share}</span>
                  <input type="number" min={0} inputMode="numeric" placeholder={g.group.info.newPerDay?.toString() ?? '–'} value={own.newPerDay ?? ''} aria-label={`${g.group.info.name}: new cap`} onChange={(e) => setCap(g.id, 'newPerDay', clampInt((e.target as HTMLInputElement).value, 999))} />
                  <input type="number" min={0} inputMode="numeric" placeholder={g.group.info.reviewsPerDay?.toString() ?? '–'} value={own.reviewsPerDay ?? ''} aria-label={`${g.group.info.name}: review cap`} onChange={(e) => setCap(g.id, 'reviewsPerDay', clampInt((e.target as HTMLInputElement).value, 9999))} />
                </Fragment>
              );
            })}
          </div>
          <p class="hint">Today is the deck's share of the new cards. Leave a cap empty to use the deck file's; set new to 0 to pause a deck.</p>
        </>
      )}
    </section>
  );
}
