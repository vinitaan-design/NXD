-- NXD Music School: separate exam grade and playing level for students.
--   1. students.grade (exam grade, e.g. Debut, Grade 3) next to students.level
--      (Beginner, Intermediate, Advanced)
--   2. The choices for both live in school_settings 'student_levels' so admins
--      can edit them; everyone can read them (they appear on portal forms)
--   3. Families may set the grade on their own students, like the level
-- Builds on 20261206000007_signup_instruments.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Exam grade
-- ---------------------------------------------------------------------------
alter table public.students add column if not exists grade text;
do $$ begin
  alter table public.students add constraint students_grade_check check (grade is null or char_length(grade) <= 40);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Editable choices (admins change them in Admin > Students)
-- ---------------------------------------------------------------------------
insert into public.school_settings (key, value, is_public)
values ('student_levels',
        jsonb_build_object(
          'grades', jsonb_build_array('Premiere', 'Debut', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4',
                                      'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'NA'),
          'levels', jsonb_build_array('Beginner', 'Intermediate', 'Advanced')),
        true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Families may edit the grade (same rules as before otherwise)
-- ---------------------------------------------------------------------------
create or replace function private.guard_family_student_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_allowed text[] := array['full_name', 'guardian_name', 'age_band', 'level', 'goals', 'timezone',
                            'consent_showcase', 'consent_recording', 'contact_phone', 'program_id', 'grade', 'updated_at'];
  v_changed text[];
begin
  if (select auth.uid()) is null or (select private.is_admin()) then
    return new;
  end if;
  select coalesce(array_agg(n.key), '{}') into v_changed
    from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o on o.key = n.key
   where n.value is distinct from o.value;
  if not (v_changed <@ v_allowed) then
    raise exception 'forbidden_column' using errcode = '42501';
  end if;
  if new.program_id is distinct from old.program_id then
    if old.status not in ('lead', 'trial', 'inactive') then
      raise exception 'instrument_locked' using errcode = 'P0001';
    end if;
    if new.program_id is not null and not exists (
         select 1 from public.programs p where p.id = new.program_id and p.is_active and p.category = 'music') then
      raise exception 'invalid_program' using errcode = '22023';
    end if;
  end if;
  if new.consent_showcase is distinct from old.consent_showcase then
    new.consent_showcase_at := now();
    new.consent_given_by := (select auth.uid());
  end if;
  if new.consent_recording is distinct from old.consent_recording then
    new.consent_recording_at := now();
    new.consent_given_by := (select auth.uid());
  end if;
  return new;
end $$;
