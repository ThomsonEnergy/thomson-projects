-- Two crew lists on every job (backlog 201, Cooper, 23 Dec 2026). Safe to run twice.
--
--  * job_tasks.task_type takes a new value, 'leaving': the "Before you leave" list (gear to pack).
--    A piece of gear for a task is a subtask with that value. No task already there is changed.
--  * A next visit task (backlog 142) now takes its subtasks with it onto the open and new jobs at the
--    address: the work goes in as onsite (it was prejob), its gear as leaving. Gear always goes over
--    open, even when it is ticked on the first job (it was packed for that visit and has to be packed
--    again); a step of the work goes over only while it is still open. One added or moved under the
--    task later goes onto its open copies too. A job never gets the same line twice.
--  * Subtasks always have their main task's for_next_visit, so a page that leaves next visit tasks out
--    leaves their gear out as well.
--  * Ticking: the main task is still ticked everywhere at once. Gear and steps are ticked job by job.
--    When the main task finishes the copies on other jobs, what is still open under those copies is
--    ticked first (a task with an open subtask cannot be ticked), and unticking it opens those again.
--
-- Same triggers as before (20270114000000_next_visit_open_jobs.sql), only what they run changes.
-- carry_next_visit_tasks() is not touched: it calls offer_next_visit_task, which brings the subtasks.

alter table public.job_tasks
  drop constraint if exists job_tasks_task_type_check,
  add constraint job_tasks_task_type_check check (task_type in ('quote', 'prejob', 'leaving', 'onsite', 'handover'));

-- Set when the database copies a subtask and never changed, so where people move the copy or the
-- original later (or that the original was deleted) makes no difference to how it is ticked.
alter table public.job_tasks add column if not exists source_is_subtask boolean not null default false;
comment on column public.job_tasks.source_is_subtask is 'Item 201: a copy of a next visit task''s subtask (source_task_id is that subtask). It is ticked on its own job only.';

-- ---------- copying ----------

