-- Item 182: each person's own job sign-off record, on the KPIs tab of their card (spec A58).
--
-- Every clock-out sign-off (item 218, job_wrapups) counts once, for the person who was asked. Nobody judges
-- anything: the app works out which of three it is.
--   done     every line was there
--   reason   something was not there and they said why
--   chased   Admin, Finance or Sales asked them about a line of that sign-off (job_wrapup_asks). The only one that
--            counts against them, and one sign-off is one chase however many times they were asked
-- "No materials used" is an answer, not a miss: it is all done, and the words still show.
-- A CCEW waiting on somebody else is never on an apprentice's record: only a tradesman can do one.
-- The score is always worked out here, never stored.
--
-- What it adds
--  * company_settings.signoff_record_from: counting starts the day after this runs, so no older day is ever
--    scored. signoff_meeting_pct and signoff_exceeding_pct: the target (Settings, Users & Roles).
--  * job_wrapup_asks.not_counted_by, not_counted_at: "Don't count this", Admin and Finance (job_signoff_dont_count).
--  * staff_well_dones: a line of praise with the job. Admin and Finance write them, the person reads their own.
--  * staff_kpis.measure_key and measure_pct: a KPI the app fills in by itself.
--  * job_signoff_record(person, from, to): one person's record. Their own, or anyone's for Admin and Finance.
--  * job_signoff_scores(from, to): the counts only. Admin and Finance get everyone, anyone else only themselves.
--  * Only Admin can change the target, and nobody signed in can move the first day (trigger signoff_target_admin).
-- Deletes and changes nothing already there. No money, pay or stock.

alter table public.company_settings add column if not exists signoff_record_from date;
alter table public.company_settings add column if not exists signoff_meeting_pct integer not null default 90;
alter table public.company_settings add column if not exists signoff_exceeding_pct integer not null default 98;
alter table public.company_settings drop constraint if exists signoff_targets_make_sense;
alter table public.company_settings add constraint signoff_targets_make_sense
  check (signoff_meeting_pct between 1 and 100 and signoff_exceeding_pct between signoff_meeting_pct and 100);
comment on column public.company_settings.signoff_record_from is 'Item 182: sign-offs count on a person''s record from this day.';
update public.company_settings set signoff_record_from = public.sydney_today() + 1 where id = 1 and signoff_record_from is null;

-- the settings row can be written by Sales and Finance too, so these three are guarded on their own
create or replace function public.trg_signoff_target_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if new.signoff_record_from is distinct from old.signoff_record_from then raise exception 'The day sign-offs count from cannot be changed here.'; end if;
  if (new.signoff_meeting_pct, new.signoff_exceeding_pct) is distinct from (old.signoff_meeting_pct, old.signoff_exceeding_pct) and not is_admin() then
    raise exception 'Only Admin can change the job sign-off target.';
  end if;
  return new;
end $$;
revoke execute on function public.trg_signoff_target_admin() from public, anon, authenticated;
drop trigger if exists signoff_target_admin on public.company_settings;
create trigger signoff_target_admin before update of signoff_record_from, signoff_meeting_pct, signoff_exceeding_pct on public.company_settings
  for each row execute function public.trg_signoff_target_admin();

alter table public.job_wrapup_asks add column if not exists not_counted_by uuid references public.profiles(id) on delete set null; -- second link ok: nothing embeds profiles from here
alter table public.job_wrapup_asks add column if not exists not_counted_at timestamptz;
comment on column public.job_wrapup_asks.not_counted_at is 'Item 182: taken out of the person''s sign-off score by Admin or Finance.';
create index if not exists idx_job_wrapup_asks_not_counted_by on public.job_wrapup_asks (not_counted_by);
-- every crew member can read a job's questions (item 218), but not whose were taken out of the score: a new column
-- here is hidden from the pages until it is added to this list
revoke select on public.job_wrapup_asks from authenticated;
grant select (id, project_id, day, person_id, asked_by, asked_at, about, post_id) on public.job_wrapup_asks to authenticated;

alter table public.staff_kpis add column if not exists measure_key text;
alter table public.staff_kpis add column if not exists measure_pct integer;
alter table public.staff_kpis drop constraint if exists staff_kpis_measure_check;
alter table public.staff_kpis add constraint staff_kpis_measure_check
  check (measure_key is null or (measure_key = 'job_signoff' and measure_pct is not null and measure_pct between 1 and 100
         and period_start is not null and period_end is not null and period_end >= period_start));
