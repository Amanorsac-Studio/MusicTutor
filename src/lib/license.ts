/**
 * Whether this copy has a licence, as the window sees it.
 *
 * The desktop shell decides and this only carries the answer. Without a key
 * the app runs as the free version. A browser has no shell: it is the preview
 * used in development, and has no limits.
 */

import { useSyncExternalStore } from 'react';
import type { LicenseStatus } from '../types/desktop';

/** How long a recording or a stream runs in the free version. The shell keeps the same for streams. */
export const FREE_MS = 60_000;

let status: LicenseStatus | null = null;
/** Why the unlock window is open; null while it is closed. */
let unlock: string | null = null;
let started = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());

function start(): void {
  const bridge = window.pianoTutorDesktop;
  if (started || !bridge?.licenseStatus) return;
  started = true;
  const take = (next: LicenseStatus) => { status = next; tell(); };
  bridge.onLicenseStatus?.(take);
  bridge.onFreeLimit?.(limit => {
    if (limit === 'stream') openUnlock('Your one-minute test stream has ended. Enter a licence key to stream for as long as you like.');
  });
  void bridge.licenseStatus().then(take).catch(() => {});
}

function subscribe(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The free version. Also the answer until the shell has spoken, so a limit is never skipped by asking early. */
export function isFree(): boolean {
  return Boolean(window.pianoTutorDesktop) && status?.state !== 'licensed';
}

export function openUnlock(reason = ''): void { unlock = reason; tell(); }
export function closeUnlock(): void { unlock = null; tell(); }

export const useLicense = () => useSyncExternalStore(subscribe, () => status);
export const useFree = () => useSyncExternalStore(subscribe, isFree);
export const useUnlockReason = () => useSyncExternalStore(subscribe, () => unlock);
