import { z } from 'zod';

/** Deck file schema versions this build of the app understands. 2 adds the deck tree, example ids and aliases. */
export const SUPPORTED_SCHEMAS = [1, 2] as const;
export const SUPPORTED_SCHEMA = 2;

export const NOTE_TYPES = [
  'nuance',
  /** Schema 1 name of nuance; read as nuance. */
  'vocab_nuance',
  'semantic_calque',
  'collocation',
  'phrasal_verb',
  'idiom',
  'grammar_rule',
  'rewrite',
] as const;
export type KnownNoteType = (typeof NOTE_TYPES)[number];

/** Allowed tag keys, so stats stay comparable. Unknown keys are a validator warning, not an app error. */
export const TAG_KEYS = {
  pos: 'part of speech: verb, noun, adjective, adverb, preposition, conjunction, article, phrasal_verb, idiom, verb_phrase, adjective_noun, verb_noun',
  register: 'neutral, informal, formal, literary, archaic, slang',
  topic: 'free word: movement, sight, body, weather, emotion, combat, magic, speech…',
  trap: 'calque, false_friend, preposition, article, word_order',
  particle: 'up, off, in, out, on, down, away, over, through, back…',
  use: 'dialogue, narration',
  grammar: 'articles, prepositions, inversion, subjunctive, conditionals, archaic, tense, modals, relative_clauses',
  strength: 'common, literary',
  skill: 'show_dont_tell, phrasal_verbs, rhythm, tension, dialogue_tags…',
  source: 'inbox, feedback, chapter, starter',
  chapter: 'chapter number, e.g. chapter:42',
  leech: 'set by the app (phase 3)',
} as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected a date like 2026-12-12');
const noteId = z
  .string()
  .regex(/^n_[a-z0-9_]+$/, 'note ids look like n_<headword>, lowercase letters, digits and _');
const deckId = z
  .string()
  .regex(/^[a-z0-9-]+(\/[a-z0-9-]+)?$/, 'deck ids are lowercase words joined by -, with one optional /subdeck part');
const tag = z.string().regex(/^[a-z0-9_-]+(:[a-z0-9_.-]+)?$/, 'tags look like key:value, lowercase');

/**
 * Fields are shared by all note types; each type uses the ones it needs.
 * Unknown extra fields are kept, so Claude can add fields before the app knows them.
 */
export const FieldsSchema = z
  .object({
    headword: z.string().optional(),
    definition: z.string().optional(),
    meaning: z.string().optional(),
    scale: z.array(z.string()).optional(),
    register: z.string().optional(),
    trap: z.string().optional(),
    wrong: z.string().optional(),
    native: z.string().optional(),
    concept: z.string().optional(),
    partners: z.array(z.string()).optional(),
    avoid: z.array(z.string()).optional(),
    strength: z.string().optional(),
    particle: z.string().optional(),
    logic: z.string().optional(),
    formal: z.string().optional(),
    use: z.string().optional(),
    form: z.string().optional(),
    rule: z.string().optional(),
    contrast: z.array(z.string()).optional(),
    prompt: z.string().optional(),
    goal: z.string().optional(),
    models: z.array(z.string()).optional(),
    why: z.string().optional(),
    /** Note ids this note is easily confused with; they are introduced at least 7 days apart and never shown the same day. */
    confusable_with: z.array(noteId).optional(),
  })
  .catchall(z.unknown());

export const EXAMPLE_SOURCES = ['reading', 'open-library', 'google-books', 'gutenberg', 'crafted'] as const;

/** Schema 1 examples are plain strings; schema 2 also accepts objects with a stable id and provenance. */
const ExampleInput = z.union([
  z.string().min(1),
  z
    .object({
      id: z.string().regex(/^[a-z0-9_-]+$/, 'example ids are lowercase letters, digits, _ and -'),
      text: z.string().min(1),
      /** Where the sentence comes from; crafted means written for the card. */
      via: z.enum(EXAMPLE_SOURCES).optional(),
      /** When the quotation was last checked against its source, YYYY-MM-DD. */
      checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      /** Book and author, or a link, for quotations. */
      source: z.string().optional(),
    })
    .catchall(z.unknown()),
]);
export type ExampleIn = z.input<typeof ExampleInput>;
export interface Example {
  id: string;
  text: string;
  via?: (typeof EXAMPLE_SOURCES)[number];
  checked?: string;
  source?: string;
  [k: string]: unknown;
}

