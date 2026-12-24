-- Backlog item 218, part 1: Complete is the checkpoint (Cooper, 24 Dec 2026).
--
-- The one person asked "How's the job?" cannot end their shift on a job until photos, the site report,
-- its materials, the tasks due by today and (on Complete) the paperwork are done or have a reason.
--
--  * job_wrapups: one row a job, day and person: Complete or Not complete, and when they answered.
--    job_wrapup_items: one row for each thing asked, done or the reason, and a task's old and new date.
--    Written only by the functions here. What is missing now is always worked out, never stored.
--  * clock_out_holds: the clock-out time first tapped, and the answers so far, while the lines are
--    filled in. One a shift, the person's own. Closing the app loses nothing. The shift stays open.
--  * projects.ccew_done_at / ccew_done_by: the CCEW was completed online (a tick, no file needed).
--  * is_tradesman(person): the job title says Electrician and not Apprentice, the same rule as
--    REQUIRED_LICENCES in js/supabase-client.js. Only a tradesman is asked for a CCEW: when anyone else
--    signs a job off it goes to the last tradesman who clocked on to it.
--  * job_wrapup_person(job, day): who answers for the job that day: its Thomson Energy site manager when
--    on site, else the highest site rank on site (ties: first clock-in). Packing and Travelling alone
--    do not count. job_wrapup_asks_me(job, day) is the same question for the caller, and also yes for a
--    job at the same site nobody has time on yet (item 219 shares the shift out after the clock-out).
--  * job_wrapup_state(job, day): what is there and what is not. Read by the checkpoint, and by save.
--  * clock_out_signoffs(shift, also): the jobs a shift still has to sign off: the job itself and any at the same
--    site they swapped to that day (item 219). The page and the lock both ask this, so they cannot differ.
--  * job_wrapups_save(day, jobs): the sign-off of one or more jobs, all or nothing. Refuses while
--    anything is missing with no reason. For each job (job_wrapup_save, not callable by itself): the
--    record, a new date for each task not done, the stage (Client Handover or Job Not Complete), the day
--    they are booked back, the CCEW tick and the Activity line. The clock-out itself is saved next.
--  * job_wrapups_owing(): the red bars: a day whose hours were typed in later and nobody signed off,
--    and a CCEW waiting on this tradesman.
--  * job_ccew_done(job), job_ccew_reason(job, reason): the CCEW answered from the bar.
--  * The lock: a trigger, checked at the end of the transaction, refuses to end the caller's own shift
--    while clock_out_signoffs gives a job. A stage change or a swap at the same site passes (the caller
--    is still clocked in when the transaction ends), and so does the office ending someone else's shift.
--    Hours typed in afterwards, and a shift forgotten on an earlier day, are never refused: they get the bar.
--    Off switch if it ever stops people clocking out (nothing is asked then, the bar asks afterwards):
--      update company_settings set signoff_lock = false where id = 1;
--  * site_reports_owing (20270121000000): a day signed off with a reason for no report no longer nags.
-- For the office (Admin, Finance, Sales):
--  * job_ready_state(job): one row for each thing, tick, amber (a reason was given), cross or wait: the
--    pill beside the job number. job_wrapups_missing(): the same for every job not invoiced yet that has
--    an amber or a cross nobody has explained: Home, "Not done as expected".
--  * job_wrapup_asks and job_wrapup_ask(): Ask posts in the job's Feed and tags the person. Only a written
--    reply answers that tag: trg_follow_up_needs_reply puts a like or No reply needed back to waiting, and
--    tags_to_answer says so (must_reply), so the tile offers neither.
--
-- No existing row is changed. No pay rule, price or stock. Safe to run twice.

-- ---------- settings ----------

alter table public.company_settings add column if not exists signoff_from date;
alter table public.company_settings add column if not exists signoff_lock boolean not null default true;
-- from tomorrow: the database changes a little before the pages do, and a page from before cannot ask
update public.company_settings set signoff_from = sydney_today() + 1 where id = 1 and signoff_from is null;
comment on column public.company_settings.signoff_from is 'Item 218: the first day a job is asked for its sign-off.';
comment on column public.company_settings.signoff_lock is 'Item 218: false lets everyone clock out with nothing asked, for an emergency. The red bar asks afterwards.';

alter table public.projects add column if not exists ccew_done_at timestamptz;
alter table public.projects add column if not exists ccew_done_by uuid;
comment on column public.projects.ccew_done_by is 'Item 218: the profile that ticked it. No foreign key: a second link from projects to profiles breaks every embed between them.';
comment on column public.projects.ccew_done_at is 'Item 218: when a tradesman ticked the CCEW as completed online. ccew_file_path is the copy, if there is one.';

-- ---------- tables ----------

create table if not exists public.job_wrapups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  day date not null,
  staff_id uuid not null references public.profiles(id),
  answer text not null check (answer in ('complete', 'not_complete')),
  answered_at timestamptz not null default now(),
  unique (project_id, day, staff_id)
);
comment on table public.job_wrapups is 'Item 218: a job signed off at clock-out, one a day and person. Written by job_wrapup_save only.';
create index if not exists idx_job_wrapups_staff_id on public.job_wrapups (staff_id, day);

create table if not exists public.job_wrapup_items (
  id uuid primary key default gen_random_uuid(),
  wrapup_id uuid not null references public.job_wrapups(id) on delete cascade,
  kind text not null check (kind in ('photos', 'report', 'materials', 'task', 'ccew', 'disconnect', 'reconnect')),
  task_id uuid references public.job_tasks(id) on delete set null,
  words text,
  done boolean not null default false,
  reason text,
  reason_by uuid references public.profiles(id),
  old_date date,
  new_date date,
  owed_by uuid references public.profiles(id)
);
comment on table public.job_wrapup_items is 'Item 218: each thing asked at a sign-off, done or the reason why not.';
comment on column public.job_wrapup_items.owed_by is 'The tradesman a CCEW went to, when someone who cannot do one signed the job off.';
create index if not exists idx_job_wrapup_items_wrapup_id on public.job_wrapup_items (wrapup_id);
create index if not exists idx_job_wrapup_items_task_id on public.job_wrapup_items (task_id);
create index if not exists idx_job_wrapup_items_reason_by on public.job_wrapup_items (reason_by);
create index if not exists idx_job_wrapup_items_owed_by on public.job_wrapup_items (owed_by);

