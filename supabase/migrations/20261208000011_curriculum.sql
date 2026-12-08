-- NXD Music School: curriculum. A curriculum is an ordered list of lessons
-- from the one Lessons library, for a plan and an exam grade.
--   1. curriculum_items: one row per lesson in a list. plan_id null = every
--      plan (Free included); grade null = every grade
--   2. private.student_instruments(): the instruments a student plays, so a
--      guitar student only sees guitar (and "any instrument") lessons
--   3. private.student_curriculum(): the lessons in a student's lists, in
--      order. General lists come first (every plan and grade), then plan,
--      then grade, then plan and grade together
--   4. Lessons in a student's curriculum count as theirs: they can open them,
--      their files and tick them done, and family_sheet_music() lists them
--   5. family_curriculum() for the portal; admin_set_curriculum() saves a whole
--      list in one go; admin_curriculum_reach() counts who sees a list now
-- Builds on 20261208000010_lesson_doc_sources.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Curriculum lists
-- ---------------------------------------------------------------------------
create table if not exists public.curriculum_items (
  id             uuid primary key default gen_random_uuid(),
  plan_id        smallint references public.plans (id) on delete cascade,
  grade          text,
  sheet_music_id uuid not null references public.sheet_music (id) on delete cascade,
  position       integer not null,
  added_by       uuid references public.profiles (id) on delete set null,
  added_at       timestamptz not null default now()
);
do $$ begin
  alter table public.curriculum_items add constraint curriculum_items_grade_check
    check (grade is null or (char_length(grade) between 1 and 40 and grade = btrim(grade)));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.curriculum_items add constraint curriculum_items_position_check check (position between 1 and 9999);
exception when duplicate_object then null; end $$;

create unique index if not exists curriculum_items_list_lesson_key
  on public.curriculum_items (coalesce(plan_id, 0), coalesce(grade, ''), sheet_music_id);
create index if not exists curriculum_items_list_idx
  on public.curriculum_items (coalesce(plan_id, 0), coalesce(grade, ''), position);
create index if not exists curriculum_items_plan_id_idx on public.curriculum_items (plan_id);
create index if not exists curriculum_items_sheet_music_id_idx on public.curriculum_items (sheet_music_id);
create index if not exists curriculum_items_added_by_idx on public.curriculum_items (added_by);

alter table public.curriculum_items enable row level security;
revoke all on public.curriculum_items from anon;
drop policy if exists "admin full access" on public.curriculum_items;
create policy "admin full access" on public.curriculum_items for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

drop trigger if exists audit_row on public.curriculum_items;
create trigger audit_row after insert or update or delete on public.curriculum_items
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- 2. The instruments a student plays (main instrument plus any ticked at
--    sign-up). Empty when unknown: then every lesson in their lists shows.
-- ---------------------------------------------------------------------------
create or replace function private.student_instruments(p_student_id uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.instrument) filter (where p.instrument is not null), '{}'::text[])
    from public.students s
    join public.programs p on p.id = s.program_id or p.id = any (s.interested_program_ids)
   where s.id = p_student_id;
$$;

-- ---------------------------------------------------------------------------
-- 3. A student's curriculum, in order (one row per lesson)
-- ---------------------------------------------------------------------------
create or replace function private.student_curriculum(p_student_id uuid)
returns table (sheet_music_id uuid, step integer)
language sql stable security definer set search_path = '' as $$
  with st as (
    select s.id, s.grade, private.student_plan_ids(s.id) as plans, private.student_instruments(s.id) as insts
      from public.students s where s.id = p_student_id
  ),
  hits as (
    select distinct on (c.sheet_music_id)
           c.sheet_music_id,
           (case when c.plan_id is null then 0 else 1 end) + (case when c.grade is null then 0 else 2 end) as list_rank,
           c.position
      from public.curriculum_items c
      cross join st
      join public.sheet_music m on m.id = c.sheet_music_id and m.archived_at is null
     where (c.plan_id is null or c.plan_id = any (st.plans))
       and (c.grade is null or c.grade = st.grade)
       and (m.instrument = 'any' or cardinality(st.insts) = 0 or m.instrument = any (st.insts))
     order by c.sheet_music_id, list_rank, c.position
  )
  select h.sheet_music_id, (row_number() over (order by h.list_rank, h.position, h.sheet_music_id))::integer
    from hits h;
$$;

-- ---------------------------------------------------------------------------
-- 4. Curriculum lessons count as the student's own
-- ---------------------------------------------------------------------------
create or replace function private.student_has_sheet_music(p_student_id uuid, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sheet_music_assignments a
                  where a.sheet_music_id = p_id and a.student_id = p_student_id)
      or exists (select 1 from public.sheet_music_plan_assignments g
                  where g.sheet_music_id = p_id
                    and (g.plan_id is null or g.plan_id = any (private.student_plan_ids(p_student_id))))
      or exists (select 1 from private.student_curriculum(p_student_id) c where c.sheet_music_id = p_id);
