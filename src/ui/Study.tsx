import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { answersMatch, clozeAnswer, fillCloze } from '../lib/cloze';
import { isTyped, pickExample, type CardDef } from '../lib/cards';
import { formatInterval, makeScheduler, nextCard, previewIntervals } from '../lib/scheduler';
import type { Note, Settings } from '../lib/schema';
import { speak, stopSpeaking } from '../lib/speech';
import { mergeQueues, recordReview, undoReview, viewsFor, type Derived } from '../lib/store';
import { Icon, Raven, type Mood } from './Art';
import { CardIntro, CardView, TypeTag } from './CardView';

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
  /** First time this card appears: present it, don't ask it. Rewrites are exercises, so they are always asked. */
  intro: boolean;
}

const GRADES = [
  { g: 1 as const, label: 'Again' },
  { g: 2 as const, label: 'Hard' },
  { g: 3 as const, label: 'Good' },
  { g: 4 as const, label: 'Easy' },
];

export function Study({ deckId, derived, settings, refresh, saveSettings, go }: Props) {
  const views = viewsFor(derived, deckId);
  // Leaving goes back to the deck page the session started from.
  const group = derived.groups.find((g) => g.id === deckId.split('/')[0]);
  const home = deckId !== 'all' && group?.group.nested ? `/deck/${group.id}` : '/';
  const queue = useMemo(() => mergeQueues(views), [derived, deckId]);
  const title = deckId === 'all' ? 'All decks' : (derived.groups.find((g) => g.id === deckId)?.group.info.name ?? views[0]?.deck.deck.name ?? 'Deck');

  const [cur, setCur] = useState<Current | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ avoid?: string; restore?: { cardId: string } } | null>({});
  const [history, setHistory] = useState<{ reviewId: string; cardId: string }[]>([]);
  const [reviewed, setReviewed] = useState(0);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const [menu, setMenu] = useState(false);
  const [session, setSession] = useState({ graded: 0, remembered: 0, ms: 0 });
  const companion = useCompanion(settings.companion);

  const f = useMemo(() => makeScheduler(settings.retention), [settings.retention]);

  const play = useCallback(
    (text: string) => speak(text, { voiceURI: settings.voiceURI, rate: settings.speechRate }),
    [settings.voiceURI, settings.speechRate],
  );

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
      const state = derived.states.get(card.id);
      const intro = !state?.startedAt && !isTyped(card);
      const example = pickExample(card, state?.shown ?? 0);
      setCur({ card, note, example, shownAt: Date.now(), intro });
      if (intro && settings.autoPlay && !settings.muted) play(fillCloze(note.examples[example]?.text ?? note.fields.headword ?? ''));
      setRevealed(false);
      setTyped('');
      companion.newCard();
    },
    [derived, play, settings.autoPlay, settings.muted],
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

  const deckOfCur = cur ? derived.cardById.get(cur.card.id)?.deck : undefined;
  const typeMode = cur?.card.template === 'rewrite' || (cur?.card.template === 'cloze' && deckOfCur?.deck.answerMode === 'type');

  const reveal = useCallback(() => {
    if (!cur || revealed || cur.intro) return;
    setRevealed(true);
    if (settings.autoPlay && !settings.muted) {
      if (cur.card.template === 'cloze') play(fillCloze(cur.note.examples[cur.example]?.text ?? ''));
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
            exampleId: cur.note.examples[cur.example]?.id,
            mode: 'srs',
            answer: typeMode && typed.trim() ? typed.trim() : undefined,
          },
          settings,
        );
        setHistory((h) => [...h, { reviewId: line.id, cardId: cur.card.id }]);
        setReviewed((n) => n + 1);
        setSession((x) => ({ graded: x.graded + 1, remembered: x.remembered + (rating > 1 ? 1 : 0), ms: x.ms + Math.min(Date.now() - cur.shownAt, 120000) }));
        companion.graded(rating);
        await refresh();
        setPending({ avoid: cur.card.id });
      } finally {
        setBusy(false);
      }
    },
    [cur, revealed, busy, typed, typeMode, settings, refresh],
  );

  /** Leave a first look: the card counts as started, without a grade, and comes back to be asked soon. */
  const meet = useCallback(async () => {
    if (!cur?.intro || busy) return;
    setBusy(true);
    stopSpeaking();
    try {
      const ms = Date.now() - cur.shownAt;
      const line = await recordReview(
        { cardId: cur.card.id, rating: 0, ms, example: cur.example, exampleId: cur.note.examples[cur.example]?.id, mode: 'intro' },
        settings,
      );
      setHistory((h) => [...h, { reviewId: line.id, cardId: cur.card.id }]);
      setReviewed((n) => n + 1);
      setSession((x) => ({ ...x, ms: x.ms + Math.min(ms, 120000) }));
      await refresh();
      setPending({ avoid: cur.card.id });
    } finally {
      setBusy(false);
    }
  }, [cur, busy, settings, refresh]);

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last || busy) return;
    setBusy(true);
    stopSpeaking();
    try {
      await undoReview(last.reviewId);
      setHistory((h) => h.slice(0, -1));
      setReviewed((n) => Math.max(0, n - 1));
      companion.undone();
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
        if (cur?.intro) void meet();
        else if (!revealed) reveal();
        else void grade(3);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        void grade(Number(e.key) as 1 | 2 | 3 | 4);
      } else if ((e.key === 'r' || e.key === 'R') && cur && (revealed || cur.intro)) {
        play(cur.card.template === 'cloze' ? fillCloze(cur.note.examples[cur.example]?.text ?? '') : (cur.note.fields.models?.[0] ?? ''));
      } else if (e.key === 'z' || e.key === 'Z') {
        void undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, grade, meet, undo, cur, play]);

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
  const remaining = c.new + c.learning + c.review;
  const total = reviewed + remaining;
  const progress = total ? reviewed / total : 1;

  // Swipe down on the card to undo the last grade.
  const swipe = useRef<{ y: number; top: boolean } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const el = e.currentTarget as HTMLElement;
    swipe.current = { y: e.touches[0]?.clientY ?? 0, top: el.scrollTop <= 0 };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s0 = swipe.current;
    swipe.current = null;
    const y = e.changedTouches[0]?.clientY ?? 0;
    if (s0?.top && y - s0.y > 90 && history.length > 0) void undo();
  };

  return (
    <div class="screen study" onPointerDown={companion.poke}>
      <div class="study-top">
        <button class="icon-btn" aria-label="End session" onClick={() => go(home)}>
          <Icon name="close" size={22} />
        </button>
        <div class="track-wrap">
          <div class="track" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={reviewed}>
            <div class="fill" style={{ width: `${progress * 100}%` }} />
            {companion.on && cur && !cur.intro && (
              <span class="perch" style={{ left: `${Math.min(96, Math.max(4, progress * 100))}%` }}>
                <Raven mood={companion.mood} size={46} stepKey={reviewed} />
              </span>
            )}
          </div>
          <span class="track-count num" aria-hidden="true">
            {reviewed}/{total}
          </span>
        </div>
        <button class="icon-btn" aria-label="Card menu: speech speed and audio" onClick={() => setMenu(true)}>
          <Icon name="more" />
        </button>
      </div>

      {!cur ? (
        <Done queue={queue} reviewed={reviewed} session={session} go={go} canUndo={history.length > 0} undo={() => void undo()} companion={companion.on} />
      ) : (
        <>
          <div key={`${cur.card.id}@${cur.shownAt}`} class={`card-area${cur.intro ? ' intro' : ''}`} onClick={() => !typeMode && reveal()} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <div class="card-head">
              <div class="card-head-text">
                <TypeTag type={cur.note.type} />
                <div class="label">
                  {deckOfCur?.deck.name ?? title}
                  {cur.intro ? ' · First look' : kindLabel(derived, queue, cur.card.id)}
                </div>
              </div>
              {cur.intro && settings.companion === 'lively' && <Raven key={cur.card.id} mood="post" size={76} />}
            </div>
            {cur.intro ? (
              <CardIntro card={cur.card} note={cur.note} exampleIdx={cur.example} onPlay={play} />
            ) : cur.card.template === 'rewrite' ? (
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
                      expected={clozeAnswer(cur.note.examples[cur.example]?.text ?? '', cur.card.n)}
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
            <button class="undo" aria-label="Undo last grade" title="Undo (Z), or swipe down on the card" disabled={history.length === 0 || busy} onClick={() => void undo()}>
              <Icon name="undo" size={22} />
            </button>
            {cur.intro ? (
              <button class="btn primary show" disabled={busy} onClick={() => void meet()}>
                Got it
              </button>
            ) : !revealed ? (
              <button class="btn primary show" onClick={reveal}>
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

      {menu && (
        <>
          <div class="sheet-bg" onClick={() => setMenu(false)} />
          <div class="sheet" role="dialog" aria-label="Card menu">
            <button class="row-btn" onClick={toggleRate}>
              <span>Speech speed</span>
              <span>{settings.speechRate === 1 ? 'Normal' : 'Slower (0.85×)'}</span>
            </button>
            <button class="row-btn" onClick={toggleMute}>
              <span>Play the answer aloud</span>
              <span>{settings.muted ? 'Muted' : settings.autoPlay ? 'On' : 'Off in Settings'}</span>
            </button>
            {cur && (
              <button class="row-btn" onClick={() => { setMenu(false); play(cur.card.template === 'cloze' ? fillCloze(cur.note.examples[cur.example]?.text ?? '') : (cur.note.fields.models?.[0] ?? cur.note.fields.headword ?? '')); }}>
                <span>Read the sentence</span>
                <span>R</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function kindLabel(derived: Derived, queue: ReturnType<typeof mergeQueues>, id: string): string {
  if (!derived.states.get(id)) return ' · New';
  return [...queue.learning, ...queue.soon.map((x) => x.card)].some((x) => x.id === id) ? ' · Learning' : '';
}

/**
 * The raven's moods while studying. Reactions play once and return to idle; nothing here
 * delays the next card. Calm keeps it still apart from the big moments; Off hides it.
 */
function useCompanion(level: Settings['companion']) {
  const [mood, setMood] = useState<Mood>('idle');
  const timers = useRef<number[]>([]);
  const streak = useRef(0);
  const lively = level === 'lively';
  const clear = () => {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
  };
  const after = (ms: number, m: Mood) => timers.current.push(window.setTimeout(() => setMood(m), ms));
  const waitTimers = () => {
    if (!lively) return;
    after(20000, 'thinking');
    after(60000, 'dozing');
  };
  useEffect(() => clear, []);
  return {
    on: level !== 'off',
    mood: lively ? mood : 'idle',
    newCard() {
      clear();
      waitTimers();
    },
    graded(rating: number) {
      clear();
      streak.current = rating >= 3 ? streak.current + 1 : 0;
      if (!lively) return;
      const [m, ms]: [Mood, number] =
        rating === 1 ? ['oops', 1800] : streak.current > 0 && streak.current % 5 === 0 ? ['streak', 1300] : rating === 4 ? ['nailed', 1700] : rating === 3 ? ['nod', 500] : ['idle', 0];
      setMood(m);
      if (ms) after(ms, 'idle');
      waitTimers();
    },
    undone() {
      clear();
      streak.current = 0;
      setMood('idle');
    },
    /** Any tap wakes it and restarts the waiting clock. */
    poke() {
      if (!lively) return;
      setMood((m) => (m === 'thinking' || m === 'dozing' ? 'idle' : m));
      clear();
      waitTimers();
    },
  };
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
            <span class="label">Model rewrites</span>
            <ul class="examples">
              {(f.models ?? []).map((m) => (
                <li key={m}>
                  {m}{' '}
                  <button class="play" aria-label="Play" onClick={() => onPlay(m)}>
                    <Icon name="speaker" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {f.why && (
            <div class="field">
              <span class="label">Why they work</span>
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

function Done(props: {
  queue: ReturnType<typeof mergeQueues>;
  reviewed: number;
  session: { graded: number; remembered: number; ms: number };
  go: (p: string) => void;
  canUndo: boolean;
  undo: () => void;
  companion: boolean;
}) {
  const { queue, reviewed, session, go, canUndo, undo, companion } = props;
  const next = queue.laterToday[0];
  const minutes = Math.max(1, Math.round(session.ms / 60000));
  return (
    <div class="empty">
      {companion && <Raven mood={next ? 'dozing' : 'asleep'} size={next ? 120 : 170} label={next ? 'The raven dozes on its perch' : 'The raven asleep on the inkwell'} />}
      <h2>{next ? 'Done for now' : 'Done for today'}</h2>
      <p>
        {next
          ? `The next learning card is due in ${formatInterval(next.due.getTime() - Date.now())}. Stay here and it will appear.`
          : reviewed > 0
            ? 'Rest the quill. New cards and reviews return tomorrow.'
            : 'Nothing is waiting in this deck today. Come back tomorrow.'}
      </p>
      {reviewed > 0 && (
        <div class="stats">
          <div>
            <b class="num">{reviewed}</b>
            <span>{reviewed === 1 ? 'card' : 'cards'}</span>
          </div>
          <div>
            <b class="num">{minutes} min</b>
            <span>studied</span>
          </div>
          {session.graded > 0 && (
            <div>
              <b class="num">{Math.round((session.remembered / session.graded) * 100)}%</b>
              <span>remembered</span>
            </div>
          )}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', width: '100%', maxWidth: '24rem', marginTop: '0.5rem' }}>
        <button class="btn primary wide" onClick={() => go('/')}>
          Back to the library
        </button>
        {canUndo && (
          <button class="btn wide" onClick={undo}>
            Undo last grade
          </button>
        )}
      </div>
    </div>
  );
}
