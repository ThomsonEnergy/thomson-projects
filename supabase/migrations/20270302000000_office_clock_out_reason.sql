-- Backlog item 221: the office gives a reason to clock someone out before the job is signed off (Cooper,
-- 25 Dec 2026). Builds on item 218 (20270301000000).
--
--  * clock_out_overrides: one row for each job somebody in the office clocked a person out of unsigned: who,
--    why and when. clock_out_override() keeps the reason just before the finish time is saved, and the lock's
--    trigger writes the row for each job it was needed for. One nobody needed is cleared then.
--  * clock_out_signoffs(shift): Admin, Finance and Sales can now ask it about someone else's shift too, so
--    Timesheets and the lock use the one answer. job_wrapup_asks(person, job, day) is job_wrapup_asks_me for
--    any person, only called from here.
--  * The lock (trg_clock_out_needs_signoff) refuses the office as well until there is a reason, forgotten
--    shifts from earlier days included. The person still gets the red bar: a reason from the office explains
--    the clock-out, never the photos. The server (no signed-in user) is still never refused.
--  * job_ready_state() and job_wrapups_missing(): a row "signoff" while nobody has signed the job off since.
--  * company_settings.signoff_lock_reason: the emergency off switch needs a reason too:
--      update company_settings set signoff_lock = false, signoff_lock_reason = 'why' where id = 1;
--
-- No existing row is changed. No pay rule, price or stock. Safe to run twice.

alter table public.company_settings add column if not exists signoff_lock_reason text;
comment on column public.company_settings.signoff_lock_reason is 'Item 221: why the clock-out lock was turned off. It cannot be off without one.';
alter table public.company_settings drop constraint if exists signoff_lock_off_needs_reason;
alter table public.company_settings add constraint signoff_lock_off_needs_reason
  check (signoff_lock or length(btrim(coalesce(signoff_lock_reason, ''))) >= 4);

create table if not exists public.clock_out_overrides (
  id uuid primary key default gen_random_uuid(),
  time_entry_id uuid references public.time_entries(id) on delete set null,
  project_id uuid not null references public.projects(id) on delete cascade,
  day date not null,
  staff_id uuid not null references public.profiles(id),
  by_id uuid not null references public.profiles(id),
  reason text not null check (length(btrim(reason)) >= 4),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  out_at timestamptz,
  unique (time_entry_id, project_id)
);
comment on table public.clock_out_overrides is 'Item 221: the office clocked someone out of a job that was not signed off, and why. Written by clock_out_override only.';
comment on column public.clock_out_overrides.ended_at is 'When the clock-out went through. Empty: the reason was given but the shift is still running.';
comment on column public.clock_out_overrides.out_at is 'The finish time the office put on the shift.';
create index if not exists idx_clock_out_overrides_project_id on public.clock_out_overrides (project_id, day);
create index if not exists idx_clock_out_overrides_staff_id on public.clock_out_overrides (staff_id);
create index if not exists idx_clock_out_overrides_by_id on public.clock_out_overrides (by_id);

alter table public.clock_out_overrides enable row level security;
revoke all on public.clock_out_overrides from public, anon, authenticated;
grant select on public.clock_out_overrides to authenticated;
grant all on public.clock_out_overrides to service_role;
drop policy if exists "Own or office: read" on public.clock_out_overrides;
create policy "Own or office: read" on public.clock_out_overrides for select to authenticated
  using (staff_id = (select auth.uid()) or (select public.is_pricing_role()));
drop policy if exists "Active staff only" on public.clock_out_overrides;
create policy "Active staff only" on public.clock_out_overrides as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- ---------- who is asked, for any person ----------

