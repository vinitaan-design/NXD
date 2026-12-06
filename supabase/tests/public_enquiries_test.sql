-- Checks for 20261206000002_public_enquiries.sql: visitors can submit a trial
-- or contact enquiry, cannot read leads, and repeats are throttled.
-- Uses example.com addresses and dummy numbers only.
\set ON_ERROR_STOP 1
begin;

set local role anon;

-- A trial booking lands as a new website lead linked to its programme.
select public.submit_enquiry('trial', '  Test Parent ', '+91 90000 00001', 'Parent@Example.com', 'Guitar', '8-12', 'Weekday evenings', null);

-- A contact message without an instrument is accepted.
select public.submit_enquiry('contact', 'Test Adult', '+91 90000 00002', null, null, null, null, 'Do you teach music theory?');

-- Visitors cannot read leads back.
do $$ begin
  assert (select count(*) from public.leads) = 0, 'anon must not read leads';
end $$;

-- Bad input is refused with a named error.
do $$
declare
  cases text[][] := array[
    array['refund', 'A', '+91 90000 00003', 'invalid_kind'],
    array['trial',  '',  '+91 90000 00003', 'invalid_name'],
    array['trial',  'A', '123',             'invalid_phone']
  ];
  c text[];
begin
  foreach c slice 1 in array cases loop
    begin
      perform public.submit_enquiry(c[1], c[2], c[3], null, 'piano');
      raise exception 'expected % to fail', c[4];
    exception when others then
      assert sqlerrm = c[4], format('expected %s, got %s', c[4], sqlerrm);
    end;
  end loop;
  begin
    perform public.submit_enquiry('trial', 'A', '+91 90000 00003', 'not-an-email', 'piano');
    raise exception 'expected invalid_email';
  exception when others then assert sqlerrm = 'invalid_email', sqlerrm; end;
  begin
    perform public.submit_enquiry('trial', 'A', '+91 90000 00003', null, null);
    raise exception 'expected invalid_instrument';
  exception when others then assert sqlerrm = 'invalid_instrument', sqlerrm; end;
  begin
    perform public.submit_enquiry('contact', 'A', '+91 90000 00003', null, null, null, null, '   ');
    raise exception 'expected invalid_message';
  exception when others then assert sqlerrm = 'invalid_message', sqlerrm; end;
end $$;

-- The same phone is throttled after 3 enquiries in 10 minutes.
select public.submit_enquiry('trial', 'Repeat', '+91 90000 00001', null, 'vocals');
select public.submit_enquiry('trial', 'Repeat', '+91 90000 00001', null, 'vocals');
do $$ begin
  perform public.submit_enquiry('trial', 'Repeat', '+91 90000 00001', null, 'vocals');
  raise exception 'expected rate_limited';
exception when others then assert sqlerrm = 'rate_limited', sqlerrm;
end $$;

-- The same email (any case) is throttled too, even from different phones.
select public.submit_enquiry('contact', 'Mail', '+91 90000 00011', 'Same@Example.com', null, null, null, 'one');
select public.submit_enquiry('contact', 'Mail', '+91 90000 00012', 'same@example.com', null, null, null, 'two');
select public.submit_enquiry('contact', 'Mail', '+91 90000 00013', 'SAME@example.com', null, null, null, 'three');
do $$ begin
  perform public.submit_enquiry('contact', 'Mail', '+91 90000 00014', 'same@EXAMPLE.com', null, null, null, 'four');
  raise exception 'expected rate_limited for email';
exception when others then assert sqlerrm = 'rate_limited', sqlerrm;
end $$;

reset role;

do $$
declare r record;
begin
  select l.name, l.email::text as email, l.instrument, l.source, l.status::text as status, p.slug into r
    from public.leads l left join public.programs p on p.id = l.program_id
   where l.phone = '+91 90000 00001' and l.name <> 'Repeat';
  assert r.name = 'Test Parent' and r.email = 'parent@example.com', 'name trimmed, email lowered';
  assert r.instrument = 'guitar' and r.slug = 'guitar' and r.source = 'website_trial' and r.status = 'new', 'trial lead fields';
  assert (select source from public.leads where phone = '+91 90000 00002') = 'website_contact', 'contact source';
  assert (select is_public from public.school_settings where key = 'contact'), 'contact settings are public';
end $$;

rollback;
