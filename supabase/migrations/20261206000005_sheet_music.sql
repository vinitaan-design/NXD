-- Sheet music library: pieces Nikhil uploads once (PDF, optional YouTube
-- demo and backing videos, optional backing-track audio) and assigns to any
-- student. Each piece gets a permanent code per instrument (GTR-0001).
-- Files live in the private "sheet-music" bucket; students can only read the
-- files of pieces assigned to them.

-- ---------------------------------------------------------------------------
-- 1. Pieces
-- ---------------------------------------------------------------------------
create table if not exists public.sheet_music (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique default '',  -- set by trigger
  title              text not null check (char_length(btrim(title)) between 1 and 200),
  composer           text check (composer is null or char_length(composer) <= 200),
  instrument         text not null check (instrument in ('guitar', 'keyboard', 'ukulele', 'vocals')),
  difficulty         text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  description        text not null default '' check (char_length(description) <= 2000),
  pdf_path           text not null check (pdf_path like 'pieces/%'),
  demo_video_url     text check (demo_video_url is null or demo_video_url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/'),
  backing_video_url  text check (backing_video_url is null or backing_video_url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/'),
  backing_audio_path text check (backing_audio_path is null or backing_audio_path like 'pieces/%'),
  duplicated_from    uuid references public.sheet_music (id) on delete set null,
  archived_at        timestamptz,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists sheet_music_instrument_difficulty_idx on public.sheet_music (instrument, difficulty) where archived_at is null;
create index if not exists sheet_music_duplicated_from_idx on public.sheet_music (duplicated_from);
create index if not exists sheet_music_created_by_idx on public.sheet_music (created_by);
create index if not exists sheet_music_pdf_path_idx on public.sheet_music (pdf_path);
create index if not exists sheet_music_backing_audio_path_idx on public.sheet_music (backing_audio_path) where backing_audio_path is not null;

-- Permanent codes: one counter per instrument, never reused.
create table if not exists private.sheet_music_counters (
  instrument text primary key,
  last_value integer not null default 0
);

create or replace function private.sheet_music_code() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_next integer;
begin
  if tg_op = 'UPDATE' then
    new.code := old.code;  -- a piece's code never changes
    return new;
  end if;
  insert into private.sheet_music_counters as c (instrument, last_value) values (new.instrument, 1)
  on conflict (instrument) do update set last_value = c.last_value + 1
  returning last_value into v_next;
  new.code := case new.instrument
                when 'guitar' then 'GTR' when 'keyboard' then 'KEY'
                when 'ukulele' then 'UKE' else 'VOC' end
              || '-' || lpad(v_next::text, 4, '0');
  return new;
end $$;

drop trigger if exists sheet_music_code on public.sheet_music;
create trigger sheet_music_code before insert or update on public.sheet_music
  for each row execute function private.sheet_music_code();
drop trigger if exists sheet_music_updated_at on public.sheet_music;
create trigger sheet_music_updated_at before update on public.sheet_music
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Assignments (any piece to any student, once each)
-- ---------------------------------------------------------------------------
create table if not exists public.sheet_music_assignments (
  id             uuid primary key default gen_random_uuid(),
  sheet_music_id uuid not null references public.sheet_music (id) on delete cascade,
  student_id     uuid not null references public.students (id) on delete cascade,
  note           text check (note is null or char_length(note) <= 500),
  assigned_by    uuid references public.profiles (id) on delete set null,
  assigned_at    timestamptz not null default now(),
  unique (sheet_music_id, student_id)
);
create index if not exists sheet_music_assignments_student_id_idx on public.sheet_music_assignments (student_id);
create index if not exists sheet_music_assignments_assigned_by_idx on public.sheet_music_assignments (assigned_by);

-- True when the caller's family has been given this piece.
create or replace function private.can_read_sheet_music(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sheet_music_assignments a
    where a.sheet_music_id = p_id and private.owns_student(a.student_id)
  );
$$;

-- True when a stored file belongs to a piece the caller's family has been given.
create or replace function private.can_read_sheet_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sheet_music s
    join public.sheet_music_assignments a on a.sheet_music_id = s.id
    where (s.pdf_path = p_path or s.backing_audio_path = p_path)
      and private.owns_student(a.student_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Access rules
-- ---------------------------------------------------------------------------
alter table public.sheet_music enable row level security;
alter table public.sheet_music_assignments enable row level security;
revoke all on public.sheet_music, public.sheet_music_assignments from anon;

drop policy if exists "admin full access" on public.sheet_music;
create policy "admin full access" on public.sheet_music for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "assigned students read" on public.sheet_music;
create policy "assigned students read" on public.sheet_music for select to authenticated
  using ((select private.can_read_sheet_music(id)));

drop policy if exists "admin full access" on public.sheet_music_assignments;
create policy "admin full access" on public.sheet_music_assignments for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "owner read" on public.sheet_music_assignments;
create policy "owner read" on public.sheet_music_assignments for select to authenticated
  using ((select private.owns_student(student_id)));

-- ---------------------------------------------------------------------------
-- 4. One-click duplicate: copies every field (files are shared, not copied)
--    into a new piece with its own code.
-- ---------------------------------------------------------------------------
create or replace function public.admin_duplicate_sheet_music(p_id uuid)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_new uuid;
begin
  perform private.require_admin();
  insert into public.sheet_music
    (title, composer, instrument, difficulty, description, pdf_path,
     demo_video_url, backing_video_url, backing_audio_path, duplicated_from, created_by)
  select left(s.title || ' (copy)', 200), s.composer, s.instrument, s.difficulty, s.description, s.pdf_path,
         s.demo_video_url, s.backing_video_url, s.backing_audio_path, s.id, (select auth.uid())
    from public.sheet_music s
   where s.id = p_id
  returning id into v_new;
  if v_new is null then raise exception 'not_found'; end if;
  return v_new;
end $$;
revoke all on function public.admin_duplicate_sheet_music(uuid) from public, anon;
grant execute on function public.admin_duplicate_sheet_music(uuid) to authenticated;

-- Audit every admin change.
drop trigger if exists audit_row on public.sheet_music;
create trigger audit_row after insert or update or delete on public.sheet_music
  for each row execute function private.audit_row();
drop trigger if exists audit_row on public.sheet_music_assignments;
create trigger audit_row after insert or update or delete on public.sheet_music_assignments
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- 5. File storage: private bucket, 20 MB per file, PDF and audio only.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sheet-music', 'sheet-music', false, 20971520,
        array['application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "sheet music admin all" on storage.objects;
create policy "sheet music admin all" on storage.objects for all to authenticated
  using (bucket_id = 'sheet-music' and (select private.is_admin()))
  with check (bucket_id = 'sheet-music' and (select private.is_admin()));
drop policy if exists "sheet music assigned read" on storage.objects;
create policy "sheet music assigned read" on storage.objects for select to authenticated
  using (bucket_id = 'sheet-music' and (select private.can_read_sheet_file(name)));
