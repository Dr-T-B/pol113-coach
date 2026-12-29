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

const SECRET = 'words that only she should see';
const everything = [
  { kind: 'step', id: '2026-12-30:0', data: { done: true }, updated_at: 1 }, { kind: 'step', id: '2026-12-30:1', data: { done: false }, updated_at: 1 }, { kind: 'step', id: '2026-12-30:c0', data: { done: true }, updated_at: 1 },
  { kind: 'attempt', id: 'a1', data: { question: 'Q2-01', made: '2026-12-30T10:00:00Z', answer: SECRET, points: SECRET, objection: SECRET, shown: true }, updated_at: 1 },
  { kind: 'attempt', id: 'a2', data: { question: 'Q2-02', made: '2026-12-30T10:00:00Z', answer: SECRET, points: SECRET, objection: '' }, updated_at: 1 },
  { kind: 'mark', id: 'm1', data: { essay: '2027-01-02:3', done: true, grades: { task: 'two_two' }, targets: [SECRET] }, updated_at: 1 },
  { kind: 'lesson', id: 'LS03', data: { recall: [SECRET], exit: [SECRET] }, updated_at: 1 }, { kind: 'practice', id: 'DB-B-1', data: { text: SECRET, done: true }, updated_at: 1 },
  { kind: 'find', id: 'FI-B-01', data: { last: 'found', secs: 40 }, updated_at: 1 }, { kind: 'page', id: 'R1', data: { page: SECRET }, updated_at: 1 },
  { kind: 'card', id: 'R1', data: { last: 'right' }, updated_at: 1 }, { kind: 'card', id: 'R2', data: { last: 'missed' }, updated_at: 1 },
  { kind: 'sitting', id: 's1', data: { mode: 'one', essay: '2027-01-02:3', start: 1, ended: 2, looks: [[], []], question: SECRET }, updated_at: 1 },
];
test('the parent sees steps, attempts and counts, and never what she wrote, her marks or her targets', async () => {
  await save(HER, everything); await save(PARENT, [{ kind: 'step', id: '2027-01-01:0', data: { done: true }, updated_at: 1 }]);
  const [{ p }] = await as(db, PARENT)('select public.student_progress() as p');
  expect(p).toMatchObject({ steps: ['2026-12-30:0'], plans: [{ question: 'Q2-01', made: '2026-12-30T10:00:00Z' }], marked: ['2027-01-02:3'], sittings: [{ mode: 'one', essay: '2027-01-02:3', start: 1, ended: 2 }], cards_right: 1, cards_missed: 1, found: 1, practice: 1 });
  expect(Object.keys(p).sort()).toEqual(['cards_missed', 'cards_right', 'found', 'last_active', 'marked', 'plans', 'practice', 'sittings', 'steps']);
  expect(JSON.stringify(p)).not.toContain(SECRET); expect(JSON.stringify(p)).not.toContain('two_two');
  expect(await as(db, PARENT)('select * from public.records')).toHaveLength(1);
});
test('the parent’s summary works before she has done anything', async () => {
  const [{ p }] = await as(db, PARENT)('select public.student_progress() as p');
  expect(p).toMatchObject({ last_active: null, steps: [], plans: [], cards_right: 0 });
});
test('nobody else can ask for the summary, by either route', async () => {
  for (const who of [HER, STRANGER]) for (const f of ['public', 'private']) await expect(as(db, who)(`select ${f}.student_progress()`)).rejects.toThrow(/Only the parent account/);
  for (const f of ['public', 'private']) await expect(as(db, null)(`select ${f}.student_progress()`)).rejects.toThrow(/permission denied/);
});
test('the new kinds of work are private too', async () => {
  await save(HER, everything); expect(await as(db, HER)('select count(*)::int as n from public.records')).toEqual([{ n: everything.length }]);
  await expect(as(db, PARENT)(`insert into public.records (user_id, kind, id, data, updated_at) values ('${HER}', 'lesson', 'x', '{}', 1)`)).rejects.toThrow(/row-level security/);
});