/** Default id of the i-th string example (0-based), so schema 1 notes get stable ids too. */
export const defaultExampleId = (i: number) => `ex${i + 1}`;

const ExamplesSchema = z
  .array(ExampleInput)
  .default([])
  .transform((list): Example[] => list.map((e, i) => (typeof e === 'string' ? { id: defaultExampleId(i), text: e } : (e as Example))));

export const NoteSchema = z
  .object({
    id: noteId,
    /** Unknown types are accepted and shown with the plain front/back layout. */
    type: z
      .string()
      .min(1)
      .transform((t) => (t === 'vocab_nuance' ? 'nuance' : t)),
    tags: z.array(tag).default([]),
    fields: FieldsSchema,
    examples: ExamplesSchema,
    suspended: z.boolean().default(false),
    created: isoDate,
    updated: isoDate,
  })
  .superRefine((note, ctx) => {
    if (note.type === 'rewrite') {
      if (!note.fields.prompt) ctx.addIssue({ code: 'custom', path: ['fields', 'prompt'], message: 'rewrite notes need fields.prompt' });
      if (!note.fields.models?.length) ctx.addIssue({ code: 'custom', path: ['fields', 'models'], message: 'rewrite notes need at least one model rewrite' });
    } else if ((NOTE_TYPES as readonly string[]).includes(note.type)) {
      if (note.examples.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['examples'], message: `${note.type} notes need at least one example` });
      }
      note.examples.forEach((ex, i) => {
        if (!/\{\{c\d+::/.test(ex.text)) {
          ctx.addIssue({ code: 'custom', path: ['examples', i], message: 'example has no {{c1::...}} cloze' });
        }
      });
    }
    const ids = new Set<string>();
    note.examples.forEach((ex, i) => {
      if (ids.has(ex.id)) ctx.addIssue({ code: 'custom', path: ['examples', i, 'id'], message: `duplicate example id ${ex.id}` });
      ids.add(ex.id);
    });
  });

export const DeckInfoSchema = z.object({
  /** The file's path without decks/ and .json: vocabulary (decks/vocabulary/_deck.json or decks/vocabulary.json), vocabulary/verbs. */
  id: deckId,
  name: z.string().min(1),
  description: z.string().optional(),
  /** New-card share level for a top deck: 1 gets 40% of the daily new cards, 2 30%, 3 20%, 4 10%. */
  priority: z.number().int().min(1).max(4).optional(),
  /** Vignette for a top deck, badge glyph for a subdeck (names from the app's art set). */
  art: z.string().optional(),
  badge: z.string().optional(),
  /** Position among its siblings; lower first. */
  order: z.number().int().optional(),
  /** Caps on this deck's daily cards; the global daily limit is shared out by priority. */
  newPerDay: z.number().int().min(0).optional(),
  reviewsPerDay: z.number().int().min(0).optional(),
  /** "type" lets cloze cards be answered by typing; default is flip and self-grade. */
  answerMode: z.enum(['flip', 'type']).default('flip'),
});

export const DeckFileSchema = z
  .object({
    schema: z.number().int(),
    deck: DeckInfoSchema,
    /** A deck's _deck.json has no notes. */
    notes: z.array(NoteSchema).default([]),
    /** Card id moves (old id to new id), applied before replaying reviews so history carries over. */
    aliases: z.record(z.string(), z.string()).optional(),
  })
  .superRefine((file, ctx) => {
    if (!(SUPPORTED_SCHEMAS as readonly number[]).includes(file.schema)) {
      ctx.addIssue({
        code: 'custom',
        path: ['schema'],
        message: `unsupported schema version ${file.schema}; this app reads versions ${SUPPORTED_SCHEMAS.join(' and ')}`,
      });
    }
    if (file.schema === 1 && file.deck.id.includes('/')) {
      ctx.addIssue({ code: 'custom', path: ['deck', 'id'], message: 'subdecks need schema 2' });
    }
    const seen = new Set<string>();
    file.notes.forEach((n, i) => {
      if (seen.has(n.id)) ctx.addIssue({ code: 'custom', path: ['notes', i, 'id'], message: `duplicate note id ${n.id}` });
      seen.add(n.id);
    });
  });