comment on column public.staff_kpis.measure_key is 'Item 182: job_signoff means the app works out the result and Met or Not met.';

create table if not exists public.staff_well_dones (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles(id) on delete cascade,
  by_id uuid not null references public.profiles(id),
  project_id uuid references public.projects(id) on delete set null,
  day date,
  note text not null check (length(btrim(note)) between 3 and 300),
  created_at timestamptz not null default now(),
  check (person_id <> by_id)
);
comment on table public.staff_well_dones is 'Item 182: a line of praise, with the job. No score or label depends on it.';
create index if not exists idx_staff_well_dones_person_id on public.staff_well_dones (person_id, created_at);
create index if not exists idx_staff_well_dones_by_id on public.staff_well_dones (by_id);
create index if not exists idx_staff_well_dones_project_id on public.staff_well_dones (project_id);

alter table public.staff_well_dones enable row level security;
revoke all on public.staff_well_dones from public, anon, authenticated;
grant select, insert, delete on public.staff_well_dones to authenticated;
grant all on public.staff_well_dones to service_role;
drop policy if exists "Own or admin and finance: read" on public.staff_well_dones;
create policy "Own or admin and finance: read" on public.staff_well_dones for select to authenticated
  using (person_id = (select auth.uid()) or (select public.is_finance_role()));
drop policy if exists "Admin and finance: write, as themselves" on public.staff_well_dones;
create policy "Admin and finance: write, as themselves" on public.staff_well_dones for insert to authenticated
  with check ((select public.is_finance_role()) and by_id = (select auth.uid()));
drop policy if exists "Admin and finance: take back their own" on public.staff_well_dones;
create policy "Admin and finance: take back their own" on public.staff_well_dones for delete to authenticated
  using ((select public.is_finance_role()) and by_id = (select auth.uid()));
drop policy if exists "Active staff only" on public.staff_well_dones;
create policy "Active staff only" on public.staff_well_dones as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- the person is told, and a tap opens their own card
create or replace function public.trg_well_done_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform create_notification(new.person_id, 'well_done', 'Well done from ' || (select full_name from profiles where id = new.by_id),
    coalesce((select 'J' || job_number || ': ' from projects where id = new.project_id and job_number is not null), '') || new.note,
    '/staff.html?id=' || new.person_id || '&tab=kpis', new.by_id, 'well-done:' || new.id);
  return new;
end $$;
revoke execute on function public.trg_well_done_notify() from public, anon, authenticated;
drop trigger if exists well_done_notify on public.staff_well_dones;
create trigger well_done_notify after insert on public.staff_well_dones for each row execute function public.trg_well_done_notify();

-- two jobs merged into one: the praise goes with the job that was kept, as the sign-offs do (item 218)
create or replace function public.merge_carries_well_dones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.merged_into_project_id is not null and old.merged_into_project_id is null then
    update staff_well_dones set project_id = new.merged_into_project_id where project_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.merge_carries_well_dones() from public, anon, authenticated;
drop trigger if exists merge_carries_well_dones on public.projects;
create trigger merge_carries_well_dones after update of merged_into_project_id on public.projects
  for each row execute function public.merge_carries_well_dones();

-- and so do the sign-offs and their questions (items 218 and 221). A sign-off stays behind when the same person signed
-- off the kept job that day too: its questions now stay with it, so no chase lands on the wrong one
create or replace function public.merge_carries_signoffs()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stay uuid[];
begin
  if new.merged_into_project_id is null or old.merged_into_project_id is not null then return new; end if;
  select coalesce(array_agg(w.id), '{}') into v_stay from job_wrapups w join job_wrapups k on k.day = w.day and k.staff_id = w.staff_id
   where w.project_id = new.id and k.project_id = new.merged_into_project_id;
  update job_wrapup_asks a set project_id = new.merged_into_project_id
   where a.project_id = new.id and a.id not in (select s.ask_id from job_signoff_asks(null) s where s.wrapup_id = any (v_stay));
  update job_wrapups w set project_id = new.merged_into_project_id where w.project_id = new.id and w.id <> all (v_stay);
  update clock_out_overrides v set project_id = new.merged_into_project_id
   where v.project_id = new.id
     and not exists (select 1 from clock_out_overrides k where k.project_id = new.merged_into_project_id and k.time_entry_id = v.time_entry_id);
  return new;
