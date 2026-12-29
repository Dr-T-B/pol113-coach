# POL113 Coach

A private revision app for one exam: POL113 Politics in Action, Thursday 7 January 2027, 1pm to 4pm.

| Part | What it does |
|---|---|
| `content/` | The approved teaching pack, version 1.0. Read-only |
| `tools/build-pack.mjs` | Makes `server/pack.json`, leaving out everything she must not see |
| `api/content.ts` | Gives that file to signed-in members only |
| `supabase/migrations/` | The database: her progress, page numbers, plans and marks |
| `src/` | The app: Today, Recall, Lab, Clock, Mark |

## Set-up

1. Create the Supabase project and run the migration in `supabase/migrations/`.
2. In Supabase, under Authentication, turn off new sign-ups. Then add the two users by hand and choose their passwords there.
3. Give each user access. Run this in the SQL editor, with the real email addresses:

   ```sql
   insert into public.members (user_id, role)
   select id, 'student' from auth.users where email = 'HER EMAIL'
   union all
   select id, 'parent' from auth.users where email = 'YOUR EMAIL';
   ```

4. In Vercel, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then deploy.
5. In `vercel.json`, replace `https://*.supabase.co` with the project's own address.

## Work on it

`npm ci`, then `npm test` and `npm run test:e2e`. The browser tests use a local copy of the database and never touch the live one.
