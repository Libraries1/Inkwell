import { Fragment, type ComponentChildren } from 'preact';
import { fillCloze, parseCloze } from '../lib/cloze';
import type { CardDef } from '../lib/cards';
import type { Note } from '../lib/schema';
import { Icon } from './Art';
import type { CardKind } from './theme';

const TYPE_LABEL: Record<string, string> = {
  nuance: 'Word choice',
  vocab_nuance: 'Word choice',
  semantic_calque: 'Spanish trap',
  collocation: 'Collocation',
  phrasal_verb: 'Phrasal verb',
  idiom: 'Idiom',
  grammar_rule: 'Grammar',
  rewrite: 'Rewrite',
};

const TYPE_KIND: Record<string, CardKind> = {
  nuance: 'nuance',
  vocab_nuance: 'nuance',
  semantic_calque: 'trap',
  collocation: 'collocation',
  phrasal_verb: 'phrasal',
  idiom: 'idiom',
  grammar_rule: 'grammar',
  rewrite: 'rewrite',
};

/** The kind of card, by name and colour, big enough to read at a glance. */
export function TypeTag({ type }: { type: string }) {
  const kind = TYPE_KIND[type];
  return (
    <span class="type-tag" style={kind ? { background: `var(--type-${kind})` } : undefined}>
      {typeLabel(type)}
    </span>
  );
}

export function typeLabel(type: string): string {
  return TYPE_LABEL[type] ?? 'Card';
}

/** A cloze sentence: the target cloze blanked on the front, highlighted on the back. */
export function ClozeSentence({ src, n, revealed }: { src: string; n: number; revealed: boolean }) {
  return (
    <>
      {parseCloze(src).map((s, i) => {
        if (s.kind === 'text') return <span key={i}>{s.text}</span>;
        if (s.n !== n) return <span key={i}>{s.answer}</span>;
        if (revealed) return <span key={i} class="ans">{s.answer}</span>;
        return <span key={i} class="blank">[{s.hint ?? '…'}]</span>;
      })}
    </>
  );
}

function PlayButton({ text, onPlay, label = 'Play' }: { text: string; onPlay: (t: string) => void; label?: string }) {
  return (
    <button class="play" aria-label={label} title={label} onClick={(e) => { e.stopPropagation(); onPlay(text); }}>
      <Icon name="speaker" size={20} />
    </button>
  );
}

function Field({ k, children, cls }: { k: string; children: ComponentChildren; cls?: string }) {
  return (
    <div class={`field ${cls ?? ''}`}>
      <span class="label">{k}</span>
      {children}
    </div>
  );
}

function headwordOf(note: Note): string | undefined {
  return note.fields.headword;
}

