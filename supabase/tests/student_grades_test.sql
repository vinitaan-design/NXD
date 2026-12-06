-- Checks for 20261206000008_student_grades.sql. Example.com addresses only.
\set ON_ERROR_STOP 1
begin;

do $$ begin
  assert (select value -> 'grades' ->> 0 from public.school_settings where key = 'student_levels') = 'Premiere', 'grades seeded';
  assert (select jsonb_array_length(value -> 'grades') from public.school_settings where key = 'student_levels') = 11, '11 grades';
  assert (select value -> 'levels' from public.school_settings where key = 'student_levels')
         = '["Beginner", "Intermediate", "Advanced"]'::jsonb, 'levels seeded';
  assert (select is_public from public.school_settings where key = 'student_levels'), 'choices are readable by families';
end $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000801', 'grade@example.com', now(), '{"full_name":"Grade Kid","programs":["guitar"]}');

-- A family sets grade and level on their own student; other columns stay blocked.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000801', true);
update public.students set grade = 'Debut', level = 'Beginner'
 where household_id = (select id from public.households where account_id = '00000000-0000-0000-0000-000000000801');
do $$ begin
  assert (select grade from public.students s join public.households h on h.id = s.household_id
           where h.account_id = '00000000-0000-0000-0000-000000000801') = 'Debut', 'family can set the grade';
  assert exists (select 1 from public.school_settings where key = 'student_levels'), 'family can read the choices';
end $$;
do $$ begin
  update public.students set status = 'active'
   where household_id = (select id from public.households where account_id = '00000000-0000-0000-0000-000000000801');
  assert false, 'family must not change status';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.school_settings set value = '{}' where key = 'student_levels';
  assert (select value -> 'levels' from public.school_settings where key = 'student_levels') is not null, 'family cannot edit choices';
end $$;
do $$ begin
  update public.students set grade = repeat('x', 41)
   where household_id = (select id from public.households where account_id = '00000000-0000-0000-0000-000000000801');
  assert false, 'grade length is capped';
exception when check_violation then null;
end $$;
reset role;

rollback;
