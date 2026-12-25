-- Item 223: Happy client on a job, and the amber line on My Day.
--   job_happy_clients       what a client said when they rang, with who logged it and when. Any active staff logs one;
--                           only the words can be changed after, by the person who logged it or Admin
--   the job's Feed          each one is a post there too, kept in step. It tells nobody (no tag, not on Home)
--   job_onsite_crew()       the first names shown while logging one: who has on-site time on the job
--   my_signoff_gaps()       My Day: what this person gave a reason for at a sign-off that can still be added
--   signoff_reason_since()  the oldest day a reason still shows: 2 working days, the same rule Home has (job_wrapups_missing)
-- Safe to run twice. Merge order: after 20270302100000.

create table if not exists public.job_happy_clients (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  note text not null check (length(btrim(note)) between 3 and 500),
  logged_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  post_id uuid references public.feed_posts(id) on delete set null
);
comment on table public.job_happy_clients is 'Item 223: a client rang to say they are happy with the job, and what they said.';
create index if not exists idx_job_happy_clients_project_id on public.job_happy_clients (project_id);
create index if not exists idx_job_happy_clients_logged_by on public.job_happy_clients (logged_by);
create index if not exists idx_job_happy_clients_post_id on public.job_happy_clients (post_id);

alter table public.job_happy_clients enable row level security;
drop policy if exists "Active staff only" on public.job_happy_clients;
create policy "Active staff only" on public.job_happy_clients as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Staff read happy clients" on public.job_happy_clients;
create policy "Staff read happy clients" on public.job_happy_clients for select to authenticated using (true);
drop policy if exists "Staff log a happy client" on public.job_happy_clients;
create policy "Staff log a happy client" on public.job_happy_clients for insert to authenticated
  with check (logged_by = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id and p.job_number is not null));
