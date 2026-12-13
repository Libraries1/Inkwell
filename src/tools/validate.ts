/**
 * inkwell-validate: checks deck files in the data repository before they are committed.
 *
 *   node tools/validate.mjs                      validate decks/*.json and decks/<deck>/*.json
 *   node tools/validate.mjs decks/a.json …       validate the given files
 *   node tools/validate.mjs --against <git-ref>  also fail if a note id that existed at <git-ref> is gone
 *   node tools/validate.mjs --write-schema schema/   regenerate the JSON Schema files
 *
 * Exit code 1 when any error is found. Warnings (note quality rules) never fail the run.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { fillCloze, clozeNumbers } from '../lib/cloze';
import { cardsForNote } from '../lib/cards';
import { CATALOG } from '../lib/catalog';
import { DeckFileSchema, LogLineSchema, parseDeckFile, SUPPORTED_SCHEMA, TAG_KEYS, type DeckFile } from '../lib/schema';
import { deckIdForPath } from '../lib/sync';

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};

const schemaDir = opt('--write-schema');
if (schemaDir) {
  mkdirSync(schemaDir, { recursive: true });
  const write = (name: string, schema: z.ZodType, title: string) => {
    const json = { title, ...z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) };
    writeFileSync(join(schemaDir, name), JSON.stringify(json, null, 2) + '\n');
    console.log(`wrote ${join(schemaDir, name)}`);
  };
  write('deck.schema.json', DeckFileSchema, `Inkwell deck file (schema ${SUPPORTED_SCHEMA})`);
  write('review-line.schema.json', LogLineSchema, 'One line of reviews/<device>/<YYYY-MM>.jsonl');
  writeFileSync(join(schemaDir, 'tags.json'), JSON.stringify(TAG_KEYS, null, 2) + '\n');
  console.log(`wrote ${join(schemaDir, 'tags.json')}`);
  writeFileSync(join(schemaDir, 'library.json'), JSON.stringify(CATALOG, null, 2) + '\n');
  console.log(`wrote ${join(schemaDir, 'library.json')}`);
  process.exit(0);
}

let errors = 0;
let warnings = 0;
const err = (file: string, msg: string) => {
  errors++;
  console.log(`ERROR   ${file}: ${msg}`);
};
const warn = (file: string, msg: string) => {
  warnings++;
  console.log(`warning ${file}: ${msg}`);
};

const against = opt('--against');
let files = args;
/** Only some files named: references to other files cannot be checked, so they only warn. */
const partial = args.length > 0;
if (files.length === 0) {
  files = [];
  if (existsSync('decks')) {
    for (const e of readdirSync('decks', { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith('.json')) files.push(join('decks', e.name));
      if (e.isDirectory()) {
        for (const f of readdirSync(join('decks', e.name), { withFileTypes: true })) {
          if (f.isFile() && f.name.endsWith('.json')) files.push(join('decks', e.name, f.name));
          if (f.isDirectory()) err(join('decks', e.name, f.name), 'decks nest two levels at most: decks/<deck>/<subdeck>.json');
        }
      }
    }
  }
}

const noteOwner = new Map<string, string>();
const cardIds = new Set<string>();
const confusableRefs: { file: string; from: string; to: string }[] = [];
const aliasRefs: { file: string; from: string; to: string }[] = [];
/** Whether each example was written as a plain string, by `noteId#index`, from the raw JSON. */
const rawExamples = new Map<string, string>();
const deckOwner = new Map<string, string>();

function qualityChecks(file: string, deck: DeckFile) {
  for (const n of deck.notes) {
    const where = `${n.id}`;
    for (const t of n.tags) {
      const key = t.split(':')[0]!;
      if (!(key in TAG_KEYS)) warn(file, `${where}: unknown tag key "${key}" (see schema/tags.json)`);
    }
    for (const o of n.fields.confusable_with ?? []) {
      if (o === n.id) err(file, `${where}: confusable_with lists the note itself`);
      else confusableRefs.push({ file, from: n.id, to: o });
    }
    if (n.type === 'rewrite') {
      if (n.examples.length) warn(file, `${where}: rewrite notes keep their model answers in fields.models; examples stay []`);
      continue;
    }
    if (n.examples.length < 3 || n.examples.length > 5) warn(file, `${where}: has ${n.examples.length} examples; aim for 3–5`);
    n.examples.forEach((ex, i) => {
      const at = `${where}: example ${ex.id}`;
      if (deck.schema >= 2) {
        if (rawExamples.get(`${n.id}#${i}`) === 'string') err(file, `${at}: schema 2 examples are objects with id, text, via and checked`);
        if (!ex.via) err(file, `${at}: says nowhere where it comes from; add via (reading, open-library, google-books, gutenberg or crafted)`);
        else if (ex.via !== 'crafted' && !ex.checked) err(file, `${at}: a quotation needs the date it was checked, checked: "YYYY-MM-DD"`);
        if (ex.via && ex.via !== 'crafted' && ex.via !== 'reading' && !ex.source) warn(file, `${at}: name the book in source`);
      }
      const words = fillCloze(ex.text).split(/\s+/).filter(Boolean).length;
      const quote = ex.via !== undefined && ex.via !== 'crafted';
      if (quote ? words > 30 : words < 8 || words > 25) warn(file, `${at} has ${words} words; aim for ${quote ? 'at most 30 in a quotation' : '8–25'}`);
      if (clozeNumbers(ex.text).length > 1 && n.type !== 'grammar_rule') warn(file, `${at} has several cloze numbers; keep one target per cloze`);
    });
  }
}

for (const file of files) {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    err(file, `not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
    continue;
  }
  const p = parseDeckFile(data);
  if (!p.ok) {
    err(file, p.error);
    continue;
  }
  const deck = p.value;
  for (const n of ((data as { notes?: { id: string; examples?: unknown[] }[] }).notes ?? [])) {
    (n.examples ?? []).forEach((e, i) => rawExamples.set(`${n.id}#${i}`, typeof e));
  }
  const rel = file.replace(/\\/g, '/').replace(/^.*?(decks\/)/, '$1');
  const expectedId = deckIdForPath(rel);
  if (expectedId && expectedId !== deck.deck.id) err(file, `deck.id is "${deck.deck.id}" but this path needs "${expectedId}"`);
  const isInfo = rel.endsWith('/_deck.json');
  if (isInfo && deck.notes.length) err(file, '_deck.json describes the deck and holds no notes; put notes in a subdeck file');
  if (isInfo && deck.schema < 2) err(file, '_deck.json needs schema 2');
  if (deck.deck.id.includes('/') && deck.deck.priority !== undefined) warn(file, 'priority is read from the deck\'s _deck.json; a subdeck\'s own is ignored');
  if (!deck.deck.id.includes('/') && !isInfo && deck.schema < 2) warn(file, 'schema 1 file: new and edited files use schema 2');
  for (const n of deck.notes) for (const c of cardsForNote(n, deck.deck.id)) cardIds.add(c.id);
  for (const [from, to] of Object.entries(deck.aliases ?? {})) aliasRefs.push({ file, from, to });
  const prevDeck = deckOwner.get(deck.deck.id);
  if (prevDeck) err(file, `deck id "${deck.deck.id}" is also used by ${prevDeck}`);
  deckOwner.set(deck.deck.id, file);
  for (const n of deck.notes) {
    const other = noteOwner.get(n.id);
    if (other) err(file, `note id ${n.id} is also used in ${other}; ids must be unique across decks`);
    noteOwner.set(n.id, file);
  }
  qualityChecks(file, deck);

  if (against) {
    let old: string | null = null;
    try {
      old = execFileSync('git', ['show', `${against}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      old = null; // new file
    }
    if (old) {
      try {
        const prev = JSON.parse(old) as { notes?: { id: string }[] };
        const now = new Set(deck.notes.map((n) => n.id));
        for (const n of prev.notes ?? []) {
          if (!now.has(n.id)) err(file, `note ${n.id} was removed or renamed; ids are permanent, set "suspended": true instead`);
        }
      } catch {
        /* old version unreadable: nothing to compare */
      }
    }
  }
}

for (const r of confusableRefs) {
  if (!noteOwner.has(r.to)) (partial ? warn : err)(r.file, `${r.from}: confusable_with names ${r.to}, which no deck file has`);
}
for (const r of aliasRefs) {
  if (!cardIds.has(r.to)) warn(r.file, `alias ${r.from} → ${r.to}: no card has the id ${r.to}`);
  if (cardIds.has(r.from)) err(r.file, `alias ${r.from}: that card id still exists; an alias maps an id that is gone`);
}

if (against) {
  // A deck file deleted since <against> loses its notes; flag it.
  try {
    const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=D', against, '--', 'decks/'], { encoding: 'utf8' });
    for (const f of out.split('\n').filter(Boolean)) err(f, 'deck file was deleted; suspend its notes instead so their review history keeps its meaning');
  } catch {
    /* not a git checkout */
  }
}

console.log(`\n${files.length} file(s), ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
