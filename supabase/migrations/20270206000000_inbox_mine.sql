-- Item 161 (22 Dec 2026, Cooper): Inbox > Mine, the conversations a person is handling. Safe to run twice.
--
--  * company_settings.email_follow_up_days: how many working days a client can be quiet before their
--    row in Mine turns orange with "Follow up" (Settings > Email Agent, js/settings-inbox.js).
--  * A closed job closes its conversations: when a job is archived, or a quote is declined, by any
--    page or worker, the emails tagged to it are marked Done, so they leave Mine by themselves and stay on
--    the job's Emails tab. Left open: a conversation also tagged to another job or quote that is still
--    open, and (a job being archived) a client email in Priority nobody has answered yet, so a
--    question is never filed away unread. An approved quote is archived too, but its job carries on,
--    so nothing closes then. A client who writes again reopens the conversation (gmail-sync.js), as
--    today. TEops only: the email is not archived in Gmail.
--  * Once, for the jobs and quotes already closed: the same rule on the conversations somebody is
--    handling. backups.email_threads_closed_20270206 keeps the ones it changed and how they were.

alter table public.company_settings add column if not exists email_follow_up_days integer not null default 3;
alter table public.company_settings drop constraint if exists company_settings_email_follow_up_days_check;
alter table public.company_settings add constraint company_settings_email_follow_up_days_check check (email_follow_up_days between 1 and 30);
comment on column public.company_settings.email_follow_up_days is
  'Item 161: working days a client can be quiet before Inbox > Mine says Follow up.';

create or replace function public.close_threads_of_closed_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from 'declined' and (new.job_number is null or new.status = 'merged') then return new; end if;
  update email_threads t set is_done = true, is_read = true
  where not t.is_done and not t.is_supplier_bill
    and exists (select 1 from email_job_links l where l.thread_id = t.id and l.project_id = new.id)
    and not exists (select 1 from email_job_links l join projects p on p.id = l.project_id
                    where l.thread_id = t.id and l.project_id <> new.id and p.pipeline_stage is distinct from 'archived')
    and (new.status = 'declined'
         or not (t.section is not distinct from 'priority' and t.last_direction is not distinct from 'inbound' and t.answered_at is null));
  return new;
exception when others then
  -- tidying emails never stops a job being archived or a quote declined
  raise warning 'close_threads_of_closed_job failed: %', sqlerrm;
  return new;
end $$;
revoke execute on function public.close_threads_of_closed_job() from public, anon, authenticated;

drop trigger if exists projects_close_threads on public.projects;
create trigger projects_close_threads
  after update of pipeline_stage, status on public.projects
  for each row
  when (new.pipeline_stage = 'archived' and old.pipeline_stage is distinct from 'archived')
  execute function public.close_threads_of_closed_job();

-- Once: conversations somebody is handling whose jobs and quotes are all closed already.
create schema if not exists backups;
do $$
begin
  if to_regclass('backups.email_threads_closed_20270206') is not null then return; end if;
  create table backups.email_threads_closed_20270206 as
    select t.id, t.is_done, t.is_read, now() as closed_at
    from email_threads t
    where t.assigned_to is not null and not t.is_done and not t.is_supplier_bill
      and exists (select 1 from email_job_links l join projects p on p.id = l.project_id
                  where l.thread_id = t.id and p.pipeline_stage = 'archived'
                    and (p.status = 'declined' or (p.job_number is not null and p.status is distinct from 'merged')))
      and not exists (select 1 from email_job_links l join projects p on p.id = l.project_id
                      where l.thread_id = t.id and p.pipeline_stage is distinct from 'archived')
      and not (t.section is not distinct from 'priority' and t.last_direction is not distinct from 'inbound' and t.answered_at is null);
  update email_threads t set is_done = true, is_read = true
  from backups.email_threads_closed_20270206 b where b.id = t.id;
end $$;
