-- Item 122 part 1: the job plan every job goes on (owner, 2, 9 and 10 Dec 2026).
--
--   1. job_windows: a job can be put on hold with a ticked reason (it leaves the chart and the crew
--      load until it is put back), and a quote can be marked likely to go ahead (it holds a place on
--      the plan with dates of its own).
--   2. job_window_moves: every change of a bar's dates, and every hold, written by a trigger so no
--      road can forget it. The Plan shows it as the job's move history and Undo puts the last one back.
--   3. TAFE days from TAFE's own spreadsheet: profiles.tafe_student_number, schedule_assignments.tafe_sheet,
--      and tafe_days_save, which swaps a person's coming TAFE days for the sheet's in one go.
--   4. plan_capacity: who is on the tools and for how many days a week, read from the Overheads
--      calculator (overhead_people), with their leave and the time they are booked off the tools.
--      The Overheads tables stay Finance only: this hands out days, never pay.
--
-- profiles.on_tools (the Plan's own ticks) is no longer read by any code. The column itself is dropped
-- in the next plan migration, so the release can run this file before the new code is live without the
-- old Plan view breaking in between.
--
-- Safe to run twice.

-- ---------------------------------------------------------------------------------------------------
-- 1. On hold, and likely quotes
-- ---------------------------------------------------------------------------------------------------
alter table public.job_windows
  add column if not exists hold_reason text,
  add column if not exists hold_note text,
  add column if not exists hold_check_on date,
  add column if not exists held_at timestamptz,
  add column if not exists held_by uuid references public.profiles(id) on delete set null,
  add column if not exists likely boolean not null default false;

alter table public.job_windows drop constraint if exists job_windows_hold_reason_check;
alter table public.job_windows add constraint job_windows_hold_reason_check
  check (hold_reason is null or hold_reason in ('client', 'gear', 'approval', 'other'));
-- a job on hold has no dates: it is off the chart until it is put back
alter table public.job_windows drop constraint if exists job_windows_hold_no_dates_check;
alter table public.job_windows add constraint job_windows_hold_no_dates_check
  check (hold_reason is null or start_date is null);
create index if not exists job_windows_held_by_idx on public.job_windows (held_by);

-- ---------------------------------------------------------------------------------------------------
-- 2. Move history
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.job_window_moves (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.job_windows(id) on delete cascade,
  from_start date,
  from_end date,
  to_start date,
  to_end date,
  note text,                                    -- 'On hold: Waiting on client', 'Off hold'
  moved_by uuid references public.profiles(id) on delete set null,
  moved_at timestamptz not null default now()
);
create index if not exists job_window_moves_window_idx on public.job_window_moves (window_id, moved_at desc);
create index if not exists job_window_moves_moved_by_idx on public.job_window_moves (moved_by);

alter table public.job_window_moves enable row level security;
-- Anyone signed in can read the history (they can already read the plan). Nobody writes it by hand:
-- only the trigger below does.
drop policy if exists "Staff read job window moves" on public.job_window_moves;
create policy "Staff read job window moves" on public.job_window_moves
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on public.job_window_moves from anon, authenticated;
grant select on public.job_window_moves to authenticated;
grant all on public.job_window_moves to service_role;

create or replace function public.job_window_log_move()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_note text;
begin
  if tg_op = 'INSERT' then
    if new.start_date is null then return null; end if;
    insert into job_window_moves (window_id, to_start, to_end, moved_by)
    values (new.id, new.start_date, new.end_date, coalesce(auth.uid(), new.updated_by));
    return null;
  end if;
  if new.start_date is not distinct from old.start_date and new.end_date is not distinct from old.end_date
     and new.hold_reason is not distinct from old.hold_reason then
    return null;
  end if;
  if new.hold_reason is distinct from old.hold_reason then
    v_note := case when new.hold_reason is null then 'Off hold'
      else 'On hold: ' || case new.hold_reason when 'client' then 'Waiting on client' when 'gear' then 'Waiting on gear'
        when 'approval' then 'Waiting on approval' else coalesce(nullif(left(new.hold_note, 80), ''), 'Other') end end;
  end if;
  insert into job_window_moves (window_id, from_start, from_end, to_start, to_end, note, moved_by)
  values (new.id, old.start_date, old.end_date, new.start_date, new.end_date, v_note, coalesce(auth.uid(), new.updated_by));
  return null;
exception when others then
  -- the history never stops a job being moved
  raise warning 'job_window_log_move failed: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.job_window_log_move() from public, anon, authenticated;
drop trigger if exists trg_job_window_log_move on public.job_windows;
create trigger trg_job_window_log_move after insert or update of start_date, end_date, hold_reason on public.job_windows
  for each row execute function public.job_window_log_move();

-- ---------------------------------------------------------------------------------------------------
-- 3. TAFE days from TAFE's spreadsheet
-- ---------------------------------------------------------------------------------------------------
-- only tafe_days_save reads and writes the student number (it refuses a sheet for someone else)
alter table public.profiles add column if not exists tafe_student_number text; -- no grant
alter table public.schedule_assignments add column if not exists tafe_sheet boolean not null default false;

-- trg_notify_schedule as in 20261228000000, with the line marked "item 122": a sheet of forty TAFE
-- days tells the apprentice once (tafe_days_save), not forty times.
CREATE OR REPLACE FUNCTION public.trg_notify_schedule()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_label text;
begin
  if tg_op = 'UPDATE' and old.staff_id = new.staff_id then return new; end if;
  -- item 125: a weekly repeat tells the person once (schedule_repeat_add), not once for every week it books
  if new.repeat_id is not null and coalesce(current_setting('teops.repeat_fill', true), '') = 'on' then return new; end if;
  -- item 122: so does a TAFE sheet
  if tg_op = 'INSERT' and new.tafe_sheet then return new; end if;
  v_label := coalesce(notif_job_label(new.project_id), nullif(new.note, ''), case new.block_type when 'training' then 'Training' when 'meeting' then 'Meeting' when 'tafe' then 'TAFE' when 'admin' then 'Office / admin' when 'office' then 'Office / admin' when 'site_inspection' then 'Site inspection' else 'Booking' end);
  perform create_notification(new.staff_id, 'scheduled',
    'You are booked: ' || v_label,
    to_char(new.assignment_date, 'Dy DD Mon') || ', ' || substr(new.start_time::text, 1, 5) || ' to ' || substr(new.end_time::text, 1, 5),
    '/my-day.html', auth.uid(), 'sched:' || new.id || ':' || new.staff_id);
  return new;
exception when others then
  raise warning 'notification trigger % failed: %', tg_name, sqlerrm;
  return new;
end $function$;
revoke all on function public.trg_notify_schedule() from public, anon, authenticated;
grant execute on function public.trg_notify_schedule() to service_role;

-- The sheet is the truth from today on. In one go: the person's coming TAFE days (from an earlier
-- sheet, or a weekly TAFE repeat) come off, the sheet's days from today on go on, and any weekly TAFE
-- repeat stops. A TAFE day booked by hand on one of the sheet's dates is replaced too, so no day is
-- booked twice. Days already past are left as they are. p_days is a list of
-- { "date": "2027-02-01", "start": "08:00", "end": "15:45", "unit": "CD0007" }, one per date.
-- A sheet with a different student number from the one saved on the person is refused (error code
-- TAFE1); an Admin who has checked it is the right person passes p_replace_student to save the new number.
-- Returns { added, removed, repeats_stopped, clashes: [{ date, label }] } where a clash is something
-- else the person is already booked on that day (shown to whoever uploaded, nothing is moved).
create or replace function public.tafe_days_save(p_staff uuid, p_student text, p_days jsonb, p_replace_student boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_today date := sydney_today();
  v_student text := nullif(trim(coalesce(p_student, '')), '');
  v_saved text;
  v_name text;
  v_other text;
  v_removed integer := 0;
  v_added integer := 0;
  v_stopped integer := 0;
  v_first date;
  v_last date;
  v_clashes jsonb;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  select full_name, tafe_student_number into v_name, v_saved from profiles where id = p_staff and active for update;
  if not found then raise exception 'That person is not on the team any more.'; end if;
  if v_saved is not null and v_student is not null and v_saved <> v_student then
    if not (coalesce(p_replace_student, false) and is_admin()) then
      raise exception 'This sheet is for student %, and % is student %. Check it is the right person.', v_student, coalesce(v_name, 'this person'), v_saved
        using errcode = 'TAFE1';
    end if;
    v_saved := null; -- an Admin has said this is their sheet: the new number is saved below
  end if;
  if v_student is not null then
    select full_name into v_other from profiles where tafe_student_number = v_student and id <> p_staff limit 1;
    if v_other is not null then raise exception 'Student % is %. Upload this sheet on their page.', v_student, v_other; end if;
  end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then raise exception 'There are no TAFE days in that sheet.'; end if;
  if jsonb_array_length(p_days) > 400 then raise exception 'That is more TAFE days than a year holds. Check the sheet.'; end if;
  -- checked here too, not only on the page: a sheet of past days would clear the coming TAFE days and add none
  if not exists (select 1 from jsonb_array_elements(p_days) x where (x ->> 'date')::date >= v_today) then
    raise exception 'Every TAFE day in that sheet has passed. Upload this year''s sheet.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_days) x where (x ->> 'start')::time >= (x ->> 'end')::time) then
    raise exception 'A TAFE day in that sheet finishes before it starts.';
  end if;
  if (select count(*) from jsonb_array_elements(p_days) x) <> (select count(distinct (x ->> 'date')::date) from jsonb_array_elements(p_days) x) then
    raise exception 'The same date is in that sheet twice.';
  end if;

  if v_student is not null and v_saved is distinct from v_student then update profiles set tafe_student_number = v_student where id = p_staff; end if;

  -- the repeats are stopping and the sheet's days are told once below: no need to remember each date
  perform set_config('teops.repeat_fill', 'on', true);
  update schedule_repeats set until = v_today - 1
   where staff_id = p_staff and block_type = 'tafe' and (until is null or until >= v_today);
  get diagnostics v_stopped = row_count;
  delete from schedule_assignments
   where staff_id = p_staff and block_type = 'tafe' and assignment_date >= v_today
     and (tafe_sheet or repeat_id is not null or assignment_date in (select (x ->> 'date')::date from jsonb_array_elements(p_days) x));
  get diagnostics v_removed = row_count;

  insert into schedule_assignments (staff_id, project_id, assignment_date, start_time, end_time, block_type, note, tafe_sheet, created_by)
  select p_staff, null, (x ->> 'date')::date, (x ->> 'start')::time, (x ->> 'end')::time, 'tafe', nullif(left(trim(coalesce(x ->> 'unit', '')), 120), ''), true, auth.uid()
    from jsonb_array_elements(p_days) x
   where (x ->> 'date')::date >= v_today;
  get diagnostics v_added = row_count;

  select coalesce(jsonb_agg(jsonb_build_object('date', a.assignment_date, 'label', coalesce(notif_job_label(a.project_id), nullif(a.note, ''), a.block_type)) order by a.assignment_date), '[]'::jsonb)
    into v_clashes
    from schedule_assignments a
   where a.staff_id = p_staff and a.assignment_date >= v_today and a.block_type <> 'tafe'
     and a.assignment_date in (select (x ->> 'date')::date from jsonb_array_elements(p_days) x);

  if v_added > 0 then
    select min((x ->> 'date')::date), max((x ->> 'date')::date) into v_first, v_last
      from jsonb_array_elements(p_days) x where (x ->> 'date')::date >= v_today;
    perform create_notification(p_staff, 'scheduled', 'Your TAFE days are on the Schedule',
      v_added || ' day' || case when v_added = 1 then '' else 's' end || ', ' || to_char(v_first, 'DD Mon') || ' to ' || to_char(v_last, 'DD Mon YYYY'),
      '/my-day.html', auth.uid(), 'tafe-sheet:' || p_staff || ':' || v_today);
  end if;
  return jsonb_build_object('added', v_added, 'removed', v_removed, 'repeats_stopped', v_stopped, 'clashes', v_clashes);
end;
$$;
revoke all on function public.tafe_days_save(uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.tafe_days_save(uuid, text, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 4. Crew capacity from the Overheads calculator
-- ---------------------------------------------------------------------------------------------------
-- Who counts in the plan's crew load and by how much, in one place: the Overheads calculator's people
-- (the Billable tick, Days a week and Training days, with the calculator's own defaults). Returns
--   crew:  [{ id, name, days_per_week, training_days, tafe_ahead }]   tafe_ahead: TAFE or training days booked from today
--   leave: [{ staff_id, start_date, end_date }]                       approved whole days for the crew
--   off:   [{ staff_id, day, hours }]                                 time booked that is not a job (TAFE, training,
--                                                                     admin, a meeting, quoting, a site visit)
-- Any active staff member may call it (they all see the Plan); the server calls it as itself. It
-- returns days and dates only, nothing about pay.
create or replace function public.plan_capacity(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s overhead_settings%rowtype;
  v_today date := sydney_today();
  v_out jsonb;
begin
  if auth.uid() is not null and not exists (select 1 from profiles where id = auth.uid() and active) then
    raise exception 'Only staff can see the plan.';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then raise exception 'Give a start and an end, at most two years apart.'; end if;
  select * into s from overhead_settings where id = 1;
  with crew as (
    select p.id, p.full_name,
      least(coalesce(op.days_per_week, s.default_days_per_week, 5), 5) as dpw,
      greatest(coalesce(op.training_days, s.default_training_days, 0), 0) as training_days
    from profiles p
    left join overhead_people op on op.profile_id = p.id
    where p.active
      and coalesce(op.billable, p.role in ('staff', 'sales'))
      and coalesce(op.days_per_week, s.default_days_per_week, 5) > 0)
  select jsonb_build_object(
    'crew', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.full_name, 'days_per_week', c.dpw, 'training_days', c.training_days,
        'tafe_ahead', (select count(*) from schedule_assignments a where a.staff_id = c.id and a.block_type in ('tafe', 'training') and a.assignment_date >= v_today))
        order by c.full_name) from crew c), '[]'::jsonb),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('staff_id', l.staff_id, 'start_date', l.start_date, 'end_date', l.end_date))
        from leave_requests l join crew c on c.id = l.staff_id
        where l.status = 'approved' and l.hours is null and l.end_date >= p_from and l.start_date <= p_to), '[]'::jsonb),
    'off', coalesce((select jsonb_agg(jsonb_build_object('staff_id', o.staff_id, 'day', o.assignment_date, 'hours', o.hours))
        from (select a.staff_id, a.assignment_date,
                round(sum(greatest(0, extract(epoch from (a.end_time - a.start_time)) / 3600.0))::numeric, 2) as hours
              from schedule_assignments a join crew c on c.id = a.staff_id
              where a.block_type <> 'job' and a.assignment_date between p_from and p_to
              group by a.staff_id, a.assignment_date) o), '[]'::jsonb))
    into v_out;
  return v_out;
end;
$$;
revoke all on function public.plan_capacity(date, date) from public, anon;
grant execute on function public.plan_capacity(date, date) to authenticated, service_role;
