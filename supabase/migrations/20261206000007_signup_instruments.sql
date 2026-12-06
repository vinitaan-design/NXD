-- NXD Music School: several instruments at sign-up.
--   1. students.interested_program_ids: every instrument a family ticked when
--      signing up (the first is also the student's main program_id)
--   2. private.link_account reads the new "programs" list from sign-up
--      metadata, and still accepts the single "program" from older sign-ups
-- Builds on 20261206000006_student_portal.sql. Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Instruments a student is interested in
-- ---------------------------------------------------------------------------
alter table public.students add column if not exists interested_program_ids smallint[] not null default '{}';
do $$ begin
  alter table public.students add constraint students_interested_program_ids_check
    check (cardinality(interested_program_ids) <= 10);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Sign-up linking with several instruments (otherwise unchanged)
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
  v_interests  smallint[];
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
  -- Instruments ticked on the sign-up form, in the order shown ("programs"),
  -- or the single "program" from older sign-ups. The first one becomes the
  -- student's main instrument.
  select coalesce(array_agg(pr.id order by x.ord), '{}') into v_interests
    from (select t.slug, min(t.ord) as ord
            from (select left(e.value, 40) as slug, e.ord
                    from jsonb_array_elements_text(
                           case when jsonb_typeof(p_meta -> 'programs') = 'array' then p_meta -> 'programs'
                                else jsonb_build_array(p_meta ->> 'program') end) with ordinality as e(value, ord)
                   where e.value is not null
                   limit 10) t
           group by t.slug) x
    join public.programs pr on pr.slug = x.slug and pr.is_active and pr.category = 'music';
  v_program := v_interests[1];

  insert into public.households (name, account_id)
  values (coalesce(v_name, split_part(v_email, '@', 1)), p_user_id)
  returning id into v_household;

  insert into public.students (account_id, household_id, full_name, contact_email, contact_phone,
                               program_id, interested_program_ids, status, first_contact_on, source)
  values (p_user_id, v_household, coalesce(v_name, split_part(v_email, '@', 1)), v_email::extensions.citext, v_phone,
          v_program, v_interests, 'lead', current_date, 'signup');

  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (p_user_id, 'account_created_family', 'households', v_household::text);
end $$;

revoke execute on function private.link_account(uuid, text, jsonb) from public, anon, authenticated;
