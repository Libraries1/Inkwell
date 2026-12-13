/** Device voice through the Web Speech API: free, offline, no key. */

export interface VoiceGroup {
  label: string;
  voices: SpeechSynthesisVoice[];
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Voices load asynchronously on most browsers; resolve once they are available. */
export function loadVoices(timeoutMs = 2000): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

/** English voices only, grouped US / UK / other English. */
export function groupEnglishVoices(voices: SpeechSynthesisVoice[]): VoiceGroup[] {
  const en = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const us = en.filter((v) => /^en[-_]US/i.test(v.lang));
  const uk = en.filter((v) => /^en[-_]GB/i.test(v.lang));
  const other = en.filter((v) => !us.includes(v) && !uk.includes(v));
  return [
    { label: 'US', voices: us },
    { label: 'UK', voices: uk },
    { label: 'Other English', voices: other },
  ].filter((g) => g.voices.length > 0);
}

export function pickVoice(voices: SpeechSynthesisVoice[], uri: string | null): SpeechSynthesisVoice | undefined {
  const en = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  return en.find((v) => v.voiceURI === uri) ?? en.find((v) => v.default) ?? en.find((v) => /^en[-_]US/i.test(v.lang)) ?? en[0];
}

let cached: SpeechSynthesisVoice[] = [];
if (speechSupported()) void loadVoices().then((v) => (cached = v));

export function speak(text: string, opts: { voiceURI: string | null; rate: number }): void {
  if (!speechSupported() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = cached.length ? cached : synth.getVoices();
  const v = pickVoice(voices, opts.voiceURI);
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else {
    u.lang = 'en-US';
  }
  u.rate = opts.rate;
  synth.speak(u);
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
