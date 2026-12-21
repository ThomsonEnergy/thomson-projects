-- Item 166 (21 Dec 2026, Cooper): edit your own feed post or comment. Safe to run twice.
--
--  * feed_posts.edited_at and feed_comments.edited_at: when the words last changed. The page shows
--    "(edited)" beside the time when it is set. One trigger function on both tables stamps it, and
--    only when message changes, so a job merge (project_merge moves posts by project_id) and every
--    other update pass through untouched.
--  * edit_feed_post(post, message, tagged) and edit_feed_comment(comment, message, tagged): one call
--    changes the words and the tags, all or nothing. Only the person who wrote it: Admin can still
--    remove a post or comment, never edit one. Someone newly tagged gets a new feed_mentions row,
--    so the existing notify_mention trigger tells them (with the new words); someone still tagged
--    keeps their row and is not told again; someone unticked loses the row quietly. Photos and the
--    "also on Home" tick are not changed.
--  * Both run as the person (security invoker, like create_feed_post), so the table policies do the
--    checking: feed_posts "Author or admin can update posts" (as it was), feed_mentions "Author can
--    tag people" and "Author can untag" (as they were: the author of the post, or of the comment),
--    and one new policy below, because feed_comments had no update policy.
--  * An edit is not new activity (item 160): job_activity counts feed posts and comments by
--    created_at and tags by the feed_mentions row's created_at, so only a newly tagged person gets
--    a dot, through the tag. Nothing there reads edited_at.

-- ---------- when the words last changed ----------

alter table public.feed_posts add column if not exists edited_at timestamptz;
alter table public.feed_comments add column if not exists edited_at timestamptz;

comment on column public.feed_posts.edited_at is
  'Item 166: when the message last changed, stamped by the feed_set_edited_at trigger. Null: never edited.';
comment on column public.feed_comments.edited_at is
  'Item 166: when the message last changed, stamped by the feed_set_edited_at trigger. Null: never edited.';

create or replace function public.feed_set_edited_at() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.message is distinct from old.message then
    new.edited_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.feed_set_edited_at() from public, anon, authenticated;

drop trigger if exists feed_posts_set_edited_at on public.feed_posts;
create trigger feed_posts_set_edited_at before update on public.feed_posts
  for each row execute function public.feed_set_edited_at();

drop trigger if exists feed_comments_set_edited_at on public.feed_comments;
create trigger feed_comments_set_edited_at before update on public.feed_comments
  for each row execute function public.feed_set_edited_at();

-- ---------- comments: the author may change their own ----------
-- feed_comments had select, insert and delete policies only, so nobody could update a comment.
-- The restrictive "Active staff only" policy already covers the table.

drop policy if exists "Author can update comments" on public.feed_comments;
create policy "Author can update comments" on public.feed_comments
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

-- Through that policy only the words can change (not which post the comment is on). edited_at is
-- set by the trigger, which needs no column grant.
revoke update on public.feed_comments from authenticated, anon;
grant update (message) on public.feed_comments to authenticated;

-- ---------- edit a post ----------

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
  v_author uuid;
  v_message text := coalesce(btrim(p_message), '');
  -- each person once, no blanks (a blank in the list would stop the untag below matching anyone)
  v_tagged uuid[] := array(select distinct u.t from unnest(coalesce(p_tagged, '{}')) as u(t) where u.t is not null);
begin
  if v_me is null then raise exception 'Not logged in'; end if;

  select author_id into v_author from feed_posts where id = p_post;
  if not found then raise exception 'That post is no longer there'; end if;
  if v_author is distinct from v_me then raise exception 'Only the person who posted it can edit it'; end if;
  -- the same rule as create_feed_post: no words only if the post has photos
  if v_message = '' and not exists (select 1 from feed_post_photos where post_id = p_post) then
    raise exception 'Write a message or add a photo';
  end if;

  -- Written even when the words are the same, so two edits of one post run one after the other
  -- (the row lock). The trigger marks it edited only when the words changed.
  update feed_posts set message = v_message where id = p_post and author_id = v_me;
  if not found then raise exception 'That post is no longer there'; end if;

  -- Tags on the post itself (comment_id null): the unticked go, the newly ticked are added, the
  -- rest keep their row (and whether they have seen it), so nobody is told twice.
  delete from feed_mentions m
   where m.post_id = p_post and m.comment_id is null and m.profile_id <> all (v_tagged);

  insert into feed_mentions (post_id, profile_id)
  select p_post, u.t
    from unnest(v_tagged) as u(t)
   where not exists (select 1 from feed_mentions m
                      where m.post_id = p_post and m.comment_id is null and m.profile_id = u.t)
  on conflict do nothing;
end $$;

revoke execute on function public.edit_feed_post(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_feed_post(uuid, text, uuid[]) to authenticated;

-- ---------- edit a comment ----------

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
  v_author uuid;
  v_post uuid;
  v_message text := coalesce(btrim(p_message), '');
  v_tagged uuid[] := array(select distinct u.t from unnest(coalesce(p_tagged, '{}')) as u(t) where u.t is not null);
begin
  if v_me is null then raise exception 'Not logged in'; end if;

  select author_id, post_id into v_author, v_post from feed_comments where id = p_comment;
  if not found then raise exception 'That comment is no longer there'; end if;
  if v_author is distinct from v_me then raise exception 'Only the person who wrote it can edit it'; end if;
  if v_message = '' then raise exception 'Write a comment'; end if;

  -- written even when the words are the same, as in edit_feed_post
  update feed_comments set message = v_message where id = p_comment and author_id = v_me;
  if not found then raise exception 'That comment is no longer there'; end if;

  -- Tags on this comment (comment_id = the comment, post_id = its post).
  delete from feed_mentions m
   where m.comment_id = p_comment and m.profile_id <> all (v_tagged);

  insert into feed_mentions (post_id, comment_id, profile_id)
  select v_post, p_comment, u.t
    from unnest(v_tagged) as u(t)
   where not exists (select 1 from feed_mentions m
                      where m.comment_id = p_comment and m.profile_id = u.t)
  on conflict do nothing;
end $$;

revoke execute on function public.edit_feed_comment(uuid, text, uuid[]) from public, anon;
grant execute on function public.edit_feed_comment(uuid, text, uuid[]) to authenticated;
