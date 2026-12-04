-- Item 125: meetings on the Schedule, and admin, TAFE, training or a meeting repeating every week
-- (owner, 2 Dec 2026: "schedule someone to admin without it being a job ... meetings as well as Tafe or
-- training. These need to have the ability to be recurring each week").
--
-- Time with no job was already bookable (schedule_assignments.project_id is optional, block_type says
-- what it is). Missing: a Meeting kind, and anything that repeats.
--   1. 'meeting' as a kind of booking. It is booked on the Schedule only; the time itself is clocked as
--      Admin, so nothing in timesheets, costing or payroll changes.
--   2. schedule_repeats: one row per weekly repeat (who, weekday, times, kind, note, first and last
--      date, dates left out by hand). schedule_assignments.repeat_id says which repeat made a booking.
--   3. schedule_repeat_fill: keeps each repeat booked for the next 8 weeks. It runs every night
--      (sweep-schedule-repeats) and when a repeat is made. A public holiday, a full day of approved
--      leave, or someone no longer active is left out, and a booking it made earlier comes off if a
--      holiday or leave has since landed on it.
--   4. schedule_repeat_add (a no-job booking becomes the first of a weekly repeat) and
--      schedule_repeat_remove (this one, or this and all after). Admin, Finance and Sales, the same
--      people who can change the Schedule.
--   5. The "You are booked" notification is sent once for a repeat, not once a week.
--   6. A repeat booking deleted or moved to another day by any other road (the assistant, a drag) is
--      remembered as taken off, so the next fill does not book it again.

-- ---------------------------------------------------------------------------------------------------
-- 1. Meeting
-- ---------------------------------------------------------------------------------------------------
alter table public.schedule_assignments drop constraint if exists schedule_assignments_block_type_check;
alter table public.schedule_assignments add constraint schedule_assignments_block_type_check
  check (block_type in ('job', 'site_visit', 'site_inspection', 'quoting', 'admin', 'maintenance', 'tafe', 'training', 'meeting', 'office', 'other'));

-- ---------------------------------------------------------------------------------------------------
-- 2. Weekly repeats
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.schedule_repeats (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),  -- 0 Sunday to 6 Saturday, as extract(dow)
  start_time time without time zone not null,
  end_time time without time zone not null,
  block_type text not null check (block_type in ('quoting', 'admin', 'maintenance', 'tafe', 'training', 'meeting', 'office', 'other')),
  note text,
  starts_on date not null,
  until date,                                   -- the last date it books; null runs until someone stops it
  skipped date[] not null default '{}',         -- dates taken off by hand ("just this one")
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists schedule_repeats_staff_id_idx on public.schedule_repeats (staff_id);
create index if not exists schedule_repeats_created_by_idx on public.schedule_repeats (created_by);

alter table public.schedule_repeats enable row level security;
-- Anyone signed in can see the Schedule, repeats included. Nobody writes the table directly: only
-- the functions below do.
drop policy if exists "Authenticated can view schedule repeats" on public.schedule_repeats;
create policy "Authenticated can view schedule repeats" on public.schedule_repeats
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on public.schedule_repeats from anon, authenticated;
grant select on public.schedule_repeats to authenticated;
grant all on public.schedule_repeats to service_role;

alter table public.schedule_assignments add column if not exists repeat_id uuid references public.schedule_repeats(id) on delete set null;
create index if not exists schedule_assignments_repeat_id_idx on public.schedule_assignments (repeat_id);

-- ---------------------------------------------------------------------------------------------------
-- 3. Keeping a repeat booked
-- ---------------------------------------------------------------------------------------------------
-- Books every repeat (or one) from today to p_weeks ahead, one booking per week on its weekday, and
-- takes off a booking it made earlier when a public holiday or a full day of approved leave has since
-- landed on that day. Returns how many bookings it added. Safe to run any number of times.
create or replace function public.schedule_repeat_fill(p_repeat_id uuid default null, p_weeks integer default 8)
returns integer language plpgsql security definer set search_path = public as $$
declare
  r schedule_repeats;
  d date;
  v_today date := sydney_today();
  v_last date;
  v_added integer := 0;
begin
  if auth.uid() is not null and not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  perform pg_advisory_xact_lock(20261228);  -- one fill at a time, so two runs can never book the same week twice
  perform set_config('teops.repeat_fill', 'on', true);

  -- Only a booking the fill made and nobody has touched: never the first one (a person booked it), and
  -- never one that has been handed to someone else.
  delete from schedule_assignments a
   using schedule_repeats r2
   where a.repeat_id = r2.id and (p_repeat_id is null or r2.id = p_repeat_id) and a.assignment_date >= v_today
     and a.assignment_date <> r2.starts_on and a.staff_id = r2.staff_id
     and (exists (select 1 from public_holidays h where h.holiday_date = a.assignment_date)
       or exists (select 1 from leave_requests l where l.staff_id = a.staff_id and l.status = 'approved' and l.hours is null
                   and a.assignment_date between l.start_date and l.end_date));

  for r in select * from schedule_repeats where (p_repeat_id is null or id = p_repeat_id) and (until is null or until >= v_today) loop
    if not exists (select 1 from profiles p where p.id = r.staff_id and p.active) then continue; end if;
    v_last := v_today + greatest(1, least(coalesce(p_weeks, 8), 26)) * 7;
    if r.until is not null and r.until < v_last then v_last := r.until; end if;
    d := greatest(r.starts_on, v_today);
    d := d + ((r.weekday - extract(dow from d)::integer + 7) % 7);
    while d <= v_last loop
      if not (d = any (r.skipped))
         and not exists (select 1 from schedule_assignments a where a.repeat_id = r.id and a.assignment_date = d)
         and not exists (select 1 from public_holidays h where h.holiday_date = d)
         and not exists (select 1 from leave_requests l where l.staff_id = r.staff_id and l.status = 'approved' and l.hours is null and d between l.start_date and l.end_date) then
        insert into schedule_assignments (staff_id, project_id, assignment_date, start_time, end_time, block_type, note, repeat_id, created_by)
        values (r.staff_id, null, d, r.start_time, r.end_time, r.block_type, r.note, r.id, r.created_by);
        v_added := v_added + 1;
      end if;
      d := d + 7;
    end loop;
  end loop;
  return v_added;
end;
$$;
-- Run by schedule_repeat_add and by the nightly job only.
revoke all on function public.schedule_repeat_fill(uuid, integer) from public, anon, authenticated;
grant execute on function public.schedule_repeat_fill(uuid, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------
-- 4. Making and stopping a repeat
-- ---------------------------------------------------------------------------------------------------
-- A booking with no job becomes the first of a weekly repeat on its weekday and times. p_until: the
-- last date, or null to run until someone stops it. The person is told once.
create or replace function public.schedule_repeat_add(p_assignment_id uuid, p_until date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  a schedule_assignments;
  v_id uuid;
  v_label text;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  select * into a from schedule_assignments where id = p_assignment_id for update;
  if not found then raise exception 'That booking no longer exists.'; end if;
  if a.project_id is not null or a.block_type in ('job', 'site_visit', 'site_inspection') then
    raise exception 'Only time with no job (admin, TAFE, training, a meeting) can repeat every week.';
  end if;
  if a.repeat_id is not null then raise exception 'That booking already repeats every week.'; end if;
  if p_until is not null and p_until < a.assignment_date then raise exception 'The last date is before the first one.'; end if;

  insert into schedule_repeats (staff_id, weekday, start_time, end_time, block_type, note, starts_on, until, created_by)
  values (a.staff_id, extract(dow from a.assignment_date)::integer, a.start_time, a.end_time, a.block_type, a.note, a.assignment_date, p_until, auth.uid())
  returning id into v_id;
  update schedule_assignments set repeat_id = v_id where id = a.id;
  perform schedule_repeat_fill(v_id, 8);
  -- told once: the "You are booked" for the first booking, sent a moment ago and not read yet, gives way to the repeat's own
  delete from notifications where user_id = a.staff_id and dedupe_key = 'sched:' || a.id || ':' || a.staff_id and read_at is null;

  v_label := coalesce(nullif(a.note, ''), case a.block_type when 'training' then 'Training' when 'meeting' then 'Meeting' when 'tafe' then 'TAFE'
    when 'quoting' then 'Quoting' when 'maintenance' then 'Maintenance' else 'Office / admin' end);
  perform create_notification(a.staff_id, 'scheduled', 'You are booked every ' || trim(to_char(a.assignment_date, 'Day')) || ': ' || v_label,
    substr(a.start_time::text, 1, 5) || ' to ' || substr(a.end_time::text, 1, 5) || ', from ' || to_char(a.assignment_date, 'DD Mon')
      || coalesce(' until ' || to_char(p_until, 'DD Mon YYYY'), ''),
    '/my-day.html', auth.uid(), 'repeat:' || v_id);
  return v_id;
end;
$$;
revoke all on function public.schedule_repeat_add(uuid, date) from public, anon;
grant execute on function public.schedule_repeat_add(uuid, date) to authenticated;

-- Taking a repeating booking off. 'one': just this date (it is left out from then on). 'after': this
-- one and every later one, and the repeat stops the day before. Earlier bookings stay as the record
-- of what happened. Returns how many bookings came off.
create or replace function public.schedule_repeat_remove(p_assignment_id uuid, p_scope text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  a schedule_assignments;
  v_n integer;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  select * into a from schedule_assignments where id = p_assignment_id for update;
  if not found then raise exception 'That booking no longer exists.'; end if;
  if a.repeat_id is null then raise exception 'That booking does not repeat.'; end if;
  if p_scope = 'one' then
    update schedule_repeats set skipped = array_append(skipped, a.assignment_date) where id = a.repeat_id and not (a.assignment_date = any (skipped));
    delete from schedule_assignments where id = a.id;
    return 1;
  elsif p_scope = 'after' then
    perform set_config('teops.repeat_fill', 'on', true);  -- the repeat is stopping: no need to remember each date
    update schedule_repeats set until = a.assignment_date - 1 where id = a.repeat_id;
    delete from schedule_assignments where repeat_id = a.repeat_id and assignment_date >= a.assignment_date;
    get diagnostics v_n = row_count;
    return v_n;
  end if;
  raise exception 'Just this one, or this and all after?';
end;
$$;
revoke all on function public.schedule_repeat_remove(uuid, text) from public, anon;
grant execute on function public.schedule_repeat_remove(uuid, text) to authenticated;

-- A repeat booking deleted, or moved to another day, by any other road (the assistant, a drag to
-- another day) would be booked again by the next fill. The date it left is remembered as taken off.
create or replace function public.schedule_repeat_left_date()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.repeat_id is null or coalesce(current_setting('teops.repeat_fill', true), '') = 'on' then return null; end if;
  if tg_op = 'UPDATE' and new.repeat_id is not distinct from old.repeat_id and new.assignment_date = old.assignment_date then return null; end if;
  update schedule_repeats set skipped = array_append(skipped, old.assignment_date)
   where id = old.repeat_id and not (old.assignment_date = any (skipped));
  return null;
end;
$$;
revoke all on function public.schedule_repeat_left_date() from public, anon, authenticated;
drop trigger if exists trg_schedule_repeat_left_date on public.schedule_assignments;
create trigger trg_schedule_repeat_left_date after delete or update of assignment_date, repeat_id on public.schedule_assignments
  for each row execute function public.schedule_repeat_left_date();

-- ---------------------------------------------------------------------------------------------------
-- 5. One notification for a repeat
-- ---------------------------------------------------------------------------------------------------
-- trg_notify_schedule as in the baseline, with the lines marked "item 125".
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
