-- NXD Music School: schema changes for the product decisions of 5 Dec 2026.
--   1. Billing mode per subscription (manual UPI invoices now, Razorpay last),
--      custom price per student, grandfathered fees, pause and cancel details
--   2. Session length: 30 min default per plan, override per student
--   3. Fixed weekly 1-on-1 slots set by admin
--   4. Session-use rules: late cancels, and a sessions_used() helper
--   5. Instruments: which programs have getting-started tracks or are trial-only
--   6. Consent timestamps for showcase and recording
--   7. Leads linked to the account they become, with UTM source
--   8. Portal invites for existing families
--   9. Manual WhatsApp reminders sent from the admin day view
--  10. Currency on plans and invoices
--  11. Default settings for billing, session rules, payment instructions
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Billing mode, custom price, grandfathering, pause and cancel
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.billing_mode as enum ('manual', 'razorpay');
exception when duplicate_object then null; end $$;

alter table public.subscriptions add column if not exists billing_mode public.billing_mode not null default 'manual';
alter table public.subscriptions add column if not exists custom_price_inr numeric(12,2);
alter table public.subscriptions add column if not exists price_locked_until date;    -- existing families keep their fee until this date
alter table public.subscriptions add column if not exists preferred_times text[] not null default '{}';  -- given at checkout, used to pick a weekly slot
alter table public.subscriptions add column if not exists paused_until date;
alter table public.subscriptions add column if not exists cancel_reason text;
alter table public.subscriptions add column if not exists cancelled_at timestamptz;
do $$ begin
  alter table public.subscriptions add constraint subscriptions_custom_price_check
    check (custom_price_inr is null or custom_price_inr >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.subscriptions add constraint subscriptions_razorpay_mode_check
    check (razorpay_subscription_id is null or billing_mode = 'razorpay');
exception when duplicate_object then null; end $$;
create index if not exists subscriptions_billing_mode_idx on public.subscriptions (billing_mode);
create index if not exists subscriptions_price_locked_until_idx on public.subscriptions (price_locked_until)
  where price_locked_until is not null;

-- ---------------------------------------------------------------------------
-- 2. Session length
-- ---------------------------------------------------------------------------
alter table public.plans add column if not exists session_duration_min smallint not null default 30;
do $$ begin
  alter table public.plans add constraint plans_session_duration_check check (session_duration_min between 15 and 180);
exception when duplicate_object then null; end $$;

alter table public.students add column if not exists session_duration_min smallint;  -- null = use the plan's length
do $$ begin
  alter table public.students add constraint students_session_duration_check
    check (session_duration_min is null or session_duration_min between 15 and 180);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 3. Fixed weekly 1-on-1 slots (wall-clock in the slot's timezone)
-- ---------------------------------------------------------------------------
create table if not exists public.student_slots (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.students (id) on delete cascade,
  teacher_id   uuid references public.teachers (id) on delete set null,
  weekday      smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time   time not null,
  duration_min smallint not null default 30 check (duration_min between 15 and 180),
  timezone     text not null default 'Asia/Kolkata',
  valid_from   date not null default current_date,
  valid_to     date,
  created_at   timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);
create index if not exists student_slots_student_id_idx on public.student_slots (student_id);
create index if not exists student_slots_teacher_id_idx on public.student_slots (teacher_id);

-- ---------------------------------------------------------------------------
-- 4. Session-use rules
-- ---------------------------------------------------------------------------
alter table public.enrollments add column if not exists cancelled_at timestamptz;
alter table public.enrollments add column if not exists late_cancel boolean not null default false;  -- set when cancelled inside the notice window

-- Sessions a student has used in a period: attended, no-show, and late
-- cancels. NXD cancellations are never counted. Runs with the caller's
-- rights, so RLS limits a client to their own students.
create or replace function public.sessions_used(p_student_id uuid, p_from timestamptz, p_to timestamptz)
returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::int
  from public.enrollments e
  join public.classes c on c.id = e.class_id
  where e.student_id = p_student_id
    and c.starts_at >= p_from and c.starts_at < p_to
    and (e.status in ('attended', 'no_show')
         or (e.status = 'cancelled_by_student' and e.late_cancel));
$$;
revoke execute on function public.sessions_used(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.sessions_used(uuid, timestamptz, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Instruments
-- ---------------------------------------------------------------------------
alter table public.programs add column if not exists has_getting_started boolean not null default false;
alter table public.programs add column if not exists trial_only boolean not null default false;
update public.programs set has_getting_started = true
  where instrument in ('guitar', 'keyboard', 'vocals') and category = 'music' and not has_getting_started;
update public.programs set trial_only = true
  where slug in ('drums', 'ukulele', 'music-theory') and not trial_only;

-- ---------------------------------------------------------------------------
-- 6. Consent timestamps
-- ---------------------------------------------------------------------------
alter table public.students add column if not exists consent_showcase_at timestamptz;
alter table public.students add column if not exists consent_recording_at timestamptz;
alter table public.students add column if not exists consent_given_by uuid references public.profiles (id) on delete set null;
create index if not exists students_consent_given_by_idx on public.students (consent_given_by);

-- ---------------------------------------------------------------------------
-- 7. Leads: link to the account, UTM source
-- ---------------------------------------------------------------------------
alter table public.leads add column if not exists account_id uuid references public.profiles (id) on delete set null;
alter table public.leads add column if not exists utm_source text;
alter table public.leads add column if not exists utm_medium text;
alter table public.leads add column if not exists utm_campaign text;
create index if not exists leads_account_id_idx on public.leads (account_id);
create index if not exists leads_phone_idx on public.leads (phone) where phone is not null;

-- ---------------------------------------------------------------------------
-- 8. Portal invites for existing families. Only a hash of the token is
--    stored; claiming happens server-side with the service role.
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.invite_channel as enum ('email', 'whatsapp');
exception when duplicate_object then null; end $$;

create table if not exists public.portal_invites (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  channel       public.invite_channel not null,
  sent_to       text not null,                 -- email address or phone number
  token_hash    text not null unique,
  expires_at    timestamptz not null default now() + interval '14 days',
  claimed_by    uuid references public.profiles (id) on delete set null,
  claimed_at    timestamptz,
  revoked_at    timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  check ((claimed_at is null) = (claimed_by is null))
);
create index if not exists portal_invites_household_id_idx on public.portal_invites (household_id);
create index if not exists portal_invites_claimed_by_idx on public.portal_invites (claimed_by);
create index if not exists portal_invites_created_by_idx on public.portal_invites (created_by);
create index if not exists portal_invites_open_idx on public.portal_invites (expires_at)
  where claimed_at is null and revoked_at is null;

-- ---------------------------------------------------------------------------
-- 9. Class reminders sent by admin (wa.me link) or, later, automatically
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.reminder_channel as enum ('whatsapp_manual', 'whatsapp_api', 'email');
exception when duplicate_object then null; end $$;

create table if not exists public.class_reminders (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  channel     public.reminder_channel not null,
  sent_by     uuid references public.profiles (id) on delete set null,
  sent_at     timestamptz not null default now()
);
create index if not exists class_reminders_class_id_idx on public.class_reminders (class_id);
create index if not exists class_reminders_student_id_idx on public.class_reminders (student_id);
create index if not exists class_reminders_sent_by_idx on public.class_reminders (sent_by);

-- ---------------------------------------------------------------------------
-- 10. Currency (INR only for now; USD pricing is a later option)
-- ---------------------------------------------------------------------------
alter table public.plans add column if not exists currency char(3) not null default 'INR';
alter table public.invoices add column if not exists currency char(3) not null default 'INR';

-- ---------------------------------------------------------------------------
-- 11. Default settings
-- ---------------------------------------------------------------------------
insert into public.school_settings (key, value, is_public) values
  ('billing',              '{"default_mode": "manual", "grandfather_months": 3, "price_change_notice_days": 30, "prepaid": true}', false),
  ('session_rules',        '{"no_show_uses_session": true, "late_cancel_hours": 24, "late_cancel_uses_session": true, "nxd_cancel_credited": true, "unused_sessions_expire": true}', true),
  ('payment_instructions', '{"upi_id": null, "payee_name": null, "note": "Send the payment screenshot on WhatsApp"}', false),
  ('primary_cta',          '{"kind": "trial", "label": "Book a free trial class"}', true),
  ('class_mode',           '{"online_only": true}', true)
on conflict (key) do nothing;

-- Reminders: manual WhatsApp from the admin day view in v1.
update public.school_settings
   set value = value || '{"mode": "manual_whatsapp"}'::jsonb
 where key = 'reminders' and not (value ? 'mode');

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['student_slots', 'portal_invites', 'class_reminders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin full access" on public.%I', t);
    execute format(
      'create policy "admin full access" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
end $$;

-- A family sees its own students' weekly slots. Invites and reminders are admin only.
drop policy if exists "owner read student slots" on public.student_slots;
create policy "owner read student slots" on public.student_slots for select to authenticated
  using ((select private.owns_student(student_id)));
