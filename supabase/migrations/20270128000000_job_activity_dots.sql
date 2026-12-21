-- Item 160 (21 Dec 2026, Cooper): new activity dots and days quiet on the Pipeline board and the
-- Jobs and Quotes lists (js/job-activity.js reads job_activity; js/job-seen.js on the job page
-- writes job_views). Safe to run twice.
--
--  * job_views: when each person last opened each job, one row per person and job. Each person
--    reads and writes only their own rows (the job page calls job_seen when it opens). The first
--    time this runs, every active person is marked as having seen every job (archived ones too,
--    since the Jobs and Quotes lists show those), so nobody starts with dots everywhere. A job
--    someone has never opened counts from when the job, or their login, was made.
--  * projects.pipeline_stage_changed_at: when the job last moved column, stamped by a trigger, so a
--    move counts as something happening.
--  * company_settings.pipeline_quiet_days: how many business days a job may sit in each pipeline
--    stage with nothing happening, by stage key. A stage not in it has no limit (Job Booked and
--    Complete wait on a date).
--  * job_activity(job ids): one row per job for the person asking. The dot: what someone else did
--    since they last opened the job (how many, whether the client did something, the newest three
--    as one line each with the job tab it opens). The badge: business days since anything at all
--    happened on the job, and its stage's limit. Security definer so everyone sees the same quiet
--    days (installers cannot read other people's time entries); it returns only times, counts and
--    short lines from rows every logged-in person can already read.

-- ---------- job_views ----------

create table if not exists public.job_views (
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (profile_id, project_id)
);
-- the primary key covers profile_id
create index if not exists job_views_project_id_idx on public.job_views (project_id);

revoke all on public.job_views from public, anon, authenticated;
grant select, insert, update on public.job_views to authenticated;

alter table public.job_views enable row level security;
drop policy if exists "People read their own job views" on public.job_views;
create policy "People read their own job views" on public.job_views for select to authenticated
  using (profile_id = (select auth.uid()));
drop policy if exists "People add their own job views" on public.job_views;
create policy "People add their own job views" on public.job_views for insert to authenticated
  with check (profile_id = (select auth.uid()));
drop policy if exists "People update their own job views" on public.job_views;
create policy "People update their own job views" on public.job_views for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- The job page calls this when it opens: the time comes from the server, never the device's clock.
-- Runs as the person, so the own-rows policies above apply.
create or replace function public.job_seen(p_project_id uuid) returns void
language sql
security invoker
set search_path = public
as $$
  insert into job_views (project_id) values (p_project_id)
  on conflict (profile_id, project_id) do update set seen_at = now();
$$;
revoke execute on function public.job_seen(uuid) from public, anon;
grant execute on function public.job_seen(uuid) to authenticated;

-- Day one: every active person has seen every job. Only while the table is empty, so running this
-- again never clears a dot.
insert into public.job_views (profile_id, project_id, seen_at)
select p.id, pr.id, now()
  from public.profiles p
 cross join public.projects pr
 where p.active
   and not exists (select 1 from public.job_views)
on conflict do nothing;

-- ---------- when a job last changed column ----------
-- A move on the Pipeline board (or an automatic one) writes no activity log line, so without this a
-- job moved on after a quiet spell would land red in its new column. Stamped by a trigger, so every
-- move counts, from the board, the job page or the database. It runs after aaa_guard_projects_writes
-- (triggers fire by name), so the guard never sees it as a change a field role made.

alter table public.projects add column if not exists pipeline_stage_changed_at timestamptz;

create or replace function public.stamp_pipeline_stage_changed_at() returns trigger
language plpgsql set search_path = public
as $$
begin
  new.pipeline_stage_changed_at := now();
  return new;
end $$;

drop trigger if exists stamp_pipeline_stage_changed_at on public.projects;
create trigger stamp_pipeline_stage_changed_at before update of pipeline_stage on public.projects
  for each row when (old.pipeline_stage is distinct from new.pipeline_stage)
  execute function public.stamp_pipeline_stage_changed_at();

-- ---------- days quiet limits ----------

-- Each value a whole number of days from 0 to 1000, so job_activity reads it as it is.
alter table public.company_settings
  add column if not exists pipeline_quiet_days jsonb not null default '{"lead": 2, "draft_quote": 3, "quote_sent": 3, "quote_approved": 2, "deposit_paid": 3, "awaiting_action": 3, "awaiting_client_action": 5, "ready_to_book": 3, "job_not_complete": 7, "client_handover": 3, "ready_to_invoice": 2, "awaiting_payment": 7}'::jsonb
    constraint company_settings_pipeline_quiet_days_check check (
      jsonb_typeof(pipeline_quiet_days) = 'object'
      and not jsonb_path_exists(pipeline_quiet_days, '$.* ? (@.type() != "number" || @ < 0 || @ > 1000 || @ != @.floor())')
    );

comment on column public.company_settings.pipeline_quiet_days is
  'Item 160: business days a job may sit in each pipeline stage with nothing happening, by stage key. A stage not listed has no limit.';

-- ---------- job_activity ----------

-- dropped first: an earlier draft on staging returned one more column
drop function if exists public.job_activity(uuid[]);

create function public.job_activity(p_ids uuid[])
returns table (
  project_id uuid,
  new_count int,
  client_new boolean,
  items jsonb,
  quiet_days int,
  quiet_limit int
)
language plpgsql
stable
security definer
set search_path = public
-- many small index lookups: compiling it (JIT, on for big plans) costs more than it saves
set jit = off
as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
  v_joined timestamptz;
  v_today date := sydney_today();
begin
  select pf.created_at into v_joined from profiles pf where pf.id = v_me and pf.active;
  if v_joined is null then raise exception 'Log in first.'; end if;
  if cardinality(p_ids) > 1000 then raise exception 'Ask for 1000 jobs or fewer at a time.'; end if;

  return query
  with
  -- What counts as new from the activity log: the action, whether it was the client (client) or
  -- just worth a look (other), and the job tab its line opens (where the work is done; the job's
  -- own activity panels place lines with jobActivityTab() in supabase-client.js). To change what
  -- counts, change a line here. Left out on purpose: stage moves (the column shows them), bookings,
  -- timesheets, AI summaries, PO and stock moves, what we sent (quotes, invoices, reminders),
  -- portal views.
  counted (action, kind, tab) as (
    values
      ('client_message', 'client', 'emails'),
      ('portal_request', 'client', 'emails'),
      ('portal_request_more', 'client', 'emails'),
      ('client_files', 'client', 'documents'),
      ('client_asked_date', 'client', 'schedule'),
      ('time_offer_picked', 'client', 'schedule'),
      ('quote_declined', 'client', 'quote'),
      ('variation_declined', 'client', 'variations'),
      ('service_booking', 'client', 'summary'), -- only "Booking questions answered ...", see log_new
      ('invoice_paid', 'other', 'invoices'),
      ('deposit_in_xero', 'other', 'invoices'),
      ('variation_logged', 'other', 'variations'),
      ('variation_recorded', 'other', 'variations'),
      ('variation_approved', 'other', 'variations'),
      ('supplier_quote_received', 'other', 'supplier-quotes'),
      ('task_added', 'other', 'summary'),
      ('task_completed', 'other', 'summary'),
      ('job_complete', 'other', 'summary'),
      ('job_not_complete', 'other', 'schedule'),
      ('site_report', 'other', 'summary'),
      ('documents_uploaded', 'other', 'documents'),
      ('job_details_changed', 'other', 'details'),
      ('booking_cancelled', 'other', 'schedule')
  ),
  -- The jobs asked for, each with when I last opened it and its stage's quiet limit.
  jobs as (
    select pr.id, pr.created_at, pr.pipeline_stage_changed_at,
           coalesce(jv.seen_at, greatest(pr.created_at, v_joined)) as seen,
           (select (cs.pipeline_quiet_days ->> pr.pipeline_stage)::numeric::int
              from company_settings cs where cs.id = 1) as quiet_limit
      from projects pr
      left join job_views jv on jv.profile_id = v_me and jv.project_id = pr.id
     where pr.id = any (p_ids)
  ),
  new_items as (
    -- A. The activity log, done by someone else (or by no one: webhooks and the portal log no
    -- person). A "client" action logged by one of us (Mark declined on the job) is only worth a look.
    select j.id as job_id, case when al.changed_by is null then c.kind else 'other' end as kind,
           btrim(regexp_replace(al.description, '\s+', ' ', 'g')) as line,
           al.created_at as happened_at, c.tab
      from jobs j
      join activity_log al on al.entity_type = 'project' and al.entity_id = j.id and al.created_at > j.seen
      join counted c on c.action = al.action
     where al.changed_by is distinct from v_me
       and (al.action <> 'service_booking' or al.description like 'Booking questions answered%')
    union all
    -- B. One of the job's conversations still waiting on us: not Done, the newest email is theirs
    -- and nobody has emailed them since (answered_at, item 80), so it clears for everyone the
    -- moment anyone replies.
    select j.id,
           case when l.kind = 'client' then 'client' else 'other' end,
           case when l.kind = 'client' then 'Client emailed: '
                when l.kind in ('supplier', 'materials_quote') then 'Supplier emailed: '
                else 'Email in: ' end || coalesce(nullif(btrim(t.subject), ''), '(no subject)'),
           t.last_message_at,
           'emails'
      from jobs j
      join email_job_links l on l.project_id = j.id
      join email_threads t on t.id = l.thread_id
     where t.is_done is not true and t.last_direction = 'inbound' and t.answered_at is null
       -- when the newest one reached TEops, not its Date: Gmail is read every 5 minutes, so an
       -- email dated before I opened the job can still arrive after
       and (select max(e.created_at) from emails e
             where e.thread_id = t.id and e.direction = 'inbound') > j.seen
    union all
    -- C. A feed post or comment on the job that tags me, by someone else, not yet marked seen
    -- (ordinary feed posts give no dot, Cooper 21 Dec 2026). The message on one line, cut at 80.
    select j.id,
           'other',
           coalesce(au.full_name, 'Someone') || ' tagged you'
             || case when m.msg = '' then ''
                     when length(m.msg) > 80 then ': ' || rtrim(left(m.msg, 80)) || '...'
                     else ': ' || m.msg end,
           fm.created_at,
           'feed'
      from feed_mentions fm
      join feed_posts fp on fp.id = fm.post_id
      join jobs j on j.id = fp.project_id
      left join feed_comments fc on fc.id = fm.comment_id
      left join profiles au on au.id = coalesce(fc.author_id, fp.author_id)
     cross join lateral (select btrim(regexp_replace(coalesce(fc.message, fp.message, ''), '\s+', ' ', 'g')) as msg) m
     where fm.profile_id = v_me and fm.seen_at is null
       and (fm.comment_id is null or fc.id is not null)
       and coalesce(fc.author_id, fp.author_id) is distinct from v_me
       and fm.created_at > j.seen
  ),
  -- How many, whether the client did anything, and the newest three as one line each.
  new_by_job as (
    select n.job_id,
           count(*)::int as n_new,
           bool_or(n.kind = 'client') as any_client,
           to_jsonb((array_agg(jsonb_build_object('kind', n.kind, 'text', left(n.line, 200), 'at', n.happened_at, 'tab', n.tab)
                               order by n.happened_at desc, n.kind))[1:3]) as newest
      from new_items n
     group by n.job_id
  )
  select j.id,
         coalesce(nb.n_new, 0),
         coalesce(nb.any_client, false),
         coalesce(nb.newest, '[]'::jsonb),
         q.days::int,
         j.quiet_limit
    from jobs j
    left join new_by_job nb on nb.job_id = j.id
    -- Days quiet, only for a stage with a limit: business days (Monday to Friday, public holidays
    -- skipped) after the Sydney day anything at all last happened on the job, by anyone (me too),
    -- up to and including today; 0 when something happened today. Anything: an activity log line
    -- other than a portal view or a quote or variation running out (the nightly sweep), an email in
    -- or out on its conversations, a
    -- feed post or comment, a clock-on, a move to another column; else when the job was made.
    left join lateral (
      select case when f.day >= v_today then 0
                  else ((v_today - f.day) / 7) * 5
                       + (select count(*) from generate_series(1, (v_today - f.day) % 7) g(i)
                           where extract(isodow from f.day + g.i) < 6)
                       - (select count(distinct h.holiday_date) from public_holidays h
                           where h.holiday_date > f.day and h.holiday_date <= v_today
                             and extract(isodow from h.holiday_date) < 6)
             end as days
        from (select (greatest(
                j.created_at,
                j.pipeline_stage_changed_at,
                (select al.created_at from activity_log al
                  where al.entity_type = 'project' and al.entity_id = j.id
                    and al.action not in ('portal_view', 'quote_expired', 'variation_expired')
                  order by al.created_at desc limit 1),
                (select max(t.last_message_at)
                   from email_job_links l join email_threads t on t.id = l.thread_id
                  where l.project_id = j.id),
                (select max(greatest(fp.created_at, fc.created_at))
                   from feed_posts fp left join feed_comments fc on fc.post_id = fp.id
                  where fp.project_id = j.id),
                (select max(te.clock_in) from time_entries te where te.project_id = j.id)
              ) at time zone 'Australia/Sydney')::date as day) f
       where j.quiet_limit is not null
    ) q on true;
end;
$$;

revoke execute on function public.job_activity(uuid[]) from public, anon;
grant execute on function public.job_activity(uuid[]) to authenticated;
