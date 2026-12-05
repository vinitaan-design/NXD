-- Households: the billing unit. One family can have several students across
-- music and fitness, and one payment can cover more than one of them.
-- payment_allocations splits a payment between students/programs so income
-- per student and per program (music vs fitness) stays correct.

create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,                   -- e.g. "Vipin family"
  account_id  uuid unique references public.profiles (id) on delete set null,  -- the parent's login, once they sign up
  notes       text,
  legacy_key  text unique,
  created_at  timestamptz not null default now()
);

alter table public.students add column if not exists household_id uuid references public.households (id) on delete set null;
create index if not exists students_household_id_idx on public.students (household_id);

alter table public.payments add column if not exists household_id uuid references public.households (id) on delete set null;
create index if not exists payments_household_id_idx on public.payments (household_id);

create table if not exists public.payment_allocations (
  id            uuid primary key default gen_random_uuid(),
  payment_id    uuid not null references public.payments (id) on delete cascade,
  student_id    uuid not null references public.students (id) on delete cascade,
  program_id    smallint references public.programs (id),
  amount_inr    numeric(12,2) not null check (amount_inr >= 0),
  is_estimated  boolean not null default false,  -- true when the import guessed the split
  created_at    timestamptz not null default now(),
  unique nulls not distinct (payment_id, student_id, program_id)
);
create index if not exists payment_allocations_student_id_idx on public.payment_allocations (student_id);
create index if not exists payment_allocations_program_id_idx on public.payment_allocations (program_id);

-- Allocations must not add up to more than the payment.
create or replace function private.check_allocation_total() returns trigger
language plpgsql set search_path = '' as $$
declare total numeric; paid numeric;
begin
  select coalesce(sum(amount_inr), 0) into total from public.payment_allocations where payment_id = new.payment_id;
  select amount_inr into paid from public.payments where id = new.payment_id;
  if total > paid + 0.01 then
    raise exception 'allocations (%) exceed payment amount (%)', total, paid;
  end if;
  return new;
end $$;
drop trigger if exists payment_allocations_total on public.payment_allocations;
create constraint trigger payment_allocations_total
  after insert or update on public.payment_allocations
  deferrable initially deferred
  for each row execute function private.check_allocation_total();

-- A household's login can see the household, its students and its payments.
create or replace function private.owns_household(hid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.households h where h.id = hid and h.account_id = (select auth.uid()));
$$;

-- Owning a student now also means "the student is in my household".
create or replace function private.owns_student(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.students s
    left join public.households h on h.id = s.household_id
    where s.id = sid
      and (s.account_id = (select auth.uid()) or h.account_id = (select auth.uid()))
  );
$$;

alter table public.households enable row level security;
alter table public.payment_allocations enable row level security;
drop policy if exists "admin full access" on public.households;
create policy "admin full access" on public.households for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "admin full access" on public.payment_allocations;
create policy "admin full access" on public.payment_allocations for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "owner read household" on public.households;
create policy "owner read household" on public.households for select to authenticated
  using (account_id = (select auth.uid()));
drop policy if exists "owner read allocations" on public.payment_allocations;
create policy "owner read allocations" on public.payment_allocations for select to authenticated
  using ((select private.owns_student(student_id)));

drop policy if exists "owner read students" on public.students;
drop policy if exists "owner read students" on public.students;
create policy "owner read students" on public.students for select to authenticated
  using (account_id = (select auth.uid()) or (select private.owns_household(household_id)));
drop policy if exists "owner read payments" on public.payments;
drop policy if exists "owner read payments" on public.payments;
create policy "owner read payments" on public.payments for select to authenticated
  using (account_id = (select auth.uid()) or (select private.owns_household(household_id)));
