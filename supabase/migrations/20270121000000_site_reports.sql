-- Item 151: the Site report (what I did, what I used, what is left to do), asked at clock-out.
--
--  * site_reports: one row per person per visit day on a job. Read by every staff login, written
--    only through site_report_save (no insert or update policy); Admin can delete one.
--  * site_report_save(job, day, work done, left to do, used lines, save id): one step, all or nothing.
--    Used lines from a van or the Warehouse become closed Stock POs through po_create_stock_pull
--    (unchanged), one per place, costed to the job. A part the app has no count for is never
--    refused: when the person gave no "left after", it is the app's count less what was taken,
--    never under 0. A typed name that is already a Stock item is used as that item (never as a new
--    part with a count of 0). p_client_id is made by the page once per report: a save sent twice (a
--    lost reply on bad reception) returns the first save and takes no stock again. Lines "Bought for this job" cost nothing here (the supplier's bill carries the
--    price): they are kept on the report and Admin and Finance are told a bill is coming, unless a
--    supplier PO was already raised on the job that day. Left to do becomes on-site tasks.
--  * site_reports_owing(): the do and charge jobs the caller has on-site time on, in the last 14
--    days, with no report from anyone for that day (the red bar on My Day).
--  * company_settings.site_reports_from: the day reports started, so time worked before the
--    feature existed is never chased. Set to the day this migration runs.
-- Safe to run twice.

alter table public.company_settings add column if not exists site_reports_from date;
update public.company_settings set site_reports_from = public.sydney_today() where site_reports_from is null;

create table if not exists public.site_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  staff_id uuid not null references public.profiles(id),
  report_date date not null,
  work_done text not null,
  left_to_do text,
  -- what was used, as saved: [{ name, quantity, unit, source, place, po_number, material_id }]
  used jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.site_reports add column if not exists client_id uuid;
create unique index if not exists site_reports_client_id_key on public.site_reports (client_id);
create index if not exists site_reports_project_date_idx on public.site_reports (project_id, report_date);
create index if not exists site_reports_staff_id_idx on public.site_reports (staff_id);

alter table public.site_reports enable row level security;
drop policy if exists "Staff read site reports" on public.site_reports;
create policy "Staff read site reports" on public.site_reports for select to authenticated using (true);
drop policy if exists "Admin deletes site reports" on public.site_reports;
create policy "Admin deletes site reports" on public.site_reports for delete to authenticated using ((select public.is_admin()));

