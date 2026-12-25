-- Item 225: Assigned to, and a calmer Home (Cooper, 25 Dec 2026).
--
-- Every quote and job has one person with the next step, and every job that needs booking lands on
-- one person by itself. Nothing is ever blank and nobody has to remember to move anything.
--   * projects.assigned_to / assigned_by / assigned_at: who has the next step, who handed it over and
--     when. EMPTY assigned_to MEANS "whoever owns bookings": a job sent to bookings is set to empty,
--     so changing the owner in Settings moves every one of them at once.
--   * company_settings.bookings_owner_id / bookings_cover_id: who books jobs and who covers for them.
--     Set in Settings (js/settings-bookings.js). No names are written here.
--   * bookings_owner(): the owner when active and Admin, Finance or Sales, else the cover likewise,
--     else the oldest active Admin. Never empty while there is an active Admin.
--   * next_step_person: read as a column (projects?select=*,next_step_person). The one place that
--     works out the real person: assigned_to while that person is active and Admin, Finance or Sales,
--     else bookings_owner(). Someone who leaves: theirs count as the bookings owner's.
--   * projects_zz_next_step (trigger): a new quote or job starts on its quote's person, else on
--     whoever made it. A job that moves INTO Ready to Book or Job Not Complete goes to bookings; a
--     hand over made after that stays until the next such move. It tells nobody. The name matters:
--     triggers run in name order and this one has to come after aaa_guard_projects_writes (or a
--     field login finishing a job would be refused for changing the column), on_project_stage_change
--     (the job number), projects_job_booked_gate and projects_stage_rules (they change the stage).
--   * assign_project(project, person, note): the hand over, by Admin, Finance or Sales. Saves it,
--     puts the note in the feed as an ordinary post (no tag), writes one Activity line and tells
--     the person (notification kind 'assigned', in the bell like any new kind).
--   * my_next_steps(): Home > Needs attention (js/home-attention.js), for the person asking. Draft
--     quotes and jobs to book with who has each, business days waiting and whether that is past the
--     days quiet limit in Settings. While the bookings owner is on approved full-day leave the cover
--     sees the jobs to book: nothing is moved, it is only who sees them. Crew get the not complete
--     jobs they clocked time on.
--   * Once, when the column is added: every quote and job starts on whoever made it (a job on its
--     quote's person), and jobs now at Ready to Book or Job Not Complete on bookings. No Activity
--     line, no notification, no other column touched.
-- No policy changes: projects and company_settings keep theirs, and both are granted by table, so
-- the new columns read and write as the rest of the row does. No price, pay or stock.
-- Safe to run twice: the once-only part runs only when the column is new.

-- Adding a column that points at another table locks both for a moment. Give up rather than queue
-- behind something slow (run it again: every step is safe to repeat).
set local lock_timeout = '5s';

-- ---------- columns, and the first day ----------

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'projects' and column_name = 'assigned_to') then
    return;
  end if;
  alter table public.projects add column assigned_to uuid references public.profiles(id) on delete set null; -- second link ok: nothing embeds profiles in projects or the other way (approved_by and declined_by were already two)

  -- The first day. projects_zz_next_step is made further down, so it does not run here, and the only
  -- trigger this fires (aaa_guard_projects_writes) lets a change with no signed-in user straight through.
  update public.projects p
     set assigned_to = v.person
    from (
      select j.id, coalesce(qp.id, jp.id) as person
        from public.projects j
        left join public.projects q on q.id = j.source_quote_id
        left join public.profiles qp on qp.id = q.created_by and qp.active and qp.role in ('admin', 'finance', 'sales')
        left join public.profiles jp on jp.id = j.created_by and jp.active and jp.role in ('admin', 'finance', 'sales')
       where not (j.job_number is not null and j.pipeline_stage in ('ready_to_book', 'job_not_complete'))
    ) v
   where v.id = p.id and v.person is not null;
end $$;

