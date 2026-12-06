-- NXD Music School: sign-in, roles and account linking (Phase 1).
--   1. admin_allowlist: only emails an admin approves become admins
--   2. private.link_account(): on a verified sign-up, connect the login to the
--      imported family whose student contact email matches, or start a new
--      family with one lead student
--   3. Trigger on auth.users that runs (2) once the email is verified
--      (immediately for Google sign-in, after the confirmation link for email)
--   4. public.my_access(): the caller's role, free/paid tier and student count
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Admin allowlist
-- ---------------------------------------------------------------------------
create table if not exists public.admin_allowlist (
  email       extensions.citext primary key check (position('@' in email::text) > 1),
  note        text check (note is null or char_length(note) <= 200),
  added_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists admin_allowlist_added_by_idx on public.admin_allowlist (added_by);
-- citext operators are not on the functions' empty search_path, so every
-- email comparison below uses lower(text) explicitly, backed by these indexes.
create index if not exists admin_allowlist_email_lower_idx on public.admin_allowlist (lower(email::text));
create index if not exists profiles_email_lower_idx on public.profiles (lower(email::text));
create index if not exists students_contact_email_lower_idx on public.students (lower(contact_email::text))
  where contact_email is not null;

alter table public.admin_allowlist enable row level security;
drop policy if exists "admin read allowlist" on public.admin_allowlist;
create policy "admin read allowlist" on public.admin_allowlist for select to authenticated
  using ((select private.is_admin()));
drop policy if exists "admin add allowlist" on public.admin_allowlist;
create policy "admin add allowlist" on public.admin_allowlist for insert to authenticated
  with check ((select private.is_admin()));
drop policy if exists "admin remove allowlist" on public.admin_allowlist;
create policy "admin remove allowlist" on public.admin_allowlist for delete to authenticated
  using ((select private.is_admin())
         and lower(email::text) <> (select lower(p.email::text) from public.profiles p where p.id = (select auth.uid())));

-- Adding an email promotes an existing verified account with that email;
-- removing it demotes the account back to client.
create or replace function private.sync_admin_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles p set role = 'admin'
     where lower(p.email::text) = lower(new.email::text) and p.role <> 'admin'
       and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at is not null);
    return new;
  end if;
  update public.profiles set role = 'client' where lower(email::text) = lower(old.email::text) and role = 'admin';
  return old;
end $$;

drop trigger if exists admin_allowlist_sync on public.admin_allowlist;
create trigger admin_allowlist_sync
  after insert or delete on public.admin_allowlist
  for each row execute function private.sync_admin_role();

