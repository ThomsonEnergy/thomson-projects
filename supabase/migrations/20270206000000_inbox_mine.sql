-- Item 161 (22 Dec 2026, Cooper): Inbox > Mine, the conversations a person is handling. Safe to run twice.
--
--  * company_settings.email_follow_up_days: how many working days a client can be quiet before their
--    row in Mine turns orange with "Follow up" (Settings > Email Agent, js/settings-inbox.js).
--  * A closed job closes its conversations: when a job is archived, or a quote is declined or runs out,
--    by any page or worker, the emails tagged to it (and to the quote it came from, with that quote's
--    other options) are marked Done, so they leave Mine by themselves and stay on the Emails tab.
--    Left open: a conversation also tagged to anything still going (email_project_open), and a client
--    email nobody has answered that is in Priority or not sorted yet, so a question is never filed away.
--    Approving a quote closes nothing: its job carries on. A client who writes again reopens the
--    conversation (gmail-sync.js), as today. TEops only: the email is not archived in Gmail.
--  * Taken back out of Archived (Extend on a quote, a job moved back): the conversations it closed
--    come back. email_threads.closed_with_project_id says which.
--  * Once, for the jobs and quotes already closed: the same rule on the conversations somebody is
--    handling. backups.email_threads_closed_20270206 keeps the ones it changed and how they were.

alter table public.company_settings add column if not exists email_follow_up_days integer not null default 3;
alter table public.company_settings drop constraint if exists company_settings_email_follow_up_days_check;
alter table public.company_settings add constraint company_settings_email_follow_up_days_check check (email_follow_up_days between 1 and 30);
comment on column public.company_settings.email_follow_up_days is
  'Item 161: working days a client can be quiet before Inbox > Mine says Follow up.';

alter table public.email_threads add column if not exists closed_with_project_id uuid;
create index if not exists email_threads_closed_with_project_id_idx on public.email_threads (closed_with_project_id);
comment on column public.email_threads.closed_with_project_id is
  'Item 161: the job or quote whose closing marked this conversation Done, so taking it out of Archived brings it back. No foreign key: a second link from email_threads to projects breaks the embeds between them.';

-- A quote with every option of it. The options hang off the main quote, or off the approved one once
-- settle_quote_options has run.
create or replace function public.quote_family(p_quote uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select f.id from projects q join projects f on f.id = coalesce(q.alternative_of, q.id) or f.alternative_of = coalesce(q.alternative_of, q.id)
  where q.id = p_quote
$$;
revoke execute on function public.quote_family(uuid) from public, anon, authenticated;

-- Is there still something going on this job or quote? Not archived, or an archived quote where it, or
-- another option of it, was approved and that job is not finished (or is about to be made).
create or replace function public.email_project_open(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from projects p where p.id = p_project and p.pipeline_stage is distinct from 'archived')
    or exists (
      select 1 from projects p, quote_family(p.id) f join projects q on q.id = f
      left join projects j on j.source_quote_id = q.id
      where p.id = p_project and p.job_number is null and q.status = 'approved' and j.pipeline_stage is distinct from 'archived')
$$;
revoke execute on function public.email_project_open(uuid) from public, anon, authenticated;

-- The conversations that can be closed with this job or quote (none while anything on them is open).
create or replace function public.threads_closing_with(p_project uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id from email_threads t
  where not t.is_done and not t.is_supplier_bill
    and not (coalesce(t.section, 'priority') = 'priority' and t.last_direction is not distinct from 'inbound' and t.answered_at is null)
    and t.id in (
      select l.thread_id from email_job_links l
      where l.project_id = p_project
         or l.project_id in (select quote_family(p.source_quote_id) from projects p where p.id = p_project))
    and not exists (select 1 from email_job_links l where l.thread_id = t.id and email_project_open(l.project_id))
$$;
revoke execute on function public.threads_closing_with(uuid) from public, anon, authenticated;

create or replace function public.close_threads_of_closed_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pipeline_stage = 'archived' then
    if new.status = 'declined' or (new.job_number is not null and new.status is distinct from 'merged') then
      update email_threads set is_done = true, is_read = true, closed_with_project_id = new.id
      where id in (select threads_closing_with(new.id));
    end if;
  else
    update email_threads set is_done = false, closed_with_project_id = null
    where closed_with_project_id = new.id and is_done;
  end if;
  return new;
exception when others then
  -- tidying emails never stops a job being archived or a quote declined
  raise warning 'close_threads_of_closed_job failed: %', sqlerrm;
  return new;
end $$;
revoke execute on function public.close_threads_of_closed_job() from public, anon, authenticated;

drop trigger if exists projects_close_threads on public.projects;
create trigger projects_close_threads
  after update of pipeline_stage on public.projects
  for each row
  when ((new.pipeline_stage = 'archived') is distinct from (old.pipeline_stage = 'archived'))
  execute function public.close_threads_of_closed_job();

-- Once: conversations somebody is handling whose jobs and quotes are all closed already.
create schema if not exists backups;
do $$
begin
  if to_regclass('backups.email_threads_closed_20270206') is not null then return; end if;
  create table backups.email_threads_closed_20270206 as
    select distinct on (t.id) t.id, t.is_done, t.is_read, p.id as project_id, now() as closed_at
    from projects p cross join lateral threads_closing_with(p.id) x(id) join email_threads t on t.id = x.id
    where p.pipeline_stage = 'archived' and t.assigned_to is not null
      and (p.status = 'declined' or (p.job_number is not null and p.status is distinct from 'merged'))
    order by t.id, (p.job_number is not null) desc;
  update email_threads t set is_done = true, is_read = true, closed_with_project_id = b.project_id
  from backups.email_threads_closed_20270206 b where b.id = t.id;
end $$;
