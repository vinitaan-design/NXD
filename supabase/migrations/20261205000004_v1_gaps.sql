-- NXD Music School: v1 gaps found when checking the schema against the PRD,
-- the prototype and the competitor analysis.
--   1. Batches: recurring group classes, members and a waitlist
--   2. Teacher availability for 1-on-1 booking and reschedules
--   3. Testimonials with rating and admin approval
--   4. Getting-started lesson progress per student
--   5. Store cart: order line items and a coupon per order
--   6. Free-trial funnel fields on leads
--   7. Multi-month packs on plans
--   8. Account deletion (30-day soft delete)
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Batches
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.batch_member_status as enum ('active', 'waitlisted', 'left');
exception when duplicate_object then null; end $$;

create table if not exists public.batches (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  program_id       smallint not null references public.programs (id),
  teacher_id       uuid references public.teachers (id) on delete set null,
  level            text,
  max_students     smallint not null default 6 check (max_students > 0),
  waitlist_enabled boolean not null default true,
  starts_on        date,
  ends_on          date,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index if not exists batches_program_id_idx on public.batches (program_id);
create index if not exists batches_teacher_id_idx on public.batches (teacher_id);

-- Weekly recurring slots. Times are wall-clock in the batch's timezone, so a
-- class stays at 6 pm IST across the year; classes rows hold the UTC instant.
create table if not exists public.batch_slots (
  id           uuid primary key default gen_random_uuid(),
  batch_id     uuid not null references public.batches (id) on delete cascade,
  weekday      smallint not null check (weekday between 0 and 6),   -- 0 = Sunday
  start_time   time not null,
  duration_min smallint not null default 60 check (duration_min > 0),
  timezone     text not null default 'Asia/Kolkata',
  unique (batch_id, weekday, start_time)
);

create table if not exists public.batch_members (
  batch_id          uuid not null references public.batches (id) on delete cascade,
  student_id        uuid not null references public.students (id) on delete cascade,
  status            public.batch_member_status not null default 'active',
  waitlist_position smallint,
  joined_on         date not null default current_date,
  left_on           date,
  created_at        timestamptz not null default now(),
  primary key (batch_id, student_id),
  check ((status = 'waitlisted') = (waitlist_position is not null))
);
create index if not exists batch_members_student_id_idx on public.batch_members (student_id);

alter table public.classes add column if not exists batch_id uuid references public.batches (id) on delete set null;
create index if not exists classes_batch_id_idx on public.classes (batch_id);

-- ---------------------------------------------------------------------------
-- 2. Teacher availability (weekly, wall-clock in the teacher's timezone)
-- ---------------------------------------------------------------------------
create table if not exists public.teacher_availability (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.teachers (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  timezone    text not null default 'Asia/Kolkata',
  valid_from  date,
  valid_to    date,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  check (end_time > start_time),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists teacher_availability_teacher_id_idx on public.teacher_availability (teacher_id);

-- ---------------------------------------------------------------------------
-- 3. Testimonials
-- ---------------------------------------------------------------------------
create table if not exists public.testimonials (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid references public.profiles (id) on delete set null,  -- null when added by admin
  student_id     uuid references public.students (id) on delete set null,
  program_id     smallint references public.programs (id),
  author_label   text not null,              -- "Priya M., parent of a guitar student"
  body           text not null check (length(body) between 1 and 2000),
  rating         smallint not null check (rating between 1 and 5),
  photo_media_id uuid references public.media (id) on delete set null,
  video_url      text,
  is_published   boolean not null default false,
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
create index if not exists testimonials_account_id_idx on public.testimonials (account_id);
create index if not exists testimonials_student_id_idx on public.testimonials (student_id);
create index if not exists testimonials_program_id_idx on public.testimonials (program_id);
create index if not exists testimonials_photo_media_id_idx on public.testimonials (photo_media_id);
create index if not exists testimonials_published_idx on public.testimonials (sort_order) where is_published;

-- ---------------------------------------------------------------------------
-- 4. Lesson progress
-- ---------------------------------------------------------------------------
create table if not exists public.lesson_progress (
  student_id   uuid not null references public.students (id) on delete cascade,
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (student_id, lesson_id)
);
create index if not exists lesson_progress_lesson_id_idx on public.lesson_progress (lesson_id);

-- ---------------------------------------------------------------------------
-- 5. Store cart
-- ---------------------------------------------------------------------------
alter table public.orders alter column product_id drop not null;   -- kept for old single-item orders
alter table public.orders add column if not exists subtotal_inr numeric(12,2);
alter table public.orders add column if not exists discount_inr numeric(12,2) not null default 0;
alter table public.orders add column if not exists coupon_id uuid references public.coupons (id) on delete set null;
create index if not exists orders_coupon_id_idx on public.orders (coupon_id);

create table if not exists public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  product_id     uuid not null references public.products (id),
  quantity       smallint not null default 1 check (quantity > 0),
  unit_price_inr numeric(12,2) not null check (unit_price_inr >= 0),
  unique (order_id, product_id)
);
create index if not exists order_items_product_id_idx on public.order_items (product_id);

-- ---------------------------------------------------------------------------
-- 6. Free-trial funnel on leads: new -> trial booked -> attended -> paid
-- ---------------------------------------------------------------------------
alter table public.leads add column if not exists program_id smallint references public.programs (id);
alter table public.leads add column if not exists age_band text;
alter table public.leads add column if not exists preferred_time text;
alter table public.leads add column if not exists trial_class_id uuid references public.classes (id) on delete set null;
alter table public.leads add column if not exists trial_booked_at timestamptz;
alter table public.leads add column if not exists trial_attended_at timestamptz;
alter table public.leads add column if not exists converted_at timestamptz;
alter table public.leads add column if not exists follow_up_on date;
create index if not exists leads_program_id_idx on public.leads (program_id);
create index if not exists leads_trial_class_id_idx on public.leads (trial_class_id);
create index if not exists leads_follow_up_on_idx on public.leads (follow_up_on) where follow_up_on is not null;

-- ---------------------------------------------------------------------------
-- 7. Multi-month packs: a plan billed every N months (3-month pack = 3)
-- ---------------------------------------------------------------------------
alter table public.plans add column if not exists billing_period_months smallint not null default 1;
do $$ begin
  alter table public.plans add constraint plans_billing_period_months_check
    check (billing_period_months between 1 and 24);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 8. Account deletion: the user requests it; a scheduled job sets deleted_at
--    and purges personal data after 30 days. Invoices are kept for tax.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists deletion_requested_at timestamptz;
alter table public.profiles add column if not exists deleted_at timestamptz;
create index if not exists profiles_deletion_requested_idx on public.profiles (deletion_requested_at)
  where deletion_requested_at is not null and deleted_at is null;
grant update (deletion_requested_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['batches','batch_slots','batch_members','teacher_availability',
                           'testimonials','lesson_progress','order_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "admin full access" on public.%I', t);
    execute format(
      'create policy "admin full access" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
end $$;

-- Batch timetable is public (homepage "next group class", plan pages).
drop policy if exists "public read batches" on public.batches;
create policy "public read batches" on public.batches for select to anon, authenticated using (is_active);
drop policy if exists "public read batch slots" on public.batch_slots;
create policy "public read batch slots" on public.batch_slots for select to anon, authenticated
  using (exists (select 1 from public.batches b where b.id = batch_id and b.is_active));
drop policy if exists "owner read batch members" on public.batch_members;
create policy "owner read batch members" on public.batch_members for select to authenticated
  using ((select private.owns_student(student_id)));

-- Signed-in users see open slots when booking or rescheduling.
drop policy if exists "read active availability" on public.teacher_availability;
create policy "read active availability" on public.teacher_availability for select to authenticated using (is_active);

-- Testimonials: published ones are public; a client can submit and read their own,
-- but only an admin can publish.
drop policy if exists "public read testimonials" on public.testimonials;
create policy "public read testimonials" on public.testimonials for select to anon, authenticated using (is_published);
drop policy if exists "owner read testimonials" on public.testimonials;
create policy "owner read testimonials" on public.testimonials for select to authenticated
  using (account_id = (select auth.uid()));
drop policy if exists "owner submit testimonial" on public.testimonials;
create policy "owner submit testimonial" on public.testimonials for insert to authenticated
  with check (account_id = (select auth.uid()) and not is_published
              and (student_id is null or (select private.owns_student(student_id))));

-- Lesson progress: the account marks its own students' lessons done or not done.
drop policy if exists "owner read progress" on public.lesson_progress;
create policy "owner read progress" on public.lesson_progress for select to authenticated
  using ((select private.owns_student(student_id)));
drop policy if exists "owner mark progress" on public.lesson_progress;
create policy "owner mark progress" on public.lesson_progress for insert to authenticated
  with check ((select private.owns_student(student_id)));
drop policy if exists "owner unmark progress" on public.lesson_progress;
create policy "owner unmark progress" on public.lesson_progress for delete to authenticated
  using ((select private.owns_student(student_id)));

-- Order lines follow their order. Orders are written server-side only.
drop policy if exists "owner read order items" on public.order_items;
create policy "owner read order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.account_id = (select auth.uid())));
