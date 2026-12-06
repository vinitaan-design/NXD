-- Checks for 20261206000003_admin_core.sql: admin-only functions, payments
-- settling invoices, classes from weekly slots, session-use rules, reschedules
-- and the audit trail. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad01', 'admin@example.com', now());
-- Unverified, so sign-up doesn't create a family for them.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c001', 'parent@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad01';

insert into public.households (id, name) values
  ('00000000-0000-0000-0000-0000000000f1', 'Test family'),
  ('00000000-0000-0000-0000-0000000000f2', 'Other family');
insert into public.students (id, full_name, household_id, status, program_id) values
  ('00000000-0000-0000-0000-0000000000b1', 'Kid One', '00000000-0000-0000-0000-0000000000f1', 'active', (select id from public.programs where slug = 'guitar')),
  ('00000000-0000-0000-0000-0000000000b2', 'Kid Two', '00000000-0000-0000-0000-0000000000f1', 'active', (select id from public.programs where slug = 'vocals')),
  ('00000000-0000-0000-0000-0000000000b3', 'Kid Three', '00000000-0000-0000-0000-0000000000f2', 'active', null);
insert into public.teachers (id, name) values ('00000000-0000-0000-0000-0000000000e1', 'Test Teacher');

-- Non-admins are refused.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
do $$ begin
  perform public.admin_generate_classes(current_date, current_date + 7);
  raise exception 'expected forbidden';
exception when others then assert sqlerrm = 'forbidden', sqlerrm;
end $$;
do $$ begin
  assert (select count(*) from public.admin_month_summary(current_date)) = 0, 'summary is admin only';
end $$;

-- Admin from here on.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad01', true);

-- A subscription without a portal login, and its invoices get numbers.
insert into public.subscriptions (id, student_id, household_id, plan_id, status, custom_price_inr)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1',
        '00000000-0000-0000-0000-0000000000f1', (select id from public.plans where slug = 'one-on-one-4'), 'active', 3000);
do $$ begin
  insert into public.subscriptions (student_id, plan_id, status)
  values ('00000000-0000-0000-0000-0000000000b1', (select id from public.plans where slug = 'free'), 'active');
  raise exception 'expected one current plan per student';
exception when unique_violation then null;
end $$;

insert into public.coupons (id, code, kind, value) values ('00000000-0000-0000-0000-0000000000c1', 'TEST10', 'percent', 10);
insert into public.invoices (id, household_id, student_id, subscription_id, month, amount_inr, discount_inr, coupon_id, status, due_on) values
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000d1', '2026-12-01', 3000, 300, '00000000-0000-0000-0000-0000000000c1', 'open', '2026-12-05'),
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b2',
   null, '2026-12-01', 2000, 0, null, 'open', '2026-12-05');
do $$ begin
  assert (select number from public.invoices where id = '00000000-0000-0000-0000-000000000101') ~ '^NXD-2612-\d{4}$', 'invoice numbered';
  assert (select used_count from public.coupons where code = 'TEST10') = 1, 'coupon use counted';
end $$;

-- One family payment settles one invoice fully and the other partly.
select public.admin_record_payment(jsonb_build_object(
  'household_id', '00000000-0000-0000-0000-0000000000f1', 'paid_on', '2026-12-03', 'amount', 4000, 'method', 'upi', 'reference', 'UTR123',
  'allocations', jsonb_build_array(
    jsonb_build_object('student_id', '00000000-0000-0000-0000-0000000000b1', 'amount', 2700, 'invoice_id', '00000000-0000-0000-0000-000000000101'),
    jsonb_build_object('student_id', '00000000-0000-0000-0000-0000000000b2', 'amount', 1300, 'invoice_id', '00000000-0000-0000-0000-000000000102'))));
do $$ begin
  assert (select status from public.invoices where id = '00000000-0000-0000-0000-000000000101') = 'paid', 'first invoice paid';
  assert (select status from public.invoices where id = '00000000-0000-0000-0000-000000000102') = 'partially_paid', 'second partly paid';
  assert (select student_id from public.payments where bank_ref = 'UTR123') is null, 'two students: no single student on payment';
end $$;

-- Bad payments are refused with named errors.
do $$
declare cases jsonb[] := array[
  jsonb_build_object('household_id', '00000000-0000-0000-0000-0000000000f1', 'amount', 100,
    'allocations', jsonb_build_array(jsonb_build_object('student_id', '00000000-0000-0000-0000-0000000000b1', 'amount', 200))),
  jsonb_build_object('household_id', '00000000-0000-0000-0000-0000000000f1', 'amount', 100,
    'allocations', jsonb_build_array(jsonb_build_object('student_id', '00000000-0000-0000-0000-0000000000b3', 'amount', 100))),
  jsonb_build_object('household_id', '00000000-0000-0000-0000-0000000000f1', 'amount', 100,
    'allocations', jsonb_build_array(jsonb_build_object('student_id', '00000000-0000-0000-0000-0000000000b1', 'amount', 100,
      'invoice_id', '00000000-0000-0000-0000-000000000101')))
];
expected text[] := array['allocations_exceed_amount', 'student_not_in_family', 'invoice_not_open'];
i int;
begin
  for i in 1 .. array_length(cases, 1) loop
    begin
      perform public.admin_record_payment(cases[i]);
      raise exception 'expected %', expected[i];
    exception when others then assert sqlerrm = expected[i], format('expected %s, got %s', expected[i], sqlerrm);
    end;
  end loop;
end $$;

