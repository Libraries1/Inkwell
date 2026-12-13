/**
 * The planned library: 11 decks and 77 subdecks, with their art.
 * Deck files carry their own name, priority and art; this list fills in art a file leaves out,
 * and is the source for the deck list in the data repository's CLAUDE.md.
 */
export interface CatalogDeck {
  id: string;
  name: string;
  priority: 1 | 2 | 3 | 4;
  art: string;
  /** Typed decks get the typed budget instead of a share of new cards. */
  typed?: boolean;
  subdecks: { id: string; name: string; badge: string }[];
}

const sub = (id: string, name: string, badge = id) => ({ id, name, badge });

export const CATALOG: CatalogDeck[] = [
  {
    id: 'vocabulary', name: 'Vocabulary', priority: 1, art: 'vocabulary',
    subdecks: [
      sub('verbs', 'Verbs'), sub('nouns', 'Nouns'), sub('adjectives', 'Adjectives'), sub('adverbs', 'Adverbs'),
      sub('linking', 'Linking words and narrative time'), sub('formation', 'Word formation'), sub('period', 'Period and fantasy lexicon'),
    ],
  },
  {
    id: 'spanish-traps', name: 'Spanish traps', priority: 1, art: 'traps',
    subdecks: [sub('false-friends', 'False friends'), sub('movement-calques', 'Movement and position calques'), sub('everyday-calques', 'Everyday word calques'), sub('cognate-spelling', 'Spelling of cognates')],
  },
  {
    id: 'usage', name: 'Usage', priority: 2, art: 'usage',
    subdecks: [
      sub('confusables', 'Confusables'), sub('register', 'Germanic and Latinate register'), sub('us-uk', 'US and UK English'),
      sub('anachronisms', 'Anachronisms in secondary worlds'), sub('cliches', 'Clichés and overused beats'), sub('hedging', 'Hedging, understatement and euphemism'),
    ],
  },
  {
    id: 'collocations', name: 'Collocations', priority: 2, art: 'collocations',
    subdecks: [sub('verb-noun', 'Verb + noun'), sub('adjective-noun', 'Adjective + noun'), sub('intensifiers', 'Adverb + adjective'), sub('verb-adverb', 'Verb + adverb'), sub('noun-phrases', 'Noun phrases')],
  },
  {
    id: 'phrasal-verbs', name: 'Phrasal and prepositional verbs', priority: 2, art: 'phrasal',
    subdecks: [
      sub('up', 'UP'), sub('down', 'DOWN'), sub('out', 'OUT'), sub('in-into', 'IN and INTO'), sub('on', 'ON'), sub('off', 'OFF'), sub('away', 'AWAY'),
      sub('back', 'BACK'), sub('over', 'OVER'), sub('through', 'THROUGH'), sub('around-about', 'AROUND and ABOUT'), sub('along-across', 'ALONG, ACROSS, FORWARD'),
      sub('prepositional', 'Prepositional verbs'),
    ],
  },
  {
    id: 'idioms', name: 'Idioms and expressions', priority: 3, art: 'idioms',
    subdecks: [sub('proverbs', 'Idioms and proverbs'), sub('similes', 'Similes'), sub('binomials', 'Binomials'), sub('dialogue-expressions', 'Dialogue expressions and interjections'), sub('oaths', 'Oaths, curses and blessings')],
  },
  {
    id: 'grammar', name: 'Grammar', priority: 3, art: 'grammar',
    subdecks: [
      sub('articles', 'Articles and determiners'), sub('prepositions', 'Prepositions'), sub('verb-patterns', 'Verb patterns'), sub('tense-aspect', 'Tense and aspect in narrative'),
      sub('modals', 'Modals'), sub('conditionals', 'Conditionals and wishes'), sub('subjunctive', 'Subjunctive and mood'), sub('inversion', 'Inversion and fronting'),
      sub('clauses', 'Relative, participle and absolute clauses'), sub('word-order', 'Word order and adverb placement'), sub('reported-speech', 'Reported speech and thought'),
      sub('cohesion', 'Cohesion and ellipsis'), sub('agreement', 'Agreement'),
    ],
  },
  {
    id: 'archaic', name: 'Archaic and high register', priority: 3, art: 'archaic',
    subdecks: [
      sub('pronouns', 'Archaic pronouns and verb forms', 'archaic-pronouns'), sub('words', 'Archaic words', 'archaic-words'), sub('address', 'Formal address and titles'),
      sub('elevated-syntax', 'Elevated syntax'), sub('fake-archaic', 'When archaic sounds fake'),
    ],
  },
  {
    id: 'punctuation', name: 'Punctuation', priority: 4, art: 'punctuation',
    subdecks: [
      sub('dialogue', 'Dialogue punctuation', 'dialogue-punctuation'), sub('commas', 'Commas'), sub('semicolons', 'Semicolons and colons'), sub('dashes', 'Dashes, hyphens and ellipses'),
      sub('apostrophes', 'Apostrophes and possessives'), sub('capitals', 'Capitals, titles and numbers'), sub('italics', 'Italics in fiction'),
    ],
  },
  {
    id: 'rhetoric', name: 'Style and rhetoric', priority: 4, art: 'rhetoric',
    subdecks: [
      sub('schemes', 'Schemes'), sub('tropes', 'Tropes'), sub('sound-rhythm', 'Sound and rhythm'), sub('sentence-craft', 'Sentence craft'),
      sub('point-of-view', 'Point of view and narrative distance'), sub('dialogue-craft', 'Dialogue craft'),
    ],
  },
  {
    id: 'rewrite', name: 'Rewrite workshop', priority: 4, art: 'rewrite', typed: true,
    subdecks: [
      sub('stronger-verbs', 'Stronger verbs'), sub('filter-words', 'Filter words and telling'), sub('tension', 'Tension and pacing'), sub('sensory', 'Sensory detail', 'sensory-detail'),
      sub('dialogue', 'Dialogue', 'dialogue-rewrite'), sub('voice', 'Voice and register', 'voice-register'),
    ],
  },
];

/** Badge for a subdeck id like `grammar/modals`, from the catalog. */
export function catalogBadge(deckId: string): string | undefined {
  const [deck, subId] = deckId.split('/');
  return CATALOG.find((d) => d.id === deck)?.subdecks.find((s) => s.id === subId)?.badge;
}

export function catalogArt(deckId: string): string | undefined {
  return CATALOG.find((d) => d.id === deckId.split('/')[0])?.art;
}
