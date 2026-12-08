-- Checks for 20261209000013_site_media.sql: only admins reorder, stale or
-- foreign lists are refused, the bucket is public and admin-only for writes.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad13', 'sm-admin@example.com', now());
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c113', 'sm-family@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad13';

delete from public.content_slots;
insert into public.content_slots (id, slot_key, data, sort_order) values
  ('00000000-0000-0000-0000-000000013a01', 'showcase', '{"title":"A"}', 1),
  ('00000000-0000-0000-0000-000000013a02', 'showcase', '{"title":"B"}', 2),
  ('00000000-0000-0000-0000-000000013a03', 'instagram', '{"url":"https://www.instagram.com/p/abc/"}', 1);

do $$ begin
  assert (select public from storage.buckets where id = 'site-media'), 'site-media is public';
  assert (select file_size_limit from storage.buckets where id = 'site-media') = 5242880, '5 MB limit';
end $$;

-- Families can't reorder or upload.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c113', true);
do $$ begin
  perform public.admin_set_order('showcase', array['00000000-0000-0000-0000-000000013a02', '00000000-0000-0000-0000-000000013a01']::uuid[]);
  assert false, 'family reordered';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('site-media', 'team/x.jpg');
  assert false, 'family uploaded';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
end $$;

-- Admin reorders the showcase.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad13', true);
select public.admin_set_order('showcase', array['00000000-0000-0000-0000-000000013a02', '00000000-0000-0000-0000-000000013a01']::uuid[]);
insert into storage.objects (bucket_id, name) values ('site-media', 'team/admin.jpg');
do $$ begin
  assert (select array_agg(id order by sort_order) from public.content_slots where slot_key = 'showcase')
         = array['00000000-0000-0000-0000-000000013a02', '00000000-0000-0000-0000-000000013a01']::uuid[], 'reordered';
  assert exists (select 1 from public.audit_log where entity = 'content_slots'), 'audited';
end $$;

-- A list missing an item, or mixing in another list's item, is refused.
do $$ begin
  perform public.admin_set_order('showcase', array['00000000-0000-0000-0000-000000013a01']::uuid[]);
  assert false, 'partial list saved';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
  assert sqlerrm = 'stale_list', sqlerrm;
end $$;
do $$ begin
  perform public.admin_set_order('showcase', array['00000000-0000-0000-0000-000000013a01', '00000000-0000-0000-0000-000000013a03']::uuid[]);
  assert false, 'mixed list saved';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
end $$;
do $$ begin
  perform public.admin_set_order('students', array['00000000-0000-0000-0000-000000013a01']::uuid[]);
  assert false, 'bad kind';
exception when others then
  if sqlstate = 'P0001' and sqlerrm like 'assert%' then raise; end if;
  assert sqlerrm = 'bad_kind', sqlerrm;
end $$;
do $$ begin
  assert (select array_agg(id order by sort_order) from public.content_slots where slot_key = 'showcase')
         = array['00000000-0000-0000-0000-000000013a02', '00000000-0000-0000-0000-000000013a01']::uuid[], 'order unchanged after refusals';
end $$;

rollback;
