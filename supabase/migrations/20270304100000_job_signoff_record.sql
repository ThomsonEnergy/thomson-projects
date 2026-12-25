-- Item 182: each person's own job sign-off record, on the KPIs tab of their card (spec A58).
--
-- What they were asked at each clock-out sign-off (item 218), what was not done, their words, and how it ended. It is
-- there to follow up and to look back on: no score, no target, nobody compared, and a person reads the reasons, never AI.
-- Something not done counts as done once it is added later or the office ticks Happy with that (item 222).
--
-- What it adds
--  * company_settings.signoff_record_from: empty until the staff notice has been out 14 days, and until that day nothing is on
--    anyone's card (signoff_record_on). A chat sets the day after the owner's yes; nobody signed in can move it.
--  * staff_well_dones: a line of praise with the job. Admin and Finance write them, the person reads their own.
--  * job_signoff_record(person, from): one person's record. Their own, or anyone's for Admin and Finance. Always worked
--    out, never stored. js/signoff-record.js turns it into the list, the percentages and "missed 3 times".
-- Deletes and changes nothing already there. No money, pay or stock. Safe to run twice.

alter table public.company_settings add column if not exists signoff_record_from date;
comment on column public.company_settings.signoff_record_from is 'Item 182: sign-offs are on a person''s record from this day. Empty: the record is off.';

create or replace function public.trg_signoff_record_from_kept()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and new.signoff_record_from is distinct from old.signoff_record_from then
    raise exception 'The day sign-offs are kept from cannot be changed here.';
  end if;
  return new;
end $$;
revoke execute on function public.trg_signoff_record_from_kept() from public, anon, authenticated;
drop trigger if exists signoff_record_from_kept on public.company_settings;
create trigger signoff_record_from_kept before update of signoff_record_from on public.company_settings
  for each row execute function public.trg_signoff_record_from_kept();

create or replace function public.signoff_record_on()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_active_staff() and coalesce((select signoff_record_from <= sydney_today() from company_settings where id = 1), false)
$$;
revoke execute on function public.signoff_record_on() from public, anon;
grant execute on function public.signoff_record_on() to authenticated;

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
comment on table public.staff_well_dones is 'Item 182: a line of praise, with the job. It tells nobody and no figure depends on it.';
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
  with check ((select public.is_finance_role()) and by_id = (select auth.uid()) and (select public.signoff_record_on()));
drop policy if exists "Admin and finance: take back their own" on public.staff_well_dones;
create policy "Admin and finance: take back their own" on public.staff_well_dones for delete to authenticated
  using ((select public.is_finance_role()) and by_id = (select auth.uid()));
drop policy if exists "Active staff only" on public.staff_well_dones;
create policy "Active staff only" on public.staff_well_dones as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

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

