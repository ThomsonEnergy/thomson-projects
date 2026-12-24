-- Item 205: a group booked on the Schedule at once (Cooper, 23 Dec 2026: "is there a way we can book
-- meetings like a standing Wednesday morning meeting and a Friday morning toolbox"). One row per group
-- booking says what, when, where and who; each person keeps their own weekly repeat and bookings
-- (item 125), so everything that reads the Schedule works as it does now.
--   1. staff_group / staff_groups: who is an apprentice, who is a tradesman, from the job title. The one
--      place that decides it: the group buttons, new starters, and the kind of time a clock-in starts on.
--   2. schedule_meetings, and meeting_id on schedule_repeats and schedule_assignments.
--   3. schedule_meeting_sync: brings the people of each group up to date. schedule_repeat_fill (every
--      night, and on every save) runs it first, and skips a person's TAFE day for a group booking.
--   4. schedule_meeting_save, schedule_meeting_remove, schedule_meeting_start_jobs: Admin, Finance, Sales.
--   5. time_offer_option_status and book_time_offer: a meeting on a later day of a longer job no longer blocks the client's pick, that
--      person starts after it.
-- One new table. No data changed, nothing dropped, safe to run twice.

-- ---------------------------------------------------------------------------------------------------
-- 1. Groups, from the job title
-- ---------------------------------------------------------------------------------------------------
create or replace function public.staff_group(p_job_title text)
returns text language sql immutable set search_path = public as $$
  select case when p_job_title ~* 'apprentice|trade assistant|trades assistant' then 'apprentices'
              when p_job_title ~* 'electrician' then 'tradesmen' end;
$$;
revoke all on function public.staff_group(text) from public, anon;
grant execute on function public.staff_group(text) to authenticated, service_role;

-- Every active person, their group (null: neither) and the kind of time theirs starts on. Reads profiles as the caller.
create or replace function public.staff_groups()
returns table (staff_id uuid, staff_group text, start_kind text) language sql stable set search_path = public as $$
  select p.id, g, case when g = 'apprentices' then 'maintenance' else 'admin' end
    from profiles p cross join lateral staff_group(p.job_title) g where p.active;
$$;
revoke all on function public.staff_groups() from public, anon;
grant execute on function public.staff_groups() to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- 2. The group booking
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.schedule_meetings (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'meeting' check (kind in ('meeting', 'maintenance', 'training', 'admin')),
  title text not null check (length(title) between 1 and 120),
  place text,
  starts_on date not null,                      -- the first date it is as it is now: a change moves it to the week changed
  start_time time without time zone not null,
  end_time time without time zone not null,
  who text not null default 'everyone' check (who in ('everyone', 'tradesmen', 'apprentices')),
  added uuid[] not null default '{}',           -- ticked by hand on top of the group
  left_out uuid[] not null default '{}',        -- unticked by hand from the group
  repeats boolean not null default false,       -- every week; false is one day (until = that day)
  until date,                                   -- the last date it books; null runs until someone stops it
  skipped date[] not null default '{}',         -- weeks taken off for everyone
  earlier jsonb not null default '[]',          -- weeks still ahead from before a change of day or time: [{ starts_on, last, start_time, end_time }]
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint schedule_meetings_times_check check (end_time > start_time)
);
create index if not exists schedule_meetings_created_by_idx on public.schedule_meetings (created_by);

alter table public.schedule_meetings enable row level security;
-- Everyone on the team can see the Schedule. Nobody writes the table directly: only the functions below.
drop policy if exists "Staff read schedule meetings" on public.schedule_meetings;
create policy "Staff read schedule meetings" on public.schedule_meetings
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists "Active staff only" on public.schedule_meetings;
create policy "Active staff only" on public.schedule_meetings as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
revoke all on public.schedule_meetings from anon, authenticated;
grant select on public.schedule_meetings to authenticated;
grant all on public.schedule_meetings to service_role;

alter table public.schedule_repeats add column if not exists meeting_id uuid references public.schedule_meetings(id) on delete cascade;
create index if not exists schedule_repeats_meeting_id_idx on public.schedule_repeats (meeting_id);
alter table public.schedule_assignments add column if not exists meeting_id uuid references public.schedule_meetings(id) on delete set null;
create index if not exists schedule_assignments_meeting_id_idx on public.schedule_assignments (meeting_id);

-- The day and times of a group booking, stretch by stretch: a change made from a later week leaves the
-- weeks before it as they were. A week belongs to the stretch its Sunday is in.
create or replace function public.schedule_meeting_weeks(p_meeting uuid)
returns table (starts_on date, last date, start_time time, end_time time) language sql stable security definer set search_path = public as $$
  select x.starts_on, x.last, x.start_time, x.end_time from schedule_meetings m, jsonb_to_recordset(m.earlier) x(starts_on date, last date, start_time time, end_time time) where m.id = p_meeting
  union all
  select m.starts_on, 'infinity', m.start_time, m.end_time from schedule_meetings m where m.id = p_meeting
  order by 2;
$$;
revoke all on function public.schedule_meeting_weeks(uuid) from public, anon, authenticated;
grant execute on function public.schedule_meeting_weeks(uuid) to service_role;

-- The day's notes or recording on the Meetings page belong to the group booking, whatever either is called:
-- one per day, however many people tap Open at once.
alter table public.meetings add column if not exists schedule_meeting_id uuid references public.schedule_meetings(id) on delete set null;
create unique index if not exists meetings_schedule_meeting_day_idx on public.meetings (schedule_meeting_id, meeting_date);

-- ---------------------------------------------------------------------------------------------------
-- 3. Keeping the people and the weeks right
-- ---------------------------------------------------------------------------------------------------
-- Why nothing is booked for someone that day, or null: a public holiday, a full day of leave, or (for a
-- group booking, p_tafe) their TAFE day.
create or replace function public.schedule_day_off(p_staff uuid, p_day date, p_tafe boolean)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public_holidays h where h.holiday_date = p_day) then 'public holiday'
    when exists (select 1 from leave_requests l where l.staff_id = p_staff and l.status = 'approved' and l.hours is null and p_day between l.start_date and l.end_date) then 'on leave'
    when p_tafe and exists (select 1 from schedule_assignments t where t.staff_id = p_staff and t.assignment_date = p_day and t.block_type = 'tafe') then 'at TAFE' end;
