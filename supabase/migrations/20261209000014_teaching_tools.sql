-- NXD Music School: teaching tools. After a class the admin writes notes for
-- each student, sets practice for next time and reviews what was handed in.
--   1. lesson_logs become per student: what was covered, written feedback for
--      the student and the library lesson used. One note per class and student.
--      Families read only their own students' notes
--   2. homework links to a library lesson and records when it was reviewed.
--      One practice task per class and student
--   3. admin_save_class_note() saves a note, the practice task and gives the
--      student the library lesson, in one go. A practice task with no due date
--      is due at the student's next class
--   4. Audit triggers on lesson_logs and homework
-- Builds on 20261209000013_site_media.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Class notes per student
-- ---------------------------------------------------------------------------
alter table public.lesson_logs add column if not exists student_id uuid references public.students (id) on delete cascade;
alter table public.lesson_logs add column if not exists sheet_music_id uuid references public.sheet_music (id) on delete set null;
alter table public.lesson_logs add column if not exists feedback text;
alter table public.lesson_logs add column if not exists updated_at timestamptz not null default now();

-- Notes written before this migration were per class: copy them to each booked student.
insert into public.lesson_logs (class_id, lesson_id, covered_notes, author_id, created_at, student_id)
select l.class_id, l.lesson_id, l.covered_notes, l.author_id, l.created_at, e.student_id
  from public.lesson_logs l join public.enrollments e on e.class_id = l.class_id
 where l.student_id is null;
delete from public.lesson_logs where student_id is null;
alter table public.lesson_logs alter column student_id set not null;

