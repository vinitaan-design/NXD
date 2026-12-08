-- Website content tools (Phase 6, part 1).
--   1. Public `site-media` storage bucket for website photos (team photos,
--      blog covers): images only, 5 MB each. Admins upload; anyone can view
--      a photo by its public URL, but nobody can list the bucket.
--   2. admin_set_order(): saves the order of teachers or website items in one
--      statement, so a half-saved reorder can't happen.
--   3. Audit trail for website edits (teachers, items, text, photos, posts).
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Storage bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets serve files by URL without a select policy, so only admins
-- get policies here (upload, replace, delete, list).
drop policy if exists "site media admin all" on storage.objects;
create policy "site media admin all" on storage.objects for all to authenticated
  using (bucket_id = 'site-media' and (select private.is_admin()))
  with check (bucket_id = 'site-media' and (select private.is_admin()));

-- Media rows keep "bucket/path"; look up which rows use a photo.
create index if not exists media_kind_created_idx on public.media (kind, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Ordering
-- ---------------------------------------------------------------------------
-- p_kind: 'teachers' or a content_slots slot_key ('showcase', 'instagram').
-- p_ids: every id of that list, in the new order. Ids not in the list are
-- refused so a stale page can't drop items from the order.
create or replace function public.admin_set_order(p_kind text, p_ids uuid[])
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int;
  v_total int;
begin
  if not (select private.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 200 then
    raise exception 'bad_list' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ids) x) <> cardinality(p_ids) then
    raise exception 'bad_list' using errcode = '22023';
  end if;

  if p_kind = 'teachers' then
    select count(*) into v_total from public.teachers;
    update public.teachers t set sort_order = o.pos
      from unnest(p_ids) with ordinality as o(id, pos)
     where t.id = o.id and t.sort_order is distinct from o.pos;
    select count(*) into v_count from public.teachers where id = any(p_ids);
  elsif p_kind in ('showcase', 'instagram') then
    select count(*) into v_total from public.content_slots where slot_key = p_kind;
    update public.content_slots s set sort_order = o.pos
      from unnest(p_ids) with ordinality as o(id, pos)
     where s.id = o.id and s.slot_key = p_kind and s.sort_order is distinct from o.pos;
    select count(*) into v_count from public.content_slots where id = any(p_ids) and slot_key = p_kind;
  else
    raise exception 'bad_kind' using errcode = '22023';
  end if;

  if v_count <> cardinality(p_ids) or v_total <> cardinality(p_ids) then
    raise exception 'stale_list' using errcode = '40001';
  end if;
  return v_count;
end $$;

revoke all on function public.admin_set_order(text, uuid[]) from public, anon;
grant execute on function public.admin_set_order(text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Audit website edits (same trigger as the admin core tables)
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['teachers', 'content_slots', 'site_content', 'media', 'posts'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
  end loop;
end $$;