drop policy if exists "Logger or admin fixes the words" on public.job_happy_clients;
create policy "Logger or admin fixes the words" on public.job_happy_clients for update to authenticated
  using (logged_by = (select auth.uid()) or (select public.is_admin())) with check (logged_by = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Logger or admin deletes it" on public.job_happy_clients;
create policy "Logger or admin deletes it" on public.job_happy_clients for delete to authenticated
  using (logged_by = (select auth.uid()) or (select public.is_admin()));
-- the date, the name and the Feed post are never sent by the page
revoke all on public.job_happy_clients from anon, authenticated;
grant select, delete, insert (id, project_id, note), update (note) on public.job_happy_clients to authenticated;

create or replace function public.trg_happy_client_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.note := btrim(new.note);
    insert into feed_posts (author_id, message, project_id, show_on_home) values (new.logged_by, 'Happy client: "' || new.note || '"', new.project_id, false) returning id into new.post_id;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.note is distinct from old.note then
      new.note := btrim(new.note);
      update feed_posts set message = 'Happy client: "' || new.note || '"' where id = new.post_id;
    end if;
    return new;
  end if;
  delete from feed_posts where id = old.post_id;
  return old;
end $$;
revoke execute on function public.trg_happy_client_post() from public, anon, authenticated;
grant execute on function public.trg_happy_client_post() to service_role;
drop trigger if exists happy_client_post on public.job_happy_clients;
create trigger happy_client_post before insert or update on public.job_happy_clients
  for each row execute function public.trg_happy_client_post();
drop trigger if exists happy_client_post_gone on public.job_happy_clients;
create trigger happy_client_post_gone after delete on public.job_happy_clients
  for each row execute function public.trg_happy_client_post();

-- a job merged into another takes them along (its Feed posts are moved by the merge itself)
create or replace function public.merge_carries_happy_clients()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.merged_into_project_id is null or old.merged_into_project_id is not null then return new; end if;
  update job_happy_clients set project_id = new.merged_into_project_id where project_id = new.id;
  return new;
end $$;
revoke execute on function public.merge_carries_happy_clients() from public, anon, authenticated;
grant execute on function public.merge_carries_happy_clients() to service_role;
drop trigger if exists projects_merge_carries_happy_clients on public.projects;
create trigger projects_merge_carries_happy_clients
  after update of merged_into_project_id on public.projects
  for each row execute function public.merge_carries_happy_clients();

create or replace function public.job_onsite_crew(p_project_id uuid)
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name from profiles p
   where is_active_staff()
     and exists (select 1 from time_entries t where t.project_id = p_project_id and t.staff_id = p.id and t.activity = 'onsite')
   order by p.full_name
$$;
revoke execute on function public.job_onsite_crew(uuid) from public, anon;
grant execute on function public.job_onsite_crew(uuid) to authenticated;

-- ---------- the amber line on My Day ----------
-- given Thursday: there Thursday and Friday, gone Monday
create or replace function public.signoff_reason_since()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select d.day::date from generate_series(sydney_today() - 30, sydney_today(), interval '1 day') as d(day)
   where extract(isodow from d.day) < 6 and not exists (select 1 from public_holidays h where h.holiday_date = d.day::date)
   order by d.day desc offset 1 limit 1
$$;
revoke execute on function public.signoff_reason_since() from public, anon, authenticated;
grant execute on function public.signoff_reason_since() to service_role;

-- One row for each thing this person gave a reason for and can still add, from the last sign-off they gave one at (a report:
-- each day). It goes when the thing is added, the office ticks Happy with that, the job is invoiced, or 2 working days
-- after the sign-off (as on Home). An Ask keeps it until they reply. Not here: no materials with a reason (none were
-- needed) and tasks (they were moved to another day).
create or replace function public.my_signoff_gaps()
returns table (project_id uuid, job_number integer, name text, day date, kind text, reason text, asked boolean)
language sql
stable
security definer
set search_path = public
as $$
  select g.project_id, p.job_number::integer, p.name, g.day, g.kind, g.reason, q.waiting
    from (select distinct on (w.project_id, i.kind, case when i.kind = 'report' then w.day end)
                 w.project_id, w.day, w.answered_at, i.kind, i.reason, i.ok_at
            from job_wrapup_items i join job_wrapups w on w.id = i.wrapup_id
           where coalesce(i.reason_by, w.staff_id) = (select auth.uid())
             and i.kind in ('photos', 'report', 'ccew', 'disconnect', 'reconnect') and not i.done and i.reason is not null
           order by w.project_id, i.kind, case when i.kind = 'report' then w.day end, w.day desc, w.answered_at desc) g
    join projects p on p.id = g.project_id
    -- an Ask about a finished job carries the last day on site, which can be after the sign-off
    cross join lateral (select count(*) as n, coalesce(bool_or(not exists (select 1 from feed_comments c where c.post_id = a.post_id and c.author_id = a.person_id)), false) as waiting
                          from job_wrapup_asks a
                         where a.project_id = g.project_id and a.person_id = (select auth.uid()) and a.post_id is not null and g.kind = any (a.about)
                           and (a.day = g.day or (g.kind <> 'report' and a.day > g.day))) q
   where is_active_staff()
     and g.ok_at is null and p.merged_into_project_id is null and p.pipeline_stage not in ('awaiting_payment', 'complete', 'archived')
     and (q.waiting or (q.n = 0 and (g.answered_at at time zone 'Australia/Sydney')::date >= signoff_reason_since()))
     and case g.kind
           when 'photos' then not exists (select 1 from project_photos h where h.project_id = p.id and (h.created_at at time zone 'Australia/Sydney')::date >= g.day)
           when 'report' then not exists (select 1 from site_reports r where r.project_id = p.id and r.report_date = g.day)
           when 'ccew' then p.ccew_done_at is null and p.ccew_file_path is null and p.ccew_not_required_reason is null
           else (p.service_state #>> array[g.kind, 'finished_at']) is null end
   order by g.day, p.job_number, g.kind
$$;
revoke execute on function public.my_signoff_gaps() from public, anon;
grant execute on function public.my_signoff_gaps() to authenticated;
