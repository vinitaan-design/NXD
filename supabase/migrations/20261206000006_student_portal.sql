-- NXD Music School: student portal (phase 4).
--   1. Class visibility: families see only classes their students are booked
--      into (with the Meet link); everyone signed in sees the group-class
--      timetable through school_timetable(), without links
--   2. Family members: household owners edit their students; new students
--      are added through add_family_student() (always as a lead), and consent
--      changes are time-stamped
--   3. Reschedule requests: request_reschedule() enforces notice, the monthly
--      allowance and teacher clashes; reschedule_options() suggests open times
--   4. Homework: students hand in work with a note (submit_homework)
--   5. Manual UPI payments: payment_instructions() for signed-in families and
--      report_invoice_paid() so admins see "family says paid"
--   6. Portal requests (free trial, plan change) land in leads for admins
--   7. Portal invites for families without a matching email:
--      admin_create_portal_invite(), peek_portal_invite(), claim_portal_invite()
--   8. Getting-started lessons for guitar, keyboard and vocals
-- Builds on 20261206000005_sheet_music.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Classes: own classes only; group timetable without Meet links
-- ---------------------------------------------------------------------------
drop policy if exists "read own or batch classes" on public.classes;
drop policy if exists "read own classes" on public.classes;
create policy "read own classes" on public.classes for select to authenticated
  using (exists (select 1 from public.enrollments e
                 where e.class_id = classes.id and (select private.owns_student(e.student_id))));

