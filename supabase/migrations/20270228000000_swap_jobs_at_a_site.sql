-- Backlog item 219: several jobs for one client at one address. Three functions, no table, no policy.
--
--  * jobs_at_this_site(p_project_id): the other jobs there, for the clocked in card, the job page and
--    clock-out. Same client and same address (site_address_key: ignores capitals, commas and spaces).
--    Jobs only, never quotes: Ready to Book, Job Booked, Job Not Complete, Awaiting Action, Awaiting
--    Client Action, plus any the caller has time on today. With each: who else is clocked in there now,
--    the caller's own minutes on it today, and whether the caller is on it now.
--  * swap_open_shift(p_project_id, p_stage_id, p_left_stage_id): Hold to swap. Ends the caller's open
--    shift and starts the other job at the same quarter hour, as On site, all or nothing, the same way
--    switch_open_shift (20270115000000) changes a stage. A shift started under 7 and a half minutes ago
--    rounds to nothing, so it only changes job, and so does one swapped straight back in the same quarter
--    hour: a swap made by mistake and swapped back leaves no time behind.
--    p_left_stage_id: the stage for time on the job being left that has none yet.
--  * share_shift_at_site(p_project_id, p_since, p_parts): a swap nobody made, put right at clock-out.
--    Moves the last of a finished shift's On site time to other jobs at the site. p_parts is
--    [{ project_id, stage_id, minutes }], oldest first. The total never changes. Asked for twice (the
--    answer got lost on bad signal) it moves nothing the second time.
--
-- All three run as the caller (security invoker), so the row policies on time_entries decide what they
-- may touch: a person's own shifts. Safe to run twice.

create or replace function public.jobs_at_this_site(p_project_id uuid)
returns table (id uuid, job_number integer, name text, on_now text[], my_minutes integer, mine_open boolean)
language sql
stable
security invoker
set search_path = public
as $$
  with today as (select sydney_today()::timestamp at time zone 'Australia/Sydney' as began),
  mine as (
    select t.project_id,
           sum(greatest(0, extract(epoch from coalesce(t.clock_out, now()) - greatest(t.clock_in, today.began)) / 60)) as minutes,
           bool_or(t.clock_out is null) as still_on
      from time_entries t cross join today
     where t.staff_id = (select auth.uid()) and t.sm8_activity_uuid is null
       and (t.clock_out is null or t.clock_out > today.began)
     group by t.project_id
  )
  select p.id, p.job_number, p.name,
         array(select coalesce(a.full_name, 'Someone') from get_active_clock_ins(p.id) a where a.staff_id <> (select auth.uid()) order by 1),
         coalesce(round(m.minutes), 0)::integer,
         coalesce(m.still_on, false)
    from projects here
    join projects p on p.client_id = here.client_id and p.id <> here.id
    left join mine m on m.project_id = p.id
   where here.id = p_project_id
     and here.job_number is not null
     and site_address_key(here.client_address) <> ''
     and site_address_key(p.client_address) = site_address_key(here.client_address)
     and p.job_number is not null
     and p.merged_into_project_id is null
     and (m.project_id is not null
          or p.pipeline_stage in ('ready_to_book', 'job_booked', 'job_not_complete', 'awaiting_action', 'awaiting_client_action'))
   order by p.job_number;
$$;
revoke execute on function public.jobs_at_this_site(uuid) from public, anon;
grant execute on function public.jobs_at_this_site(uuid) to authenticated;

