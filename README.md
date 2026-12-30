# POL113 Coach

A private, self-paced revision app for POL113 Politics in Action, built around *From Sylhet to Spitalfields* (Shabna Begum) and *Inglorious Empire* (Shashi Tharoor).

| Part | What it does |
|---|---|
| `content/` | The approved teaching pack, version 1.0. Read-only |
| `tools/build-pack.mjs` | Makes `server/pack.json`, leaving out everything she must not see |
| `api/content.ts` | Gives that file to signed-in members only |
| `supabase/migrations/` | The database: her progress, page numbers, plans and marks |
| `src/` | The app: Plan, Lessons, Recall, Lab, Exam, Mark, Find It, Practice, Reference, and Progress for the parent account |

## Set-up

The live services are the Supabase project `pol113-coach` (London) and the Vercel project `pol113-coach`. The app is made for a MacBook, in Safari or Chrome.

1. Create the Supabase project and run the migrations in `supabase/migrations/` in order.
2. In Supabase, under Authentication, turn off new sign-ups. Then add the two users by hand and choose their passwords there.
3. Give each user access. Run this in the SQL editor, with the real email addresses:

   ```sql
   insert into public.members (user_id, role)
   select id, 'student' from auth.users where email = 'HER EMAIL'
   union all
   select id, 'parent' from auth.users where email = 'YOUR EMAIL';
   ```

4. In Vercel, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then deploy.
5. If the Supabase project ever changes, put its new address in `vercel.json` too.

## Work on it

`npm ci`, then `npm test` and `npm run test:e2e`. The browser tests use a local copy of the database and never touch the live one.
