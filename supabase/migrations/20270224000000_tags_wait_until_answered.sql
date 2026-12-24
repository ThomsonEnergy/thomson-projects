-- Item 206: a tag waits until it is answered (Cooper, 24 Dec 2026).
--
-- Opening the feed used to take a tag off the person's Home, answered or not. Now:
--   * feed_mentions.answered_at: when the person answered. A comment by them on that post stamps their
--     open tags on it (trigger answer_tags); "No reply needed" on the tile stamps it from the page, under
--     the policy that is already there (a person's own rows only). seen_at keeps its meaning: opened,
--     and answering without opening stamps it too.
--   * tags_to_answer(): the tile on Home (js/home-tags.js), the person's own open tags, oldest first.
--   * tag_days(): the days a tag has waited, on the Sydney date, weekends and public holidays not
--     counted. The one place they are counted: tags_to_answer uses it, and the feed asks for it as
--     feed_mentions.waiting_days.
--   * trg_notify_comment also tells whoever tagged the writer, when the comment is what answers them.
--   * Once, when the column is added: everything counts as answered, except the questions of the last 60
--     days with no reply. A post they have liked counts as answered.
-- Safe to run twice: the once-only part runs only when the column is new.

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'feed_mentions' and column_name = 'answered_at') then
    return;
  end if;
  alter table public.feed_mentions add column answered_at timestamptz;

  with done as (
    select m.id,
           least(
             (select min(c.created_at) from public.feed_comments c
               where c.post_id = m.post_id and c.author_id = m.profile_id and c.created_at > m.created_at),
             (select l.created_at from public.feed_likes l
               where l.post_id = m.post_id and l.author_id = m.profile_id and m.comment_id is null)
           ) as at,
           m.created_at > now() - interval '60 days' and coalesce(t.message, p.message) like '%?%' as asks
      from public.feed_mentions m
      join public.feed_posts p on p.id = m.post_id
      left join public.feed_comments t on t.id = m.comment_id
  )
  -- answered_at = created_at: cleared here, nobody said they answered it (js/feed.js shows no tick)
  update public.feed_mentions m
     set answered_at = coalesce(d.at, m.created_at)
    from done d
   where d.id = m.id and (d.at is not null or not d.asks);
end $$;

comment on column public.feed_mentions.answered_at is
  'Item 206: when the tagged person answered (a comment on the post, a like, or No reply needed). Null: still waiting. Equal to created_at: cleared when the column was added.';

create index if not exists feed_mentions_waiting_idx on public.feed_mentions (profile_id, created_at) where answered_at is null;

-- ---------- how long it has waited ----------

create or replace function public.tag_days(p_from timestamptz)
returns integer
language sql
stable
set search_path = public
as $$
  select count(*)::int
    from generate_series((p_from at time zone 'Australia/Sydney')::date + 1, sydney_today(), interval '1 day') as d(day)
   where extract(isodow from d.day) < 6
     and not exists (select 1 from public_holidays h where h.holiday_date = d.day::date)
$$;
revoke execute on function public.tag_days(timestamptz) from public, anon;
grant execute on function public.tag_days(timestamptz) to authenticated;

-- read as a column: feed_mentions?select=waiting_days. Null once it is answered.
create or replace function public.waiting_days(m public.feed_mentions)
returns integer
language sql
stable
set search_path = public
as $$
  select case when m.answered_at is null then tag_days(m.created_at) end
$$;
revoke execute on function public.waiting_days(public.feed_mentions) from public, anon;
grant execute on function public.waiting_days(public.feed_mentions) to authenticated;

-- ---------- the tile ----------
-- The caller's own open tags, oldest first. Runs as the person, so the table policies do the checking.
-- An urgent one is on the red strip until it is Seen (item 162), so it is left out until then.
create or replace function public.tags_to_answer()
returns table (id uuid, post_id uuid, comment_id uuid, words text, who text, project jsonb, days integer)
language sql
stable
set search_path = public
as $$
  select m.id, m.post_id, m.comment_id, coalesce(c.message, p.message), w.full_name,
         case when j.id is not null then jsonb_build_object('id', j.id, 'name', j.name, 'job_number', j.job_number, 'quote_number', j.quote_number) end,
         tag_days(m.created_at)
    from feed_mentions m
    join feed_posts p on p.id = m.post_id
    left join feed_comments c on c.id = m.comment_id
    left join projects j on j.id = p.project_id
    left join profiles w on w.id = coalesce(c.author_id, p.author_id)
   where m.profile_id = (select auth.uid()) and m.answered_at is null
     and coalesce(c.author_id, p.author_id) is distinct from m.profile_id
     and not exists (select 1 from notifications n
                      where n.user_id = m.profile_id and n.kind = 'urgent' and n.read_at is null
                        and n.dedupe_key = case when m.comment_id is null then 'urgent-post:' || m.post_id else 'urgent-comment:' || m.comment_id end)
   order by m.created_at, m.id
$$;
revoke execute on function public.tags_to_answer() from public, anon;
grant execute on function public.tags_to_answer() to authenticated;

-- ---------- a comment answers the writer's own tags on that post ----------

create or replace function public.trg_answer_tags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- seen_at too: the job's "tagged you" dot (job_activity) goes with it
  update feed_mentions set answered_at = new.created_at, seen_at = coalesce(seen_at, new.created_at)
   where post_id = new.post_id and profile_id = new.author_id and answered_at is null;
  return new;
exception when others then
  raise warning 'trigger % failed: %', tg_name, sqlerrm; -- the comment itself still goes on
  return new;
end $$;
revoke execute on function public.trg_answer_tags() from public, anon, authenticated;
grant execute on function public.trg_answer_tags() to service_role;

drop trigger if exists answer_tags on public.feed_comments;
create trigger answer_tags after insert on public.feed_comments
  for each row execute function public.trg_answer_tags();

-- ---------- the person who asked hears back ----------
-- as in 20270218000000, and whoever is waiting on the writer's answer on this post is told too, once: only
-- the tags this very comment answered (answer_tags runs first, triggers go in name order). The same key for everyone: trg_notify_mention takes it away again when this comment also tags them.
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
     where m.post_id = new.post_id and m.profile_id = new.author_id and m.answered_at = new.created_at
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
