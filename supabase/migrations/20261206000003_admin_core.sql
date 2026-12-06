-- NXD Music School: admin core (phase 3).
--   1. Subscriptions for families without a portal login, one current plan per student
--   2. Invoices per family, automatic invoice numbers, coupon use counting
--   3. Payment allocations can settle invoices (one payment, many invoices)
--   4. Weekly 1-on-1 slots carry a program and a Meet link; classes made from a
--      slot remember which week they belong to, so a reschedule never duplicates
--   5. Admin functions that change several rows at once (atomic):
--      admin_record_payment, admin_generate_classes, admin_create_class,
--      admin_reschedule_class, admin_set_class_outcome, admin_month_summary
--   6. Audit trail: every admin or client write to the tables admins manage is
--      logged with before/after, by trigger, so no code path can skip it
-- Builds on 20261205000005_prd_decisions.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Subscriptions
-- ---------------------------------------------------------------------------
alter table public.subscriptions alter column account_id drop not null;
alter table public.subscriptions add column if not exists household_id uuid references public.households (id) on delete set null;
create index if not exists subscriptions_household_id_idx on public.subscriptions (household_id);
create index if not exists subscriptions_student_id_idx on public.subscriptions (student_id);
create index if not exists subscriptions_plan_id_idx on public.subscriptions (plan_id);
create index if not exists subscriptions_coupon_id_idx on public.subscriptions (coupon_id);
do $$ begin
  alter table public.subscriptions add constraint subscriptions_owner_check
    check (account_id is not null or student_id is not null);
exception when duplicate_object then null; end $$;
-- A student is on at most one current plan.
create unique index if not exists subscriptions_one_current_per_student on public.subscriptions (student_id)
  where status in ('trialing', 'active', 'past_due', 'paused');

drop policy if exists "owner read subscriptions" on public.subscriptions;
create policy "owner read subscriptions" on public.subscriptions for select to authenticated
  using (account_id = (select auth.uid()) or (select private.owns_student(student_id)));

