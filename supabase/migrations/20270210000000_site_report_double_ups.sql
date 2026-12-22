-- Item 169: Site report double ups. When two or more people write a Site report (item 151) on the
-- same job and day, the reports are read together (netlify/functions/site-report-read.js, action
-- "combine") and one combined report is written, with each job and each part counted once.
--
--  * site_report_days: the combined report for one job and day (work done, parts, left to do),
--    written only by site_report_day_apply. Read by every staff login.
--  * site_report_doubles: one row per part that looks like it is on two people's reports. The
--    "drop" line is the one that stops counting, the "keep" line is the one that stays.
--      status 'once'  counted once: the drop line's stock went back where it came from and its
--                     cost came off the job (what was put back is in "undone").
--      status 'check' the reader was not sure, or it could not be corrected by itself (the part
--                     is already on an invoice): the office decides.
--      status 'both'  the office said both are real.
--  * site_report_day_apply(...): server only (the combine step). All or nothing. It never touches
--    a double up that already has a row, so a person's decision is never undone by a later read.
--  * site_report_double_settle(id, 'once' | 'both'): the office's one tap (Admin, Finance, Sales).
--    Count once puts the stock back and takes the cost off the job; Keep both after a correction
--    takes the stock again on a new Stock PO.
--  * A part already invoiced to the client is never changed here: the row stays 'check' with the
--    reason, and Count once says the same in plain words.
-- Safe to run twice.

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
  auto boolean not null default true,
  why text,
  note text,
  -- what went back when it was counted once: { po_number, material_id, name, quantity, source, vehicle_id, unit_id }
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

-- The combined parts of a day: every line of every report, less the lines counted once.
create or replace function public._site_report_day_refresh(p_day uuid)
returns void language sql security definer set search_path = public as $$
  update site_report_days d set updated_at = now(), used = coalesce((
    select jsonb_agg(jsonb_build_object('name', g.name, 'quantity', g.quantity, 'source', g.source, 'place', g.place, 'material_id', g.material_id) order by g.name)
    from (
      select min(l.e->>'name') as name, sum((l.e->>'quantity')::numeric) as quantity, l.e->>'source' as source,
        l.e->>'place' as place, nullif(l.e->>'material_id', '') as material_id
      from site_reports r
      cross join lateral jsonb_array_elements(r.used) with ordinality as l(e, n)
      where r.project_id = d.project_id and r.report_date = d.report_date
        and not exists (select 1 from site_report_doubles x
          where x.drop_report_id = r.id and x.drop_line = l.n - 1 and x.status = 'once')
      group by coalesce(nullif(l.e->>'material_id', ''), lower(l.e->>'name')), l.e->>'source', l.e->>'place', nullif(l.e->>'material_id', '')
    ) g), '[]'::jsonb)
  where d.id = p_day;
$$;
revoke execute on function public._site_report_day_refresh(uuid) from public, anon, authenticated;

