-- Next visit tasks (backlog 142). Something seen on site that is for next time (the Ruuvi tags
-- need new batteries) is added on the job's Tasks tab under "Next visit", with its photos. It
-- is not work for this job, so it never counts as an open task here. When a job is next
-- created at the same address (same saved site, or the same address typed a little
-- differently), the database copies it onto that job as a prejob task "From J7122: ...",
-- whatever made the job (quote approval, + New job, portal, price list job, ServiceM8 import).
-- Ticking the copy ticks the original, so it never carries again. A copy left open on a job
-- that is finished, archived or merged away lets it carry to the job after that.
-- Safe to run twice.

alter table public.job_tasks add column if not exists for_next_visit boolean not null default false;
-- The task it was copied from. A plain id, not a second key to job_tasks (that would break the
-- parent_task_id embeds); a deleted original simply leaves nothing to tick or show photos of.
alter table public.job_tasks add column if not exists source_task_id uuid;
create index if not exists job_tasks_source_task_id_idx on public.job_tasks (source_task_id);
create index if not exists job_tasks_open_next_visit_idx on public.job_tasks (project_id) where for_next_visit and not completed;

-- One address in a form that ignores case, commas, spaces and a trailing "Australia".
create or replace function public.site_address_key(p_address text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
           regexp_replace(lower(coalesce(p_address, '')), '[,\s]*australia\s*$', ''),
           '[^a-z0-9]', '', 'g');
$$;

-- Copies the site's open next-visit tasks onto a job: when it is made, when it gets its job
-- number, or when its address or saved site changes.
create or replace function public.carry_next_visit_tasks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := public.site_address_key(new.client_address);
begin
  if new.job_number is null or new.merged_into_project_id is not null
     or new.pipeline_stage in ('archived', 'complete') then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.job_number is not null
     and old.client_site_id is not distinct from new.client_site_id
     and public.site_address_key(old.client_address) = v_key then
    return new;
  end if;
  if v_key = '' and new.client_site_id is null then
    return new;
  end if;

  insert into public.job_tasks (project_id, description, notes, task_type, source_task_id, created_by)
  select new.id,
         'From ' || coalesce('J' || p.job_number, 'Q' || p.quote_number, 'an earlier job') || ': ' || t.description,
         t.notes, 'prejob', t.id, t.created_by
  from public.job_tasks t
  join public.projects p on p.id = t.project_id
  where t.for_next_visit
    and not t.completed
    and t.parent_task_id is null
    and p.id <> new.id
    and ((new.client_site_id is not null and p.client_site_id = new.client_site_id)
         or (v_key <> '' and public.site_address_key(p.client_address) = v_key))
    and not exists (
      select 1 from public.job_tasks c
      join public.projects cp on cp.id = c.project_id
      where c.source_task_id = t.id
        and (c.project_id = new.id
             or (not c.completed and cp.merged_into_project_id is null
                 and cp.pipeline_stage not in ('archived', 'complete'))));
  return new;
end $$;
revoke execute on function public.carry_next_visit_tasks() from public, anon;

drop trigger if exists projects_carry_next_visit_tasks on public.projects;
create trigger projects_carry_next_visit_tasks
  after insert or update of job_number, pipeline_stage, client_address, client_site_id on public.projects
  for each row execute function public.carry_next_visit_tasks();

-- Ticking a carried copy ticks the original (and its subtasks); unticking it opens it again.
create or replace function public.job_tasks_tick_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source_task_id is null or new.completed is not distinct from old.completed then
    return new;
  end if;
  if new.completed then
    update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
      where parent_task_id = new.source_task_id and not completed;
    update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
      where id = new.source_task_id and not completed;
  else
    update public.job_tasks set completed = false, completed_by = null, completed_at = null
      where id = new.source_task_id and completed;
  end if;
  return new;
end $$;
revoke execute on function public.job_tasks_tick_source() from public, anon;

drop trigger if exists job_tasks_tick_source on public.job_tasks;
create trigger job_tasks_tick_source
  after update of completed on public.job_tasks
  for each row execute function public.job_tasks_tick_source();
