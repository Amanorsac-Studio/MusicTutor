import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import type { LicenseStatus } from '../types/desktop';
import { liveStreamer } from '../lib/liveStream';
import { openExternal } from '../lib/openExternal';

/** Where the licence stands, as the desktop shell tells it. Null until it has answered. */
export function useLicense(): LicenseStatus | null {
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  useEffect(() => {
    const bridge = window.pianoTutorDesktop;
    if (!bridge?.licenseStatus) return;
    let live = true;
    const stop = bridge.onLicenseStatus?.(next => { if (live) setStatus(next); });
    void bridge.licenseStatus().then(next => { if (live) setStatus(next); }).catch(() => {});
    return () => { live = false; stop?.(); };
  }, []);
  return status;
}

/* A licence can run out while a lesson is being recorded or is on air. The
   door waits for that to finish; nobody loses a take to a licence check. */
let recording = false;
const listeners = new Set<() => void>();
export function setRecordingForLicense(next: boolean) {
  recording = next;
  listeners.forEach(listener => listener());
}
const watchBusy = (listener: () => void) => {
  listeners.add(listener);
  const stop = liveStreamer.subscribe(listener);
  return () => { listeners.delete(listener); stop(); };
};
const isBusy = () => recording || ['starting', 'live', 'stopping'].includes(liveStreamer.current.state);

const day = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/**
 * The door: asks for the licence key once, and opens by itself when the shell
 * says the licence is good. The decision is made in the shell, not here.
 */
export function LicenseGate({ children }: { children: ReactNode }) {
  const bridge = window.pianoTutorDesktop;
  const status = useLicense();
  const busy = useSyncExternalStore(watchBusy, isBusy);
  const opened = useRef(false);
  const [key, setKey] = useState('');
  const [sending, setSending] = useState(false);

  // A browser has no shell, no files and no recorder: it is the preview used in development.
  if (!bridge) return <>{children}</>;
  if (!status) return null;

  if (status.state === 'licensed' || (opened.current && busy)) {
    opened.current = true;
    const lastDay = status.term?.daysLeft === 1;
    return (
      <>
        {children}
        {(lastDay || status.connectBy) && (
          <div className="test-ribbon" role="note">
            {lastDay
              ? `Last day of your ${status.term!.kind}`
              : `Connect to the internet by ${day(status.connectBy!)} to keep MusicTutor open`}
          </div>
        )}
      </>
    );
  }
  opened.current = false;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    try { await bridge.activateLicense?.(key); } catch { /* the shell reports its own failures */ } finally { setSending(false); }
  };
  const checking = sending || status.checking;

  return (
    <div className="gate">
      <div className="gate-card">
        <div className="brand">
          <span className="brand-bars" aria-hidden="true">▮▮▮▮</span>
          <strong>Music<span>Tutor</span></strong>
        </div>
        <form onSubmit={submit}>
          <h1>{status.ended ? 'This licence has ended' : 'Enter your licence key'}</h1>
          <p>
            {status.hasKey
              ? 'Your key is saved on this computer. Leave the box empty to try it again, or type another.'
              : 'Your key is in My Apps on amanorsac.studio. You only need to type it once on this computer.'}
          </p>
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
            {checking ? 'Checking…' : key.trim() || !status.hasKey ? 'Activate' : 'Try again'}
          </button>
          <p className="gate-error" role="alert">{checking ? '' : status.message}</p>
        </form>
        <button className="subtle-btn" onClick={() => void openExternal(status.productPage)}>Buy MusicTutor</button>
        <button className="gate-close" onClick={() => bridge.close()}>Close</button>
      </div>
    </div>
  );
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
    // When it worked the door has already closed over this page.
    if (!result?.ok) setFailed(true);
  };

  const { term } = status;
  return (
    <>
      <hr />
      <h2>Licence</h2>
      <p>
        {term
          ? `${term.kind === 'trial' ? 'Trial' : 'Beta'}: ${term.daysLeft} ${term.daysLeft === 1 ? 'day' : 'days'} left.`
          : 'MusicTutor is activated on this computer.'}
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
      {asking && <p role="alert">MusicTutor will close this screen and ask for a key again. Your lessons and recordings stay.</p>}
      {failed && <p role="alert">That did not go through. Check your internet connection and try again.</p>}
    </>
  );
}
