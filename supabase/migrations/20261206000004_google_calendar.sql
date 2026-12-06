-- Google Calendar link for the class calendar (Nikhil's own Gmail calendar,
-- which also holds personal events). One row: the connected account, the
-- calendar to use and its OAuth refresh token. The token is encrypted by the
-- app server (AES-256-GCM, key in GOOGLE_TOKEN_KEY) before it is stored, so
-- the database only ever holds ciphertext. Admins only.

create table if not exists public.calendar_connection (
  id                smallint primary key default 1 check (id = 1),
  google_email      text not null,
  calendar_id       text not null default 'primary',
  -- Whose classes go on this calendar: this teacher's, plus classes with no
  -- teacher set (imported history and most 1-on-1s are Nikhil's).
  teacher_id        uuid references public.teachers (id) on delete set null,
  refresh_token_enc text not null check (refresh_token_enc like 'v1.%'),
  connected_by      uuid references public.profiles (id) on delete set null,
  connected_at      timestamptz not null default now(),
  last_synced_at    timestamptz
);
create index if not exists calendar_connection_connected_by_idx on public.calendar_connection (connected_by);
create index if not exists calendar_connection_teacher_id_idx on public.calendar_connection (teacher_id);

alter table public.calendar_connection enable row level security;
revoke all on public.calendar_connection from anon;

drop policy if exists "admin select calendar connection" on public.calendar_connection;
create policy "admin select calendar connection" on public.calendar_connection
  for select to authenticated using ((select private.is_admin()));
drop policy if exists "admin insert calendar connection" on public.calendar_connection;
create policy "admin insert calendar connection" on public.calendar_connection
  for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "admin update calendar connection" on public.calendar_connection;
create policy "admin update calendar connection" on public.calendar_connection
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "admin delete calendar connection" on public.calendar_connection;
create policy "admin delete calendar connection" on public.calendar_connection
  for delete to authenticated using ((select private.is_admin()));


-- What the calendar event last looked like when the app wrote or read it.
-- Comparing the class, this snapshot and the live event tells which side
-- changed: the app (push the change) or Google Calendar (ask an admin).
alter table public.classes add column if not exists gcal_synced_starts_at timestamptz;
alter table public.classes add column if not exists gcal_synced_duration smallint;
