-- Item 169: Site report double ups. When two or more people write a Site report (item 151) on the
-- same job and day, the reports are read together (netlify/functions/site-report-combine-background.js)
-- and one combined report is written, with each job and each part counted once.
--
--  * site_report_days: the combined report for one job and day (work done, parts, left to do),
--    written only by site_report_day_apply. Read by every staff login.
--  * site_report_doubles: one row per part that looks like it is on two people's reports. The
--    "drop" line is the one that stops counting, the "keep" line is the one that stays.
--      status 'once'  counted once: the drop line's stock went back where it came from and its
--                     cost came off the job (what was put back is in "undone").
--      status 'check' the office decides: the reader was not sure, counting once by itself is
--                     still switched off, or it could not be corrected (the reason is in "note").
--      status 'both'  the office said both are real.
--  * site_report_day_apply(...): server only (the combine step). All or nothing. A pair of lines
--    that already has a row, either way round, is never touched again, so a person's decision is
--    never undone by a later read. A double up named against a line that is itself not counted is
--    recorded against the line that covered it, so a third report's double up is never lost.
--  * site_report_double_settle(id, 'once' | 'both'): the office's one tap (Admin, Finance, Sales).
--    Count once puts the stock back and takes the cost off the job; Keep both after a correction
--    takes the stock again on a new Stock PO.
--  * A part already invoiced to the client is never changed. When the other person's line is the
--    same amount and not invoiced, that one is counted once instead; otherwise it says so.
--  * site_report_save now keeps, on each used line, how far it really moved the app's stock count
--    (count_took), so counting a line once puts back exactly that and no more.
--  * company_settings.site_report_doubles_from: the day this started. Earlier days are left as
--    they are (their stock and costs may have been counted or invoiced since).
--  * company_settings.site_report_doubles_auto: off to start with (CLAUDE.md: a new AI agent is
--    read only on production until proven). While off, every double up is flagged for the office
--    and nothing moves without a person. To be removed, always on, once the reader has proved itself.
-- Safe to run twice.

alter table public.company_settings add column if not exists site_report_doubles_from date;
update public.company_settings set site_report_doubles_from = public.sydney_today() where site_report_doubles_from is null;
alter table public.company_settings add column if not exists site_report_doubles_auto boolean not null default false;

create table if not exists public.site_report_days (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  report_date date not null,
  work_done text not null default '',
  left_to_do text,
  -- every part once: [{ name, quantity, source, place, material_id }]
  used jsonb not null default '[]'::jsonb,
  -- the reports it was written from, so a new or deleted report shows it is out of date
  report_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now(),
  unique (project_id, report_date)
);

create table if not exists public.site_report_doubles (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.site_report_days(id) on delete cascade,
  keep_report_id uuid not null references public.site_reports(id) on delete cascade,
  keep_line integer not null,
  drop_report_id uuid not null references public.site_reports(id) on delete cascade,
  drop_line integer not null,
  status text not null default 'check' check (status in ('check', 'once', 'both')),
  sure boolean not null default false,   -- what the reader said, after the checks here
  auto boolean not null default true,    -- still the reader's call (false once a person has settled it)
  why text,
  note text,
  -- what went back when it was counted once: { po_number, material_id, name, quantity, back, source, vehicle_id, unit_id }
  undone jsonb,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (drop_report_id, drop_line)
);
create index if not exists site_report_doubles_day_idx on public.site_report_doubles (day_id);
create index if not exists site_report_doubles_keep_idx on public.site_report_doubles (keep_report_id);
create index if not exists site_report_doubles_decided_by_idx on public.site_report_doubles (decided_by);