end $$;
revoke execute on function public.merge_carries_signoffs() from public, anon, authenticated;

-- ---------- the count ----------
-- Which sign-off a question is about: that person's latest on the job, on or before the day asked about. Ask uses the
-- last day anyone was on site, which can be after it (somebody went back, or the shift ran past midnight).
-- Only for a line they were asked at that sign-off: a task that was never put to them is no mark against them, and a
-- CCEW only when it was theirs. A question deleted from the Feed was still asked.
create or replace function public.job_signoff_asks(p_person uuid)
returns table (ask_id uuid, wrapup_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, w.id
    from job_wrapup_asks a
    cross join lateral (select x.id, x.day, x.staff_id from job_wrapups x
                         where x.project_id = a.project_id and x.staff_id = a.person_id and x.day <= a.day order by x.day desc limit 1) w
   where (p_person is null or a.person_id = p_person)
     and (('signoff' = any (a.about) and w.day = a.day) -- the office had to ask for the sign-off itself (item 221)
          or exists (select 1 from job_wrapup_items i
                      where i.wrapup_id = w.id and (w.day = a.day or not i.done)
                        and (i.kind <> 'ccew' or (not i.done and i.reason_by = w.staff_id))
                        and (case when i.kind = 'task' then 'task:' || i.task_id else i.kind end = any (a.about)
                             or (i.kind = 'report' and not i.done and 'materials' = any (a.about))))) -- no report, so no parts either
$$;
revoke execute on function public.job_signoff_asks(uuid) from public, anon, authenticated;
grant execute on function public.job_signoff_asks(uuid) to service_role;

-- One row for each sign-off in the dates, for one person or (null) everyone. Internal: the two below check who asks.

create or replace function public.job_signoff_days(p_person uuid, p_from date, p_to date)
returns table (wrapup_id uuid, person_id uuid, project_id uuid, day date, answer text, answered_at timestamptz, state text, missed text[])
language sql
stable
security definer
set search_path = public
as $$
  with asked as materialized (
    select q.wrapup_id, a.about from job_signoff_asks(p_person) q join job_wrapup_asks a on a.id = q.ask_id where a.not_counted_at is null)
  select w.id, w.staff_id, w.project_id, w.day, w.answer, w.answered_at,
         case when exists (select 1 from asked where asked.wrapup_id = w.id) then 'chased' when cardinality(m.kinds) > 0 then 'reason' else 'done' end, m.kinds
    from job_wrapups w
    cross join lateral (
      select coalesce(array_agg(i.kind order by i.kind), '{}') as kinds from job_wrapup_items i
       where i.wrapup_id = w.id and not i.done and (i.kind <> 'ccew' or i.reason_by = w.staff_id)
         -- "none used" is an answer, not a miss: materials only count once the office has asked about them
         and (i.kind <> 'materials' or i.reason is null
              or exists (select 1 from asked where asked.wrapup_id = w.id and 'materials' = any (asked.about)))) m
   where w.day >= (select signoff_record_from from company_settings where id = 1)
     and w.day between p_from and p_to
     and (p_person is null or w.staff_id = p_person)
$$;
revoke execute on function public.job_signoff_days(uuid, date, date) from public, anon, authenticated;
grant execute on function public.job_signoff_days(uuid, date, date) to service_role;

create or replace function public.job_signoff_scores(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_people jsonb;
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  with d as (select * from job_signoff_days(case when is_finance_role() then null else auth.uid() end, p_from, p_to)),
       misses as (select d.person_id, k.kind, count(*) as n from d cross join lateral unnest(d.missed) as k(kind) group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('person_id', x.person_id, 'name', p.full_name, 'active', p.active, 'done', x.done, 'reason', x.reason, 'chased', x.chased,
           'most', (select m.kind from misses m where m.person_id = x.person_id order by m.n desc, m.kind limit 1)) order by p.full_name), '[]'::jsonb)
    into v_people
    from (select d.person_id, count(*) filter (where d.state = 'done') as done, count(*) filter (where d.state = 'reason') as reason,
                 count(*) filter (where d.state = 'chased') as chased from d group by d.person_id) x
    join profiles p on p.id = x.person_id;
  return (select jsonb_build_object('people', v_people, 'counts_from', signoff_record_from, 'labels', sydney_today() >= signoff_record_from + 28,
                                    'meeting', signoff_meeting_pct, 'exceeding', signoff_exceeding_pct) from company_settings where id = 1);
end $$;
revoke execute on function public.job_signoff_scores(date, date) from public, anon;
grant execute on function public.job_signoff_scores(date, date) to authenticated;

create or replace function public.job_signoff_record(p_person uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days jsonb;
  v_moved jsonb;
  v_praise jsonb;
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  if p_person is distinct from auth.uid() and not is_finance_role() then raise exception 'You can only open your own record.'; end if;

  with asked as materialized (select q.wrapup_id, a.* from job_signoff_asks(p_person) q join job_wrapup_asks a on a.id = q.ask_id)
  select coalesce(jsonb_agg(jsonb_build_object('wrapup_id', d.wrapup_id, 'project_id', d.project_id, 'job_number', j.job_number, 'name', j.name, 'day', d.day,
           'answer', d.answer, 'state', d.state, 'missed', d.missed,
           'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'words', i.words, 'reason', i.reason, 'new_date', i.new_date) order by i.kind, i.words), '[]'::jsonb)
                       from job_wrapup_items i where i.wrapup_id = d.wrapup_id and not i.done and (i.kind = any (d.missed) or i.kind = 'materials')),
           'asks', (select coalesce(jsonb_agg(jsonb_build_object('at', a.asked_at, 'by', b.full_name, 'counted', a.not_counted_at is null, 'question', f.message,
                             'answer', (select c.message from feed_comments c where c.post_id = a.post_id and c.author_id = a.person_id order by c.created_at limit 1)) order by a.asked_at), '[]'::jsonb)
                      from asked a join profiles b on b.id = a.asked_by left join feed_posts f on f.id = a.post_id
                     where a.wrapup_id = d.wrapup_id))
           order by d.day desc, d.answered_at desc), '[]'::jsonb)
    into v_days
    from job_signoff_days(p_person, p_from, p_to) d join projects j on j.id = d.project_id;

  -- tasks put off more than twice, at their own sign-offs
  select coalesce(jsonb_agg(jsonb_build_object('words', x.words, 'times', x.times, 'job_number', x.job_number, 'project_id', x.project_id) order by x.times desc, x.words), '[]'::jsonb) into v_moved
    from (select i.task_id, max(i.words) as words, count(*) as times, j.job_number, d.project_id
            from job_signoff_days(p_person, p_from, p_to) d
            join job_wrapup_items i on i.wrapup_id = d.wrapup_id and i.kind = 'task' and i.new_date is not null and i.task_id is not null
            join projects j on j.id = d.project_id
           group by i.task_id, j.job_number, d.project_id having count(*) > 2) x;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'note', s.note, 'by', b.full_name, 'by_id', s.by_id, 'at', s.created_at, 'day', s.day,
           'project_id', s.project_id, 'job_number', j.job_number) order by s.created_at desc), '[]'::jsonb) into v_praise
    from staff_well_dones s join profiles b on b.id = s.by_id left join projects j on j.id = s.project_id where s.person_id = p_person;

  return (select jsonb_build_object('days', v_days, 'moved', v_moved, 'well_dones', v_praise, 'counts_from', signoff_record_from,
                                    'labels', sydney_today() >= signoff_record_from + 28, 'meeting', signoff_meeting_pct, 'exceeding', signoff_exceeding_pct)
            from company_settings where id = 1);
end $$;
revoke execute on function public.job_signoff_record(uuid, date, date) from public, anon;
grant execute on function public.job_signoff_record(uuid, date, date) to authenticated;

-- "Don't count this", and Count it again: every question about that sign-off
create or replace function public.job_signoff_dont_count(p_wrapup_id uuid, p_off boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_finance_role() or not is_active_staff() then raise exception 'Only Admin and Finance can change what counts.'; end if;
  if exists (select 1 from job_wrapups where id = p_wrapup_id and staff_id = auth.uid()) then raise exception 'Someone else has to do that on your own record.'; end if;
  update job_wrapup_asks a set not_counted_by = case when p_off then auth.uid() end, not_counted_at = case when p_off then now() end
   where a.id in (select q.ask_id from job_signoff_asks((select staff_id from job_wrapups where id = p_wrapup_id)) q where q.wrapup_id = p_wrapup_id)
     and (a.not_counted_at is null) = p_off;
end $$;
revoke execute on function public.job_signoff_dont_count(uuid, boolean) from public, anon;
grant execute on function public.job_signoff_dont_count(uuid, boolean) to authenticated;
