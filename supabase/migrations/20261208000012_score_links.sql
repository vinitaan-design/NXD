-- NXD Music School: score links on lessons.
--   1. sheet_music.score_url: a MuseScore, Ultimate Guitar or Songsterr page.
--      MuseScore scores play inside the lesson (their official embed);
--      the other two only show as an "Open on …" button, because their terms
--      don't allow showing their tabs inside another site. Nothing is copied.
--   2. A score link alone counts as lesson content
--   3. Duplicate copies the link too
-- Builds on 20261208000011_curriculum.sql. Idempotent: safe to run more than once.

alter table public.sheet_music add column if not exists score_url text;
do $$ begin
  alter table public.sheet_music add constraint sheet_music_score_url_check
    check (score_url is null or (char_length(score_url) <= 500
           and score_url ~ '^https://([a-z0-9-]+\.)*(musescore\.com|ultimate-guitar\.com|songsterr\.com)/'));
exception when duplicate_object then null; end $$;

alter table public.sheet_music drop constraint if exists sheet_music_has_content_check;
alter table public.sheet_music add constraint sheet_music_has_content_check
  check (pdf_path is not null or nullif(btrim(body), '') is not null or score_url is not null
         or demo_video_url is not null or backing_video_url is not null or backing_audio_path is not null);

create or replace function public.admin_duplicate_sheet_music(p_id uuid)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_new uuid;
begin
  perform private.require_admin();
  insert into public.sheet_music
    (title, composer, instrument, difficulty, description, pdf_path, body, tags, sort_order, score_url,
     demo_video_url, backing_video_url, backing_audio_path, duplicated_from, created_by)
  select left(s.title || ' (copy)', 200), s.composer, s.instrument, s.difficulty, s.description, s.pdf_path,
         s.body, s.tags, s.sort_order, s.score_url,
         s.demo_video_url, s.backing_video_url, s.backing_audio_path, s.id, (select auth.uid())
    from public.sheet_music s
   where s.id = p_id
  returning id into v_new;
  if v_new is null then raise exception 'not_found'; end if;
  return v_new;
end $$;
revoke all on function public.admin_duplicate_sheet_music(uuid) from public, anon;
grant execute on function public.admin_duplicate_sheet_music(uuid) to authenticated;
