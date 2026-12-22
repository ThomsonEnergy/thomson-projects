-- Item 162 (22 Dec 2026, Cooper; Nathan's idea): Urgent messages stay in front until Seen. Safe to run twice.
--
--  * Three ticks: feed_posts.urgent, chat_messages.urgent, job_tasks.urgent. An urgent post is for the
--    people tagged in it, an urgent chat message for the people mentioned (or the other person in a
--    one-to-one chat), an urgent task for the person it is given to. Nobody else is told.
--    When a repeating task is ticked done the next one is not urgent: it is not due yet.
--  * Each of those people gets one notifications row of kind 'urgent' INSTEAD of the ordinary tag, chat
--    or task one, so the phone buzzes once. It is a bell row, so it is pushed to the phone, a muted chat
--    does not stop it, and no notification setting turns it off. Its dedupe_key says what it is about:
--    urgent-post:<post>, urgent-chat:<message>, urgent-task:<task>:<person>.
--  * Seen is read_at: the Seen button (Home and the bell, js/urgent.js), writing back in that chat, or
--    ticking the task done. tidy_notifications() leaves unseen ones alone, however old.
--  * notifications.reminded_at: send-notifications.js pushes it once more an hour on, if not seen.
--  * urgent_seen(keys): who has seen what I sent. Only the sender's own.

alter table public.feed_posts add column if not exists urgent boolean not null default false;
alter table public.chat_messages add column if not exists urgent boolean not null default false;
alter table public.job_tasks add column if not exists urgent boolean not null default false;
alter table public.notifications add column if not exists reminded_at timestamptz;
comment on column public.notifications.reminded_at is 'Item 162: when an unseen urgent message was pushed the second time. Null: not yet.';

create index if not exists notifications_urgent_idx on public.notifications (user_id, created_at) where kind = 'urgent' and read_at is null;

-- ---------- feed ----------

-- The same function with one more input, so the old one goes first (two would be ambiguous). A page
-- loaded before the release still works: p_urgent is off unless sent.
drop function if exists public.create_feed_post(uuid, text, boolean, uuid[], uuid[]);
create or replace function public.create_feed_post(
  p_project_id uuid,
  p_message text,
  p_show_on_home boolean,
  p_tagged uuid[] default '{}',
  p_photo_ids uuid[] default '{}',
  p_urgent boolean default false
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_post uuid;
  v_message text := coalesce(btrim(p_message), '');
  v_photos uuid[] := coalesce(p_photo_ids, '{}');
  -- urgent is for the people tagged: with nobody else tagged it means nothing
  v_urgent boolean := coalesce(p_urgent, false)
    and exists (select 1 from unnest(coalesce(p_tagged, '{}')) t where t is distinct from auth.uid() and t is not null);
begin
  if v_me is null then raise exception 'Not logged in'; end if;
  if v_message = '' and cardinality(v_photos) = 0 then raise exception 'Write a message or add a photo'; end if;
  if cardinality(v_photos) > 0 and p_project_id is null then raise exception 'Photos can only be posted on a job feed'; end if;

  insert into feed_posts (author_id, message, project_id, show_on_home, urgent)
  values (v_me, v_message, p_project_id, case when p_project_id is null then true else coalesce(p_show_on_home, false) end, v_urgent)
  returning id into v_post;

  insert into feed_mentions (post_id, profile_id)
  select distinct v_post, t from unnest(coalesce(p_tagged, '{}')) t where t is not null;

  insert into feed_post_photos (post_id, photo_id, sort_order)
  select v_post, ph, min(ord)::int from unnest(v_photos) with ordinality as u(ph, ord) where ph is not null group by ph;

  return v_post;
end $$;
revoke execute on function public.create_feed_post(uuid, text, boolean, uuid[], uuid[], boolean) from public, anon;
grant execute on function public.create_feed_post(uuid, text, boolean, uuid[], uuid[], boolean) to authenticated;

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
  v_link := case when v_post.project_id is not null then '/project.html?id=' || v_post.project_id || '&tab=feed' else '/home.html' end;
  v_title := coalesce(v_name, 'Someone') || ' tagged you ' || case when new.comment_id is not null then 'in a comment' else 'in a post' end || case when v_job is not null then ' on ' || v_job else '' end;
  if v_post.urgent and new.comment_id is null then
    perform create_notification(new.profile_id, 'urgent', 'Urgent: ' || v_title, v_msg, v_link, v_actor, 'urgent-post:' || new.post_id);
  else
    perform create_notification(new.profile_id, 'tag', v_title, v_msg, v_link, v_actor, 'mention:' || new.id);
  end if;
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_mention() from public, anon, authenticated;
grant execute on function public.trg_notify_mention() to service_role;

-- ---------- tasks ----------

create or replace function public.trg_notify_task()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_name text; v_job text; v_link text; v_creator uuid; v_body text; v_given boolean; v_old_key text;
begin
  v_given := tg_op = 'INSERT' or old.assigned_to_user_id is distinct from new.assigned_to_user_id;

  -- an urgent task ticked done is Seen; given to someone else or no longer urgent, it leaves them
  if tg_op = 'UPDATE' and old.urgent and old.assigned_to_user_id is not null then
    v_old_key := 'urgent-task:' || old.id || ':' || old.assigned_to_user_id;
    if v_given or not new.urgent then
      delete from notifications where user_id = old.assigned_to_user_id and dedupe_key = v_old_key;
    elsif new.completed and not old.completed then
      update notifications set read_at = now() where user_id = old.assigned_to_user_id and dedupe_key = v_old_key and read_at is null;
    end if;
  end if;

  if new.assigned_to_user_id is not null and not new.completed
     and (v_given or (new.urgent and not old.urgent)) then
    select full_name into v_name from profiles where id = auth.uid();
    v_job := notif_job_label(new.project_id);
    v_link := case when new.meeting_id is not null then '/meetings.html?id=' || new.meeting_id
                   when new.project_id is not null then '/project.html?id=' || new.project_id
                   else '/tasks.html' end;
    v_body := new.description || case when v_job is not null then ' (' || v_job || ')' else '' end || case when new.due_date is not null then ' - due ' || to_char(new.due_date, 'Dy DD Mon') else '' end;
    if new.urgent then
      -- made urgent after it was given: the ordinary one has done its job
      update notifications set read_at = now()
      where user_id = new.assigned_to_user_id and dedupe_key = 'task:' || new.id || ':' || new.assigned_to_user_id and read_at is null;
      perform create_notification(new.assigned_to_user_id, 'urgent', 'Urgent: ' || coalesce(v_name, 'Someone') || ' gave you a task',
        v_body, v_link, auth.uid(), 'urgent-task:' || new.id || ':' || new.assigned_to_user_id);
    else
      perform create_notification(new.assigned_to_user_id, 'task_assigned', coalesce(v_name, 'Someone') || ' gave you a task',
        v_body, v_link, auth.uid(), 'task:' || new.id || ':' || new.assigned_to_user_id);
    end if;
  end if;

  if tg_op = 'UPDATE' and new.completed and not old.completed and new.meeting_id is not null then
    select created_by into v_creator from meetings where id = new.meeting_id;
    select full_name into v_name from profiles where id = coalesce(new.completed_by, auth.uid());
    perform create_notification(v_creator, 'followup_done',
      coalesce(v_name, 'Someone') || ' finished a meeting follow-up',
      new.description || ' - confirm it was followed up',
      '/meetings.html?id=' || new.meeting_id, coalesce(new.completed_by, auth.uid()), 'fu:' || new.id);
  end if;
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_task() from public, anon, authenticated;
grant execute on function public.trg_notify_task() to service_role;

-- ---------- team chat ----------

-- A direct message between two people, so an urgent message there needs no @mention.
create or replace function public.chat_is_one_to_one(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from chat_channels c where c.id = p_channel and c.kind = 'dm')
     and (select count(*) from chat_members m where m.channel_id = p_channel) = 2
$$;
revoke execute on function public.chat_is_one_to_one(uuid) from public, anon, authenticated;
grant execute on function public.chat_is_one_to_one(uuid) to service_role;

create or replace function public.trg_chat_message_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent chat_messages%rowtype;
begin
  if (select auth.uid()) is not null then
    new.is_bot := false;
    new.voice_transcript := null;
    new.ai_processed_at := null;
    new.ai_asked_at := null;
    new.tag_suggested_project_id := null;
    new.tag_rejected_project_ids := '{}';
    new.reply_count := 0;
    new.last_reply_at := null;
    new.edited_at := null;
    new.deleted_at := null;
    if new.project_id is not null then
      new.tagged_by := 'person';
      new.tagged_by_profile_id := (select auth.uid());
    else
      new.tagged_by := null;
      new.tagged_by_profile_id := null;
    end if;
  end if;
  if new.created_at is null or new.created_at > now() + interval '1 minute' or new.created_at < now() - interval '7 days' then
    new.created_at := now();
  end if;
  if new.parent_id is not null then
    select * into v_parent from chat_messages where id = new.parent_id;
    if not found or v_parent.channel_id <> new.channel_id then
      raise exception 'That reply belongs to a different chat';
    end if;
    if v_parent.parent_id is not null then
      new.parent_id := v_parent.parent_id;
    end if;
  end if;
  new.mention_ids := coalesce(array(select distinct x from unnest(new.mention_ids) x where x is not null), '{}');
  -- Urgent only counts when it is aimed at someone who gets it: a person mentioned who is in this
  -- chat, or the other person in a one-to-one chat. Never from Sparky.
  new.urgent := coalesce(new.urgent, false) and not new.is_bot and (
    exists (select 1 from profiles p where p.id = any (new.mention_ids) and p.active and p.id is distinct from new.author_id
      and (exists (select 1 from chat_members m where m.channel_id = new.channel_id and m.profile_id = p.id)
        or exists (select 1 from chat_channels c where c.id = new.channel_id and c.everyone)))
    or chat_is_one_to_one(new.channel_id));
  return new;
end $$;


create or replace function public.trg_chat_message_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chan chat_channels%rowtype;
  v_name text;
  v_title text;
  v_body text;
  v_link text;
  v_kind text;
  v_pair boolean;
  r record;
begin
  update chat_channels set last_message_at = greatest(coalesce(last_message_at, new.created_at), new.created_at) where id = new.channel_id;
  if new.parent_id is not null then
    update chat_messages set reply_count = reply_count + 1, last_reply_at = new.created_at where id = new.parent_id;
  end if;

  begin
    select * into v_chan from chat_channels where id = new.channel_id;
    v_pair := new.urgent and chat_is_one_to_one(new.channel_id);
    if new.is_bot then
      v_name := coalesce((select nullif(trim(ai_assistant_name), '') from company_settings where id = 1), 'Sparky');
    else
      select full_name into v_name from profiles where id = new.author_id;
    end if;
    v_name := coalesce(v_name, 'Someone');
    v_body := case
      when coalesce(trim(new.body), '') <> '' then new.body
      when new.attachments @> '[{"kind":"voice"}]' then 'Voice message'
      when new.attachments @> '[{"kind":"image"}]' then 'Photo'
      else 'File' end;
    v_link := '/chat.html?c=' || new.channel_id || case when new.parent_id is not null then '&t=' || new.parent_id else '' end || '&m=' || new.id;

    for r in
      select p.id, coalesce(m.muted, false) as muted
      from profiles p
      left join chat_members m on m.channel_id = new.channel_id and m.profile_id = p.id
      where p.active
        and p.id is distinct from new.author_id
        and (m.profile_id is not null or v_chan.everyone)
    loop
      if new.is_bot and not (r.id = any(new.mention_ids)) then continue; end if;
      if r.id = any(new.mention_ids) then
        v_kind := 'chat_mention';
      elsif v_chan.kind = 'dm' then
        v_kind := 'chat_dm';
      elsif new.parent_id is not null and exists (
        select 1 from chat_messages t
        where (t.id = new.parent_id or t.parent_id = new.parent_id) and t.author_id = r.id
      ) then
        v_kind := 'chat_reply';
      elsif new.parent_id is not null then
        continue;
      else
        v_kind := 'chat_message';
      end if;
      if r.muted and v_kind in ('chat_message', 'chat_reply') then continue; end if;

      v_title := case
        when v_chan.kind = 'dm' then v_name
        when v_kind = 'chat_mention' then v_name || ' mentioned you in #' || v_chan.name
        when v_kind = 'chat_reply' then v_name || ' replied in #' || v_chan.name
        else v_name || ' in #' || v_chan.name end;
      -- urgent: a bell row that stays until Seen, muted or not, instead of the ordinary chat one
      if new.urgent and (v_pair or r.id = any(new.mention_ids)) then
        perform create_notification(r.id, 'urgent', 'Urgent: ' || v_title, v_body, v_link, new.author_id, 'urgent-chat:' || new.id);
        continue;
      end if;
      perform create_notification(r.id, v_kind, v_title, v_body, v_link, new.author_id, 'chat:' || new.id);
    end loop;

    -- writing back in a chat counts as Seen for the urgent messages waiting on this person there
    -- (a minute's grace, the message carries the phone's clock)
    if not new.is_bot then
      update notifications set read_at = now()
      where user_id = new.author_id and kind = 'urgent' and read_at is null
        and link like '/chat.html?c=' || new.channel_id || '&%'
        and created_at <= new.created_at + interval '1 minute';
    end if;
  exception when others then
    raise warning 'chat notification trigger failed: %', sqlerrm;
  end;
  return new;
end $$;

revoke execute on function public.trg_chat_message_before_insert() from public, anon, authenticated;
revoke execute on function public.trg_chat_message_after_insert() from public, anon, authenticated;

-- ---------- who has seen it ----------

create or replace function public.urgent_seen(p_keys text[])
returns table (key text, profile_id uuid, full_name text, seen_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select n.dedupe_key, n.user_id, p.full_name, n.read_at
  from notifications n join profiles p on p.id = n.user_id
  where n.kind = 'urgent' and n.actor_id = (select auth.uid()) and n.dedupe_key = any (p_keys)
  order by n.read_at nulls last, p.full_name
$$;
revoke execute on function public.urgent_seen(text[]) from public, anon;
grant execute on function public.urgent_seen(text[]) to authenticated;

-- ---------- the bell's tidy up (20270108000000), now leaving urgent ones to their own rule ----------

create or replace function public.tidy_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := sydney_today();
  v_n integer;
  v_u integer;
begin
  with n as (
    select n.id, n.kind, n.user_id, n.created_at, n.dedupe_key k,
      split_part(n.dedupe_key, ':', 1) pfx,
      -- the first id in the key, whichever separator it uses
      (substring(n.dedupe_key from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))::uuid a,
      -- the second id (sched: and task: keys end with the person)
      (substring(n.dedupe_key from '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}.*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))::uuid b,
      -- the first date in the key
      (substring(n.dedupe_key from '(\d{4}-\d{2}-\d{2})'))::date d,
      -- reminders remade each run: which run they belong to
      case
        when n.dedupe_key ~ '^(book-remind|portal-ask-late|plan-slip|plan-confirm|plan-late):[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$' then 'morning'
        when n.dedupe_key ~ '^(lead-remind|callback-remind):[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$' then 'leads'
        when n.dedupe_key ~ '^ops_digest:\d{4}-\d{2}-\d{2}$' then 'digest'
        when n.dedupe_key ~ '^licence-admin-\d{4}-\d{2}-\d{2}$' then 'licence-admin'
      end run
    from notifications n
    where n.channel = 'bell' and n.kind <> 'urgent' and n.dedupe_key is not null
  ),
  runs as (
    select run, max(d) last_day from n where run is not null group by run
  ),
  gone as (
    select n.id from n left join runs r on r.run = n.run
    where
      -- 1. replaced: the run has been again since, and remade whatever still needs doing
      (n.run is not null and n.d < r.last_day)

      -- 2. resolved
      -- a booking in the next 3 days with the client not told
      or (n.pfx = 'book-remind' and not exists (select 1 from schedule_assignments sa where sa.project_id = n.a
            and sa.block_type in ('job', 'site_visit') and sa.client_informed_at is null and sa.assignment_date >= v_today))
      -- a client's ask for a date in the portal
      or (n.pfx = 'portal-ask-late' and not exists (select 1 from portal_booking_requests pr where pr.id = n.a and pr.answered_at is null and pr.withdrawn_at is null))
      or (n.pfx = 'portal-ask' and not exists (select 1 from portal_booking_requests pr where pr.project_id = n.a and pr.answered_at is null and pr.withdrawn_at is null))
      -- the client was told the dates after this was made, or the job has no plan any more
      or (n.pfx in ('plan-confirm', 'plan-slip') and not exists (select 1 from job_windows w where w.project_id = n.a and w.cost_centre_id is null
            and (w.client_confirmed_at is null or w.client_confirmed_at < n.created_at)))
      -- did not start: someone booked, clocked on or moved it
      or (n.pfx = 'plan-late' and (
            exists (select 1 from time_entries te where te.project_id = n.a)
            or exists (select 1 from schedule_assignments sa where sa.project_id = n.a and sa.block_type = 'job' and sa.assignment_date >= (n.created_at at time zone 'Australia/Sydney')::date)
            or exists (select 1 from job_windows w where w.project_id = n.a and w.cost_centre_id is null and w.start_date >= v_today)))
      -- book people: someone is booked, or the start has passed
      or (n.pfx = 'plan-book' and (n.d < v_today
            or exists (select 1 from schedule_assignments sa where sa.project_id = n.a and sa.block_type = 'job' and sa.assignment_date >= n.d)))
      -- order gear: a PO check, not worth a notification (owner, 10 Dec 2026)
      or n.pfx = 'plan-order'
      -- "quote a new system": the draft quote has gone out or been closed
      or (n.pfx = 'service-upgrade' and exists (select 1 from projects o join projects q on q.id = (o.service_state ->> 'upgrade_quote_id')::uuid
            where o.id = n.a and q.status <> 'draft'))
      -- a client asked through the portal: the quote went out, or the work is booked
      or (n.pfx = 'portal-request' and (
            exists (select 1 from projects p where p.id = n.a and p.sent_at is not null)
            or exists (select 1 from schedule_assignments sa where sa.project_id = n.a)))
      -- a client's message or note: someone on our side wrote back (or, below, a week on)
      or (n.pfx in ('portal-msg', 'portal-more') and exists (select 1 from job_client_messages m where m.project_id = n.a
            and m.author_id is not null and m.created_at > n.created_at))
      -- a booking: its day is over, or it was taken off this person
      or (n.pfx = 'sched' and not exists (select 1 from schedule_assignments sa where sa.id = n.a and sa.staff_id = n.b and sa.assignment_date >= v_today))
      -- a booking moved or cancelled: its day is over, or (cancelled) two days on
      or (n.pfx = 'sched-change' and (
            exists (select 1 from schedule_assignments sa where sa.id = n.a and sa.assignment_date < v_today)
            or (not exists (select 1 from schedule_assignments sa where sa.id = n.a) and n.created_at < now() - interval '2 days')))
      -- a task given to someone, or its reminder: ticked off, deleted or given to someone else
      or (n.pfx = 'task' and not exists (select 1 from job_tasks t where t.id = n.a and not t.completed and t.assigned_to_user_id = n.b))
      or (n.pfx = 'remind' and not exists (select 1 from job_tasks t where t.id = n.a and not t.completed))
      -- a website call request up for grabs: someone claimed it, or it is done
      or (n.pfx = 'callback' and n.kind <> 'call_reminder' and not exists (select 1 from callback_requests c where c.id = n.a
            and c.claimed_by is null and c.status = 'pending'))
      -- "call them at ...": done, or the day is over
      or (n.pfx = 'callback' and n.kind = 'call_reminder' and not exists (select 1 from callback_requests c where c.id = n.a
            and c.status = 'scheduled' and c.requested_date >= v_today))
      or (n.pfx = 'callback-remind' and not exists (select 1 from callback_requests c where c.id = n.a and c.status in ('pending', 'scheduled')))
      -- a lead: quoted, made a job, closed or deleted
      or (n.pfx in ('lead', 'staff-lead', 'referral', 'lead-remind') and not exists (select 1 from leads l where l.id = n.a
            and coalesce(l.status, 'new') = 'new' and not exists (select 1 from projects p where p.lead_id = l.id)))
      -- a supplier's quote: approved or denied
      or (n.pfx = 'supplier_quote' and not exists (select 1 from supplier_quotes s where s.id = n.a and s.approved_at is null and s.denied_at is null))
      -- "runs out in 3 days": the date has passed, or it was accepted, declined or extended
      or (n.k like 'quote-expiry-reminder-%' and (n.d < v_today or not exists (select 1 from projects p where p.id = n.a
            and p.status = 'sent' and p.valid_until = n.d)))
      or (n.k like 'variation-expiry-reminder-%' and (n.d < v_today or not exists (select 1 from job_variation_entries v where v.id = n.a
            and v.approval_status = 'sent' and v.valid_until = n.d)))
      -- "expired": extended (reopened), or a week on
      or (n.k like 'quote-expired-%' and (n.created_at < now() - interval '7 days'
            or exists (select 1 from projects p where p.id = n.a and p.status <> 'declined')))
      or (n.k like 'variation-expired-%' and (n.created_at < now() - interval '7 days'
            or exists (select 1 from job_variation_entries v where v.id = n.a and v.approval_status <> 'declined')))
      -- a licence running out: a new expiry date was saved, or a newer reminder for it came
      or (n.k like 'licence-expiry-%' and (
            not exists (select 1 from profile_licences pl where pl.id = n.a and pl.expiry_date = n.d)
            or exists (select 1 from notifications o where o.user_id = n.user_id and o.channel = 'bell'
              and o.dedupe_key like 'licence-expiry-' || n.a || '-%' and o.created_at > n.created_at)))
      -- asked to update a licence: done, or a week on
      or (n.k like 'licence-update-request-%' and (n.created_at < now() - interval '7 days'
            or not exists (select 1 from profile_licences pl where pl.id = n.a and pl.update_requested_at is not null)))
      -- a background worker stopped: it is working again
      or (n.pfx = 'agent_down' and not exists (select 1 from agent_tasks t where t.id = n.a and t.status = 'open'))

      -- 4. news a week old: everything else, except tags, comments and money owed
      or (n.created_at < now() - interval '7 days'
          and n.kind not in ('tag', 'comment')
          and n.pfx not in ('lead-reward-due', 'staff-bonus-due-admin')
          and n.run is null
          and n.pfx not in ('book-remind', 'portal-ask-late', 'portal-ask', 'plan-confirm', 'plan-slip', 'plan-late', 'plan-book',
                            'service-upgrade', 'portal-request', 'sched', 'task', 'remind', 'callback',
                            'callback-remind', 'lead', 'staff-lead', 'referral', 'lead-remind', 'supplier_quote', 'agent_down')
          and n.k !~ '^(quote|variation)-expiry-reminder-'
          and n.k !~ '^licence-expiry-')
  )
  delete from notifications where id in (select id from gone);
  get diagnostics v_n = row_count;

  -- Urgent messages (item 162) stay until Seen, however old. One goes only when what it is about has:
  -- the person untagged or the post deleted, the chat message deleted, the task done, deleted, given
  -- to someone else or no longer urgent.
  delete from notifications n
  using (select u.id, u.user_id, split_part(u.dedupe_key, ':', 1) pfx,
           (substring(u.dedupe_key from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))::uuid a
         from notifications u where u.kind = 'urgent') x
  where n.id = x.id and (
    (x.pfx = 'urgent-post' and not exists (select 1 from feed_mentions m where m.post_id = x.a and m.comment_id is null and m.profile_id = x.user_id))
    or (x.pfx = 'urgent-chat' and not exists (select 1 from chat_messages c where c.id = x.a and c.deleted_at is null))
    or (x.pfx = 'urgent-task' and not exists (select 1 from job_tasks t where t.id = x.a and t.urgent and not t.completed and t.assigned_to_user_id = x.user_id)));
  get diagnostics v_u = row_count;
  return v_n + v_u;
end $$;
revoke execute on function public.tidy_notifications() from public, anon, authenticated;
grant execute on function public.tidy_notifications() to service_role;