-- ---------------------------------------------------------------------------
-- 2. Account linking
-- Runs as the table owner because the new user cannot see unlinked families.
-- Matching uses only a verified email, never user-editable metadata.
-- Metadata (name, phone, instrument) only fills in the user's own new records.
-- ---------------------------------------------------------------------------
create or replace function private.link_account(p_user_id uuid, p_email text, p_meta jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email      text := lower(nullif(trim(p_email), ''));
  v_households uuid[];
  v_household  uuid;
  v_name       text := left(nullif(trim(coalesce(p_meta ->> 'full_name', p_meta ->> 'name')), ''), 120);
  v_phone      text := left(nullif(regexp_replace(coalesce(p_meta ->> 'phone', ''), '[^0-9+ ]', '', 'g'), ''), 20);
  v_program    smallint;
begin
  if v_email is null then
    return;
  end if;

  insert into public.profiles (id, email, full_name, phone)
  values (p_user_id, v_email::extensions.citext, v_name, v_phone)
  on conflict (id) do update
    set phone = coalesce(public.profiles.phone, excluded.phone),
        full_name = coalesce(public.profiles.full_name, excluded.full_name);

  if exists (select 1 from public.admin_allowlist a where lower(a.email::text) = v_email) then
    update public.profiles set role = 'admin' where id = p_user_id and role <> 'admin';
    insert into public.audit_log (actor_id, action, entity, entity_id)
    values (p_user_id, 'admin_granted_from_allowlist', 'profiles', p_user_id::text);
    return;
  end if;

  -- Already connected to a family: nothing to do.
  if exists (select 1 from public.households h where h.account_id = p_user_id)
     or exists (select 1 from public.students s where s.account_id = p_user_id) then
    return;
  end if;

  select array_agg(distinct s.household_id) into v_households
    from public.students s
   where lower(s.contact_email::text) = v_email and s.household_id is not null;

  if coalesce(array_length(v_households, 1), 0) > 1 then
    -- Same email on more than one family: let an admin decide.
    update public.students set needs_review = true where lower(contact_email::text) = v_email;
    insert into public.audit_log (actor_id, action, entity, entity_id, after)
    values (p_user_id, 'account_link_ambiguous', 'profiles', p_user_id::text,
            jsonb_build_object('households', to_jsonb(v_households)));
    return;
  end if;

  if coalesce(array_length(v_households, 1), 0) = 1 then
    update public.households set account_id = p_user_id
     where id = v_households[1] and account_id is null
    returning id into v_household;

    if v_household is null then
      -- The family is already linked to another login (for example the other parent).
      insert into public.audit_log (actor_id, action, entity, entity_id)
      values (p_user_id, 'account_link_conflict', 'households', v_households[1]::text);
      return;
    end if;

    insert into public.audit_log (actor_id, action, entity, entity_id)
    values (p_user_id, 'account_linked', 'households', v_household::text);
    return;
  end if;

  -- New family: one household and one lead student from the sign-up form.
  select pr.id into v_program
    from public.programs pr
   where pr.slug = left(p_meta ->> 'program', 40) and pr.is_active and pr.category = 'music';

  insert into public.households (name, account_id)
  values (coalesce(v_name, split_part(v_email, '@', 1)), p_user_id)
  returning id into v_household;

  insert into public.students (account_id, household_id, full_name, contact_email, contact_phone,
                               program_id, status, first_contact_on, source)
  values (p_user_id, v_household, coalesce(v_name, split_part(v_email, '@', 1)), v_email::extensions.citext, v_phone,
          v_program, 'lead', current_date, 'signup');

  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (p_user_id, 'account_created_family', 'households', v_household::text);
end $$;

revoke execute on function private.link_account(uuid, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Run linking once the email is verified. Never block sign-up on failure.
-- ---------------------------------------------------------------------------
create or replace function private.handle_user_verified() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    begin
      perform private.link_account(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
    exception when others then
      raise warning 'link_account failed for %: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end $$;

-- Named to sort after on_auth_user_created, so the profile row exists first.
drop trigger if exists on_auth_user_verified on auth.users;
create trigger on_auth_user_verified
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.handle_user_verified();

-- ---------------------------------------------------------------------------
-- 4. What the signed-in user can access
-- paid = an active non-free subscription, or a student in the family whose
-- status is active or payment_pending (imported families have no
-- subscriptions yet; they pay manually at launch).
-- ---------------------------------------------------------------------------
create or replace function public.my_access()
returns table (role public.user_role, tier text, student_count integer)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
  mine as (
    select s.id, s.status
      from public.students s
      left join public.households h on h.id = s.household_id
      cross join me
     where s.account_id = me.uid or h.account_id = me.uid
  )
  select p.role,
         case when exists (
                select 1 from public.subscriptions sub
                  join public.plans pl on pl.id = sub.plan_id
                 where sub.account_id = me.uid
                   and sub.status in ('active', 'trialing', 'past_due')
                   and pl.type <> 'free')
              or exists (select 1 from mine where mine.status in ('active', 'payment_pending'))
              then 'paid' else 'free' end,
         (select count(*) from mine)::integer
    from public.profiles p
    cross join me
   where p.id = me.uid;
$$;

revoke execute on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;