create or replace function public.school_timetable(p_from timestamptz, p_to timestamptz)
returns table (id uuid, starts_at timestamptz, duration_min smallint, title text, program_name text, teacher_name text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.starts_at, c.duration_min, coalesce(c.title, 'Group class'), p.name, t.name
    from public.classes c
    left join public.programs p on p.id = c.program_id
    left join public.teachers t on t.id = c.teacher_id and t.is_public
   where c.kind = 'batch' and c.status = 'scheduled'
     and (select auth.uid()) is not null
     and c.starts_at >= p_from and c.starts_at < p_to
     and p_to - p_from <= interval '62 days'
   order by c.starts_at
   limit 300;
$$;
revoke execute on function public.school_timetable(timestamptz, timestamptz) from public, anon;
grant execute on function public.school_timetable(timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Family members
-- ---------------------------------------------------------------------------
drop policy if exists "owner add students" on public.students;
drop policy if exists "owner update students" on public.students;
create policy "owner update students" on public.students for update to authenticated
  using (account_id = (select auth.uid()) or (select private.owns_household(household_id)))
  with check (account_id = (select auth.uid()) or (select private.owns_household(household_id)));
-- Table-level update rights for signed-in users, so admin screens can edit
-- every column (the earlier column-only grant blocked them). RLS limits
-- families to their own students and the trigger below limits the columns.
grant update on public.students to authenticated;

-- Families may edit only these columns; the instrument only while the
-- student is still getting started. Consent changes are stamped.
create or replace function private.guard_family_student_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_allowed text[] := array['full_name', 'guardian_name', 'age_band', 'level', 'goals', 'timezone',
                            'consent_showcase', 'consent_recording', 'contact_phone', 'program_id', 'updated_at'];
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
-- Named to run before students_updated_at (triggers fire alphabetically).
drop trigger if exists students_family_guard on public.students;
create trigger students_family_guard before update on public.students
  for each row execute function private.guard_family_student_update();

-- Adds a learner to the caller's family. Always starts as a lead; an admin
-- moves them onto a plan.
create or replace function public.add_family_student(
  p_full_name text, p_program_id smallint default null, p_age_band text default null, p_goals text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := (select auth.uid());
  v_name text := nullif(btrim(p_full_name), '');
  v_hh   uuid;
  v_id   uuid;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  if (select private.is_admin()) then raise exception 'admin_account'; end if;
  if v_name is null or char_length(v_name) > 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if char_length(coalesce(p_age_band, '')) > 40 or char_length(coalesce(p_goals, '')) > 1000 then
    raise exception 'invalid_field' using errcode = '22023';
  end if;
  if p_program_id is not null and not exists (
       select 1 from public.programs p where p.id = p_program_id and p.is_active and p.category = 'music') then
    raise exception 'invalid_program' using errcode = '22023';
  end if;

  select h.id into v_hh from public.households h where h.account_id = v_uid;
  if v_hh is null then
    insert into public.households (name, account_id)
    values (coalesce((select nullif(p.full_name, '') from public.profiles p where p.id = v_uid), v_name) || ' family', v_uid)
    returning id into v_hh;
  end if;
  if (select count(*) from public.students s where s.household_id = v_hh) >= 10 then
    raise exception 'family_full';
  end if;

  insert into public.students (account_id, household_id, full_name, program_id, age_band, goals, status, first_contact_on, source,
                               contact_email, contact_phone)
  select v_uid, v_hh, v_name, p_program_id, nullif(btrim(p_age_band), ''), nullif(btrim(p_goals), ''), 'lead',
         (now() at time zone 'Asia/Kolkata')::date, 'signup', p.email, p.phone
    from public.profiles p where p.id = v_uid
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.add_family_student(text, smallint, text, text) from public, anon;
grant execute on function public.add_family_student(text, smallint, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Reschedule requests (families ask, an admin moves the class)
-- ---------------------------------------------------------------------------
drop policy if exists "owner create requests" on public.reschedule_requests;

-- Notice hours and monthly allowance for a student: from their current plan,
-- else the school's session rules (24 h, 1 a month).
create or replace function private.reschedule_rules(p_student_id uuid, out notice_hours int, out per_month int)
language sql stable security definer set search_path = '' as $$
  select coalesce(pl.reschedule_notice_hours,
                  (select (s.value ->> 'late_cancel_hours')::int from public.school_settings s where s.key = 'session_rules'), 24),
         coalesce(pl.reschedules_per_month, 1)
    from (select 1) one
    left join public.subscriptions sub
           on sub.student_id = p_student_id and sub.status in ('trialing', 'active', 'past_due')
    left join public.plans pl on pl.id = sub.plan_id
   limit 1;
$$;

-- True when the teacher already has a scheduled class overlapping [p_start, p_start + p_minutes).
create or replace function private.teacher_busy(p_teacher_id uuid, p_start timestamptz, p_minutes int, p_ignore uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select p_teacher_id is not null and exists (
    select 1 from public.classes c
     where c.teacher_id = p_teacher_id and c.status = 'scheduled' and c.id <> p_ignore
       and c.starts_at < p_start + make_interval(mins => p_minutes)
       and c.starts_at + make_interval(mins => c.duration_min) > p_start);
$$;

create or replace function public.request_reschedule(
  p_class_id uuid, p_student_id uuid, p_requested_slot timestamptz, p_reason text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := (select auth.uid());
  v_class record;
  v_rules record;
  v_month timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_id    uuid;
begin
  if v_uid is null or not (select private.owns_student(p_student_id)) then raise exception 'forbidden'; end if;
  if char_length(coalesce(p_reason, '')) > 500 then raise exception 'invalid_field' using errcode = '22023'; end if;

  select c.id, c.kind, c.status, c.starts_at, c.duration_min, c.teacher_id into v_class
    from public.classes c
    join public.enrollments e on e.class_id = c.id and e.student_id = p_student_id and e.status = 'scheduled'
   where c.id = p_class_id;
  if not found then raise exception 'not_found'; end if;
  if v_class.kind <> 'one_on_one' then raise exception 'not_reschedulable'; end if;
  if v_class.status <> 'scheduled' then raise exception 'class_not_scheduled'; end if;

  select * into v_rules from private.reschedule_rules(p_student_id);
  if v_class.starts_at < now() + make_interval(hours => v_rules.notice_hours) then raise exception 'too_late'; end if;
  if p_requested_slot is null or p_requested_slot < now() + make_interval(hours => v_rules.notice_hours)
     or p_requested_slot > now() + interval '45 days' then
    raise exception 'invalid_slot';
  end if;
  if p_requested_slot = v_class.starts_at then raise exception 'same_slot'; end if;
  if exists (select 1 from public.reschedule_requests r where r.class_id = p_class_id and r.status = 'pending') then
    raise exception 'already_requested';
  end if;
  if (select count(*) from public.reschedule_requests r
       where r.student_id = p_student_id and r.status in ('pending', 'approved') and r.created_at >= v_month)
     >= v_rules.per_month then
    raise exception 'limit_reached';
  end if;
  if private.teacher_busy(v_class.teacher_id, p_requested_slot, v_class.duration_min, v_class.id) then
    raise exception 'slot_taken';
  end if;

  insert into public.reschedule_requests (class_id, student_id, requested_by, requested_slot, reason, status)
  values (p_class_id, p_student_id, v_uid, p_requested_slot, nullif(btrim(p_reason), ''), 'pending')
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.request_reschedule(uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.request_reschedule(uuid, uuid, timestamptz, text) to authenticated;

create or replace function public.withdraw_reschedule_request(p_request_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reschedule_requests r set status = 'withdrawn', decided_at = now()
   where r.id = p_request_id and r.status = 'pending' and (select private.owns_student(r.student_id));
  if not found then raise exception 'request_not_pending'; end if;
end $$;
revoke execute on function public.withdraw_reschedule_request(uuid) from public, anon;
grant execute on function public.withdraw_reschedule_request(uuid) to authenticated;

-- Open times in the teacher's weekly availability over the next 14 days,
-- respecting notice and existing classes. Empty when no availability is set.
create or replace function public.reschedule_options(p_class_id uuid)
returns table (starts_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_class record;
  v_notice int;
begin
  select c.id, c.teacher_id, c.duration_min, e.student_id into v_class
    from public.classes c
    join public.enrollments e on e.class_id = c.id
   where c.id = p_class_id and (select private.owns_student(e.student_id))
   limit 1;
  if not found or v_class.teacher_id is null then return; end if;
  select r.notice_hours into v_notice from private.reschedule_rules(v_class.student_id) r;

  return query
  select s.ts
    from public.teacher_availability a
    cross join lateral generate_series(0, 13) as d(n)
    cross join lateral (select ((now() at time zone a.timezone)::date + d.n) as day) dd
    cross join lateral generate_series(
      (dd.day + a.start_time) at time zone a.timezone,
      (dd.day + a.end_time) at time zone a.timezone - make_interval(mins => v_class.duration_min),
      interval '30 minutes') as s(ts)
   where a.teacher_id = v_class.teacher_id and a.is_active
     and extract(dow from dd.day) = a.weekday
     and (a.valid_from is null or dd.day >= a.valid_from) and (a.valid_to is null or dd.day <= a.valid_to)
     and s.ts >= now() + make_interval(hours => v_notice)
     and not private.teacher_busy(v_class.teacher_id, s.ts, v_class.duration_min, v_class.id)
   order by s.ts
   limit 24;
end $$;
revoke execute on function public.reschedule_options(uuid) from public, anon;
grant execute on function public.reschedule_options(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Homework hand-in
-- ---------------------------------------------------------------------------
alter table public.homework add column if not exists student_note text;
alter table public.homework add column if not exists submitted_at timestamptz;
do $$ begin
  alter table public.homework add constraint homework_student_note_check
    check (student_note is null or char_length(student_note) <= 2000);
exception when duplicate_object then null; end $$;
create index if not exists homework_open_idx on public.homework (student_id, due_at) where submitted_at is null;

create or replace function public.submit_homework(p_homework_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(p_note), '');
begin
  if v_note is null or char_length(v_note) > 2000 then raise exception 'invalid_note' using errcode = '22023'; end if;
  update public.homework h
     set student_note = v_note, submitted_at = now(), completed_at = coalesce(h.completed_at, now())
   where h.id = p_homework_id and (select private.owns_student(h.student_id))
     and h.feedback is null and h.rating is null;
  if not found then raise exception 'homework_closed'; end if;
end $$;
revoke execute on function public.submit_homework(uuid, text) from public, anon;
grant execute on function public.submit_homework(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Manual UPI payments
-- ---------------------------------------------------------------------------
alter table public.invoices add column if not exists reported_paid_at timestamptz;
alter table public.invoices add column if not exists reported_reference text;
do $$ begin
  alter table public.invoices add constraint invoices_reported_reference_check
    check (reported_reference is null or char_length(reported_reference) <= 80);
exception when duplicate_object then null; end $$;
create index if not exists invoices_reported_idx on public.invoices (reported_paid_at)
  where reported_paid_at is not null and status in ('open', 'partially_paid');

-- Where to send money. Signed-in users only (not on the public website).
create or replace function public.payment_instructions()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null else
    jsonb_build_object('upi_id', s.value ->> 'upi_id', 'payee_name', s.value ->> 'payee_name', 'note', s.value ->> 'note') end
    from public.school_settings s where s.key = 'payment_instructions';
$$;
revoke execute on function public.payment_instructions() from public, anon;
grant execute on function public.payment_instructions() to authenticated;

create or replace function public.report_invoice_paid(p_invoice_id uuid, p_reference text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_ref text := nullif(btrim(p_reference), '');
begin
  if char_length(coalesce(v_ref, '')) > 80 then raise exception 'invalid_field' using errcode = '22023'; end if;
  update public.invoices i
     set reported_paid_at = now(), reported_reference = v_ref
   where i.id = p_invoice_id and i.status in ('open', 'partially_paid')
     and (i.account_id = (select auth.uid())
          or (select private.owns_household(i.household_id))
          or (select private.owns_student(i.student_id)));
  if not found then raise exception 'invoice_not_open'; end if;
end $$;
revoke execute on function public.report_invoice_paid(uuid, text) from public, anon;
grant execute on function public.report_invoice_paid(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Requests from the portal (free trial, plan change) become leads
-- ---------------------------------------------------------------------------
create index if not exists leads_account_source_idx on public.leads (account_id, source, created_at desc);

create or replace function public.portal_request(
  p_kind text, p_student_id uuid, p_plan_id smallint default null,
  p_preferred_time text default null, p_message text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := (select auth.uid());
  v_student record;
  v_plan    text;
  v_source  text;
  v_id      uuid;
begin
  if v_uid is null or not (select private.owns_student(p_student_id)) then raise exception 'forbidden'; end if;
  if p_kind not in ('trial', 'plan') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if char_length(coalesce(p_preferred_time, '')) > 120 or char_length(coalesce(p_message, '')) > 1000 then
    raise exception 'invalid_field' using errcode = '22023';
  end if;
  if p_kind = 'plan' then
    select pl.name into v_plan from public.plans pl where pl.id = p_plan_id and pl.is_active;
    if v_plan is null then raise exception 'invalid_plan' using errcode = '22023'; end if;
  end if;
  v_source := 'portal_' || p_kind;

  if exists (select 1 from public.leads l
              where l.account_id = v_uid and l.student_id = p_student_id and l.source = v_source
                and l.status in ('new', 'contacted') and l.created_at > now() - interval '7 days') then
    raise exception 'already_requested';
  end if;

  select s.full_name, s.program_id, s.age_band, pr.name as program_name, p.phone, p.email
    into v_student
    from public.students s
    join public.profiles p on p.id = v_uid
    left join public.programs pr on pr.id = s.program_id
   where s.id = p_student_id;

  insert into public.leads (name, phone, email, instrument, program_id, age_band, preferred_time, message,
                            source, status, student_id, account_id)
  values (v_student.full_name, v_student.phone, v_student.email, v_student.program_name, v_student.program_id,
          v_student.age_band, nullif(btrim(p_preferred_time), ''),
          concat_ws(E'\n', case when v_plan is not null then 'Wants plan: ' || v_plan end, nullif(btrim(p_message), '')),
          v_source, 'new', p_student_id, v_uid)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.portal_request(text, uuid, smallint, text, text) from public, anon;
grant execute on function public.portal_request(text, uuid, smallint, text, text) to authenticated;

-- Families see their own portal requests (to show "request sent").
drop policy if exists "owner read own requests" on public.leads;
create policy "owner read own requests" on public.leads for select to authenticated
  using (account_id = (select auth.uid()) and source in ('portal_trial', 'portal_plan'));

-- ---------------------------------------------------------------------------
-- 7. Portal invites (a link sent on WhatsApp or email; only its hash is stored)
-- ---------------------------------------------------------------------------
create or replace function private.invite_hash(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

create or replace function public.admin_create_portal_invite(
  p_household_id uuid, p_channel public.invite_channel, p_sent_to text)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_to    text := nullif(btrim(p_sent_to), '');
begin
  perform private.require_admin();
  if v_to is null or char_length(v_to) > 254 then raise exception 'invalid_field' using errcode = '22023'; end if;
  if exists (select 1 from public.households h where h.id = p_household_id and h.account_id is not null) then
    raise exception 'family_linked';
  end if;
  if not exists (select 1 from public.households h where h.id = p_household_id) then raise exception 'not_found'; end if;
  -- One live invite per family: older open ones stop working.
  update public.portal_invites set revoked_at = now()
   where household_id = p_household_id and claimed_at is null and revoked_at is null;
  insert into public.portal_invites (household_id, channel, sent_to, token_hash, created_by)
  values (p_household_id, p_channel, v_to, private.invite_hash(v_token), (select auth.uid()));
  return v_token;
end $$;
revoke execute on function public.admin_create_portal_invite(uuid, public.invite_channel, text) from public, anon;
grant execute on function public.admin_create_portal_invite(uuid, public.invite_channel, text) to authenticated;

-- What an invite link is for, before the person accepts it. Reveals only the
-- family name and whether the link still works.
create or replace function public.peek_portal_invite(p_token text)
returns table (family_name text, state text)
language sql stable security definer set search_path = '' as $$
  select h.name,
         case when i.revoked_at is not null then 'revoked'
              when i.claimed_at is not null and i.claimed_by = (select auth.uid()) then 'yours'
              when i.claimed_at is not null then 'used'
              when i.expires_at < now() then 'expired'
              when h.account_id is not null and h.account_id <> (select auth.uid()) then 'taken'
              else 'open' end
    from public.portal_invites i
    join public.households h on h.id = i.household_id
   where i.token_hash = private.invite_hash(p_token) and (select auth.uid()) is not null;
$$;
revoke execute on function public.peek_portal_invite(text) from public, anon;
grant execute on function public.peek_portal_invite(text) to authenticated;

-- Connects the caller's login to the invited family. If sign-up already made
-- an empty starter family (a lead with no classes or payments), it is replaced.
create or replace function public.claim_portal_invite(p_token text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := (select auth.uid());
  v_invite record;
  v_owner  uuid;
  v_own    uuid;
begin
  if v_uid is null then raise exception 'forbidden'; end if;
  if (select private.is_admin()) then raise exception 'admin_account'; end if;

  select i.* into v_invite from public.portal_invites i where i.token_hash = private.invite_hash(p_token) for update;
  if not found then raise exception 'invite_invalid'; end if;
  if v_invite.claimed_by = v_uid then return v_invite.household_id; end if;
  if v_invite.revoked_at is not null then raise exception 'invite_revoked'; end if;
  if v_invite.claimed_at is not null then raise exception 'invite_used'; end if;
  if v_invite.expires_at < now() then raise exception 'invite_expired'; end if;

  select h.account_id into v_owner from public.households h where h.id = v_invite.household_id for update;
  if v_owner is not null and v_owner <> v_uid then raise exception 'family_taken'; end if;

  if v_owner is null then
    select h.id into v_own from public.households h where h.account_id = v_uid;
    if v_own is not null then
      if exists (select 1 from public.students s
                  where s.household_id = v_own
                    and (s.source <> 'signup' or s.status <> 'lead'
                         or exists (select 1 from public.enrollments e where e.student_id = s.id)
                         or exists (select 1 from public.subscriptions x where x.student_id = s.id)
                         or exists (select 1 from public.invoices x where x.student_id = s.id)
                         or exists (select 1 from public.payment_allocations x where x.student_id = s.id)))
         or exists (select 1 from public.payments p where p.household_id = v_own)
         or exists (select 1 from public.invoices x where x.household_id = v_own) then
        raise exception 'already_has_family';
      end if;
      delete from public.students s where s.household_id = v_own;
      delete from public.households h where h.id = v_own;
    end if;
    -- Starter students made at sign-up outside any family.
    delete from public.students s
     where s.account_id = v_uid and s.household_id is null and s.source = 'signup' and s.status = 'lead'
       and not exists (select 1 from public.enrollments e where e.student_id = s.id);
    update public.households set account_id = v_uid where id = v_invite.household_id;
  end if;

  update public.portal_invites set claimed_by = v_uid, claimed_at = now() where id = v_invite.id;
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (v_uid, 'portal_invite_claimed', 'households', v_invite.household_id::text);
  return v_invite.household_id;
end $$;
revoke execute on function public.claim_portal_invite(text) from public, anon;
grant execute on function public.claim_portal_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Getting-started lessons (free for everyone; admins edit them later)
-- ---------------------------------------------------------------------------
do $$
declare
  v_course uuid;
  v_module uuid;
  v_track  record;
  v_i      int;
begin
  for v_track in
    select * from (values
      ('guitar', 'Guitar: getting started', array[
        ['Holding the guitar and posture', 'Sit on a chair without arms, guitar body resting on your right leg (left leg if you play left-handed). Keep your back straight and the neck pointing slightly upwards. Your fretting thumb rests behind the neck, roughly opposite your middle finger. Practise: 5 minutes sitting with the guitar and placing each fingertip on a string without pressing.'],
        ['Tuning with a clip-on tuner or app', 'From thickest to thinnest the open strings are E A D G B E. Pluck one string at a time and turn its peg slowly until the tuner shows the right note in the centre. Tune up to the note: if you go past it, loosen and come back up. Practise: tune all six strings, then check them again.'],
        ['Your first chords: E minor and A minor', 'Press with your fingertips just behind the fret, not on top of it. Em uses two fingers on the A and D strings at the 2nd fret. Am adds fingers on the D and G strings at the 2nd fret and the B string at the 1st fret. Strum all strings for Em, and from the A string down for Am. Practise: switch between them slowly 20 times.'],
        ['Down-strums in 4/4', 'Count 1, 2, 3, 4 out loud and strum down on every count with a relaxed wrist. Keep the beat steady even when a chord change is not ready yet. Practise: 4 strums of Em, 4 strums of Am, for two minutes without stopping.'],
        ['Clean chord changes', 'Move all fingers together, and look for a finger that can stay on the same string between chords (an anchor). Start slowly and only speed up when every string rings clearly. Practise: one-minute changes between Em, Am, C and G, counting how many clean changes you make.']]),
      ('keyboard', 'Keyboard and piano: getting started', array[
        ['Posture and hand shape', 'Sit at the front half of the bench, with forearms level with the keys and elbows slightly in front of your body. Curve your fingers as if holding a ball, and play on the fingertips. Fingers are numbered 1 (thumb) to 5 (little finger) on each hand. Practise: tap each finger in turn on a table, keeping the curve.'],
        ['Finding middle C', 'The black keys come in groups of two and three. Every C is the white key just left of a group of two black keys. Middle C is the C nearest the centre of your keyboard. Practise: play every C from the bottom of the keyboard to the top, then every F (left of a group of three).'],
        ['C position, right hand', 'Place your right thumb on middle C and the other fingers on D, E, F and G. Play up and down slowly, one finger per key, keeping each note even in volume. Practise: up and down 10 times, then try it with your left hand starting on the C below with your little finger.'],
        ['Reading the treble clef', 'The lines of the treble clef from bottom to top are E G B D F, and the spaces spell F A C E. Middle C sits on a small line just below the staff. Practise: name 10 notes from any simple song sheet before playing them.'],
        ['Hands together: a first melody', 'Play a slow melody in C position with the right hand while the left hand holds a single C on the first beat of each bar. Keep a steady count and do not stop to fix mistakes on the first play-through. Practise: play it three times, a little smoother each time.']]),
      ('vocals', 'Vocals: getting started', array[
        ['Breathing and support', 'Stand tall with relaxed shoulders. Breathe in through the nose so your belly and lower ribs expand, not your shoulders. Breathe out on a long "sss" sound, keeping it steady. Practise: in for 4 counts, out on "sss" for 8, then work up to 12.'],
        ['Warm-ups: lip trills and humming', 'Lip trills (a relaxed "brrr") and humming warm the voice without strain. Slide up and down gently through a comfortable range. Practise: 2 minutes of lip trills and 2 minutes of humming before every session.'],
        ['Sa Re Ga Ma: matching pitch', 'Play or hum a reference note (Sa) using a tanpura or keyboard app, then sing it back on "aa". Move up step by step: Sa Re Ga Ma Pa, then back down. Listen for whether you are above or below the note and adjust. Practise: 5 slow rounds up and down.'],
        ['Chest voice and head voice', 'Speak "hey" at a normal speaking pitch: that buzz in the chest is chest voice. A light, higher "whoo" like an owl lives in head voice. Slide gently from one to the other on "ng" without pushing. Practise: 10 gentle slides, never forcing the top.'],
        ['Singing your first song line', 'Pick a slow, simple song you know. Speak the words in rhythm first, then hum the melody, then sing it on the words. Record yourself on your phone and listen back once. Practise: one line, five times, then the next line.']])
    ) as t(instrument, title, lessons)
  loop
    if exists (select 1 from public.courses c where c.title = v_track.title and c.is_getting_started) then
      continue;
    end if;
    insert into public.courses (program_id, title, level, is_getting_started, is_published, sort_order)
    values ((select p.id from public.programs p where p.instrument = v_track.instrument and p.category = 'music'
              order by (p.slug = v_track.instrument) desc, p.id limit 1),
            v_track.title, 'Getting started', true, true, 0)
    returning id into v_course;
    insert into public.modules (course_id, title, sort_order) values (v_course, 'First steps', 1) returning id into v_module;
    for v_i in 1 .. array_length(v_track.lessons, 1) loop
      insert into public.lessons (module_id, title, body, sort_order)
      values (v_module, v_track.lessons[v_i][1], v_track.lessons[v_i][2], v_i);
    end loop;
  end loop;
end $$;