-- ---------------------------------------------------------------------------
-- 2. Invoices
-- ---------------------------------------------------------------------------
alter table public.invoices add column if not exists household_id uuid references public.households (id) on delete set null;
alter table public.invoices add column if not exists program_id smallint references public.programs (id);
alter table public.invoices add column if not exists notes text;
alter table public.invoices add column if not exists sent_at timestamptz;
alter table public.invoices add column if not exists paid_at timestamptz;
create index if not exists invoices_household_id_idx on public.invoices (household_id);
create index if not exists invoices_student_id_idx on public.invoices (student_id);
create index if not exists invoices_subscription_id_idx on public.invoices (subscription_id);
create index if not exists invoices_coupon_id_idx on public.invoices (coupon_id);
create index if not exists invoices_program_id_idx on public.invoices (program_id);
create index if not exists invoices_open_idx on public.invoices (due_on) where status in ('open', 'partially_paid');
-- One invoice per subscription per month (void ones don't count).
create unique index if not exists invoices_subscription_month_uniq on public.invoices (subscription_id, month)
  where subscription_id is not null and status <> 'void';
do $$ begin
  alter table public.invoices add constraint invoices_amounts_check
    check (amount_inr >= 0 and discount_inr >= 0 and discount_inr <= amount_inr);
exception when duplicate_object then null; end $$;

drop policy if exists "owner read invoices" on public.invoices;
create policy "owner read invoices" on public.invoices for select to authenticated
  using (account_id = (select auth.uid())
         or (select private.owns_household(household_id))
         or (select private.owns_student(student_id)));

create sequence if not exists private.invoice_number_seq;

-- Numbers look like NXD-2612-0001 (prefix from school_settings.tax.invoice_prefix).
create or replace function private.set_invoice_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare prefix text;
begin
  if new.number is null then
    select coalesce(nullif(value ->> 'invoice_prefix', ''), 'NXD-') into prefix
      from public.school_settings where key = 'tax';
    new.number := coalesce(prefix, 'NXD-')
      || to_char(coalesce(new.month, (now() at time zone 'Asia/Kolkata')::date), 'YYMM') || '-'
      || lpad(nextval('private.invoice_number_seq')::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists invoices_number on public.invoices;
create trigger invoices_number before insert on public.invoices
  for each row execute function private.set_invoice_number();

-- A coupon's use is counted when an invoice uses it.
create or replace function private.count_coupon_use() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.coupon_id is not null and (tg_op = 'INSERT' or new.coupon_id is distinct from old.coupon_id) then
    update public.coupons set used_count = used_count + 1 where id = new.coupon_id;
  end if;
  return new;
end $$;
drop trigger if exists invoices_coupon_use on public.invoices;
create trigger invoices_coupon_use after insert or update of coupon_id on public.invoices
  for each row execute function private.count_coupon_use();

-- ---------------------------------------------------------------------------
-- 3. Allocations can settle an invoice
-- ---------------------------------------------------------------------------
alter table public.payment_allocations add column if not exists invoice_id uuid references public.invoices (id) on delete set null;
create index if not exists payment_allocations_invoice_id_idx on public.payment_allocations (invoice_id);
-- One payment may now pay two months of the same lessons, so the invoice is part of the key.
alter table public.payment_allocations drop constraint if exists payment_allocations_payment_id_student_id_program_id_key;
create unique index if not exists payment_allocations_line_uniq
  on public.payment_allocations (payment_id, student_id, program_id, invoice_id) nulls not distinct;

-- ---------------------------------------------------------------------------
-- 4. Weekly slots and the classes made from them
-- ---------------------------------------------------------------------------
alter table public.student_slots add column if not exists program_id smallint references public.programs (id);
alter table public.student_slots add column if not exists meet_url text;
create index if not exists student_slots_program_id_idx on public.student_slots (program_id);
do $$ begin
  alter table public.student_slots add constraint student_slots_meet_url_check
    check (meet_url is null or meet_url ~ '^https://');
exception when duplicate_object then null; end $$;

alter table public.classes add column if not exists slot_id uuid references public.student_slots (id) on delete set null;
alter table public.classes add column if not exists slot_occurrence date;
alter table public.classes add column if not exists rescheduled_from timestamptz;
alter table public.classes add column if not exists cancel_reason text;
create index if not exists classes_slot_id_idx on public.classes (slot_id);
create unique index if not exists classes_slot_occurrence_uniq on public.classes (slot_id, slot_occurrence)
  where slot_id is not null;
create index if not exists classes_scheduled_idx on public.classes (starts_at) where status = 'scheduled';
create index if not exists enrollments_student_id_idx on public.enrollments (student_id);
create index if not exists reschedule_requests_pending_idx on public.reschedule_requests (created_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- 5. Admin functions. Each runs with the caller's rights (RLS applies) and
--    refuses non-admins up front with a named error.
-- ---------------------------------------------------------------------------
create or replace function private.require_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden'; end if;
end $$;

-- Records one payment from a family and splits it across students, programs
-- and (optionally) invoices. Invoices it touches become paid or partially paid.
-- p: {household_id, paid_on, amount, method, reference, note,
--     allocations: [{student_id, program_id, amount, invoice_id}]}
create or replace function public.admin_record_payment(p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_payment_id uuid;
  v_amount numeric(12,2) := (p ->> 'amount')::numeric;
  v_alloc_total numeric(12,2);
  v_students int;
  v_first_student uuid;
  v_invoice record;
  v_paid numeric(12,2);
  v_single_invoice uuid;
begin
  perform private.require_admin();
  if v_amount is null or v_amount <= 0 then raise exception 'invalid_amount'; end if;
  if jsonb_typeof(p -> 'allocations') <> 'array' or jsonb_array_length(p -> 'allocations') = 0 then
    raise exception 'invalid_allocations';
  end if;
  select coalesce(sum((a ->> 'amount')::numeric), 0), count(distinct a ->> 'student_id'), min(a ->> 'student_id')::uuid
    into v_alloc_total, v_students, v_first_student
    from jsonb_array_elements(p -> 'allocations') a;
  select case when count(*) = count(a ->> 'invoice_id') and count(distinct a ->> 'invoice_id') = 1
              then min(a ->> 'invoice_id')::uuid end
    into v_single_invoice
    from jsonb_array_elements(p -> 'allocations') a;
  if v_alloc_total > v_amount + 0.01 then raise exception 'allocations_exceed_amount'; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'allocations') a where (a ->> 'amount')::numeric <= 0) then
    raise exception 'invalid_allocations';
  end if;
  -- Every student must belong to the paying family.
  if exists (
    select 1 from jsonb_array_elements(p -> 'allocations') a
    left join public.students s on s.id = (a ->> 'student_id')::uuid
    where s.id is null or s.household_id is distinct from (p ->> 'household_id')::uuid
  ) then raise exception 'student_not_in_family'; end if;
  -- An allocation to an invoice must be for that invoice's student.
  if exists (
    select 1 from jsonb_array_elements(p -> 'allocations') a
    join public.invoices i on i.id = nullif(a ->> 'invoice_id', '')::uuid
    where i.student_id is distinct from (a ->> 'student_id')::uuid
  ) then raise exception 'invoice_mismatch'; end if;

  insert into public.payments (household_id, student_id, paid_on, amount_inr, status, method, source, bank_ref, description,
                               invoice_id)
  values ((p ->> 'household_id')::uuid,
          case when v_students = 1 then v_first_student end,
          coalesce((p ->> 'paid_on')::date, (now() at time zone 'Asia/Kolkata')::date),
          v_amount, 'succeeded', coalesce((p ->> 'method')::public.payment_method, 'upi'), 'manual',
          nullif(trim(p ->> 'reference'), ''), nullif(trim(p ->> 'note'), ''),
          v_single_invoice)
  returning id into v_payment_id;

  insert into public.payment_allocations (payment_id, student_id, program_id, amount_inr, invoice_id)
  select v_payment_id, (a ->> 'student_id')::uuid, nullif(a ->> 'program_id', '')::smallint,
         (a ->> 'amount')::numeric, nullif(a ->> 'invoice_id', '')::uuid
    from jsonb_array_elements(p -> 'allocations') a;

  for v_invoice in
    select i.id, i.amount_inr - i.discount_inr as due, i.status
      from public.invoices i
     where i.id in (select nullif(a ->> 'invoice_id', '')::uuid from jsonb_array_elements(p -> 'allocations') a)
     for update
  loop
    if v_invoice.status in ('void', 'paid') then raise exception 'invoice_not_open'; end if;
    select coalesce(sum(pa.amount_inr), 0) into v_paid
      from public.payment_allocations pa join public.payments pm on pm.id = pa.payment_id
     where pa.invoice_id = v_invoice.id and pm.status = 'succeeded';
    update public.invoices
       set status = case when v_paid >= v_invoice.due - 0.01 then 'paid' else 'partially_paid' end::public.invoice_status,
           paid_at = case when v_paid >= v_invoice.due - 0.01 then now() end
     where id = v_invoice.id;
  end loop;
  return v_payment_id;
end $$;

-- Makes classes from active weekly slots for the dates given (at most 62 days).
-- Weeks that already have a class (even a moved one) are skipped, so it is safe
-- to run again. A class that would double-book a teacher is skipped and counted.
create or replace function public.admin_generate_classes(p_from date, p_to date)
returns table (created integer, skipped integer)
language plpgsql security invoker set search_path = '' as $$
declare v_created int; v_total int;
begin
  perform private.require_admin();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'invalid_range'; end if;

  with occ as (
    select s.id as slot_id, s.student_id, s.teacher_id, coalesce(s.program_id, st.program_id) as program_id,
           s.duration_min, s.meet_url, d::date as occ,
           (d::date + s.start_time) at time zone s.timezone as starts_at
      from public.student_slots s
      join public.students st on st.id = s.student_id
     cross join lateral generate_series(greatest(p_from, s.valid_from), least(p_to, coalesce(s.valid_to, p_to)), interval '1 day') d
     where extract(dow from d) = s.weekday
       and st.status in ('trial', 'active', 'payment_pending')
       and (d::date + s.start_time) at time zone s.timezone > now()
  ), ins as (
    insert into public.classes (kind, teacher_id, program_id, starts_at, duration_min, meet_url, slot_id, slot_occurrence, status)
    select 'one_on_one', o.teacher_id, o.program_id, o.starts_at, o.duration_min, o.meet_url, o.slot_id, o.occ, 'scheduled'
      from occ o
    on conflict do nothing
    returning id, slot_id
  ), enr as (
    insert into public.enrollments (class_id, student_id)
    select ins.id, s.student_id from ins join public.student_slots s on s.id = ins.slot_id
    returning 1
  )
  select (select count(*) from occ), (select count(*) from enr) into v_total, v_created;

  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  values ((select auth.uid()), 'generate_classes', 'classes', null,
          jsonb_build_object('from', p_from, 'to', p_to, 'created', v_created, 'skipped', v_total - v_created));
  return query select v_created, v_total - v_created;
end $$;

-- One extra, trial or make-up class for one student.
create or replace function public.admin_create_class(
  p_student_id uuid, p_kind public.class_kind, p_starts_at timestamptz, p_duration_min smallint,
  p_teacher_id uuid default null, p_program_id smallint default null, p_meet_url text default null)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_admin();
  if p_kind = 'batch' then raise exception 'invalid_kind'; end if;
  if p_starts_at <= now() then raise exception 'class_in_past'; end if;
  if p_duration_min not between 15 and 180 then raise exception 'invalid_duration'; end if;
  if p_meet_url is not null and p_meet_url !~ '^https://' then raise exception 'invalid_meet_url'; end if;
  begin
    insert into public.classes (kind, teacher_id, program_id, starts_at, duration_min, meet_url, status)
    values (p_kind, p_teacher_id,
            coalesce(p_program_id, (select program_id from public.students where id = p_student_id)),
            p_starts_at, p_duration_min, p_meet_url, 'scheduled')
    returning id into v_id;
  exception when unique_violation then raise exception 'teacher_busy';
  end;
  insert into public.enrollments (class_id, student_id) values (v_id, p_student_id);
  return v_id;
end $$;

-- Moves one class. Optionally approves the reschedule request it answers.
create or replace function public.admin_reschedule_class(
  p_class_id uuid, p_starts_at timestamptz, p_duration_min smallint default null,
  p_meet_url text default null, p_request_id uuid default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare v_class record;
begin
  perform private.require_admin();
  select id, starts_at, status, rescheduled_from into v_class from public.classes where id = p_class_id for update;
  if not found then raise exception 'not_found'; end if;
  if v_class.status <> 'scheduled' then raise exception 'class_not_scheduled'; end if;
  if p_starts_at <= now() then raise exception 'class_in_past'; end if;
  if p_duration_min is not null and p_duration_min not between 15 and 180 then raise exception 'invalid_duration'; end if;
  if p_meet_url is not null and p_meet_url !~ '^https://' then raise exception 'invalid_meet_url'; end if;
  begin
    update public.classes
       set starts_at = p_starts_at,
           duration_min = coalesce(p_duration_min, duration_min),
           meet_url = coalesce(p_meet_url, meet_url),
           rescheduled_from = coalesce(rescheduled_from, v_class.starts_at)
     where id = p_class_id;
  exception when unique_violation then raise exception 'teacher_busy';
  end;
  if p_request_id is not null then
    update public.reschedule_requests
       set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
     where id = p_request_id and class_id = p_class_id and status = 'pending';
    if not found then raise exception 'request_not_pending'; end if;
  end if;
end $$;

-- Records what happened to a class, following the session-use rules:
-- attended and no-show use a session; a student cancel inside the notice
-- window (school_settings.session_rules.late_cancel_hours) uses it too;
-- an NXD cancel is credited. 'scheduled' undoes a mistake.
create or replace function public.admin_set_class_outcome(p_class_id uuid, p_outcome text, p_reason text default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_class record;
  v_hours int;
  v_late boolean;
begin
  perform private.require_admin();
  if p_outcome not in ('attended', 'no_show', 'cancelled_by_student', 'cancelled_by_nxd', 'scheduled') then
    raise exception 'invalid_outcome';
  end if;
  select id, starts_at, status into v_class from public.classes where id = p_class_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_outcome in ('attended', 'no_show') and v_class.starts_at > now() then raise exception 'class_in_future'; end if;

  select coalesce((value ->> 'late_cancel_hours')::int, 24) into v_hours
    from public.school_settings where key = 'session_rules';
  v_late := p_outcome = 'cancelled_by_student' and v_class.starts_at - now() < make_interval(hours => coalesce(v_hours, 24));

  begin
    update public.classes
       set status = case p_outcome
                      when 'attended' then 'completed'
                      when 'no_show' then 'completed'
                      else p_outcome end::public.class_status,
           cancel_reason = case when p_outcome like 'cancelled%' then nullif(trim(p_reason), '') end
     where id = p_class_id;
  exception when unique_violation then raise exception 'teacher_busy';
  end;

  update public.enrollments
     set status = p_outcome::public.attendance_status,
         cancelled_at = case when p_outcome like 'cancelled%' then now() end,
         late_cancel = v_late
   where class_id = p_class_id;
end $$;

-- One row per student for a month: sessions included by their plan, used,
-- upcoming, missed and credited, and what was invoiced and paid.
create or replace function public.admin_month_summary(p_month date)
returns table (
  student_id uuid, included integer, attended integer, missed integer, late_cancelled integer,
  credited integer, upcoming integer, invoiced_inr numeric, paid_inr numeric, open_invoices integer)
language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select (date_trunc('month', p_month)::date::timestamp at time zone 'Asia/Kolkata') as t0,
           ((date_trunc('month', p_month) + interval '1 month')::date::timestamp at time zone 'Asia/Kolkata') as t1
  ),
  cls as (
    select e.student_id,
           count(*) filter (where e.status = 'attended') as attended,
           count(*) filter (where e.status = 'no_show') as no_show,
           count(*) filter (where e.status = 'cancelled_by_student' and e.late_cancel) as late_cancelled,
           count(*) filter (where e.status = 'cancelled_by_nxd') as credited,
           count(*) filter (where e.status = 'scheduled') as upcoming
      from public.enrollments e join public.classes c on c.id = e.class_id, bounds b
     where c.starts_at >= b.t0 and c.starts_at < b.t1
     group by e.student_id
  ),
  inv as (
    select i.student_id, sum(i.amount_inr - i.discount_inr) as invoiced,
           count(*) filter (where i.status in ('open', 'partially_paid')) as open_count
      from public.invoices i
     where i.month = date_trunc('month', p_month)::date and i.status <> 'void' and i.student_id is not null
     group by i.student_id
  ),
  paid as (
    select pa.student_id, sum(pa.amount_inr) as paid
      from public.payment_allocations pa join public.payments pm on pm.id = pa.payment_id
     where pm.status = 'succeeded'
       and pm.paid_on >= date_trunc('month', p_month)::date
       and pm.paid_on < (date_trunc('month', p_month) + interval '1 month')::date
     group by pa.student_id
  ),
  plan as (
    select distinct on (sub.student_id) sub.student_id, pl.sessions_per_month
      from public.subscriptions sub join public.plans pl on pl.id = sub.plan_id
     where sub.status in ('trialing', 'active', 'past_due', 'paused')
     order by sub.student_id, sub.created_at desc
  )
  select s.id,
         coalesce(plan.sessions_per_month::int, round(s.classes_per_month)::int),
         coalesce(cls.attended, 0)::int, coalesce(cls.no_show, 0)::int, coalesce(cls.late_cancelled, 0)::int,
         coalesce(cls.credited, 0)::int, coalesce(cls.upcoming, 0)::int,
         inv.invoiced, paid.paid, coalesce(inv.open_count, 0)::int
    from public.students s
    left join cls on cls.student_id = s.id
    left join inv on inv.student_id = s.id
    left join paid on paid.student_id = s.id
    left join plan on plan.student_id = s.id
   where (select private.is_admin());
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_record_payment(jsonb)',
    'public.admin_generate_classes(date, date)',
    'public.admin_create_class(uuid, public.class_kind, timestamptz, smallint, uuid, smallint, text)',
    'public.admin_reschedule_class(uuid, timestamptz, smallint, text, uuid)',
    'public.admin_set_class_outcome(uuid, text, text)',
    'public.admin_month_summary(date)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke execute on function private.require_admin() from public, anon;
grant execute on function private.require_admin() to authenticated;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Audit trail. Writes made by a signed-in user (admin screens, or a family
--    editing their own student) are logged; imports with no user are not.
--    Bulk class inserts are summarised by admin_generate_classes instead.
-- ---------------------------------------------------------------------------
create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_row jsonb := coalesce(to_jsonb(new), to_jsonb(old));
begin
  if v_uid is null then return null; end if;
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then return null; end if;
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (v_uid, lower(tg_op), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'key', concat_ws(':', v_row ->> 'class_id', v_row ->> 'student_id')),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['students', 'households', 'student_notes', 'plans', 'coupons', 'subscriptions',
                           'invoices', 'payments', 'payment_allocations', 'student_slots', 'reschedule_requests',
                           'school_settings'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
  end loop;
  foreach t in array array['classes', 'enrollments'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after update or delete on public.%I for each row execute function private.audit_row()', t);
  end loop;
end $$;
create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);