export type Note = z.infer<typeof NoteSchema>;
export type DeckInfo = z.infer<typeof DeckInfoSchema>;
export type DeckFile = z.infer<typeof DeckFileSchema>;

/** Ratings follow FSRS: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export const ReviewLineSchema = z.object({
  id: z.string().min(1),
  cardId: z.string().min(1),
  ts: z.string().datetime(),
  /** 1 Again, 2 Hard, 3 Good, 4 Easy; 0 only on `intro` lines, which carry no grade. */
  rating: z.number().int().min(0).max(4),
  ms: z.number().int().min(0),
  example: z.number().int().min(0),
  /** Stable id of the example shown (schema 2); `example` stays the index for older readers. */
  exampleId: z.string().optional(),
  /** `intro`: the card's first look. It starts the card without a grade, so FSRS begins at the first real answer. */
  mode: z.enum(['srs', 'cram', 'intro']),
  device: z.string().min(1),
  app: z.string(),
  answer: z.string().optional(),
}).refine((l) => (l.mode === 'intro') === (l.rating === 0), { path: ['rating'], message: 'rating is 0 on intro lines and 1 to 4 on every other line' });

export const UndoLineSchema = z.object({
  type: z.literal('undo'),
  target: z.string().min(1),
  id: z.string().optional(),
  ts: z.string().datetime().optional(),
});

export const LogLineSchema = z.union([UndoLineSchema, ReviewLineSchema]);

export type ReviewLine = z.infer<typeof ReviewLineSchema>;
export type UndoLine = z.infer<typeof UndoLineSchema>;
export type LogLine = z.infer<typeof LogLineSchema>;

export const SettingsSchema = z.object({
  deviceId: z.string().min(1),
  retention: z.number().min(0.8).max(0.95).default(0.9),
  newOrder: z.enum(['deck', 'random']).default('deck'),
  resetHour: z.number().int().min(0).max(23).default(4),
  voiceURI: z.string().nullable().default(null),
  speechRate: z.union([z.literal(0.85), z.literal(1)]).default(1),
  autoPlay: z.boolean().default(false),
  muted: z.boolean().default(false),
  /** Look and feel (phase 3). */
  theme: z.enum(['obsidian', 'inkwell', 'candlelight', 'parchment', 'vellum']).default('inkwell'),
  highContrast: z.boolean().default(false),
  textScale: z.number().min(0.85).max(1.4).default(1),
  companion: z.enum(['lively', 'calm', 'off']).default('lively'),
  welcomed: z.boolean().default(false),
  /** New cards a day across the whole library, shared out by deck priority. */
  newPerDay: z.number().int().min(0).max(200).default(15),
  /** Typed cards (rewrites) have their own budget: new a day, and reviews a day. */
  typedNewPerDay: z.number().int().min(0).max(50).default(3),
  typedReviewsPerDay: z.number().int().min(0).max(500).default(20),
  /** Per-device caps on a deck's daily cards, by deck id; 0 new pauses a deck. */
  limits: z
    .record(z.string(), z.object({ newPerDay: z.number().int().min(0).optional(), reviewsPerDay: z.number().int().min(0).optional() }))
    .default({}),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const ExportSchema = z.object({
  app: z.literal('inkwell'),
  schema: z.literal(1),
  exportedAt: z.string(),
  decks: z.array(z.unknown()),
  reviews: z.array(LogLineSchema),
  settings: SettingsSchema.partial().optional(),
});
export type ExportFile = z.infer<typeof ExportSchema>;

/** Readable one-line summary of a Zod error, naming the path that failed. */
export function describeError(err: z.ZodError): string {
  return err.issues
    .slice(0, 3)
    .map((i) => `${i.path.length ? i.path.join('.') : '(file)'}: ${i.message}`)
    .join('; ');
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseDeckFile(data: unknown): ParseResult<DeckFile> {
  const r = DeckFileSchema.safeParse(data);
  return r.success ? { ok: true, value: r.data } : { ok: false, error: describeError(r.error) };
}
