/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD_KINDS, contrast, contrastVariant, THEME_IDS, THEMES, type Theme } from '../src/ui/theme';
import { streakDays } from '../src/lib/store';

const GRADES = ['again', 'hard', 'good', 'easy'] as const;

function pairs(t: Theme): [string, string, string, number][] {
  const out: [string, string, string, number][] = [];
  for (const bg of ['paper', 'surface', 'raised'] as const) {
    out.push([`ink on ${bg}`, t.ink, t[bg], 4.5]);
    out.push([`muted on ${bg}`, t.muted, t[bg], 4.5]);
    out.push([`accent text on ${bg}`, t.accent, t[bg], 4.5]);
  }
  out.push(['on-accent on accent', t.onAccent, t.accent, 4.5]);
  for (const g of GRADES) {
    out.push([`${g} button on paper`, t[g], t.paper, 3]);
    out.push([`${g} button on surface`, t[g], t.surface, 3]);
    out.push([`label on ${g}`, t.gradeLabel, t[g], 4.5]);
    out.push([`${g} dot on surface`, t[g], t.surface, 3]);
  }
  for (const k of CARD_KINDS) {
    out.push([`label on ${k} type`, t.gradeLabel, t.types[k], 4.5]);
    out.push([`${k} type on paper`, t.types[k], t.paper, 3]);
  }
  out.push(['raven outline on paper', t.raven.line, t.paper, 3]);
  return out;
}

describe('every theme passes WCAG contrast', () => {
  for (const id of THEME_IDS) {
    for (const hc of [false, true]) {
      const t = hc ? contrastVariant(THEMES[id]) : THEMES[id];
      it(`${t.name}${hc ? ' (high contrast)' : ''}`, () => {
        const fails = pairs(t)
          .map(([name, fg, bg, min]) => ({ name, ratio: Math.round(contrast(fg, bg) * 100) / 100, min }))
          .filter((p) => p.ratio < p.min);
        expect(fails).toEqual([]);
      });
    }
  }
  it('gives every kind of card its own colour', () => {
    for (const id of THEME_IDS) expect(new Set(Object.values(THEMES[id].types)).size).toBe(CARD_KINDS.length);
  });
  it('Candlelight has no blue anywhere', () => {
    const t = THEMES.candlelight;
    const colours = [t.paper, t.surface, t.raised, t.line, t.ink, t.muted, t.accent, t.again, t.hard, t.good, t.easy, ...Object.values(t.types)];
    for (const c of colours) {
      const [r, , b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect(b!).toBeLessThanOrEqual(r!);
    }
  });
});

describe('design assets stay small', () => {
  it('fonts, grain and art are under 200 KB compressed', () => {
    const dir = join(__dirname, '../src/assets/fonts');
    let total = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.woff2'))) total += statSync(join(dir, f)).size; // already compressed
    total += statSync(join(__dirname, '../src/assets/grain.png')).size;
    for (const f of ['../src/ui/art.ts', '../src/raven.css']) total += gzipSync(readFileSync(join(__dirname, f))).length;
    expect(total).toBeLessThan(200 * 1024);
  });
});

describe('streakDays', () => {
  const line = (ts: string, id: string) => ({ id, cardId: 'n_a:cloze', ts, rating: 3, ms: 1, example: 0, mode: 'srs' as const, device: 'd', app: 't', synced: 1 as const });
  it('counts consecutive study days, allowing today to be still open', () => {
    const now = new Date(2026, 11, 13, 12);
    const log = [line(new Date(2026, 11, 12, 22).toISOString(), 'a'), line(new Date(2026, 11, 11, 9).toISOString(), 'b'), line(new Date(2026, 11, 9, 9).toISOString(), 'c')];
    expect(streakDays(log, 4, now)).toBe(2);
    expect(streakDays([...log, line(new Date(2026, 11, 13, 8).toISOString(), 'd')], 4, now)).toBe(3);
    expect(streakDays([], 4, now)).toBe(0);
  });
  it('treats reviews before the reset hour as the previous day', () => {
    const now = new Date(2026, 11, 13, 12);
    const log = [line(new Date(2026, 11, 13, 2).toISOString(), 'a'), line(new Date(2026, 11, 11, 20).toISOString(), 'b')];
    expect(streakDays(log, 4, now)).toBe(2);
  });
});