do $$ begin
  alter table public.lesson_logs add constraint lesson_logs_covered_notes_check
    check (covered_notes is null or char_length(covered_notes) <= 4000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.lesson_logs add constraint lesson_logs_feedback_check
    check (feedback is null or char_length(feedback) <= 4000);
exception when duplicate_object then null; end $$;

create unique index if not exists lesson_logs_class_student_key on public.lesson_logs (class_id, student_id);
create index if not exists lesson_logs_student_id_idx on public.lesson_logs (student_id, created_at desc);
create index if not exists lesson_logs_sheet_music_id_idx on public.lesson_logs (sheet_music_id);

drop trigger if exists lesson_logs_updated_at on public.lesson_logs;
create trigger lesson_logs_updated_at before update on public.lesson_logs
  for each row execute function private.set_updated_at();

-- A family sees notes for their own students only (not a classmate's in a group class).
drop policy if exists "read own lesson logs" on public.lesson_logs;
create policy "read own lesson logs" on public.lesson_logs for select to authenticated
  using ((select private.owns_student(student_id)));

-- ---------------------------------------------------------------------------
-- 2. Practice tasks (homework)
-- ---------------------------------------------------------------------------
alter table public.homework add column if not exists sheet_music_id uuid references public.sheet_music (id) on delete set null;
alter table public.homework add column if not exists reviewed_at timestamptz;
create index if not exists homework_sheet_music_id_idx on public.homework (sheet_music_id);
create unique index if not exists homework_class_student_key on public.homework (class_id, student_id) where class_id is not null;
create index if not exists homework_to_review_idx on public.homework (submitted_at) where submitted_at is not null and reviewed_at is null;

do $$ begin
  alter table public.homework add constraint homework_title_check check (char_length(btrim(title)) between 1 and 200);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.homework add constraint homework_details_check check (details is null or char_length(details) <= 4000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.homework add constraint homework_feedback_check check (feedback is null or char_length(feedback) <= 4000);
exception when duplicate_object then null; end $$;

-- Families can open a lesson linked to their own practice task: the note
-- function also assigns it, so nothing more is needed here.

-- ---------------------------------------------------------------------------
-- 3. Save a class note (and practice) in one go
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_class_note(
  p_class_id uuid,
  p_student_id uuid,
  p_covered text default null,
  p_feedback text default null,
  p_sheet_music_id uuid default null,
  p_practice_title text default null,
  p_practice_details text default null,
  p_practice_due date default null)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_covered  text := nullif(btrim(p_covered), '');
  v_feedback text := nullif(btrim(p_feedback), '');
  v_title    text := nullif(btrim(p_practice_title), '');
  v_details  text := nullif(btrim(p_practice_details), '');
  v_starts   timestamptz;
  v_due      timestamptz;
  v_log_id   uuid;
  v_hw       public.homework%rowtype;
begin
  perform private.require_admin();
  select c.starts_at into v_starts
    from public.classes c join public.enrollments e on e.class_id = c.id
   where c.id = p_class_id and e.student_id = p_student_id;
  if v_starts is null then raise exception 'not_in_class' using errcode = '22023'; end if;
  if v_covered is null and v_feedback is null and p_sheet_music_id is null and v_title is null then
    raise exception 'empty_note' using errcode = '22023';
  end if;
  if char_length(coalesce(v_covered, '')) > 4000 or char_length(coalesce(v_feedback, '')) > 4000
     or char_length(coalesce(v_title, '')) > 200 or char_length(coalesce(v_details, '')) > 4000 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  if p_sheet_music_id is not null
     and not exists (select 1 from public.sheet_music s where s.id = p_sheet_music_id and s.archived_at is null) then
    raise exception 'unknown_lesson' using errcode = '22023';
  end if;

  -- The note.
  if v_covered is null and v_feedback is null and p_sheet_music_id is null then
    delete from public.lesson_logs where class_id = p_class_id and student_id = p_student_id;
  else
    insert into public.lesson_logs as l (class_id, student_id, covered_notes, feedback, sheet_music_id, author_id)
    values (p_class_id, p_student_id, v_covered, v_feedback, p_sheet_music_id, (select auth.uid()))
    on conflict (class_id, student_id) do update
      set covered_notes = excluded.covered_notes, feedback = excluded.feedback,
          sheet_music_id = excluded.sheet_music_id, author_id = excluded.author_id
    returning l.id into v_log_id;
  end if;

  -- The library lesson becomes the student's, so they can open it.
  if p_sheet_music_id is not null then
    insert into public.sheet_music_assignments (sheet_music_id, student_id, assigned_by, note)
    values (p_sheet_music_id, p_student_id, (select auth.uid()), 'From class notes')
    on conflict (sheet_music_id, student_id) do nothing;
  end if;

  -- The practice task. Once handed in or reviewed it is the student's record and stays as it is.
  select * into v_hw from public.homework h where h.class_id = p_class_id and h.student_id = p_student_id;
  if v_hw.id is not null and (v_hw.submitted_at is not null or v_hw.reviewed_at is not null) then
    return v_log_id;
  end if;
  if v_title is null then
    delete from public.homework where id = v_hw.id;
    return v_log_id;
  end if;
  if p_practice_due is not null then
    v_due := (p_practice_due::timestamp + interval '23 hours 59 minutes') at time zone 'Asia/Kolkata';
  else
    select min(c.starts_at) into v_due
      from public.classes c join public.enrollments e on e.class_id = c.id
     where e.student_id = p_student_id and c.starts_at > v_starts and c.status = 'scheduled';
  end if;
  insert into public.homework as h (class_id, student_id, title, details, due_at, sheet_music_id)
  values (p_class_id, p_student_id, v_title, v_details, v_due, p_sheet_music_id)
  on conflict (class_id, student_id) where class_id is not null do update
    set title = excluded.title, details = excluded.details, due_at = excluded.due_at,
        sheet_music_id = excluded.sheet_music_id;
  return v_log_id;
end $$;
revoke execute on function public.admin_save_class_note(uuid, uuid, text, text, uuid, text, text, date) from public, anon;
grant execute on function public.admin_save_class_note(uuid, uuid, text, text, uuid, text, text, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Audit
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['lesson_logs', 'homework'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
  end loop;
end $$;