alter table public.site_report_days enable row level security;
alter table public.site_report_doubles enable row level security;
drop policy if exists "Staff read site report days" on public.site_report_days;
create policy "Staff read site report days" on public.site_report_days for select to authenticated using (true);
drop policy if exists "Active staff only" on public.site_report_days;
create policy "Active staff only" on public.site_report_days as restrictive for all to authenticated using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Staff read site report doubles" on public.site_report_doubles;
create policy "Staff read site report doubles" on public.site_report_doubles for select to authenticated using (true);
drop policy if exists "Active staff only" on public.site_report_doubles;
create policy "Active staff only" on public.site_report_doubles as restrictive for all to authenticated using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- site_report_save as in 20270121000000, plus two things on each line from a van or the Warehouse:
-- count_took, and the Stock item of a part that was added to Stock by this report.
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
  v_took numeric;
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
          v_have := coalesce((select qty_left from material_units where id = nullif(v_line->>'unit_id', '')::uuid), m.pack_qty, v_qty + v_left);
        else
          select coalesce(sum(quantity), 0) into v_have from material_stock_by_location
            where material_id = m.id and location_type = v_group.source and (v_group.source = 'warehouse' or vehicle_id = v_group.vehicle_id);
          if v_left is null then v_left := greatest(v_have - v_qty, 0); end if;
        end if;
        -- item 169: how far this line really moved the app's count (less than the quantity when the
        -- count was short or the person gave the real figure), so counting it once puts back only that
        v_took := greatest(least(v_have - v_left, v_qty), 0);
      else
        v_left := coalesce(v_left, 0);
        v_took := 0;
      end if;
      v_pull_lines := v_pull_lines || jsonb_build_object(
        'material_id', v_mat, 'new_name', case when v_mat is null then v_name end,
        'quantity', v_qty, 'left_after', v_left, 'unit_id', nullif(v_line->>'unit_id', ''));
      v_used := v_used || jsonb_build_object('name', v_name, 'quantity', v_qty, 'source', v_group.source, 'place', v_place,
        'material_id', v_mat, 'count_took', v_took);
    end loop;
    v_pull := po_create_stock_pull(p_project_id, null, v_group.source, v_group.vehicle_id, v_pull_lines, 'Stock used on site (site report)');
    v_pos := v_pos || (v_pull->>'po_number');
    v_needs_price := v_needs_price || coalesce(v_pull->'needs_price', '[]'::jsonb);
    -- each line of this place remembers its PO (item 169: and a part just added to Stock, its new Stock item)
    select coalesce(jsonb_agg(case when e->>'place' = v_place and e->>'source' = v_group.source and not (e ? 'po_number')
        then e || jsonb_build_object('po_number', v_pull->>'po_number', 'material_id',
          coalesce(nullif(e->>'material_id', ''), (select mm.id::text from materials mm where lower(mm.name) = lower(e->>'name') limit 1)))
        else e end), '[]'::jsonb)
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

-- The combined parts of a day: every line of every report, less the lines counted once, one line per part.
create or replace function public._site_report_day_refresh(p_day uuid)
returns void language sql security definer set search_path = public as $$
  update site_report_days d set updated_at = now(), used = coalesce((
    select jsonb_agg(jsonb_build_object('name', g.name, 'quantity', g.quantity, 'source', g.source, 'place', g.place, 'material_id', g.material_id) order by g.name)
    from (
      select min(l.e->>'name') as name, sum((l.e->>'quantity')::numeric) as quantity,
        case when bool_and(l.e->>'source' = 'bought') then 'bought' else 'stock' end as source,
        string_agg(distinct l.e->>'place', ', ') as place, min(nullif(l.e->>'material_id', '')) as material_id
      from site_reports r
      cross join lateral jsonb_array_elements(r.used) with ordinality as l(e, n)
      where r.project_id = d.project_id and r.report_date = d.report_date
        and not exists (select 1 from site_report_doubles x
          where x.drop_report_id = r.id and x.drop_line = l.n - 1 and x.status = 'once')
      group by coalesce(nullif(l.e->>'material_id', ''), lower(l.e->>'name'))
    ) g), '[]'::jsonb)
  where d.id = p_day;
$$;
revoke execute on function public._site_report_day_refresh(uuid) from public, anon, authenticated;

-- The Stock PO line a report's used line made (null for a bought line, or when it is no longer there).
create or replace function public._site_report_po_line(p_report uuid, p_line integer)
returns uuid language sql stable security definer set search_path = public as $$
  select l.id
  from site_reports r
  join purchase_orders p on p.project_id = r.project_id and p.po_number = r.used -> p_line ->> 'po_number' and p.stock_source is not null
  join purchase_order_line_items l on l.po_id = p.id
  where r.id = p_report
    and l.received and l.destination_type = 'job' and l.quantity = (r.used -> p_line ->> 'quantity')::numeric
    and (l.material_id = nullif(r.used -> p_line ->> 'material_id', '')::uuid
      or (nullif(r.used -> p_line ->> 'material_id', '') is null and lower(l.description) = lower(r.used -> p_line ->> 'name')))
  order by l.created_at limit 1;
