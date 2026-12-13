/** Anki-style cloze parsing: {{c1::answer}} and {{c1::answer::hint}}. */

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'cloze'; n: number; answer: string; hint?: string };

const CLOZE_RE = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

export function parseCloze(src: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of src.matchAll(CLOZE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push({ kind: 'text', text: src.slice(last, idx) });
    const seg: Segment = { kind: 'cloze', n: Number(m[1]), answer: m[2] ?? '' };
    if (m[3]) seg.hint = m[3];
    out.push(seg);
    last = idx + m[0].length;
  }
  if (last < src.length) out.push({ kind: 'text', text: src.slice(last) });
  return out;
}

/** Cloze numbers used in a sentence, sorted. */
export function clozeNumbers(src: string): number[] {
  const set = new Set<number>();
  for (const s of parseCloze(src)) if (s.kind === 'cloze') set.add(s.n);
  return [...set].sort((a, b) => a - b);
}

/** The sentence with every cloze filled in: for audio and plain display. */
export function fillCloze(src: string): string {
  return parseCloze(src)
    .map((s) => (s.kind === 'text' ? s.text : s.answer))
    .join('');
}

/** Answers for cloze n, joined when one cloze number appears several times. */
export function clozeAnswer(src: string, n: number): string {
  return parseCloze(src)
    .filter((s): s is Extract<Segment, { kind: 'cloze' }> => s.kind === 'cloze' && s.n === n)
    .map((s) => s.answer)
    .join(' … ');
}

/** Forgiving compare for typed answers: case, punctuation and extra spaces are ignored. */
export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function answersMatch(typed: string, expected: string): boolean {
  const t = normalizeAnswer(typed);
  if (!t) return false;
  // Accept either the full answer or any one variant separated by " / ".
  return expected.split(/\s+\/\s+| … /).some((e) => normalizeAnswer(e) === t) || normalizeAnswer(expected) === t;
}
