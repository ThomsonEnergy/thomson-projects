-- Item 187 (23 Dec 2026, Cooper): Urgent everywhere the team writes to each other. Safe to run twice.
-- Adds to item 162 (20270207000000_urgent_messages.sql), where the rules for urgent are written down.
--
--  * feed_comments.urgent: the comment goes in first, then its tags, so trg_notify_mention reads it
--    when each person is tagged. Dedupe key urgent-comment:<comment>. Someone tagged later, by an
--    edit, gets the urgent one too. The words are still all an edit can change (20270201000000).
--  * bug_report_comments.urgent and mention_ids: who a reply on Updates and ideas is for (the person
--    who made the report is ticked by the page). Each gets an ordinary 'tag' bell row, key
--    report-reply:<comment>, or an urgent one, key urgent-report:<comment>. A reply told nobody before.
--  * Meeting actions are job_tasks rows, so trg_notify_task already does them: nothing here.
--  * A tag's link now names the post and the comment, so it opens there.
--  * tidy_notifications(): the same function with the new keys.

alter table public.feed_comments add column if not exists urgent boolean not null default false;
alter table public.bug_report_comments add column if not exists urgent boolean not null default false;
alter table public.bug_report_comments add column if not exists mention_ids uuid[] not null default '{}';
comment on column public.bug_report_comments.mention_ids is 'Item 187: who the reply is for. Each gets a notification.';

-- ---------- feed: the 20270207000000 function, now with the comment ----------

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
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_mention() from public, anon, authenticated;
grant execute on function public.trg_notify_mention() to service_role;

-- ---------- replies on Updates and ideas ----------

create or replace function public.trg_notify_report_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.author_id); -- the login, never a name the page sent
  v_name text; v_report text; v_title text; v_link text; v_to uuid;
begin
  select title into v_report from bug_reports where id = new.report_id;
  select full_name into v_name from profiles where id = v_actor;
  v_title := coalesce(v_name, 'Someone') || ' replied on "' || left(coalesce(v_report, 'a report'), 120) || '"';
  v_link := '/bugs.html?id=' || new.report_id;
  for v_to in select distinct t from unnest(new.mention_ids) t where t is not null loop
    if new.urgent then
      perform create_notification(v_to, 'urgent', 'Urgent: ' || v_title, new.body, v_link, v_actor, 'urgent-report:' || new.id);
    else
      perform create_notification(v_to, 'tag', v_title, new.body, v_link, v_actor, 'report-reply:' || new.id);
    end if;
  end loop;
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $$;
revoke execute on function public.trg_notify_report_reply() from public, anon, authenticated;
grant execute on function public.trg_notify_report_reply() to service_role;

drop trigger if exists notify_report_reply on public.bug_report_comments;
create trigger notify_report_reply after insert on public.bug_report_comments
  for each row execute function public.trg_notify_report_reply();

-- ---------- the bell's tidy up: the 20270207000000 function, with the new keys ----------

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
      -- a reply on Updates and ideas: the reply or its report was deleted
      or (n.pfx = 'report-reply' and not exists (select 1 from bug_report_comments c where c.id = n.a))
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

  -- Urgent messages (items 162 and 187) stay until Seen, however old. One goes only when what it is
  -- about has: the person untagged or the post or comment deleted, the chat message or the reply
  -- deleted, the task done, deleted, given to someone else or no longer urgent.
  delete from notifications n
  using (select u.id, u.user_id, split_part(u.dedupe_key, ':', 1) pfx,
           (substring(u.dedupe_key from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))::uuid a
         from notifications u where u.kind = 'urgent') x
  where n.id = x.id and (
    (x.pfx = 'urgent-post' and not exists (select 1 from feed_mentions m where m.post_id = x.a and m.comment_id is null and m.profile_id = x.user_id))
    or (x.pfx = 'urgent-comment' and not exists (select 1 from feed_mentions m where m.comment_id = x.a and m.profile_id = x.user_id))
    or (x.pfx = 'urgent-report' and not exists (select 1 from bug_report_comments c where c.id = x.a and x.user_id = any (c.mention_ids)))
    or (x.pfx = 'urgent-chat' and not exists (select 1 from chat_messages c where c.id = x.a and c.deleted_at is null))
    or (x.pfx = 'urgent-task' and not exists (select 1 from job_tasks t where t.id = x.a and t.urgent and not t.completed and t.assigned_to_user_id = x.user_id)));
  get diagnostics v_u = row_count;
  return v_n + v_u;
end $$;
revoke execute on function public.tidy_notifications() from public, anon, authenticated;
grant execute on function public.tidy_notifications() to service_role;
