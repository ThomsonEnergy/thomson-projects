-- Item 166 (21 Dec 2026, Cooper): edit your own feed post or comment, its text and tags, and show
-- "(edited)". Called by public/js/feed.js (Home feed and every job's Feed tab).
--
-- * edited_at on feed_posts and feed_comments, set by the database whenever the text changes, so it is
--   always right. Nothing else is touched by the trigger, so merge_jobs still moves posts.
-- * edit_feed_post / edit_feed_comment: one call, all or nothing, only for the person who wrote it
--   (Admin can still delete, never edit: Cooper, 21 Dec 2026). Newly ticked people get the normal
--   "tagged you" notification (the notify_mention trigger on insert); unticked tags go quietly; people
--   already tagged are not told again. Security invoker, so the existing feed_posts update policy and
--   the feed_mentions "Author can tag people" / "Author can untag" policies still decide.
-- * Comments had no update policy: one for the author, and only the text can be changed (column grant).
-- * Job activity dots (20270128000000) read created_at only, so an edit is not new activity.
-- Safe to run twice.

alter table public.feed_posts add column if not exists edited_at timestamptz;
alter table public.feed_comments add column if not exists edited_at timestamptz;

create or replace function public.feed_set_edited_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.message is distinct from old.message then
    new.edited_at := now();
  end if;
  return new;
end $$;

revoke execute on function public.feed_set_edited_at() from public, anon;

create or replace trigger feed_posts_set_edited_at
  before update of message on public.feed_posts
  for each row execute function public.feed_set_edited_at();

create or replace trigger feed_comments_set_edited_at
  before update of message on public.feed_comments
  for each row execute function public.feed_set_edited_at();

-- A comment's author may change its text, and nothing else.
drop policy if exists "Author can update comments" on public.feed_comments;
create policy "Author can update comments" on public.feed_comments
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

revoke update on public.feed_comments from authenticated, anon;
grant update (message) on public.feed_comments to authenticated;

create or replace function public.edit_feed_post(
  p_post uuid,
  p_message text,
  p_tagged uuid[] default '{}'
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_message text := coalesce(btrim(p_message), '');
  v_tagged uuid[] := coalesce(p_tagged, '{}');
  v_author uuid;
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  select author_id into v_author from feed_posts where id = p_post;
  if not found then raise exception 'That post is no longer there'; end if;
  if v_author is distinct from v_me then raise exception 'Only the person who posted it can edit it'; end if;
  if v_message = '' and not exists (select 1 from feed_post_photos where post_id = p_post) then
    raise exception 'Write a message or add a photo';
  end if;

  update feed_posts set message = v_message where id = p_post;

  delete from feed_mentions
   where post_id = p_post and comment_id is null and not (profile_id = any (v_tagged));

  insert into feed_mentions (post_id, profile_id)
  select distinct p_post, t from unnest(v_tagged) t
   where t is not null
     and not exists (select 1 from feed_mentions m where m.post_id = p_post and m.comment_id is null and m.profile_id = t);
end $$;

revoke execute on function public.edit_feed_post(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_feed_post(uuid, text, uuid[]) to authenticated;

create or replace function public.edit_feed_comment(
  p_comment uuid,
  p_message text,
  p_tagged uuid[] default '{}'
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_message text := coalesce(btrim(p_message), '');
  v_tagged uuid[] := coalesce(p_tagged, '{}');
  v_author uuid;
  v_post uuid;
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  select author_id, post_id into v_author, v_post from feed_comments where id = p_comment;
  if not found then raise exception 'That comment is no longer there'; end if;
  if v_author is distinct from v_me then raise exception 'Only the person who wrote it can edit it'; end if;
  if v_message = '' then raise exception 'A comment needs some words'; end if;

  update feed_comments set message = v_message where id = p_comment;

  delete from feed_mentions
   where comment_id = p_comment and not (profile_id = any (v_tagged));

  insert into feed_mentions (post_id, comment_id, profile_id)
  select distinct v_post, p_comment, t from unnest(v_tagged) t
   where t is not null
     and not exists (select 1 from feed_mentions m where m.comment_id = p_comment and m.profile_id = t);
end $$;

revoke execute on function public.edit_feed_comment(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_feed_comment(uuid, text, uuid[]) to authenticated;
