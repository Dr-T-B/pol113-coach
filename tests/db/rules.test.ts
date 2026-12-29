import { beforeEach, expect, test } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, HER, makeDatabase, PARENT, STRANGER } from './database';

let db: PGlite;
beforeEach(async () => { db = await makeDatabase(); });
const save = (user: string | null, items: unknown) => as(db, user)('select * from public.save_records($1::jsonb)', [JSON.stringify(items)]);
const plan = (text: string, updated_at: number, id = 'a1') => ({ kind: 'attempt', id, data: { text }, updated_at });

test('she can save and read her own work', async () => {
  expect(await save(HER, [plan('first', 1000)])).toMatchObject([{ id: 'a1', accepted: true }]);
  expect(await as(db, HER)('select data from public.records')).toEqual([{ data: { text: 'first' } }]);
});

test('an older change never replaces a newer one, and the newer one comes back', async () => {
  await save(HER, [plan('new', 2000)]);
  expect(await save(HER, [plan('old', 1000)])).toMatchObject([{ accepted: false, data: { text: 'new' }, updated_at: 2000 }]);
  expect(await save(HER, [plan('newest', 3000)])).toMatchObject([{ accepted: true, data: { text: 'newest' } }]);
});

test('a device with a fast clock cannot win for ever', async () => {
  const [r] = await save(HER, [plan('from the future', Date.now() + 9e9)]);
  expect(Number(r.updated_at)).toBeLessThan(Date.now() + 120000);
});

test('nobody else can read her work: the other account, a stranger, or someone who is not signed in', async () => {
  await save(HER, [plan('private', 1000)]);
  expect(await as(db, PARENT)('select * from public.records')).toEqual([]);
  expect(await as(db, STRANGER)('select * from public.records')).toEqual([]);
  await expect(as(db, null)('select * from public.records')).rejects.toThrow(/permission denied/);
  await expect(as(db, null)('select * from public.members')).rejects.toThrow(/permission denied/);
});

test('nobody else can write, change or delete her work', async () => {
  await save(HER, [plan('private', 1000)]);
  await expect(as(db, PARENT)(`insert into public.records (user_id, kind, id, data, updated_at) values ('${HER}', 'step', 'x', '{}', 1)`)).rejects.toThrow(/row-level security/);
  await as(db, PARENT)(`update public.records set data = '{"text":"changed"}'`);
  await expect(as(db, HER)(`update public.records set user_id = '${PARENT}'`)).rejects.toThrow(/row-level security/);
  await expect(as(db, HER)('delete from public.records')).rejects.toThrow(/permission denied/);
  expect(await as(db, HER)('select data from public.records')).toEqual([{ data: { text: 'private' } }]);
});

test('an account that was never added as a member gets nothing', async () => {
  await expect(save(STRANGER, [plan('hello', 1000)])).rejects.toThrow(/row-level security/);
  await expect(as(db, STRANGER)(`insert into public.members values ('${STRANGER}', 'student')`)).rejects.toThrow(/permission denied/);
  expect(await as(db, STRANGER)('select * from public.members')).toEqual([]);
});

test('each account sees only its own membership row and cannot change its role', async () => {
  expect(await as(db, PARENT)('select role from public.members')).toEqual([{ role: 'parent' }]);
  await expect(as(db, HER)(`update public.members set role = 'parent'`)).rejects.toThrow(/permission denied/);
});

test('signed-out visitors cannot call the save function', async () => {
  await expect(save(null, [plan('x', 1)])).rejects.toThrow(/permission denied/);
});

test('bad data is refused', async () => {
  await expect(save(HER, [{ ...plan('x', 1), kind: 'content' }])).rejects.toThrow(/check constraint/);
  await expect(save(HER, [plan('x'.repeat(100001), 1)])).rejects.toThrow(/check constraint/);
  await expect(save(HER, { not: 'a list' })).rejects.toThrow(/up to 100/);
  await expect(save(HER, Array.from({ length: 101 }, (_, i) => plan('x', 1, `a${i}`)))).rejects.toThrow(/up to 100/);
});

test('every table in the public schema has row-level security', async () => {
  const { rows } = await db.query<{ relname: string }>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p','v','m') and not c.relrowsecurity`);
  expect(rows).toEqual([]);
});