-- ---------- the record ----------
-- null until the first day. signoffs: newest first, each with the things this person was asked. state: done, later (added since), happy (ticked by
-- the office), asked (someone followed it up), open (nobody has looked at it). The first three count as done.
--   A CCEW is only ever on a tradesman's record: there at their own sign-off, or the reason they gave. A tradesman who gave
--   the reason on somebody else's sign-off has that one line (mine: false). Nothing for one still waiting on someone.
--   A task deleted since was not needed after all: left out, unless it was done or ticked.
--   "No materials" with a reason is an answer, not a miss: only here once the office has asked about it.
--   An Ask belongs to that person's latest one of it on or before the day asked about, because Ask uses the last day
--   anyone was on site.
create or replace function public.job_signoff_record(p_person uuid, p_from date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from date;
  v_signoffs jsonb;
  v_praise jsonb;
begin
  if auth.uid() is null or not is_active_staff() then raise exception 'Sign in first.'; end if;
  if p_person is distinct from auth.uid() and not is_finance_role() then raise exception 'You can only open your own record.'; end if;
  if not signoff_record_on() then return null; end if;
  select greatest(signoff_record_from, p_from) into v_from from company_settings where id = 1;

  with mine as materialized (
    select i.id, i.wrapup_id, i.kind, i.words, i.done, i.reason, i.ok_at, i.ok_by, i.task_id, w.project_id, w.day, w.answered_at,
           case when i.kind = 'task' then 'task:' || i.task_id else i.kind end as key
      from job_wrapup_items i join job_wrapups w on w.id = i.wrapup_id join projects p on p.id = w.project_id
     where w.day >= v_from and p.merged_into_project_id is null -- one left behind by a merge is on the kept job already
       and case when i.kind = 'ccew' and not i.done then i.reason_by = p_person and (w.staff_id = p_person or i.owed_by = p_person)
                when i.kind = 'ccew' then w.staff_id = p_person and is_tradesman(p_person)
                else w.staff_id = p_person end
       and not (i.kind = 'task' and i.task_id is null and not i.done and i.ok_at is null)
  ), asked as (
    select m.id as item_id, a.asked_at, b.full_name as by, f.message as question,
           (select c.message from feed_comments c where c.post_id = a.post_id and c.author_id = a.person_id order by c.created_at limit 1) as answer
      from job_wrapup_asks a
      cross join lateral unnest(a.about) as k(key)
      cross join lateral (select x.id from mine x where x.project_id = a.project_id and x.key = k.key and x.day <= a.day order by x.day desc, x.answered_at desc limit 1) m
      join profiles b on b.id = a.asked_by
      left join feed_posts f on f.id = a.post_id
     where a.person_id = p_person
  ), items as (
    select m.*, s.asks,
           case when m.done then 'done'
                when m.ok_at is not null then 'happy'
                when case m.kind
                       when 'photos' then exists (select 1 from project_photos h where h.project_id = m.project_id and (h.created_at at time zone 'Australia/Sydney')::date >= m.day)
                       when 'report' then exists (select 1 from site_reports r where r.project_id = m.project_id and r.report_date = m.day)
                       when 'task' then exists (select 1 from job_tasks t where t.id = m.task_id and t.completed)
                       when 'ccew' then p.ccew_done_at is not null or p.ccew_file_path is not null or p.ccew_not_required_reason is not null
                       when 'materials' then false
                       else (p.service_state #>> array[m.kind, 'finished_at']) is not null end then 'later'
                when s.asks is not null then 'asked'
                else 'open' end as state
      from mine m
      join projects p on p.id = m.project_id
      left join lateral (select jsonb_agg(jsonb_build_object('by', q.by, 'question', q.question, 'answer', q.answer) order by q.asked_at) as asks
                           from asked q where q.item_id = m.id) s on true
     where m.kind <> 'materials' or s.asks is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object('project_id', w.project_id, 'job_number', j.job_number, 'day', w.day, 'mine', w.staff_id = p_person,
           'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'words', i.words, 'reason', i.reason, 'state', i.state,
                              'ok_by', (select full_name from profiles where id = i.ok_by), 'asks', coalesce(i.asks, '[]'::jsonb)) order by i.kind, i.words), '[]'::jsonb)
                       from items i where i.wrapup_id = w.id))
           order by w.day desc, w.answered_at desc), '[]'::jsonb)
    into v_signoffs
    from job_wrapups w join projects j on j.id = w.project_id
   where w.day >= v_from and j.merged_into_project_id is null and (w.staff_id = p_person or exists (select 1 from items i where i.wrapup_id = w.id));

  -- what the office wrote, and the happy clients (item 223) of jobs they were on site for
  select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) into v_praise
    from (select 'well_done' as kind, s.id, s.by_id = auth.uid() as by_me, s.note, b.full_name as by, s.created_at as at, s.project_id, j.job_number
            from staff_well_dones s join profiles b on b.id = s.by_id left join projects j on j.id = s.project_id where s.person_id = p_person
          union all
          select 'happy_client', h.id, false, h.note, b.full_name, h.created_at, h.project_id, j.job_number
            from job_happy_clients h join profiles b on b.id = h.logged_by join projects j on j.id = h.project_id
           where (h.created_at at time zone 'Australia/Sydney')::date >= (select signoff_record_from from company_settings where id = 1)
             and exists (select 1 from time_entries t where t.project_id = h.project_id and t.staff_id = p_person and t.activity = 'onsite')) x;

  return jsonb_build_object('signoffs', v_signoffs, 'praise', v_praise);
end $$;
revoke execute on function public.job_signoff_record(uuid, date) from public, anon;
grant execute on function public.job_signoff_record(uuid, date) to authenticated;
