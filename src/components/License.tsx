import { useEffect, useState, type FormEvent } from 'react';
import { closeUnlock, FREE_MS, openUnlock, useFree, useLicense, useUnlockReason } from '../lib/license';
import { liveStreamer } from '../lib/liveStream';
import { openExternal } from '../lib/openExternal';
import { formatDuration } from '../lib/settings';

const day = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** In the header of the free version: says so, and opens the unlock window. */
export function FreeBadge() {
  const free = useFree();
  const status = useLicense();
  if (!free || !status) return null;
  return (
    <button className="free-badge" title="Enter your licence key, or buy MusicTutor" onClick={() => openUnlock()}>
      Free<span> · Unlock</span>
    </button>
  );
}

/** Where a licence key is typed. Opened by the person, or when a free limit is reached. */
export function UnlockWindow() {
  const bridge = window.pianoTutorDesktop;
  const status = useLicense();
  const reason = useUnlockReason();
  const [key, setKey] = useState('');
  const [sending, setSending] = useState(false);
  const licensed = status?.state === 'licensed';

  // The shell says the key is good: the limits are off, so get out of the way.
  useEffect(() => { if (licensed) { closeUnlock(); setKey(''); } }, [licensed]);

  const open = reason !== null && Boolean(status) && !licensed;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeUnlock(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !status) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    try { await bridge?.activateLicense?.(key); } catch { /* the shell reports its own failures */ } finally { setSending(false); }
  };
  const checking = sending || status.checking;

  return (
    <div className="gate unlock" role="dialog" aria-modal="true" aria-label="Unlock MusicTutor">
      <div className="gate-card">
        <div className="brand">
          <span className="brand-bars" aria-hidden="true">▮▮▮▮</span>
          <strong>Music<span>Tutor</span></strong>
        </div>
        <form onSubmit={submit}>
          <h1>{status.ended ? 'This licence has ended' : 'Unlock the full version'}</h1>
          {reason && <p className="unlock-reason">{reason}</p>}
          <ul>
            <li>Record and stream for as long as you like</li>
            <li>No MusicTutor mark on your videos</li>
            <li>Separate as many songs as you want</li>
            <li>Layer two sounds together</li>
          </ul>
          <input
            autoFocus
            aria-label="Licence key"
            placeholder="MUSI-XXXX-XXXX-XXXX"
            value={key}
            maxLength={40}
            spellCheck={false}
            autoComplete="off"
            onChange={event => setKey(event.target.value)}
          />
          <button className="primary" type="submit" disabled={checking || !(key.trim() || status.hasKey)}>
            {checking ? 'Checking…' : key.trim() || !status.hasKey ? 'Activate' : 'Try my saved key again'}
          </button>
          <p className="gate-error" role="alert">{checking ? '' : status.message}</p>
        </form>
        <p>Already bought it? Your key is in My Apps on amanorsac.studio.</p>
        <button className="subtle-btn" onClick={() => void openExternal(status.productPage)}>Buy MusicTutor</button>
        <button className="gate-close" onClick={closeUnlock}>Keep using the free version</button>
      </div>
    </div>
  );
}

/** Beside the button that separates a song. */
export function FreeSongsLeft() {
  const free = useFree();
  const status = useLicense();
  if (!free || !status) return null;
  return (
    <p className="panel-hint">
      Free version: {status.freeSongsLeft} of 3 songs left. Songs you have already separated open again.{' '}
      <button className="link-btn" onClick={() => openUnlock()}>Unlock</button>
    </p>
  );
}

/** One quiet line under the header: time left in a free take or stream, or a licence needing attention. */
export function LicenseRibbon({ recording, elapsedMs }: { recording: boolean; elapsedMs: number }) {
  const free = useFree();
  const status = useLicense();
  const [liveSince, setLiveSince] = useState<number | null>(null);
  const [, tick] = useState(0);

  useEffect(() => liveStreamer.subscribe(stream => {
    const live = stream.state === 'live' || stream.state === 'starting';
    setLiveSince(since => (live ? since ?? Date.now() : null));
  }), []);
  useEffect(() => {
    if (!free || liveSince === null) return;
    const id = window.setInterval(() => tick(count => count + 1), 500);
    return () => window.clearInterval(id);
  }, [free, liveSince]);

  const left = (used: number) => formatDuration(Math.max(0, FREE_MS - used));
  const lines: string[] = [];
  if (free && recording) lines.push(`Recording ends in ${left(elapsedMs)}`);
  if (free && liveSince !== null) lines.push(`Test stream ends in ${left(Date.now() - liveSince)}`);
  if (!lines.length && status?.term?.daysLeft === 1) lines.push(`Last day of your ${status.term.kind}`);
  if (!lines.length && status?.connectBy) lines.push(`Connect to the internet by ${day(status.connectBy)} to keep the full version`);
  if (!lines.length) return null;
  return <div className="test-ribbon" role="note">{lines.join(' · ')}</div>;
}

/** The licence part of Settings, About: how it stands, and giving this computer's place back. */
export function LicenseSection() {
  const status = useLicense();
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!status) return null;

  const deactivate = async () => {
    setWorking(true);
    setFailed(false);
    const result = await window.pianoTutorDesktop?.deactivateLicense?.().catch(() => null);
    setWorking(false);
    setAsking(false);
    if (!result?.ok) setFailed(true);
  };

  if (status.state !== 'licensed') {
    return (
      <>
        <hr />
        <h2>Licence</h2>
        <p>
          This is the free version: recordings and streams run for one minute and carry the MusicTutor
          mark, {status.freeSongsLeft} of 3 songs are left to separate, and one sound plays at a time.
        </p>
        {status.message && <p role="alert">{status.message}</p>}
        <div className="about-links">
          <button className="subtle-btn" onClick={() => openUnlock()}>Enter a licence key</button>
          <button className="subtle-btn" onClick={() => void openExternal(status.productPage)}>Buy MusicTutor</button>
        </div>
      </>
    );
  }

  const { term } = status;
  return (
    <>
      <hr />
      <h2>Licence</h2>
      <p>
        {term
          ? `${term.kind === 'trial' ? 'Trial' : 'Beta'}: ${term.daysLeft} ${term.daysLeft === 1 ? 'day' : 'days'} left.`
          : 'The full version is activated on this computer.'}
        {' '}Moving to another computer? Deactivate this one first, so the key is free to use there.
      </p>
      <div className="about-links">
        {term && <button className="subtle-btn" onClick={() => void openExternal(status.productPage)}>Buy it</button>}
        {asking ? (
          <>
            <button className="subtle-btn" disabled={working} onClick={() => void deactivate()}>
              {working ? 'Deactivating…' : 'Yes, deactivate'}
            </button>
            <button className="subtle-btn" disabled={working} onClick={() => setAsking(false)}>Keep it</button>
          </>
        ) : (
          <button className="subtle-btn" onClick={() => setAsking(true)}>Deactivate this device</button>
        )}
      </div>
      {asking && <p role="alert">MusicTutor will go back to the free version here. Your lessons and recordings stay.</p>}
      {failed && <p role="alert">That did not go through. Check your internet connection and try again.</p>}
    </>
  );
}
