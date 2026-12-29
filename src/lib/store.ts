// Holds everything the screens show. Every change is kept on this device first, then sent to the server when there is a connection.
import { useSyncExternalStore } from 'react';
import { disk } from './disk.ts';
import type { Kind, Pack, Rec } from './types.ts';

export interface Account { id: string; email: string; role: 'student' | 'parent' }
export type SyncState = 'saved' | 'waiting' | 'busy' | 'signed-out' | 'trouble';

const key = (kind: Kind, id: string) => `${kind}/${id}`;

class Store {
  ready = false;
  canSave = true;
  account: Account | null = null;
  pack: Pack | null = null;
  sync: SyncState = 'saved';
  lastSync: number | null = null;
  private recs = new Map<string, Rec>();
  private unsaved = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private tick = 0;
  /** Set by sync.ts. Called after every change she makes. */
  onChange: () => void = () => {};

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.tick;
  private changed() { this.tick++; for (const f of this.listeners) f(); }

  async open() {
    try {
      const [account, pack, recs, lastSync] = await Promise.all([disk.get<Account>('account'), disk.get<Pack>('pack'), disk.records<Rec>(), disk.get<number>('lastSync')]);
      this.account = account ?? null; this.pack = pack ?? null; this.lastSync = lastSync ?? null;
      // Anything she did while the disk was being read stays.
      for (const r of recs ?? []) if (!this.recs.has(key(r.kind, r.id))) this.recs.set(key(r.kind, r.id), r);
    } catch { this.canSave = false; }
    this.ready = true;
    if (this.dirty().length) this.sync = 'waiting';
    this.changed();
  }

  get<T>(kind: Kind, id: string): T | undefined { return this.recs.get(key(kind, id))?.data as T | undefined; }
  rec(kind: Kind, id: string) { return this.recs.get(key(kind, id)); }
  all<T>(kind: Kind): Rec<T>[] { return [...this.recs.values()].filter(r => r.kind === kind) as Rec<T>[]; }
  dirty() { return [...this.recs.values()].filter(r => r.dirty); }

  /** Records a change she made. */
  set<T extends object>(kind: Kind, id: string, data: T) {
    const old = this.recs.get(key(kind, id));
    this.keep({ kind, id, data, updated_at: Math.max(Date.now(), (old?.updated_at ?? 0) + 1), dirty: true });
    if (this.sync === 'saved') this.sync = 'waiting';
    this.changed();
    this.onChange();
  }
  /** Stores a record exactly as given. Used by sync, which must not mark it as a new change. */
  keep(r: Rec) {
    this.recs.set(key(r.kind, r.id), r);
    this.unsaved.add(key(r.kind, r.id));
    this.timer ??= setTimeout(() => void this.flush(), 300);
  }
  refresh() { this.changed(); }
  setSync(s: SyncState) { if (s !== this.sync) { this.sync = s; this.changed(); } }

  /** Writes waiting changes to the device. Called within a third of a second, and at once when the app is hidden. */
  async flush() {
    clearTimeout(this.timer); this.timer = undefined;
    const list = [...this.unsaved]; if (!list.length) return;
    this.unsaved.clear();
    try { await disk.putRecords(list.map(k => [k, this.recs.get(k)])); if (!this.canSave) { this.canSave = true; this.changed(); } }
    catch { for (const k of list) this.unsaved.add(k); if (this.canSave) { this.canSave = false; this.changed(); } }
  }

  async setAccount(a: Account) {
    if (this.account && this.account.id !== a.id) await this.wipe();
    this.account = a; this.changed();
    await disk.put('account', a).catch(() => {});
  }
  async setPack(p: Pack) { this.pack = p; this.changed(); await disk.put('pack', p).catch(() => {}); }
  async setLastSync(t: number) { this.lastSync = t; this.changed(); await disk.put('lastSync', t).catch(() => {}); }
  /** Removes everything from this device. Used when she signs out. */
  async wipe() {
    clearTimeout(this.timer); this.timer = undefined;
    this.recs.clear(); this.unsaved.clear(); this.account = null; this.pack = null; this.lastSync = null; this.sync = 'saved';
    await disk.clear().catch(() => {});
    this.changed();
  }
}

export const store = new Store();
/** Re-renders the component whenever anything in the store changes. */
export function useStore() { useSyncExternalStore(store.subscribe, store.snapshot); return store; }
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) void store.flush(); });
  addEventListener('pagehide', () => void store.flush());
}
export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
