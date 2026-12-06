-- Public website: trial bookings and contact messages from visitors, plus the
-- public contact and social settings the site reads.
--
--   1. public.submit_enquiry(): the only way a visitor can write to leads.
--      Leads stay admin-only for reading (RLS unchanged). The function checks
--      every field, throttles repeats, and returns only the new id.
--   2. Public school_settings for contact details and social links, editable
--      by admins (values start empty; the site shows a fallback until set).
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. submit_enquiry
-- ---------------------------------------------------------------------------
create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_phone_recent_idx on public.leads (phone, created_at desc) where phone is not null;
create index if not exists leads_email_recent_idx on public.leads (lower(email::text), created_at desc) where email is not null;

create or replace function public.submit_enquiry(
  p_kind           text,
  p_name           text,
  p_phone          text,
  p_email          text default null,
  p_instrument     text default null,
  p_age_band       text default null,
  p_preferred_time text default null,
  p_message        text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name    text := nullif(btrim(p_name), '');
  v_phone   text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+ ]', '', 'g'), '');
  v_email   text := nullif(lower(btrim(p_email)), '');
  v_inst    text := nullif(lower(btrim(p_instrument)), '');
  v_age     text := nullif(btrim(p_age_band), '');
  v_time    text := nullif(btrim(p_preferred_time), '');
  v_message text := nullif(btrim(p_message), '');
  v_program smallint;
  v_id      uuid;
begin
  if p_kind is null or p_kind not in ('trial', 'contact') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_name is null or length(v_name) > 120 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if v_phone is null or length(v_phone) not between 8 and 20 then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if length(coalesce(v_inst, '')) > 40 or length(coalesce(v_age, '')) > 40 or length(coalesce(v_time, '')) > 120 then
    raise exception 'invalid_field' using errcode = '22023';
  end if;
  if length(coalesce(v_message, '')) > 2000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  if p_kind = 'trial' and v_inst is null then
    raise exception 'invalid_instrument' using errcode = '22023';
  end if;
  if p_kind = 'contact' and v_message is null then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  -- Throttle: 3 per phone or email in 10 minutes, 60 site-wide in 10 minutes.
  -- (citext operators are not on this function's empty search_path, so compare lower(text).)
  if (select count(*) from public.leads l
       where l.created_at > now() - interval '10 minutes'
         and (l.phone = v_phone or (v_email is not null and lower(l.email::text) = v_email))) >= 3
     or (select count(*) from public.leads l where l.created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if v_inst is not null then
    select p.id into v_program
      from public.programs p
     where p.is_active and (p.slug = v_inst or p.instrument = v_inst)
     order by (p.slug = v_inst) desc, p.sort_order
     limit 1;
  end if;

  insert into public.leads (name, phone, email, instrument, program_id, age_band, preferred_time, message, source, status)
  values (v_name, v_phone, v_email::extensions.citext, v_inst, v_program, v_age, v_time, v_message,
          case p_kind when 'trial' then 'website_trial' else 'website_contact' end, 'new')
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_enquiry(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_enquiry(text, text, text, text, text, text, text, text) to anon, authenticated;

comment on function public.submit_enquiry(text, text, text, text, text, text, text, text) is
  'Website trial booking or contact message. Validates and throttles, inserts one lead, returns its id. Visitors cannot read leads.';

-- ---------------------------------------------------------------------------
-- 2. Public contact and social settings (admins fill these in)
-- ---------------------------------------------------------------------------
insert into public.school_settings (key, value, is_public) values
  ('contact', '{"legal_name": null, "address": null, "email": null, "whatsapp_number": null, "hours": null}', true),
  ('social',  '{"instagram_url": null, "youtube_channel_id": "UCEenfAl8MxUJ3vQEqyCmXCA"}', true)
on conflict (key) do nothing;
