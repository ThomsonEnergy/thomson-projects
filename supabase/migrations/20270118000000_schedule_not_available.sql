-- Not available on the Schedule (backlog item 145; owner, 16 Dec 2026: "grey someone out of the schedule
-- eg if they don't start til 9 on thursdays"). Time a person is not at work is one more kind of booking
-- with no job, 'unavailable': drawn grey on the Schedule, asked about before anyone is booked over it
-- (the pages), repeating weekly like any other no-job booking. It is not leave and not pay: nothing in
-- timesheets, leave or Xero reads it. The job plan's crew load already takes no-job time off a person's
-- day (plan_capacity), and a client's time offer already counts it as busy (time_offer_person_busy).
--   1. 'unavailable' joins the kinds a booking and a weekly repeat can be.
--   2. trg_notify_schedule and schedule_repeat_add do not tell the person "You are booked" for it
--      (each as before, with the lines marked "item 145").
-- Nothing dropped but the two kind checks (put straight back, wider), no data changed, safe to run twice.

-- 1. The kinds
alter table public.schedule_assignments drop constraint if exists schedule_assignments_block_type_check;
alter table public.schedule_assignments add constraint schedule_assignments_block_type_check
  check (block_type in ('job', 'site_visit', 'site_inspection', 'quoting', 'admin', 'maintenance', 'tafe', 'training', 'meeting', 'office', 'other', 'unavailable'));
alter table public.schedule_repeats drop constraint if exists schedule_repeats_block_type_check;
alter table public.schedule_repeats add constraint schedule_repeats_block_type_check
  check (block_type in ('quoting', 'admin', 'maintenance', 'tafe', 'training', 'meeting', 'office', 'other', 'unavailable'));

-- 2. Nobody is told about grey time
-- trg_notify_schedule as in 20270117000000, with the line marked "item 145".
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
  -- item 145: grey "Not available" time is not a booking, so nobody is told about it
  if new.block_type = 'unavailable' then return new; end if;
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

-- schedule_repeat_add as in 20261228000000, with the lines marked "item 145".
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
    raise exception 'Only time with no job (admin, TAFE, training, a meeting, not available) can repeat every week.';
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

  -- item 145: grey "Not available" time is not a booking, so nobody is told about it
  if a.block_type <> 'unavailable' then
    v_label := coalesce(nullif(a.note, ''), case a.block_type when 'training' then 'Training' when 'meeting' then 'Meeting' when 'tafe' then 'TAFE'
      when 'quoting' then 'Quoting' when 'maintenance' then 'Maintenance' else 'Office / admin' end);
    perform create_notification(a.staff_id, 'scheduled', 'You are booked every ' || trim(to_char(a.assignment_date, 'Day')) || ': ' || v_label,
      substr(a.start_time::text, 1, 5) || ' to ' || substr(a.end_time::text, 1, 5) || ', from ' || to_char(a.assignment_date, 'DD Mon')
        || coalesce(' until ' || to_char(p_until, 'DD Mon YYYY'), ''),
      '/my-day.html', auth.uid(), 'repeat:' || v_id);
  end if;
  return v_id;
end;
$$;
revoke all on function public.schedule_repeat_add(uuid, date) from public, anon;
grant execute on function public.schedule_repeat_add(uuid, date) to authenticated;
