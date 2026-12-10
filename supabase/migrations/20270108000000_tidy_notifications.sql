-- Backlog 138: the bell shows only what still needs doing (owner, 10 Dec 2026: 254 on his bell).
-- tidy_notifications() deletes bell rows, for everyone who got them, once they no longer need anyone:
--   1. replaced: a reminder made every morning keeps only the newest run's rows
--   2. resolved, by anyone: the task ticked off, the client told, the lead taken, the quote answered
--   3. past their date: bookings, call reminders, "runs out in 3 days"
--   4. news a week old: kinds with nothing to act on
-- Tags, comments and money owed are never removed here: they stay until read (and go at 60 days).
-- Run every minute by netlify/functions/send-notifications.js. Reads the row's dedupe_key, which
-- carries the job, task, lead or quote id, so no new column. Safe to run twice.

create or replace function public.tidy_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := sydney_today();
  v_n integer;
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
    where n.channel = 'bell' and n.dedupe_key is not null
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
  return v_n;
end $$;
revoke execute on function public.tidy_notifications() from public, anon, authenticated;
grant execute on function public.tidy_notifications() to service_role;
