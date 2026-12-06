-- Checks for 20261206000005_sheet_music.sql: codes per instrument, duplicate,
-- assignment-only access for families, and storage file access. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad51', 'sm-admin@example.com', now());
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c051', 'sm-parent@example.com'),
  ('00000000-0000-0000-0000-00000000c052', 'sm-other@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad51';
insert into public.households (id, name, account_id) values
  ('00000000-0000-0000-0000-0000000005f1', 'SM family', '00000000-0000-0000-0000-00000000c051'),
  ('00000000-0000-0000-0000-0000000005f2', 'SM other', '00000000-0000-0000-0000-00000000c052');
insert into public.students (id, full_name, household_id, status) values
  ('00000000-0000-0000-0000-0000000005b1', 'SM Kid', '00000000-0000-0000-0000-0000000005f1', 'active'),
  ('00000000-0000-0000-0000-0000000005b2', 'SM Other Kid', '00000000-0000-0000-0000-0000000005f2', 'active');

-- Start from an empty library (the getting-started lessons are seeded by a later migration).
delete from public.sheet_music;
delete from private.sheet_music_counters;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad51', true);
insert into public.sheet_music (id, title, instrument, difficulty, pdf_path, backing_audio_path, demo_video_url) values
  ('00000000-0000-0000-0000-000000000a01', 'Piece A', 'guitar', 'beginner', 'pieces/a/sheet.pdf', 'pieces/a/track.mp3', 'https://youtu.be/abc'),
  ('00000000-0000-0000-0000-000000000a02', 'Piece B', 'guitar', 'advanced', 'pieces/b/sheet.pdf', null, null),
  ('00000000-0000-0000-0000-000000000a03', 'Piece C', 'vocals', 'intermediate', 'pieces/c/sheet.pdf', null, null);
do $$ begin
  assert (select code from public.sheet_music where id = '00000000-0000-0000-0000-000000000a01') = 'GTR-0001';
  assert (select code from public.sheet_music where id = '00000000-0000-0000-0000-000000000a02') = 'GTR-0002';
  assert (select code from public.sheet_music where id = '00000000-0000-0000-0000-000000000a03') = 'VOC-0001';
end $$;

-- Codes can't be changed or chosen.
update public.sheet_music set code = 'HACK-1', title = 'Piece A2' where id = '00000000-0000-0000-0000-000000000a01';
do $$ begin
  assert (select code from public.sheet_music where id = '00000000-0000-0000-0000-000000000a01') = 'GTR-0001', 'code changed';
end $$;

-- Bad values are refused.
do $$ begin
  insert into public.sheet_music (title, instrument, difficulty, pdf_path) values ('X', 'drums', 'beginner', 'pieces/x.pdf');
  raise exception 'drums should fail';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.sheet_music (title, instrument, difficulty, pdf_path, demo_video_url) values ('X', 'guitar', 'beginner', 'pieces/x.pdf', 'https://evil.example/v');
  raise exception 'non-YouTube video should fail';
exception when check_violation then null;
end $$;

-- Duplicate: new code, same fields and files, remembers its source.
do $$
declare v uuid := public.admin_duplicate_sheet_music('00000000-0000-0000-0000-000000000a01');
declare r record;
begin
  select * into r from public.sheet_music where id = v;
  assert r.code = 'GTR-0003', r.code;
  assert r.title = 'Piece A2 (copy)';
  assert r.pdf_path = 'pieces/a/sheet.pdf' and r.backing_audio_path = 'pieces/a/track.mp3';
  assert r.duplicated_from = '00000000-0000-0000-0000-000000000a01';
end $$;

insert into public.sheet_music_assignments (sheet_music_id, student_id, assigned_by)
values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-00000000ad51');
do $$ begin
  insert into public.sheet_music_assignments (sheet_music_id, student_id) values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-0000000005b1');
  raise exception 'double assignment should fail';
exception when unique_violation then null;
end $$;
do $$ begin
  assert (select count(*) from public.audit_log where entity in ('sheet_music', 'sheet_music_assignments')) >= 5, 'admin writes are audited';
end $$;

reset role;
insert into storage.objects (bucket_id, name) values
  ('sheet-music', 'pieces/a/sheet.pdf'), ('sheet-music', 'pieces/a/track.mp3'), ('sheet-music', 'pieces/b/sheet.pdf');

-- The family sees only the piece given to their child, and only its files.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c051', true);
do $$ begin
  assert (select count(*) from public.sheet_music) = 1, 'family should see 1 piece';
  assert (select code from public.sheet_music) = 'GTR-0001';
  assert (select count(*) from public.sheet_music_assignments) = 1;
  assert (select count(*) from storage.objects where bucket_id = 'sheet-music') = 2, 'family should read 2 files';
  begin
    perform public.admin_duplicate_sheet_music('00000000-0000-0000-0000-000000000a01');
    raise exception 'expected forbidden';
  exception when others then assert sqlerrm = 'forbidden', sqlerrm;
  end;
end $$;
do $$ begin
  insert into public.sheet_music_assignments (sheet_music_id, student_id) values ('00000000-0000-0000-0000-000000000a02', '00000000-0000-0000-0000-0000000005b1');
  raise exception 'parent assign should fail';
exception when insufficient_privilege then null;
end $$;
update public.sheet_music set title = 'Changed by parent';
delete from storage.objects where bucket_id = 'sheet-music';

-- Another family sees nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c052', true);
do $$ begin
  assert (select count(*) from public.sheet_music) = 0, 'other family sees no pieces';
  assert (select count(*) from storage.objects where bucket_id = 'sheet-music') = 0, 'other family reads no files';
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.sheet_music_assignments) = 1, 'parent must not assign';
  assert not exists (select 1 from public.sheet_music where title = 'Changed by parent'), 'parent must not edit';
  assert (select count(*) from storage.objects where bucket_id = 'sheet-music') = 3, 'parent must not delete files';
end $$;
rollback;
