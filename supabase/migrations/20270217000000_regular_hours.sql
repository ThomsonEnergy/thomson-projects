-- Regular hours (backlog item 204; Cooper, 23 and 24 Dec 2026: "some guys on the crew who have kids and
-- on particular days they don't start till a certain time and on other days they need to finish by a
-- certain time"). A person's late starts and early finishes are set once, on their staff page or from the
-- Schedule, and kept as the weekly "Not available" repeats the Schedule already makes (items 125, 145).
--   1. regular_hours_day: the ordinary day, 6:00 am to 4:00 pm, in one place for the page and the save.
--   2. schedule_away_covers: does grey time cover a booking. A late start covers everything before it and
--      an early finish everything after it. The same rule as scheduleAwayOverlaps in the browser.
--   3. staff_regular_hours_save: the changed days in one go, all or nothing.
--   4. time_offer_person_busy and plan_capacity, each as before with the lines marked "item 204".
-- No new table, no data changed, nothing dropped, safe to run twice.

-- ---------------------------------------------------------------------------------------------------
-- 1. The ordinary day
-- ---------------------------------------------------------------------------------------------------
create or replace function public.regular_hours_day()
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('start', '06:00', 'end', '16:00');
$$;
revoke all on function public.regular_hours_day() from public, anon;
grant execute on function public.regular_hours_day() to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- 2. Does grey time cover a booking
-- ---------------------------------------------------------------------------------------------------
-- Grey from 7:00 or earlier reads "Not in till", so it reaches back to midnight; grey to 3:30 or later
-- reads "Gone from", so it reaches on to the next one (the words are scheduleAwayLabel's).
create or replace function public.schedule_away_covers(p_away_start time, p_away_end time, p_start time, p_end time)
returns boolean language sql immutable set search_path = public as $$
  select (p_away_start <= time '07:00' or p_away_start < p_end)
     and (p_away_end >= time '15:30' or p_start < p_away_end);
$$;
revoke all on function public.schedule_away_covers(time, time, time, time) from public, anon, authenticated;
grant execute on function public.schedule_away_covers(time, time, time, time) to service_role;

-- ---------------------------------------------------------------------------------------------------
-- 3. Saving a person's regular hours
-- ---------------------------------------------------------------------------------------------------
-- p_days: only the days that were changed, [{ "weekday": 2, "start": "09:00", "end": "16:00",
-- "reason": "School drop off" }], weekday 1 Monday to 5 Friday. A start after the ordinary one is a late
-- start (grey from the ordinary start to it), a finish before the ordinary one is an early finish (grey
-- from it to the ordinary finish), and a day can have both with the one reason. An ordinary day clears
-- that weekday from today. A part that is already set exactly so is left alone; a changed one stops from
-- today and the new one takes its place, keeping its last date, any dates taken off by hand and any week
-- moved or re-timed by hand. A repeat with no day left before its last date counts as not set. Past days
-- stay. Grey time in the middle of the day is not a late start or an early finish and is never touched.
-- Returns { changed, clashes: [{ date, start, end, label }] }: what the person is already booked on in the
-- new grey time of those days. Nothing is moved.
create or replace function public.staff_regular_hours_save(p_staff uuid, p_days jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_today date := sydney_today();
  v_day_start time := (regular_hours_day() ->> 'start')::time;
  v_day_end time := (regular_hours_day() ->> 'end')::time;
  v_changed integer := 0;
  v_clashes jsonb;
  v_ids uuid[];
  v_same integer;
  v_from date;
  v_until date;
  v_skipped date[];
  v_new uuid;
  d record;
  part record;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can change regular hours.'; end if;
  if not exists (select 1 from profiles where id = p_staff and active) then raise exception 'That person is not on the team any more.'; end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) not between 1 and 5 then raise exception 'Change at least one day, Monday to Friday.'; end if;
  if (select count(distinct (x ->> 'weekday')::integer) from jsonb_array_elements(p_days) x where (x ->> 'weekday')::integer between 1 and 5) <> jsonb_array_length(p_days) then
    raise exception 'Give each day once, Monday to Friday.';
  end if;

  perform pg_advisory_xact_lock(20261228);  -- the lock schedule_repeat_fill takes: one save or fill at a time
  perform set_config('teops.repeat_fill', 'on', true);  -- repeats are stopping: no need to remember each date

  for d in
    select (x ->> 'weekday')::integer as weekday, (x ->> 'start')::time as start_at, (x ->> 'end')::time as end_at,
           nullif(left(trim(coalesce(x ->> 'reason', '')), 120), '') as reason
      from jsonb_array_elements(p_days) x order by 1
  loop
    if d.start_at is null or d.end_at is null or d.start_at < v_day_start or d.end_at > v_day_end then
      raise exception 'Each day needs a start and a finish inside % to %.', trim(to_char(v_day_start, 'FMHH12:MI am')), trim(to_char(v_day_end, 'FMHH12:MI am'));
    end if;
    if d.start_at >= d.end_at then raise exception 'The finish has to be after the start.'; end if;
    -- grey right across the job day would read "Not available all day", which is a day off, not hours
    if d.start_at >= time '15:30' or d.end_at <= time '07:00' then raise exception 'That leaves none of the work day. Book the whole day as Not available on the Schedule.'; end if;
    if (d.start_at > v_day_start or d.end_at < v_day_end) and d.reason is null then raise exception 'Give a reason for each day that is different.'; end if;

    for part in
      select true as is_late, v_day_start as grey_start, d.start_at as grey_end, d.start_at > v_day_start as wanted
      union all
      select false, d.end_at, v_day_end, d.end_at < v_day_end
    loop
      -- what is set for this part now, and how much of it is already exactly this
      select array_agg(r.id),
             count(*) filter (where r.note is not distinct from d.reason and case when part.is_late then r.end_time = part.grey_end else r.start_time = part.grey_start end),
             min(r.starts_on),
             case when bool_or(r.until is null) then null else max(r.until) end
        into v_ids, v_same, v_from, v_until
        from schedule_repeats r
       where r.staff_id = p_staff and r.weekday = d.weekday and r.block_type = 'unavailable'
         -- its next day is on or before its last one
         and (r.until is null or r.until >= greatest(r.starts_on, v_today) + ((r.weekday - extract(dow from greatest(r.starts_on, v_today))::integer + 7) % 7))
         and case when part.is_late then r.start_time <= time '07:00' and r.end_time < time '15:30'
                  else r.start_time > time '07:00' and r.end_time >= time '15:30' end;
      if v_ids is null and not part.wanted then continue; end if;
      if part.wanted and cardinality(v_ids) = 1 and v_same = 1 then continue; end if;

      if v_ids is not null then
        select coalesce(array_agg(distinct s), '{}') into v_skipped from schedule_repeats r, unnest(r.skipped) s where r.id = any (v_ids) and s >= v_today;
        -- a week moved to another day or re-timed by hand stays, unless the day goes back to normal
        delete from schedule_assignments a using schedule_repeats r
         where r.id = a.repeat_id and r.id = any (v_ids) and a.staff_id = p_staff and a.block_type = 'unavailable' and a.assignment_date >= v_today
           and (not part.wanted or (a.start_time = r.start_time and a.end_time = r.end_time and extract(dow from a.assignment_date)::integer = r.weekday));
        update schedule_repeats set until = v_today - 1 where id = any (v_ids);
      else
        v_skipped := '{}';
      end if;
      if part.wanted then
        insert into schedule_repeats (staff_id, weekday, start_time, end_time, block_type, note, starts_on, until, skipped, created_by)
        values (p_staff, d.weekday, part.grey_start, part.grey_end, 'unavailable', d.reason, greatest(coalesce(v_from, v_today), v_today), v_until, v_skipped, auth.uid())
        returning id into v_new;
        -- the weeks changed by hand follow the new repeat, and take the new reason unless theirs was typed
        update schedule_assignments a set repeat_id = v_new, note = case when a.note is not distinct from r.note then d.reason else a.note end
          from schedule_repeats r
         where r.id = a.repeat_id and r.id = any (v_ids) and a.staff_id = p_staff and a.block_type = 'unavailable' and a.assignment_date >= v_today;
        perform schedule_repeat_fill(v_new, 8);
      end if;
      v_changed := v_changed + 1;
    end loop;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('date', c.assignment_date, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'), 'label', c.label)
           order by c.assignment_date, c.start_time), '[]'::jsonb)
    into v_clashes
    from (select distinct a.id, a.assignment_date, a.start_time, a.end_time, coalesce(notif_job_label(a.project_id), nullif(a.note, ''), a.block_type) as label
            from schedule_repeats r
            join schedule_assignments a on a.staff_id = r.staff_id and extract(dow from a.assignment_date)::integer = r.weekday
           where r.staff_id = p_staff and r.block_type = 'unavailable'
             and r.weekday in (select (x ->> 'weekday')::integer from jsonb_array_elements(p_days) x)
             and (r.start_time <= time '07:00') <> (r.end_time >= time '15:30')
             and a.block_type <> 'unavailable' and a.assignment_date >= greatest(r.starts_on, v_today) and (r.until is null or a.assignment_date <= r.until)
             and not (a.assignment_date = any (r.skipped))
             and not exists (select 1 from public_holidays h where h.holiday_date = a.assignment_date)
             and schedule_away_covers(r.start_time, r.end_time, a.start_time, a.end_time)) c;
  return jsonb_build_object('changed', v_changed, 'clashes', v_clashes);
end;
$$;
revoke all on function public.staff_regular_hours_save(uuid, jsonb) from public, anon;
grant execute on function public.staff_regular_hours_save(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 4. The two readers of grey time
-- ---------------------------------------------------------------------------------------------------
-- time_offer_person_busy as in 20261104020000, with the lines marked "item 204".
create or replace function public.time_offer_person_busy(p_staff_ids uuid[], p_day date, p_start time, p_end time)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from schedule_assignments s
    where s.assignment_date = p_day and s.staff_id = any (p_staff_ids)
      -- item 204: a late start covers everything before it, an early finish everything after it
      and case when s.block_type = 'unavailable' then schedule_away_covers(s.start_time, s.end_time, p_start, p_end)
               else s.start_time < p_end and p_start < s.end_time end
  ) or exists (
    select 1 from leave_requests l
    where l.staff_id = any (p_staff_ids) and l.status = 'approved'
      and l.start_date <= p_day and l.end_date >= p_day
  );
$$;
revoke execute on function public.time_offer_person_busy(uuid[], date, time without time zone, time without time zone) from public, anon, authenticated;
grant execute on function public.time_offer_person_busy(uuid[], date, time without time zone, time without time zone) to service_role;

-- plan_capacity as in 20270117000000, with the lines marked "item 204".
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
                -- item 204: grey time counts only inside the usual job day, 7:00 to 3:30, so a 9:00 start takes off 2 hours, not 3
                round(sum(greatest(0, extract(epoch from (case when a.block_type = 'unavailable' then least(a.end_time, time '15:30') - greatest(a.start_time, time '07:00')
                                                               else a.end_time - a.start_time end)) / 3600.0))::numeric, 2) as hours
              from schedule_assignments a join crew c on c.id = a.staff_id
              where a.block_type <> 'job' and a.assignment_date between p_from and p_to
              group by a.staff_id, a.assignment_date) o), '[]'::jsonb))
    into v_out;
  return v_out;
end;
$$;
revoke all on function public.plan_capacity(date, date) from public, anon;
grant execute on function public.plan_capacity(date, date) to authenticated, service_role;