$$;
revoke execute on function public._site_report_po_line(uuid, integer) from public, anon, authenticated;

-- The line that is still counted behind a line: a line already counted once points at the one that
-- covered it, and so on. Null when it leads nowhere (a ring, or more than five steps).
create or replace function public._site_report_counted_line(p_report uuid, p_line integer, out o_report uuid, out o_line integer)
language plpgsql stable security definer set search_path = public as $$
declare
  v_r uuid;
  v_l integer;
begin
  o_report := p_report; o_line := p_line;
  for i in 1..6 loop
    select x.keep_report_id, x.keep_line into v_r, v_l from site_report_doubles x
      where x.drop_report_id = o_report and x.drop_line = o_line and x.status = 'once';
    if not found then return; end if;
    o_report := v_r; o_line := v_l;
  end loop;
  o_report := null; o_line := null;
end;
$$;
revoke execute on function public._site_report_counted_line(uuid, integer) from public, anon, authenticated;

-- Count a doubled line once: its stock goes back where it came from (as far as it moved the count),
-- its cost comes off the job and its line comes off the Stock PO. A "Bought for this job" line cost
-- nothing, so nothing moves. Raises, in plain words, when it cannot be done.
create or replace function public._site_report_uncount(p_double uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d site_report_doubles;
  r site_reports;
  v_line jsonb;
  v_other_line jsonb;
  v_li uuid;
  v_other uuid;
  li purchase_order_line_items;
  po purchase_orders;
  m materials;
  u material_units;
  v_unit uuid;
  v_back numeric;
  v_text text;
  v_who text;
begin
  select * into d from site_report_doubles where id = p_double for update;
  if not found then raise exception 'That double up is no longer there.'; end if;
  select * into r from site_reports where id = d.drop_report_id;
  v_line := r.used -> d.drop_line;
  update site_report_doubles set undone = null where id = d.id;
  if v_line is null or v_line->>'source' = 'bought' or nullif(v_line->>'po_number', '') is null then return; end if;

  v_li := _site_report_po_line(d.drop_report_id, d.drop_line);
  if v_li is null then
    raise exception 'The Stock PO line for % has been changed by hand since the report, so it cannot be corrected here. Fix that PO, then tap Keep both.', v_line->>'name';
  end if;
  if exists (select 1 from invoice_line_items il join job_material_usage jm on jm.id = il.job_material_usage_id where jm.po_line_item_id = v_li) then
    -- already invoiced: count the other person's line once in its place, when it is the same amount and not invoiced
    select k.used -> d.keep_line into v_other_line from site_reports k where k.id = d.keep_report_id;
    v_other := _site_report_po_line(d.keep_report_id, d.keep_line);
    if v_other is null or (v_other_line->>'quantity')::numeric <> (v_line->>'quantity')::numeric
        or exists (select 1 from invoice_line_items il join job_material_usage jm on jm.id = il.job_material_usage_id where jm.po_line_item_id = v_other)
        or exists (select 1 from site_report_doubles x where x.drop_report_id = d.keep_report_id and x.drop_line = d.keep_line) then
      raise exception '% has already been invoiced to the client, so it stays as it is. If it was only used once, take it off the invoice first.', v_line->>'name';
    end if;
    update site_report_doubles set keep_report_id = d.drop_report_id, keep_line = d.drop_line, drop_report_id = d.keep_report_id, drop_line = d.keep_line
      where id = d.id returning * into d;
    select * into r from site_reports where id = d.drop_report_id;
    v_line := v_other_line;
    v_li := v_other;
  end if;

  select * into li from purchase_order_line_items where id = v_li for update;
  select * into po from purchase_orders where id = li.po_id for update;
  perform set_config('teops.po_step', 'on', true);
  perform _po_line_take_back(li.id, li.quantity);   -- the job cost
  -- the count goes back by what this line took off it (a report from before count_took: the quantity)
  v_back := coalesce((v_line->>'count_took')::numeric, li.quantity);
  v_unit := li.material_unit_id;
  if v_back > 0 then
    if _is_drum_item(li.material_id) then
      select * into m from materials where id = li.material_id;
      select * into u from material_units where id = li.material_unit_id;
      if found then
        update material_units set qty_left = round(qty_left + v_back, 2), updated_at = now() where id = u.id;
        perform _stock_adjust(li.material_id, u.location_type, u.vehicle_id, v_back);
      else
        insert into material_units (material_id, location_type, vehicle_id, qty_left, pack_qty, label, created_by)
        values (m.id, po.stock_source, po.stock_source_vehicle_id, round(v_back, 2), m.pack_qty, 'Back from ' || _po_job_ref(r.project_id), auth.uid())
        returning id into v_unit;
        perform _stock_adjust(li.material_id, po.stock_source, po.stock_source_vehicle_id, v_back);
      end if;
    else
      perform _stock_adjust(li.material_id, po.stock_source, po.stock_source_vehicle_id, v_back);
    end if;
  end if;
  delete from purchase_order_line_items where id = li.id;

  update site_report_doubles set undone = jsonb_build_object('po_number', po.po_number, 'material_id', li.material_id,
      'name', li.description, 'quantity', li.quantity, 'back', v_back, 'source', po.stock_source, 'vehicle_id', po.stock_source_vehicle_id, 'unit_id', v_unit)
    where id = d.id;

  select coalesce(p.full_name, 'a crewmate') into v_who from site_reports k left join profiles p on p.id = k.staff_id where k.id = d.keep_report_id;
  v_text := format('%s x%s counted once (also on the site report of %s): %s back to %s, off the job''s costs', li.description, _po_qty(li.quantity),
    v_who, _po_qty(v_back), _po_place_label(po.stock_source, null, po.stock_source_vehicle_id));
  perform _po_log('purchase_order', po.id, 'site_report_double', v_text);
  perform _po_log('project', r.project_id, 'site_report_double', format('PO %s: %s', po.po_number, v_text));
end;
$$;
revoke execute on function public._site_report_uncount(uuid) from public, anon, authenticated;

-- Count it again after a correction (the office said both are real): the stock is taken again on
-- a new Stock PO, costed to the job, the count back to where it was, and the report line points at that PO.
create or replace function public._site_report_recount(p_double uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d site_report_doubles;
  r site_reports;
  u material_units;
  v_qty numeric;
  v_back numeric;
  v_have numeric;
  v_took numeric;
  v_pull jsonb;
begin
  select * into d from site_report_doubles where id = p_double for update;
  if not found or d.undone is null then return; end if;
  select * into r from site_reports where id = d.drop_report_id;
  v_qty := (d.undone->>'quantity')::numeric;
  v_back := coalesce((d.undone->>'back')::numeric, v_qty);
  if _is_drum_item((d.undone->>'material_id')::uuid) then
    select * into u from material_units where id = nullif(d.undone->>'unit_id', '')::uuid;
    if not found or u.qty_left < v_back - 0.005 then
      raise exception 'The drum % came off has been used or moved since. Take it on the job from My Day instead, then tap Keep both again.', d.undone->>'name';
    end if;
    v_took := least(v_back, u.qty_left);
    v_pull := po_create_stock_pull(r.project_id, null, u.location_type, u.vehicle_id,
      jsonb_build_array(jsonb_build_object('material_id', d.undone->>'material_id', 'quantity', v_qty, 'left_after', greatest(u.qty_left - v_back, 0), 'unit_id', u.id)),
      'Stock used on site (site report, counted again)');
  else
    select coalesce(sum(quantity), 0) into v_have from material_stock_by_location
      where material_id = (d.undone->>'material_id')::uuid and location_type = d.undone->>'source'
        and (d.undone->>'source' = 'warehouse' or vehicle_id = nullif(d.undone->>'vehicle_id', '')::uuid);
    v_took := least(v_back, v_have);
    v_pull := po_create_stock_pull(r.project_id, null, d.undone->>'source', nullif(d.undone->>'vehicle_id', '')::uuid,
      jsonb_build_array(jsonb_build_object('material_id', d.undone->>'material_id', 'quantity', v_qty, 'left_after', greatest(v_have - v_back, 0))),
      'Stock used on site (site report, counted again)');
  end if;
  -- the line points at its new PO, and remembers how far this pull moved the count
  update site_reports set used = jsonb_set(jsonb_set(used, array[d.drop_line::text, 'po_number'], to_jsonb(v_pull->>'po_number')),
      array[d.drop_line::text, 'count_took'], to_jsonb(v_took)) where id = r.id;
  update site_report_doubles set undone = null where id = d.id;
end;
$$;
revoke execute on function public._site_report_recount(uuid) from public, anon, authenticated;

-- The combine step. p_doubles: [{ keep_report, keep_line, drop_report, drop_line, sure, why }].
create or replace function public.site_report_day_apply(p_project_id uuid, p_report_date date, p_report_ids uuid[], p_work_done text, p_left_to_do text[], p_doubles jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
  v_day uuid;
  v_old uuid[];
  v_auto boolean;
  v_x jsonb;
  v_keep site_reports;
  v_drop site_reports;
  v_kl jsonb;
  v_dl jsonb;
  v_kn integer;
  v_dn integer;
  v_sure boolean;
  v_turned boolean;
  v_swap site_reports;
  v_rid uuid;
  v_rl integer;
  v_id uuid;
  v_once integer := 0;
  v_check integer := 0;
  v_new_check integer := 0;
  v_job text;
  rec record;
begin
  if auth.uid() is not null then raise exception 'Not allowed.'; end if;   -- the server only
  -- days from before this started are left as they are
  if p_report_date < coalesce((select site_report_doubles_from from company_settings where id = 1), sydney_today()) then
    return jsonb_build_object('combined', false, 'before', true);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text || ':' || p_report_date::text, 169));
  select coalesce(array_agg(id order by id), '{}') into v_ids from site_reports where project_id = p_project_id and report_date = p_report_date;
  if cardinality(v_ids) < 2 then
    -- one report (or none) is its own report: no combined one
    delete from site_report_days where project_id = p_project_id and report_date = p_report_date;
    return jsonb_build_object('combined', false);
  end if;
  if v_ids <> (select coalesce(array_agg(x order by x), '{}') from unnest(p_report_ids) x) then
    return jsonb_build_object('combined', false, 'stale', true);   -- a report landed while this was being read
  end if;
  select id, report_ids into v_day, v_old from site_report_days where project_id = p_project_id and report_date = p_report_date;
  if v_day is not null and (select coalesce(array_agg(x order by x), '{}') from unnest(v_old) x) = v_ids then
    return jsonb_build_object('combined', false, 'again', true);
  end if;
  select site_report_doubles_auto into v_auto from company_settings where id = 1;

  insert into site_report_days (project_id, report_date, work_done, left_to_do, report_ids)
  values (p_project_id, p_report_date, coalesce(trim(p_work_done), ''), nullif(array_to_string(p_left_to_do, E'\n'), ''), v_ids)
  on conflict (project_id, report_date) do update
    set work_done = excluded.work_done, left_to_do = excluded.left_to_do, report_ids = excluded.report_ids, updated_at = now()
  returning id into v_day;

  for v_x in select * from jsonb_array_elements(case when jsonb_typeof(p_doubles) = 'array' then p_doubles else '[]'::jsonb end) loop
    v_kn := (v_x->>'keep_line')::integer;
    v_dn := (v_x->>'drop_line')::integer;
    select * into v_keep from site_reports where id = (v_x->>'keep_report')::uuid and id = any(v_ids);
    if not found then continue; end if;
    select * into v_drop from site_reports where id = (v_x->>'drop_report')::uuid and id = any(v_ids);
    if not found then continue; end if;
    -- the same pair again, whichever way round it comes back: what was decided stands
    if exists (select 1 from site_report_doubles x where (x.drop_report_id = v_drop.id and x.drop_line = v_dn and x.keep_report_id = v_keep.id and x.keep_line = v_kn)
        or (x.drop_report_id = v_keep.id and x.drop_line = v_kn and x.keep_report_id = v_drop.id and x.keep_line = v_dn)) then continue; end if;
    -- the line that stays must itself be counted: one already counted once stands for the line that covered it
    select o_report, o_line into v_rid, v_rl from _site_report_counted_line(v_keep.id, v_kn);
    if v_rid is null or (v_rid = v_drop.id and v_rl = v_dn) then continue; end if;
    if v_rid <> v_keep.id or v_rl <> v_kn then
      select * into v_keep from site_reports where id = v_rid;
      v_kn := v_rl;
    end if;
    v_turned := false;
    if exists (select 1 from site_report_doubles x where x.drop_report_id = v_drop.id and x.drop_line = v_dn) then
      -- the line to drop already has a row against someone else. When it is still counted, put this
      -- pair the other way round for the office to look at; a line not counted cannot be dropped again.
      if exists (select 1 from site_report_doubles x where x.drop_report_id = v_drop.id and x.drop_line = v_dn and x.status = 'once')
          or exists (select 1 from site_report_doubles x where x.drop_report_id = v_keep.id and x.drop_line = v_kn) then continue; end if;
      v_swap := v_keep; v_keep := v_drop; v_drop := v_swap;
      v_rl := v_kn; v_kn := v_dn; v_dn := v_rl;
      v_turned := true;
    end if;
    if exists (select 1 from site_report_doubles x where (x.drop_report_id = v_drop.id and x.drop_line = v_dn and x.keep_report_id = v_keep.id and x.keep_line = v_kn)
        or (x.drop_report_id = v_keep.id and x.drop_line = v_kn and x.keep_report_id = v_drop.id and x.keep_line = v_dn)) then continue; end if;
    v_kl := v_keep.used -> v_kn;
    v_dl := v_drop.used -> v_dn;
    -- a double up is the same part on two different people's reports
    if v_kl is null or v_dl is null or v_keep.staff_id = v_drop.staff_id then continue; end if;

    -- sure only when the reader was, it is plainly the same Stock item, and the line that stays covers it
    v_sure := coalesce((v_x->>'sure')::boolean, false) and not v_turned
      and nullif(v_kl->>'material_id', '') is not distinct from nullif(v_dl->>'material_id', '')
      and (nullif(v_kl->>'material_id', '') is not null or lower(v_kl->>'name') = lower(v_dl->>'name'))
      and (v_dl->>'quantity')::numeric <= (v_kl->>'quantity')::numeric;

    insert into site_report_doubles (day_id, keep_report_id, keep_line, drop_report_id, drop_line, status, sure, why)
    values (v_day, v_keep.id, v_kn, v_drop.id, v_dn, 'check', v_sure, left(nullif(trim(coalesce(v_x->>'why', '')), ''), 300))
    returning id into v_id;
    if v_sure and v_auto then
      begin
        perform _site_report_uncount(v_id);
        update site_report_doubles set status = 'once', decided_at = now() where id = v_id;
        v_once := v_once + 1;
      exception when others then
        -- could not be corrected by itself: the office sees it, with the reason when it is one written for people
        update site_report_doubles set note = case when sqlstate = 'P0001' then left(sqlerrm, 300) else 'It could not be corrected by itself.' end where id = v_id;
        v_new_check := v_new_check + 1;
      end;
    else
      v_new_check := v_new_check + 1;
    end if;
  end loop;

  perform _site_report_day_refresh(v_day);
  select count(*) into v_check from site_report_doubles where day_id = v_day and status = 'check';

  if v_new_check > 0 then
    v_job := _po_job_ref(p_project_id);
    for rec in select id from profiles where active and role in ('admin', 'finance', 'sales') loop
      perform create_notification(rec.id, 'site_report_double', format('%s: check a possible double up', v_job),
        format('Two site reports for %s may list the same part twice. Open the job''s Site reports to count it once or keep both.', to_char(p_report_date, 'DD Mon')),
        '/project.html?id=' || p_project_id::text, null, 'site_report_double:' || v_day::text || ':' || cardinality(v_ids)::text);
    end loop;
  end if;
  return jsonb_build_object('combined', true, 'day_id', v_day, 'once', v_once, 'check', v_check);
end;
$$;
revoke execute on function public.site_report_day_apply(uuid, date, uuid[], text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.site_report_day_apply(uuid, date, uuid[], text, text[], jsonb) to service_role;

-- The office's one tap on a double up: 'once' or 'both'.
create or replace function public.site_report_double_settle(p_double_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d site_report_doubles;
  v_project uuid;
  v_date date;
  v_name text;
  v_rid uuid;
  v_rl integer;
begin
  if auth.uid() is null or not is_pricing_role() then raise exception 'Only the office can settle a double up.'; end if;
  if p_action not in ('once', 'both') then raise exception 'Pick Count once or Keep both.'; end if;
  -- the day's lock first (the same one the combine step takes), then the row
  select y.project_id, y.report_date into v_project, v_date from site_report_doubles x join site_report_days y on y.id = x.day_id where x.id = p_double_id;
  if not found then raise exception 'That double up is no longer there. Refresh the page.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_project::text || ':' || v_date::text, 169));
  select * into d from site_report_doubles where id = p_double_id for update;
  if not found then raise exception 'That double up is no longer there. Refresh the page.'; end if;
  select r.used -> d.drop_line ->> 'name' into v_name from site_reports r where r.id = d.drop_report_id;

  if p_action = 'once' and d.status <> 'once' then
    -- the line that stays must itself be counted, or neither would be: follow it to the one that is
    select o_report, o_line into v_rid, v_rl from _site_report_counted_line(d.keep_report_id, d.keep_line);
    if v_rid is null or (v_rid = d.drop_report_id and v_rl = d.drop_line) then
      raise exception 'The same % on the other report is already not counted, so this one stays. Tap Keep both.', coalesce(v_name, 'part');
    end if;
    if v_rid <> d.keep_report_id or v_rl <> d.keep_line then
      update site_report_doubles set keep_report_id = v_rid, keep_line = v_rl where id = d.id;
    end if;
    perform _site_report_uncount(d.id);
  elsif p_action = 'both' and d.status = 'once' then
    perform _site_report_recount(d.id);
  end if;
  if d.status is distinct from p_action then
    perform _po_log('project', v_project, 'site_report_double', format('Site report double up, %s: %s', coalesce(v_name, 'a part'),
      case when p_action = 'once' then 'counted once' else 'both kept' end));
  end if;
  update site_report_doubles set status = p_action, auto = false, note = null, decided_by = auth.uid(), decided_at = now() where id = d.id;
  perform _site_report_day_refresh(d.day_id);
  return jsonb_build_object('id', d.id, 'status', p_action);
end;
$$;
revoke execute on function public.site_report_double_settle(uuid, text) from public, anon;
grant execute on function public.site_report_double_settle(uuid, text) to authenticated;

-- A report deleted (Admin only). Before: a report whose line is the one that stayed counted for a
-- double up cannot go while the other line is not counted (that part would be on no report's costs).
-- After: with one report left the day's combined report goes; with two or more it is left out of
-- date (its report list no longer matches), so it is read again when the job is next opened.
create or replace function public.site_reports_before_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- the whole job is being deleted: everything goes with it
  if not exists (select 1 from projects where id = old.project_id) then return old; end if;
  if exists (select 1 from site_report_doubles where keep_report_id = old.id and status = 'once') then
    raise exception 'A part on another report was counted once against this report. On the job''s Site reports, tap Wrong? Keep both on it first, then delete this report.';
  end if;
  return old;
end;
$$;
revoke execute on function public.site_reports_before_delete() from public, anon, authenticated;
drop trigger if exists trg_site_reports_before_delete on public.site_reports;
create trigger trg_site_reports_before_delete before delete on public.site_reports
  for each row execute function public.site_reports_before_delete();

create or replace function public.site_reports_after_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from site_reports where project_id = old.project_id and report_date = old.report_date) < 2 then
    delete from site_report_days where project_id = old.project_id and report_date = old.report_date;
  else
    perform _site_report_day_refresh(id) from site_report_days where project_id = old.project_id and report_date = old.report_date;
  end if;
  return null;
end;
$$;
revoke execute on function public.site_reports_after_delete() from public, anon, authenticated;
drop trigger if exists trg_site_reports_after_delete on public.site_reports;
create trigger trg_site_reports_after_delete after delete on public.site_reports
  for each row execute function public.site_reports_after_delete();