-- Weekly slots make classes; running again makes none.
insert into public.student_slots (id, student_id, teacher_id, weekday, start_time, duration_min, meet_url, valid_from) values
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1',
   extract(dow from current_date + 3)::smallint, '18:00', 30, 'https://meet.google.com/abc-defg-hij', current_date);
do $$
declare r record;
begin
  select * into r from public.admin_generate_classes(current_date + 1, current_date + 20);
  assert r.created = 3, format('expected 3 classes, got %s', r.created);
  select * into r from public.admin_generate_classes(current_date + 1, current_date + 20);
  assert r.created = 0 and r.skipped = 3, 'second run creates nothing';
  assert (select count(*) from public.enrollments e join public.classes c on c.id = e.class_id
          where c.slot_id = '00000000-0000-0000-0000-0000000000a5') = 3, 'each class has the student enrolled';
  assert (select meet_url from public.classes where slot_id = '00000000-0000-0000-0000-0000000000a5' limit 1)
         = 'https://meet.google.com/abc-defg-hij', 'meet link copied';
end $$;

-- Rescheduling moves one class and keeps its week; regenerating doesn't duplicate it.
do $$
declare c uuid; other uuid;
begin
  select id into c from public.classes where slot_id = '00000000-0000-0000-0000-0000000000a5' order by starts_at limit 1;
  perform public.admin_reschedule_class(c, now() + interval '5 days 2 hours', 45::smallint);
  assert (select rescheduled_from is not null and duration_min = 45 from public.classes where id = c), 'moved';
  assert (select created from public.admin_generate_classes(current_date + 1, current_date + 20)) = 0, 'no duplicate after move';
  -- Teacher double-booking is refused.
  select id into other from public.classes where slot_id = '00000000-0000-0000-0000-0000000000a5' and id <> c order by starts_at limit 1;
  begin
    perform public.admin_reschedule_class(other, (select starts_at from public.classes where id = c));
    raise exception 'expected teacher_busy';
  exception when others then assert sqlerrm = 'teacher_busy', sqlerrm;
  end;
end $$;

-- Session-use rules.
do $$
declare c uuid; late uuid;
begin
  select id into c from public.classes where slot_id = '00000000-0000-0000-0000-0000000000a5' order by starts_at desc limit 1;
  begin
    perform public.admin_set_class_outcome(c, 'attended');
    raise exception 'expected class_in_future';
  exception when others then assert sqlerrm = 'class_in_future', sqlerrm;
  end;
  -- Far ahead: student cancel is not late; NXD cancel is credited.
  perform public.admin_set_class_outcome(c, 'cancelled_by_student');
  assert not (select late_cancel from public.enrollments where class_id = c), 'early cancel not late';
  -- A class 2 hours away cancelled by the student is late and uses a session.
  late := public.admin_create_class('00000000-0000-0000-0000-0000000000b2', 'one_on_one', now() + interval '2 hours', 30::smallint);
  perform public.admin_set_class_outcome(late, 'cancelled_by_student', 'Exam');
  assert (select late_cancel from public.enrollments where class_id = late), 'late cancel flagged';
  assert public.sessions_used('00000000-0000-0000-0000-0000000000b2', now() - interval '1 day', now() + interval '1 day') = 1,
    'late cancel uses a session';
  perform public.admin_set_class_outcome(late, 'scheduled');
  perform public.admin_set_class_outcome(late, 'cancelled_by_nxd');
  assert public.sessions_used('00000000-0000-0000-0000-0000000000b2', now() - interval '1 day', now() + interval '1 day') = 0,
    'NXD cancel is credited';
end $$;

-- A past class can be marked attended and shows in the month summary.
reset role;
insert into public.classes (id, kind, starts_at, duration_min, status)
values ('00000000-0000-0000-0000-000000000c10', 'one_on_one', now() - interval '1 hour', 30, 'scheduled');
insert into public.enrollments (class_id, student_id) values ('00000000-0000-0000-0000-000000000c10', '00000000-0000-0000-0000-0000000000b1');
set local role authenticated;
select public.admin_set_class_outcome('00000000-0000-0000-0000-000000000c10', 'attended');
do $$
declare r record;
begin
  select * into r from public.admin_month_summary((now() at time zone 'Asia/Kolkata')::date)
   where student_id = '00000000-0000-0000-0000-0000000000b1';
  assert r.included = 4, format('included from plan, got %s', r.included);
  assert r.attended >= 1, 'attended counted';
end $$;

-- Every admin write above is in the audit log; the generator logged a summary.
do $$ begin
  assert (select count(*) from public.audit_log where entity = 'invoices' and action = 'update') >= 2, 'invoice updates audited';
  assert (select count(*) from public.audit_log where entity = 'payments' and action = 'insert') = 1, 'payment audited';
  assert (select count(*) from public.audit_log where action = 'generate_classes') >= 2, 'generation summarised';
  assert (select count(*) from public.audit_log where entity = 'classes' and action = 'insert') = 0, 'bulk inserts not logged row by row';
  assert (select count(*) from public.audit_log where entity = 'enrollments' and action = 'update') >= 1, 'outcomes audited';
end $$;

-- Families read their own invoices and subscriptions once linked.
reset role;
update public.households set account_id = '00000000-0000-0000-0000-00000000c001' where id = '00000000-0000-0000-0000-0000000000f1';
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true);
do $$ begin
  assert (select count(*) from public.invoices) = 2, 'family sees its invoices';
  assert (select count(*) from public.subscriptions) = 1, 'family sees its subscription';
end $$;

rollback;
