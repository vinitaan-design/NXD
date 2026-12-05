-- Reference data: programs, the four PRD plans (hidden until priced),
-- the teachers shown on the current site, and default school settings.

insert into public.programs (slug, name, category, instrument, sort_order) values
  ('guitar-acoustic',  'Guitar - Acoustic',  'music',   'guitar',   10),
  ('guitar-classical', 'Guitar - Classical', 'music',   'guitar',   11),
  ('guitar-electric',  'Guitar - Electric',  'music',   'guitar',   12),
  ('guitar',           'Guitar',             'music',   'guitar',   13),
  ('keyboard',         'Keyboard / Piano',   'music',   'keyboard', 20),
  ('vocals',           'Vocals',             'music',   'vocals',   30),
  ('ukulele',          'Ukulele',            'music',   'ukulele',  40),
  ('music-theory',     'Music Theory',       'music',   null,       50),
  ('drums',            'Drums',              'music',   'drums',    60),
  ('fitness-app',      'Fitness - App',      'fitness', null,       100),
  ('fitness-group',    'Fitness - Group',    'fitness', null,       101),
  ('fitness-live',     'Fitness - Live',     'fitness', null,       102),
  ('fitness',          'Fitness',            'fitness', null,       103),
  ('meal-plan',        'Meal Plan Only',     'fitness', null,       104),
  ('digital-marketing','Digital Marketing',  'other',   null,       200),
  ('public-speaking',  'Public Speaking',    'other',   null,       201),
  ('consulting',       'Consulting',         'other',   null,       202)
on conflict (slug) do nothing;

-- Fitness and other non-music programs exist only for historical records.
update public.programs set is_active = false where category <> 'music';

insert into public.plans (slug, name, type, sessions_per_month, reschedules_per_month, sort_order, is_popular) values
  ('free',          'Free',                  'free',       0, 0, 1, false),
  ('batch-monthly', 'Batch (monthly)',       'batch',      0, 0, 2, false),
  ('one-on-one-4',  '1-on-1 · 4 sessions',   'one_on_one', 4, 1, 3, false),
  ('one-on-one-8',  '1-on-1 · 8 sessions',   'one_on_one', 8, 2, 4, true)
on conflict (slug) do nothing;
-- The free plan has no price, so it can be shown right away.
update public.plans set is_active = true, list_price_inr = 0 where slug = 'free';

insert into public.teachers (name, instruments, sort_order)
select v.name, v.instruments, v.sort_order
from (values
  ('Nikhil Xavier D''Souza', array['guitar'], 1),
  ('Mr. Nandakumar',         array[]::text[], 2),
  ('Mr. Mohana Krishnan',    array[]::text[], 3),
  ('Mrs. Srinithi A',        array[]::text[], 4)
) as v(name, instruments, sort_order)
where not exists (select 1 from public.teachers t where t.name = v.name);

insert into public.school_settings (key, value, is_public) values
  ('whatsapp',          '{"link": "https://walink.me/jhb4ae", "prefill": "Hi NXD, I''d like to know about lessons for ___"}', true),
  ('whatsapp_group',    '{"link": null}', true),
  ('reminders',         '{"hours_before": [24, 1]}', false),
  ('payment_recovery',  '{"retries": 3, "window_days": 7}', false),
  ('session_rollover',  '{"enabled": false, "credit_nxd_cancellations": true}', false),
  ('tax',               '{"gst_enabled": false, "gstin": null, "rate": 0, "invoice_prefix": "NXD-"}', false),
  ('store',             '{"enabled": false, "kinds": ["digital"]}', true),
  ('default_timezone',  '"Asia/Kolkata"', true)
on conflict (key) do nothing;
