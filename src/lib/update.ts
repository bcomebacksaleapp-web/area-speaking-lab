import { useSyncExternalStore } from 'react';

/**
 * New-version flow: a new service worker installs in the background and WAITS (sw.js has no skipWaiting on install).
 * We show a banner; when the user taps "update" we message the worker to activate, and reload once it takes control.
 * That way a practice in progress is never reloaded behind the user's back.
 */
let waiting: ServiceWorker | null = null;
let dismissed = false;
let registration: ServiceWorkerRegistration | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** exported so tests can simulate a waiting worker */
export function offerUpdate(w: ServiceWorker | null) {
  waiting = w;
  dismissed = false;
  emit();
}

export const dismissUpdate = () => { dismissed = true; emit(); };
export const applyUpdate = () => waiting?.postMessage('SKIP_WAITING');

export const useUpdateAvailable = (): boolean =>
  useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => !!waiting && !dismissed,
  );

export async function checkForUpdate(): Promise<'available' | 'latest' | 'unsupported'> {
  if (!registration) return 'unsupported';
  try { await registration.update(); } catch { /* offline: fall through to what we know */ }
  if (registration.waiting && navigator.serviceWorker.controller) { offerUpdate(registration.waiting); return 'available'; }
  return waiting ? 'available' : 'latest';
}

export function initUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const hadController = !!navigator.serviceWorker.controller; // false on the very first visit: don't reload then
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      registration = reg;
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      // installed iPhone apps are rarely cold-started: look for updates whenever the app comes back to the foreground
      const poll = () => { reg.update().catch(() => { /* offline */ }); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
      window.setInterval(poll, 60 * 60 * 1000);
    }).catch(() => { /* offline support is optional */ });
  });
}