-- Count a doubled line once: its stock goes back where it came from, its cost comes off the job
-- and its line comes off the Stock PO. A "Bought for this job" line cost nothing, so nothing moves.
-- Raises (in plain words) when the part is already on an invoice.
create or replace function public._site_report_uncount(p_double uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d site_report_doubles;
  r site_reports;
  v_line jsonb;
  li purchase_order_line_items;
  po purchase_orders;
  m materials;
  u material_units;
  v_unit uuid;
  v_text text;
  v_other text;
begin
  select * into d from site_report_doubles where id = p_double for update;
  if not found then raise exception 'That double up is no longer there.'; end if;
  select * into r from site_reports where id = d.drop_report_id;
  v_line := r.used -> d.drop_line;
  update site_report_doubles set undone = null where id = d.id;
  if v_line is null or v_line->>'source' = 'bought' or nullif(v_line->>'po_number', '') is null then return; end if;

  select l.* into li from purchase_order_line_items l join purchase_orders p on p.id = l.po_id
    where p.project_id = r.project_id and p.po_number = v_line->>'po_number' and p.stock_source is not null
      and l.received and l.destination_type = 'job' and l.quantity = (v_line->>'quantity')::numeric
      and (l.material_id = nullif(v_line->>'material_id', '')::uuid
        or (nullif(v_line->>'material_id', '') is null and lower(l.description) = lower(v_line->>'name')))
    order by l.created_at limit 1
    for update of l;
  if not found then return; end if;   -- already taken off the PO by hand: nothing left to put back
  select * into po from purchase_orders where id = li.po_id for update;
  perform set_config('teops.po_step', 'on', true);

  perform _po_line_take_back(li.id, li.quantity);   -- the job cost; refuses a part already invoiced
  v_unit := li.material_unit_id;
  if _is_drum_item(li.material_id) then
    select * into m from materials where id = li.material_id;
    select * into u from material_units where id = li.material_unit_id;
    if found then
      update material_units set qty_left = round(qty_left + li.quantity, 2), updated_at = now() where id = u.id;
      perform _stock_adjust(li.material_id, u.location_type, u.vehicle_id, li.quantity);
    else
      insert into material_units (material_id, location_type, vehicle_id, qty_left, pack_qty, label, created_by)
      values (m.id, po.stock_source, po.stock_source_vehicle_id, round(li.quantity, 2), m.pack_qty, 'Back from ' || _po_job_ref(r.project_id), auth.uid())
      returning id into v_unit;
      perform _stock_adjust(li.material_id, po.stock_source, po.stock_source_vehicle_id, li.quantity);
    end if;
  else
    perform _stock_adjust(li.material_id, po.stock_source, po.stock_source_vehicle_id, li.quantity);
  end if;
  delete from purchase_order_line_items where id = li.id;

  update site_report_doubles set undone = jsonb_build_object('po_number', po.po_number, 'material_id', li.material_id,
      'name', li.description, 'quantity', li.quantity, 'source', po.stock_source, 'vehicle_id', po.stock_source_vehicle_id, 'unit_id', v_unit)
    where id = d.id;

  select coalesce(p.full_name, 'a crewmate') into v_other from site_reports k left join profiles p on p.id = k.staff_id where k.id = d.keep_report_id;
  v_text := format('%s x%s counted once (also on the site report of %s): back to %s, off the job''s costs', li.description, _po_qty(li.quantity),
    v_other, _po_place_label(po.stock_source, null, po.stock_source_vehicle_id));
  perform _po_log('purchase_order', po.id, 'site_report_double', v_text);
  perform _po_log('project', r.project_id, 'site_report_double', format('PO %s: %s', po.po_number, v_text));
end;
$$;
revoke execute on function public._site_report_uncount(uuid) from public, anon, authenticated;

-- Count it again after a correction (the office said both are real): the stock is taken again on
-- a new Stock PO, costed to the job, and the report line points at that PO.
create or replace function public._site_report_recount(p_double uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  d site_report_doubles;
  r site_reports;
  u material_units;
  v_qty numeric;
  v_have numeric;
  v_left numeric;
  v_pull jsonb;
begin
  select * into d from site_report_doubles where id = p_double for update;
  if not found or d.undone is null then return; end if;
  select * into r from site_reports where id = d.drop_report_id;
  v_qty := (d.undone->>'quantity')::numeric;
  if _is_drum_item((d.undone->>'material_id')::uuid) then
    select * into u from material_units where id = nullif(d.undone->>'unit_id', '')::uuid;
    if not found or u.qty_left < v_qty - 0.005 then
      raise exception 'The drum % came off has been used or moved since. Take it on the job from My Day instead, then tap Keep both again.', d.undone->>'name';
    end if;
    v_pull := po_create_stock_pull(r.project_id, null, u.location_type, u.vehicle_id,
      jsonb_build_array(jsonb_build_object('material_id', d.undone->>'material_id', 'quantity', v_qty, 'left_after', greatest(u.qty_left - v_qty, 0), 'unit_id', u.id)),
      'Stock used on site (site report, counted again)');
  else
    select coalesce(sum(quantity), 0) into v_have from material_stock_by_location
      where material_id = (d.undone->>'material_id')::uuid and location_type = d.undone->>'source'
        and (d.undone->>'source' = 'warehouse' or vehicle_id = nullif(d.undone->>'vehicle_id', '')::uuid);
    v_left := greatest(v_have - v_qty, 0);
    v_pull := po_create_stock_pull(r.project_id, null, d.undone->>'source', nullif(d.undone->>'vehicle_id', '')::uuid,
      jsonb_build_array(jsonb_build_object('material_id', d.undone->>'material_id', 'quantity', v_qty, 'left_after', v_left)),
      'Stock used on site (site report, counted again)');
  end if;
  update site_reports set used = jsonb_set(used, array[d.drop_line::text, 'po_number'], to_jsonb(v_pull->>'po_number')) where id = r.id;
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
  v_x jsonb;
  v_keep site_reports;
  v_drop site_reports;
  v_kl jsonb;
  v_dl jsonb;
  v_kn integer;
  v_dn integer;
  v_sure boolean;
  v_id uuid;
  v_once integer := 0;
  v_check integer := 0;
  v_new_check integer := 0;
  v_job text;
  rec record;
begin
  if auth.uid() is not null then raise exception 'Not allowed.'; end if;   -- the server only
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
  if v_day is not null and v_old = v_ids then return jsonb_build_object('combined', false, 'again', true); end if;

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
    v_kl := v_keep.used -> v_kn;
    v_dl := v_drop.used -> v_dn;
    -- a double up is the same part on two different people's reports
    if v_kl is null or v_dl is null or v_keep.staff_id = v_drop.staff_id then continue; end if;
    -- a decision already made (by the reader or a person) stands
    if exists (select 1 from site_report_doubles where drop_report_id = v_drop.id and drop_line = v_dn) then continue; end if;
    -- never drop a line for one that is itself not counted, and never both ways round
    if exists (select 1 from site_report_doubles where drop_report_id = v_keep.id and drop_line = v_kn and status <> 'both') then continue; end if;

    -- sure only when the reader was, it is plainly the same Stock item, and the line that stays covers it
    v_sure := coalesce((v_x->>'sure')::boolean, false)
      and nullif(v_kl->>'material_id', '') is not distinct from nullif(v_dl->>'material_id', '')
      and (nullif(v_kl->>'material_id', '') is not null or lower(v_kl->>'name') = lower(v_dl->>'name'))
      and (v_dl->>'quantity')::numeric <= (v_kl->>'quantity')::numeric;

    insert into site_report_doubles (day_id, keep_report_id, keep_line, drop_report_id, drop_line, status, why)
    values (v_day, v_keep.id, v_kn, v_drop.id, v_dn, 'check', left(nullif(trim(coalesce(v_x->>'why', '')), ''), 300))
    returning id into v_id;
    if v_sure then
      begin
        perform _site_report_uncount(v_id);
        update site_report_doubles set status = 'once', decided_at = now() where id = v_id;
        v_once := v_once + 1;
      exception when others then
        -- could not be corrected by itself (already invoiced): the office sees it with the reason
        update site_report_doubles set note = left(sqlerrm, 300) where id = v_id;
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
