-- Checks for 20261208000011_curriculum.sql: ordered lists per plan and grade
-- reach the right students, in the right order, filtered by instrument. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad11', 'cu-admin@example.com', now());
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c111', 'cu-guitar@example.com'),
  ('00000000-0000-0000-0000-00000000c112', 'cu-keys@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad11';
insert into public.households (id, name, account_id) values
  ('00000000-0000-0000-0000-000000011f01', 'CU guitar', '00000000-0000-0000-0000-00000000c111'),
  ('00000000-0000-0000-0000-000000011f02', 'CU keys', '00000000-0000-0000-0000-00000000c112');
-- A Grade 1 guitar student on a batch plan, and a keyboard student with no grade or plan.
insert into public.students (id, full_name, household_id, status, grade, program_id) values
  ('00000000-0000-0000-0000-000000011b01', 'CU Guitar Kid', '00000000-0000-0000-0000-000000011f01', 'active', 'Grade 1',
   (select id from public.programs where slug = 'guitar')),
  ('00000000-0000-0000-0000-000000011b02', 'CU Keys Kid', '00000000-0000-0000-0000-000000011f02', 'active', null,
   (select id from public.programs where slug = 'keyboard'));
insert into public.subscriptions (account_id, student_id, plan_id, status)
select '00000000-0000-0000-0000-00000000c111', '00000000-0000-0000-0000-000000011b01', p.id, 'active'
  from public.plans p where p.type = 'batch' order by p.id limit 1;

insert into public.sheet_music (id, title, instrument, body) values
  ('00000000-0000-0000-0000-000000011d01', 'CU G chord', 'guitar', 'text'),
  ('00000000-0000-0000-0000-000000011d02', 'CU D chord', 'guitar', 'text'),
  ('00000000-0000-0000-0000-000000011d03', 'CU Rhythm basics', 'any', 'text'),
  ('00000000-0000-0000-0000-000000011d04', 'CU C major scale', 'keyboard', 'text');

-- Families can't build lists.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c111', true);
do $$ begin
  perform public.admin_set_curriculum(p_plan_id => null, p_grade => null, p_lesson_ids => array['00000000-0000-0000-0000-000000011d03']::uuid[]);
  assert false, 'family saved a curriculum';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
end $$;
do $$ begin
  assert not exists (select 1 from public.curriculum_items), 'families cannot read lists';
end $$;

-- Admin builds three lists.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad11', true);
select public.admin_set_curriculum(p_plan_id => null, p_grade => null, p_lesson_ids => array['00000000-0000-0000-0000-000000011d03', '00000000-0000-0000-0000-000000011d04']::uuid[]);
select public.admin_set_curriculum(p_plan_id => (select id from public.plans where type = 'batch' order by id limit 1), p_grade => 'Grade 1', p_lesson_ids =>
  array['00000000-0000-0000-0000-000000011d02', '00000000-0000-0000-0000-000000011d01']::uuid[]);
-- Reorder: G before D. Only positions change (same rows kept).
create temp table cu_before as select id, sheet_music_id from public.curriculum_items;
select public.admin_set_curriculum(p_plan_id => (select id from public.plans where type = 'batch' order by id limit 1), p_grade => ' Grade 1 ', p_lesson_ids =>
  array['00000000-0000-0000-0000-000000011d01', '00000000-0000-0000-0000-000000011d02']::uuid[]);
do $$ begin
  assert (select count(*) from public.curriculum_items) = 4, 'four rows';
  assert (select count(*) from public.curriculum_items c join cu_before b using (id)) = 4, 'reorder keeps rows';
  assert (select array_agg(sheet_music_id order by position) from public.curriculum_items where grade = 'Grade 1')
         = array['00000000-0000-0000-0000-000000011d01', '00000000-0000-0000-0000-000000011d02']::uuid[], 'reordered';
  assert public.admin_curriculum_reach((select id from public.plans where type = 'batch' order by id limit 1), 'Grade 1') = 1, 'reach';
end $$;

-- Bad lists are refused.
do $$ begin
  perform public.admin_set_curriculum(p_plan_id => null, p_grade => null, p_lesson_ids => array['00000000-0000-0000-0000-000000011d03', '00000000-0000-0000-0000-000000011d03']::uuid[]);
  assert false, 'duplicates accepted';
exception when invalid_parameter_value then null;
end $$;
do $$ begin
  perform public.admin_set_curriculum(p_plan_id => null, p_grade => null, p_lesson_ids => array['00000000-0000-0000-0000-0000000eeeee']::uuid[]);
  assert false, 'unknown lesson accepted';
exception when invalid_parameter_value then null;
end $$;

-- The guitar kid: general list first (keyboard lesson filtered out), then plan + grade list.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c111', true);
do $$ begin
  assert (select array_agg(sheet_music_id order by step) from public.family_curriculum('00000000-0000-0000-0000-000000011b01'))
         = array['00000000-0000-0000-0000-000000011d03', '00000000-0000-0000-0000-000000011d01', '00000000-0000-0000-0000-000000011d02']::uuid[],
    'guitar kid course order';
  assert not exists (select 1 from public.family_curriculum('00000000-0000-0000-0000-000000011b02')), 'no peeking at another family';
  assert (select count(*) from public.sheet_music where title like 'CU %') = 3, 'curriculum lessons readable';
  assert (select count(*) from public.family_sheet_music() where via = 'curriculum') = 3, 'listed via curriculum';
end $$;
select public.set_lesson_done('00000000-0000-0000-0000-000000011d01', '00000000-0000-0000-0000-000000011b01', true);

-- The keyboard kid only gets the general list, keyboard and any-instrument lessons.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c112', true);
do $$ begin
  assert (select array_agg(sheet_music_id order by step) from public.family_curriculum('00000000-0000-0000-0000-000000011b02'))
         = array['00000000-0000-0000-0000-000000011d03', '00000000-0000-0000-0000-000000011d04']::uuid[], 'keys kid course';
  assert not exists (select 1 from public.sheet_music where id = '00000000-0000-0000-0000-000000011d01'), 'no guitar lesson for keys kid';
end $$;

-- Clearing a list and archiving a lesson take effect straight away.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad11', true);
select public.admin_set_curriculum(p_plan_id => null, p_grade => null, p_lesson_ids => '{}'::uuid[]);
update public.sheet_music set archived_at = now() where id = '00000000-0000-0000-0000-000000011d02';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c111', true);
do $$ begin
  assert (select array_agg(sheet_music_id order by step) from public.family_curriculum('00000000-0000-0000-0000-000000011b01'))
         = array['00000000-0000-0000-0000-000000011d01']::uuid[], 'cleared and archived';
end $$;

reset role;
rollback;
