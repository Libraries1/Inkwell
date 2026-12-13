import { useEffect, useRef, useState } from 'preact/hooks';
import { BADGES, ICONS, LOGO, RAVEN, SEALS, VIGNETTES } from './art';

export type IconName = keyof typeof ICONS;
export type VignetteKind = keyof typeof VIGNETTES;
export type BadgeKind = keyof typeof BADGES;
export type SealState = keyof typeof SEALS;
export type Mood = 'idle' | 'hello' | 'nod' | 'nailed' | 'streak' | 'oops' | 'thinking' | 'dozing' | 'post' | 'asleep';

/** Our own static SVG strings from the design board; nothing user-supplied goes through here. */
function Svg({ svg, cls, size, label }: { svg: string; cls?: string; size?: number; label?: string }) {
  return (
    <span
      class={`art ${cls ?? ''}`}
      style={size ? { width: `${size / 16}rem`, height: `${size / 16}rem` } : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function Icon({ name, size = 24, label }: { name: IconName; size?: number; label?: string }) {
  return <Svg svg={ICONS[name]} cls="icon" size={size} label={label} />;
}

export function Logo({ size = 40 }: { size?: number }) {
  return <Svg svg={LOGO} cls="logo" size={size} />;
}

export function Seal({ state, size = 24 }: { state: SealState; size?: number }) {
  return <Svg svg={SEALS[state]} cls={`seal seal-${state}`} size={size} />;
}

export function Vignette({ kind, size = 64, badge }: { kind: VignetteKind; size?: number; badge?: BadgeKind }) {
  return (
    <span class="vignette" style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}>
      <Svg svg={VIGNETTES[kind]} />
      {badge && <Svg svg={BADGES[badge]} cls="badge-glyph" />}
    </span>
  );
}

const CROPPED = RAVEN.replace('viewBox="0 0 160 190"', 'viewBox="8 40 144 150"');

/** The raven companion. Standing moods crop the empty sky; `asleep` needs the full frame for the inkwell. */
export function Raven({ mood, size = 64, label, stepKey }: { mood: Mood; size?: number; label?: string; stepKey?: number }) {
  const full = mood === 'asleep';
  const h = full ? (size * 190) / 160 : (size * 150) / 144;
  // A little hop each time it moves along the progress line.
  const [stepping, setStepping] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setStepping(true);
    const t = setTimeout(() => setStepping(false), 520);
    return () => clearTimeout(t);
  }, [stepKey]);
  return (
    <span
      class={`raven m-${mood}${stepping && mood === 'idle' ? ' stepping' : ''}`}
      style={{ width: `${size / 16}rem`, height: `${h / 16}rem` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: full ? RAVEN : CROPPED }}
    />
  );
}

/** Pick a deck's vignette from its id or name until decks carry their own art (phase 4a). */
export function artFor(id: string, name = ''): VignetteKind {
  const s = `${id} ${name}`.toLowerCase();
  if (/phrasal/.test(s)) return 'phrasal';
  if (/idiom|proverb|expression/.test(s)) return 'idioms';
  if (/colloc/.test(s)) return 'collocations';
  if (/grammar|preposition|tense|article/.test(s)) return 'grammar';
  if (/spanish|trap|calque|false/.test(s)) return 'traps';
  if (/usage|confus|register|style|rewrite|punctu/.test(s)) return 'usage';
  return 'vocabulary';
}
