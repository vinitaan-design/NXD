-- Checks for 20261206000007_signup_instruments.sql. Example.com addresses only.
\set ON_ERROR_STOP 1
begin;

-- Several instruments: order kept, duplicates and unknown or inactive ones dropped.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000701', 'multi@example.com', now(),
        '{"full_name":"Multi Kid","programs":["vocals","music-theory","vocals","not-real","fitness"]}');
do $$
declare r record;
begin
  select s.program_id, s.interested_program_ids into r
    from public.students s join public.households h on h.id = s.household_id
   where h.account_id = '00000000-0000-0000-0000-000000000701';
  assert r.program_id = (select id from public.programs where slug = 'vocals'), 'first choice is the main instrument';
  assert r.interested_program_ids = array[(select id from public.programs where slug = 'vocals'),
                                          (select id from public.programs where slug = 'music-theory')]::smallint[],
    'all valid choices kept in order: ' || r.interested_program_ids::text;
end $$;

-- Older sign-ups that send a single "program" still work.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000702', 'single@example.com', now(), '{"program":"drums"}');
do $$
declare r record;
begin
  select s.program_id, s.interested_program_ids into r
    from public.students s join public.households h on h.id = s.household_id
   where h.account_id = '00000000-0000-0000-0000-000000000702';
  assert r.program_id = (select id from public.programs where slug = 'drums'), 'single program still sets the instrument';
  assert cardinality(r.interested_program_ids) = 1, 'single program is listed';
end $$;

-- No instrument at all (Google sign-in): no program, empty list.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000703', 'none@example.com', now(), '{"full_name":"No Pick"}');
do $$
declare r record;
begin
  select s.program_id, s.interested_program_ids into r
    from public.students s join public.households h on h.id = s.household_id
   where h.account_id = '00000000-0000-0000-0000-000000000703';
  assert r.program_id is null and r.interested_program_ids = '{}', 'no instrument chosen';
end $$;

-- A non-array "programs" value is ignored rather than failing sign-up.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000704', 'odd@example.com', now(), '{"programs":"guitar","program":"ukulele"}');
do $$ begin
  assert (select s.program_id from public.students s join public.households h on h.id = s.household_id
           where h.account_id = '00000000-0000-0000-0000-000000000704')
         = (select id from public.programs where slug = 'ukulele'), 'falls back to program';
end $$;

-- Families cannot change the list themselves (the portal guard blocks the column).
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000701', true);
do $$ begin
  update public.students set interested_program_ids = '{}'
   where household_id = (select id from public.households where account_id = '00000000-0000-0000-0000-000000000701');
  assert false, 'family must not edit interests';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