$$;
revoke all on function public.schedule_day_off(uuid, date, boolean) from public, anon, authenticated;
grant execute on function public.schedule_day_off(uuid, date, boolean) to service_role;

-- Who a group booking is for right now.
create or replace function public.schedule_meeting_people(p_meeting uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from schedule_meetings m join profiles p on p.active
   where m.id = p_meeting and not (p.id = any (m.left_out))
     and (m.who = 'everyone' or m.who = staff_group(p.job_title) or p.id = any (m.added));
$$;
revoke all on function public.schedule_meeting_people(uuid) from public, anon, authenticated;
grant execute on function public.schedule_meeting_people(uuid) to service_role;

-- "You are booked every Friday: Toolbox" or, for one day, "You are booked: Toolbox". p_changed: the same
-- people hear that it moved. Only someone with a booking still to come is told, each thing once.
create or replace function public.schedule_meeting_tell(p_meeting uuid, p_staff uuid[], p_changed boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  m schedule_meetings;
  s uuid;
  v_every text;
  v_when text;
begin
  select * into m from schedule_meetings where id = p_meeting;
  if not found then return; end if;
  v_every := case when m.repeats then 'every ' || trim(to_char(m.starts_on, 'Day')) else to_char(m.starts_on, 'Dy FMDD Mon') end;
  v_when := to_char(m.start_time, 'FMHH12:MI am') || ' to ' || to_char(m.end_time, 'FMHH12:MI am') || coalesce(', ' || nullif(m.place, ''), '');
  foreach s in array coalesce(p_staff, '{}') loop
    if not exists (select 1 from schedule_assignments a where a.meeting_id = m.id and a.staff_id = s and a.assignment_date >= sydney_today()) then continue; end if;
    perform create_notification(s, 'scheduled',
      case when p_changed then m.title || ' has changed: ' || v_every
           when m.repeats then 'You are booked ' || v_every || ': ' || m.title
           else 'You are booked: ' || m.title end,
      case when m.repeats or p_changed then v_when || coalesce(' until ' || to_char(case when m.repeats then m.until end, 'FMDD Mon YYYY'), '') else v_every || ', ' || v_when end,
      '/my-day.html', auth.uid(),
      'group:' || m.id || ':' || case when p_changed then md5(v_every || v_when || clock_timestamp()::text) else 'booked:' || sydney_today() end);
  end loop;
end;
$$;
revoke all on function public.schedule_meeting_tell(uuid, uuid[], boolean) from public, anon, authenticated;
grant execute on function public.schedule_meeting_tell(uuid, uuid[], boolean) to service_role;

-- Everyone who should be in a group booking has a repeat, and nobody else does. p_from: the day it
-- counts from (tonight's run gives none: today). Someone taken off from a later week keeps the weeks
-- before it: their repeat already stops earlier than the group's, so it is left alone.
-- Returns the people it added.
create or replace function public.schedule_meeting_sync(p_meeting uuid, p_from date default null)
returns uuid[] language plpgsql security definer set search_path = public as $$
declare
  m schedule_meetings;
  v_from date;
  v_new uuid[];
begin
  select * into m from schedule_meetings where id = p_meeting for update;
  if not found then return '{}'; end if;
  v_from := greatest(coalesce(p_from, sydney_today()), sydney_today());
  if m.until is not null and m.until < v_from then return '{}'; end if;
  perform set_config('teops.repeat_fill', 'on', true);

  -- no longer in it: off from that day on, what has been stays
  with gone as (
    update schedule_repeats r set until = v_from - 1
     where r.meeting_id = m.id and (r.until is null or r.until >= v_from) and r.staff_id not in (select schedule_meeting_people(m.id))
       and (r.until is not distinct from m.until or not exists (select 1 from profiles p where p.id = r.staff_id and p.active))
    returning r.id, r.staff_id)
  delete from schedule_assignments a using gone where a.repeat_id = gone.id and a.staff_id = gone.staff_id and a.assignment_date >= v_from;

  with added as (
    insert into schedule_repeats (staff_id, weekday, start_time, end_time, block_type, note, starts_on, until, skipped, created_by, meeting_id)
    select p, extract(dow from m.starts_on)::integer, m.start_time, m.end_time, m.kind, m.title, greatest(v_from, (select min(w.starts_on) from schedule_meeting_weeks(m.id) w where w.last >= v_from)), m.until, m.skipped, m.created_by, m.id
      from schedule_meeting_people(m.id) p
     where not exists (select 1 from schedule_repeats r where r.meeting_id = m.id and r.staff_id = p and (r.until is null or r.until >= v_from))
    returning staff_id)
  select coalesce(array_agg(staff_id), '{}') into v_new from added;
  return v_new;
end;
$$;
revoke all on function public.schedule_meeting_sync(uuid, date) from public, anon, authenticated;
grant execute on function public.schedule_meeting_sync(uuid, date) to service_role;

-- schedule_repeat_fill as in 20261228000000, with the lines marked "item 205".
create or replace function public.schedule_repeat_fill(p_repeat_id uuid default null, p_weeks integer default 8)
returns integer language plpgsql security definer set search_path = public as $$
declare
  r schedule_repeats;
  d date;
  v_today date := sydney_today();
  v_last date;
  v_added integer := 0;
  v_meeting uuid;                       -- item 205
  v_new uuid[];                         -- item 205
  g schedule_meetings;                  -- item 205
  w record;                             -- item 205: only ever read inside a group booking's own branch
  v_first date;                         -- item 205: the first day of that week's stretch
begin
  if auth.uid() is not null and not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  perform pg_advisory_xact_lock(20261228);  -- one fill at a time, so two runs can never book the same week twice
  perform set_config('teops.repeat_fill', 'on', true);

  -- item 205: a new starter, a new title or someone who left: each group is brought up to date first
  if p_repeat_id is null then
    for v_meeting in select id from schedule_meetings where until is null or until >= v_today loop
      perform schedule_meeting_sync(v_meeting);
    end loop;
  end if;

  -- Only a booking the fill made and nobody has touched: never the first one (a person booked it), and
  -- never one that has been handed to someone else. item 205: a group booking's first one was made here
  -- too, and gives way to a TAFE day as well.
  delete from schedule_assignments a
   using schedule_repeats r2
   where a.repeat_id = r2.id and (p_repeat_id is null or r2.id = p_repeat_id) and a.assignment_date >= v_today
     and (r2.meeting_id is not null or a.assignment_date <> r2.starts_on) and a.staff_id = r2.staff_id
     and schedule_day_off(a.staff_id, a.assignment_date, r2.meeting_id is not null) is not null;

  for r in select * from schedule_repeats where (p_repeat_id is null or id = p_repeat_id) and (until is null or until >= v_today) loop
    if not exists (select 1 from profiles p where p.id = r.staff_id and p.active) then continue; end if;
    v_last := v_today + greatest(1, least(coalesce(p_weeks, 8), 26)) * 7;
    -- item 205: one day booked further ahead than that is still booked now, and nobody goes on past the group
    if r.meeting_id is not null then
      select * into g from schedule_meetings where id = r.meeting_id;
      v_last := least(greatest(v_last, g.starts_on), g.until);
    end if;
    if r.until is not null and r.until < v_last then v_last := r.until; end if;
    d := greatest(r.starts_on, v_today);
    -- item 205: a group booking goes week by week from the Monday, on the day and times of that week's stretch
    d := case when r.meeting_id is null then d + ((r.weekday - extract(dow from d)::integer + 7) % 7) else date_trunc('week', d)::date end;
    while d <= v_last loop
      if r.meeting_id is not null then
        select * into w from schedule_meeting_weeks(r.meeting_id) x where x.last >= d + 6 limit 1;
        d := d + extract(isodow from w.starts_on)::integer - 1;
        r.start_time := w.start_time; r.end_time := w.end_time; v_first := w.starts_on;
      end if;
      if (r.meeting_id is null or (d <= v_last and d >= greatest(r.starts_on, v_today, v_first))) and not (d = any (r.skipped))
         and not exists (select 1 from schedule_assignments a where a.repeat_id = r.id and a.assignment_date = d)
         and schedule_day_off(r.staff_id, d, r.meeting_id is not null) is null then
        insert into schedule_assignments (staff_id, project_id, assignment_date, start_time, end_time, block_type, note, repeat_id, created_by, meeting_id)
        values (r.staff_id, null, d, r.start_time, r.end_time, r.block_type, r.note, r.id, r.created_by, r.meeting_id);
        v_added := v_added + 1;
      end if;
      d := case when r.meeting_id is null then d else date_trunc('week', d)::date end + 7;
    end loop;
  end loop;

  -- item 205: whoever this run added to a group hears it, once
  if p_repeat_id is null then
    for v_meeting, v_new in select meeting_id, array_agg(staff_id) from schedule_repeats where meeting_id is not null and created_at = now() group by 1 loop
      perform schedule_meeting_tell(v_meeting, v_new);
    end loop;
  end if;
  return v_added;
end;
$$;
revoke all on function public.schedule_repeat_fill(uuid, integer) from public, anon, authenticated;
grant execute on function public.schedule_repeat_fill(uuid, integer) to service_role;

-- schedule_repeat_remove as in 20261228000000, with the line marked "item 205": one person taken off a
-- group for good is left out of it, or tonight's run would put them back.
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
  -- item 205: one of a group that was dragged to somebody else: only that one comes off, the person it came from stays in the group
  if p_scope = 'after' and a.meeting_id is not null and not exists (select 1 from schedule_repeats r where r.id = a.repeat_id and r.staff_id = a.staff_id) then p_scope := 'one'; end if;
  if p_scope = 'one' then
    update schedule_repeats set skipped = array_append(skipped, a.assignment_date) where id = a.repeat_id and not (a.assignment_date = any (skipped));
    delete from schedule_assignments where id = a.id;
    return 1;
  elsif p_scope = 'after' then
    perform set_config('teops.repeat_fill', 'on', true);  -- the repeat is stopping: no need to remember each date
    update schedule_repeats set until = a.assignment_date - 1 where id = a.repeat_id;
    -- item 205
    update schedule_meetings m set left_out = array_append(m.left_out, r.staff_id), added = array_remove(m.added, r.staff_id)
      from schedule_repeats r where r.id = a.repeat_id and m.id = r.meeting_id and not (r.staff_id = any (m.left_out));
    delete from schedule_assignments where repeat_id = a.repeat_id and assignment_date >= a.assignment_date;
    get diagnostics v_n = row_count;
    return v_n;
  end if;
  raise exception 'Just this one, or this and all after?';
end;
$$;
revoke all on function public.schedule_repeat_remove(uuid, text) from public, anon;
grant execute on function public.schedule_repeat_remove(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 4. Booking, changing and taking off a group
-- ---------------------------------------------------------------------------------------------------
-- The jobs that sit under a group booking from p_from on (p_booking: under one person's only):
-- [{ id, name, date, start, end, label, informed, after }]. after: when that job can start, null when it
-- cannot just start later. The one place that decides it: the box that asks, and the move itself.
create or replace function public.schedule_meeting_jobs(p_meeting uuid, p_from date default null, p_booking uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'name', p.full_name, 'date', j.assignment_date,
        'start', to_char(j.start_time, 'HH24:MI'), 'end', to_char(j.end_time, 'HH24:MI'), 'label', notif_job_label(j.project_id),
        'informed', j.client_informed_at is not null,
        'after', case when a.start_time <= j.start_time and a.end_time < j.end_time then to_char(a.end_time, 'HH24:MI') end)
        order by j.assignment_date, p.full_name), '[]'::jsonb)
    from schedule_assignments a
    join schedule_assignments j on j.staff_id = a.staff_id and j.assignment_date = a.assignment_date and j.project_id is not null
      and j.start_time < a.end_time and a.start_time < j.end_time
    join profiles p on p.id = j.staff_id
    where a.meeting_id = p_meeting and a.assignment_date >= greatest(p_from, sydney_today()) and (p_booking is null or a.id = p_booking));
end;
$$;
revoke all on function public.schedule_meeting_jobs(uuid, date, uuid) from public, anon;
grant execute on function public.schedule_meeting_jobs(uuid, date, uuid) to authenticated;

-- p: { id (a change), from (the week that was opened), kind, title, place, date, start, end, who,
--      added [ids], left_out [ids], repeats, until }. A change counts from the week that was opened: that
-- one and every later one, for everybody; earlier ones stay. The day and times are only touched when they were
-- changed. A booking one person had moved or re-timed by hand keeps its own day and times unless the group's
-- day changes, and a week that was taken off stays off. All or nothing.
-- Returns { id, away: [{ name, why }] on the first date, jobs: as schedule_meeting_jobs }.
create or replace function public.schedule_meeting_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o schedule_meetings;
  m schedule_meetings;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_today date := sydney_today();
  v_date date := (p ->> 'date')::date;
  v_from date;
  v_repeats boolean := coalesce((p ->> 'repeats')::boolean, false);
  v_until date := nullif(p ->> 'until', '')::date;
  w record;
  v_moved boolean := false;             -- the day changes
  v_timed boolean := false;             -- the day or the times change
  v_low date;                           -- the first day this change touches
  v_were uuid[] := '{}';
  v_new uuid[];
  v_rep uuid;
  v_out jsonb;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  m.kind := coalesce(nullif(p ->> 'kind', ''), 'meeting');
  m.title := left(trim(coalesce(p ->> 'title', '')), 120);
  m.place := nullif(left(trim(coalesce(p ->> 'place', '')), 120), '');
  m.start_time := (p ->> 'start')::time;
  m.end_time := (p ->> 'end')::time;
  m.who := nullif(p ->> 'who', '');
  m.added := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p -> 'added', '[]')) x);
  m.left_out := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p -> 'left_out', '[]')) x);
  if m.kind not in ('meeting', 'maintenance', 'training', 'admin') then raise exception 'Pick Meeting, Maintenance, Training or Admin.'; end if;
  if m.title = '' then raise exception 'Give it a name.'; end if;
  if v_date is null or m.start_time is null or m.end_time is null then raise exception 'Pick the day and both times.'; end if;
  if m.end_time <= m.start_time then raise exception 'The finish time has to be after the start time.'; end if;
  if v_date < v_today then raise exception 'Pick today or a later day.'; end if;
  if m.who is null or m.who not in ('everyone', 'tradesmen', 'apprentices') then raise exception 'Pick Everyone, Tradesmen or Apprentices.'; end if;
  if not v_repeats then v_until := v_date; end if;
  if v_until is not null and v_until < v_date then raise exception 'The last date is before the first one.'; end if;

  perform pg_advisory_xact_lock(20261228);              -- the same one the nightly fill takes
  perform set_config('teops.repeat_fill', 'on', true);  -- told once below, and no date remembered as taken off

  if v_id is null then
    insert into schedule_meetings (kind, title, place, starts_on, start_time, end_time, who, added, left_out, repeats, until, created_by)
    values (m.kind, m.title, m.place, v_date, m.start_time, m.end_time, m.who, m.added, m.left_out, v_repeats, v_until, auth.uid())
    returning * into m;
    v_low := v_date;
  else
    select * into o from schedule_meetings where id = v_id for update;
    if not found then raise exception 'That group booking no longer exists.'; end if;
    v_from := coalesce(nullif(p ->> 'from', '')::date, v_date);
    if v_from < v_today or o.until < v_today then raise exception 'That one has already been. Open this week''s or a later one.'; end if;
    -- from the Monday of that week: one person's may have been dragged to an earlier day of it
    v_low := greatest(v_today, least(date_trunc('week', v_from)::date, v_date));
    select * into w from schedule_meeting_weeks(v_id) x where x.last >= date_trunc('week', v_from)::date + 6 limit 1;
    v_timed := v_from <> v_date or w.start_time <> m.start_time or w.end_time <> m.end_time;
    v_moved := v_timed and (v_from <> v_date or exists (select 1 from schedule_meeting_weeks(v_id) x where x.last >= v_low and extract(dow from x.starts_on) <> extract(dow from v_date)));
    v_were := array(select distinct a.staff_id from schedule_assignments a where a.meeting_id = v_id and a.assignment_date >= v_low);

    if v_moved then
      -- a week somebody was taken off stays off on the new day; one they were only dragged in comes back
      update schedule_repeats r set skipped = array(
          select distinct case when x < v_low then x else date_trunc('week', x)::date + extract(isodow from v_date)::integer - 1 end from unnest(r.skipped) x
           where x < v_low or not exists (select 1 from schedule_assignments a where a.repeat_id = r.id and date_trunc('week', a.assignment_date) = date_trunc('week', x)))
       where r.meeting_id = v_id;
      delete from schedule_assignments where meeting_id = v_id and assignment_date >= v_low;
    elsif v_timed then
      update schedule_assignments a set start_time = m.start_time, end_time = m.end_time
       where a.meeting_id = v_id and a.assignment_date >= v_low
         and (a.start_time, a.end_time) = (select x.start_time, x.end_time from schedule_meeting_weeks(v_id) x where x.last >= date_trunc('week', a.assignment_date)::date + 6 limit 1);
    end if;
    update schedule_assignments a set block_type = m.kind, note = m.title where a.meeting_id = v_id and a.assignment_date >= v_low;
    -- past the last date, by the group's own day of that week: one that was dragged a day later stays
    if v_until is not null and o.repeats then
      delete from schedule_assignments a where a.meeting_id = v_id and a.assignment_date >= v_low
        and date_trunc('week', a.assignment_date)::date + (select extract(isodow from x.starts_on)::integer - 1 from schedule_meeting_weeks(v_id) x where x.last >= date_trunc('week', a.assignment_date)::date + 6 limit 1) > v_until;
    end if;

    -- the weeks before this one, as they were
    if v_timed then
      o.earlier := (select coalesce(jsonb_agg(jsonb_build_object('starts_on', x.starts_on, 'last', least(x.last, v_low - 1), 'start_time', x.start_time, 'end_time', x.end_time) order by x.last), '[]'::jsonb)
        from schedule_meeting_weeks(v_id) x where x.starts_on < v_low and least(x.last, v_low - 1) >= v_today);
      o.starts_on := v_date; o.start_time := m.start_time; o.end_time := m.end_time;
    end if;
    -- one later week turned into "just once" is still a repeat: it stops there
    m.repeats := v_repeats or exists (select 1 from schedule_assignments a where a.meeting_id = v_id and a.assignment_date >= v_today and a.assignment_date < v_low);
    if not m.repeats then o.starts_on := v_date; end if;
    update schedule_meetings set kind = m.kind, title = m.title, place = m.place, who = m.who, added = m.added, left_out = m.left_out,
           starts_on = o.starts_on, start_time = o.start_time, end_time = o.end_time, earlier = o.earlier,
           repeats = m.repeats, until = v_until,
           skipped = case when v_moved then array(select distinct case when x < v_low then x else date_trunc('week', x)::date + extract(isodow from v_date)::integer - 1 end from unnest(skipped) x) else skipped end
     where id = v_id returning * into m;
    -- the day just picked is on, whatever was taken off that week before
    if v_date = any (m.skipped) then
      update schedule_meetings set skipped = array_remove(skipped, v_date) where id = v_id;
      update schedule_repeats set skipped = array_remove(skipped, v_date) where meeting_id = v_id;
    end if;
    -- taken off once and ticked again later is two repeats: one again, or that person would be booked twice
    for w in select r.id, r.until, r.skipped, first_value(r.id) over (partition by r.staff_id order by r.starts_on, r.created_at) as keep
               from schedule_repeats r where r.meeting_id = v_id and (r.until is null or r.until >= v_low) order by r.starts_on, r.created_at loop
      if w.id <> w.keep then
        update schedule_repeats set until = w.until, skipped = skipped || w.skipped where id = w.keep;
        update schedule_assignments set repeat_id = w.keep where repeat_id = w.id;
        delete from schedule_repeats where id = w.id;
      end if;
    end loop;
    update schedule_repeats r set start_time = m.start_time, end_time = m.end_time, block_type = m.kind, note = m.title,
           weekday = extract(dow from m.starts_on)::integer,
           starts_on = case when v_moved and r.starts_on >= v_low then v_date else r.starts_on end,
           -- Someone already taken off from a later week still stops there: on a new day, before that week.
           -- Never the same as the group's own last date, which is how the two are told apart (the fill stops at the group's).
           until = case when r.until is distinct from o.until and r.staff_id not in (select schedule_meeting_people(v_id))
                        then (select case when e = v_until then e + 1 else e end from (select case when v_moved then date_trunc('week', r.until + 1)::date - 1 else r.until end) t(e))
                        else v_until end
     where r.meeting_id = v_id and (r.until is null or r.until >= v_low);
  end if;

  v_new := schedule_meeting_sync(m.id, v_low);
  if not exists (select 1 from schedule_meeting_people(m.id)) then raise exception 'Tick at least one person.'; end if;
  for v_rep in select id from schedule_repeats where meeting_id = m.id and (until is null or until >= v_today) loop
    perform schedule_repeat_fill(v_rep, 8);
  end loop;
  if not v_repeats and not exists (select 1 from schedule_assignments where meeting_id = m.id and assignment_date >= v_low) then
    raise exception 'Nobody can be there that day: it is a public holiday, or everyone picked is on leave or at TAFE.';
  end if;

  perform schedule_meeting_tell(m.id, array(select x from unnest(v_new) x where not (x = any (v_were))));
  if v_id is not null and (v_timed or o.place is distinct from m.place or (m.repeats and not o.repeats)) then
    perform schedule_meeting_tell(m.id, array(select x from unnest(v_were) x where exists (select 1 from schedule_assignments a where a.meeting_id = m.id and a.staff_id = x and a.assignment_date >= v_low)), true);
  end if;

  select jsonb_build_object('id', m.id, 'jobs', schedule_meeting_jobs(m.id, v_low),
    'away', coalesce((select jsonb_agg(jsonb_build_object('name', p2.full_name, 'why', d.why) order by p2.full_name)
      from schedule_meeting_people(m.id) s join profiles p2 on p2.id = s
      cross join lateral schedule_day_off(s, v_date, true) d(why) where d.why is not null), '[]'::jsonb))
    into v_out;
  return v_out;