alter table public.projects add column if not exists assigned_by uuid references public.profiles(id) on delete set null; -- second link ok: as above
alter table public.projects add column if not exists assigned_at timestamptz;
comment on column public.projects.assigned_to is 'Item 225: who has the next step. Empty means whoever owns bookings: read next_step_person for the real person.';
comment on column public.projects.assigned_by is 'Item 225: who handed it over. Empty: the app put it there (a new quote or job, or a job sent to bookings).';
comment on column public.projects.assigned_at is 'Item 225: when it last changed hands. Empty: where it started when the column was added.';
create index if not exists projects_assigned_to_idx on public.projects (assigned_to);
create index if not exists projects_assigned_by_idx on public.projects (assigned_by);
-- Home asks for these on every open (my_next_steps): the open quotes and the jobs to book are a few
-- dozen rows of thousands.
create index if not exists projects_next_steps_idx on public.projects (pipeline_stage)
  where pipeline_stage in ('draft_quote', 'ready_to_book', 'job_not_complete')
    and alternative_of is null and merged_into_project_id is null;

alter table public.company_settings add column if not exists bookings_owner_id uuid references public.profiles(id) on delete set null;
alter table public.company_settings add column if not exists bookings_cover_id uuid references public.profiles(id) on delete set null; -- second link ok: nothing embeds profiles in company_settings
comment on column public.company_settings.bookings_owner_id is 'Item 225: who books jobs. Every job that is ready to book or not complete is theirs until it is handed on. Read bookings_owner() for who it is today.';
comment on column public.company_settings.bookings_cover_id is 'Item 225: who sees the jobs to book while the bookings owner is on approved full-day leave.';
create index if not exists company_settings_bookings_owner_id_idx on public.company_settings (bookings_owner_id);
create index if not exists company_settings_bookings_cover_id_idx on public.company_settings (bookings_cover_id);

-- ---------- who owns bookings ----------
-- Runs as the person asking: every logged-in person can read company_settings and who is active.
create or replace function public.bookings_owner()
returns uuid
language sql
stable
set search_path = public
as $$
  select coalesce(
    (select pf.id from company_settings cs join profiles pf on pf.id = cs.bookings_owner_id
      where cs.id = 1 and pf.active and pf.role in ('admin', 'finance', 'sales')),
    (select pf.id from company_settings cs join profiles pf on pf.id = cs.bookings_cover_id
      where cs.id = 1 and pf.active and pf.role in ('admin', 'finance', 'sales')),
    (select pf.id from profiles pf where pf.active and pf.role = 'admin' order by pf.created_at, pf.id limit 1))
$$;
revoke execute on function public.bookings_owner() from public, anon;
grant execute on function public.bookings_owner() to authenticated;

-- read as a column: projects?select=*,next_step_person
create or replace function public.next_step_person(p public.projects)
returns uuid
language sql
stable
set search_path = public
as $$
  select coalesce(
    (select pf.id from profiles pf
      where pf.id = p.assigned_to and pf.active and pf.role in ('admin', 'finance', 'sales')),
    bookings_owner())
$$;
revoke execute on function public.next_step_person(public.projects) from public, anon;
grant execute on function public.next_step_person(public.projects) to authenticated;

