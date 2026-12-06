-- NXD Music School: one Lessons library. The sheet music library becomes the
-- place for every lesson (text, PDF, videos, backing track), lessons can be
-- given to a plan or all students, and the getting-started lessons move in.
-- (Numbered sections 1-4: plan assignments; 5-7: the library changes.)
--   1. sheet_music_plan_assignments: a lesson for everyone on a plan (plan_id)
--      or for all students (plan_id null). Membership is worked out live, so
--      people who join a plan later get its lessons and leavers lose them
--   2. private.student_plan_ids(): the plans a student is on now. A student
--      with no current subscription who isn't an active (paying) student
--      counts as on the Free plan
--   3. Access checks and file reads use direct, plan and all-student lessons
--   4. family_sheet_music() for the portal; admin_sheet_music_reach() for the
--      admin lesson page (who has it and why)
--   5. Lessons may be text-only: pdf_path optional; new body (lesson or song
--      text), tags and sort_order; an "any instrument" type (codes SNG-0001)
--      and an optional difficulty for songs
--   6. sheet_music_progress + set_lesson_done(): students tick lessons off
--   7. The getting-started lessons move into the library, for the Free plan
-- Builds on 20261206000008_student_grades.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Plan and all-student assignments
-- ---------------------------------------------------------------------------
create table if not exists public.sheet_music_plan_assignments (
  id             uuid primary key default gen_random_uuid(),
  sheet_music_id uuid not null references public.sheet_music (id) on delete cascade,
  plan_id        smallint references public.plans (id) on delete cascade,
  assigned_by    uuid references public.profiles (id) on delete set null,
  assigned_at    timestamptz not null default now()
);
create unique index if not exists sheet_music_plan_assignments_target_key
  on public.sheet_music_plan_assignments (sheet_music_id, coalesce(plan_id, 0));
create index if not exists sheet_music_plan_assignments_plan_id_idx on public.sheet_music_plan_assignments (plan_id);
create index if not exists sheet_music_plan_assignments_assigned_by_idx on public.sheet_music_plan_assignments (assigned_by);

alter table public.sheet_music_plan_assignments enable row level security;
revoke all on public.sheet_music_plan_assignments from anon;
drop policy if exists "admin full access" on public.sheet_music_plan_assignments;
create policy "admin full access" on public.sheet_music_plan_assignments for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

drop trigger if exists audit_row on public.sheet_music_plan_assignments;
create trigger audit_row after insert or update or delete on public.sheet_music_plan_assignments
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- 2. Which plans a student is on now
-- ---------------------------------------------------------------------------
create or replace function private.student_plan_ids(p_student_id uuid) returns smallint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select array_agg(distinct s.plan_id) from public.subscriptions s
      where s.student_id = p_student_id and s.status in ('trialing', 'active', 'past_due')),
    (select array_agg(p.id) from public.plans p
      where p.type = 'free' and p.is_active
        and exists (select 1 from public.students st
                     where st.id = p_student_id and st.status not in ('active', 'payment_pending'))),
    '{}'::smallint[]);
$$;

-- True when the student has the lesson directly, through a plan, or because it is for all students.
create or replace function private.student_has_sheet_music(p_student_id uuid, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sheet_music_assignments a
                  where a.sheet_music_id = p_id and a.student_id = p_student_id)
      or exists (select 1 from public.sheet_music_plan_assignments g
                  where g.sheet_music_id = p_id
                    and (g.plan_id is null or g.plan_id = any (private.student_plan_ids(p_student_id))));
$$;

-- Students that belong to the signed-in family.
create or replace function private.my_student_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.students s
    left join public.households h on h.id = s.household_id
   where (select auth.uid()) is not null
     and (s.account_id = (select auth.uid()) or h.account_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- 3. Access checks (replace the direct-only versions)
-- ---------------------------------------------------------------------------
create or replace function private.can_read_sheet_music(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.my_student_ids() m(id)
                  where private.student_has_sheet_music(m.id, p_id));
$$;

create or replace function private.can_read_sheet_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sheet_music s
                  where (s.pdf_path = p_path or s.backing_audio_path = p_path)
                    and s.archived_at is null
                    and private.can_read_sheet_music(s.id));
