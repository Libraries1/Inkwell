import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../lib/schema';
import { Logo, Raven } from './Art';
import { THEME_IDS, THEMES } from './theme';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}
let deferred: InstallPrompt | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
  });
}

function installed(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Two screens on first launch: install to the home screen, then pick a theme. */
export function Welcome({ settings, save }: { settings: Settings; save: (s: Settings) => Promise<void> }) {
  const [step, setStep] = useState(0);
  const [canPrompt, setCanPrompt] = useState(!!deferred);
  useEffect(() => {
    const on = () => setCanPrompt(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  const set = (patch: Partial<Settings>) => void save({ ...settings, ...patch });

  if (step === 0) {
    return (
      <div class="screen welcome">
        <Raven mood="hello" size={132} />
        <h1>Welcome to Inkwell</h1>
        <p>A quiet study for the words you write with. Every card is English to English, built from real books and your own chapters.</p>
        {!installed() && (
          <div class="steps panel grain">
            <span class="label">First, keep it on your home screen</span>
            {canPrompt ? (
              <button
                class="btn primary wide"
                onClick={() => {
                  void deferred?.prompt();
                  deferred = null;
                  setCanPrompt(false);
                }}
              >
                Install Inkwell
              </button>
            ) : (
              <>
                <div>
                  <b>Android</b>
                  <span>Open the browser menu (⋮) and choose Install app or Add to Home screen.</span>
                </div>
                <div>
                  <b>iPhone</b>
                  <span>Tap Share, then Add to Home Screen.</span>
                </div>
              </>
            )}
            <span class="hint">Installed, it works offline and the browser keeps your reviews safe.</span>
          </div>
        )}
        <div class="dots" aria-hidden="true">
          <i class="on" />
          <i />
        </div>
        <button class="btn primary wide" style={{ maxWidth: '24rem' }} onClick={() => setStep(1)}>
          Next
        </button>
      </div>
    );
  }
  return (
    <div class="screen welcome">
      <Logo size={72} />
      <h1>Pick your light</h1>
      <p>You can change it any time in Settings.</p>
      <div class="themes" role="group" aria-label="Theme" style={{ width: '100%', maxWidth: '24rem' }}>
        {THEME_IDS.map((id) => {
          const t = THEMES[id];
          return (
            <button key={id} class="theme-pick" aria-pressed={settings.theme === id} onClick={() => set({ theme: id })}>
              <span class="swatch" style={{ background: t.paper }}>
                <b style={{ color: t.ink }}>Aa</b>
                <i style={{ background: t.accent }} />
                <em>
                  {[t.again, t.hard, t.good, t.easy].map((c) => <u key={c} style={{ background: c }} />)}
                </em>
              </span>
              {t.name}
            </button>
          );
        })}
      </div>
      <p class="hint">{THEMES[settings.theme].when}.</p>
      <div class="dots" aria-hidden="true">
        <i />
        <i class="on" />
      </div>
      <button class="btn primary wide" style={{ maxWidth: '24rem' }} onClick={() => set({ welcomed: true })}>
        Start studying
      </button>
    </div>
  );
}
