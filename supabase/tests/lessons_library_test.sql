-- Checks for 20261206000009_lessons_library.sql: lessons given to a
-- plan or to all students reach the right families, live. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000ad91', 'lp-admin@example.com', now());
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c091', 'lp-batch@example.com'),
  ('00000000-0000-0000-0000-00000000c092', 'lp-free@example.com'),
  ('00000000-0000-0000-0000-00000000c093', 'lp-active@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000ad91';
insert into public.households (id, name, account_id) values
  ('00000000-0000-0000-0000-0000000009f1', 'LP batch', '00000000-0000-0000-0000-00000000c091'),
  ('00000000-0000-0000-0000-0000000009f2', 'LP free', '00000000-0000-0000-0000-00000000c092'),
  ('00000000-0000-0000-0000-0000000009f3', 'LP active', '00000000-0000-0000-0000-00000000c093');
insert into public.students (id, full_name, household_id, status) values
  ('00000000-0000-0000-0000-0000000009b1', 'LP Batch Kid', '00000000-0000-0000-0000-0000000009f1', 'active'),
  ('00000000-0000-0000-0000-0000000009b2', 'LP Free Kid', '00000000-0000-0000-0000-0000000009f2', 'lead'),
  ('00000000-0000-0000-0000-0000000009b3', 'LP Active Kid', '00000000-0000-0000-0000-0000000009f3', 'active');
-- The batch kid is on a batch plan; the active kid pays manually (no subscription).
insert into public.subscriptions (account_id, student_id, plan_id, status)
select '00000000-0000-0000-0000-00000000c091', '00000000-0000-0000-0000-0000000009b1', p.id, 'active'
  from public.plans p where p.type = 'batch' order by p.id limit 1;

do $$ begin
  assert private.student_plan_ids('00000000-0000-0000-0000-0000000009b1') = array[(select id from public.plans where type = 'batch' order by id limit 1)],
    'subscribed student is on their plan';
  assert private.student_plan_ids('00000000-0000-0000-0000-0000000009b2') = (select array_agg(id) from public.plans where type = 'free' and is_active),
    'lead without a subscription counts as Free';
  assert private.student_plan_ids('00000000-0000-0000-0000-0000000009b3') = '{}', 'active student without a subscription is on no plan';
end $$;


-- Getting-started lessons now live in the library, for the Free plan, in order.
do $$ begin
  assert (select count(*) from public.sheet_music s
            join public.sheet_music_plan_assignments g on g.sheet_music_id = s.id
            join public.plans p on p.id = g.plan_id and p.type = 'free'
           where s.pdf_path is null and s.body is not null) = 15, 'getting-started lessons moved and given to Free';
  assert (select array_agg(s.title order by s.sort_order) from public.sheet_music s
           where s.instrument = 'vocals' and s.body is not null)
         = array['Breathing and support', 'Warm-ups: lip trills and humming', 'Sa Re Ga Ma: matching pitch',
                 'Chest voice and head voice', 'Singing your first song line'], 'order kept';
  assert not exists (select 1 from public.courses where is_getting_started and is_published), 'old courses unpublished';
end $$;

-- Songs: any instrument (SNG codes), no difficulty, text and tags.
insert into public.sheet_music (id, title, instrument, body, tags)
values ('00000000-0000-0000-0000-000000000d09', 'A song', 'any', E'G      D\nWords here', array['English', 'Worship']);
do $$ begin
  assert (select code from public.sheet_music where id = '00000000-0000-0000-0000-000000000d09') like 'SNG-%', 'song code';
  assert (select tags from public.sheet_music where id = '00000000-0000-0000-0000-000000000d09') = array['English', 'Worship'];
end $$;
delete from public.sheet_music where id = '00000000-0000-0000-0000-000000000d09';

-- A lesson needs some content.
do $$ begin
  insert into public.sheet_music (title, instrument, difficulty) values ('Empty', 'guitar', 'beginner');
  assert false, 'empty lesson accepted';
exception when check_violation then null;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000ad91', true);
insert into public.sheet_music (id, title, instrument, difficulty, pdf_path, backing_audio_path) values
  ('00000000-0000-0000-0000-000000000d01', 'Batch piece', 'guitar', 'beginner', 'pieces/d1/sheet.pdf', 'pieces/d1/track.mp3'),
  ('00000000-0000-0000-0000-000000000d02', 'Everyone piece', 'vocals', 'beginner', 'pieces/d2/sheet.pdf', null),
  ('00000000-0000-0000-0000-000000000d03', 'Free piece', 'keyboard', 'beginner', 'pieces/d3/sheet.pdf', null);
insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id, assigned_by)
select '00000000-0000-0000-0000-000000000d01', id, '00000000-0000-0000-0000-00000000ad91' from public.plans where type = 'batch' order by id limit 1;
insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id, assigned_by)
values ('00000000-0000-0000-0000-000000000d02', null, '00000000-0000-0000-0000-00000000ad91');
insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id, assigned_by)
select '00000000-0000-0000-0000-000000000d03', id, '00000000-0000-0000-0000-00000000ad91' from public.plans where type = 'free' and is_active limit 1;

