-- Next visit tasks reach jobs that already exist (backlog 142, owner 15 Dec 2026: "also check
-- if there is other jobs already at that address then add it to their visit"). A next-visit
-- task now goes onto every open job at the same site or address straight away, as well as
-- onto any job made there later. Ticking it anywhere (the original or any copy) ticks it
-- everywhere; unticking a copy opens them all again. Safe to run twice.

-- One copy of a next-visit task onto every open job at its site that does not have it yet.
-- p_only_project: just that job (a job being made or moved to the site); null for every job.
create or replace function public.offer_next_visit_task(p_task_id uuid, p_only_project uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.job_tasks (project_id, description, notes, task_type, source_task_id, created_by)
  select p.id,
         'From ' || coalesce('J' || src.job_number, 'Q' || src.quote_number, 'an earlier job') || ': ' || t.description,
         t.notes, 'prejob', t.id, t.created_by
  from public.job_tasks t
  join public.projects src on src.id = t.project_id
  join public.projects p on p.id <> src.id
  where t.id = p_task_id
    and t.for_next_visit and not t.completed and t.parent_task_id is null
    and (p_only_project is null or p.id = p_only_project)
    and p.job_number is not null and p.merged_into_project_id is null
    and p.pipeline_stage not in ('archived', 'complete')
    and ((p.client_site_id is not null and p.client_site_id = src.client_site_id)
         or (public.site_address_key(p.client_address) <> ''
             and public.site_address_key(p.client_address) = public.site_address_key(src.client_address)))
    and not exists (select 1 from public.job_tasks c where c.source_task_id = t.id and c.project_id = p.id);
end $$;
revoke execute on function public.offer_next_visit_task(uuid, uuid) from public, anon;

-- A job made at a site, given its job number, or moved to a site: every open next-visit task there.
create or replace function public.carry_next_visit_tasks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text := public.site_address_key(new.client_address);
  r record;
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
  for r in
    select t.id from public.job_tasks t join public.projects p on p.id = t.project_id
    where t.for_next_visit and not t.completed and t.parent_task_id is null and p.id <> new.id
      and ((new.client_site_id is not null and p.client_site_id = new.client_site_id)
           or (v_key <> '' and public.site_address_key(p.client_address) = v_key))
  loop
    perform public.offer_next_visit_task(r.id, new.id);
  end loop;
  return new;
end $$;
revoke execute on function public.carry_next_visit_tasks() from public, anon;

-- A next-visit task added (or moved into Next visit): onto the open jobs already at that site.
create or replace function public.job_tasks_offer_next_visit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.for_next_visit and not new.completed and new.parent_task_id is null
     and (tg_op = 'INSERT' or not coalesce(old.for_next_visit, false) or old.parent_task_id is not null) then
    perform public.offer_next_visit_task(new.id);
  end if;
  return new;
end $$;
revoke execute on function public.job_tasks_offer_next_visit() from public, anon;

drop trigger if exists job_tasks_offer_next_visit on public.job_tasks;
create trigger job_tasks_offer_next_visit
  after insert or update of for_next_visit, parent_task_id on public.job_tasks
  for each row execute function public.job_tasks_offer_next_visit();

-- Ticking the original or any copy ticks the rest; unticking does the same the other way.
create or replace function public.job_tasks_tick_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src uuid := coalesce(new.source_task_id, case when new.for_next_visit then new.id end);
begin
  if v_src is null or new.completed is not distinct from old.completed then
    return new;
  end if;
  if new.completed then
    update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
      where parent_task_id = v_src and not completed;
    update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
      where (id = v_src or source_task_id = v_src) and id <> new.id and not completed;
  else
    update public.job_tasks set completed = false, completed_by = null, completed_at = null
      where (id = v_src or source_task_id = v_src) and id <> new.id and completed;
  end if;
  return new;
end $$;
revoke execute on function public.job_tasks_tick_source() from public, anon;

-- Next-visit tasks added before this went live: onto the open jobs already at their site.
do $$
declare r record;
begin
  for r in select id from public.job_tasks where for_next_visit and not completed and parent_task_id is null loop
    perform public.offer_next_visit_task(r.id);
  end loop;
end $$;
