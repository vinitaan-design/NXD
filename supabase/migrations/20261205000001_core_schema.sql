-- NXD Music School: core schema
-- Follows the PRD ("Technical architecture and data model") and adds the
-- fields needed to carry over the existing spreadsheet records
-- (client list, monthly fee tracking, bank payments, RSL exams).
-- All times are stored in UTC (timestamptz); money is numeric(12,2) in INR.

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin create type public.user_role as enum ('client', 'teacher', 'admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.program_category as enum ('music', 'fitness', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.student_status as enum ('lead', 'trial', 'active', 'paused', 'payment_pending', 'recheck', 'inactive'); exception when duplicate_object then null; end $$;
do $$ begin create type public.plan_type as enum ('free', 'batch', 'one_on_one'); exception when duplicate_object then null; end $$;
do $$ begin create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'paused', 'cancelled', 'expired'); exception when duplicate_object then null; end $$;
do $$ begin create type public.invoice_status as enum ('draft', 'open', 'paid', 'partially_paid', 'void', 'uncollectible'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_method as enum ('razorpay', 'upi', 'bank_transfer', 'card', 'cash', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_source as enum ('razorpay', 'manual', 'bank_import', 'sheet_import'); exception when duplicate_object then null; end $$;
do $$ begin create type public.class_kind as enum ('batch', 'one_on_one', 'trial'); exception when duplicate_object then null; end $$;
do $$ begin create type public.class_status as enum ('scheduled', 'completed', 'cancelled_by_nxd', 'cancelled_by_student'); exception when duplicate_object then null; end $$;
do $$ begin create type public.attendance_status as enum ('scheduled', 'attended', 'no_show', 'cancelled_by_nxd', 'cancelled_by_student'); exception when duplicate_object then null; end $$;
do $$ begin create type public.request_status as enum ('pending', 'approved', 'denied', 'withdrawn'); exception when duplicate_object then null; end $$;
do $$ begin create type public.lead_status as enum ('new', 'contacted', 'trial', 'won', 'lost'); exception when duplicate_object then null; end $$;
do $$ begin create type public.post_status as enum ('draft', 'scheduled', 'published', 'archived'); exception when duplicate_object then null; end $$;
do $$ begin create type public.product_kind as enum ('digital', 'physical'); exception when duplicate_object then null; end $$;
do $$ begin create type public.discount_kind as enum ('percent', 'flat'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_kind as enum ('image', 'video', 'external_video', 'file'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create schema if not exists private;

create or replace function private.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  email       extensions.citext,
  phone       text,
  timezone    text not null default 'Asia/Kolkata',
  role        public.user_role not null default 'client',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Role check used by every RLS policy. security definer so it can read
-- profiles without recursing through profiles' own policies.
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- Create a profile row whenever someone signs up.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end $$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- What is taught. Admin-editable (the PRD's "instruments become a list").
create table if not exists public.programs (
  id          smallint generated always as identity primary key,
  slug        text not null unique,
  name        text not null,
  category    public.program_category not null default 'music',
  instrument  text,                         -- guitar, keyboard, vocals, ukulele ...
  is_active   boolean not null default true,
  sort_order  int not null default 0
);

create table if not exists public.teachers (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles (id) on delete set null,
  name        text not null,
  bio         text,
  instruments text[] not null default '{}',
  photo_media_id uuid,
  intro_video_url text,
  is_public   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- A learner. One account (profile) can hold several students (parent + kids).
-- account_id is null for historical students who never had a login.
create table if not exists public.students (
  id                 uuid primary key default gen_random_uuid(),
  account_id         uuid references public.profiles (id) on delete set null,
  full_name          text not null,
  guardian_name      text,
  contact_email      extensions.citext,
  contact_phone      text,
  instagram          text,
  location           text,                -- free text as recorded (city / country)
  timezone           text not null default 'Asia/Kolkata',
  age_band           text,
  program_id         smallint references public.programs (id),
  level              text,
  goals              text,
  status             public.student_status not null default 'lead',
  first_contact_on   date,
  recheck_on         date,
  fee_per_class_inr  numeric(12,2),
  classes_per_month  numeric(5,1),
  monthly_fee_inr    numeric(12,2),
  consent_showcase   boolean not null default false,
  consent_recording  boolean not null default false,
  source             text not null default 'signup',  -- signup | sheet_import | bank_import | admin
  legacy_key         text unique,          -- stable key for re-runnable imports
  needs_review       boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists students_account_id_idx on public.students (account_id);
create index if not exists students_program_id_idx on public.students (program_id);
create index if not exists students_status_idx on public.students (status);

-- Private admin notes (payment promises, pauses, health remarks ...).
create table if not exists public.student_notes (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students (id) on delete cascade,
  noted_on    date,
  body        text not null,
  author_id   uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists student_notes_student_id_idx on public.student_notes (student_id);
create index if not exists student_notes_author_id_idx on public.student_notes (author_id);

-- Per-student per-month tracking (the month columns of the old client sheet,
-- and the PRD's monthly report). amount_inr null + note = "NA", "Rest", etc.
create table if not exists public.student_months (
  student_id        uuid not null references public.students (id) on delete cascade,
  month             date not null check (extract(day from month) = 1),
  amount_inr        numeric(12,2),
  lessons_scheduled smallint,
  lessons_attended  smallint,
  note              text,
  primary key (student_id, month)
);
create index if not exists student_months_month_idx on public.student_months (month);

create or replace function private.owns_student(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.students s
    where s.id = sid and s.account_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Plans, subscriptions, billing
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  id                 smallint generated always as identity primary key,
  slug               text not null unique,
  name               text not null,
  type               public.plan_type not null,
  sessions_per_month smallint not null default 0,
  reschedules_per_month smallint not null default 0,
  reschedule_notice_hours smallint not null default 24,
  list_price_inr     numeric(12,2),
  was_price_inr      numeric(12,2),
  beta_price_inr     numeric(12,2),
  beta_starts_at     timestamptz,
  beta_ends_at       timestamptz,
  is_active          boolean not null default false,  -- hidden until a price is set
  is_popular         boolean not null default false,
  sort_order         int not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.coupons (
  id               uuid primary key default gen_random_uuid(),
  code             extensions.citext unique,          -- null for an admin discount on one account
  account_id       uuid references public.profiles (id) on delete cascade,
  kind             public.discount_kind not null,
  value            numeric(12,2) not null check (value > 0),
  duration_months  smallint,               -- null = one-time
  max_uses         int,
  used_count       int not null default 0,
  expires_at       timestamptz,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);
create index if not exists coupons_account_id_idx on public.coupons (account_id);

create table if not exists public.subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  account_id               uuid not null references public.profiles (id) on delete cascade,
  student_id               uuid references public.students (id) on delete set null,
  plan_id                  smallint not null references public.plans (id),
  status                   public.subscription_status not null default 'active',
  locked_price_inr         numeric(12,2),
  coupon_id                uuid references public.coupons (id),
  razorpay_subscription_id text unique,
  current_period_start     timestamptz,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists subscriptions_account_id_idx on public.subscriptions (account_id);
create index if not exists subscriptions_student_id_idx on public.subscriptions (student_id);
create index if not exists subscriptions_plan_id_idx on public.subscriptions (plan_id);
create index if not exists subscriptions_coupon_id_idx on public.subscriptions (coupon_id);
create index if not exists subscriptions_status_idx on public.subscriptions (status);

create table if not exists public.invoices (
  id               uuid primary key default gen_random_uuid(),
  number           text unique,
  account_id       uuid references public.profiles (id) on delete set null,
  student_id       uuid references public.students (id) on delete set null,
  subscription_id  uuid references public.subscriptions (id) on delete set null,
  coupon_id        uuid references public.coupons (id),
  month            date,
  amount_inr       numeric(12,2) not null,
  discount_inr     numeric(12,2) not null default 0,
  tax_inr          numeric(12,2) not null default 0,
  status           public.invoice_status not null default 'open',
  due_on           date,
  created_at       timestamptz not null default now()
);
create index if not exists invoices_account_id_idx on public.invoices (account_id);
create index if not exists invoices_student_id_idx on public.invoices (student_id);
create index if not exists invoices_subscription_id_idx on public.invoices (subscription_id);
create index if not exists invoices_coupon_id_idx on public.invoices (coupon_id);
create index if not exists invoices_month_idx on public.invoices (month);
create index if not exists invoices_status_idx on public.invoices (status);

-- Money actually received. Historical rows come from the SBI statement
-- (source = bank_import) with the payer as written in the sheet.
create table if not exists public.payments (
  id                  uuid primary key default gen_random_uuid(),
  invoice_id          uuid references public.invoices (id) on delete set null,
  account_id          uuid references public.profiles (id) on delete set null,
  student_id          uuid references public.students (id) on delete set null,
  program_id          smallint references public.programs (id),
  paid_on             date not null,
  amount_inr          numeric(12,2) not null,
  status              public.payment_status not null default 'succeeded',
  method              public.payment_method not null default 'other',
  source              public.payment_source not null default 'manual',
  razorpay_payment_id text unique,
  razorpay_event_id   text unique,
  bank_account        text,
  bank_ref            text,
  payer_label         text,               -- name as tagged in the bank sheet
  description         text,
  import_key          text unique,        -- makes bank imports re-runnable
  needs_review        boolean not null default false,
  created_at          timestamptz not null default now()
);
create index if not exists payments_invoice_id_idx on public.payments (invoice_id);
create index if not exists payments_account_id_idx on public.payments (account_id);
create index if not exists payments_student_id_idx on public.payments (student_id);
create index if not exists payments_program_id_idx on public.payments (program_id);
create index if not exists payments_paid_on_idx on public.payments (paid_on);

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------
create table if not exists public.classes (
  id             uuid primary key default gen_random_uuid(),
  kind           public.class_kind not null,
  teacher_id     uuid references public.teachers (id) on delete set null,
  program_id     smallint references public.programs (id),
  title          text,
  starts_at      timestamptz not null,
  duration_min   smallint not null default 60,
  meet_url       text,
  gcal_event_id  text unique,
  status         public.class_status not null default 'scheduled',
  capacity       smallint,
  created_at     timestamptz not null default now()
);
create index if not exists classes_teacher_id_idx on public.classes (teacher_id);
create index if not exists classes_program_id_idx on public.classes (program_id);
create index if not exists classes_starts_at_idx on public.classes (starts_at);
-- No double-booking a teacher (cancelled slots can be re-used).
create unique index if not exists classes_teacher_slot_uniq on public.classes (teacher_id, starts_at)
  where status in ('scheduled', 'completed');

create table if not exists public.enrollments (
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  status      public.attendance_status not null default 'scheduled',
  created_at  timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index if not exists enrollments_student_id_idx on public.enrollments (student_id);

create table if not exists public.reschedule_requests (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references public.classes (id) on delete cascade,
  student_id      uuid not null references public.students (id) on delete cascade,
  requested_by    uuid references public.profiles (id) on delete set null,
  requested_slot  timestamptz not null,
  reason          text,
  status          public.request_status not null default 'pending',
  decided_by      uuid references public.profiles (id) on delete set null,
  decided_at      timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists reschedule_requests_class_id_idx on public.reschedule_requests (class_id);
create index if not exists reschedule_requests_student_id_idx on public.reschedule_requests (student_id);
create index if not exists reschedule_requests_requested_by_idx on public.reschedule_requests (requested_by);
create index if not exists reschedule_requests_decided_by_idx on public.reschedule_requests (decided_by);
create index if not exists reschedule_requests_status_idx on public.reschedule_requests (status);

-- ---------------------------------------------------------------------------
-- Curriculum, homework, progress
-- ---------------------------------------------------------------------------
create table if not exists public.courses (
  id          uuid primary key default gen_random_uuid(),
  program_id  smallint references public.programs (id),
  title       text not null,
  level       text,
  is_getting_started boolean not null default false,  -- free for everyone
  sort_order  int not null default 0,
  is_published boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists courses_program_id_idx on public.courses (program_id);

create table if not exists public.modules (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses (id) on delete cascade,
  title       text not null,
  sort_order  int not null default 0
);
create index if not exists modules_course_id_idx on public.modules (course_id);

create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.modules (id) on delete cascade,
  title       text not null,
  body        text,
  resources   jsonb not null default '[]',  -- [{kind, title, url}]
  sort_order  int not null default 0
);
create index if not exists lessons_module_id_idx on public.lessons (module_id);

create table if not exists public.lesson_logs (
  id              uuid primary key default gen_random_uuid(),
  class_id        uuid not null references public.classes (id) on delete cascade,
  lesson_id       uuid references public.lessons (id) on delete set null,
  covered_notes   text,
  author_id       uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists lesson_logs_class_id_idx on public.lesson_logs (class_id);
create index if not exists lesson_logs_lesson_id_idx on public.lesson_logs (lesson_id);
create index if not exists lesson_logs_author_id_idx on public.lesson_logs (author_id);

create table if not exists public.homework (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.students (id) on delete cascade,
  class_id      uuid references public.classes (id) on delete set null,
  lesson_id     uuid references public.lessons (id) on delete set null,
  title         text not null,
  details       text,
  due_at        timestamptz,
  completed_at  timestamptz,
  video_path    text,                     -- Storage path of practice upload
  rating        smallint check (rating between 1 and 5),
  feedback      text,
  created_at    timestamptz not null default now()
);
create index if not exists homework_student_id_idx on public.homework (student_id);
create index if not exists homework_class_id_idx on public.homework (class_id);
create index if not exists homework_lesson_id_idx on public.homework (lesson_id);

create table if not exists public.recordings (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  student_id  uuid not null references public.students (id) on delete cascade,
  drive_url   text not null,
  created_at  timestamptz not null default now()
);
create index if not exists recordings_class_id_idx on public.recordings (class_id);
create index if not exists recordings_student_id_idx on public.recordings (student_id);

-- Graded exams (Rockschool / RSL etc.).
create table if not exists public.exam_entries (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid references public.students (id) on delete set null,
  student_name        text not null,     -- as recorded, in case no match
  board               text not null default 'RSL',
  subject             text not null,      -- Guitar, Vocals ...
  grade               text not null,
  session_month       date,
  fee_inr             numeric(12,2),
  payment_ref         text,
  booked_on           date,
  submit_by           date,
  video_status        text,
  upload_status       text,
  result              text,
  score               numeric(5,1),
  certificate_received boolean,
  paid                boolean,
  import_key          text unique,
  created_at          timestamptz not null default now()
);
create index if not exists exam_entries_student_id_idx on public.exam_entries (student_id);

-- ---------------------------------------------------------------------------
-- Website, content, store, leads
-- ---------------------------------------------------------------------------
create table if not exists public.media (
  id            uuid primary key default gen_random_uuid(),
  kind          public.media_kind not null,
  storage_path  text,
  external_url  text,
  alt_text      text,
  caption       text,
  width         int,
  height        int,
  uploaded_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  check (storage_path is not null or external_url is not null)
);
create index if not exists media_uploaded_by_idx on public.media (uploaded_by);

do $$ begin
  alter table public.teachers
    add constraint teachers_photo_media_id_fkey foreign key (photo_media_id) references public.media (id) on delete set null;
exception when duplicate_object then null;
end $$;
create index if not exists teachers_photo_media_id_idx on public.teachers (photo_media_id);

create table if not exists public.content_slots (
  id          uuid primary key default gen_random_uuid(),
  slot_key    text not null,               -- hero, testimonial, showcase, ...
  media_id    uuid references public.media (id) on delete restrict,
  student_id  uuid references public.students (id) on delete set null,  -- for showcase consent
  data        jsonb not null default '{}',
  sort_order  int not null default 0,
  is_visible  boolean not null default true
);
create index if not exists content_slots_slot_key_idx on public.content_slots (slot_key, sort_order);
create index if not exists content_slots_media_id_idx on public.content_slots (media_id);
create index if not exists content_slots_student_id_idx on public.content_slots (student_id);

create table if not exists public.site_content (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists site_content_updated_by_idx on public.site_content (updated_by);

create table if not exists public.school_settings (
  key         text primary key,
  value       jsonb not null,
  is_public   boolean not null default false,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index if not exists school_settings_updated_by_idx on public.school_settings (updated_by);

create table if not exists public.posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  excerpt       text,
  body          text,
  category      text,
  cover_media_id uuid references public.media (id) on delete set null,
  status        public.post_status not null default 'draft',
  publish_at    timestamptz,
  seo_title     text,
  seo_description text,
  author_id     uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists posts_status_publish_at_idx on public.posts (status, publish_at);
create index if not exists posts_cover_media_id_idx on public.posts (cover_media_id);
create index if not exists posts_author_id_idx on public.posts (author_id);

create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  price_inr   numeric(12,2) not null,
  kind        public.product_kind not null default 'digital',
  file_path   text,
  media_id    uuid references public.media (id) on delete set null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists products_media_id_idx on public.products (media_id);

create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  account_id          uuid references public.profiles (id) on delete set null,
  product_id          uuid not null references public.products (id),
  amount_inr          numeric(12,2) not null,
  status              public.payment_status not null default 'pending',
  razorpay_payment_id text unique,
  created_at          timestamptz not null default now()
);
create index if not exists orders_account_id_idx on public.orders (account_id);
create index if not exists orders_product_id_idx on public.orders (product_id);

create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  name        text,
  phone       text,
  email       extensions.citext,
  instrument  text,
  message     text,
  source      text,                        -- contact_form, whatsapp, sheet_import ...
  status      public.lead_status not null default 'new',
  student_id  uuid references public.students (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists leads_status_idx on public.leads (status);
create index if not exists leads_student_id_idx on public.leads (student_id);

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  entity      text not null,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_actor_id_idx on public.audit_log (actor_id);
create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace trigger profiles_updated_at      before update on public.profiles      for each row execute function private.set_updated_at();
create or replace trigger students_updated_at      before update on public.students      for each row execute function private.set_updated_at();
create or replace trigger plans_updated_at         before update on public.plans         for each row execute function private.set_updated_at();
create or replace trigger subscriptions_updated_at before update on public.subscriptions for each row execute function private.set_updated_at();
create or replace trigger posts_updated_at         before update on public.posts         for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- Admins can do everything; everyone else gets only what is listed below.
-- Server routes and Edge Functions use the service role (bypasses RLS).
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','programs','teachers','students','student_notes','student_months',
    'plans','coupons','subscriptions','invoices','payments',
    'classes','enrollments','reschedule_requests',
    'courses','modules','lessons','lesson_logs','homework','recordings','exam_entries',
    'media','content_slots','site_content','school_settings','posts','products','orders',
    'leads','audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin full access" on public.%I', t);
    execute format(
      'create policy "admin full access" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
end $$;

-- audit_log is append-only even for admins.
drop policy if exists "admin full access" on public.audit_log;
drop policy if exists "admin read audit" on public.audit_log;
create policy "admin read audit" on public.audit_log for select to authenticated using ((select private.is_admin()));
drop policy if exists "admin insert audit" on public.audit_log;
create policy "admin insert audit" on public.audit_log for insert to authenticated with check ((select private.is_admin()));

-- Own profile (role cannot be changed by the user: see column grants below).
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (full_name, phone, timezone) on public.profiles to authenticated;

-- Public catalogue.
drop policy if exists "public read programs" on public.programs;
create policy "public read programs" on public.programs for select to anon, authenticated using (is_active);
drop policy if exists "public read teachers" on public.teachers;
create policy "public read teachers" on public.teachers for select to anon, authenticated using (is_public);
drop policy if exists "public read plans" on public.plans;
create policy "public read plans" on public.plans    for select to anon, authenticated using (is_active);
drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products for select to anon, authenticated using (is_active);
drop policy if exists "public read media" on public.media;
create policy "public read media" on public.media    for select to anon, authenticated using (true);
drop policy if exists "public read slots" on public.content_slots;
create policy "public read slots" on public.content_slots for select to anon, authenticated using (is_visible);
drop policy if exists "public read content" on public.site_content;
create policy "public read content" on public.site_content  for select to anon, authenticated using (true);
drop policy if exists "public read settings" on public.school_settings;
create policy "public read settings" on public.school_settings for select to anon, authenticated using (is_public);
drop policy if exists "public read posts" on public.posts;
create policy "public read posts" on public.posts for select to anon, authenticated
  using (status = 'published' and publish_at <= now());

-- Curriculum: getting-started is open to everyone; the rest to signed-in users
-- (paid-only gating is enforced in the app until entitlements are modelled).
drop policy if exists "read published courses" on public.courses;
create policy "read published courses" on public.courses for select to anon, authenticated
  using (is_published and (is_getting_started or (select auth.uid()) is not null));
drop policy if exists "read modules" on public.modules;
create policy "read modules" on public.modules for select to anon, authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and c.is_published
                 and (c.is_getting_started or (select auth.uid()) is not null)));
drop policy if exists "read lessons" on public.lessons;
create policy "read lessons" on public.lessons for select to anon, authenticated
  using (exists (select 1 from public.modules m join public.courses c on c.id = m.course_id
                 where m.id = module_id and c.is_published
                 and (c.is_getting_started or (select auth.uid()) is not null)));

-- Account owner: their students and everything hanging off them.
drop policy if exists "owner read students" on public.students;
create policy "owner read students" on public.students for select to authenticated using (account_id = (select auth.uid()));
drop policy if exists "owner add students" on public.students;
create policy "owner add students" on public.students for insert to authenticated with check (account_id = (select auth.uid()));
drop policy if exists "owner update students" on public.students;
create policy "owner update students" on public.students for update to authenticated
  using (account_id = (select auth.uid())) with check (account_id = (select auth.uid()));
revoke update on public.students from authenticated;
grant update (full_name, guardian_name, age_band, level, goals, timezone, consent_showcase, consent_recording, contact_phone)
  on public.students to authenticated;

drop policy if exists "owner read months" on public.student_months;
create policy "owner read months" on public.student_months for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner read subscriptions" on public.subscriptions;
create policy "owner read subscriptions" on public.subscriptions  for select to authenticated using (account_id = (select auth.uid()));
drop policy if exists "owner read invoices" on public.invoices;
create policy "owner read invoices" on public.invoices       for select to authenticated using (account_id = (select auth.uid()));
drop policy if exists "owner read payments" on public.payments;
create policy "owner read payments" on public.payments       for select to authenticated using (account_id = (select auth.uid()));
drop policy if exists "owner read orders" on public.orders;
create policy "owner read orders" on public.orders         for select to authenticated using (account_id = (select auth.uid()));
drop policy if exists "owner read enrollments" on public.enrollments;
create policy "owner read enrollments" on public.enrollments    for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner read homework" on public.homework;
create policy "owner read homework" on public.homework       for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner read recordings" on public.recordings;
create policy "owner read recordings" on public.recordings     for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner read exams" on public.exam_entries;
create policy "owner read exams" on public.exam_entries   for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner read requests" on public.reschedule_requests;
create policy "owner read requests" on public.reschedule_requests for select to authenticated using ((select private.owns_student(student_id)));
drop policy if exists "owner create requests" on public.reschedule_requests;
create policy "owner create requests" on public.reschedule_requests for insert to authenticated
  with check ((select private.owns_student(student_id)) and requested_by = (select auth.uid()) and status = 'pending');

-- Students see their own classes and what was covered. Batch classes on the
-- published schedule are visible to any signed-in user (free tier sees them locked).
drop policy if exists "read own or batch classes" on public.classes;
create policy "read own or batch classes" on public.classes for select to authenticated
  using (kind = 'batch' or exists (select 1 from public.enrollments e
         where e.class_id = classes.id and (select private.owns_student(e.student_id))));
drop policy if exists "read own lesson logs" on public.lesson_logs;
create policy "read own lesson logs" on public.lesson_logs for select to authenticated
  using (exists (select 1 from public.enrollments e
         where e.class_id = lesson_logs.class_id and (select private.owns_student(e.student_id))));

-- Leads and student notes: admin only (covered by the admin policy).
