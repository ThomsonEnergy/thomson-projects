-- Who gets each email follows the client card (backlog item 140, 15 Dec 2026).
-- One client, several sites, different people: Zask's Steve gets the quotes and invoices on every
-- site and the bookings at most sites; their builder Matt is copied on Red Shed quotes and invoices
-- and is the only one told about Red Shed bookings. Set once on the client card (Clients page),
-- every job fills itself in.
--   client_contacts  gets_paperwork (To on quotes, variations, invoices), gets_bookings (booking emails)
--   client_sites     bookings_contact_id (this site's bookings go to this person instead),
--                    cc_contact_id (also copied on this site's quotes, variations and invoices)
--   job_contacts     paperwork ('to' or 'cc'), gets_bookings, auto (added and kept up to date by the
--                    app), ticks_by_hand (a person changed this job's ticks: the card no longer moves them)
-- fill_job_contacts(project) brings a job's Contacts tab into line with the card and the bookings:
-- the client's ticked people, the person who wrote the quote (Thomson sales manager) and the most
-- senior person booked, else clocked in (Thomson site manager). A row a person added or edited by
-- hand is never overwritten. job_email_recipients(project) fills, then says who each email goes to.
-- Safe to run twice.

alter table public.client_contacts add column if not exists gets_paperwork boolean not null default false;
alter table public.client_contacts add column if not exists gets_bookings boolean not null default false;

alter table public.client_sites add column if not exists bookings_contact_id uuid references public.client_contacts(id) on delete set null;
alter table public.client_sites add column if not exists cc_contact_id uuid references public.client_contacts(id) on delete set null;
create index if not exists client_sites_bookings_contact_id_idx on public.client_sites (bookings_contact_id);
create index if not exists client_sites_cc_contact_id_idx on public.client_sites (cc_contact_id);

alter table public.job_contacts add column if not exists paperwork text;
alter table public.job_contacts add column if not exists gets_bookings boolean not null default false;
alter table public.job_contacts add column if not exists auto boolean not null default false;
alter table public.job_contacts add column if not exists ticks_by_hand boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'job_contacts_paperwork_check') then
    alter table public.job_contacts add constraint job_contacts_paperwork_check check (paperwork in ('to', 'cc'));
  end if;
end $$;

-- The Thomson Energy site manager on a job: the most senior person booked on it, else the most
-- senior who clocked in on it (site rank, then the role, as clockout_asks_me), more days first.
-- Leaves a site manager a person chose by hand alone. Internal: called by the two functions below
-- and the booking trigger, never by a person.
create or replace function public._fill_job_site_manager(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pick uuid;
  v_auto_id uuid;
begin
  if exists (select 1 from job_contacts where project_id = p_project_id and side = 'thomson' and role = 'site_manager' and not auto) then
    return;
  end if;

  select d.staff_id into v_pick
  from (
    select staff_id, count(distinct assignment_date) as days
    from schedule_assignments
    where project_id = p_project_id and staff_id is not null
    group by staff_id
  ) d
  join profiles p on p.id = d.staff_id and p.active
  order by coalesce(p.site_rank, case p.role when 'admin' then 1 when 'finance' then 2 when 'sales' then 3 else 9 end), d.days desc, p.full_name
  limit 1;

  if v_pick is null then
    select d.staff_id into v_pick
    from (
      select staff_id, count(*) as shifts
      from time_entries
      where project_id = p_project_id and staff_id is not null
      group by staff_id
    ) d
    join profiles p on p.id = d.staff_id and p.active
    order by coalesce(p.site_rank, case p.role when 'admin' then 1 when 'finance' then 2 when 'sales' then 3 else 9 end), d.shifts desc, p.full_name
    limit 1;
  end if;

  select id into v_auto_id from job_contacts where project_id = p_project_id and side = 'thomson' and role = 'site_manager' and auto;
  if v_pick is null then
    if v_auto_id is not null then delete from job_contacts where id = v_auto_id; end if;
  elsif v_auto_id is not null then
    update job_contacts set profile_id = v_pick where id = v_auto_id and profile_id is distinct from v_pick;
  else
    insert into job_contacts (project_id, side, role, profile_id, auto, sort_order, created_by)
    values (p_project_id, 'thomson', 'site_manager', v_pick, true, 0, null);
  end if;
end $$;

revoke execute on function public._fill_job_site_manager(uuid) from public, anon, authenticated;

-- The client's people a job should list, from the card and the job's site: who gets the
-- paperwork ('to', or 'cc' for the site's extra) and who gets the bookings (the site's bookings
-- person when it has one, else everyone ticked Bookings on the card). Internal.
create or replace function public._job_wanted_contacts(p_project_id uuid)
returns table (contact_id uuid, contact_type text, name text, phone text, email text, paperwork text, gets_bookings boolean)
language sql
stable
security definer
set search_path = public
as $$
  select w.* from (
    select c.id, c.contact_type,
      coalesce(nullif(btrim(c.name), ''), nullif(btrim(c.phone), ''), nullif(btrim(c.email), '')),
      nullif(btrim(c.phone), ''), nullif(btrim(c.email), ''),
      case when c.gets_paperwork then 'to' when c.id = s.cc_contact_id then 'cc' end,
      case when s.bookings_contact_id is not null then c.id = s.bookings_contact_id else c.gets_bookings end
    from projects p
    join client_contacts c on c.client_id = p.client_id
    left join client_sites s on s.id = p.client_site_id and s.client_id = p.client_id
    where p.id = p_project_id
  ) w(contact_id, contact_type, name, phone, email, paperwork, gets_bookings)
  where (w.paperwork is not null or w.gets_bookings) and w.name is not null;
$$;

revoke execute on function public._job_wanted_contacts(uuid) from public, anon, authenticated;

create or replace function public._fill_job_contacts(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p record;
  v_writer uuid;
begin
  select id, client_id, created_by, source_quote_id, quote_number into v_p from projects where id = p_project_id;
  if not found then return; end if;

  -- The client's people, from the card and the job's site.
  if v_p.client_id is not null then
    -- rows already on the job follow the card, unless a person set this job's ticks
    update job_contacts j
    set paperwork = w.paperwork, gets_bookings = w.gets_bookings,
        email = coalesce(j.email, w.email), phone = coalesce(j.phone, w.phone)
    from _job_wanted_contacts(p_project_id) w
    where j.project_id = p_project_id and j.side = 'client' and j.client_contact_id = w.contact_id and not j.ticks_by_hand
      and (j.paperwork is distinct from w.paperwork or j.gets_bookings is distinct from w.gets_bookings or j.email is null or j.phone is null);

    -- ticks the card no longer gives come off (rows the app added go)
    delete from job_contacts j
    where j.project_id = p_project_id and j.side = 'client' and j.auto and not j.ticks_by_hand
      and not exists (select 1 from _job_wanted_contacts(p_project_id) w where w.contact_id = j.client_contact_id);
    update job_contacts j set paperwork = null, gets_bookings = false
    where j.project_id = p_project_id and j.side = 'client' and not j.auto and not j.ticks_by_hand
      and j.client_contact_id is not null and (j.paperwork is not null or j.gets_bookings)
      and not exists (select 1 from _job_wanted_contacts(p_project_id) w where w.contact_id = j.client_contact_id);

    -- people the card wants who are not on the job yet
    insert into job_contacts (project_id, side, role, name, phone, email, client_contact_id, paperwork, gets_bookings, auto, sort_order, created_by)
    select p_project_id, 'client',
      case w.contact_type when 'project_manager' then 'project_manager' when 'site' then 'site_manager' when 'job' then 'job_contact'
        when 'accounts' then 'accounts' when 'sales' then 'sales' else 'other' end,
      w.name, w.phone, w.email, w.contact_id, w.paperwork, w.gets_bookings, true, 50, null
    from _job_wanted_contacts(p_project_id) w
    where not exists (select 1 from job_contacts j where j.project_id = p_project_id and j.side = 'client' and j.client_contact_id = w.contact_id);
  end if;

  -- Thomson sales manager: whoever wrote the quote.
  if not exists (select 1 from job_contacts where project_id = p_project_id and side = 'thomson' and role = 'sales_manager') then
    if v_p.source_quote_id is not null then
      select q.created_by into v_writer from projects q where q.id = v_p.source_quote_id;
    elsif v_p.quote_number is not null then
      v_writer := v_p.created_by;
    end if;
    if v_writer is not null and exists (select 1 from profiles where id = v_writer and active) then
      insert into job_contacts (project_id, side, role, profile_id, auto, sort_order, created_by)
      values (p_project_id, 'thomson', 'sales_manager', v_writer, true, 2, null);
    end if;
  end if;

  perform _fill_job_site_manager(p_project_id);
end $$;

revoke execute on function public._fill_job_contacts(uuid) from public, anon, authenticated;

-- Signed-in staff and the server: bring the job's contacts into line (the Contacts tab opening).
create or replace function public.fill_job_contacts(p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select auth.role()) is distinct from 'service_role'
     and not exists (select 1 from profiles where id = (select auth.uid()) and active) then
    raise exception 'Not allowed';
  end if;
  perform _fill_job_contacts(p_project_id);
end $$;

revoke execute on function public.fill_job_contacts(uuid) from public, anon;
grant execute on function public.fill_job_contacts(uuid) to authenticated, service_role;

-- Who each email on a job goes to, after filling: { to, cc } for quotes, variations and invoices,
-- bookings for booking emails, and people: everyone with an email who could be ticked (the job's
-- client and site contacts, the client's saved contacts for pricing roles, the client email on the job).
create or replace function public.job_email_recipients(p_project_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_server boolean := (select auth.role()) is not distinct from 'service_role';
  v_client uuid;
  v_client_email text;
  v_out jsonb;
begin
  if not v_server and not exists (select 1 from profiles where id = (select auth.uid()) and active) then
    raise exception 'Not allowed';
  end if;
  perform _fill_job_contacts(p_project_id);
  select client_id, nullif(btrim(client_email), '') into v_client, v_client_email from projects where id = p_project_id;

  with job as (
    select name, btrim(email) as email, role, side, paperwork, gets_bookings, sort_order, created_at
    from job_contacts
    where project_id = p_project_id and side in ('client', 'site') and coalesce(btrim(email), '') <> ''
  ),
  saved as (
    select coalesce(nullif(btrim(c.name), ''), btrim(c.email)) as name, btrim(c.email) as email, c.contact_type
    from client_contacts c
    where c.client_id = v_client and coalesce(btrim(c.email), '') <> '' and (v_server or (select is_pricing_role()))
      and not exists (select 1 from job j where lower(j.email) = lower(btrim(c.email)))
  ),
  people as (
    select name, email, side || ':' || role as label, 1 as grp, sort_order, created_at from job
    union all
    select name, email, 'saved:' || contact_type, 2, 0, now() from saved
    union all
    select 'Client email on the job', v_client_email, 'client_email', 3, 0, now()
    where v_client_email is not null
      and not exists (select 1 from job j where lower(j.email) = lower(v_client_email))
      and not exists (select 1 from saved s where lower(s.email) = lower(v_client_email))
  )
  select jsonb_build_object(
    'to', coalesce((select jsonb_agg(distinct email) from job where paperwork = 'to'), '[]'::jsonb),
    'cc', coalesce((select jsonb_agg(distinct email) from job where paperwork = 'cc' and lower(email) not in (select lower(email) from job where paperwork = 'to')), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(distinct email) from job where gets_bookings), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'email', email, 'label', label) order by grp, sort_order, created_at) from people), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.job_email_recipients(uuid) from public, anon;
grant execute on function public.job_email_recipients(uuid) to authenticated, service_role;

-- A booking added, moved to another person or job, or removed: the job's Thomson site manager
-- follows. Never stops the booking: a failure here is only a warning.
create or replace function public.job_contacts_follow_bookings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op in ('INSERT', 'UPDATE') and new.project_id is not null then perform _fill_job_site_manager(new.project_id); end if;
    if tg_op in ('DELETE', 'UPDATE') and old.project_id is not null and (tg_op = 'DELETE' or old.project_id is distinct from new.project_id) then
      perform _fill_job_site_manager(old.project_id);
    end if;
  exception when others then
    raise warning 'job_contacts_follow_bookings: %', sqlerrm;
  end;
  return null;
end $$;

revoke execute on function public.job_contacts_follow_bookings() from public, anon, authenticated;

drop trigger if exists schedule_assignments_job_contacts on public.schedule_assignments;
create trigger schedule_assignments_job_contacts
after insert or delete or update of staff_id, project_id on public.schedule_assignments
for each row execute function public.job_contacts_follow_bookings();
