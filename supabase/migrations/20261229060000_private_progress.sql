-- POL113 Exam Coach. Holds her progress, page numbers, notes and attempts only. Study content is never stored here.

-- Who may use the app. A row is added by hand for each of the two accounts.
-- An account without a row can sign in but sees nothing, so an unexpected sign-up gets no access.
create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'parent'))
);
alter table public.members enable row level security;
revoke all on public.members from public, anon, authenticated;
grant select on public.members to authenticated;
create policy "Members can read their own row" on public.members
  for select to authenticated using ((select auth.uid()) = user_id);

create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('step', 'card', 'page', 'attempt', 'mark', 'clock', 'sitting')),
  id text not null check (length(id) between 1 and 120),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 100000),
  updated_at bigint not null check (updated_at > 0),
  server_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
comment on column public.records.updated_at is 'When she made the change, in milliseconds. The newest change wins.';
comment on column public.records.server_at is 'When the change reached the server. Devices ask for everything since they last looked.';
create index records_user_server_at on public.records (user_id, server_at);
alter table public.records enable row level security;
revoke all on public.records from public, anon, authenticated;
grant select, insert, update on public.records to authenticated;

create policy "Members can read their own records" on public.records
  for select to authenticated
  using ((select auth.uid()) = user_id and exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy "Members can add their own records" on public.records
  for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy "Members can change their own records" on public.records
  for update to authenticated
  using ((select auth.uid()) = user_id and exists (select 1 from public.members m where m.user_id = (select auth.uid())))
  with check ((select auth.uid()) = user_id and exists (select 1 from public.members m where m.user_id = (select auth.uid())));

-- Saves a batch of changes. An older change never replaces a newer one: the reply says which were accepted,
-- and returns the newer version of any that were not. Runs with the caller's own rights, so the policies above apply.
create function public.save_records(items jsonb)
returns table (kind text, id text, data jsonb, updated_at bigint, accepted boolean)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  item jsonb;
  me uuid := (select auth.uid());
  stamp bigint;
  -- A device with a fast clock must not win for ever.
  latest bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 60000;
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 100 then
    raise exception 'Send a list of up to 100 records' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(items) loop
    stamp := least((item ->> 'updated_at')::bigint, latest);
    insert into public.records as r (user_id, kind, id, data, updated_at, server_at)
    values (me, item ->> 'kind', item ->> 'id', item -> 'data', stamp, clock_timestamp())
    on conflict (user_id, kind, id) do update
      set data = excluded.data, updated_at = excluded.updated_at, server_at = excluded.server_at
      where excluded.updated_at > r.updated_at;
    accepted := found;
    return query
      select r.kind, r.id, r.data, r.updated_at, accepted
      from public.records r
      where r.user_id = me and r.kind = item ->> 'kind' and r.id = item ->> 'id';
  end loop;
end;
$$;
revoke all on function public.save_records(jsonb) from public, anon;
grant execute on function public.save_records(jsonb) to authenticated;
