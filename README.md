# Inkwell

A phone-first, English-to-English spaced-repetition app for writers. It runs entirely in the browser, works offline once installed, and schedules cards with FSRS (the algorithm modern Anki uses).

Live app: `https://<username>.github.io/Inkwell/` once GitHub Pages is on.

## Status: phase 1, study offline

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
{
  "schema": 1,
  "deck": { "id": "physical-verbs", "name": "Physical verbs", "newPerDay": 6, "reviewsPerDay": 200, "answerMode": "flip" },
  "notes": [ { "id": "n_clamber", "type": "vocab_nuance", "tags": ["pos:verb"], "fields": { "headword": "clamber" },
               "examples": ["She {{c1::clambered}} over the broken wall."], "suspended": false,
               "created": "2026-12-12", "updated": "2026-12-12" } ]
}
```

- Note types: `vocab_nuance`, `semantic_calque`, `collocation`, `phrasal_verb`, `idiom`, `grammar_rule`, `rewrite`. Unknown types fall back to a plain front/back card.
- Cloze syntax `{{c1::answer}}` or `{{c1::answer::hint}}`. Each cloze number makes a card: `n_lest:cloze` for c1, `n_lest:cloze2` for c2.
- `rewrite` notes use `fields.prompt`, `fields.goal`, `fields.models` and `fields.why`; their typed answers are saved with the review.
- A file with an unknown `schema` version is refused, and the app names the file and the field that failed.

Review log lines follow the plan's format: `{"id","cardId","ts","rating","ms","example","mode","device","app"}`, plus `{"type":"undo","target":...}` markers.
