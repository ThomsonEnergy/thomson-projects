-- Item 208: like a comment, and a like answers the tag (Cooper, 24 Dec 2026).
--
--   * feed_comment_likes: one row per person per comment, the same rules as feed_likes. Its own table, so
--     nothing that counts a post's likes (feed_likes by post) ever counts these. An id of its own, never a
--     key on the two ids: the API would then see a second way from a comment to a person and refuse
--     every read of comments with their author's name.
--   * trg_like_answers, on both like tables: liking the words that tagged you answers that tag
--     (feed_mentions.answered_at, item 206) with the like's own time. Taking the like back brings the tag
--     back, unless you have also commented on the post since, or the tag is over 60 days old (the same
--     line as 20270224000000: older ones were never put on Home).
--   * trg_notify_comment: the first reply after a tag tells whoever tagged the writer, also when a like or
--     No reply needed had answered it in the last week.
-- No existing row is changed. Safe to run twice.

create table if not exists public.feed_comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.feed_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (comment_id, author_id)
);
comment on table public.feed_comment_likes is 'Item 208: who liked a comment on the feed. A like on a post is feed_likes.';
create index if not exists idx_feed_comment_likes_author_id on public.feed_comment_likes (author_id);

alter table public.feed_comment_likes enable row level security;
revoke all on public.feed_comment_likes from public, anon, authenticated;
grant select, insert, delete on public.feed_comment_likes to authenticated;
grant all on public.feed_comment_likes to service_role;

drop policy if exists "Everyone can read comment likes" on public.feed_comment_likes;
create policy "Everyone can read comment likes" on public.feed_comment_likes for select to authenticated using (true);
drop policy if exists "Everyone can like a comment" on public.feed_comment_likes;
create policy "Everyone can like a comment" on public.feed_comment_likes for insert to authenticated with check ((select auth.uid()) = author_id);
drop policy if exists "Everyone can take back their own comment like" on public.feed_comment_likes;
create policy "Everyone can take back their own comment like" on public.feed_comment_likes for delete to authenticated using ((select auth.uid()) = author_id);
drop policy if exists "Active staff only" on public.feed_comment_likes;
create policy "Active staff only" on public.feed_comment_likes as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- ---------- a like answers the tag ----------

create or replace function public.trg_like_answers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_like record;
  v_post uuid; v_comment uuid; -- exactly the words liked: the post itself, or one comment
begin
  if tg_op = 'INSERT' then v_like := new; else v_like := old; end if;
  if tg_table_name = 'feed_likes' then v_post := v_like.post_id; else v_comment := v_like.comment_id; end if;

  if tg_op = 'INSERT' then
    update feed_mentions m set answered_at = v_like.created_at, seen_at = coalesce(m.seen_at, v_like.created_at)
     where m.profile_id = v_like.author_id and m.answered_at is null
       and (m.comment_id = v_comment or (m.post_id = v_post and m.comment_id is null));
  else
    update feed_mentions m set answered_at = null
     where m.profile_id = v_like.author_id and m.answered_at = v_like.created_at
       and m.created_at > now() - interval '60 days'
       and (m.comment_id = v_comment or (m.post_id = v_post and m.comment_id is null))
       and not exists (select 1 from feed_comments c
                        where c.post_id = m.post_id and c.author_id = m.profile_id and c.created_at > m.created_at);
  end if;
  return null;
exception when others then
  raise warning 'trigger % failed: %', tg_name, sqlerrm; -- the like itself still goes through
  return null;
end $$;
revoke execute on function public.trg_like_answers() from public, anon, authenticated;
grant execute on function public.trg_like_answers() to service_role;

drop trigger if exists like_answers on public.feed_likes;
create trigger like_answers after insert or delete on public.feed_likes
  for each row execute function public.trg_like_answers();
drop trigger if exists like_answers on public.feed_comment_likes;
create trigger like_answers after insert or delete on public.feed_comment_likes
  for each row execute function public.trg_like_answers();

-- ---------- a reply after a like still reaches the person who asked ----------
-- as in 20270224000000, only which tags count is different: those this is the first reply to
create or replace function public.trg_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_post feed_posts%rowtype; v_name text; v_job text; v_link text; v_asker uuid;
begin
  select * into v_post from feed_posts where id = new.post_id;
  select full_name into v_name from profiles where id = new.author_id;
  v_job := notif_job_label(v_post.project_id);
  -- the post and the comment, so the feed opens there (js/feed.js reads both)
  v_link := case when v_post.project_id is not null then '/project.html?id=' || v_post.project_id || '&tab=feed&post=' else '/home.html?post=' end
    || new.post_id || '&comment=' || new.id;
  perform create_notification(v_post.author_id, 'comment',
    coalesce(v_name, 'Someone') || ' commented on your post' || case when v_job is not null then ' on ' || v_job else '' end,
    new.message, v_link, new.author_id, 'comment:' || new.id);
  for v_asker in
    select distinct coalesce(c.author_id, v_post.author_id)
      from feed_mentions m left join feed_comments c on c.id = m.comment_id
     where m.post_id = new.post_id and m.profile_id = new.author_id
       and m.created_at < new.created_at
       and m.answered_at is distinct from m.created_at -- cleared by the once-only part of 20270224000000
       and (m.answered_at is null or m.answered_at > new.created_at - interval '7 days') -- closed long ago: this is about something else
       and not exists (select 1 from feed_comments e
                        where e.post_id = new.post_id and e.author_id = new.author_id and e.id <> new.id
                          and e.created_at > m.created_at)
  loop
    if v_asker is distinct from v_post.author_id then
      perform create_notification(v_asker, 'comment',
        coalesce(v_name, 'Someone') || ' replied to your tag' || case when v_job is not null then ' on ' || v_job else '' end,
        new.message, v_link, new.author_id, 'comment:' || new.id);
    end if;
  end loop;
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_comment() from public, anon, authenticated;
grant execute on function public.trg_notify_comment() to service_role;
