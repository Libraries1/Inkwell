import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Settings as S } from '../lib/schema';
import { groupEnglishVoices, loadVoices, speak, speechSupported, type VoiceGroup } from '../lib/speech';
import { parseRepo } from '../lib/github';
import { APP_VERSION, exportAll, importText, removeDeck, type Derived } from '../lib/store';
import { syncStatus } from '../lib/syncer';
import { getGitHubSettings, resetSyncMeta, setGitHubSettings } from '../lib/syncstore';
import { useSyncStatus } from './SyncDot';
import { TabBar } from './TabBar';
import { THEME_IDS, THEMES } from './theme';

interface Props {
  settings: S;
  derived: Derived;
  save: (s: S) => Promise<void>;
  refresh: () => Promise<void>;
  go: (p: string) => void;
  persisted: boolean | null;
  runSync: (push: boolean) => Promise<void>;
  path: string;
}

function defaultRepo(): string {
  const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  return m ? `${m[1]}/Inkwell-data` : '';
}

function GitHubSection({ runSync, deviceId }: { runSync: (push: boolean) => Promise<void>; deviceId: string }) {
  const status = useSyncStatus();
  const [repo, setRepo] = useState('');
  const [branch, setBranch] = useState('main');
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState<{ repo: string; branch: string; hasToken: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    void getGitHubSettings().then((g) => {
      setRepo(g?.repo ?? defaultRepo());
      setBranch(g?.branch ?? 'main');
      setSaved(g ? { repo: g.repo, branch: g.branch, hasToken: !!g.token } : null);
    });
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setResult(null);
    try {
      await fn();
      await runSync(true);
      const s = syncStatus();
      setResult(s.state === 'error' ? { text: s.message ?? 'Sync failed.', error: true } : s.state === 'offline' ? { text: 'Saved. You are offline; sync will run when you reconnect.' } : { text: 'Connected and synced.' });
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    run(async () => {
      const current = await getGitHubSettings();
      const t = token.trim() || current?.token || '';
      if (current && (current.repo !== repo.trim() || current.branch !== branch.trim())) await resetSyncMeta();
      await setGitHubSettings({ repo: repo.trim(), branch: branch.trim() || 'main', token: t });
      setToken('');
      setSaved({ repo: repo.trim(), branch: branch.trim() || 'main', hasToken: !!t });
    });

  const disconnect = async () => {
    await setGitHubSettings(null);
    await resetSyncMeta();
    setSaved(null);
    setResult({ text: 'Disconnected. Your decks and reviews stay on this device.' });
    await runSync(false);
  };

  const validRepo = parseRepo(repo) !== null;
  const canSave = validRepo && (token.trim().length > 0 || saved?.hasToken) && !busy;

  return (
    <section class="grain">
      <h2>GitHub sync</h2>
      {result && <p class={`hint ${result.error ? 'danger' : 'ok-text'}`}>{result.text}</p>}
      <label for="repo">Data repository</label>
      <input id="repo" type="text" autocapitalize="off" spellcheck={false} placeholder="owner/Inkwell-data" value={repo} onInput={(e) => setRepo((e.target as HTMLInputElement).value)} />
      <label for="branch">Branch</label>
      <input id="branch" type="text" autocapitalize="off" spellcheck={false} value={branch} onInput={(e) => setBranch((e.target as HTMLInputElement).value)} />
      <label for="token">Access token</label>
      <input id="token" type="password" autocomplete="off" placeholder={saved?.hasToken ? 'Saved on this device (paste to replace)' : 'github_pat_…'} value={token} onInput={(e) => setToken((e.target as HTMLInputElement).value)} />
      <p class="hint">
        Create a{' '}
        <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">
          fine-grained token
        </a>{' '}
        with access to only the data repository, permission Contents: read and write, and a 1-year expiry. It stays on this device and is never exported.
      </p>
      <div class="inline" style={{ marginTop: 10 }}>
        <button class="btn primary" disabled={!canSave} onClick={() => void connect()}>
          {busy ? 'Syncing…' : saved ? 'Save and sync' : 'Connect'}
        </button>
        {saved && (
          <button class="btn" disabled={busy} onClick={() => void run(resetSyncMeta)}>
            Pull everything again
          </button>
        )}
      </div>
      {saved && (
        <>
          <p class="hint">
            Status: {status.state === 'error' ? `error: ${status.message ?? ''}` : status.state}
            {status.pending ? `, ${status.pending} change${status.pending === 1 ? '' : 's'} waiting` : ''}
            {status.lastSync ? `. Last sync ${new Date(status.lastSync).toLocaleString()}` : ''}. This device writes to reviews/{deviceId}/.
          </p>
          <button class="btn wide danger" style={{ marginTop: 10 }} disabled={busy} onClick={() => void disconnect()}>
            Disconnect this device
          </button>
        </>
      )}
    </section>
  );
}

export function Settings({ settings, derived, save, refresh, go, persisted, runSync, path }: Props) {
  const [groups, setGroups] = useState<VoiceGroup[]>([]);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [deviceId, setDeviceId] = useState(settings.deviceId);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadVoices().then((v) => setGroups(groupEnglishVoices(v)));
  }, []);

  const set = (patch: Partial<S>) => void save({ ...settings, ...patch });

  const doExport = async () => {
    const text = await exportAll();
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `inkwell-backup-${settings.deviceId}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg({ text: 'Backup downloaded.' });
  };

  const doImport = async (file: File) => {
    try {
      const r = await importText(await file.text());
      await refresh();
      const parts = [];
      if (r.decks.length) parts.push(`decks: ${r.decks.join(', ')}`);
      parts.push(`${r.lines} new review lines`);
      setMsg({
        text: `Imported ${parts.join('; ')}.${r.errors.length ? ` Skipped: ${r.errors.join('; ')}` : ''}`,
        error: r.errors.length > 0,
      });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), error: true });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const setLimit = (id: string, key: 'newPerDay' | 'reviewsPerDay', value: number, fallback: { newPerDay: number; reviewsPerDay: number }) => {
    const cur = settings.limits[id] ?? fallback;
    set({ limits: { ...settings.limits, [id]: { ...cur, [key]: Math.max(0, Math.floor(value || 0)) } } });
  };

  return (
    <div class="screen settings tabs">
      <h1 class="page-title">Settings</h1>

      {msg && <div class={msg.error ? 'banner' : 'notice'} role="status">{msg.text}</div>}

      <section class="grain">
        <h2>Appearance</h2>
        <div class="themes" role="group" aria-label="Theme">
          {THEME_IDS.map((id) => {
            const t = THEMES[id];
            return (
              <button key={id} class="theme-pick" aria-pressed={settings.theme === id} title={t.when} onClick={() => set({ theme: id })}>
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
        <div class="toggle">
          <label for="hc">High contrast</label>
          <input id="hc" class="switch" type="checkbox" checked={settings.highContrast} onChange={(e) => set({ highContrast: (e.target as HTMLInputElement).checked })} />
        </div>
        <label for="ts">Text size: {Math.round(settings.textScale * 100)}%</label>
        <input id="ts" type="range" min={0.85} max={1.4} step={0.05} value={settings.textScale} onChange={(e) => set({ textScale: Number((e.target as HTMLInputElement).value) })} />
        <label>The raven</label>
        <div class="seg">
          {(['lively', 'calm', 'off'] as const).map((c) => (
            <button key={c} class={settings.companion === c ? 'on' : ''} aria-pressed={settings.companion === c} onClick={() => set({ companion: c })}>
              {c === 'lively' ? 'Lively' : c === 'calm' ? 'Calm' : 'Off'}
            </button>
          ))}
        </div>
        <p class="hint">
          {settings.companion === 'lively'
            ? 'Reacts to your grades, wonders with you on hard cards, and sleeps when you finish.'
            : settings.companion === 'calm'
              ? 'Keeps still while you study; still waves hello and sleeps when you finish.'
              : 'The raven stays away.'}
        </p>
      </section>

      <GitHubSection runSync={runSync} deviceId={settings.deviceId} />

      <section class="grain">
        <h2>Study</h2>
        <label for="ret">Desired retention: {Math.round(settings.retention * 100)}%</label>
        <input id="ret" type="range" min={0.8} max={0.95} step={0.01} value={settings.retention} onChange={(e) => set({ retention: Number((e.target as HTMLInputElement).value) })} />
        <p class="hint">Higher means more reviews and fewer forgotten cards. 90% is the usual choice.</p>

        <label>New card order</label>
        <div class="seg">
          <button class={settings.newOrder === 'deck' ? 'on' : ''} onClick={() => set({ newOrder: 'deck' })}>Deck order</button>
          <button class={settings.newOrder === 'random' ? 'on' : ''} onClick={() => set({ newOrder: 'random' })}>Random</button>
        </div>

        <label for="reset">Next day starts at</label>
        <select id="reset" value={settings.resetHour} onChange={(e) => set({ resetHour: Number((e.target as HTMLSelectElement).value) })}>
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>
          ))}
        </select>
      </section>

      <section class="grain">
        <h2>Daily limits on this device</h2>
        <div class="limits">
          <span class="h">Deck</span>
          <span class="h">New</span>
          <span class="h">Reviews</span>
          {derived.decks.map((d) => (
            <Fragment key={d.deck.deck.id}>
              <span>{d.deck.deck.name}</span>
              <input type="number" min={0} inputMode="numeric" value={d.limits.newPerDay} onChange={(e) => setLimit(d.deck.deck.id, 'newPerDay', Number((e.target as HTMLInputElement).value), d.limits)} />
              <input type="number" min={0} inputMode="numeric" value={d.limits.reviewsPerDay} onChange={(e) => setLimit(d.deck.deck.id, 'reviewsPerDay', Number((e.target as HTMLInputElement).value), d.limits)} />
            </Fragment>
          ))}
        </div>
        <p class="hint">Deck files set the defaults (usually 6 new and 200 reviews a day).</p>
      </section>

      <section class="grain">
        <h2>Audio</h2>
        {!speechSupported() ? (
          <p class="hint">This browser has no speech voices.</p>
        ) : (
          <>
            <label for="voice">Voice</label>
            <div class="inline">
              <select id="voice" value={settings.voiceURI ?? ''} onChange={(e) => set({ voiceURI: (e.target as HTMLSelectElement).value || null })}>
                <option value="">Device default (English)</option>
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>{`${v.name}${v.localService ? '' : ' (online)'}`}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button class="btn" style={{ flex: '0 0 auto' }} onClick={() => speak('She clambered over the broken wall.', { voiceURI: settings.voiceURI, rate: settings.speechRate })}>
                Test
              </button>
            </div>
            <label>Speed</label>
            <div class="seg">
              <button class={settings.speechRate === 0.85 ? 'on' : ''} onClick={() => set({ speechRate: 0.85 })}>0.85×</button>
              <button class={settings.speechRate === 1 ? 'on' : ''} onClick={() => set({ speechRate: 1 })}>1.0×</button>
            </div>
            <div class="toggle" style={{ marginTop: 10 }}>
              <label for="ap">Read the answer aloud on flip</label>
              <input id="ap" class="switch" type="checkbox" checked={settings.autoPlay} onChange={(e) => set({ autoPlay: (e.target as HTMLInputElement).checked })} />
            </div>
            <p class="hint">
              Better voices: on Android, install Google's English voices (Settings › Text-to-speech). On iPhone, download an Enhanced or Premium English voice
              (Settings › Accessibility › Spoken Content › Voices › English).
            </p>
          </>
        )}
      </section>

      <section class="grain">
        <h2>Backup</h2>
        <div class="inline">
          <button class="btn" onClick={() => void doExport()}>Export all</button>
          <button class="btn" onClick={() => fileRef.current?.click()}>Import</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,.jsonl,application/json" style={{ display: 'none' }} onChange={(e) => {
          const file = (e.target as HTMLInputElement).files?.[0];
          if (file) void doImport(file);
        }} />
        <p class="hint">Export saves decks, every review and settings in one JSON file. Import accepts that backup, a single deck file, or a review log (.jsonl). Reviews already on this device are skipped.</p>
        <p class="hint">Storage: {persisted === null ? 'checking…' : persisted ? 'protected from automatic clearing.' : 'not yet protected; install to the home screen.'}</p>
      </section>

      <section class="grain">
        <h2>Device</h2>
        <label for="dev">Device id</label>
        <div class="inline">
          <input id="dev" type="text" value={deviceId} onInput={(e) => setDeviceId((e.target as HTMLInputElement).value)} />
          <button class="btn" style={{ flex: '0 0 auto' }} disabled={!/^[a-z0-9-]{2,32}$/.test(deviceId) || deviceId === settings.deviceId} onClick={() => set({ deviceId })}>
            Save
          </button>
        </div>
        <p class="hint">Lowercase letters, digits and dashes. It names this device's folder of review logs on GitHub. Give each device its own id; changing it later starts a new folder.</p>
        {derived.decks.some((d) => d.deck.deck.id === 'sample') && (
          <button class="btn wide danger" style={{ marginTop: 12 }} onClick={() => void removeDeck('sample').then(refresh)}>
            Remove the sample deck
          </button>
        )}
      </section>

      <div class="version">Inkwell {APP_VERSION}</div>
      <TabBar path={path} go={go} />
    </div>
  );
}
