/**
 * inkwell-validate: checks deck files in the data repository before they are committed.
 *
 *   node tools/validate.mjs                      validate decks/*.json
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
import { DeckFileSchema, LogLineSchema, parseDeckFile, SUPPORTED_SCHEMA, TAG_KEYS, type DeckFile } from '../lib/schema';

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
  process.exit(0);
}

const against = opt('--against');
let files = args;
if (files.length === 0) {
  files = existsSync('decks') ? readdirSync('decks').filter((f) => f.endsWith('.json')).map((f) => join('decks', f)) : [];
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

const noteOwner = new Map<string, string>();
const deckOwner = new Map<string, string>();

function qualityChecks(file: string, deck: DeckFile) {
  for (const n of deck.notes) {
    const where = `${n.id}`;
    for (const t of n.tags) {
      const key = t.split(':')[0]!;
      if (!(key in TAG_KEYS)) warn(file, `${where}: unknown tag key "${key}" (see schema/tags.json)`);
    }
    if (n.type === 'rewrite') continue;
    if (n.examples.length < 3 || n.examples.length > 5) warn(file, `${where}: has ${n.examples.length} examples; aim for 3–5`);
    n.examples.forEach((ex, i) => {
      const words = fillCloze(ex).split(/\s+/).filter(Boolean).length;
      if (words < 8 || words > 25) warn(file, `${where}: example ${i + 1} has ${words} words; aim for 8–25`);
      if (clozeNumbers(ex).length > 1 && n.type !== 'grammar_rule') warn(file, `${where}: example ${i + 1} has several cloze numbers; keep one target per cloze`);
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
  const expected = `${deck.deck.id}.json`;
  if (!file.endsWith(expected)) warn(file, `file name should match the deck id: ${expected}`);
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
