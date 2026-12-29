// Offline use, and new versions. A new version never takes over by itself in the middle of an essay: she chooses when.
import { useSyncExternalStore } from 'react';
let waiting: ServiceWorker | null = null, asked = false;
const listeners = new Set<() => void>();
const found = (w: ServiceWorker | null) => { waiting = w; for (const f of listeners) f(); };

export function startOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  void navigator.serviceWorker.register('/sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) found(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) found(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
  }).catch(() => {});
}
export const useUpdate = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f); }, () => Boolean(waiting));
export function applyUpdate() { asked = true; waiting?.postMessage('take-over'); }
