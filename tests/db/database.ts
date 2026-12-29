// A real Postgres in memory, with just enough of Supabase around it to run the migration and its rules.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const HER = '11111111-1111-4111-8111-111111111111';
export const PARENT = '22222222-2222-4222-8222-222222222222';
export const STRANGER = '33333333-3333-4333-8333-333333333333';

export async function makeDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
    grant usage on schema public to anon, authenticated;
    insert into auth.users values ('${HER}', 'her@example.com'), ('${PARENT}', 'parent@example.com'), ('${STRANGER}', 'stranger@example.com');`);
  const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(`insert into public.members values ('${HER}', 'student'), ('${PARENT}', 'parent');`);
  return db;
}

/** Runs one query with the rights of a signed-in person, or of nobody. */
export function as(db: PGlite, user: string | null) {
  return <T = any>(sql: string, params: unknown[] = []) => db.transaction(async tx => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(user ? { sub: user } : {})]);
    return (await tx.query<T>(sql, params)).rows;
  });
}
