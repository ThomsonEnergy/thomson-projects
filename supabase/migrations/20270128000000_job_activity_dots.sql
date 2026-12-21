-- Item 160 (21 Dec 2026, Cooper): new activity dots and days quiet on the Pipeline board and the
-- Jobs and Quotes lists (js/job-activity.js reads job_activity; js/job-seen.js on the job page
-- writes job_views). Safe to run twice.
--
--  * job_views: when each person last opened each job, one row per person and job. Each person
--    reads and writes only their own rows (the job page upserts its row when it opens). The first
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
  profile_id uuid not null references public.profiles(id) on delete cascade,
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

alter table public.company_settings
  add column if not exists pipeline_quiet_days jsonb not null default '{"lead": 2, "draft_quote": 3, "quote_sent": 3, "quote_approved": 2, "deposit_paid": 3, "awaiting_action": 3, "awaiting_client_action": 5, "ready_to_book": 3, "job_not_complete": 7, "client_handover": 3, "ready_to_invoice": 2, "awaiting_payment": 7}'::jsonb
    check (jsonb_typeof(pipeline_quiet_days) = 'object');

comment on column public.company_settings.pipeline_quiet_days is
  'Item 160: business days a job may sit in each pipeline stage with nothing happening, by stage key. A stage not listed has no limit.';

-- ---------- job_activity ----------

