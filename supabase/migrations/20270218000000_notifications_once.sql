-- One notification per comment, and it opens at the comment (backlog item 209, 24 Dec 2026).
--   A comment on your own post that also tags you made two: "tagged you in a comment" and
--   "commented on your post". The tag one stays, the other goes. Someone with tags turned off
--   keeps the "commented on your post" one.
--   "commented on your post" now links to the comment, as the tag one already does (20270214000000).
--   Once: the old pairs are cleared, and old tag and comment notifications get the full link.
-- Safe to run twice.

create or replace function public.trg_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_post feed_posts%rowtype; v_name text; v_job text;
begin
  select * into v_post from feed_posts where id = new.post_id;
  select full_name into v_name from profiles where id = new.author_id;
  v_job := notif_job_label(v_post.project_id);
  perform create_notification(v_post.author_id, 'comment',
    coalesce(v_name, 'Someone') || ' commented on your post' || case when v_job is not null then ' on ' || v_job else '' end,
    new.message,
    -- the post and the comment, so the feed opens there (js/feed.js reads both)
    case when v_post.project_id is not null then '/project.html?id=' || v_post.project_id || '&tab=feed&post=' else '/home.html?post=' end
      || new.post_id || '&comment=' || new.id,
    new.author_id, 'comment:' || new.id);
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_comment() from public, anon, authenticated;
grant execute on function public.trg_notify_comment() to service_role;

create or replace function public.trg_notify_mention()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post feed_posts%rowtype; v_comment feed_comments%rowtype;
  v_actor uuid; v_msg text; v_name text; v_job text; v_link text; v_title text;
begin
  select * into v_post from feed_posts where id = new.post_id;
  if new.comment_id is not null then
    select * into v_comment from feed_comments where id = new.comment_id;
    v_actor := v_comment.author_id; v_msg := v_comment.message;
  else
    v_actor := v_post.author_id; v_msg := v_post.message;
  end if;
  select full_name into v_name from profiles where id = v_actor;
  v_job := notif_job_label(v_post.project_id);
  -- the post (and the comment) it is about, so the feed opens there (js/feed.js reads both)
  v_link := case when v_post.project_id is not null then '/project.html?id=' || v_post.project_id || '&tab=feed&post=' else '/home.html?post=' end
    || new.post_id || case when new.comment_id is not null then '&comment=' || new.comment_id else '' end;
  v_title := coalesce(v_name, 'Someone') || ' tagged you ' || case when new.comment_id is not null then 'in a comment' else 'in a post' end || case when v_job is not null then ' on ' || v_job else '' end;
  if v_comment.urgent then
    perform create_notification(new.profile_id, 'urgent', 'Urgent: ' || v_title, v_msg, v_link, v_actor, 'urgent-comment:' || new.comment_id);
  elsif v_post.urgent and new.comment_id is null then
    perform create_notification(new.profile_id, 'urgent', 'Urgent: ' || v_title, v_msg, v_link, v_actor, 'urgent-post:' || new.post_id);
  else
    perform create_notification(new.profile_id, 'tag', v_title, v_msg, v_link, v_actor, 'mention:' || new.id);
  end if;
  -- told once: a comment on the person's own post has already made "commented on your post"
  if new.comment_id is not null then
    delete from notifications c
     where c.user_id = new.profile_id and c.dedupe_key = 'comment:' || new.comment_id
       and exists (select 1 from notifications t where t.user_id = new.profile_id
                      and t.dedupe_key in ('mention:' || new.id, 'urgent-comment:' || new.comment_id));
  end if;
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_mention() from public, anon, authenticated;
grant execute on function public.trg_notify_mention() to service_role;

-- ---------- once: the old double ups ----------
delete from public.notifications c
 using public.feed_mentions m, public.notifications t
 where c.user_id = m.profile_id and c.dedupe_key = 'comment:' || m.comment_id
   and t.user_id = m.profile_id
   and t.dedupe_key in ('mention:' || m.id, 'urgent-comment:' || m.comment_id);

-- ---------- once: old notifications open at the post or comment too ----------
update public.notifications n
   set link = case when p.project_id is not null then '/project.html?id=' || p.project_id || '&tab=feed&post=' else '/home.html?post=' end
              || p.id || '&comment=' || c.id
  from public.feed_comments c
  join public.feed_posts p on p.id = c.post_id
 where n.dedupe_key = 'comment:' || c.id and n.link not like '%post=%';

update public.notifications n
   set link = case when p.project_id is not null then '/project.html?id=' || p.project_id || '&tab=feed&post=' else '/home.html?post=' end
              || p.id || coalesce('&comment=' || m.comment_id, '')
  from public.feed_mentions m
  join public.feed_posts p on p.id = m.post_id
 where n.dedupe_key = 'mention:' || m.id and n.link not like '%post=%';
