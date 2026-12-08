-- NXD Music School: where a lesson's text comes from in Google Docs.
--   sheet_music_sources: one Google Doc per lesson (admin only; families never
--   see it). Admins import or re-import the Doc's text into sheet_music.body
--   from the lesson page, or import every waiting lesson at once.
-- Builds on 20261206000009_lessons_library.sql. Idempotent: safe to run more than once.

create table if not exists public.sheet_music_sources (
  sheet_music_id   uuid primary key references public.sheet_music (id) on delete cascade,
  google_doc_id    text not null check (google_doc_id ~ '^[A-Za-z0-9_-]{20,200}$'),
  last_imported_at timestamptz,
  updated_by       uuid references public.profiles (id) on delete set null,
  updated_at       timestamptz not null default now()
);
create index if not exists sheet_music_sources_updated_by_idx on public.sheet_music_sources (updated_by);

alter table public.sheet_music_sources enable row level security;
revoke all on public.sheet_music_sources from anon;
drop policy if exists "admin full access" on public.sheet_music_sources;
create policy "admin full access" on public.sheet_music_sources for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

drop trigger if exists audit_row on public.sheet_music_sources;
create trigger audit_row after insert or update or delete on public.sheet_music_sources
  for each row execute function private.audit_row();