$$;

-- ---------------------------------------------------------------------------
-- 4. Lists for the portal and the admin lesson page
-- ---------------------------------------------------------------------------
-- Every lesson each student in the caller's family has, and how they got it
-- ('student', 'plan' or 'all'). One row per student and lesson.
create or replace function public.family_sheet_music()
returns table (sheet_music_id uuid, student_id uuid, via text, note text, assigned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with mine as (select m.id from private.my_student_ids() m(id)),
  rows as (
    select a.sheet_music_id, a.student_id, 'student'::text as via, a.note, a.assigned_at, 1 as rank
      from public.sheet_music_assignments a join mine on mine.id = a.student_id
    union all
    select g.sheet_music_id, mine.id, case when g.plan_id is null then 'all' else 'plan' end, null, g.assigned_at, 2
      from public.sheet_music_plan_assignments g cross join mine
     where g.plan_id is null or g.plan_id = any (private.student_plan_ids(mine.id))
  )
  select distinct on (r.sheet_music_id, r.student_id) r.sheet_music_id, r.student_id, r.via, r.note, r.assigned_at
    from rows r
    join public.sheet_music s on s.id = r.sheet_music_id and s.archived_at is null
   order by r.sheet_music_id, r.student_id, r.rank, r.assigned_at;
$$;
revoke execute on function public.family_sheet_music() from public, anon;
grant execute on function public.family_sheet_music() to authenticated;

-- Admins: every current student who has a lesson through a plan or "all students".
create or replace function public.admin_sheet_music_reach(p_id uuid)
returns table (student_id uuid, full_name text, status public.student_status, plan_id smallint)
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select distinct on (s.id) s.id, s.full_name, s.status, g.plan_id
    from public.sheet_music_plan_assignments g
    join public.students s
      on s.status in ('lead', 'trial', 'active', 'payment_pending', 'paused', 'recheck')
     and (g.plan_id is null or g.plan_id = any (private.student_plan_ids(s.id)))
   where g.sheet_music_id = p_id
   order by s.id, g.plan_id nulls last
   limit 2000;
end $$;
revoke execute on function public.admin_sheet_music_reach(uuid) from public, anon;
grant execute on function public.admin_sheet_music_reach(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Text lessons: the PDF becomes optional; every lesson needs some content
-- ---------------------------------------------------------------------------
alter table public.sheet_music alter column pdf_path drop not null;
alter table public.sheet_music add column if not exists body text;
alter table public.sheet_music add column if not exists sort_order integer not null default 0;
alter table public.sheet_music add column if not exists tags text[] not null default '{}';
alter table public.sheet_music alter column difficulty drop not null;
do $$ begin
  alter table public.sheet_music add constraint sheet_music_tags_check
    check (cardinality(tags) <= 10 and array_position(tags, null) is null);
exception when duplicate_object then null; end $$;
create index if not exists sheet_music_tags_idx on public.sheet_music using gin (tags);

-- "Any instrument" for songs and theory (code prefix SNG).
alter table public.sheet_music drop constraint if exists sheet_music_instrument_check;
alter table public.sheet_music add constraint sheet_music_instrument_check
  check (instrument in ('guitar', 'keyboard', 'ukulele', 'vocals', 'any'));
create or replace function private.sheet_music_code() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_next integer;
begin
  if tg_op = 'UPDATE' then
    new.code := old.code;  -- a lesson's code never changes
    return new;
  end if;
  insert into private.sheet_music_counters as c (instrument, last_value) values (new.instrument, 1)
  on conflict (instrument) do update set last_value = c.last_value + 1
  returning last_value into v_next;
  new.code := case new.instrument
                when 'guitar' then 'GTR' when 'keyboard' then 'KEY'
                when 'ukulele' then 'UKE' when 'vocals' then 'VOC' else 'SNG' end
              || '-' || lpad(v_next::text, 4, '0');
  return new;
end $$;
do $$ begin
  alter table public.sheet_music add constraint sheet_music_body_check
    check (body is null or char_length(body) <= 20000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.sheet_music add constraint sheet_music_has_content_check
    check (pdf_path is not null or nullif(btrim(body), '') is not null
           or demo_video_url is not null or backing_video_url is not null or backing_audio_path is not null);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.sheet_music add constraint sheet_music_sort_order_check check (sort_order between 0 and 9999);
exception when duplicate_object then null; end $$;

-- Duplicate copies the new fields too.
create or replace function public.admin_duplicate_sheet_music(p_id uuid)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_new uuid;
begin
  perform private.require_admin();
  insert into public.sheet_music
    (title, composer, instrument, difficulty, description, pdf_path, body, tags, sort_order,
     demo_video_url, backing_video_url, backing_audio_path, duplicated_from, created_by)
  select left(s.title || ' (copy)', 200), s.composer, s.instrument, s.difficulty, s.description, s.pdf_path,
         s.body, s.tags, s.sort_order,
         s.demo_video_url, s.backing_video_url, s.backing_audio_path, s.id, (select auth.uid())
    from public.sheet_music s
   where s.id = p_id
  returning id into v_new;
  if v_new is null then raise exception 'not_found'; end if;
  return v_new;
end $$;
revoke all on function public.admin_duplicate_sheet_music(uuid) from public, anon;
grant execute on function public.admin_duplicate_sheet_music(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Done ticks per student and lesson
-- ---------------------------------------------------------------------------
create table if not exists public.sheet_music_progress (
  student_id     uuid not null references public.students (id) on delete cascade,
  sheet_music_id uuid not null references public.sheet_music (id) on delete cascade,
  completed_at   timestamptz not null default now(),
  primary key (student_id, sheet_music_id)
);
create index if not exists sheet_music_progress_sheet_music_id_idx on public.sheet_music_progress (sheet_music_id);
alter table public.sheet_music_progress enable row level security;
revoke all on public.sheet_music_progress from anon;
drop policy if exists "admin full access" on public.sheet_music_progress;
create policy "admin full access" on public.sheet_music_progress for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "owner read" on public.sheet_music_progress;
create policy "owner read" on public.sheet_music_progress for select to authenticated
  using ((select private.owns_student(student_id)));

create or replace function public.set_lesson_done(p_sheet_music_id uuid, p_student_id uuid, p_done boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not (select private.owns_student(p_student_id))
     or not private.student_has_sheet_music(p_student_id, p_sheet_music_id) then
    raise exception 'forbidden';
  end if;
  if p_done then
    insert into public.sheet_music_progress (student_id, sheet_music_id) values (p_student_id, p_sheet_music_id)
    on conflict do nothing;
  else
    delete from public.sheet_music_progress where student_id = p_student_id and sheet_music_id = p_sheet_music_id;
  end if;
end $$;
revoke execute on function public.set_lesson_done(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_lesson_done(uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Getting-started lessons move into the library, given to the Free plan.
--    The old courses are unpublished (kept for the record). Runs once: lessons
--    already in the library (same title and instrument) are skipped.
-- ---------------------------------------------------------------------------
do $$
declare
  r      record;
  v_id   uuid;
  v_free smallint := (select p.id from public.plans p where p.type = 'free' and p.is_active order by p.id limit 1);
begin
  for r in
    select l.title, l.body, l.sort_order, pr.instrument
      from public.courses c
      join public.programs pr on pr.id = c.program_id
      join public.modules m on m.course_id = c.id
      join public.lessons l on l.module_id = m.id
     where c.is_getting_started and pr.instrument in ('guitar', 'keyboard', 'vocals')
     order by pr.instrument, m.sort_order, l.sort_order
  loop
    continue when exists (select 1 from public.sheet_music s where s.title = r.title and s.instrument = r.instrument);
    insert into public.sheet_music (title, instrument, difficulty, description, body, sort_order)
    values (r.title, r.instrument, 'beginner',
            'Getting started with ' || case r.instrument when 'keyboard' then 'keyboard and piano' else r.instrument end
              || ', step ' || r.sort_order || ': ' || r.title || '.',
            r.body, r.sort_order)
    returning id into v_id;
    if v_free is not null then
      insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id) values (v_id, v_free)
      on conflict do nothing;
    end if;
  end loop;
  update public.courses set is_published = false where is_getting_started and is_published;
end $$;