-- The same target twice is refused, including "all students".
do $$ begin
  insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id) values ('00000000-0000-0000-0000-000000000d02', null);
  assert false, 'duplicate all-students assignment';
exception when unique_violation then null;
end $$;

do $$ begin
  assert (select count(*) from public.admin_sheet_music_reach('00000000-0000-0000-0000-000000000d01')) = 1, 'batch lesson reaches the batch kid';
  assert (select count(*) from public.admin_sheet_music_reach('00000000-0000-0000-0000-000000000d02')
           where student_id::text like '00000000-0000-0000-0000-0000000009b%') = 3, 'all-students lesson reaches everyone';
end $$;

-- Batch family: batch piece + everyone piece, and the batch track file.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c091', true);
do $$ begin
  assert (select array_agg(title order by title) from public.sheet_music) = array['Batch piece', 'Everyone piece'],
    'batch family sees: ' || coalesce((select string_agg(title, ', ') from public.sheet_music), 'nothing');
  assert (select array_agg(via order by via) from public.family_sheet_music()) = array['all', 'plan'], 'family list says how';
  assert private.can_read_sheet_file('pieces/d1/track.mp3'), 'batch family can open the track';
  assert not private.can_read_sheet_file('pieces/d3/sheet.pdf'), 'but not the free piece';
end $$;

-- Free family: free piece + everyone piece.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c092', true);
do $$ begin
  assert (select array_agg(title order by title) from public.sheet_music where title like '% piece') = array['Everyone piece', 'Free piece'], 'free family';
  assert (select count(*) from public.sheet_music where body is not null) = 15, 'free family sees the getting-started lessons';
end $$;

-- Paying family without a plan: only the everyone piece.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c093', true);
do $$ begin
  assert (select array_agg(title order by title) from public.sheet_music) = array['Everyone piece'], 'active family without a plan';
  assert not exists (select 1 from public.sheet_music_plan_assignments), 'families cannot read the assignment table';
end $$;
do $$ begin
  insert into public.sheet_music_plan_assignments (sheet_music_id, plan_id) values ('00000000-0000-0000-0000-000000000d01', null);
  assert false, 'family must not assign';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.admin_sheet_music_reach('00000000-0000-0000-0000-000000000d01');
  assert false, 'family must not list reach';
exception when others then
  if sqlerrm = 'family must not list reach' then raise; end if;
end $$;

-- Ticking a lesson off: only lessons the student has.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c092', true);
select public.set_lesson_done((select id from public.sheet_music where title = 'Breathing and support'), '00000000-0000-0000-0000-0000000009b2', true);
select public.set_lesson_done((select id from public.sheet_music where title = 'Breathing and support'), '00000000-0000-0000-0000-0000000009b2', true);
do $$ begin
  assert (select count(*) from public.sheet_music_progress) = 1, 'done once';
end $$;
do $$ begin
  perform public.set_lesson_done('00000000-0000-0000-0000-000000000d01', '00000000-0000-0000-0000-0000000009b2', true);
  assert false, 'ticked a lesson the student does not have';
exception when raise_exception then
  if sqlerrm <> 'forbidden' then raise; end if;
end $$;
do $$ begin
  perform public.set_lesson_done((select id from public.sheet_music where title = 'Breathing and support'), '00000000-0000-0000-0000-0000000009b1', true);
  assert false, 'ticked for another family';
exception when raise_exception then
  if sqlerrm <> 'forbidden' then raise; end if;
end $$;
select public.set_lesson_done((select id from public.sheet_music where title = 'Breathing and support'), '00000000-0000-0000-0000-0000000009b2', false);
do $$ begin
  assert not exists (select 1 from public.sheet_music_progress), 'untick';
end $$;

-- Leaving the plan removes the batch piece straight away.
reset role;
update public.subscriptions set status = 'cancelled' where student_id = '00000000-0000-0000-0000-0000000009b1';
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c091', true);
do $$ begin
  assert (select array_agg(title order by title) from public.sheet_music) = array['Everyone piece'], 'leaver loses plan lessons';
end $$;

-- Archived lessons drop out of the family list and files.
reset role;
update public.sheet_music set archived_at = now() where id = '00000000-0000-0000-0000-000000000d02';
set local role authenticated;
do $$ begin
  assert not exists (select 1 from public.family_sheet_music()), 'archived lesson hidden';
end $$;

reset role;
rollback;
