-- Task lists on a job: Before you leave is read off the checklists by the AI (backlog 217, Cooper, 24 Dec 2026).
-- Safe to run twice.
--
--  * job_pack_reads: what the AI read off each checklist line, one row a line, and who packed it. Everyone on
--    staff reads it. Only the server writes what was found (job_pack_save); a person ticks with job_pack_tick.
--  * job_tasks.task_type loses 'leaving' (from item 201, never on the live site): its lines go to the list of the
--    task they are under, or On site. A next visit copy takes its open steps as onsite.
--  * job_tasks_order: the order of a list after a drag, all or nothing.
--  * The star goes: a starred line is put first in its list's order once. The column stays, unused.

-- ---------- what the AI read, and what is packed ----------
create table if not exists public.job_pack_reads (
  task_id uuid primary key references public.job_tasks(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  words text not null,
  things text[] not null default '{}',
  whole boolean not null default false,
  packed_by uuid references public.profiles(id) on delete set null,
  packed_at timestamptz,
  read_at timestamptz not null default now()
);
comment on table public.job_pack_reads is 'Item 217: the gear the AI found in one checklist line (job_tasks), for Before you leave. words: the line as it was read, so a changed line is read again. things: empty when there is nothing to pack. whole: the line is only gear, so it is not work done (left out of the invoice words).';
create index if not exists job_pack_reads_project_id_idx on public.job_pack_reads (project_id);
create index if not exists job_pack_reads_packed_by_idx on public.job_pack_reads (packed_by);

alter table public.job_pack_reads enable row level security;
revoke all on public.job_pack_reads from public, anon, authenticated;
grant select on public.job_pack_reads to authenticated;
grant all on public.job_pack_reads to service_role;
drop policy if exists "Staff read what to pack" on public.job_pack_reads;
create policy "Staff read what to pack" on public.job_pack_reads for select to authenticated using (true);
drop policy if exists "Active staff only" on public.job_pack_reads;
create policy "Active staff only" on public.job_pack_reads as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- The server saves what was read: [{ task_id, words, things, whole }]. A line deleted or changed while it was
-- being read is left out (the next look reads it). New words take the packed mark off; the same words keep it.
create or replace function public.job_pack_save(p_rows jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.job_pack_reads as r (task_id, project_id, words, things, whole)
  select t.id, t.project_id, x.words,
         coalesce(array(select jsonb_array_elements_text(x.things)), '{}'), coalesce(x.whole, false)
  from jsonb_to_recordset(p_rows) as x(task_id uuid, words text, things jsonb, whole boolean)
  join public.job_tasks t on t.id = x.task_id and t.description = x.words
  where t.project_id is not null
  on conflict (task_id) do update set
    project_id = excluded.project_id, words = excluded.words, things = excluded.things, whole = excluded.whole, read_at = now(),
    packed_by = case when r.words = excluded.words then r.packed_by end,
    packed_at = case when r.words = excluded.words then r.packed_at end;
$$;
revoke execute on function public.job_pack_save(jsonb) from public, anon, authenticated;
grant execute on function public.job_pack_save(jsonb) to service_role;

-- A tick on Before you leave: packed, by the person asking, now. It never ticks the checklist line itself.
create or replace function public.job_pack_tick(p_task uuid, p_packed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_active_staff() then
    raise exception 'Not signed in';
  end if;
  update public.job_pack_reads
    set packed_by = case when p_packed then auth.uid() end, packed_at = case when p_packed then now() end
    where task_id = p_task and things <> '{}';
  if not found then
    raise exception 'That line has changed. Open the page again.';
  end if;
end $$;
revoke execute on function public.job_pack_tick(uuid, boolean) from public, anon;
grant execute on function public.job_pack_tick(uuid, boolean) to authenticated;

-- ---------- the order of a list ----------
-- p_ids: every line of one list in its new order. All of one job (or none) and under one task (or none).
-- Runs as the person asking, so job_tasks' own rules decide what they may change.
create or replace function public.job_tasks_order(p_ids uuid[])
returns void
language plpgsql
set search_path = public
as $$
declare
  v_places integer;
  v_done integer;
begin
  select count(distinct (coalesce(project_id::text, ''), coalesce(parent_task_id::text, ''))) into v_places
  from public.job_tasks where id = any (p_ids);
  if v_places > 1 then
    raise exception 'Those lines are not all on one list';
  end if;
  update public.job_tasks t set sort_order = o.place
  from (select x.id, min(x.place)::integer as place from unnest(p_ids) with ordinality as x(id, place) group by x.id) o
  where t.id = o.id;
  get diagnostics v_done = row_count;
  if v_done <> (select count(distinct id) from unnest(p_ids) as id) then
    raise exception 'A line on this list was deleted. Open the page again.';
  end if;
end $$;
revoke execute on function public.job_tasks_order(uuid[]) from public, anon;
grant execute on function public.job_tasks_order(uuid[]) to authenticated;

-- ---------- lines already there ----------
do $$ begin
  -- A line changing list makes the database look at its job's stage again: not wanted for a tidy up
  alter table public.job_tasks disable trigger job_tasks_sync_stage;
  update public.job_tasks t set task_type = case when p.id is null or p.for_next_visit or p.task_type = 'leaving' then 'onsite' else p.task_type end
    from public.job_tasks g left join public.job_tasks p on p.id = g.parent_task_id
    where g.id = t.id and t.task_type = 'leaving';
  alter table public.job_tasks enable trigger job_tasks_sync_stage;
end $$;

alter table public.job_tasks
  drop constraint if exists job_tasks_task_type_check,
  add constraint job_tasks_task_type_check check (task_type in ('quote', 'prejob', 'onsite', 'handover'));

-- Starred lines first, once: every list that has one is numbered as it stands today. Then no line is starred, so
-- running this again changes nothing.
with lists as (
  select id, starred, row_number() over w as place, bool_or(starred) over (partition by project_id, parent_task_id) as has_star
  from public.job_tasks
  window w as (partition by project_id, parent_task_id order by starred desc, sort_order nulls last, created_at, id)
)
update public.job_tasks t set sort_order = l.place, starred = false
from lists l where l.id = t.id and l.has_star;

-- ---------- next visit ----------
-- As in 20270216000000, without the gear list: the steps still open go over, all as onsite.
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
         s.description, s.notes, 'onsite', s.sort_order, s.id, true, s.created_by
  from public.job_tasks t
  join public.job_tasks s on s.parent_task_id = t.id
  join public.job_tasks c on c.source_task_id = t.id and not c.source_is_subtask
  join public.projects p on p.id = c.project_id
  left join public.job_tasks above on above.id = c.parent_task_id
  where t.id = p_task_id
    and t.for_next_visit and not t.completed
    and (p_subtask_id is null or s.id = p_subtask_id)
    and (p_only_project is null or p.id = p_only_project)
    and not s.completed
    and not c.completed and not coalesce(above.completed, false)
    and p.merged_into_project_id is null
    and p.pipeline_stage not in ('archived', 'complete')
    and not exists (select 1 from public.job_tasks x where x.source_task_id = s.id and x.project_id = c.project_id)
  order by s.sort_order nulls last, s.created_at;
end $$;
revoke execute on function public.offer_next_visit_subtasks(uuid, uuid, uuid) from public, anon, authenticated;
