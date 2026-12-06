-- Checks for 20261206000006_student_portal.sql: class visibility, family edits,
-- reschedule rules, homework, invoices, portal requests and invites. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad61', 'sp-admin@example.com', now());
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c061', 'sp-parent@example.com'),
  ('00000000-0000-0000-0000-00000000c062', 'sp-other@example.com'),
  ('00000000-0000-0000-0000-00000000c063', 'sp-invitee@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad61';
insert into public.teachers (id, name) values ('00000000-0000-0000-0000-0000000006e1', 'SP Teacher');
insert into public.households (id, name, account_id) values
  ('00000000-0000-0000-0000-0000000006f1', 'SP family', '00000000-0000-0000-0000-00000000c061'),
  ('00000000-0000-0000-0000-0000000006f2', 'SP other', '00000000-0000-0000-0000-00000000c062'),
  ('00000000-0000-0000-0000-0000000006f3', 'SP invited', null),
  ('00000000-0000-0000-0000-0000000006f4', 'SP starter', '00000000-0000-0000-0000-00000000c063');
insert into public.students (id, full_name, household_id, status, source, program_id) values
  ('00000000-0000-0000-0000-0000000006b1', 'SP Kid', '00000000-0000-0000-0000-0000000006f1', 'active', 'admin', null),
  ('00000000-0000-0000-0000-0000000006b2', 'SP Other Kid', '00000000-0000-0000-0000-0000000006f2', 'active', 'admin', null),
  ('00000000-0000-0000-0000-0000000006b3', 'SP Invited Kid', '00000000-0000-0000-0000-0000000006f3', 'active', 'admin', null),
  ('00000000-0000-0000-0000-0000000006b4', 'SP Starter', '00000000-0000-0000-0000-0000000006f4', 'lead', 'signup', null);
insert into public.classes (id, kind, teacher_id, starts_at, duration_min, meet_url, status) values
  ('00000000-0000-0000-0000-0000000006c1', 'one_on_one', '00000000-0000-0000-0000-0000000006e1', now() + interval '5 days', 30, 'https://meet.google.com/aaa', 'scheduled'),
  ('00000000-0000-0000-0000-0000000006c2', 'one_on_one', '00000000-0000-0000-0000-0000000006e1', now() + interval '6 days', 30, 'https://meet.google.com/bbb', 'scheduled'),
  ('00000000-0000-0000-0000-0000000006c3', 'batch', '00000000-0000-0000-0000-0000000006e1', now() + interval '2 days', 60, 'https://meet.google.com/ccc', 'scheduled'),
  ('00000000-0000-0000-0000-0000000006c4', 'one_on_one', '00000000-0000-0000-0000-0000000006e1', now() + interval '10 hours', 30, 'https://meet.google.com/ddd', 'scheduled');
insert into public.enrollments (class_id, student_id) values
  ('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-0000000006b1'),
  ('00000000-0000-0000-0000-0000000006c4', '00000000-0000-0000-0000-0000000006b1'),
  ('00000000-0000-0000-0000-0000000006c2', '00000000-0000-0000-0000-0000000006b2');
insert into public.homework (id, student_id, title) values ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006b1', 'Scales');
insert into public.invoices (id, household_id, student_id, amount_inr, status) values
  ('00000000-0000-0000-0000-0000000006d1', '00000000-0000-0000-0000-0000000006f1', '00000000-0000-0000-0000-0000000006b1', 3000, 'open'),
  ('00000000-0000-0000-0000-0000000006d2', '00000000-0000-0000-0000-0000000006f2', '00000000-0000-0000-0000-0000000006b2', 3000, 'open');
insert into public.teacher_availability (teacher_id, weekday, start_time, end_time)
select '00000000-0000-0000-0000-0000000006e1', d, '17:00', '19:00' from generate_series(0, 6) d;

-- Getting-started lessons are seeded once per instrument (a later migration
-- moves them into the lessons library and unpublishes the courses).
do $$ begin
  assert (select count(*) from public.courses where is_getting_started) = 3, 'three starter courses';
  assert (select count(*) from public.lessons) >= 15, 'starter lessons';
end $$;

-- The parent sees only their own classes, with links; the group timetable has no links.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c061', true);
do $$ begin
  assert (select count(*) from public.classes) = 2, 'parent sees own 2 classes, not the batch or other family';
  assert (select count(*) from public.school_timetable(now(), now() + interval '30 days')) = 1, 'timetable shows the batch';
end $$;

-- Family edits: allowed columns yes, status no, other families no.
update public.students set goals = 'Grade 1', consent_showcase = true where id = '00000000-0000-0000-0000-0000000006b1';
do $$ begin
  assert (select goals from public.students where id = '00000000-0000-0000-0000-0000000006b1') = 'Grade 1';
  assert (select consent_showcase_at is not null from public.students where id = '00000000-0000-0000-0000-0000000006b1'), 'consent stamped';
end $$;
do $$ begin
  update public.students set status = 'inactive' where id = '00000000-0000-0000-0000-0000000006b1';
  raise exception 'status change should fail';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.students set program_id = 1 where id = '00000000-0000-0000-0000-0000000006b1';
  raise exception 'instrument change on an active student should fail';
exception when raise_exception then
  if sqlerrm <> 'instrument_locked' then raise; end if;
end $$;
update public.students set full_name = 'Hacked' where id = '00000000-0000-0000-0000-0000000006b2';
do $$ begin
  insert into public.students (full_name, household_id, status) values ('X', '00000000-0000-0000-0000-0000000006f1', 'active');
  raise exception 'direct insert should fail';
exception when insufficient_privilege then null;
end $$;

-- Adding a learner always makes a lead in the caller's family.
do $$
declare v uuid := public.add_family_student('SP Sibling', null, '8-12', null);
begin
  assert (select status from public.students where id = v) = 'lead';
  assert (select household_id from public.students where id = v) = '00000000-0000-0000-0000-0000000006f1';
end $$;

-- Reschedule: notice, clashes, one per month, own classes only.
do $$ begin
  perform public.request_reschedule('00000000-0000-0000-0000-0000000006c4', '00000000-0000-0000-0000-0000000006b1', now() + interval '3 days');
  raise exception 'inside notice should fail';
exception when raise_exception then if sqlerrm <> 'too_late' then raise; end if;
end $$;
do $$ begin
  perform public.request_reschedule('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-0000000006b1',
    (select starts_at from public.school_timetable(now(), now() + interval '30 days') limit 1) + interval '15 minutes');
  raise exception 'teacher clash should fail';
exception when raise_exception then if sqlerrm <> 'slot_taken' then raise; end if;
end $$;
do $$ begin
  perform public.request_reschedule('00000000-0000-0000-0000-0000000006c2', '00000000-0000-0000-0000-0000000006b2', now() + interval '8 days');
  raise exception 'other family should fail';
exception when raise_exception then if sqlerrm <> 'forbidden' then raise; end if;
end $$;
do $$ begin
  assert (select count(*) from public.reschedule_options('00000000-0000-0000-0000-0000000006c1')) > 0, 'open times offered';
  assert (select count(*) from public.reschedule_options('00000000-0000-0000-0000-0000000006c2')) = 0, 'none for other family';
end $$;
select public.request_reschedule('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-0000000006b1', date_trunc('hour', now()) + interval '9 days');
do $$ begin
  perform public.request_reschedule('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-0000000006b1', date_trunc('hour', now()) + interval '10 days');
  raise exception 'second pending request should fail';
exception when raise_exception then if sqlerrm <> 'already_requested' then raise; end if;
end $$;
select public.withdraw_reschedule_request((select id from public.reschedule_requests where class_id = '00000000-0000-0000-0000-0000000006c1'));
do $$ begin
  insert into public.reschedule_requests (class_id, student_id, requested_by, requested_slot)
  values ('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-00000000c061', now() + interval '9 days');
  raise exception 'direct insert should fail';
exception when insufficient_privilege then null;
end $$;

-- Homework hand-in, then closed once reviewed.
select public.submit_homework('00000000-0000-0000-0000-0000000006a1', 'Done at 80 BPM');
do $$ begin
  assert (select submitted_at is not null and student_note = 'Done at 80 BPM' from public.homework where id = '00000000-0000-0000-0000-0000000006a1');
end $$;

-- Invoices: report paid on own open invoice only; UPI details visible.
select public.report_invoice_paid('00000000-0000-0000-0000-0000000006d1', 'UTR123');
do $$ begin
  perform public.report_invoice_paid('00000000-0000-0000-0000-0000000006d2', null);
  raise exception 'other family invoice should fail';
exception when raise_exception then if sqlerrm <> 'invoice_not_open' then raise; end if;
end $$;
do $$ begin
  assert public.payment_instructions() ? 'upi_id';
end $$;

-- Portal requests become leads the family can see; repeats are refused.
select public.portal_request('trial', '00000000-0000-0000-0000-0000000006b1', null, 'Evenings', null);
do $$ begin
  perform public.portal_request('trial', '00000000-0000-0000-0000-0000000006b1', null, 'Evenings', null);
  raise exception 'duplicate request should fail';
exception when raise_exception then if sqlerrm <> 'already_requested' then raise; end if;
end $$;
do $$ begin
  assert (select count(*) from public.leads) = 1, 'family sees its own request only';
end $$;

-- Invites: admin makes one, a non-admin can't.
do $$ begin
  perform public.admin_create_portal_invite('00000000-0000-0000-0000-0000000006f3', 'whatsapp', '+91 90000 00000');
  raise exception 'non-admin invite should fail';
exception when raise_exception then if sqlerrm <> 'forbidden' then raise; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad61', true);
create temp table tok as select public.admin_create_portal_invite('00000000-0000-0000-0000-0000000006f3', 'whatsapp', '+91 90000 00000') as t;
do $$ begin
  assert (select count(*) from public.portal_invites where token_hash = (select t from tok)) = 0, 'raw token not stored';
end $$;

-- The invitee (with an empty starter family from sign-up) claims it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c063', true);
do $$ begin
  assert (select state from public.peek_portal_invite((select t from tok))) = 'open';
  assert (select family_name from public.peek_portal_invite('wrong')) is null;
end $$;
select public.claim_portal_invite((select t from tok));
do $$ begin
  assert (select count(*) from public.students) = 1, 'invitee now sees the invited student only';
  assert (select full_name from public.students) = 'SP Invited Kid';
  assert (select state from public.peek_portal_invite((select t from tok))) = 'yours';
end $$;
-- Someone else can't reuse it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c062', true);
do $$ begin
  perform public.claim_portal_invite((select t from tok));
  raise exception 'reuse should fail';
exception when raise_exception then if sqlerrm <> 'invite_used' then raise; end if;
end $$;

-- Admin can still edit any student column.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad61', true);
update public.students set status = 'paused', program_id = 1 where id = '00000000-0000-0000-0000-0000000006b2';
reset role;
do $$ begin
  assert (select status from public.students where id = '00000000-0000-0000-0000-0000000006b2') = 'paused', 'admin edit';
  assert (select full_name from public.students where id = '00000000-0000-0000-0000-0000000006b2') = 'SP Other Kid', 'other family untouched';
  assert not exists (select 1 from public.students where id = '00000000-0000-0000-0000-0000000006b4'), 'starter removed';
end $$;

rollback;