create or replace function public.job_wrapup_asks(p_person uuid, p_project_id uuid, p_day date)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_who uuid;
begin
  if p_person is null or p_project_id is null or p_day is null then return false; end if;
  if not exists (select 1 from projects where id = p_project_id and job_number is not null and pipeline_stage in ('ready_to_book', 'job_booked', 'job_not_complete')) then
    return false;
  end if;
  v_who := job_wrapup_person(p_project_id, p_day);
  if v_who is not null then return v_who = p_person; end if;
  -- nobody has on-site time there: only when it is about to get some of this person's open on-site shift
  return exists (select 1 from time_entries t cross join lateral jobs_at_this_site(t.project_id) j
                  where t.staff_id = p_person and t.clock_out is null and t.activity = 'onsite' and j.id = p_project_id
                    and (t.clock_in at time zone 'Australia/Sydney')::date = p_day);
end $$;
revoke execute on function public.job_wrapup_asks(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.job_wrapup_asks_me(p_project_id uuid, p_day date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select job_wrapup_asks((select auth.uid()), p_project_id, p_day)
$$;
revoke execute on function public.job_wrapup_asks_me(uuid, date) from public, anon;
grant execute on function public.job_wrapup_asks_me(uuid, date) to authenticated;

-- p_also: jobs at this site ticked at the clock-out as worked on too, whose time is only shared out after it
create or replace function public.clock_out_signoffs(p_entry_id uuid, p_also uuid[] default '{}')
returns table (project_id uuid, job_number integer, name text, day date)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_shift time_entries%rowtype;
  v_day date;
begin
  select * into v_shift from time_entries t where t.id = p_entry_id;
  if not found or v_shift.project_id is null then return; end if;
  if v_shift.staff_id is distinct from auth.uid() and not (is_pricing_role() and is_active_staff()) then return; end if;
  v_day := (v_shift.clock_in at time zone 'Australia/Sydney')::date;
  if v_day < sydney_today() - 14 then return; end if; -- too long ago for job_wrapups_save
  if not coalesce((select signoff_lock and signoff_from is not null and v_day >= signoff_from from company_settings where id = 1), false) then return; end if;
  return query
    with mine as (
      select t.project_id as id,
             -- when they last clocked on to it. A piece written at a clock-out (a split, or time shared to it) began long before it was written
             max(least(t.created_at, t.clock_in + interval '8 minutes')) as since
        from time_entries t
       where t.staff_id = v_shift.staff_id and t.activity = 'onsite' and t.sm8_activity_uuid is null
         and (t.clock_in at time zone 'Australia/Sydney')::date = v_day
       group by t.project_id)
    select p.id, p.job_number::integer, p.name, v_day
      from (select * from mine
            union all
            select a, least(v_shift.created_at, v_shift.clock_in + interval '8 minutes') from unnest(p_also) a where not exists (select 1 from mine where mine.id = a)) m
      join projects p on p.id = m.id
     where (p.id = v_shift.project_id or exists (select 1 from jobs_at_this_site(v_shift.project_id) j where j.id = p.id))
       and job_wrapup_asks(v_shift.staff_id, p.id, v_day)
       and not exists (select 1 from job_wrapups w where w.project_id = p.id and w.staff_id = v_shift.staff_id and w.day = v_day and w.answered_at >= m.since)
       and not exists (select 1 from clock_out_holds h where h.time_entry_id = p_entry_id and p.id = any (h.moved_off))
     order by (p.id = v_shift.project_id) desc, p.job_number;
end $$;
revoke execute on function public.clock_out_signoffs(uuid, uuid[]) from public, anon;
grant execute on function public.clock_out_signoffs(uuid, uuid[]) to authenticated;

-- ---------- the office's reason ----------

-- p_project_id: the job the shift is about to end on, when the office picks it at the same time
create or replace function public.clock_out_override(p_entry_id uuid, p_reason text, p_project_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_shift time_entries%rowtype;
begin
  if v_me is null or not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can clock someone else out.'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 4 then raise exception 'Say why you are clocking them out, in a few words.'; end if;
  select * into v_shift from time_entries where id = p_entry_id for update;
  if v_shift.clock_out is not null and exists (select 1 from clock_out_overrides where time_entry_id = p_entry_id and by_id = v_me and ended_at is not null) then
    return; -- Save tapped again after a lost answer: this one landed
  end if;
  if v_shift.id is null or v_shift.clock_out is not null then raise exception 'That shift is already finished. Open the day again.'; end if;
  if v_shift.staff_id = v_me then raise exception 'That is your own shift. Tap Clock out on My Day.'; end if;
  if coalesce(p_project_id, v_shift.project_id) is null then raise exception 'Pick the job first.'; end if;
  delete from clock_out_overrides where time_entry_id = p_entry_id and ended_at is null;
  insert into clock_out_overrides (time_entry_id, project_id, day, staff_id, by_id, reason)
  values (p_entry_id, coalesce(p_project_id, v_shift.project_id), (v_shift.clock_in at time zone 'Australia/Sydney')::date, v_shift.staff_id, v_me, left(btrim(p_reason), 500))
  on conflict (time_entry_id, project_id) do update set by_id = excluded.by_id, reason = excluded.reason, created_at = now(), ended_at = null, out_at = null;
end $$;
revoke execute on function public.clock_out_override(uuid, text, uuid) from public, anon;
grant execute on function public.clock_out_override(uuid, text, uuid) to authenticated;

create or replace function public.trg_clock_out_needs_signoff()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_own boolean := new.staff_id = v_me;
  v_reason text;
  v_jobs text;
begin
  if v_me is null or new.project_id is null -- the server, or not on a job
     -- their own shift forgotten on an earlier day: its finish time goes in on Timesheets, and the red bar asks instead
     or (v_own and (new.clock_in at time zone 'Australia/Sydney')::date < sydney_today()) then
    delete from clock_out_holds where time_entry_id = new.id;
    return null;
  end if;
  if exists (select 1 from time_entries where staff_id = new.staff_id and clock_out is null) then return null; end if; -- a stage change or a swap here
  select string_agg('J' || s.job_number, ' and ') into v_jobs from clock_out_signoffs(new.id) s; -- none with signoff_lock off
  if v_jobs is not null and v_own then
    raise exception 'Sign off % before you clock out: photos, site report and tasks, or a reason. If you are not being asked for them, close TEops, open it again and tap Clock out.', v_jobs;
  elsif v_jobs is not null then
    select reason into v_reason from clock_out_overrides where time_entry_id = new.id and by_id = v_me and ended_at is null;
    if v_reason is null then
      raise exception '% not signed off. Say why you are clocking them out first. If you are not being asked, close Timesheets and open it again.', v_jobs
        using errcode = 'TE221', detail = v_jobs; -- Timesheets asks when it sees this
    end if;
    insert into clock_out_overrides (time_entry_id, project_id, day, staff_id, by_id, reason, ended_at, out_at)
    select new.id, s.project_id, s.day, new.staff_id, v_me, v_reason, now(), new.clock_out from clock_out_signoffs(new.id) s
    on conflict (time_entry_id, project_id) do update set by_id = excluded.by_id, reason = excluded.reason, ended_at = excluded.ended_at, out_at = excluded.out_at;
    insert into activity_log (entity_type, entity_id, action, description, changed_by)
    select 'project', s.project_id, 'clocked_out_by_office',
           p.full_name || ' clocked out at ' || btrim(to_char(new.clock_out at time zone 'Australia/Sydney', 'FMHH12:MI am')) || ' by the office, not signed off: "' || v_reason || '"', v_me
      from clock_out_signoffs(new.id) s join profiles p on p.id = new.staff_id;
  end if;
  delete from clock_out_overrides where time_entry_id = new.id and ended_at is null;
  delete from clock_out_holds where time_entry_id = new.id;
  return null;
end $$;
revoke execute on function public.trg_clock_out_needs_signoff() from public, anon, authenticated;
grant execute on function public.trg_clock_out_needs_signoff() to service_role;

-- ---------- the red bar ----------
-- as in 20270301000000, less the sign-offs a clock-out by the office came after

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
     and not exists (select 1 from job_wrapups w where w.project_id = p.id and (w.day > d.day or w.day = d.day
                       -- signed off in the morning, back in the afternoon, and the office ended that one
                       and not exists (select 1 from clock_out_overrides v where v.project_id = p.id and v.day = d.day and v.ended_at > w.answered_at)))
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

-- ---------- the pill and Home ----------
-- The job as job_signoff_facts gives it, with a row for a clock-out by the office nobody has signed off since

create or replace function public.job_signoff_office(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when o.id is null or (f.x->>'complete')::boolean then f.x else
           jsonb_set(f.x, '{rows}', (f.x->'rows') || jsonb_build_object('kind', 'signoff', 'key', 'signoff', 'state', 'amber', 'list', true,
             'reason', o.reason, 'who', b.full_name, 'at', o.ended_at, 'due', o.day, 'ask_to', o.staff_id, 'ask_name', s.full_name,
             'ask', (select jsonb_build_object('at', q.asked_at, 'by', a.full_name, 'post_id', q.post_id, 'who', w.full_name,
                              'answered', exists (select 1 from feed_comments c where c.post_id = q.post_id and c.author_id = q.person_id))
                       from job_wrapup_asks q join profiles a on a.id = q.asked_by join profiles w on w.id = q.person_id
                      where q.project_id = p_project_id and 'signoff' = any (q.about) and q.post_id is not null and q.asked_at > o.ended_at
                      order by q.asked_at desc limit 1))) end
    from (select job_signoff_facts(p_project_id) as x) f
    left join lateral (select * from clock_out_overrides v
                        where v.project_id = p_project_id and v.ended_at is not null
                          and not exists (select 1 from job_wrapups w where w.project_id = v.project_id and (w.day > v.day or w.day = v.day and w.answered_at >= v.ended_at))
                        order by v.day desc, v.ended_at desc limit 1) o on true
    left join profiles b on b.id = o.by_id
    left join profiles s on s.id = o.staff_id
$$;
revoke execute on function public.job_signoff_office(uuid) from public, anon, authenticated;
grant execute on function public.job_signoff_office(uuid) to service_role;

create or replace function public.job_ready_state(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_pricing_role() or not is_active_staff() then raise exception 'Only Admin, Finance or Sales can see this.'; end if;
  return job_signoff_office(p_project_id);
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
    cross join lateral (select job_signoff_office(p.id) as x) f
    cross join lateral (select jsonb_agg(r order by n) as rows from jsonb_array_elements(f.x->'rows') with ordinality as e(r, n)
                         where r->>'state' in ('amber', 'cross') and (r->>'list')::boolean and not coalesce((r #>> '{ask,answered}')::boolean, false)) m
   where p.job_number is not null and p.merged_into_project_id is null
     and (p.pipeline_stage in ('client_handover', 'ready_to_invoice')
          or (p.pipeline_stage in ('job_booked', 'job_not_complete', 'awaiting_action', 'awaiting_client_action', 'ready_to_book')
              and (exists (select 1 from job_wrapups w where w.project_id = p.id)
                   or exists (select 1 from clock_out_overrides v where v.project_id = p.id and v.ended_at is not null))))
     and m.rows is not null;
  return v_out;
end $$;
revoke execute on function public.job_wrapups_missing() from public, anon;
grant execute on function public.job_wrapups_missing() to authenticated;

-- ---------- merging two jobs ----------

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
  update clock_out_overrides v set project_id = new.merged_into_project_id
   where v.project_id = new.id
     and not exists (select 1 from clock_out_overrides k where k.project_id = new.merged_into_project_id and k.time_entry_id = v.time_entry_id);
  return new;
end $$;
revoke execute on function public.merge_carries_signoffs() from public, anon, authenticated;