create or replace function public.site_report_save(p_project_id uuid, p_report_date date, p_work_done text, p_left_to_do text[], p_lines jsonb, p_client_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_today date := sydney_today();
  v_day date := coalesce(p_report_date, sydney_today());
  v_work text := nullif(trim(coalesce(p_work_done, '')), '');
  v_lines jsonb := coalesce(p_lines, '[]'::jsonb);
  v_line jsonb;
  v_group record;
  v_pull_lines jsonb;
  v_pull jsonb;
  v_used jsonb := '[]'::jsonb;
  v_needs_price jsonb := '[]'::jsonb;
  v_pos text[] := '{}';
  v_bought text[] := '{}';
  v_tasks integer := 0;
  v_task text;
  v_qty numeric;
  v_have numeric;
  v_left numeric;
  v_name text;
  v_place text;
  v_job text;
  v_who text;
  v_id uuid;
  v_mat uuid;
  m materials;
  r record;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and active) then raise exception 'Log in first.'; end if;
  -- the same save sent twice: answer with the first one, take nothing again
  if p_client_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_client_id::text, 151));
    select sr.id, sr.used into v_id, v_used from site_reports sr where sr.client_id = p_client_id and sr.staff_id = auth.uid();
    if v_id is not null then
      return jsonb_build_object('id', v_id, 'again', true, 'needs_price', '[]'::jsonb, 'tasks', 0,
        'po_numbers', coalesce((select jsonb_agg(distinct e->>'po_number') from jsonb_array_elements(v_used) e where e ? 'po_number'), '[]'::jsonb));
    end if;
    v_used := '[]'::jsonb;
  end if;
  if not exists (select 1 from projects where id = p_project_id and job_number is not null) then raise exception 'Job not found.'; end if;
  if v_work is null then raise exception 'Say what was done on site.'; end if;
  if v_day > v_today or v_day < v_today - 14 then raise exception 'A site report is for today or the last two weeks.'; end if;
  if jsonb_typeof(v_lines) <> 'array' then raise exception 'The list of what was used did not come through. Try again.'; end if;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    if coalesce(v_line->>'source', '') not in ('vehicle', 'warehouse', 'bought') then raise exception 'Say where each part came from.'; end if;
    v_qty := nullif(v_line->>'quantity', '')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Enter how many of each part were used.'; end if;
    if nullif(v_line->>'material_id', '') is null and nullif(trim(coalesce(v_line->>'new_name', '')), '') is null then
      raise exception 'Give each part a name.';
    end if;
  end loop;

  -- From a van or the Warehouse: one closed Stock PO per place, costed to the job.
  for v_group in
    select l->>'source' as source, nullif(l->>'vehicle_id', '')::uuid as vehicle_id, jsonb_agg(l) as lines
    from jsonb_array_elements(v_lines) l where l->>'source' in ('vehicle', 'warehouse')
    group by 1, 2
  loop
    v_pull_lines := '[]'::jsonb;
    v_place := _po_place_label(v_group.source, null, v_group.vehicle_id);
    for v_line in select * from jsonb_array_elements(v_group.lines) loop
      v_qty := (v_line->>'quantity')::numeric;
      v_left := nullif(v_line->>'left_after', '')::numeric;
      v_name := nullif(trim(coalesce(v_line->>'new_name', '')), '');
      v_mat := nullif(v_line->>'material_id', '')::uuid;
      if v_mat is not null then
        select * into m from materials where id = v_mat;
        if not found then raise exception 'One of the parts is no longer in Stock. Pick it again.'; end if;
      else
        -- a typed name that is already a Stock item is that item, never a new part counted as 0
        select * into m from materials where lower(name) = lower(v_name) limit 1;
        if found then v_mat := m.id; end if;
      end if;
      if v_mat is not null then
        v_name := m.name;
        if _is_drum_item(m.id) then
          if v_left is null or nullif(v_line->>'material_id', '') is null then
            raise exception '% is cable off a drum: pick it from the list and say which drum.', m.name;
          end if;
        elsif v_left is null then
          select coalesce(sum(quantity), 0) into v_have from material_stock_by_location
            where material_id = m.id and location_type = v_group.source and (v_group.source = 'warehouse' or vehicle_id = v_group.vehicle_id);
          v_left := greatest(v_have - v_qty, 0);
        end if;
      else
        v_left := coalesce(v_left, 0);
      end if;
      v_pull_lines := v_pull_lines || jsonb_build_object(
        'material_id', v_mat, 'new_name', case when v_mat is null then v_name end,
        'quantity', v_qty, 'left_after', v_left, 'unit_id', nullif(v_line->>'unit_id', ''));
      v_used := v_used || jsonb_build_object('name', v_name, 'quantity', v_qty, 'source', v_group.source, 'place', v_place,
        'material_id', v_mat);
    end loop;
    v_pull := po_create_stock_pull(p_project_id, null, v_group.source, v_group.vehicle_id, v_pull_lines, 'Stock used on site (site report)');
    v_pos := v_pos || (v_pull->>'po_number');
    v_needs_price := v_needs_price || coalesce(v_pull->'needs_price', '[]'::jsonb);
    -- each line of this place remembers its PO
    select coalesce(jsonb_agg(case when e->>'place' = v_place and e->>'source' = v_group.source and not (e ? 'po_number')
        then e || jsonb_build_object('po_number', v_pull->>'po_number') else e end), '[]'::jsonb)
      into v_used from jsonb_array_elements(v_used) e;
  end loop;

  -- Bought for this job: on the report, no cost here (the supplier's bill carries the price).
  for v_line in select * from jsonb_array_elements(v_lines) l where l->>'source' = 'bought' loop
    v_name := nullif(trim(coalesce(v_line->>'new_name', '')), '');
    if nullif(v_line->>'material_id', '') is not null then
      select name into v_name from materials where id = (v_line->>'material_id')::uuid;
      if v_name is null then raise exception 'One of the parts is no longer in Stock. Pick it again.'; end if;
    end if;
    v_qty := (v_line->>'quantity')::numeric;
    v_used := v_used || jsonb_build_object('name', v_name, 'quantity', v_qty, 'source', 'bought', 'place', 'Bought for this job',
      'material_id', nullif(v_line->>'material_id', ''));
    v_bought := v_bought || format('%s x %s', _po_qty(v_qty), v_name);
  end loop;

  insert into site_reports (project_id, staff_id, report_date, work_done, left_to_do, used, client_id)
  values (p_project_id, auth.uid(), v_day, v_work, nullif(array_to_string(p_left_to_do, E'\n'), ''), v_used, p_client_id)
  returning id into v_id;

  foreach v_task in array coalesce(p_left_to_do, '{}'::text[]) loop
    v_task := nullif(trim(coalesce(v_task, '')), '');
    if v_task is not null then
      insert into job_tasks (project_id, description, task_type, created_by, notes)
      values (p_project_id, left(v_task, 300), 'onsite', auth.uid(), format('From the site report of %s', to_char(v_day, 'DD Mon')));
      v_tasks := v_tasks + 1;
    end if;
  end loop;

  v_job := _po_job_ref(p_project_id);
  select coalesce(full_name, 'Someone') into v_who from profiles where id = auth.uid();
  perform _po_log('project', p_project_id, 'site_report', format('Site report for %s by %s%s', to_char(v_day, 'DD Mon'), v_who,
    case when cardinality(v_pos) > 0 then ' (Stock PO ' || array_to_string(v_pos, ', ') || ')' else '' end));

  if cardinality(v_bought) > 0 and not exists (
      select 1 from purchase_orders where project_id = p_project_id and stock_source is null
        and (created_at at time zone 'Australia/Sydney')::date = v_day) then
    for r in select id from profiles where active and role in ('admin', 'finance') and id <> auth.uid() loop
      perform create_notification(r.id, 'site_report_bought', format('%s: gear bought, bill to come', v_job),
        format('%s bought for the job: %s. There is no PO on the job for that day.', v_who, array_to_string(v_bought, ', ')),
        '/project.html?id=' || p_project_id::text, auth.uid(), 'site_report_bought:' || v_id::text);
    end loop;
  end if;

  return jsonb_build_object('id', v_id, 'po_numbers', to_jsonb(v_pos), 'needs_price', v_needs_price, 'tasks', v_tasks);
end;
$$;
revoke execute on function public.site_report_save(uuid, date, text, text[], jsonb, uuid) from public, anon;
grant execute on function public.site_report_save(uuid, date, text, text[], jsonb, uuid) to authenticated;

create or replace function public.site_reports_owing()
returns table (project_id uuid, job_number integer, name text, report_date date)
language sql stable security definer set search_path = public as $$
  select distinct p.id, p.job_number::integer, p.name, (te.clock_in at time zone 'Australia/Sydney')::date
  from time_entries te
  join projects p on p.id = te.project_id
  where auth.uid() is not null
    and te.staff_id = auth.uid()
    and te.clock_out is not null
    and te.activity = 'onsite'
    and p.job_number is not null
    and p.proposal_template = 'direct_job'
    and (te.clock_in at time zone 'Australia/Sydney')::date >= greatest(
      sydney_today() - 14, coalesce((select site_reports_from from company_settings where id = 1), sydney_today()))
    and not exists (select 1 from site_reports r
      where r.project_id = p.id and r.report_date = (te.clock_in at time zone 'Australia/Sydney')::date)
  order by 4, 2;
$$;
revoke execute on function public.site_reports_owing() from public, anon;
grant execute on function public.site_reports_owing() to authenticated;