-- Puts a next visit task's subtasks under its open copies, where they are not on that job yet.
-- p_subtask_id: just that one (added or moved there later); p_only_project: just that job.
create or replace function public.offer_next_visit_subtasks(p_task_id uuid, p_subtask_id uuid default null, p_only_project uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.job_tasks (project_id, parent_task_id, description, notes, task_type, sort_order, source_task_id, source_is_subtask, created_by)
  select c.project_id,
         coalesce(c.parent_task_id, c.id), -- a copy moved under another task: beside it, tasks are only one level deep
         s.description, s.notes,
         case when s.task_type = 'leaving' then 'leaving' else 'onsite' end,
         s.sort_order, s.id, true, s.created_by
  from public.job_tasks t
  join public.job_tasks s on s.parent_task_id = t.id
  join public.job_tasks c on c.source_task_id = t.id and not c.source_is_subtask
  join public.projects p on p.id = c.project_id
  left join public.job_tasks above on above.id = c.parent_task_id
  where t.id = p_task_id
    and t.for_next_visit and not t.completed
    and (p_subtask_id is null or s.id = p_subtask_id)
    and (p_only_project is null or p.id = p_only_project)
    and (s.task_type = 'leaving' or not s.completed)
    and not c.completed and not coalesce(above.completed, false)
    and p.merged_into_project_id is null
    and p.pipeline_stage not in ('archived', 'complete')
    and not exists (select 1 from public.job_tasks x where x.source_task_id = s.id and x.project_id = c.project_id)
  order by s.sort_order nulls last, s.created_at;
end $$;
revoke execute on function public.offer_next_visit_subtasks(uuid, uuid, uuid) from public, anon, authenticated;

-- One copy of a next-visit task onto every open job at its site that does not have it yet, then its
-- subtasks. p_only_project: just that job (a job being made or moved to the site); null for every job.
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
         t.notes, 'onsite', t.id, t.created_by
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
  perform public.offer_next_visit_subtasks(p_task_id, null, p_only_project);
end $$;
revoke execute on function public.offer_next_visit_task(uuid, uuid) from public, anon, authenticated;

-- A next-visit task added (or moved into Next visit): onto the open jobs already at that site. A
-- subtask added or moved under one: onto its open copies. The page saves a new task and its subtasks
-- in one go, so either may be looked at first: whichever comes second finds the work already done.
create or replace function public.job_tasks_offer_next_visit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_flag boolean := new.for_next_visit;
begin
  -- Subtasks have their main task's flag: this one first, then any under it.
  if new.parent_task_id is not null then
    v_flag := coalesce((select m.for_next_visit from public.job_tasks m where m.id = new.parent_task_id), v_flag);
    update public.job_tasks set for_next_visit = v_flag where id = new.id and for_next_visit <> v_flag;
  end if;
  update public.job_tasks set for_next_visit = v_flag where parent_task_id = new.id and for_next_visit <> v_flag;

  -- A copy made here is not passed on: its original goes to every job itself, and two jobs could swap it for ever.
  if v_flag and new.parent_task_id is not null
     and ((tg_op = 'INSERT' and not new.source_is_subtask) or (tg_op = 'UPDATE' and old.parent_task_id is distinct from new.parent_task_id)) then
    perform public.offer_next_visit_subtasks(new.parent_task_id, new.id);
  elsif v_flag and not new.completed and new.parent_task_id is null
     and (tg_op = 'INSERT' or not coalesce(old.for_next_visit, false) or old.parent_task_id is not null) then
    perform public.offer_next_visit_task(new.id);
  end if;
  return new;
end $$;
revoke execute on function public.job_tasks_offer_next_visit() from public, anon, authenticated;

-- ---------- ticking ----------

-- Ticking the original or any copy ticks the rest; unticking does the same the other way. A copied
-- subtask (source_is_subtask) follows nothing and nothing follows it: gear is packed job by job.
create or replace function public.job_tasks_tick_source()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src uuid := coalesce(case when not new.source_is_subtask then new.source_task_id end, case when new.for_next_visit then new.id end);
  r record;
begin
  if v_src is null or new.completed is not distinct from old.completed then
    return new;
  end if;
  if new.completed then
    -- What is still open under the others first, lowest first, or job_tasks_block_parent_tick refuses the save.
    for r in
      with recursive under as (
        select k.id, 1 as depth
        from public.job_tasks m
        join public.job_tasks k on k.parent_task_id = m.id and not k.completed
        where (m.id = v_src or (m.source_task_id = v_src and not m.source_is_subtask))
          and m.id <> new.id and not m.completed
        union all
        select k.id, u.depth + 1
        from under u
        join public.job_tasks k on k.parent_task_id = u.id and not k.completed
        where u.depth < 5
      )
      select id from under order by depth desc
    loop
      update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
        where id = r.id and not completed;
    end loop;
    update public.job_tasks set completed = true, completed_by = new.completed_by, completed_at = coalesce(new.completed_at, now())
      where (id = v_src or (source_task_id = v_src and not source_is_subtask)) and id <> new.id and not completed;
  else
    update public.job_tasks set completed = false, completed_by = null, completed_at = null
      where (id = v_src or (source_task_id = v_src and not source_is_subtask)) and id <> new.id and completed;
    -- A tick taken back also opens what that tick closed above (same person, same moment), so gear nobody
    -- packed is not left ticked. What someone ticked by hand stays ticked.
    update public.job_tasks k set completed = false, completed_by = null, completed_at = null
      from public.job_tasks m
      where k.parent_task_id = m.id
        and (m.id = v_src or (m.source_task_id = v_src and not m.source_is_subtask))
        and k.completed and k.completed_at = old.completed_at and k.completed_by is not distinct from old.completed_by;
  end if;
  return new;
end $$;
revoke execute on function public.job_tasks_tick_source() from public, anon, authenticated;