$$;

-- Same as before, plus lessons from the student's curriculum (via 'curriculum').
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
    union all
    select c.sheet_music_id, mine.id, 'curriculum', null, now(), 3
      from mine cross join lateral private.student_curriculum(mine.id) c
  )
  select distinct on (r.sheet_music_id, r.student_id) r.sheet_music_id, r.student_id, r.via, r.note, r.assigned_at
    from rows r
    join public.sheet_music s on s.id = r.sheet_music_id and s.archived_at is null
   order by r.sheet_music_id, r.student_id, r.rank, r.assigned_at;
$$;
revoke execute on function public.family_sheet_music() from public, anon;
grant execute on function public.family_sheet_music() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Portal and admin functions
-- ---------------------------------------------------------------------------
-- The signed-in family's student's course, in order. Nothing for other families.
create or replace function public.family_curriculum(p_student_id uuid)
returns table (sheet_music_id uuid, step integer)
language sql stable security definer set search_path = '' as $$
  select c.sheet_music_id, c.step
    from private.student_curriculum(p_student_id) c
   where (select auth.uid()) is not null and (select private.owns_student(p_student_id))
   order by c.step;
$$;
revoke execute on function public.family_curriculum(uuid) from public, anon;
grant execute on function public.family_curriculum(uuid) to authenticated;

-- Replaces one list (plan + grade; null = every) with these lessons, in this
-- order. Lessons left out are removed; an empty array clears the list.
create or replace function public.admin_set_curriculum(p_lesson_ids uuid[], p_plan_id smallint default null, p_grade text default null)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_grade text := nullif(btrim(p_grade), '');
  v_ids   uuid[] := coalesce(p_lesson_ids, '{}');
begin
  perform private.require_admin();
  if cardinality(v_ids) > 500 then raise exception 'too_many' using errcode = '22023'; end if;
  if array_position(v_ids, null) is not null
     or (select count(distinct x) from unnest(v_ids) x) <> cardinality(v_ids) then
    raise exception 'invalid_list' using errcode = '22023';
  end if;
  if v_grade is not null and char_length(v_grade) > 40 then raise exception 'invalid_grade' using errcode = '22023'; end if;
  if p_plan_id is not null and not exists (select 1 from public.plans p where p.id = p_plan_id) then
    raise exception 'invalid_plan' using errcode = '22023';
  end if;
  if (select count(*) from public.sheet_music s where s.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'unknown_lesson' using errcode = '22023';
  end if;

  delete from public.curriculum_items c
   where c.plan_id is not distinct from p_plan_id and c.grade is not distinct from v_grade
     and not (c.sheet_music_id = any (v_ids));

  update public.curriculum_items c
     set position = n.ord
    from unnest(v_ids) with ordinality as n(id, ord)
   where c.plan_id is not distinct from p_plan_id and c.grade is not distinct from v_grade
     and c.sheet_music_id = n.id and c.position <> n.ord;

  insert into public.curriculum_items (plan_id, grade, sheet_music_id, position, added_by)
  select p_plan_id, v_grade, n.id, n.ord, (select auth.uid())
    from unnest(v_ids) with ordinality as n(id, ord)
   where not exists (select 1 from public.curriculum_items c
                      where c.plan_id is not distinct from p_plan_id and c.grade is not distinct from v_grade
                        and c.sheet_music_id = n.id);

  return cardinality(v_ids);
end $$;
revoke execute on function public.admin_set_curriculum(uuid[], smallint, text) from public, anon;
grant execute on function public.admin_set_curriculum(uuid[], smallint, text) to authenticated;

-- How many current students a list reaches right now (before the instrument filter).
create or replace function public.admin_curriculum_reach(p_plan_id smallint default null, p_grade text default null)
returns integer
language plpgsql stable security invoker set search_path = '' as $$
declare v_grade text := nullif(btrim(p_grade), '');
begin
  perform private.require_admin();
  return (select count(*)::integer from public.students s
           where s.status in ('lead', 'trial', 'active', 'payment_pending', 'paused', 'recheck')
             and (p_plan_id is null or p_plan_id = any (private.student_plan_ids(s.id)))
             and (v_grade is null or s.grade = v_grade));
end $$;
revoke execute on function public.admin_curriculum_reach(smallint, text) from public, anon;
grant execute on function public.admin_curriculum_reach(smallint, text) to authenticated;