create or replace function public.swap_open_shift(p_project_id uuid, p_stage_id uuid default null, p_left_stage_id uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_open public.time_entries%rowtype;
  v_at timestamptz := to_timestamp(round(extract(epoch from now()) / 900) * 900); -- the nearest quarter hour, like every punch
  v_cut boolean;
  v_day date;
  v_bare uuid[];
begin
  if v_me is null then raise exception 'Sign in first.'; end if;
  select * into v_open from time_entries
   where staff_id = v_me and clock_out is null
   order by clock_in desc limit 1
   for update;
  if not found then raise exception 'You are not clocked in.'; end if;
  if v_open.project_id = p_project_id then -- the first try did save
    return jsonb_build_object('clock_in', v_open.clock_in, 'left_minutes', 0, 'changed', false);
  end if;
  if not exists (select 1 from jobs_at_this_site(v_open.project_id) j where j.id = p_project_id) then
    raise exception 'That job is not at this site. Use Switch job.';
  end if;
  if not exists (select 1 from cost_centres where project_id = p_project_id and id = p_stage_id)
     and (p_stage_id is not null or exists (select 1 from cost_centres where project_id = p_project_id and variation_entry_id is null)) then
    raise exception 'Pick a stage on the job you are swapping to.';
  end if;

  -- false: nothing to end. The shift began this quarter hour, or it was only tapped a few minutes ago
  -- (at 10:06, then again at 10:09, which would round to 10:00 and 10:15), or this swaps back to the job it
  -- came from in the same quarter of the clock (10:00, back at 10:14)
  v_cut := v_at > v_open.clock_in
    and not (v_at - v_open.clock_in <= interval '15 minutes' and (
      now() - v_open.created_at < interval '7 minutes 30 seconds'
      or (floor(extract(epoch from now()) / 900) = floor(extract(epoch from v_open.created_at) / 900)
          and exists (select 1 from time_entries t where t.staff_id = v_me and t.project_id = p_project_id and t.clock_out = v_open.clock_in))));

  -- Clock-out asks for a missing stage, and it will not ask about the job being left
  select array_agg(t.id) into v_bare from time_entries t
   where t.staff_id = v_me and t.project_id = v_open.project_id
     and (t.id = v_open.id or t.clock_in >= now() - interval '1 day') and (t.id <> v_open.id or v_cut)
     and t.cost_centre_id is null and coalesce(cardinality(t.selected_cost_centre_ids), 0) = 0
     and t.xero_pushed_at is null and t.sm8_activity_uuid is null;
  if v_bare is not null then
    if not exists (select 1 from cost_centres where project_id = v_open.project_id and id = p_left_stage_id)
       and (p_left_stage_id is not null or exists (select 1 from cost_centres where project_id = v_open.project_id and variation_entry_id is null)) then
      raise exception 'Pick your stage on the job you are leaving.';
    end if;
    update time_entries set cost_centre_id = p_left_stage_id where time_entries.id = any(v_bare);
    if v_open.id = any(v_bare) then v_open.cost_centre_id := p_left_stage_id; end if;
  end if;

  if v_cut then
    -- end it at v_at, one row per Sydney day it ran across
    v_day := (v_open.clock_in at time zone 'Australia/Sydney')::date;
    update time_entries set clock_out = least(v_at, (v_day + 1)::timestamp at time zone 'Australia/Sydney') where time_entries.id = v_open.id;
    insert into time_entries (staff_id, project_id, cost_centre_id, selected_cost_centre_ids, time_category, activity, clock_in, clock_out)
    select v_me, v_open.project_id, v_open.cost_centre_id, v_open.selected_cost_centre_ids, v_open.time_category, v_open.activity,
           (v_day + n)::timestamp at time zone 'Australia/Sydney',
           least(v_at, (v_day + n + 1)::timestamp at time zone 'Australia/Sydney')
      from generate_series(1, (v_at at time zone 'Australia/Sydney')::date - v_day) n
     where (v_day + n)::timestamp at time zone 'Australia/Sydney' < v_at;
    insert into time_entries (staff_id, project_id, cost_centre_id, time_category, activity, clock_in)
    values (v_me, p_project_id, p_stage_id, 'job', 'onsite', v_at);
  else
    v_at := v_open.clock_in;
    -- An open shift moved off a job can take it back to Ready to Book (time_entries_sync_booked). Right for a
    -- job swapped to by mistake, wrong for one with time on it today: there the shift is closed as it moves.
    if exists (select 1 from time_entries t where t.staff_id = v_me and t.project_id = v_open.project_id
                and t.clock_out > sydney_today()::timestamp at time zone 'Australia/Sydney') then
      update time_entries set clock_out = clock_in where time_entries.id = v_open.id;
    end if;
    update time_entries set project_id = p_project_id, cost_centre_id = p_stage_id, selected_cost_centre_ids = null, activity = 'onsite', clock_out = null
     where time_entries.id = v_open.id;
  end if;

  return jsonb_build_object('clock_in', v_at, 'changed', true,
    'left_minutes', coalesce((select j.my_minutes from jobs_at_this_site(p_project_id) j where j.id = v_open.project_id), 0));
end $$;
revoke execute on function public.swap_open_shift(uuid, uuid, uuid) from public, anon;
grant execute on function public.swap_open_shift(uuid, uuid, uuid) to authenticated;

create or replace function public.share_shift_at_site(p_project_id uuid, p_since timestamptz, p_parts jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_me uuid := (select auth.uid());
  v_part record;
  v_row public.time_entries%rowtype;
  v_left numeric;
  v_long numeric;
  v_cut timestamptz;
  v_break_moves boolean;
  v_night boolean;
begin
  if v_me is null then raise exception 'Sign in first.'; end if;
  if p_since is null or p_since < now() - interval '2 days' then raise exception 'That shift is too old to change here. Use Timesheets.'; end if;

  perform 1 from time_entries where staff_id = v_me and clock_in >= p_since for update;
  if exists (select 1 from time_entries where staff_id = v_me and clock_in >= p_since and clock_out is null) then
    raise exception 'Clock out first.';
  end if;
  if exists (select 1 from time_entries t, jsonb_array_elements(p_parts) x
              where t.staff_id = v_me and t.clock_in >= p_since and t.project_id = (x->>'project_id')::uuid) then
    return; -- the first try did save
  end if;

  -- the last part takes the last of the time, so go backwards
  for v_part in
    select (x.part->>'project_id')::uuid as project_id, (x.part->>'stage_id')::uuid as stage_id, (x.part->>'minutes')::integer as minutes
      from jsonb_array_elements(p_parts) with ordinality as x(part, n) order by x.n desc
  loop
    if v_part.minutes is null or v_part.minutes < 1 then raise exception 'Each job needs some time on it.'; end if;
    if not exists (select 1 from jobs_at_this_site(p_project_id) j where j.id = v_part.project_id) then
      raise exception 'That job is not at this site.';
    end if;
    if not exists (select 1 from cost_centres where project_id = v_part.project_id and id = v_part.stage_id)
       and (v_part.stage_id is not null or exists (select 1 from cost_centres where project_id = v_part.project_id and variation_entry_id is null)) then
      raise exception 'Pick a stage on each job.';
    end if;

    v_left := v_part.minutes;
    while v_left > 0 loop
      select * into v_row from time_entries
       where staff_id = v_me and project_id = p_project_id and clock_in >= p_since and activity = 'onsite'
         and clock_out > clock_in and xero_pushed_at is null and sm8_activity_uuid is null
       order by clock_in desc limit 1;
      if not found then raise exception 'There is not that much time on site to share.'; end if;
      v_long := extract(epoch from v_row.clock_out - v_row.clock_in) / 60;

      if v_long <= v_left then -- all of this piece
        v_night := coalesce(v_night, v_row.stayed_overnight);
        update time_entries set project_id = v_part.project_id, cost_centre_id = v_part.stage_id, selected_cost_centre_ids = null, stayed_overnight = null
         where id = v_row.id;
        v_left := v_left - v_long;
      else -- the end of it. A break stays in one piece: where it started when both ends can hold it, else the longer end, so it comes off in full
        v_cut := v_row.clock_out - v_left * interval '1 minute';
        v_break_moves := coalesce(v_row.break_taken and case
          when least(v_left, v_long - v_left) >= v_row.break_minutes then v_row.break_start >= v_cut
          else v_left > v_long - v_left end, false);
        insert into time_entries (staff_id, project_id, cost_centre_id, time_category, activity, clock_in, clock_out, break_taken, break_start, break_minutes)
        values (v_me, v_part.project_id, v_part.stage_id, 'job', 'onsite', v_cut, v_row.clock_out,
                case when v_break_moves then true end, case when v_break_moves then v_row.break_start end, case when v_break_moves then v_row.break_minutes end);
        update time_entries set clock_out = v_cut,
               break_taken = case when v_break_moves then null else v_row.break_taken end,
               break_start = case when v_break_moves then null else v_row.break_start end,
               break_minutes = case when v_break_moves then null else v_row.break_minutes end
         where id = v_row.id;
        v_left := 0;
      end if;
    end loop;

    -- Only an open shift moves a job from Ready to Book to Job Booked, as a real swap would have: open and close it
    if exists (select 1 from projects where projects.id = v_part.project_id and pipeline_stage = 'ready_to_book') then
      select * into v_row from time_entries
       where staff_id = v_me and project_id = v_part.project_id and clock_in >= p_since order by clock_in desc limit 1;
      update time_entries set clock_out = null where time_entries.id = v_row.id;
      update time_entries set clock_out = v_row.clock_out where time_entries.id = v_row.id;
    end if;
  end loop;

  -- the overnight answer was for the first job: it stays on a piece of that job
  if v_night is not null then
    update time_entries set stayed_overnight = v_night
     where id = (select t.id from time_entries t where t.staff_id = v_me and t.project_id = p_project_id and t.clock_in >= p_since order by t.clock_in desc limit 1);
  end if;
end $$;
revoke execute on function public.share_shift_at_site(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.share_shift_at_site(uuid, timestamptz, jsonb) to authenticated;