end;
$$;
revoke all on function public.schedule_meeting_save(jsonb) from public, anon;
grant execute on function public.schedule_meeting_save(jsonb) to authenticated;

-- "Start them at 7:30": the jobs the save named start when the group booking finishes, their finish stays.
-- The client was told the old time, so a job they were told about goes back to not informed. Checked
-- again here, so a job moved in the meantime is left alone. Returns the ones that moved as they were, for Undo.
create or replace function public.schedule_meeting_start_jobs(p_meeting uuid, p_jobs uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_were jsonb;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  with x as (select j.id, j.start_time, j.client_informed_at, j.client_informed_email_id, y.after
      from jsonb_to_recordset(schedule_meeting_jobs(p_meeting)) y(id uuid, after time) join schedule_assignments j on j.id = y.id
     where j.id = any (p_jobs) and y.after is not null),
  up as (update schedule_assignments j set start_time = x.after, client_informed_at = null, client_informed_email_id = null from x where j.id = x.id)
  select coalesce(jsonb_agg(to_jsonb(x) - 'after'), '[]'::jsonb) into v_were from x;
  return v_were;
end;
$$;
revoke all on function public.schedule_meeting_start_jobs(uuid, uuid[]) from public, anon;
grant execute on function public.schedule_meeting_start_jobs(uuid, uuid[]) to authenticated;

-- Off for everyone. 'week': that week's only, whatever day of it someone's was dragged to. 'after': that
-- week's and every later one; once only: all of it. Earlier ones stay as
-- the record of what happened; one that never happened leaves nothing behind. Returns how many came off.
create or replace function public.schedule_meeting_remove(p_meeting uuid, p_date date, p_scope text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_n integer;
  v_repeats boolean;
  v_low date := greatest(sydney_today(), date_trunc('week', p_date)::date);
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change the schedule.'; end if;
  if p_date is null or p_date < sydney_today() then raise exception 'That one has already been.'; end if;
  if p_scope is null or p_scope not in ('week', 'after') then raise exception 'Just this week, or this and all after?'; end if;
  perform pg_advisory_xact_lock(20261228);
  select repeats into v_repeats from schedule_meetings where id = p_meeting for update;
  if not found then raise exception 'That group booking no longer exists.'; end if;
  perform set_config('teops.repeat_fill', 'on', true);
  if p_scope = 'week' then
    update schedule_meetings set skipped = array_append(skipped, p_date) where id = p_meeting and not (p_date = any (skipped));
    update schedule_repeats set skipped = array_append(skipped, p_date) where meeting_id = p_meeting and not (p_date = any (skipped));
    delete from schedule_assignments where meeting_id = p_meeting and assignment_date >= v_low and assignment_date < date_trunc('week', p_date)::date + 7;
    get diagnostics v_n = row_count;
  else
    update schedule_meetings set until = p_date - 1 where id = p_meeting;
    update schedule_repeats set until = p_date - 1 where meeting_id = p_meeting and (until is null or until >= p_date);
    delete from schedule_assignments where meeting_id = p_meeting and assignment_date >= case when v_repeats then v_low else sydney_today() end;
    get diagnostics v_n = row_count;
  end if;
  -- one week off never ends the group: the weeks after it may be further ahead than is booked yet
  delete from schedule_meetings m where m.id = p_meeting and (p_scope = 'after' or not v_repeats)
    and not exists (select 1 from schedule_assignments a where a.meeting_id = m.id);
  return v_n;
end;
$$;
revoke all on function public.schedule_meeting_remove(uuid, date, text) from public, anon;
grant execute on function public.schedule_meeting_remove(uuid, date, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 5. A meeting on a later day of a job offered to a client
-- ---------------------------------------------------------------------------------------------------
-- When this person can start that day of an offered job, or null when they cannot do it. The first day is
-- the time the client was given, so anything in the way is a no, as before. On a later day a booking with
-- no job that they start the day in (a meeting, maintenance) moves their start to when it finishes, by two
-- hours at most: a TAFE or training day is still a no.
create or replace function public.time_offer_start(p_staff uuid, p_day date, p_start time, p_end time, p_first boolean)
returns time language plpgsql stable security definer set search_path = public as $$
declare
  v_start time := p_start;
  v_next time;
begin
  if not p_first then
    loop
      select max(s.end_time) into v_next from schedule_assignments s
       where s.staff_id = p_staff and s.assignment_date = p_day and s.project_id is null
         and s.block_type not in ('job', 'site_visit', 'site_inspection', 'tafe', 'unavailable')
         and s.start_time <= v_start and s.end_time > v_start;
      exit when v_next is null;
      v_start := v_next;
      if v_start > p_start + interval '2 hours' or v_start >= p_end then return null; end if;
    end loop;
  end if;
  if time_offer_person_busy(array[p_staff], p_day, v_start, p_end) then return null; end if;
  return v_start;
end;
$$;
revoke all on function public.time_offer_start(uuid, date, time, time, boolean) from public, anon, authenticated;
grant execute on function public.time_offer_start(uuid, date, time, time, boolean) to service_role;

-- time_offer_option_status as in 20261104020000, with the lines marked "item 205".
create or replace function public.time_offer_option_status(p_offer_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', o.start_date,
    'dates', (select jsonb_agg(d) from time_offer_option_dates(o.start_date, f.days, f.weekdays_only) d),
    'past', o.start_date < sydney_today(),
    'available', o.start_date >= sydney_today() and not exists (
      select 1
      from (select x as d, min(x) over () as first_day from time_offer_option_dates(o.start_date, f.days, f.weekdays_only) x) days, unnest(f.staff_ids) s -- item 205
      where time_offer_start(s, days.d, f.start_time, f.end_time, days.d = days.first_day) is null                                                      -- item 205
    )
  ) order by o.start_date), '[]'::jsonb)
  from schedule_time_offers f
  cross join lateral unnest(f.option_dates) as o(start_date)
  where f.id = p_offer_id;
$$;
revoke execute on function public.time_offer_option_status(uuid) from public, anon, authenticated;
grant execute on function public.time_offer_option_status(uuid) to service_role;

-- book_time_offer as in 20261104020000, with the lines marked "item 205".
create or replace function public.book_time_offer(p_offer_id uuid, p_date date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  f schedule_time_offers%rowtype;
  v_block text;
  v_ids uuid[] := '{}';
  v_id uuid;
  v_sid uuid;
  v_day date;
  v_first date; -- item 205
begin
  select * into f from schedule_time_offers where id = p_offer_id for update;
  if not found or f.status <> 'open' then raise exception 'not_open'; end if;
  if not (p_date = any (f.option_dates)) then raise exception 'not_an_option'; end if;
  if p_date < sydney_today() then raise exception 'in_the_past'; end if;

  select min(d) into v_first from time_offer_option_dates(p_date, f.days, f.weekdays_only) d; -- item 205
  -- one pick at a time per person (any offer, any job), in a fixed order so two picks cannot
  -- deadlock; released at commit, so the next pick sees this one's bookings
  perform pg_advisory_xact_lock(hashtextextended(x::text, 0)) from (select unnest(f.staff_ids) as x order by 1) s;
  if exists (
    select 1
    from time_offer_option_dates(p_date, f.days, f.weekdays_only) d, unnest(f.staff_ids) s
    where time_offer_start(s, d, f.start_time, f.end_time, d = v_first) is null -- item 205
  ) then raise exception 'taken'; end if;

  select case when job_number is not null then 'job' else 'site_visit' end into v_block from projects where id = f.project_id;
  if v_block is null then raise exception 'not_open'; end if;

  foreach v_sid in array f.staff_ids loop
    for v_day in select d from time_offer_option_dates(p_date, f.days, f.weekdays_only) d loop
      insert into schedule_assignments (staff_id, project_id, block_type, assignment_date, start_time, end_time, created_by, client_informed_at, time_offer_id)
      values (v_sid, f.project_id, v_block, v_day, time_offer_start(v_sid, v_day, f.start_time, f.end_time, v_day = v_first), f.end_time, f.created_by, now(), f.id) -- item 205
      returning id into v_id;
      v_ids := v_ids || v_id;
    end loop;
  end loop;

  update schedule_time_offers set status = 'picked', picked_date = p_date, picked_at = now() where id = f.id;
  return jsonb_build_object('assignment_ids', to_jsonb(v_ids), 'dates', (select jsonb_agg(d) from time_offer_option_dates(p_date, f.days, f.weekdays_only) d), 'block_type', v_block);
end;
$$;
revoke execute on function public.book_time_offer(uuid, date) from public, anon, authenticated;
grant execute on function public.book_time_offer(uuid, date) to service_role;
