-- sheet_music_sources is admin-only: families and anon can't see which Doc a lesson came from.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1', 'ds-admin@example.test', now()),
  ('00000000-0000-0000-0000-0000000000d2', 'ds-family@example.test', now());
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.sheet_music (id, title, instrument, body)
values ('00000000-0000-0000-0000-0000000000d9', 'Doc source song', 'any', 'Text');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
insert into public.sheet_music_sources (sheet_music_id, google_doc_id, updated_by)
values ('00000000-0000-0000-0000-0000000000d9', 'abcdefghijklmnopqrstuvwxyz_-0123', '00000000-0000-0000-0000-0000000000d1');
do $$ begin
  if (select count(*) from public.sheet_music_sources) <> 1 then raise exception 'admin should see the source'; end if;
  begin
    update public.sheet_music_sources set google_doc_id = 'https://evil.example/x';
    raise exception 'a URL must not be stored as a doc id';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d2', true);
do $$ begin
  if (select count(*) from public.sheet_music_sources) <> 0 then raise exception 'family must not see sources'; end if;
end $$;
update public.sheet_music_sources set google_doc_id = 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzz';
delete from public.sheet_music_sources;

reset role;
do $$ begin
  if (select google_doc_id from public.sheet_music_sources) <> 'abcdefghijklmnopqrstuvwxyz_-0123' then raise exception 'family changed a source'; end if;
end $$;

set local role anon;
do $$ begin
  begin
    perform 1 from public.sheet_music_sources;
    raise exception 'anon must not read sources';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

delete from public.sheet_music where id = '00000000-0000-0000-0000-0000000000d9';
do $$ begin
  if exists (select 1 from public.sheet_music_sources) then raise exception 'source should go with its lesson'; end if;
end $$;
rollback;