/** Everything on the back of a card, using whichever fields the note has. */
export function NoteDetails({ note, exampleIdx, onPlay, sentence }: {
  note: Note;
  exampleIdx: number;
  onPlay: (t: string) => void;
  /** On a first look the sentence sits here, under the meaning, instead of above the details. */
  sentence?: ComponentChildren;
}) {
  const f = note.fields;
  const hw = headwordOf(note);
  const others = note.examples.map((e, i) => ({ e, i })).filter((x) => x.i !== exampleIdx);
  return (
    <div class="back">
      {!sentence && (
        <div class="ornament" aria-hidden="true">
          <i />
        </div>
      )}
      {hw && (
        <div class="headword">
          <h2>{hw}</h2>
          {typeof f.ipa === 'string' && <span class="prose" style={{ color: 'var(--muted)' }}>{f.ipa}</span>}
          {typeof f.pos === 'string' && <i class="prose">{f.pos}</i>}
          <PlayButton text={hw} onPlay={onPlay} label="Play headword" />
          {f.particle && <span class="chip particle">{f.particle}</span>}
        </div>
      )}
      {(f.definition || f.meaning) && <p class="field definition" style={{ margin: 0 }}>{f.definition ?? f.meaning}</p>}
      {sentence}
      {f.scale && f.scale.length > 0 && (
        <Field k="Scale">
          <div class="scale">
            {f.scale.map((w, i) => (
              <Fragment key={w}>
                {i > 0 && <span class="arrow">›</span>}
                <span class={hw && w.toLowerCase() === hw.toLowerCase() ? 'on' : ''}>{w}</span>
              </Fragment>
            ))}
          </div>
        </Field>
      )}
      {f.wrong && (
        <Field k="Not natural">
          <span class="wrong">{f.wrong}</span>
        </Field>
      )}
      {f.native && <Field k="Native">{f.native}</Field>}
      {f.concept && <Field k="The English idea">{f.concept}</Field>}
      {f.logic && <Field k="Particle logic">{f.logic}</Field>}
      {f.partners && f.partners.length > 0 && (
        <Field k="Goes with">
          <div class="chips">{f.partners.map((p) => <span key={p}>{p}</span>)}</div>
        </Field>
      )}
      {f.avoid && f.avoid.length > 0 && (
        <Field k="Sounds wrong">
          <div class="chips bad">{f.avoid.map((p) => <span key={p}>{p}</span>)}</div>
        </Field>
      )}
      {f.strength && <Field k="Strength">{f.strength}</Field>}
      {f.form && <Field k="Form">{f.form}</Field>}
      {f.rule && <Field k="Rule">{f.rule}</Field>}
      {f.contrast && f.contrast.length > 0 && (
        <Field k="Contrast">
          <ul class="examples">
            {f.contrast.map((c) => (
              <li key={c}>
                {c} <PlayButton text={c} onPlay={onPlay} />
              </li>
            ))}
          </ul>
        </Field>
      )}
      {f.register && <Field k="Register">{f.register}</Field>}
      {f.formal && <Field k="Formal equivalent">{f.formal}</Field>}
      {f.use && <Field k="Where to use it">{f.use}</Field>}
      {f.trap && (
        <div class="trap grain">
          <span class="label">Trap</span>
          <div class="prose">{f.trap}</div>
        </div>
      )}
      {others.length > 0 && (
        <Field k="More examples">
          <ul class="examples">
            {others.map(({ e }) => (
              <li key={e.id}>{fillCloze(e.text)}</li>
            ))}
          </ul>
        </Field>
      )}
    </div>
  );
}

export interface CardViewProps {
  card: CardDef;
  note: Note;
  exampleIdx: number;
  revealed: boolean;
  onPlay: (t: string) => void;
  /** Typed answer UI for cloze cards in "type" decks; rendered under the sentence. */
  typed?: ComponentChildren;
}

export function CardView({ card, note, exampleIdx, revealed, onPlay, typed }: CardViewProps) {
  if (card.template === 'rewrite') {
    return null; // Rendered by RewriteCard in Study.
  }
  if (card.template === 'basic') {
    const front = (note.fields.front as string | undefined) ?? note.fields.headword ?? fillCloze(note.examples[0]?.text ?? note.id);
    return (
      <div>
        <div class="row">
          <p class="sentence">{front}</p>
          <PlayButton text={front} onPlay={onPlay} />
        </div>
        {revealed && (
          <>
            {typeof note.fields.back === 'string' && <p class="field">{note.fields.back}</p>}
            <NoteDetails note={note} exampleIdx={-1} onPlay={onPlay} />
          </>
        )}
      </div>
    );
  }
  const src = note.examples[exampleIdx]?.text ?? note.examples[0]?.text ?? '';
  return (
    <div>
      <div class="row">
        <p class="sentence">
          <ClozeSentence src={src} n={card.n} revealed={revealed} />
        </p>
        {revealed && <PlayButton text={fillCloze(src)} onPlay={onPlay} label="Play sentence" />}
      </div>
      {typed}
      {revealed && <NoteDetails note={note} exampleIdx={exampleIdx} onPlay={onPlay} />}
    </div>
  );
}

/**
 * A card's first look: the word, what it means and the finished sentence, presented instead of asked.
 * The parts arrive one after another (styles.css, .intro); nothing here waits for the animation.
 */
export function CardIntro({ card, note, exampleIdx, onPlay }: { card: CardDef; note: Note; exampleIdx: number; onPlay: (t: string) => void }) {
  if (card.template !== 'cloze') return <CardView card={card} note={note} exampleIdx={exampleIdx} revealed onPlay={onPlay} />;
  const src = note.examples[exampleIdx]?.text ?? '';
  return (
    <NoteDetails
      note={note}
      exampleIdx={exampleIdx}
      onPlay={onPlay}
      sentence={
        <div class="row">
          <p class="sentence">
            <ClozeSentence src={src} n={card.n} revealed />
          </p>
          <PlayButton text={fillCloze(src)} onPlay={onPlay} label="Play sentence" />
        </div>
      }
    />
  );
}
