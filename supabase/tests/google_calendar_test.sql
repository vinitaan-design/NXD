-- calendar_connection is admin-only; clients and anon see nothing.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'gc-admin@example.test', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'gc-client@example.test', null);

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
insert into public.calendar_connection (google_email, refresh_token_enc, connected_by)
values ('teacher@example.test', 'v1.aa.bb.cc', '00000000-0000-0000-0000-0000000000c1');
do $$ begin
  if (select count(*) from public.calendar_connection) <> 1 then raise exception 'admin should see the connection'; end if;
  begin
    insert into public.calendar_connection (id, google_email, refresh_token_enc) values (2, 'x@example.test', 'v1.a.b.c');
    raise exception 'second row should fail';
  exception when check_violation then null;
  end;
  begin
    update public.calendar_connection set refresh_token_enc = 'plain-token';
    raise exception 'unencrypted token should fail';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
do $$ begin
  if (select count(*) from public.calendar_connection) <> 0 then raise exception 'client must not see the connection'; end if;
end $$;
update public.calendar_connection set google_email = 'hijack@example.test';
delete from public.calendar_connection;

reset role;
do $$ begin
  if (select google_email from public.calendar_connection) <> 'teacher@example.test' then raise exception 'client changed the connection'; end if;
end $$;

set local role anon;
do $$ begin
  perform 1 from public.calendar_connection;
  raise exception 'anon should have no access';
exception when insufficient_privilege then null;
end $$;
reset role;
rollback;