-- ---------- where a quote or job starts, and the hand to bookings ----------
create or replace function public.projects_next_step()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_to_book boolean := new.job_number is not null and new.pipeline_stage in ('ready_to_book', 'job_not_complete');
begin
  if tg_op = 'INSERT' then
    if v_to_book then
      -- a job that starts ready to book (a direct job, an import) is the bookings owner's
      new.assigned_to := null;
      new.assigned_by := null;
    elsif new.assigned_to is not null then
      if not exists (select 1 from profiles pf where pf.id = new.assigned_to and pf.active and pf.role in ('admin', 'finance', 'sales')) then
        raise exception 'Assigned to has to be an active Admin, Finance or Sales person.';
      end if;
      new.assigned_by := coalesce(new.assigned_by, auth.uid());
    else
      -- the job made from a quote starts on the quote's person; anything else on whoever made it
      if new.source_quote_id is not null then
        select pf.id into new.assigned_to
          from projects q join profiles pf on pf.id = q.assigned_to
         where q.id = new.source_quote_id and pf.active and pf.role in ('admin', 'finance', 'sales');
      end if;
      if new.assigned_to is null then
        select pf.id into new.assigned_to
          from profiles pf where pf.id = new.created_by and pf.active and pf.role in ('admin', 'finance', 'sales');
      end if;
    end if;
    new.assigned_at := coalesce(new.assigned_at, now());
    return new;
  end if;

  -- UPDATE
  if v_to_book and new.pipeline_stage is distinct from old.pipeline_stage then
    -- only the move INTO the stage: a hand over made while it sits there stays
    new.assigned_to := null;
    new.assigned_by := null;
    new.assigned_at := now();
  elsif new.assigned_to is distinct from old.assigned_to then
    -- written directly (assign_project, the page, or the empty a deleted person leaves behind)
    if new.assigned_to is not null
       and not exists (select 1 from profiles pf where pf.id = new.assigned_to and pf.active and pf.role in ('admin', 'finance', 'sales')) then
      raise exception 'Assigned to has to be an active Admin, Finance or Sales person.';
    end if;
    -- a write that did not say who and when is stamped, so the three never disagree
    if new.assigned_by is not distinct from old.assigned_by then
      new.assigned_by := case when new.assigned_to is not null then auth.uid() end;
    end if;
    if new.assigned_at is not distinct from old.assigned_at then
      new.assigned_at := now();
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.projects_next_step() from public, anon, authenticated;

drop trigger if exists projects_zz_next_step on public.projects;
create trigger projects_zz_next_step
  before insert or update on public.projects
  for each row execute function public.projects_next_step();

