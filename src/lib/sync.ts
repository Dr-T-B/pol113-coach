// Sign-in, and sending work to and from the server. The app never waits for any of this.
import { createClient, type Session } from '@supabase/supabase-js';
import { disk } from './disk.ts';
import { merge, type Remote } from './merge.ts';
import { store } from './store.ts';
import type { Pack, Progress } from './types.ts';

const url = import.meta.env.VITE_SUPABASE_URL as string, publishable = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
export const supabase = createClient(url, publishable, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

const OVERLAP = 60_000, BATCH = 50, PAGE = 500;
let running: Promise<void> | null = null, again = false, soon: ReturnType<typeof setTimeout> | undefined;

type Result = 'ok' | 'wrong' | 'other' | 'not-a-member' | 'offline' | 'trouble';
export async function signIn(email: string, password: string): Promise<Result> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 || error.status === 422 ? 'wrong' : navigator.onLine === false || !error.status ? 'offline' : 'trouble';
  // Another person's sign-in must not replace work that is still on this device.
  if (store.account && store.account.id !== data.session.user.id) { await supabase.auth.signOut({ scope: 'local' }); return 'other'; }
  const r = await fetchPack(data.session, null);
  if (r !== 'ok') { await supabase.auth.signOut({ scope: 'local' }); return r; }
  void navigator.storage?.persist?.();
  await syncNow();
  return 'ok';
}
export async function signOut(force = false): Promise<'ok' | 'unsaved'> {
  await syncNow();
  if (!force && store.dirty().length > 0) return 'unsaved';
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  await disk.put('cursor', null).catch(() => {});
  location.hash = '#/';
  await store.wipe();
  return 'ok';
}

async function fetchPack(session: Session, has: string | null): Promise<Result> {
  const get = (token: string) => fetch(`/api/content${has ? `?has=${has}` : ''}`, { headers: { authorization: `Bearer ${token}` } });
  let r: Response;
  try { r = await get(session.access_token); } catch { return 'offline'; }
  if (r.status === 401) {
    const { data, error } = await supabase.auth.refreshSession().catch(() => ({ data: { session: null }, error: true }));
    if (error || !data.session) { store.setSync('signed-out'); return 'trouble'; }
    try { r = await get(data.session.access_token); } catch { return 'offline'; }
    if (r.status === 401) { store.setSync('signed-out'); return 'trouble'; }
  }
  if (r.status === 403) return 'not-a-member';
  if (!r.ok) return 'trouble';
  const body = await r.json().catch(() => null) as { same?: true; role: 'student' | 'parent'; pack?: Pack } | null;
  if (!body?.role) return 'trouble';
  await store.setAccount({ id: session.user.id, email: session.user.email ?? '', role: body.role });
  if (body.pack) await store.setPack(body.pack);
  return 'ok';
}

/** For the parent account: what she has finished, as counts and completed items. */
export async function fetchProgress(): Promise<Progress | 'offline' | 'trouble'> {
  const { data, error, status } = await supabase.rpc('student_progress');
  return error ? (status ? 'trouble' : 'offline') : data as Progress;
}

/** Sends her changes, then fetches changes from her other device. Safe to call at any time. */
export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  return running = (async () => {
    do { again = false; await once(); } while (again);
  })().finally(() => { running = null; });
}

async function once() {
  if (!store.account) return;
  const { data: { session }, error } = await supabase.auth.getSession();
  if (!session) { store.setSync(!error || error.status === 400 ? 'signed-out' : 'waiting'); return; }
  if (session.user.id !== store.account.id) { store.setSync('signed-out'); return; }
  store.setSync('busy');
  try { await push(); await pull(); } catch (e) {
    const status = (e as { status?: number }).status;
    store.setSync(status === 401 ? 'signed-out' : status && status >= 400 ? 'trouble' : 'waiting');
    return;
  }
  await store.setLastSync(Date.now());
  store.setSync(store.dirty().length ? 'waiting' : 'saved');
}

const fail = (error: { message: string }, status: number) => Object.assign(new Error(error.message), { status });

async function push() {
  const waiting = store.dirty();
  for (let i = 0; i < waiting.length; i += BATCH) {
    const batch = waiting.slice(i, i + BATCH);
    const { data, error, status } = await supabase.rpc('save_records', { items: batch.map(({ kind, id, data, updated_at }) => ({ kind, id, data, updated_at })) });
    if (error) throw fail(error, status);
    for (const r of data as (Remote & { accepted: boolean })[]) {
      const sent = batch.find(b => b.kind === r.kind && b.id === r.id)!, local = store.rec(r.kind, r.id);
      if (r.accepted) {
        // She may have typed more while this was being sent. If so, it still needs sending.
        if (local && local.updated_at === sent.updated_at) store.keep({ ...local, updated_at: Number(r.updated_at), dirty: false });
      } else for (const k of merge(local, r)) store.keep(k);
    }
  }
}

async function pull() {
  const cursor = await disk.get<string | null>('cursor').catch(() => null);
  const since = cursor ? new Date(Date.parse(cursor) - OVERLAP).toISOString() : '1970-01-01T00:00:00Z';
  let last = cursor, from = 0, n: number;
  do {
    const { data, error, status } = await supabase.from('records').select('kind,id,data,updated_at,server_at').gte('server_at', since).order('server_at').order('kind').order('id').range(from, from + PAGE - 1);
    if (error) throw fail(error, status);
    for (const r of data as (Remote & { server_at: string })[]) {
      for (const k of merge(store.rec(r.kind, r.id), r)) store.keep(k);
      if (!last || r.server_at > last) last = r.server_at;
    }
    n = data.length; from += PAGE;
  } while (n === PAGE);
  await store.flush();
  if (last && last !== cursor) await disk.put('cursor', last).catch(() => {});
  store.refresh();
}

/** Starts background syncing. Called once, when the app opens. */
export function startSync() {
  const wake = () => {
    if (!store.account || document.hidden) return;
    void syncNow().then(async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session && store.account) await fetchPack(session, store.pack?.hash ?? null);
    });
  };
  store.onChange = () => { clearTimeout(soon); soon = setTimeout(() => void syncNow(), 2500); };
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  setInterval(() => { if (!document.hidden && store.account) void syncNow(); }, 60_000);
  wake();
}
