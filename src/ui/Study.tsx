import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { answersMatch, clozeAnswer, fillCloze } from '../lib/cloze';
import { pickExample, type CardDef } from '../lib/cards';
import { formatInterval, makeScheduler, nextCard, previewIntervals } from '../lib/scheduler';
import type { Note, Settings } from '../lib/schema';
import { speak, stopSpeaking } from '../lib/speech';
import { mergeQueues, recordReview, undoReview, type Derived } from '../lib/store';
import { CardView, typeLabel } from './CardView';

interface Props {
  deckId: string;
  derived: Derived;
  settings: Settings;
  refresh: () => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  go: (path: string) => void;
}

interface Current {
  card: CardDef;
  note: Note;
  example: number;
  shownAt: number;
}

const GRADES = [
  { g: 1 as const, label: 'Again' },
  { g: 2 as const, label: 'Hard' },
  { g: 3 as const, label: 'Good' },
  { g: 4 as const, label: 'Easy' },
];

export function Study({ deckId, derived, settings, refresh, saveSettings, go }: Props) {
  const views = deckId === 'all' ? derived.decks : derived.decks.filter((d) => d.deck.deck.id === deckId);
  const queue = useMemo(() => mergeQueues(views), [derived, deckId]);
  const title = deckId === 'all' ? 'All decks' : (views[0]?.deck.deck.name ?? 'Deck');

  const [cur, setCur] = useState<Current | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ avoid?: string; restore?: { cardId: string } } | null>({});
  const [history, setHistory] = useState<{ reviewId: string; cardId: string }[]>([]);
  const [reviewed, setReviewed] = useState(0);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const f = useMemo(() => makeScheduler(settings.retention), [settings.retention]);

  const show = useCallback(
    (card: CardDef | undefined) => {
      if (!card) {
        setCur(null);
        return;
      }
      const entry = derived.cardById.get(card.id);
      const note = entry?.deck.notes.find((n) => n.id === card.noteId);
      if (!note) {
        setCur(null);
        return;
      }
      const prior = derived.states.get(card.id)?.shown ?? 0;
      setCur({ card, note, example: pickExample(card, prior), shownAt: Date.now() });
      setRevealed(false);
      setTyped('');
    },
    [derived],
  );

  // Pick the next card once the data reflects the last grade (or undo).
  useEffect(() => {
    if (!pending) return;
    if (pending.restore) {
      show(derived.cardById.get(pending.restore.cardId)?.card);
    } else {
      show(nextCard(queue, pending.avoid));
    }
    setPending(null);
  }, [pending, derived]);

  // When only later learning cards remain, check again periodically.
  useEffect(() => {
    if (cur || queue.laterToday.length === 0) return;
    const t = setInterval(() => {
      void refresh().then(() => setPending({}));
    }, 15000);
    return () => clearInterval(t);
  }, [cur, queue.laterToday.length]);

  useEffect(() => () => stopSpeaking(), []);

  const play = useCallback(
    (text: string) => speak(text, { voiceURI: settings.voiceURI, rate: settings.speechRate }),
    [settings.voiceURI, settings.speechRate],
  );

  const deckOfCur = cur ? derived.cardById.get(cur.card.id)?.deck : undefined;
  const typeMode = cur?.card.template === 'rewrite' || (cur?.card.template === 'cloze' && deckOfCur?.deck.answerMode === 'type');

  const reveal = useCallback(() => {
    if (!cur || revealed) return;
    setRevealed(true);
    if (settings.autoPlay && !settings.muted) {
      if (cur.card.template === 'cloze') play(fillCloze(cur.note.examples[cur.example] ?? ''));
      else if (cur.card.template === 'rewrite') play(cur.note.fields.models?.[0] ?? '');
    }
  }, [cur, revealed, settings.autoPlay, settings.muted, play]);

  const grade = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!cur || !revealed || busy) return;
      setBusy(true);
      stopSpeaking();
      try {
        const line = await recordReview(
          {
            cardId: cur.card.id,
            rating,
            ms: Date.now() - cur.shownAt,
            example: cur.example,
            mode: 'srs',
            answer: typeMode && typed.trim() ? typed.trim() : undefined,
          },
          settings,
        );
        setHistory((h) => [...h, { reviewId: line.id, cardId: cur.card.id }]);
        setReviewed((n) => n + 1);
        await refresh();
        setPending({ avoid: cur.card.id });
      } finally {
        setBusy(false);
      }
    },
    [cur, revealed, busy, typed, typeMode, settings, refresh],
  );

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last || busy) return;
    setBusy(true);
    stopSpeaking();
    try {
      await undoReview(last.reviewId);
      setHistory((h) => h.slice(0, -1));
      setReviewed((n) => Math.max(0, n - 1));
      await refresh();
      setPending({ restore: { cardId: last.cardId } });
    } finally {
      setBusy(false);
    }
  }, [history, busy, refresh]);

  // Keyboard: Space flip, 1–4 grade, R replay, Z undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (inField) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!revealed) reveal();
        else void grade(3);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        void grade(Number(e.key) as 1 | 2 | 3 | 4);
      } else if ((e.key === 'r' || e.key === 'R') && cur && revealed) {
        play(cur.card.template === 'cloze' ? fillCloze(cur.note.examples[cur.example] ?? '') : (cur.note.fields.models?.[0] ?? ''));
      } else if (e.key === 'z' || e.key === 'Z') {
        void undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, grade, undo, cur, play]);

  const intervals = useMemo(
    () => (cur ? previewIntervals(f, derived.states.get(cur.card.id), new Date()) : null),
    [cur, f, derived],
  );

  const toggleMute = () => {
    if (!settings.muted) stopSpeaking();
    void saveSettings({ ...settings, muted: !settings.muted });
  };
  const toggleRate = () => void saveSettings({ ...settings, speechRate: settings.speechRate === 1 ? 0.85 : 1 });

  const c = queue.counts;
  const kind = cur ? (derived.states.get(cur.card.id) ? (queue.learning.some((x) => x.id === cur.card.id) ? 'l' : 'r') : 'n') : '';

  return (
    <div class="screen study">
      <div class="topbar">
        <button class="icon-btn" aria-label="Back to decks" onClick={() => go('/')}>
          ‹
        </button>
        <div class="title">{title}</div>
        <button class="icon-btn" aria-label="Speech speed" title="Speech speed" onClick={toggleRate} style={{ fontSize: '.85rem', fontWeight: 700 }}>
          {settings.speechRate === 1 ? '1.0×' : '0.85×'}
        </button>
        <button class="icon-btn" aria-label={settings.muted ? 'Unmute' : 'Mute'} title={settings.muted ? 'Unmute auto-play' : 'Mute auto-play'} onClick={toggleMute}>
          {settings.muted ? '🔇' : '🔊'}
        </button>
        <button class="icon-btn" aria-label="Undo" title="Undo (Z)" disabled={history.length === 0 || busy} onClick={() => void undo()}>
          ↶
        </button>
      </div>
      <div class="counts study-progress" aria-label="Cards left: new, learning, review">
        <span class={c.new ? 'n' : 'zero'} style={kind === 'n' ? { textDecoration: 'underline' } : undefined}>{c.new}</span>
        <span class={c.learning ? 'l' : 'zero'} style={kind === 'l' ? { textDecoration: 'underline' } : undefined}>{c.learning}</span>
        <span class={c.review ? 'r' : 'zero'} style={kind === 'r' ? { textDecoration: 'underline' } : undefined}>{c.review}</span>
        <span class="spacer" />
        <span class="zero">{reviewed} done</span>
      </div>

      {!cur ? (
        <Done queue={queue} reviewed={reviewed} go={go} canUndo={history.length > 0} undo={() => void undo()} />
      ) : (
        <>
          <div class="card-area" onClick={() => !typeMode && reveal()}>
            {cur.card.template === 'rewrite' ? (
              <RewriteCard note={cur.note} revealed={revealed} typed={typed} setTyped={setTyped} inputRef={inputRef} onPlay={play} />
            ) : (
              <CardView
                card={cur.card}
                note={cur.note}
                exampleIdx={cur.example}
                revealed={revealed}
                onPlay={play}
                typed={
                  typeMode ? (
                    <TypedAnswer
                      expected={clozeAnswer(cur.note.examples[cur.example] ?? '', cur.card.n)}
                      revealed={revealed}
                      value={typed}
                      setValue={setTyped}
                      onSubmit={reveal}
                      inputRef={inputRef}
                    />
                  ) : undefined
                }
              />
            )}
          </div>
          <div class="controls">
            {!revealed ? (
              <button class="btn primary wide show" onClick={reveal}>
                {typeMode ? 'Check' : 'Show answer'}
              </button>
            ) : (
              <div class="grades">
                {GRADES.map(({ g, label }) => (
                  <button key={g} class={`grade g${g}`} disabled={busy} onClick={() => void grade(g)}>
                    {label}
                    <small>{intervals?.[g]}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function TypedAnswer(props: {
  expected: string;
  revealed: boolean;
  value: string;
  setValue: (v: string) => void;
  onSubmit: () => void;
  inputRef: { current: HTMLInputElement | HTMLTextAreaElement | null };
}) {
  const { expected, revealed, value, setValue, onSubmit, inputRef } = props;
  useEffect(() => {
    if (!revealed) inputRef.current?.focus();
  }, [revealed]);
  const ok = answersMatch(value, expected);
  return (
    <div class="typed" onClick={(e) => e.stopPropagation()}>
      <input
        ref={inputRef as { current: HTMLInputElement | null }}
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        placeholder="Type the missing words"
        value={value}
        readOnly={revealed}
        onInput={(e) => setValue((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {revealed && (
        <div class={`verdict ${ok ? 'ok' : 'no'}`}>{ok ? 'Correct' : value.trim() ? `Expected: ${expected}` : `Answer: ${expected}`}</div>
      )}
    </div>
  );
}

function RewriteCard(props: {
  note: Note;
  revealed: boolean;
  typed: string;
  setTyped: (v: string) => void;
  inputRef: { current: HTMLInputElement | HTMLTextAreaElement | null };
  onPlay: (t: string) => void;
}) {
  const { note, revealed, typed, setTyped, inputRef, onPlay } = props;
  const f = note.fields;
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <span class="badge">{typeLabel(note.type)}</span>
      <p class="prompt">{f.prompt}</p>
      {f.goal && <div class="goal">Goal: {f.goal}</div>}
      <textarea
        ref={inputRef as { current: HTMLTextAreaElement | null }}
        placeholder="Write your version"
        value={typed}
        readOnly={revealed}
        onInput={(e) => setTyped((e.target as HTMLTextAreaElement).value)}
      />
      {revealed && (
        <div class="back">
          <div class="field">
            <span class="k">Model rewrites</span>
            <ul class="examples">
              {(f.models ?? []).map((m) => (
                <li key={m}>
                  {m}{' '}
                  <button class="play" aria-label="Play" onClick={() => onPlay(m)}>
                    ▶
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {f.why && (
            <div class="field">
              <span class="k">Why they work</span>
              {f.why}
            </div>
          )}
          <p class="hint" style={{ color: 'var(--muted)', fontSize: '.85rem' }}>
            Your answer is saved with this review, ready for AI feedback once that arrives.
          </p>
        </div>
      )}
    </div>
  );
}

function Done({ queue, reviewed, go, canUndo, undo }: { queue: ReturnType<typeof mergeQueues>; reviewed: number; go: (p: string) => void; canUndo: boolean; undo: () => void }) {
  const next = queue.laterToday[0];
  return (
    <div class="done">
      <h2>{next ? 'Done for now' : 'Done for today'}</h2>
      <p>
        {reviewed > 0 ? `${reviewed} card${reviewed === 1 ? '' : 's'} studied this session. ` : ''}
        {next ? `The next learning card is due in ${formatInterval(next.due.getTime() - Date.now())}. This screen will pick it up.` : 'Come back tomorrow for new cards and reviews.'}
      </p>
      <div class="bottom" style={{ width: '100%' }}>
        {canUndo && (
          <button class="btn wide" onClick={undo}>
            Undo last grade
          </button>
        )}
        <button class="btn primary wide" onClick={() => go('/')}>
          Back to decks
        </button>
      </div>
    </div>
  );
}
