import { useSyncExternalStore } from 'react';
const read = () => location.hash.replace(/^#\/?/, '');
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
/** The address after the #, split at each slash. An empty list is the Today screen. */
export function useRoute() { return useSyncExternalStore(subscribe, read).split('/').filter(Boolean).map(decodeURIComponent); }
export const href = (...parts: string[]) => '#/' + parts.map(encodeURIComponent).join('/');
export const go = (...parts: string[]) => { location.hash = href(...parts); };