create table if not exists public.job_wrapup_asks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  day date not null,
  person_id uuid not null references public.profiles(id),
  asked_by uuid not null references public.profiles(id),
  asked_at timestamptz not null default now(),
  about text[] not null default '{}',
  post_id uuid references public.feed_posts(id) on delete set null
);
comment on table public.job_wrapup_asks is 'Item 218: the office asked someone about a job day. Answered by their first written reply on the post, worked out, never stored.';
comment on column public.job_wrapup_asks.about is 'The lines asked about: photos, report, materials, ccew, disconnect, reconnect, or task:<id>.';
create index if not exists idx_job_wrapup_asks_project_id on public.job_wrapup_asks (project_id, day);
create index if not exists idx_job_wrapup_asks_person_id on public.job_wrapup_asks (person_id, day);
create index if not exists idx_job_wrapup_asks_asked_by on public.job_wrapup_asks (asked_by);
create index if not exists idx_job_wrapup_asks_post_id on public.job_wrapup_asks (post_id);

create table if not exists public.clock_out_holds (
  time_entry_id uuid primary key references public.time_entries(id) on delete cascade,
  staff_id uuid not null references public.profiles(id),
  out_at timestamptz not null,
  answers jsonb not null default '{}'::jsonb,
  moved_off uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
comment on table public.clock_out_holds is 'Item 218: the clock-out time first tapped, held while the sign-off is filled in.';
comment on column public.clock_out_holds.moved_off is 'Jobs whose whole time is being moved to another job at the site (item 219), so nobody signs them off.';
create index if not exists idx_clock_out_holds_staff_id on public.clock_out_holds (staff_id);

alter table public.job_wrapups enable row level security;
alter table public.job_wrapup_items enable row level security;
alter table public.job_wrapup_asks enable row level security;
alter table public.clock_out_holds enable row level security;
revoke all on public.job_wrapups, public.job_wrapup_items, public.job_wrapup_asks, public.clock_out_holds from public, anon, authenticated;
grant select on public.job_wrapups, public.job_wrapup_items, public.job_wrapup_asks to authenticated;
grant select, insert, update, delete on public.clock_out_holds to authenticated;
grant all on public.job_wrapups, public.job_wrapup_items, public.job_wrapup_asks, public.clock_out_holds to service_role;

drop policy if exists "Staff read sign-offs" on public.job_wrapups;
create policy "Staff read sign-offs" on public.job_wrapups for select to authenticated using (true);
drop policy if exists "Active staff only" on public.job_wrapups;
create policy "Active staff only" on public.job_wrapups as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

drop policy if exists "Staff read sign-off lines" on public.job_wrapup_items;
create policy "Staff read sign-off lines" on public.job_wrapup_items for select to authenticated using (true);
drop policy if exists "Active staff only" on public.job_wrapup_items;
create policy "Active staff only" on public.job_wrapup_items as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

drop policy if exists "Staff read sign-off asks" on public.job_wrapup_asks;
create policy "Staff read sign-off asks" on public.job_wrapup_asks for select to authenticated using (true);
drop policy if exists "Active staff only" on public.job_wrapup_asks;
create policy "Active staff only" on public.job_wrapup_asks as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

drop policy if exists "Own held clock-out: read" on public.clock_out_holds;
create policy "Own held clock-out: read" on public.clock_out_holds for select to authenticated using ((select auth.uid()) = staff_id);
drop policy if exists "Own held clock-out: add" on public.clock_out_holds;
create policy "Own held clock-out: add" on public.clock_out_holds for insert to authenticated
  with check ((select auth.uid()) = staff_id
    and exists (select 1 from public.time_entries t where t.id = time_entry_id and t.staff_id = (select auth.uid()) and t.clock_out is null));
drop policy if exists "Own held clock-out: change" on public.clock_out_holds;
create policy "Own held clock-out: change" on public.clock_out_holds for update to authenticated
  using ((select auth.uid()) = staff_id) with check ((select auth.uid()) = staff_id);
drop policy if exists "Own held clock-out: remove" on public.clock_out_holds;
create policy "Own held clock-out: remove" on public.clock_out_holds for delete to authenticated using ((select auth.uid()) = staff_id);
drop policy if exists "Active staff only" on public.clock_out_holds;
create policy "Active staff only" on public.clock_out_holds as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- ---------- who ----------

create or replace function public.is_tradesman(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.active and p.job_title ~* 'electrician' and p.job_title !~* 'apprentice'
                     from profiles p where p.id = p_person and auth.uid() is not null), false)
$$;
revoke execute on function public.is_tradesman(uuid) from public, anon;
grant execute on function public.is_tradesman(uuid) to authenticated;

create or replace function public.job_wrapup_person(p_project_id uuid, p_day date)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select d.staff_id
    from (select t.staff_id, min(t.clock_in) as first_in
            from time_entries t
           where t.project_id = p_project_id and t.activity = 'onsite'
             and (t.clock_in at time zone 'Australia/Sydney')::date = p_day
           group by t.staff_id) d
    join profiles p on p.id = d.staff_id
   where auth.uid() is not null
   order by exists (select 1 from job_contacts jc
                     where jc.project_id = p_project_id and jc.side = 'thomson' and jc.role = 'site_manager' and jc.profile_id = d.staff_id) desc,
            coalesce(p.site_rank, case p.role when 'admin' then 1 when 'finance' then 2 when 'sales' then 3 else 9 end), d.first_in, d.staff_id
   limit 1
$$;
revoke execute on function public.job_wrapup_person(uuid, date) from public, anon;
grant execute on function public.job_wrapup_person(uuid, date) to authenticated;

create or replace function public.job_wrapup_asks_me(p_project_id uuid, p_day date)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_who uuid;
begin
  if v_me is null or p_project_id is null or p_day is null then return false; end if;
  if not exists (select 1 from projects where id = p_project_id and job_number is not null and pipeline_stage in ('ready_to_book', 'job_booked', 'job_not_complete')) then
    return false;
  end if;
  v_who := job_wrapup_person(p_project_id, p_day);
  if v_who is not null then return v_who = v_me; end if;
  -- nobody has on-site time there: only when it is about to get some of the caller's open on-site shift
  return exists (select 1 from time_entries t cross join lateral jobs_at_this_site(t.project_id) j
                  where t.staff_id = v_me and t.clock_out is null and t.activity = 'onsite' and j.id = p_project_id
                    and (t.clock_in at time zone 'Australia/Sydney')::date = p_day);
end $$;
revoke execute on function public.job_wrapup_asks_me(uuid, date) from public, anon;
grant execute on function public.job_wrapup_asks_me(uuid, date) to authenticated;