create or replace function public.job_activity(p_ids uuid[])
returns table (
  project_id uuid,
  new_count int,
  client_new boolean,
  items jsonb,
  last_activity_at timestamptz,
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
  if v_me is null or v_joined is null then raise exception 'Log in first.'; end if;
  if cardinality(p_ids) > 1000 then raise exception 'Ask for 1000 jobs or fewer at a time.'; end if;

  return query
  with
  -- What counts as new from the activity log: the action, whether it was the client (client) or
  -- just worth a look (other), and the job tab its line opens. To change what counts, change a line
  -- here. Left out on purpose: stage moves (the column shows them), bookings, timesheets, AI
  -- summaries, PO and stock moves, what we sent (quotes, invoices, reminders), portal views.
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
      ('job_not_complete', 'other', 'summary'),
      ('site_report', 'other', 'summary'),
      ('documents_uploaded', 'other', 'documents'),
      ('job_details_changed', 'other', 'details'),
      ('site_changed', 'other', 'details'), -- nothing logs it yet: the job card logs a new site as job_details_changed
      ('booking_cancelled', 'other', 'schedule')
  ),
  -- The jobs asked for, each with when I last opened it.
  jobs as (
    select pr.id, pr.created_at, pr.pipeline_stage, pr.pipeline_stage_changed_at,
           coalesce(jv.seen_at, greatest(pr.created_at, v_joined)) as seen
      from projects pr
      left join job_views jv on jv.profile_id = v_me and jv.project_id = pr.id
     where pr.id = any (p_ids)
  ),
  -- A. The activity log, done by someone else (or by no one: webhooks and the portal log no person).
  log_new as (
    -- a "client" action logged by one of us (Mark declined on the job) is only worth a look
    select j.id as job_id, case when al.changed_by is null then c.kind else 'other' end as kind,
           left(btrim(regexp_replace(al.description, '\s+', ' ', 'g')), 200) as line,
           al.created_at as happened_at, c.tab
      from jobs j
      join activity_log al on al.entity_type = 'project' and al.entity_id = j.id and al.created_at > j.seen
      join counted c on c.action = al.action
     where al.changed_by is distinct from v_me
       and (al.action <> 'service_booking' or al.description like 'Booking questions answered%')
  ),
  -- B. An email in on one of the job's conversations that still waits on us: not Done, the newest
  -- message is theirs, and nobody has emailed them since (answered_at, item 80). So it clears for
  -- everyone the moment anyone replies. One line per conversation, from its newest email in.
  mail_new as (
    select j.id as job_id,
           case when l.kind = 'client' then 'client' else 'other' end as kind,
           case l.kind when 'client' then 'Client emailed: '
                       when 'supplier' then 'Supplier emailed: '
                       when 'materials_quote' then 'Supplier emailed: '
                       else 'Email in: ' end
             || left(coalesce(nullif(btrim(e.subject), ''), nullif(btrim(t.subject), ''), '(no subject)'), 200) as line,
           e.sent as happened_at,
           'emails' as tab
      from jobs j
      join email_job_links l on l.project_id = j.id
      join email_threads t on t.id = l.thread_id
      cross join lateral (
        select em.subject, coalesce(em.sent_at, em.created_at) as sent
          from emails em
         where em.thread_id = t.id and em.direction = 'inbound'
         order by coalesce(em.sent_at, em.created_at) desc
         limit 1
      ) e
     where t.is_done is not true and t.last_direction = 'inbound' and t.answered_at is null
       and e.sent > j.seen
  ),
  -- C. A feed post or comment on the job that tags me, by someone else, not yet marked seen
  -- (ordinary feed posts give no dot, Cooper 21 Dec 2026). The message on one line, cut at 80.
  tag_new as (
    select j.id as job_id,
           'other' as kind,
           coalesce(au.full_name, 'Someone') || ' tagged you'
             || case when m.msg = '' then ''
                     when length(m.msg) > 80 then ': ' || rtrim(left(m.msg, 80)) || '...'
                     else ': ' || m.msg end as line,
           fm.created_at as happened_at,
           'feed' as tab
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
  new_items as (
    select x.job_id, x.kind, x.line, x.happened_at, x.tab,
           row_number() over (partition by x.job_id order by x.happened_at desc, x.kind) as rn
      from (
        select a.job_id, a.kind, a.line, a.happened_at, a.tab from log_new a
        union all
        select b.job_id, b.kind, b.line, b.happened_at, b.tab from mail_new b
        union all
        select c.job_id, c.kind, c.line, c.happened_at, c.tab from tag_new c
      ) x
  ),
  new_by_job as (
    select n.job_id,
           count(*)::int as n_new,
           bool_or(n.kind = 'client') as any_client,
           jsonb_agg(jsonb_build_object('kind', n.kind, 'text', n.line, 'at', n.happened_at, 'tab', n.tab)
                     order by n.happened_at desc, n.kind) filter (where n.rn <= 3) as newest
      from new_items n
     group by n.job_id
  ),
  -- When anything at all last happened on the job, by anyone (me too): an activity log line other
  -- than a portal view or a quote running out, an email in or out on its conversations, a feed
  -- post or comment, a clock-on, a move to another column; else when the job was made. Materialized:
  -- worked out once a job.
  quiet as materialized (
    select j.id as job_id, j.pipeline_stage,
           greatest(
             j.created_at,
             j.pipeline_stage_changed_at,
             (select al.created_at from activity_log al
               where al.entity_type = 'project' and al.entity_id = j.id
                 and al.action not in ('portal_view', 'quote_expired')
               order by al.created_at desc limit 1),
             (select max(coalesce(em.sent_at, em.created_at))
                from email_job_links l join emails em on em.thread_id = l.thread_id
               where l.project_id = j.id),
             (select max(fp.created_at) from feed_posts fp where fp.project_id = j.id),
             (select max(fc.created_at)
                from feed_posts fp join feed_comments fc on fc.post_id = fp.id
               where fp.project_id = j.id),
             (select max(te.clock_in) from time_entries te where te.project_id = j.id)
           ) as last_at
      from jobs j
  ),
  -- Each stage's limit; a value that is not a number counts as no limit.
  limits as (
    select s.key as stage,
           case when jsonb_typeof(s.value) = 'number' then (s.value::text)::numeric end as days
      from company_settings cs
     cross join lateral jsonb_each(cs.pipeline_quiet_days) s
     where cs.id = 1
  )
  select q.job_id,
         coalesce(nb.n_new, 0),
         coalesce(nb.any_client, false),
         coalesce(nb.newest, '[]'::jsonb),
         q.last_at,
         d.days::int,
         case when lim.days between 0 and 1000 then round(lim.days)::int end
    from quiet q
    left join new_by_job nb on nb.job_id = q.job_id
    left join limits lim on lim.stage = q.pipeline_stage
    -- Business days after the (Sydney) day of the last activity, up to and including today:
    -- Monday to Friday, public holidays skipped. 0 when something happened today.
    cross join lateral (
      select case when f.day >= v_today then 0
                  else ((v_today - f.day) / 7) * 5
                       + (select count(*) from generate_series(1, (v_today - f.day) % 7) g(i)
                           where extract(isodow from f.day + g.i) < 6)
                       - (select count(distinct h.holiday_date) from public_holidays h
                           where h.holiday_date > f.day and h.holiday_date <= v_today
                             and extract(isodow from h.holiday_date) < 6)
             end as days
        from (select (q.last_at at time zone 'Australia/Sydney')::date as day) f
    ) d;
end;
$$;

revoke execute on function public.job_activity(uuid[]) from public, anon;
grant execute on function public.job_activity(uuid[]) to authenticated;
