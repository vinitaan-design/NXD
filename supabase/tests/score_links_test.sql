-- Checks for 20261208000012_score_links.sql. Example data only.
\set ON_ERROR_STOP 1
begin;

insert into public.sheet_music (id, title, instrument, score_url)
values ('00000000-0000-0000-0000-000000012d01', 'SL score only', 'guitar', 'https://musescore.com/user/123/scores/456');
do $$ begin
  assert (select score_url from public.sheet_music where id = '00000000-0000-0000-0000-000000012d01') like 'https://musescore.com/%',
    'a score link alone is enough content';
end $$;
update public.sheet_music set score_url = 'https://tabs.ultimate-guitar.com/tab/x/y-chords-1' where id = '00000000-0000-0000-0000-000000012d01';
update public.sheet_music set score_url = 'https://www.songsterr.com/a/wsa/x-tab-s1' where id = '00000000-0000-0000-0000-000000012d01';

do $$ begin
  update public.sheet_music set score_url = 'https://evil.example/musescore.com/' where id = '00000000-0000-0000-0000-000000012d01';
  assert false, 'other site accepted';
exception when check_violation then null;
end $$;
do $$ begin
  update public.sheet_music set score_url = 'http://musescore.com/user/1/scores/2' where id = '00000000-0000-0000-0000-000000012d01';
  assert false, 'http accepted';
exception when check_violation then null;
end $$;

rollback;