-- the last tradesman who clocked on to the job: a CCEW nobody else can do goes to them
create or replace function public.job_last_tradesman(p_project_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.staff_id from time_entries t where t.project_id = p_project_id and is_tradesman(t.staff_id) order by t.clock_in desc limit 1
$$;
revoke execute on function public.job_last_tradesman(uuid) from public, anon;
grant execute on function public.job_last_tradesman(uuid) to authenticated;

-- p_also: jobs at this site ticked at the clock-out as worked on too, whose time is only shared out after it
create or replace function public.clock_out_signoffs(p_entry_id uuid, p_also uuid[] default '{}')
returns table (project_id uuid, job_number integer, name text, day date)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_shift time_entries%rowtype;
  v_day date;
begin
  select * into v_shift from time_entries t where t.id = p_entry_id and t.staff_id = v_me;
  if not found or v_shift.project_id is null then return; end if;
  v_day := (v_shift.clock_in at time zone 'Australia/Sydney')::date;
  if v_day < sydney_today() - 14 then return; end if; -- too long ago for job_wrapups_save
  if not coalesce((select signoff_lock and signoff_from is not null and v_day >= signoff_from from company_settings where id = 1), false) then return; end if;
  return query
    with mine as (
      select t.project_id as id,
             -- when they last clocked on to it. A piece written at a clock-out (a split, or time shared to it) began long before it was written
             max(least(t.created_at, t.clock_in + interval '8 minutes')) as since
        from time_entries t
       where t.staff_id = v_me and t.activity = 'onsite' and t.sm8_activity_uuid is null
         and (t.clock_in at time zone 'Australia/Sydney')::date = v_day
       group by t.project_id)
    select p.id, p.job_number::integer, p.name, v_day
      from (select * from mine
            union all
            select a, least(v_shift.created_at, v_shift.clock_in + interval '8 minutes') from unnest(p_also) a where not exists (select 1 from mine where mine.id = a)) m
      join projects p on p.id = m.id
     where (p.id = v_shift.project_id or exists (select 1 from jobs_at_this_site(v_shift.project_id) j where j.id = p.id))
       and job_wrapup_asks_me(p.id, v_day)
       and not exists (select 1 from job_wrapups w where w.project_id = p.id and w.staff_id = v_me and w.day = v_day and w.answered_at >= m.since)
       and not exists (select 1 from clock_out_holds h where h.time_entry_id = p_entry_id and p.id = any (h.moved_off))
     order by (p.id = v_shift.project_id) desc, p.job_number;
end $$;
revoke execute on function public.clock_out_signoffs(uuid, uuid[]) from public, anon;
grant execute on function public.clock_out_signoffs(uuid, uuid[]) to authenticated;

-- a task line that is really the paperwork, which has its own line
create or replace function public.is_paperwork_task(p_words text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_words ~* '^\s*(upload the signed\s+)?ccew\y' or p_words ~* '^\s*(disconnect|reconnect) sheet\y'
$$;
revoke execute on function public.is_paperwork_task(text) from public, anon;
grant execute on function public.is_paperwork_task(text) to authenticated;

-- ---------- what is there and what is not ----------

create or replace function public.job_wrapup_state(p_project_id uuid, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_job projects%rowtype;
  v_first date;
  v_next date;
  v_goes uuid;
  v_ccew boolean;
begin
  if v_me is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  select * into v_job from projects where id = p_project_id;
  if not found or v_job.job_number is null then raise exception 'That job was not found.'; end if;

  -- photos taken for the quote do not count: only from the first day anyone was on site
  select min((t.clock_in at time zone 'Australia/Sydney')::date) into v_first
    from time_entries t where t.project_id = p_project_id and t.activity = 'onsite';
  v_first := least(coalesce(v_first, p_day), p_day);

  -- the caller's next day booked on this job, else the next working day
  select min(a.assignment_date) into v_next from schedule_assignments a
   where a.project_id = p_project_id and a.staff_id = v_me and a.block_type = 'job' and a.assignment_date > greatest(p_day, sydney_today());
  if v_next is null then
    select min(d.day)::date into v_next
      from generate_series(greatest(p_day, sydney_today()) + 1, greatest(p_day, sydney_today()) + 30, interval '1 day') as d(day)
     where extract(isodow from d.day) < 6 and not exists (select 1 from public_holidays h where h.holiday_date = d.day::date);
  end if;

  v_ccew := v_job.ccew_file_path is null and v_job.ccew_not_required_reason is null and v_job.ccew_done_at is null;
  if v_ccew and not is_tradesman(v_me) then v_goes := job_last_tradesman(p_project_id); end if;

  return jsonb_build_object(
    'photos', (select count(*) from project_photos h where h.project_id = p_project_id and (h.created_at at time zone 'Australia/Sydney')::date >= v_first),
    'photos_today', (select count(*) from project_photos h where h.project_id = p_project_id and (h.created_at at time zone 'Australia/Sydney')::date >= p_day),
    'report', (select jsonb_build_object('who', w.full_name, 'at', r.created_at)
                 from site_reports r left join profiles w on w.id = r.staff_id
                where r.project_id = p_project_id and r.report_date = p_day order by r.created_at desc limit 1),
    'materials', (select coalesce(sum(case when jsonb_typeof(r.used) = 'array' then jsonb_array_length(r.used) else 0 end), 0)
                    from site_reports r where r.project_id = p_project_id and r.report_date = p_day),
    -- the caller's own and nobody's, due by that day. A subtask goes with its task. The paperwork has its own lines.
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'words', t.description, 'due', t.due_date,
               'parts_left', (select count(*) from job_tasks c where c.parent_task_id = t.id and not c.completed)) order by t.due_date, t.sort_order nulls last, t.created_at)
        from job_tasks t
       where t.project_id = p_project_id and not t.completed and t.due_date <= p_day
         and t.task_type <> 'quote' and not t.for_next_visit
         and (t.assigned_to_user_id = v_me or (t.assigned_to_user_id is null and t.assigned_to_role is null))
         and not is_paperwork_task(t.description)
         and not exists (select 1 from job_tasks o where o.id = t.parent_task_id and not o.completed and o.due_date <= p_day
                            and (o.assigned_to_user_id = v_me or (o.assigned_to_user_id is null and o.assigned_to_role is null)))
      ), '[]'::jsonb),
    'ccew', jsonb_build_object('missing', v_ccew, 'mine', is_tradesman(v_me), 'goes_to', v_goes,
                               'goes_to_name', (select full_name from profiles where id = v_goes), 'ticked', v_job.ccew_done_at is not null),
    'sheets', case when v_job.service_price_job then jsonb_build_object(
                'disconnect', (v_job.service_state #>> '{disconnect,finished_at}') is not null,
                'reconnect', (v_job.service_state #>> '{reconnect,finished_at}') is not null) end,
    'next_day', v_next);
end $$;
revoke execute on function public.job_wrapup_state(uuid, date) from public, anon;
grant execute on function public.job_wrapup_state(uuid, date) to authenticated;

-- ---------- the CCEW on its own ----------

create or replace function public.job_ccew_done(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  if not is_tradesman(auth.uid()) then raise exception 'Only a tradesman can complete a CCEW.'; end if;
  perform set_config('teops.inspection_landing', 'on', true); -- lets guard_projects_writes pass, for this update only
  update projects set ccew_done_at = now(), ccew_done_by = auth.uid()
   where id = p_project_id and job_number is not null and ccew_done_at is null and ccew_file_path is null;
  if found then
    insert into activity_log (entity_type, entity_id, action, description, changed_by)
    values ('project', p_project_id, 'ccew_completed', 'CCEW ticked as completed online', auth.uid());
  end if;
  perform set_config('teops.inspection_landing', '', true);
end $$;
revoke execute on function public.job_ccew_done(uuid) from public, anon;
grant execute on function public.job_ccew_done(uuid) to authenticated;

create or replace function public.job_ccew_reason(p_project_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 4 then raise exception 'Type a few words on why not.'; end if;
  update job_wrapup_items i set reason = left(btrim(p_reason), 500), reason_by = auth.uid()
    from job_wrapups w
   where w.id = i.wrapup_id and w.project_id = p_project_id and i.kind = 'ccew' and not i.done and i.reason is null and i.owed_by = auth.uid();
  if not found then raise exception 'That CCEW is not waiting on you.'; end if;
end $$;
revoke execute on function public.job_ccew_reason(uuid, text) from public, anon;
grant execute on function public.job_ccew_reason(uuid, text) to authenticated;

-- ---------- the sign-off ----------
-- p_job: { "project_id", "answer": "complete" | "not_complete", "back": "2026-12-29" (Not complete: book me),
--   "ccew_done": true, "photos_waiting": 2, "reasons": { "photos": "...", "report": "...", "materials": "...", "ccew": "...",
--   "disconnect": "...", "reconnect": "...", "tasks": { "<task id>": { "reason": "...", "new_date": "2026-12-29" } } } }

create or replace function public.job_wrapup_save(p_day date, p_job jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_project uuid := (p_job->>'project_id')::uuid;
  v_all boolean := p_job->>'answer' = 'complete';
  v_back date := nullif(p_job->>'back', '')::date;
  v_reasons jsonb := coalesce(p_job->'reasons', '{}'::jsonb);
  v_s jsonb;
  v_id uuid;
  v_task record;
  v_new date;
  v_line record;
  v_missing text[] := '{}';
  v_landed text;
  v_booked text;
begin
  if v_me is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  if coalesce(p_job->>'answer', '') not in ('complete', 'not_complete') then raise exception 'Say Complete or Not complete.'; end if;
  if p_day is null or p_day > sydney_today() or p_day < sydney_today() - 14 then raise exception 'That day is too long ago to sign off here. Tell the office.'; end if;
  perform 1 from projects where id = v_project for update; -- two pages at once: one after the other
  if not job_wrapup_asks_me(v_project, p_day) then raise exception 'This job is not yours to sign off for that day.'; end if;
  if v_all then v_back := null; end if;
  if v_back is not null and (v_back <= sydney_today() or v_back > sydney_today() + 7) then raise exception 'Pick a day in the next 7 to come back.'; end if;
  if v_all and coalesce((p_job->>'ccew_done')::boolean, false) then perform job_ccew_done(v_project); end if;
  v_s := job_wrapup_state(v_project, p_day);

  insert into job_wrapups (project_id, day, staff_id, answer) values (v_project, p_day, v_me, p_job->>'answer')
  on conflict (project_id, day, staff_id) do update set answer = excluded.answer, answered_at = now()
  returning id into v_id;
  -- a second sign-off the same day: a task moved at the first one keeps its line, it is not asked again
  delete from job_wrapup_items i where i.wrapup_id = v_id
     and (i.kind <> 'task' or i.done or i.task_id in (select (x->>'id')::uuid from jsonb_array_elements(v_s->'tasks') x));

  for v_line in
    select * from (values
      -- photos_waiting: kept on their phone with no signal, they send themselves (js/photo-outbox.js)
      ('photos', 'photos', true, (case when v_all then v_s->>'photos' else v_s->>'photos_today' end)::int + coalesce((p_job->>'photos_waiting')::int, 0) > 0),
      ('report', 'the site report', true, jsonb_typeof(v_s->'report') = 'object'),
      -- only asked about once there is a report to read
      ('materials', 'why there are no materials', jsonb_typeof(v_s->'report') = 'object', (v_s->>'materials')::int > 0),
      ('disconnect', 'the Disconnect sheet', v_all and jsonb_typeof(v_s->'sheets') = 'object', coalesce((v_s #>> '{sheets,disconnect}')::boolean, false)),
      ('reconnect', 'the Reconnect sheet', v_all and jsonb_typeof(v_s->'sheets') = 'object', coalesce((v_s #>> '{sheets,reconnect}')::boolean, false)),
      ('ccew', 'the CCEW', v_all, not (v_s #>> '{ccew,missing}')::boolean)
    ) as l(kind, name, asked, done) where asked
  loop
    if v_line.kind = 'ccew' and not v_line.done and not (v_s #>> '{ccew,mine}')::boolean then
      -- only a tradesman can do one: it goes to the last one on the job, or to the office's list
      insert into job_wrapup_items (wrapup_id, kind, owed_by) values (v_id, 'ccew', (v_s #>> '{ccew,goes_to}')::uuid);
    elsif not v_line.done and length(btrim(coalesce(v_reasons->>v_line.kind, ''))) < 4 then
      v_missing := v_missing || v_line.name;
    else
      insert into job_wrapup_items (wrapup_id, kind, done, reason, reason_by)
      values (v_id, v_line.kind, v_line.done, case when not v_line.done then left(btrim(v_reasons->>v_line.kind), 500) end, case when not v_line.done then v_me end);
    end if;
  end loop;

  for v_task in select (x->>'id')::uuid as id, x->>'words' as words, (x->>'due')::date as due from jsonb_array_elements(v_s->'tasks') x loop
    if length(btrim(coalesce(v_reasons #>> array['tasks', v_task.id::text, 'reason'], ''))) < 4 then
      v_missing := v_missing || ('"' || left(v_task.words, 60) || '"');
      continue;
    end if;
    -- Complete: nobody is booked to go back, so it keeps its date and the office sees it
    v_new := null;
    if not v_all then
      v_new := coalesce(nullif(v_reasons #>> array['tasks', v_task.id::text, 'new_date'], '')::date, v_back, (v_s->>'next_day')::date);
      if v_new <= sydney_today() or v_new > sydney_today() + 365 then raise exception 'Pick a later day for "%".', left(v_task.words, 60); end if;
      update job_tasks set due_date = v_new where id = v_task.id;
    end if;
    insert into job_wrapup_items (wrapup_id, kind, task_id, words, reason, reason_by, old_date, new_date)
    values (v_id, 'task', v_task.id, v_task.words, left(btrim(v_reasons #>> array['tasks', v_task.id::text, 'reason']), 500), v_me, v_task.due, v_new);
  end loop;

  if cardinality(v_missing) > 0 then
    raise exception 'Still needed on J%, or a reason why not: %.', (select job_number from projects where id = v_project), array_to_string(v_missing, ', ');
  end if;

  -- the ones they did tick off that day, so the job's record shows them too
  insert into job_wrapup_items (wrapup_id, kind, task_id, words, done, old_date)
  select v_id, 'task', t.id, t.description, true, t.due_date from job_tasks t
   where t.project_id = v_project and t.completed and t.due_date <= p_day and t.parent_task_id is null and t.task_type <> 'quote'
     and (t.completed_at at time zone 'Australia/Sydney')::date = p_day and t.completed_by = v_me;

  -- the stage. The database may move it on from Client Handover by itself (item 62)
  update projects set pipeline_stage = case when v_all then 'client_handover' else 'job_not_complete' end where id = v_project
  returning pipeline_stage into v_landed;
  if v_back is not null then
    v_booked := 'already';
    if not exists (select 1 from schedule_assignments where staff_id = v_me and project_id = v_project and assignment_date = v_back) then
      insert into schedule_assignments (staff_id, project_id, block_type, assignment_date, start_time, end_time)
      values (v_me, v_project, 'job', v_back, '07:00', '15:00');
      v_booked := 'booked';
    end if;
  end if;
  insert into activity_log (entity_type, entity_id, action, description, changed_by)
  values ('project', v_project, case when v_all then 'job_complete' else 'job_not_complete' end,
          case when v_all then 'Marked complete at clock-out - now at ' || pipeline_stage_label(v_landed)
               when v_back is null then 'Not complete at clock-out - not rebooked, PM to schedule'
               else 'Not complete at clock-out - ' || case v_booked when 'booked' then 'booked back in' else 'already booked' end || ' for ' || v_back end, v_me);
  return jsonb_build_object('project_id', v_project, 'stage', v_landed, 'back', v_back, 'booked', v_booked);
end $$;
revoke execute on function public.job_wrapup_save(date, jsonb) from public, anon, authenticated;
grant execute on function public.job_wrapup_save(date, jsonb) to service_role;

create or replace function public.job_wrapups_save(p_day date, p_jobs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job jsonb;
  v_out jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  for v_job in select x from jsonb_array_elements(p_jobs) x order by x->>'project_id' loop
    v_out := v_out || job_wrapup_save(p_day, v_job);
  end loop;
  return v_out;
end $$;
revoke execute on function public.job_wrapups_save(date, jsonb) from public, anon;
grant execute on function public.job_wrapups_save(date, jsonb) to authenticated;

-- ---------- the red bars ----------

-- the part after midnight of a night shift: it belongs to the day the shift began, where it was signed off
create or replace function public.is_after_midnight_piece(p_staff uuid, p_project uuid, p_clock_in timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (p_clock_in at time zone 'Australia/Sydney')::time = '00:00'
     and exists (select 1 from time_entries e where e.staff_id = p_staff and e.project_id = p_project and e.clock_out = p_clock_in)
$$;
revoke execute on function public.is_after_midnight_piece(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.job_wrapups_owing()
returns table (kind text, project_id uuid, job_number integer, name text, day date)
language sql
stable
security definer
set search_path = public
as $$
  -- a day nobody signed off (hours typed in later): only the job's latest day, and never while still clocked in on it
  select 'signoff', p.id, p.job_number::integer, p.name, d.day
    from (select t.project_id, max((t.clock_in at time zone 'Australia/Sydney')::date) as day
            from time_entries t
           where t.activity = 'onsite' and t.sm8_activity_uuid is null
             and t.clock_in > now() - interval '16 days'
             and not is_after_midnight_piece(t.staff_id, t.project_id, t.clock_in)
             and t.project_id in (select m.project_id from time_entries m where m.staff_id = (select auth.uid()) and m.clock_in > now() - interval '16 days')
           group by t.project_id) d
    join projects p on p.id = d.project_id
   where (select auth.uid()) is not null
     and p.job_number is not null and p.pipeline_stage in ('ready_to_book', 'job_booked', 'job_not_complete') -- ready to book: hours typed in on a job nobody booked
     and d.day >= greatest(sydney_today() - 14, coalesce((select signoff_from from company_settings where id = 1), sydney_today()))
     and job_wrapup_person(p.id, d.day) = (select auth.uid())
     and not exists (select 1 from job_wrapups w where w.project_id = p.id and w.day >= d.day)
     and not exists (select 1 from time_entries o where o.project_id = p.id and o.staff_id = (select auth.uid()) and o.clock_out is null)
  union all
  select 'ccew', p.id, p.job_number::integer, p.name, w.day
    from job_wrapup_items i
    join job_wrapups w on w.id = i.wrapup_id and w.answer = 'complete'
    join projects p on p.id = w.project_id
   where i.owed_by = (select auth.uid()) and i.kind = 'ccew' and not i.done and i.reason is null
     and p.ccew_done_at is null and p.ccew_file_path is null and p.ccew_not_required_reason is null
     and not exists (select 1 from job_wrapups n where n.project_id = p.id and (n.day, n.answered_at) > (w.day, w.answered_at))
   order by 5, 3
$$;
revoke execute on function public.job_wrapups_owing() from public, anon;
grant execute on function public.job_wrapups_owing() to authenticated;

-- as in 20270121000000, less the days signed off with a reason for no report and the days the sign-off bar already asks about
create or replace function public.site_reports_owing()
returns table (project_id uuid, job_number integer, name text, report_date date)
language sql stable security definer set search_path = public as $$
  select distinct p.id, p.job_number::integer, p.name, (te.clock_in at time zone 'Australia/Sydney')::date
  from time_entries te
  join projects p on p.id = te.project_id
  where auth.uid() is not null
    and te.staff_id = auth.uid()
    and te.clock_out is not null
    and te.activity = 'onsite'
    and p.job_number is not null
    and p.proposal_template = 'direct_job'
    and not is_after_midnight_piece(te.staff_id, te.project_id, te.clock_in)
    and (te.clock_in at time zone 'Australia/Sydney')::date >= greatest(
      sydney_today() - 14, coalesce((select site_reports_from from company_settings where id = 1), sydney_today()))
    and not exists (select 1 from site_reports r
      where r.project_id = p.id and r.report_date = (te.clock_in at time zone 'Australia/Sydney')::date)
    and not exists (select 1 from job_wrapups w join job_wrapup_items i on i.wrapup_id = w.id and i.kind = 'report' and i.reason is not null
      where w.project_id = p.id and w.day = (te.clock_in at time zone 'Australia/Sydney')::date)
    and not exists (select 1 from job_wrapups_owing() o
      where o.kind = 'signoff' and o.project_id = p.id and o.day = (te.clock_in at time zone 'Australia/Sydney')::date)
  order by 4, 2;
$$;
revoke execute on function public.site_reports_owing() from public, anon;
grant execute on function public.site_reports_owing() to authenticated;

-- ---------- the lock ----------

create or replace function public.trg_clock_out_needs_signoff()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_jobs text;
begin
  if v_me is null or new.staff_id <> v_me or new.project_id is null -- the server, or the office ending someone else's
     -- a shift forgotten on an earlier day: its finish time goes in on Timesheets, and the red bar asks instead
     or (new.clock_in at time zone 'Australia/Sydney')::date < sydney_today() then
    delete from clock_out_holds where time_entry_id = new.id;
    return null;
  end if;
  if exists (select 1 from time_entries where staff_id = v_me and clock_out is null) then return null; end if; -- a stage change or a swap here
  if coalesce((select signoff_lock from company_settings where id = 1), false) then
    select string_agg('J' || s.job_number, ' and ') into v_jobs from clock_out_signoffs(new.id) s;
    if v_jobs is not null then
      raise exception 'Sign off % before you clock out: photos, site report and tasks, or a reason. If you are not being asked for them, close TEops, open it again and tap Clock out.', v_jobs;
    end if;
  end if;
  delete from clock_out_holds where time_entry_id = new.id;
  return null;
end $$;
revoke execute on function public.trg_clock_out_needs_signoff() from public, anon, authenticated;
grant execute on function public.trg_clock_out_needs_signoff() to service_role;

drop trigger if exists clock_out_needs_signoff on public.time_entries;
create constraint trigger clock_out_needs_signoff after update of clock_out on public.time_entries
  deferrable initially deferred
  for each row when (old.clock_out is null and new.clock_out is not null)
  execute function public.trg_clock_out_needs_signoff();

-- ---------- the office: what is there, what has a reason, what is missing ----------
-- One job, as it is now. rows: { kind, key, state, words, n, who, at, reason, ask_to, ask_name, due, moved, first_due, new_date, list, ask }
--   state: tick, amber (a reason was given), cross, or wait (not due yet, or from before it was asked for)
--   key: what an ask is about ("photos", "task:<id>"). list: goes on Home. ask: the last ask about it that day.

create or replace function public.job_signoff_facts(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_job projects%rowtype;
  v_w job_wrapups%rowtype;
  v_set record;
  v_complete boolean;
  v_first date;
  v_last record;       -- last on site: who and the day
  v_marked record;     -- who marked it complete
  v_day date;          -- the day asks are about
  v_asked boolean;     -- a day the checkpoint covers
  v_rows jsonb := '[]'::jsonb;
  v_n integer;
  v_r record;
  v_item record;
  v_blame uuid;        -- who to ask when nobody gave a reason
  v_due boolean;
begin
  select * into v_job from projects where id = p_project_id;
  if not found or v_job.job_number is null then return null; end if;
  select signoff_from, site_reports_from into v_set from company_settings where id = 1;
  select * into v_w from job_wrapups w where w.project_id = p_project_id order by w.day desc, w.answered_at desc limit 1;
  select t.staff_id, p.full_name as name, (t.clock_in at time zone 'Australia/Sydney')::date as day into v_last
    from time_entries t join profiles p on p.id = t.staff_id
   where t.project_id = p_project_id and t.activity = 'onsite' order by t.clock_in desc limit 1;
  if v_last.day is null and v_w.id is null then return null; end if; -- nobody has worked on it
  select min((t.clock_in at time zone 'Australia/Sydney')::date) into v_first from time_entries t where t.project_id = p_project_id and t.activity = 'onsite';

  v_complete := v_job.pipeline_stage in ('client_handover', 'ready_to_invoice', 'awaiting_payment', 'complete');
  if v_w.answer = 'complete' then
    select w.staff_id as id, p.full_name as name, v_w.answered_at as at into v_marked from job_wrapups w join profiles p on p.id = w.staff_id where w.id = v_w.id;
  else
    select a.changed_by as id, p.full_name as name, a.created_at as at into v_marked from activity_log a join profiles p on p.id = a.changed_by
     where a.entity_type = 'project' and a.entity_id = p_project_id and a.action = 'job_complete' order by a.created_at desc limit 1;
  end if;
  v_day := case when not v_complete and v_w.id is not null then v_w.day else greatest(v_w.day, v_last.day) end;
  v_asked := v_day >= coalesce(v_set.signoff_from, sydney_today() + 1);
  v_blame := coalesce(case when v_complete then v_marked.id end, v_w.staff_id, v_last.staff_id);

  v_rows := v_rows || jsonb_build_object('kind', 'complete', 'state', case when v_complete then 'tick' else 'wait' end,
    'who', case when v_complete then v_marked.name end, 'at', case when v_complete then v_marked.at end);

  -- photos, the report and its materials: the whole job once it is complete, the last signed off day before that
  select count(*) into v_n from project_photos h where h.project_id = p_project_id
     and (h.created_at at time zone 'Australia/Sydney')::date >= case when v_complete or v_w.id is null then coalesce(v_first, v_day) else v_w.day end;
  v_rows := v_rows || jsonb_build_object('kind', 'photos', 'state', case when v_n > 0 then 'tick' else 'cross' end, 'n', v_n, 'list', v_complete or v_w.id is not null);

  select r.created_at as at, p.full_name as name, r.report_date into v_r from site_reports r left join profiles p on p.id = r.staff_id
   where r.project_id = p_project_id and r.report_date = v_day order by r.created_at desc limit 1;
  v_rows := v_rows || jsonb_build_object('kind', 'report', 'n', (select count(*) from site_reports r where r.project_id = p_project_id),
    'state', case when v_r.at is not null then 'tick' when v_day < coalesce(v_set.site_reports_from, v_day) then 'wait' else 'cross' end,
    'who', v_r.name, 'at', v_r.at, 'due', v_day, 'list', (v_complete or v_w.id is not null) and v_day >= coalesce(v_set.site_reports_from, v_day));

  if v_complete or v_w.id is null then -- parts from anywhere on the job: all of them can be invoiced
    select (select coalesce(sum(jsonb_array_length(r.used)), 0) from site_reports r where r.project_id = p_project_id and jsonb_typeof(r.used) = 'array')
         + (select count(*) from job_material_usage u where u.project_id = p_project_id and u.quantity > 0)
         + (select count(*) from job_variation_materials m where m.project_id = p_project_id and m.quantity > 0) into v_n;
  else
    select coalesce(sum(jsonb_array_length(r.used)), 0) into v_n from site_reports r where r.project_id = p_project_id and r.report_date = v_w.day and jsonb_typeof(r.used) = 'array';
  end if;
  v_rows := v_rows || jsonb_build_object('kind', 'materials', 'state', case when v_n > 0 then 'tick' else 'cross' end, 'n', v_n,
    'list', v_asked and (v_complete or v_w.id is not null) and v_r.at is not null); -- no report at all is one line, not two

  if v_job.ccew_not_required_reason is null or v_job.ccew_file_path is not null then
    v_due := v_job.ccew_file_path is null and v_job.ccew_done_at is null;
    v_rows := v_rows || jsonb_build_object('kind', 'ccew', 'state', case when not v_due then 'tick' when not v_complete then 'wait' else 'cross' end,
      'words', case when v_job.ccew_file_path is null and v_job.ccew_done_at is not null then 'Completed online' end,
      'who', (select full_name from profiles where id = v_job.ccew_done_by), 'at', v_job.ccew_done_at, 'list', v_asked and v_complete,
      'ask_to', coalesce((select i.owed_by from job_wrapup_items i where i.wrapup_id = v_w.id and i.kind = 'ccew'), job_last_tradesman(p_project_id)), 'tradesman', true);
  else
    v_rows := v_rows || jsonb_build_object('kind', 'ccew', 'state', 'tick', 'words', 'Not required');
  end if;

  if v_job.service_price_job then
    v_rows := v_rows
      || jsonb_build_object('kind', 'disconnect', 'at', v_job.service_state #>> '{disconnect,finished_at}', 'list', v_asked and v_complete,
           'state', case when (v_job.service_state #>> '{disconnect,finished_at}') is not null then 'tick' when v_complete then 'cross' else 'wait' end)
      || jsonb_build_object('kind', 'reconnect', 'at', v_job.service_state #>> '{reconnect,finished_at}', 'list', v_asked and v_complete,
           'state', case when (v_job.service_state #>> '{reconnect,finished_at}') is not null then 'tick' when v_complete then 'cross' else 'wait' end);
  end if;

  -- open tasks due by today, whoever has them, and the ones moved on at the last sign-off
  for v_r in
    select t.id, t.description, t.due_date, t.assigned_to_user_id
      from job_tasks t
     where t.project_id = p_project_id and not t.completed and t.task_type <> 'quote' and not t.for_next_visit and not is_paperwork_task(t.description)
       and (t.due_date <= sydney_today() or t.id in (select i.task_id from job_wrapup_items i where i.wrapup_id = v_w.id and not i.done))
       and not exists (select 1 from job_tasks o where o.id = t.parent_task_id and not o.completed and o.due_date <= sydney_today())
     order by t.due_date, t.created_at
  loop
    v_rows := v_rows || jsonb_build_object('kind', 'task', 'task_id', v_r.id, 'words', v_r.description, 'due', v_r.due_date, 'state', 'cross', 'ask_to', v_r.assigned_to_user_id,
      'list', v_asked and exists (select 1 from job_wrapup_items i where i.wrapup_id = v_w.id and i.task_id = v_r.id) or (v_asked and v_complete),
      'moved', (select count(*) from job_wrapup_items i where i.task_id = v_r.id and i.new_date is not null),
      'first_due', (select min(i.old_date) from job_wrapup_items i where i.task_id = v_r.id));
  end loop;
  if not exists (select 1 from jsonb_array_elements(v_rows) x where x->>'kind' = 'task') then
    v_rows := v_rows || jsonb_build_object('kind', 'tasks', 'state', 'tick');
  end if;

  -- the reason given at the last sign-off turns a cross amber, and says who to ask
  select jsonb_agg(
           case when r.x->>'state' <> 'cross' then r.x - 'ask_to' else
             r.x || jsonb_build_object('key', k.key)
             || case when i.reason is not null then jsonb_build_object('state', 'amber', 'reason', i.reason, 'new_date', i.new_date) else '{}'::jsonb end
             || jsonb_build_object('ask_to', a.who, 'ask_name', (select full_name from profiles where id = a.who),
                  'ask', (select jsonb_build_object('at', q.asked_at, 'by', b.full_name, 'post_id', q.post_id, 'who', w.full_name,
                                   'answered', exists (select 1 from feed_comments c where c.post_id = q.post_id and c.author_id = q.person_id))
                            from job_wrapup_asks q join profiles b on b.id = q.asked_by join profiles w on w.id = q.person_id
                           where q.project_id = p_project_id and q.day = v_day and k.key = any (q.about) and q.post_id is not null
                           order by q.asked_at desc limit 1))
           end order by r.n)
    into v_rows
    from jsonb_array_elements(v_rows) with ordinality as r(x, n)
    cross join lateral (select case when r.x->>'kind' = 'task' then 'task:' || (r.x->>'task_id') else r.x->>'kind' end as key) k
    left join lateral (
      select i.reason, i.reason_by, i.new_date from job_wrapup_items i
       where i.wrapup_id = v_w.id and not i.done and i.reason is not null
         and i.kind = r.x->>'kind' and (i.kind <> 'task' or i.task_id = (r.x->>'task_id')::uuid) limit 1) i on true
    cross join lateral (select coalesce(i.reason_by, (r.x->>'ask_to')::uuid, case when r.x ? 'tradesman' then null else v_blame end) as who) a;

  return jsonb_build_object('project_id', p_project_id, 'job_number', v_job.job_number, 'name', v_job.name, 'complete', v_complete, 'day', v_day,
    'invoiced', v_job.pipeline_stage in ('awaiting_payment', 'complete', 'archived'),
    'who', coalesce(case when v_complete then v_marked.name end, (select full_name from profiles where id = v_w.staff_id)),
    'at', coalesce(case when v_complete then v_marked.at end, v_w.answered_at), 'last_on', v_last.name, 'last_day', v_last.day, 'rows', v_rows);
end $$;
revoke execute on function public.job_signoff_facts(uuid) from public, anon, authenticated;
grant execute on function public.job_signoff_facts(uuid) to service_role;

create or replace function public.job_ready_state(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can see this.'; end if;
  return job_signoff_facts(p_project_id);
end $$;
revoke execute on function public.job_ready_state(uuid) from public, anon;
grant execute on function public.job_ready_state(uuid) to authenticated;

-- newest first. A line goes by itself: the thing was added, they replied, it was signed off again, or it was invoiced
create or replace function public.job_wrapups_missing()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_out jsonb;
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can see this.'; end if;
  select coalesce(jsonb_agg((f.x - 'rows') || jsonb_build_object('rows', m.rows) order by f.x->>'at' desc nulls last, f.x->>'day' desc), '[]'::jsonb) into v_out
    from projects p
    cross join lateral (select job_signoff_facts(p.id) as x) f
    cross join lateral (select jsonb_agg(r order by n) as rows from jsonb_array_elements(f.x->'rows') with ordinality as e(r, n)
                         where r->>'state' in ('amber', 'cross') and (r->>'list')::boolean and not coalesce((r #>> '{ask,answered}')::boolean, false)) m
   where p.job_number is not null and p.merged_into_project_id is null
     and (p.pipeline_stage in ('client_handover', 'ready_to_invoice')
          or (p.pipeline_stage in ('job_booked', 'job_not_complete', 'awaiting_action', 'awaiting_client_action', 'ready_to_book')
              and exists (select 1 from job_wrapups w where w.project_id = p.id)))
     and m.rows is not null;
  return v_out;
end $$;
revoke execute on function public.job_wrapups_missing() from public, anon;
grant execute on function public.job_wrapups_missing() to authenticated;

-- ---------- Ask ----------
-- p_id is made by the page, so a Send tried again after a lost answer posts once.

create or replace function public.job_wrapup_ask(p_id uuid, p_project_id uuid, p_person uuid, p_day date, p_about text[], p_text text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_post uuid;
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can ask.'; end if;
  if p_day is null or coalesce(cardinality(p_about), 0) = 0 then raise exception 'Say what you are asking about.'; end if;
  if length(btrim(coalesce(p_text, ''))) < 3 then raise exception 'Write the question first.'; end if;
  if p_person is null or p_person = v_me then raise exception 'Pick someone else to ask.'; end if;
  if not exists (select 1 from profiles where id = p_person and active) then raise exception 'That person no longer works here. Pick someone else.'; end if;
  if not exists (select 1 from projects where id = p_project_id and job_number is not null) then raise exception 'That job was not found.'; end if;
  insert into job_wrapup_asks (id, project_id, day, person_id, asked_by, about) values (p_id, p_project_id, p_day, p_person, v_me, p_about) on conflict (id) do nothing;
  if not found then
    select post_id into v_post from job_wrapup_asks where id = p_id and asked_by = v_me;
    return v_post;
  end if;
  insert into feed_posts (author_id, message, project_id, show_on_home) values (v_me, left(btrim(p_text), 4000), p_project_id, false) returning id into v_post;
  update job_wrapup_asks set post_id = v_post where id = p_id; -- before the tag, which tells them
  insert into feed_mentions (post_id, profile_id) values (v_post, p_person);
  return v_post;
end $$;
revoke execute on function public.job_wrapup_ask(uuid, uuid, uuid, date, text[], text) from public, anon;
grant execute on function public.job_wrapup_ask(uuid, uuid, uuid, date, text[], text) to authenticated;

-- a follow-up is only answered in writing: a like, or No reply needed, leaves it waiting
create or replace function public.trg_follow_up_needs_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from job_wrapup_asks a where a.post_id = new.post_id and a.person_id = new.profile_id)
     and new.comment_id is null
     and not exists (select 1 from feed_comments c where c.post_id = new.post_id and c.author_id = new.profile_id) then
    new.answered_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.trg_follow_up_needs_reply() from public, anon, authenticated;
grant execute on function public.trg_follow_up_needs_reply() to service_role;

drop trigger if exists follow_up_needs_reply on public.feed_mentions;
create trigger follow_up_needs_reply before update of answered_at on public.feed_mentions
  for each row when (old.answered_at is null and new.answered_at is not null)
  execute function public.trg_follow_up_needs_reply();

-- as in 20270224000000, with must_reply. In a block because the columns change.
do $do$
begin
  drop function if exists public.tags_to_answer();
  create function public.tags_to_answer()
  returns table (id uuid, post_id uuid, comment_id uuid, words text, who text, project jsonb, days integer, must_reply boolean)
  language sql
  stable
  set search_path = public
  as $$
    select m.id, m.post_id, m.comment_id, coalesce(c.message, p.message), w.full_name,
           case when j.id is not null then jsonb_build_object('id', j.id, 'name', j.name, 'job_number', j.job_number, 'quote_number', j.quote_number) end,
           tag_days(m.created_at),
           m.comment_id is null and exists (select 1 from job_wrapup_asks a where a.post_id = m.post_id and a.person_id = m.profile_id)
      from feed_mentions m
      join feed_posts p on p.id = m.post_id
      left join feed_comments c on c.id = m.comment_id
      left join projects j on j.id = p.project_id
      left join profiles w on w.id = coalesce(c.author_id, p.author_id)
     where m.profile_id = (select auth.uid()) and m.answered_at is null
       and coalesce(c.author_id, p.author_id) is distinct from m.profile_id
       and not exists (select 1 from notifications n
                        where n.user_id = m.profile_id and n.kind = 'urgent' and n.read_at is null
                          and n.dedupe_key = case when m.comment_id is null then 'urgent-post:' || m.post_id else 'urgent-comment:' || m.comment_id end)
     order by m.created_at, m.id
  $$;
end $do$;
revoke execute on function public.tags_to_answer() from public, anon;
grant execute on function public.tags_to_answer() to authenticated;

-- ---------- merging two jobs ----------
-- The hours go to the kept job (project_merge), so who signed them off, and what was asked, go with them.
create or replace function public.merge_carries_signoffs()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.merged_into_project_id is null or old.merged_into_project_id is not null then return new; end if;
  update job_wrapups w set project_id = new.merged_into_project_id
   where w.project_id = new.id
     and not exists (select 1 from job_wrapups k where k.project_id = new.merged_into_project_id and k.day = w.day and k.staff_id = w.staff_id);
  update job_wrapup_asks set project_id = new.merged_into_project_id where project_id = new.id;
  return new;
end $$;
revoke execute on function public.merge_carries_signoffs() from public, anon, authenticated;

drop trigger if exists projects_merge_carries_signoffs on public.projects;
create trigger projects_merge_carries_signoffs
  after update of merged_into_project_id on public.projects
  for each row execute function public.merge_carries_signoffs();
