import { useSyncExternalStore } from 'react';
import { store } from './store.ts';
const read = () => location.hash.replace(/^#\/?/, '');
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
/** The address after the #, split at each slash. An empty list is the Today screen. */
export function useRoute() { return useSyncExternalStore(subscribe, read).split('/').filter(Boolean).map(decodeURIComponent); }
export const href = (...parts: string[]) => '#/' + parts.map(encodeURIComponent).join('/');
/** The parent account opens on her progress. Any other address is left alone. */
export const landParent = () => { if (store.account?.role === 'parent' && !read()) history.replaceState(null, '', '#/progress'), dispatchEvent(new HashChangeEvent('hashchange')); };
export const go = (...parts: string[]) => { location.hash = href(...parts); };