-- ---------- handing over ----------
-- Returns { assigned_to, name }. The same person again with no note does nothing; with a note it is
-- a message to them (the post and the notification) and the row is left as it is.
create or replace function public.assign_project(p_project uuid, p_person uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_note text := nullif(btrim(left(btrim(coalesce(p_note, '')), 1000)), '');
  v_name text;
  v_my_name text;
  v_job record;
  v_same boolean;
begin
  if v_me is null or not is_active_staff() or not is_pricing_role() then
    raise exception 'Only Admin, Finance or Sales can hand a quote or job over.';
  end if;
  select coalesce(nullif(btrim(pf.full_name), ''), 'Someone') into v_name
    from profiles pf where pf.id = p_person and pf.active and pf.role in ('admin', 'finance', 'sales');
  if not found then
    raise exception 'Pick an active Admin, Finance or Sales person.';
  end if;

  -- two people handing the same one over at once go one after the other
  select pr.id, pr.name, pr.job_number, pr.quote_number, pr.merged_into_project_id, pr.assigned_to
    into v_job from projects pr where pr.id = p_project for update;
  if not found then
    raise exception 'That quote or job is not there any more.';
  end if;
  if v_job.merged_into_project_id is not null then
    raise exception 'This job was merged into another one. Hand that one over.';
  end if;

  -- who has it now, worked out the way next_step_person does
  v_same := p_person is not distinct from coalesce(
    (select pf.id from profiles pf
      where pf.id = v_job.assigned_to and pf.active and pf.role in ('admin', 'finance', 'sales')),
    bookings_owner());
  if v_same and v_note is null then
    return jsonb_build_object('assigned_to', p_person, 'name', v_name);
  end if;

  if not v_same then
    update projects set assigned_to = p_person, assigned_by = v_me, assigned_at = now() where id = p_project;
    insert into activity_log (entity_type, entity_id, action, description, changed_by)
    values ('project', p_project, 'assigned', 'Assigned to ' || v_name, v_me);
  end if;

  -- the note: an ordinary post in the job's own feed (not on Home, no tag, so it tells nobody else)
  if v_note is not null then
    insert into feed_posts (author_id, message, project_id, show_on_home)
    values (v_me, 'Handed to ' || split_part(v_name, ' ', 1) || ': ' || v_note, p_project, false);
  end if;

  -- create_notification leaves out a hand over to yourself and anyone who turned this kind off
  select coalesce(nullif(btrim(pf.full_name), ''), 'Someone') into v_my_name from profiles pf where pf.id = v_me;
  perform create_notification(
    p_person, 'assigned',
    coalesce(case when v_job.job_number is not null then 'J' || v_job.job_number
                  when v_job.quote_number is not null then 'Q' || v_job.quote_number end || ' is yours: ', 'Yours: ') || v_job.name,
    coalesce(v_note, 'Handed over by ' || v_my_name),
    '/project.html?id=' || p_project || case when v_job.job_number is null then '&tab=quote' else '' end,
    v_me,
    -- a key of its own every time: a job handed back a second time tells them again
    'assigned:' || p_project || ':' || to_char(clock_timestamp() at time zone 'utc', 'YYYYMMDDHH24MISSUS'));

  return jsonb_build_object('assigned_to', p_person, 'name', v_name);
end;
$$;
revoke execute on function public.assign_project(uuid, uuid, text) from public, anon;
grant execute on function public.assign_project(uuid, uuid, text) to authenticated;

-- ---------- Home: what is waiting, and on whom ----------
-- One row for each draft quote (kind quote) and each job at Ready to Book or Job Not Complete (kind
-- book), oldest first, for Admin, Finance and Sales: every one, with mine saying whose list it is on.
-- Anyone else gets only kind not_complete: the not complete jobs they clocked time on.
-- Left out: an alternative option of a quote, a merged job, and a not complete job that is already
-- booked again (a job booking today or later, after the day it went not complete).
-- Security definer so the list is the same whoever asks, whatever they can read themselves (leave,
-- other people's time); it gives back nothing a logged-in person cannot already read on the job.
create or replace function public.my_next_steps()
returns table (
  id uuid,
  kind text,
  name text,
  job_number integer,
  quote_number integer,
  client_name text,
  client_address text,
  stage text,
  days integer,
  quiet_limit integer,
  late boolean,
  mine boolean,
  person_id uuid,
  person text,
  quoted_by text,
  reason text
)
language plpgsql
stable
security definer
set search_path = public
-- many small index lookups: compiling it (JIT, on for big plans) costs more than it saves
set jit = off
as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
  v_office boolean;
  v_today date := sydney_today();
  v_limits jsonb;
  v_owner uuid;       -- who owns bookings
  v_owner_name text;
  v_cover uuid;       -- the cover, when there is one who can stand in
  v_pile uuid;        -- whose list the bookings owner's jobs to book are on today
begin
  select pf.role in ('admin', 'finance', 'sales') into v_office from profiles pf where pf.id = v_me and pf.active;
  if v_office is null then raise exception 'Log in first.'; end if;

  select cs.pipeline_quiet_days into v_limits from company_settings cs where cs.id = 1;

  if v_office then
    v_owner := bookings_owner();
    select pf.full_name into v_owner_name from profiles pf where pf.id = v_owner;
    select pf.id into v_cover
      from company_settings cs join profiles pf on pf.id = cs.bookings_cover_id
     where cs.id = 1 and pf.active and pf.role in ('admin', 'finance', 'sales') and pf.id is distinct from v_owner;
    -- Approved leave for the whole of today (hours is only set on part of a day). The cover stands in
    -- unless they are away as well. Nothing is written, so there is nothing to put back afterwards.
    v_pile := v_owner;
    if v_cover is not null
       and exists (select 1 from leave_requests lr
                    where lr.staff_id = v_owner and lr.status = 'approved' and lr.hours is null
                      and v_today between lr.start_date and lr.end_date)
       and not exists (select 1 from leave_requests lr
                        where lr.staff_id = v_cover and lr.status = 'approved' and lr.hours is null
                          and v_today between lr.start_date and lr.end_date) then
      v_pile := v_cover;
    end if;
  end if;

  return query
  with open_rows as (
    select pr.id, pr.name, pr.job_number, pr.quote_number, pr.client_name, pr.client_address,
           pr.pipeline_stage as stage, pr.assigned_to, pr.source_quote_id,
           -- when it landed in this stage. pipeline_stage_changed_at is empty on anything that last
           -- moved before 21 Dec 2026: then the last move in the Activity log, else when it was made.
           coalesce(pr.pipeline_stage_changed_at,
                    (select al.created_at from activity_log al
                      where al.entity_type = 'project' and al.entity_id = pr.id and al.action = 'stage_moved'
                      order by al.created_at desc limit 1),
                    pr.created_at) as since
      from projects pr
     where pr.pipeline_stage in ('draft_quote', 'ready_to_book', 'job_not_complete')
       and pr.alternative_of is null and pr.merged_into_project_id is null
       and (pr.pipeline_stage = 'draft_quote') = (pr.job_number is null)
       and (v_office
            or (pr.pipeline_stage = 'job_not_complete'
                and exists (select 1 from time_entries te where te.project_id = pr.id and te.staff_id = v_me)))
  ),
  waiting as (
    select o.*, case when v_office then coalesce(ap.id, v_owner) end as holder
      from open_rows o
      left join profiles ap on v_office and ap.id = o.assigned_to and ap.active and ap.role in ('admin', 'finance', 'sales')
     where o.stage <> 'job_not_complete'
        or not exists (select 1 from schedule_assignments sa
                        where sa.project_id = o.id and sa.block_type = 'job'
                          and sa.assignment_date >= v_today
                          and sa.assignment_date > (o.since at time zone 'Australia/Sydney')::date)
  )
  select w.id,
         case when not v_office then 'not_complete' when w.job_number is null then 'quote' else 'book' end,
         w.name, w.job_number, w.quote_number, w.client_name, w.client_address, w.stage,
         d.days,
         d.quiet_limit,
         coalesce(d.days > d.quiet_limit, false),
         case when v_office then coalesce(who.id = v_me, false) else true end,
         who.id,
         pp.full_name,
         case when q.id is not null then coalesce(qp.full_name, v_owner_name) end,
         r.reason
    from waiting w
    cross join lateral (select tag_days(w.since) as days, (v_limits ->> w.stage)::numeric::int as quiet_limit) d
    -- the bookings owner's jobs to book are on the cover's list while the owner is away
    cross join lateral (select case when w.job_number is not null and w.holder = v_owner then v_pile else w.holder end as id) who
    left join profiles pp on pp.id = who.id
    -- "Quoted by": who has the quote the job was made from
    left join projects q on v_office and q.id = w.source_quote_id
    left join profiles qp on qp.id = q.assigned_to and qp.active and qp.role in ('admin', 'finance', 'sales')
    -- The crew's own words: at the last Not complete sign-off since it landed here, why a task was
    -- not done (the one due first). One line, 160 characters at most.
    left join lateral (
      select left(btrim(regexp_replace(i.reason, '\s+', ' ', 'g')), 160) as reason
        from job_wrapup_items i
       where i.wrapup_id = (select jw.id from job_wrapups jw
                             where jw.project_id = w.id and jw.answer = 'not_complete' and jw.answered_at >= w.since
                             order by jw.answered_at desc limit 1)
         and i.kind = 'task' and not i.done and btrim(coalesce(i.reason, '')) <> ''
       order by i.old_date nulls last, i.id
       limit 1
    ) r on w.stage = 'job_not_complete'
   order by w.since, w.id;
end;
$$;
revoke execute on function public.my_next_steps() from public, anon;
grant execute on function public.my_next_steps() to authenticated;
