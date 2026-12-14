-- Backlog item 141: every shift on a job says whether it was Packing, Travelling or On site.
--
--  * time_entries.activity: 'packing', 'travel' or 'onsite'. Default 'onsite', so every shift
--    already here, every ServiceM8 shift and every clock-in nobody tags reads as On site. Only
--    shown for time on a job (office, TAFE and training time has no buttons).
--  * set_shift_activity(p_activity): the three buttons on Home and My Day. Ends the caller's open
--    shift and starts the next one on the same job and stages at the same moment, tagged with the
--    new activity, all or nothing. The moment is rounded to the quarter hour like every punch; a
--    tap inside the quarter hour the shift started in only changes the tag (no zero length shift).
--    A shift that started on an earlier Sydney day is cut at each midnight, as clock-out does.
--    Runs as the caller (security invoker), so the table's own row policies decide what it may
--    touch: a person's own shifts.
--
-- Safe to run twice.

alter table public.time_entries add column if not exists activity text not null default 'onsite';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'time_entries_activity_check' and conrelid = 'public.time_entries'::regclass) then
    alter table public.time_entries add constraint time_entries_activity_check check (activity in ('packing', 'travel', 'onsite'));
  end if;
end $$;

create or replace function public.set_shift_activity(p_activity text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_open public.time_entries%rowtype;
  v_at timestamptz;
  v_start timestamptz;
  v_mid timestamptz;
  v_first boolean := true;
  v_new_id uuid;
begin
  if v_me is null then raise exception 'Sign in first.'; end if;
  if p_activity is null or p_activity not in ('packing', 'travel', 'onsite') then
    raise exception 'Pick Packing, Travelling or On site.';
  end if;

  select * into v_open from time_entries
   where staff_id = v_me and clock_out is null
   order by clock_in desc limit 1
   for update;
  if not found then raise exception 'You are not clocked in.'; end if;
  if v_open.project_id is null then raise exception 'Packing, Travelling and On site are for time on a job.'; end if;

  if v_open.activity = p_activity then
    return jsonb_build_object('id', v_open.id, 'activity', v_open.activity, 'clock_in', v_open.clock_in, 'changed', false);
  end if;

  -- the nearest quarter hour, the same rounding as clock in and clock out
  v_at := to_timestamp(round(extract(epoch from now()) / 900) * 900);
  if v_at <= v_open.clock_in then
    update time_entries set activity = p_activity where id = v_open.id;
    return jsonb_build_object('id', v_open.id, 'activity', p_activity, 'clock_in', v_open.clock_in, 'changed', true);
  end if;

  -- close the open shift at v_at, one row per Sydney day it ran across
  v_start := v_open.clock_in;
  loop
    v_mid := (((v_start at time zone 'Australia/Sydney')::date + 1)::timestamp) at time zone 'Australia/Sydney';
    exit when v_mid >= v_at;
    if v_first then
      update time_entries set clock_out = v_mid where id = v_open.id;
    else
      insert into time_entries (staff_id, project_id, cost_centre_id, selected_cost_centre_ids, time_category, activity, clock_in, clock_out)
      values (v_me, v_open.project_id, v_open.cost_centre_id, v_open.selected_cost_centre_ids, v_open.time_category, v_open.activity, v_start, v_mid);
    end if;
    v_first := false;
    v_start := v_mid;
  end loop;
  if v_first then
    update time_entries set clock_out = v_at where id = v_open.id;
  else
    insert into time_entries (staff_id, project_id, cost_centre_id, selected_cost_centre_ids, time_category, activity, clock_in, clock_out)
    values (v_me, v_open.project_id, v_open.cost_centre_id, v_open.selected_cost_centre_ids, v_open.time_category, v_open.activity, v_start, v_at);
  end if;

  insert into time_entries (staff_id, project_id, cost_centre_id, selected_cost_centre_ids, time_category, activity, clock_in)
  values (v_me, v_open.project_id, v_open.cost_centre_id, v_open.selected_cost_centre_ids, v_open.time_category, p_activity, v_at)
  returning id into v_new_id;

  return jsonb_build_object('id', v_new_id, 'activity', p_activity, 'clock_in', v_at, 'changed', true);
end $$;

revoke execute on function public.set_shift_activity(text) from public, anon;
grant execute on function public.set_shift_activity(text) to authenticated;
