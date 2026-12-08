-- Checks for 20261209000014_teaching_tools.sql: per-student class notes, practice
-- tasks due at the next class, lesson hand-out, and who can read what. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad14', 'tt-admin@example.com', now());
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c141', 'tt-a@example.com'),
  ('00000000-0000-0000-0000-00000000c142', 'tt-b@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad14';
insert into public.households (id, name, account_id) values
  ('00000000-0000-0000-0000-000000014f01', 'TT A', '00000000-0000-0000-0000-00000000c141'),
  ('00000000-0000-0000-0000-000000014f02', 'TT B', '00000000-0000-0000-0000-00000000c142');
insert into public.students (id, full_name, household_id, status) values
  ('00000000-0000-0000-0000-000000014b01', 'TT Kid A', '00000000-0000-0000-0000-000000014f01', 'active'),
  ('00000000-0000-0000-0000-000000014b02', 'TT Kid B', '00000000-0000-0000-0000-000000014f02', 'active');
-- A past group class with both kids, and the next class for kid A.
insert into public.classes (id, kind, starts_at, duration_min, status) values
  ('00000000-0000-0000-0000-000000014c01', 'batch', now() - interval '1 day', 30, 'completed'),
  ('00000000-0000-0000-0000-000000014c02', 'one_on_one', now() + interval '6 days', 30, 'scheduled'),
  ('00000000-0000-0000-0000-000000014c03', 'one_on_one', now() + interval '13 days', 30, 'scheduled');
insert into public.enrollments (class_id, student_id, status) values
  ('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01', 'attended'),
  ('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b02', 'attended'),
  ('00000000-0000-0000-0000-000000014c02', '00000000-0000-0000-0000-000000014b01', 'scheduled'),
  ('00000000-0000-0000-0000-000000014c03', '00000000-0000-0000-0000-000000014b01', 'scheduled');
insert into public.sheet_music (id, title, instrument, body) values
  ('00000000-0000-0000-0000-000000014d01', 'TT G chord', 'guitar', 'text');

set local role authenticated;

-- Families can't write notes.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c141', true);
do $$ begin
  perform public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01', 'x');
  assert false, 'family wrote a note';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
end $$;

-- Admin writes notes for both kids, with practice for kid A.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad14', true);
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01',
  'G and D chords', 'Great strumming!', '00000000-0000-0000-0000-000000014d01', 'Switch G to D 20 times', 'Slowly', null);
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b02',
  null, 'Keep your wrist loose', null, null, null, null);
do $$ begin
  assert (select count(*) from public.lesson_logs) = 2, 'two notes';
  assert (select due_at from public.homework where student_id = '00000000-0000-0000-0000-000000014b01')
       = (select starts_at from public.classes where id = '00000000-0000-0000-0000-000000014c02'), 'due at next class';
  assert exists (select 1 from public.sheet_music_assignments
                  where student_id = '00000000-0000-0000-0000-000000014b01'
                    and sheet_music_id = '00000000-0000-0000-0000-000000014d01'), 'lesson handed out';
  assert exists (select 1 from public.audit_log where entity = 'lesson_logs'), 'audited';
end $$;

-- Not booked into the class: refused. Empty note: refused.
do $$ begin
  perform public.admin_save_class_note('00000000-0000-0000-0000-000000014c02', '00000000-0000-0000-0000-000000014b02', 'x');
  assert false, 'note for a student not in the class';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
  assert sqlerrm = 'not_in_class', sqlerrm;
end $$;
do $$ begin
  perform public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01', '  ');
  assert false, 'empty note saved';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
  assert sqlerrm = 'empty_note', sqlerrm;
end $$;

-- Editing keeps one note and one practice task; a due date is used when given.
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01',
  'G, D and C chords', 'Great strumming!', null, 'Switch G to C', null, (current_date + 3));
do $$ begin
  assert (select count(*) from public.lesson_logs where student_id = '00000000-0000-0000-0000-000000014b01') = 1, 'one note';
  assert (select count(*) from public.homework where student_id = '00000000-0000-0000-0000-000000014b01') = 1, 'one task';
  assert (select title from public.homework where student_id = '00000000-0000-0000-0000-000000014b01') = 'Switch G to C';
  assert (select (due_at at time zone 'Asia/Kolkata')::date from public.homework where student_id = '00000000-0000-0000-0000-000000014b01')
       = current_date + 3, 'due date used';
end $$;

-- Each family reads only its own kid's note, even in a shared group class.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c142', true);
do $$ begin
  assert (select count(*) from public.lesson_logs) = 1, 'family B sees one note';
  assert (select feedback from public.lesson_logs) = 'Keep your wrist loose';
  assert (select count(*) from public.homework) = 0, 'family B has no practice';
end $$;

-- Kid A hands in; then the admin can't overwrite the task, only review it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c141', true);
select public.submit_homework((select id from public.homework where student_id = '00000000-0000-0000-0000-000000014b01'), 'Done!');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad14', true);
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b01',
  'G, D and C chords', 'Great strumming!', null, null, null, null);
do $$ begin
  assert (select title from public.homework where student_id = '00000000-0000-0000-0000-000000014b01') = 'Switch G to C', 'handed-in task kept';
end $$;
update public.homework set rating = 5, feedback = 'Lovely', reviewed_at = now() where student_id = '00000000-0000-0000-0000-000000014b01';

-- Clearing a note's text removes the note; a task with nothing handed in is removed with it.
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b02',
  null, null, null, 'Hum the tune', null, null);
select public.admin_save_class_note('00000000-0000-0000-0000-000000014c01', '00000000-0000-0000-0000-000000014b02',
  null, 'Only feedback now', null, null, null, null);
do $$ begin
  assert (select count(*) from public.homework where student_id = '00000000-0000-0000-0000-000000014b02') = 0, 'task removed';
end $$;

rollback;
