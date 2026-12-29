// Offline use, and new versions. A new version never takes over by itself in the middle of an essay: she chooses when.
import { useSyncExternalStore } from 'react';
let waiting: ServiceWorker | null = null, asked = false;
const listeners = new Set<() => void>();
const found = (w: ServiceWorker | null) => { waiting = w; for (const f of listeners) f(); };

export function startOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  void navigator.serviceWorker.register('/sw.js').then(reg => {
    // It is an update only if an older version is already in charge. On a first visit nothing is, so nothing is announced.
    const watch = () => {
      const w = reg.installing;
      if (w && reg.active) w.addEventListener('statechange', () => { if (w.state === 'installed') found(w); });
    };
    if (reg.active && reg.waiting) found(reg.waiting);
    watch(); reg.addEventListener('updatefound', watch);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
  }).catch(() => {});
}
export const useUpdate = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f); }, () => Boolean(waiting));
export function applyUpdate() { asked = true; if (waiting?.state === 'installed') waiting.postMessage('take-over'); else location.reload(); }
