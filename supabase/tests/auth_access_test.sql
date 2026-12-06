-- Checks for 20261206000001_auth_access.sql. Runs against a plain Postgres
-- with supabase/tests/00_stubs.sql and every migration applied (see CI).
-- Uses example.com addresses only. Fails on the first broken expectation.
\set ON_ERROR_STOP 1
begin;

insert into public.households (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Family A'),
  ('00000000-0000-0000-0000-0000000000a2', 'Family B'),
  ('00000000-0000-0000-0000-0000000000a3', 'Family C');
insert into public.students (full_name, contact_email, household_id, status, source) values
  ('Kid A',  'parent.a@example.com', '00000000-0000-0000-0000-0000000000a1', 'active',   'sheet_import'),
  ('Kid A2', 'parent.a@example.com', '00000000-0000-0000-0000-0000000000a1', 'inactive', 'sheet_import'),
  ('Kid B',  'shared@example.com',   '00000000-0000-0000-0000-0000000000a2', 'active',   'sheet_import'),
  ('Kid C',  'shared@example.com',   '00000000-0000-0000-0000-0000000000a3', 'active',   'sheet_import');
insert into public.admin_allowlist (email) values ('Owner@Example.com');

-- Email sign-up links the imported family only after the email is verified (case-insensitive).
insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000001', 'PARENT.A@example.com', '{"full_name":"Parent A"}');
do $$ begin
  assert not exists (select 1 from public.households where account_id = '00000000-0000-0000-0000-000000000001'),
    'unverified sign-up must not link';
end $$;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select account_id from public.households where id = '00000000-0000-0000-0000-0000000000a1')
         = '00000000-0000-0000-0000-000000000001', 'verified sign-up links the family';
  assert (select count(*) from public.households where account_id = '00000000-0000-0000-0000-000000000001') = 1,
    'no extra family is created';
end $$;

-- Google sign-in (verified on insert) for a new person starts a family with a lead student.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000002', 'new@example.com', now(),
        '{"full_name":"New Person","program":"vocals","phone":"+91 98<b>"}');
do $$
declare r record;
begin
  select s.full_name, s.status, s.contact_phone, pr.slug into r
    from public.households h join public.students s on s.household_id = h.id
    left join public.programs pr on pr.id = s.program_id
   where h.account_id = '00000000-0000-0000-0000-000000000002';
  assert r.full_name = 'New Person' and r.status = 'lead' and r.slug = 'vocals', 'new family + lead student';
  assert r.contact_phone = '+91 98', 'phone is sanitised';
end $$;

-- The same email on two families is left for an admin.
insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-0000-0000-000000000003', 'shared@example.com', now());
do $$ begin
  assert not exists (select 1 from public.households where account_id = '00000000-0000-0000-0000-000000000003'),
    'ambiguous email must not link or create a family';
  assert (select count(*) from public.students where contact_email = 'shared@example.com' and needs_review) = 2,
    'ambiguous students flagged';
end $$;

-- Allowlisted email becomes admin; adding/removing later promotes/demotes.
insert into auth.users (id, email, email_confirmed_at)
values ('00000000-0000-0000-0000-000000000004', 'owner@example.com', now());
insert into public.admin_allowlist (email) values ('new@example.com');
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-000000000004') = 'admin', 'allowlisted admin';
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-000000000002') = 'admin', 'promoted';
end $$;
delete from public.admin_allowlist where email = 'new@example.com';
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-000000000002') = 'client', 'demoted';
end $$;

-- What each user can see.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
do $$ declare a record; begin
  select * into a from public.my_access();
  assert a.role = 'client' and a.tier = 'paid' and a.student_count = 2, 'imported active family is paid';
  assert (select count(*) from public.students) = 2, 'family sees only its students';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
do $$ declare a record; begin
  select * into a from public.my_access();
  assert a.tier = 'free' and a.student_count = 1, 'new sign-up is free';
  assert (select count(*) from public.admin_allowlist) = 0, 'clients cannot read the allowlist';
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    assert false, 'clients must not change their role';
  exception when insufficient_privilege then null;
  end;
  begin
    perform private.link_account(auth.uid(), 'parent.a@example.com', '{}');
    assert false, 'clients must not call link_account';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
do $$ declare a record; begin
  select * into a from public.my_access();
  assert a.role = 'admin', 'admin role';
  assert (select count(*) from public.students) = 5, 'admin sees every student';
  delete from public.admin_allowlist where email = 'owner@example.com';
  assert (select count(*) from public.admin_allowlist) = 1, 'admins cannot remove themselves';
end $$;
reset role;

set local role anon;
do $$ begin
  begin
    perform public.my_access();
    assert false, 'visitors must not call my_access';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;

