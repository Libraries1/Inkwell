/**
 * Design tokens: the five themes from the design board. Every colour the app paints comes from here,
 * and tests/contrast.test.ts checks every text and control pair against WCAG.
 */

export const THEME_IDS = ['obsidian', 'inkwell', 'candlelight', 'parchment', 'vellum'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** Kinds of card, as the study header colours them. */
export const CARD_KINDS = ['nuance', 'trap', 'collocation', 'phrasal', 'idiom', 'grammar', 'rewrite'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export interface Theme {
  name: string;
  mode: 'dark' | 'light';
  /** When to use it, shown in Settings. */
  when: string;
  paper: string;
  surface: string;
  raised: string;
  line: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  /** Decoration only (ornaments, the logo). On light themes it is never used for text. */
  deco: string;
  again: string;
  hard: string;
  good: string;
  easy: string;
  /** Label text on the grade buttons. */
  gradeLabel: string;
  /** One colour per kind of card, filled behind its name in the study header (label text is gradeLabel). */
  types: Record<CardKind, string>;
  /** The raven: outline, body, details inside the body, pupil, letter paper, sheen. */
  raven: { line: string; body: string; detail: string; pupil: string; paper: string; sheen: string };
  /** The gold-leaf gradient on the logo; light themes use flat decoration colour. */
  gold: [string, string, string, string];
}

const GOLD: Theme['gold'] = ['#F3DB94', '#D2A552', '#B98A3E', '#E9C979'];

export const THEMES: Record<ThemeId, Theme> = {
  obsidian: {
    name: 'Obsidian', mode: 'dark', when: 'True black for the darkest room',
    paper: '#000000', surface: '#101012', raised: '#1A1A1E', line: '#34343A', ink: '#E4DED2', muted: '#A29D94',
    accent: '#9DBCEB', onAccent: '#0A0F1A', deco: '#9DBCEB',
    again: '#C8656C', hard: '#A8893A', good: '#4E9A86', easy: '#6F7FD0', gradeLabel: '#0B0B0C',
    types: { nuance: '#7FB2F0', trap: '#F0876B', collocation: '#7CC48A', phrasal: '#E6B84A', idiom: '#E58FC0', grammar: '#B39DF0', rewrite: '#5CC8C8' },
    raven: { line: '#E4DED2', body: '#1A1A1E', detail: '#E4DED2', pupil: '#000000', paper: '#E4DED2', sheen: '#34343A' },
    gold: GOLD,
  },
  inkwell: {
    name: 'Inkwell', mode: 'dark', when: 'Everyday night study',
    paper: '#0F1420', surface: '#161D2C', raised: '#1F2739', line: '#323C52', ink: '#EFE8D8', muted: '#A7A08F',
    accent: '#D8B266', onAccent: '#1A1306', deco: '#D8B266',
    again: '#CC676D', hard: '#B39343', good: '#56A08C', easy: '#7B8AD6', gradeLabel: '#0D111B',
    types: { nuance: '#7FB2F0', trap: '#F0876B', collocation: '#7CC48A', phrasal: '#E6B84A', idiom: '#E58FC0', grammar: '#B39DF0', rewrite: '#5CC8C8' },
    raven: { line: '#EFE8D8', body: '#1F2739', detail: '#EFE8D8', pupil: '#0F1420', paper: '#EFE8D8', sheen: '#323C52' },
    gold: GOLD,
  },
  candlelight: {
    name: 'Candlelight', mode: 'dark', when: 'Bedtime, no blue light',
    paper: '#1C140E', surface: '#261B13', raised: '#31241A', line: '#4A3826', ink: '#D9C7A6', muted: '#A8957A',
    accent: '#E39456', onAccent: '#1C0F05', deco: '#E39456',
    again: '#C2635A', hard: '#B8964A', good: '#7FA06A', easy: '#B07AA0', gradeLabel: '#170F09',
    types: { nuance: '#E0CFA0', trap: '#E07A52', collocation: '#B4BE5A', phrasal: '#D6A62E', idiom: '#DB8FA0', grammar: '#B790B4', rewrite: '#93A98F' },
    raven: { line: '#D9C7A6', body: '#31241A', detail: '#D9C7A6', pupil: '#1C140E', paper: '#D9C7A6', sheen: '#4A3826' },
    gold: ['#F2C38E', '#E39456', '#C47438', '#EDB27A'],
  },
  parchment: {
    name: 'Parchment', mode: 'light', when: 'Warm daytime',
    paper: '#F2E8D3', surface: '#FAF3E3', raised: '#FFFAEF', line: '#D9C9A8', ink: '#3A2A1B', muted: '#6B5843',
    accent: '#7E2632', onAccent: '#FFF6EA', deco: '#A9843B',
    again: '#8E2F36', hard: '#7A5A14', good: '#2F6656', easy: '#3F4C93', gradeLabel: '#FFF8EC',
    types: { nuance: '#2456A6', trap: '#A33B1E', collocation: '#2E6B34', phrasal: '#7A5600', idiom: '#A02C6E', grammar: '#5B3BA8', rewrite: '#14666B' },
    raven: { line: '#3A2A1B', body: '#3A2A1B', detail: '#FAF3E3', pupil: '#3A2A1B', paper: '#FFFAEF', sheen: '#5A4632' },
    gold: ['#A9843B', '#A9843B', '#A9843B', '#A9843B'],
  },
  vellum: {
    name: 'Vellum', mode: 'light', when: 'Crisp daytime',
    paper: '#F3F4F1', surface: '#FFFFFF', raised: '#FFFFFF', line: '#D5D8D2', ink: '#22262B', muted: '#565C64',
    accent: '#2840B0', onAccent: '#FFFFFF', deco: '#2840B0',
    again: '#9A2F38', hard: '#7C5A10', good: '#2B6857', easy: '#3A47A0', gradeLabel: '#FFFFFF',
    types: { nuance: '#2456A6', trap: '#A33B1E', collocation: '#2E6B34', phrasal: '#7A5600', idiom: '#A02C6E', grammar: '#5B3BA8', rewrite: '#14666B' },
    raven: { line: '#22262B', body: '#22262B', detail: '#FFFFFF', pupil: '#22262B', paper: '#FFFFFF', sheen: '#3D434B' },
    gold: ['#2840B0', '#2840B0', '#2840B0', '#2840B0'],
  },
};

/** High contrast: secondary text becomes full ink and hairlines become clearly visible. */
export function contrastVariant(t: Theme): Theme {
  return { ...t, muted: t.ink, line: t.muted };
}

export function cssVars(t: Theme): Record<string, string> {
  return {
    '--paper': t.paper, '--surface': t.surface, '--raised': t.raised, '--line': t.line,
    '--ink': t.ink, '--muted': t.muted, '--accent': t.accent, '--on-accent': t.onAccent, '--deco': t.deco,
    '--again': t.again, '--hard': t.hard, '--good': t.good, '--easy': t.easy, '--grade-label': t.gradeLabel,
    ...Object.fromEntries(CARD_KINDS.map((k) => [`--type-${k}`, t.types[k]])),
    '--rv-line': t.raven.line, '--rv-body': t.raven.body, '--rv-detail': t.raven.detail, '--rv-pupil': t.raven.pupil,
    '--rv-paper': t.raven.paper, '--rv-sheen': t.raven.sheen,
    '--gold-1': t.gold[0], '--gold-2': t.gold[1], '--gold-3': t.gold[2], '--gold-4': t.gold[3],
  };
}

/** Paint the theme onto <html>, the browser chrome and the pre-paint cache. */
export function applyTheme(id: ThemeId, highContrast: boolean, textScale: number): void {
  const base = THEMES[id] ?? THEMES.inkwell;
  const t = highContrast ? contrastVariant(base) : base;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(cssVars(t))) root.style.setProperty(k, v);
  root.dataset.theme = id;
  root.dataset.mode = t.mode;
  root.dataset.contrast = highContrast ? 'high' : 'normal';
  root.style.colorScheme = t.mode;
  root.style.fontSize = `${Math.round(16 * textScale * 100) / 100}px`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.paper);
  try {
    localStorage.setItem('inkwell-paint', JSON.stringify({ paper: t.paper, ink: t.ink, mode: t.mode }));
  } catch {
    /* private mode: the next launch paints the default first */
  }
}

// WCAG 2 contrast.
function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
