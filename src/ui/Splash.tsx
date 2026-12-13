import { useEffect, useState } from 'preact/hooks';
import { Logo } from './Art';

const KEY = 'inkwell-opened';

/** The opening animation: first launch of the day only, 700 ms at most, tap to skip. */
export function useSplash(): boolean {
  const [show] = useState(() => {
    try {
      const today = new Date().toDateString();
      if (localStorage.getItem(KEY) === today) return false;
      localStorage.setItem(KEY, today);
      return true;
    } catch {
      return false;
    }
  });
  return show;
}

export function Splash() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), 820);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <div class="splash" onClick={() => setGone(true)} aria-hidden="true">
      <span class="drop" />
      <span class="ripple" />
      <Logo size={88} />
      <span class="wordmark">Inkwell</span>
    </div>
  );
}
