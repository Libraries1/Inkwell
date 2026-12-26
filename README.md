# Inkwell

A phone-first, English-to-English spaced-repetition app for writers. It runs entirely in the browser, works offline once installed, and schedules cards with FSRS (the algorithm modern Anki uses).

Live app: `https://<username>.github.io/Inkwell/` once GitHub Pages is on.

## Status: phase 4a, the library

- **Deck tree.** A deck is a folder and its subdecks are files: `decks/<deck>/_deck.json` describes the deck (name, priority 1–4, art, optional caps) and holds no notes; `decks/<deck>/<subdeck>.json` holds notes. Flat `decks/<id>.json` files still work. The path is the deck id (`vocabulary`, `vocabulary/verbs`). Home shows top decks; a deck with subdecks opens a deck page with a Study button for all of it and one per subdeck.
- **Schema 2.** Adds the deck tree fields, `nuance` (schema 1's `vocab_nuance` is read as `nuance`), examples as objects with a stable `id`, `via`, `checked` and `source`, `fields.confusable_with`, and `aliases` (old card id → new) applied before the log is replayed. Schema 1 files still load; string examples get ids `ex1`, `ex2`…; review lines gain `exampleId`.
- **One plan for the day** (`src/lib/library.ts`): a global new-card limit (15 by default, in Settings) shared out 40/30/20/10% by priority level, equally inside a level, by largest remainder (ties rotate by day), with unusable slots passed on and subdecks taking turns; typed cards get their own budget (3 new, at most 20 reviews a day); cards from the same note never share a day; notes listed in each other's `confusable_with` start at least 7 days apart and are never studied the same day (a held-back review is never more than 2 days late).
- **First look.** A card's first appearance is presented, not asked: animated, already answered, with one "Got it" button. It is logged as `mode: "intro"` with `rating: 0`, counts as a new card, and is asked about a minute later (at most four looks wait at a time). FSRS starts at that first answer. Rewrites are exercises and skip it.
- **Card type tag** in the study header, one colour per type and theme (`types` in `src/ui/theme.ts`).
- **Settings → Daily cards**: the global limit with a 30-day review forecast, the typed budget, and per-deck caps (0 new pauses a deck).
- **Art** for all 11 decks and 77 subdecks (`design/art.py`, `design/badges.py`; the planned library is `src/lib/catalog.ts`).

## Phase 2, GitHub sync

Sync with the private `Inkwell-data` repository (Settings → GitHub sync, with a fine-grained token stored on the device only):

- **Pull** on open, on returning to the app and from the sync dot: reads `main`, stops if unchanged, downloads only changed deck files (`decks/*.json`, `decks/*/*.json`) and `reviews/<device>/<YYYY-MM>.jsonl` files, validates each deck (a failing file keeps its previous version and is named in a banner), and merges every device's log by review id.
- **Push** at the end of a study session, on leaving the app and from the sync dot: appends pending lines to this device's monthly files in one commit through the Git Data API, rebuilding on the new head if `main` moved. Lines are marked synced only after GitHub accepts the commit.
- Sync dot: green synced, amber changes waiting, hollow offline, red error, pulsing while syncing.
- `npm run tools:schema` builds `dist-tools/validate.mjs` and `dist-tools/schema/` for the data repository.

## Phase 1, study offline

- Installable PWA with an offline cache (`vite-plugin-pwa`).
- Decks, reviews and settings stored in IndexedDB (Dexie). Grades survive closing the app.
- Scheduling with `ts-fsrs`, desired retention 0.90 by default. Card state is rebuilt from the review log.
- Deck list with New / Learning / Review counts, daily limits per deck (6 new, 200 reviews by default), day rollover at 4:00.
- Study screen: tap or Space to flip, four grade buttons with their next intervals, multi-step undo, cloze rendering with hints, rotating examples, optional typed answers per deck.
- Device voice through the Web Speech API: play buttons, 0.85× / 1.0× speed, auto-play on flip, English voice picker.
- Export all / Import (full backup, a single deck file, or a `.jsonl` review log).
- A 20-note sample deck covering all seven note types, in `src/data/sample-deck.json`.

Coming next (see the development plan): GitHub sync with `Inkwell-data` (phase 2), all card templates and study tools (phase 3), stats and AI writing review (phase 4), polish (phase 5).

## Develop

```sh
npm install
npm run dev      # http://localhost:5173/Inkwell/
npm test         # Vitest: schemas, cloze, cards, scheduler, backup
npm run build    # type-check and build to dist/
```

Node 22 or newer.

## Deploy

`.github/workflows/deploy.yml` tests, builds and publishes every push to `main`. One-time setup: in the repository, Settings → Pages → Source: **GitHub Actions**. The build path follows the repository name, so a rename needs no code change.

## Deck files

A deck file is JSON validated by the Zod schema in `src/lib/schema.ts`:

```json
// decks/vocabulary/_deck.json
{ "schema": 2, "deck": { "id": "vocabulary", "name": "Vocabulary", "priority": 1, "art": "vocabulary" } }

// decks/vocabulary/verbs.json
{
  "schema": 2,
  "deck": { "id": "vocabulary/verbs", "name": "Verbs", "badge": "verbs" },
  "notes": [ { "id": "n_clamber", "type": "nuance", "tags": ["pos:verb"], "fields": { "headword": "clamber", "confusable_with": ["n_scramble"] },
               "examples": [{ "id": "ex1", "text": "She {{c1::clambered}} over the broken wall.", "via": "crafted" }],
               "created": "2026-12-12", "updated": "2026-12-12" } ]
}
```

- Note types: `nuance` (schema 1: `vocab_nuance`), `semantic_calque`, `collocation`, `phrasal_verb`, `idiom`, `grammar_rule`, `rewrite`. Unknown types fall back to a plain front/back card.
- Cloze syntax `{{c1::answer}}` or `{{c1::answer::hint}}`. Each cloze number makes a card: `n_lest:cloze` for c1, `n_lest:cloze2` for c2.
- `rewrite` notes use `fields.prompt`, `fields.goal`, `fields.models` and `fields.why`; their typed answers are saved with the review.
- A file with an unknown `schema` version is refused, and the app names the file and the field that failed.

Review log lines follow the plan's format: `{"id","cardId","ts","rating","ms","example","exampleId","mode","device","app"}`, plus `{"type":"undo","target":...}` markers.
