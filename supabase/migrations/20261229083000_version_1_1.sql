-- Version 1.1: work on lessons, Find It and practice tasks, and a progress summary for the parent account.

alter table public.records drop constraint records_kind_check;
alter table public.records add constraint records_kind_check
  check (kind in ('step', 'card', 'page', 'attempt', 'mark', 'clock', 'sitting', 'lesson', 'find', 'practice'));

-- The summary has to read her records, which the parent account cannot do. So it lives in a schema that the
-- API does not serve, checks who is asking, and returns only dates, step names and counts.
-- It never returns anything she wrote, the marks she gave herself, or her targets.
create schema private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create function private.student_progress()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  student uuid;
begin
  if not exists (select 1 from public.members m where m.user_id = (select auth.uid()) and m.role = 'parent') then
    raise exception 'Only the parent account can see this' using errcode = '42501';
  end if;
  select m.user_id into student from public.members m where m.role = 'student' limit 1;
  return (
    select jsonb_build_object(
      'last_active', max(r.server_at),
      'steps', coalesce(jsonb_agg(r.id) filter (where r.kind = 'step' and r.id !~ ':c' and (r.data ->> 'done')::boolean), '[]'::jsonb),
      'plans', coalesce(jsonb_agg(jsonb_build_object('question', r.data ->> 'question', 'made', r.data ->> 'made'))
        filter (where r.kind = 'attempt' and (r.data ->> 'shown')::boolean and not coalesce((r.data ->> 'kept')::boolean, false)), '[]'::jsonb),
      'sittings', coalesce(jsonb_agg(jsonb_build_object('mode', r.data ->> 'mode', 'essay', r.data ->> 'essay', 'start', r.data -> 'start', 'ended', r.data -> 'ended'))
        filter (where r.kind = 'sitting'), '[]'::jsonb),
      'marked', coalesce(jsonb_agg(distinct r.data ->> 'essay') filter (where r.kind = 'mark' and (r.data ->> 'done')::boolean), '[]'::jsonb),
      'cards_right', count(*) filter (where r.kind = 'card' and r.data ->> 'last' = 'right'),
      'cards_missed', count(*) filter (where r.kind = 'card' and r.data ->> 'last' = 'missed'),
      'found', count(*) filter (where r.kind = 'find' and r.data ->> 'last' = 'found'),
      'practice', count(*) filter (where r.kind = 'practice' and (r.data ->> 'done')::boolean)
    )
    from public.records r
    where r.user_id = student
  );
end;
$$;
revoke all on function private.student_progress() from public, anon, authenticated;
grant execute on function private.student_progress() to authenticated;

create function public.student_progress()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select private.student_progress() $$;
revoke all on function public.student_progress() from public, anon, authenticated;
grant execute on function public.student_progress() to authenticated;
