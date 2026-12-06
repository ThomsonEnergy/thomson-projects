-- Item 127: a photo of the delivery note receives the PO.
--
-- 1. A PO line knows where it is for before it arrives (for_*), and lines split from one ordered
--    line share a line_group so the page shows them as one row and the supplier sees one line.
-- 2. po_deliveries / po_delivery_lines: each delivery note photographed against a PO.
-- 3. po_receive_delivery: receives what a note says arrived (part quantities split the line),
--    back orders the rest, makes the PO when there is none. All or nothing.
-- 4. po_lines_send: tick lines and send them (all or some of each) to a job, the Warehouse or a
--    vehicle. A received line moves (po_move_line); a line not received yet is planned (for_*).
-- 5. A PO closes itself when everything has arrived and its bills match with every line billed
--    (_po_auto_close); a person still closes anything with a red line.
-- 6. A bill line follows split lines and prices a line that came from a delivery note
--    (supplier_bill_settle_lines).
-- 7. Marking a back order by hand goes (po_set_backorder dropped): what has not arrived after a
--    delivery is back ordered by itself, and Close asks about anything still to come.
-- Safe to run twice.

-- ---------- 1. columns ----------
alter table public.purchase_order_line_items
  add column if not exists line_group uuid,
  add column if not exists for_type text,
  add column if not exists for_job_id uuid references public.projects(id) on delete set null, -- second link ok
  add column if not exists for_cost_centre_id uuid references public.cost_centres(id) on delete set null,
  add column if not exists for_vehicle_id uuid references public.fleet_vehicles(id) on delete set null, -- second link ok
  add column if not exists price_pending boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'purchase_order_line_items_for_type_check') then
    alter table public.purchase_order_line_items add constraint purchase_order_line_items_for_type_check
      check (for_type is null or for_type in ('job', 'warehouse', 'vehicle'));
  end if;
end $$;

create index if not exists idx_po_line_items_line_group on public.purchase_order_line_items(line_group) where line_group is not null;
create index if not exists idx_po_line_items_for_job on public.purchase_order_line_items(for_job_id) where for_job_id is not null;
create index if not exists idx_po_line_items_for_cost_centre on public.purchase_order_line_items(for_cost_centre_id) where for_cost_centre_id is not null;
create index if not exists idx_po_line_items_for_vehicle on public.purchase_order_line_items(for_vehicle_id) where for_vehicle_id is not null;

comment on column public.purchase_order_line_items.line_group is 'Lines split from one ordered line share this (the first line''s id): one row on the page, one line to the supplier.';
comment on column public.purchase_order_line_items.for_type is 'Where the line is for before it arrives (job, warehouse, vehicle). Null: the PO''s own place.';
comment on column public.purchase_order_line_items.price_pending is 'Made from a delivery note, which has no prices: the bill sets the unit cost.';

-- ---------- 2. deliveries ----------
create table if not exists public.po_deliveries (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders(id) on delete cascade,
  supplier_id uuid references public.suppliers(id) on delete set null,
  docket_number text,
  invoice_number text,
  note_date date,
  file_path text,
  file_name text,
  fingerprint text,
  extracted jsonb,
  received_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_po_deliveries_po on public.po_deliveries(po_id);
create index if not exists idx_po_deliveries_supplier on public.po_deliveries(supplier_id);
create index if not exists idx_po_deliveries_received_by on public.po_deliveries(received_by);

create table if not exists public.po_delivery_lines (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.po_deliveries(id) on delete cascade,
  po_line_item_id uuid references public.purchase_order_line_items(id) on delete set null,
  description text not null,
  part_number text,
  qty_ordered numeric,
  qty_delivered numeric not null default 0,
  qty_backordered numeric,
  sent_to text
);
create index if not exists idx_po_delivery_lines_delivery on public.po_delivery_lines(delivery_id);
create index if not exists idx_po_delivery_lines_po_line on public.po_delivery_lines(po_line_item_id);

alter table public.po_deliveries enable row level security;
alter table public.po_delivery_lines enable row level security;
-- read by everyone who can read PO lines; written only by po_receive_delivery
drop policy if exists "Staff read PO deliveries" on public.po_deliveries;
create policy "Staff read PO deliveries" on public.po_deliveries for select to authenticated using (true);
drop policy if exists "Staff read PO delivery lines" on public.po_delivery_lines;
create policy "Staff read PO delivery lines" on public.po_delivery_lines for select to authenticated using (true);
revoke all on public.po_deliveries, public.po_delivery_lines from anon;
revoke insert, update, delete on public.po_deliveries, public.po_delivery_lines from authenticated;

-- ---------- 3. splitting a line ----------
-- Takes p_qty off a line into a new line of the same item (not received, same plan, same group).
-- Each bill line on the original hands the same share of its quantity to the new line.
create or replace function public._po_line_split(p_line uuid, p_qty numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  bl supplier_bill_line_items;
  v_new uuid;
  v_share numeric;
begin
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  if p_qty is null or p_qty <= 0 or p_qty >= li.quantity then raise exception 'Split off between 0 and % of these.', _po_qty(li.quantity); end if;
  insert into purchase_order_line_items (po_id, material_id, description, quantity, unit_cost, added_by, part_number, is_tool, tool_kind,
      line_group, for_type, for_job_id, for_cost_centre_id, for_vehicle_id, price_pending)
  values (li.po_id, li.material_id, li.description, p_qty, li.unit_cost, auth.uid(), li.part_number, li.is_tool, li.tool_kind,
      coalesce(li.line_group, li.id), li.for_type, li.for_job_id, li.for_cost_centre_id, li.for_vehicle_id, li.price_pending)
  returning id into v_new;
  update purchase_order_line_items set quantity = quantity - p_qty, line_group = coalesce(line_group, id) where id = li.id;
  for bl in select * from supplier_bill_line_items where po_line_item_id = li.id loop
    v_share := round(bl.quantity * p_qty / li.quantity, 4);
    if v_share <= 0 then continue; end if;
    if v_share >= bl.quantity then
      update supplier_bill_line_items set po_line_item_id = v_new where id = bl.id;
    else
      insert into supplier_bill_line_items (bill_id, material_id, description, part_number, unit, quantity, unit_cost, po_line_item_id, flag_reason, resolution, resolution_note, resolved_by, resolved_at)
      values (bl.bill_id, bl.material_id, bl.description, bl.part_number, bl.unit, v_share, bl.unit_cost, v_new, bl.flag_reason, bl.resolution, bl.resolution_note, bl.resolved_by, bl.resolved_at);
      update supplier_bill_line_items set quantity = quantity - v_share where id = bl.id;
    end if;
  end loop;
  return v_new;
end;
$$;
revoke all on function public._po_line_split(uuid, numeric) from public, anon, authenticated;

-- Move all or part of a line. Same rules as before; the split is now _po_line_split, so the moved
-- part keeps its part number and stays in the line's group.
create or replace function public.po_move_line(p_line_id uuid, p_qty numeric, p_dest text, p_job_id uuid default null, p_vehicle_id uuid default null, p_cost_centre_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_target uuid;
  v_from text;
  v_to text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line_id for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  select * into po from purchase_orders where id = li.po_id;
  if po.closed_at is not null and not li.received then raise exception 'PO % is closed: only received lines can be moved.', po.po_number; end if;
  if li.is_tool or po.po_kind = 'tools' then
    raise exception '% is a tool: receive it to Tools, or change where it sits on the Tools page.', li.description;
  end if;
  if p_qty is null or p_qty <= 0 or p_qty > li.quantity then
    raise exception 'Move between 1 and % of these.', _po_qty(li.quantity);
  end if;
  if li.received and li.destination_type = p_dest
     and ((p_dest = 'job' and li.destination_job_id = p_job_id) or (p_dest = 'vehicle' and li.destination_vehicle_id = p_vehicle_id) or p_dest = 'warehouse') then
    raise exception '% is already there.', li.description;
  end if;
  if p_dest = 'job' and p_cost_centre_id is not null
     and not exists (select 1 from cost_centres where id = p_cost_centre_id and project_id = p_job_id) then
    raise exception 'That stage is not on the job picked.';
  end if;

  v_from := case when li.received then _po_place_label(li.destination_type, li.destination_job_id, li.destination_vehicle_id) else 'not received' end;
  v_to := _po_place_label(p_dest, p_job_id, p_vehicle_id);

  if li.received then perform _po_line_take_back(li.id, p_qty); end if;

  if p_qty < li.quantity then
    v_target := _po_line_split(li.id, p_qty);
  else
    v_target := li.id;
    update purchase_order_line_items set received = false where id = li.id;
  end if;

  perform _po_line_land(v_target, p_dest, p_job_id, p_vehicle_id,
    case when p_dest = 'job' then coalesce(p_cost_centre_id, case when p_job_id = po.project_id then po.cost_centre_id end) end,
    not li.received);
  update purchase_order_line_items set for_type = null, for_job_id = null, for_cost_centre_id = null, for_vehicle_id = null where id = v_target;

  perform _po_log('purchase_order', po.id, 'item_moved', format('%s x%s moved from %s to %s', li.description, _po_qty(p_qty), v_from, v_to));
  if li.received and li.destination_type = 'job' then
    perform _po_log('project', li.destination_job_id, 'material_moved', format('PO %s: %s x%s moved off this job to %s', po.po_number, li.description, _po_qty(p_qty), v_to));
  end if;
  if p_dest = 'job' then
    perform _po_log('project', p_job_id, 'material_moved', format('PO %s: %s x%s moved onto this job from %s', po.po_number, li.description, _po_qty(p_qty), v_from));
  end if;
  perform _po_sync_received(po.id);
end;
$$;
revoke all on function public.po_move_line(uuid, numeric, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.po_move_line(uuid, numeric, text, uuid, uuid, uuid) to authenticated;

-- ---------- 4. tick and send ----------
-- p_moves: [{ line_id, qty, dest: job | warehouse | vehicle, job_id, cost_centre_id, vehicle_id }].
-- A received line moves there now. A line not received yet is planned for there (it lands there
-- when it is received). Part of a line splits it. All or nothing.
create or replace function public.po_lines_send(p_moves jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
  li purchase_order_line_items;
  po purchase_orders;
  v_qty numeric;
  v_dest text;
  v_job uuid;
  v_cc uuid;
  v_vehicle uuid;
  v_target uuid;
  v_n integer := 0;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) = 0 then raise exception 'Tick a line first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  for v in select * from jsonb_array_elements(p_moves) loop
    select * into li from purchase_order_line_items where id = nullif(v->>'line_id', '')::uuid for update;
    if not found then raise exception 'One of those lines no longer exists. Reload the page.'; end if;
    select * into po from purchase_orders where id = li.po_id;
    v_qty := coalesce(nullif(v->>'qty', '')::numeric, li.quantity);
    v_dest := v->>'dest';
    v_job := case when v_dest = 'job' then nullif(v->>'job_id', '')::uuid end;
    v_cc := case when v_dest = 'job' then nullif(v->>'cost_centre_id', '')::uuid end;
    v_vehicle := case when v_dest = 'vehicle' then nullif(v->>'vehicle_id', '')::uuid end;
    if v_dest is null or v_dest not in ('job', 'warehouse', 'vehicle') then raise exception 'Pick where it goes.'; end if;
    if v_dest = 'job' and v_job is null then raise exception 'Pick the job.'; end if;
    if v_dest = 'vehicle' and v_vehicle is null then raise exception 'Pick the vehicle.'; end if;
    if v_qty <= 0 or v_qty > li.quantity then raise exception '%: send between 1 and % of these.', li.description, _po_qty(li.quantity); end if;

    if li.received then
      perform po_move_line(li.id, v_qty, v_dest, v_job, v_vehicle, v_cc);
    else
      if po.closed_at is not null then raise exception 'PO % is closed.', po.po_number; end if;
      if po.stock_source is not null then raise exception 'PO % is gear taken from stock: it cannot be sent somewhere else before it is received.', po.po_number; end if;
      if li.is_tool or po.po_kind = 'tools' then raise exception '% is a tool: it goes to the Tools register.', li.description; end if;
      if v_dest = 'job' and v_cc is not null and not exists (select 1 from cost_centres where id = v_cc and project_id = v_job) then
        raise exception 'That stage is not on the job picked.';
      end if;
      v_target := case when v_qty < li.quantity then _po_line_split(li.id, v_qty) else li.id end;
      update purchase_order_line_items set for_type = v_dest, for_job_id = v_job, for_cost_centre_id = v_cc, for_vehicle_id = v_vehicle where id = v_target;
      perform _po_log('purchase_order', po.id, 'item_planned', format('%s x%s is for %s', li.description, _po_qty(v_qty), _po_place_label(v_dest, v_job, v_vehicle)));
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.po_lines_send(jsonb) from public, anon;
grant execute on function public.po_lines_send(jsonb) to authenticated;

-- ---------- 5. close by itself ----------
-- Closes and approves a PO with nobody tapping when: every line has arrived, it has at least one
-- bill, every bill on it matches (no extra line, dearer price, freight or credit note waiting),
-- every priced line is billed in full, and the supplier's details are not waiting on a check.
-- Called after a receive step and when a bill's check turns to matches. Never on a stock pull.
create or replace function public._po_auto_close(p_po uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  po purchase_orders;
  v_bills text;
begin
  select * into po from purchase_orders where id = p_po for update;
  if not found or po.closed_at is not null or po.stock_source is not null then return false; end if;
  if not exists (select 1 from purchase_order_line_items where po_id = po.id) then return false; end if;
  if exists (select 1 from purchase_order_line_items where po_id = po.id and (not received or price_pending)) then return false; end if;
  if not exists (select 1 from supplier_bills where po_id = po.id and kind = 'bill') then return false; end if;
  if exists (select 1 from supplier_bills where po_id = po.id and (kind <> 'bill' or check_status is distinct from 'matches')) then return false; end if;
  if po.supplier_id is not null and exists (select 1 from suppliers where id = po.supplier_id and needs_review) then return false; end if;
  if exists (
    select 1 from purchase_order_line_items pl
    where pl.po_id = po.id and pl.unit_cost > 0
      and coalesce((select sum(bl.quantity) from supplier_bill_line_items bl
                    join supplier_bills b on b.id = bl.bill_id
                    where bl.po_line_item_id = pl.id and b.kind = 'bill' and bl.resolution is distinct from 'denied'), 0) < pl.quantity - 0.001
  ) then return false; end if;

  perform set_config('teops.po_step', 'on', true);
  update purchase_orders set closed_at = now(), closed_by = null, locked = true, status = 'closed',
    approved_for_payment = true, approved_by = null, approved_at = now()
    where id = po.id;
  perform _po_approve_bills(po.id);
  select string_agg(coalesce(bill_number, 'no number'), ', ') into v_bills from supplier_bills where po_id = po.id;
  perform _po_log('purchase_order', po.id, 'closed', format('PO %s closed by itself and approved for payment: everything arrived and bill %s matches', po.po_number, v_bills));
  if po.project_id is not null then perform _po_log('project', po.project_id, 'po_closed', format('PO %s closed by itself: everything arrived and bill %s matches', po.po_number, v_bills)); end if;
  return true;
end;
$$;
revoke all on function public._po_auto_close(uuid) from public, anon, authenticated;

create or replace function public.supplier_bills_auto_close()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.po_id is not null and new.check_status = 'matches' then perform _po_auto_close(new.po_id); end if;
  return null;
end;
$$;
revoke all on function public.supplier_bills_auto_close() from public, anon, authenticated;
drop trigger if exists trg_supplier_bills_auto_close on public.supplier_bills;
create trigger trg_supplier_bills_auto_close after insert or update of check_status, po_id on public.supplier_bills
  for each row execute function public.supplier_bills_auto_close();

-- ---------- 6. receiving ----------
-- Receive one line. p_dest 'planned' (the tick on the PO page): where the line is for, else the
-- PO's own place. Closes the PO when that was the last line and its bills match.
create or replace function public.po_receive_line(p_line_id uuid, p_dest text, p_vehicle_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_dest text := p_dest;
  v_job uuid;
  v_cc uuid;
  v_vehicle uuid := p_vehicle_id;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line_id for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  if li.received then raise exception 'Already received.'; end if;
  select * into po from purchase_orders where id = li.po_id;
  if po.closed_at is not null then raise exception 'PO % is closed. Ask Admin or Finance to reopen it first.', po.po_number; end if;
  v_cc := po.cost_centre_id;
  if v_dest = 'planned' then
    if li.is_tool or po.po_kind = 'tools' then
      v_dest := 'tools'; v_vehicle := po.vehicle_id;
    elsif li.for_type is not null then
      v_dest := li.for_type; v_job := li.for_job_id; v_vehicle := li.for_vehicle_id;
      v_cc := coalesce(li.for_cost_centre_id, case when li.for_job_id = po.project_id then po.cost_centre_id end);
    elsif po.project_id is not null then v_dest := 'job';
    elsif po.vehicle_id is not null then v_dest := 'vehicle'; v_vehicle := po.vehicle_id;
    else v_dest := 'warehouse';
    end if;
  end if;
  if v_dest = 'job' and v_job is null then
    if po.project_id is null then raise exception 'This PO is not for a job. Send the line to a job first.'; end if;
    v_job := po.project_id;
  end if;

  perform _po_line_land(li.id, v_dest, v_job, v_vehicle, case when v_dest = 'job' then v_cc end, true);
  update purchase_order_line_items set for_type = null, for_job_id = null, for_cost_centre_id = null, for_vehicle_id = null where id = li.id;
  perform _po_log('purchase_order', po.id, 'item_received', format('%s x%s received - sent to %s', li.description, _po_qty(li.quantity),
    case when v_dest = 'tools' then 'Tools' || case when v_vehicle is not null then ' in ' || _po_place_label('vehicle', null, v_vehicle) else ' at the Warehouse' end else _po_place_label(v_dest, v_job, v_vehicle) end));
  if v_dest = 'job' then
    perform _po_log('project', v_job, 'material_received', format('%s x%s received from PO %s, costed to this job', li.description, _po_qty(li.quantity), po.po_number));
  end if;
  perform _po_sync_received(po.id);
  perform _po_auto_close(po.id);
end;
$$;
revoke all on function public.po_receive_line(uuid, text, uuid) from public, anon;
grant execute on function public.po_receive_line(uuid, text, uuid) to authenticated;

-- Receive a delivery: what a delivery note (or a person, with no note) says arrived.
-- p: { po_id, new_po: { supplier_id, description },
--      delivery: { docket_number, invoice_number, note_date, file_path, file_name, fingerprint, extracted },
--      lines: [{ line_id, qty, dest, job_id, cost_centre_id, vehicle_id,
--                description, part_number, qty_ordered, qty_backordered }],
--      backorder_rest }
-- A line with no line_id is added to the PO first (a note has no prices: the bill sets the cost).
-- qty under the line's quantity splits it: that many arrive, the rest stay on back order.
-- dest missing: where the line is for, else the PO's own place. With no po_id the PO is made from
-- new_po, for Stock. Returns { po_id, po_number, delivery_id, received, closed }.
create or replace function public.po_receive_delivery(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  po purchase_orders;
  s suppliers;
  li purchase_order_line_items;
  v jsonb;
  d jsonb := coalesce(p->'delivery', '{}'::jsonb);
  v_po_id uuid := nullif(p->>'po_id', '')::uuid;
  v_delivery uuid;
  v_line uuid;
  v_recv uuid;
  v_qty numeric;
  v_ordered numeric;
  v_dest text;
  v_job uuid;
  v_cc uuid;
  v_vehicle uuid;
  v_desc text;
  v_part text;
  v_place text;
  v_n integer := 0;
  v_bo integer := 0;
  v_fp text := nullif(d->>'fingerprint', '');
  v_closed boolean;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Tick what arrived first.'; end if;
  perform set_config('teops.po_step', 'on', true);

  if v_po_id is null then
    select * into s from suppliers where id = nullif(p->'new_po'->>'supplier_id', '')::uuid;
    if not found then raise exception 'Pick the supplier first.'; end if;
    insert into purchase_orders (supplier_id, supplier_name, po_type, locked, status, amount, description)
    values (s.id, s.name, 'open', false, 'ordered', 0,
            coalesce(nullif(trim(coalesce(p->'new_po'->>'description', '')), ''), 'From delivery note ' || coalesce(nullif(d->>'docket_number', ''), nullif(d->>'invoice_number', ''), to_char(sydney_today(), 'DD Mon'))))
    returning id into v_po_id;
    perform _po_log('purchase_order', v_po_id, 'created', format('PO created from a delivery note (%s)', s.name));
  end if;
  select * into po from purchase_orders where id = v_po_id for update;
  if not found then raise exception 'PO not found.'; end if;
  if po.closed_at is not null then raise exception 'PO % is closed. Ask Admin or Finance to reopen it first.', po.po_number; end if;
  if po.stock_source is not null then raise exception 'PO % is gear taken from stock, not a delivery.', po.po_number; end if;

  if p ? 'delivery' then
    if v_fp is not null and exists (select 1 from po_deliveries where po_id = po.id and fingerprint = v_fp) then
      raise exception 'This delivery note is already on PO %.', po.po_number;
    end if;
    insert into po_deliveries (po_id, supplier_id, docket_number, invoice_number, note_date, file_path, file_name, fingerprint, extracted, received_by)
    values (po.id, po.supplier_id, nullif(d->>'docket_number', ''), nullif(d->>'invoice_number', ''), nullif(d->>'note_date', '')::date,
            nullif(d->>'file_path', ''), nullif(d->>'file_name', ''), v_fp, d->'extracted', auth.uid())
    returning id into v_delivery;
  end if;

  for v in select * from jsonb_array_elements(p->'lines') loop
    v_qty := coalesce(nullif(v->>'qty', '')::numeric, 0);
    v_ordered := nullif(v->>'qty_ordered', '')::numeric;
    v_desc := nullif(trim(coalesce(v->>'description', '')), '');
    v_part := nullif(trim(coalesce(v->>'part_number', '')), '');
    v_line := nullif(v->>'line_id', '')::uuid;
    if v_qty <= 0 then continue; end if;

    if v_line is null then
      if v_desc is null then raise exception 'A line with no name cannot be added.'; end if;
      insert into purchase_order_line_items (po_id, material_id, description, quantity, unit_cost, added_by, part_number, price_pending, is_tool, tool_kind)
      values (po.id, case when po.po_kind = 'tools' then null else _material_for_part(po.supplier_id, v_part) end, v_desc, greatest(v_qty, coalesce(v_ordered, 0)), 0, auth.uid(), v_part, true,
              po.po_kind = 'tools', case when po.po_kind = 'tools' then 'tool' end)
      returning id into v_line;
      perform _po_log('purchase_order', po.id, 'po_item_added', format('PO %s: %s x%s added from the delivery note (the bill sets its price)', po.po_number, v_desc, _po_qty(greatest(v_qty, coalesce(v_ordered, 0)))));
    end if;

    select * into li from purchase_order_line_items where id = v_line and po_id = po.id for update;
    if not found then raise exception 'One of those lines is not on PO %. Reload the page.', po.po_number; end if;
    if li.received then raise exception '% is already received.', li.description; end if;
    if v_qty > li.quantity then
      update purchase_order_line_items set quantity = v_qty where id = li.id;
      perform _po_log('purchase_order', po.id, 'po_item_edited', format('PO %s: %s qty %s to %s (more arrived than was ordered)', po.po_number, li.description, _po_qty(li.quantity), _po_qty(v_qty)));
      li.quantity := v_qty;
    end if;
    v_recv := case when v_qty < li.quantity then _po_line_split(li.id, v_qty) else li.id end;

    v_dest := nullif(v->>'dest', '');
    v_job := nullif(v->>'job_id', '')::uuid;
    v_cc := nullif(v->>'cost_centre_id', '')::uuid;
    v_vehicle := nullif(v->>'vehicle_id', '')::uuid;
    if li.is_tool or po.po_kind = 'tools' then
      v_dest := 'tools'; v_job := null; v_cc := null; v_vehicle := po.vehicle_id;
    elsif v_dest is null and li.for_type is not null then
      v_dest := li.for_type; v_job := li.for_job_id; v_cc := li.for_cost_centre_id; v_vehicle := li.for_vehicle_id;
    elsif v_dest is null then
      v_dest := case when po.project_id is not null then 'job' when po.vehicle_id is not null then 'vehicle' else 'warehouse' end;
      v_job := po.project_id; v_vehicle := po.vehicle_id;
    end if;
    if v_dest = 'job' and v_job is null then raise exception 'Pick the job for %.', li.description; end if;
    if v_dest = 'job' and v_cc is not null and not exists (select 1 from cost_centres where id = v_cc and project_id = v_job) then
      raise exception 'That stage is not on the job picked.';
    end if;
    if v_dest = 'job' and v_cc is null and v_job = po.project_id then v_cc := po.cost_centre_id; end if;

    perform _po_line_land(v_recv, v_dest, case when v_dest = 'job' then v_job end, case when v_dest in ('vehicle', 'tools') then v_vehicle end, case when v_dest = 'job' then v_cc end, true);
    update purchase_order_line_items set for_type = null, for_job_id = null, for_cost_centre_id = null, for_vehicle_id = null where id = v_recv;
    v_place := case when v_dest = 'tools' then 'Tools' || case when v_vehicle is not null then ' in ' || _po_place_label('vehicle', null, v_vehicle) else ' at the Warehouse' end
                    else _po_place_label(v_dest, v_job, v_vehicle) end;
    perform _po_log('purchase_order', po.id, 'item_received', format('%s x%s received - sent to %s%s', li.description, _po_qty(v_qty), v_place,
      case when v_qty < li.quantity then format(' (%s of %s, the rest back ordered)', _po_qty(v_qty), _po_qty(li.quantity)) else '' end));
    if v_dest = 'job' then
      perform _po_log('project', v_job, 'material_received', format('%s x%s received from PO %s, costed to this job', li.description, _po_qty(v_qty), po.po_number));
    end if;
    if v_delivery is not null then
      insert into po_delivery_lines (delivery_id, po_line_item_id, description, part_number, qty_ordered, qty_delivered, qty_backordered, sent_to)
      values (v_delivery, v_recv, coalesce(v_desc, li.description), coalesce(v_part, li.part_number), coalesce(v_ordered, li.quantity), v_qty, nullif(v->>'qty_backordered', '')::numeric, v_place);
    end if;
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'Nothing arrived on that: tick what came and how many.'; end if;

  if coalesce((p->>'backorder_rest')::boolean, true) then
    update purchase_order_line_items set is_backordered = true where po_id = po.id and not received and not is_backordered;
    get diagnostics v_bo = row_count;
  end if;
  if v_delivery is not null then
    perform _po_log('purchase_order', po.id, 'delivery_received', format('Delivery note%s: %s line%s received%s', coalesce(' ' || nullif(d->>'docket_number', ''), ' for invoice ' || nullif(d->>'invoice_number', ''), ''),
      v_n, case when v_n = 1 then '' else 's' end, case when v_bo > 0 then format(', %s back ordered', v_bo) else '' end));
  end if;
  perform _po_sync_received(po.id);
  v_closed := _po_auto_close(po.id);
  return jsonb_build_object('po_id', po.id, 'po_number', po.po_number, 'delivery_id', v_delivery, 'received', v_n, 'backordered', v_bo, 'closed', v_closed);
end;
$$;
revoke all on function public.po_receive_delivery(jsonb) from public, anon;
grant execute on function public.po_receive_delivery(jsonb) to authenticated;

-- ---------- 7. a bill on split and note-made lines ----------
-- Run by the server after a bill's lines are saved and before it is checked.
--   A line that came from a delivery note has no price: the bill sets it (the whole group, and the
--   job's cost rows for what is already received there).
--   A bill line for 20 on a line split 2 / 5 / 13 is spread over the three, so nothing looks over-billed.
create or replace function public.supplier_bill_settle_lines(p_bill_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b supplier_bills;
  bl supplier_bill_line_items;
  pl purchase_order_line_items;
  g record;
  v_group uuid;
  v_left numeric;
  v_take numeric;
  v_first boolean;
  v_last uuid;
begin
  select * into b from supplier_bills where id = p_bill_id;
  if not found or b.kind <> 'bill' or b.po_id is null then return; end if;
  perform set_config('teops.po_step', 'on', true);
  for bl in select * from supplier_bill_line_items where bill_id = b.id and po_line_item_id is not null and resolution is distinct from 'denied' order by created_at, id loop
    select * into pl from purchase_order_line_items where id = bl.po_line_item_id for update;
    if not found then continue; end if;
    v_group := coalesce(pl.line_group, pl.id);
    if pl.price_pending and bl.unit_cost > 0 then
      update job_material_usage set unit_cost = bl.unit_cost
        where po_line_item_id in (select id from purchase_order_line_items where po_id = pl.po_id and price_pending and (id = pl.id or line_group = v_group));
      update purchase_order_line_items set unit_cost = bl.unit_cost, price_pending = false
        where po_id = pl.po_id and price_pending and (id = pl.id or line_group = v_group);
      update supplier_bill_line_items set flag_reason = null where id = bl.id and flag_reason like 'Charged %';
      perform _po_log('purchase_order', pl.po_id, 'po_item_edited', format('%s priced at $%s from bill %s', pl.description, to_char(bl.unit_cost, 'FM999G999G990D00'), coalesce(b.bill_number, '')));
    end if;
    if pl.line_group is null or bl.quantity <= pl.quantity + 0.001 then continue; end if;
    -- spread over the group, each line up to what is not billed on it yet
    v_left := bl.quantity; v_first := true; v_last := null;
    for g in
      select l.id, l.quantity - coalesce((select sum(x.quantity) from supplier_bill_line_items x join supplier_bills xb on xb.id = x.bill_id
                                          where x.po_line_item_id = l.id and x.id <> bl.id and xb.kind = 'bill' and x.resolution is distinct from 'denied'), 0) as room
      from purchase_order_line_items l where l.po_id = pl.po_id and l.line_group = pl.line_group
      order by (l.id = pl.id) desc, l.received desc, l.created_at, l.id
    loop
      exit when v_left <= 0.0001;
      if g.room <= 0.0001 then continue; end if;
      v_take := least(v_left, g.room);
      if v_first then
        update supplier_bill_line_items set po_line_item_id = g.id, quantity = v_take where id = bl.id;
        v_first := false;
      else
        insert into supplier_bill_line_items (bill_id, material_id, description, part_number, unit, quantity, unit_cost, po_line_item_id, flag_reason, resolution, resolution_note, resolved_by, resolved_at)
        values (bl.bill_id, bl.material_id, bl.description, bl.part_number, bl.unit, v_take, bl.unit_cost, g.id, bl.flag_reason, bl.resolution, bl.resolution_note, bl.resolved_by, bl.resolved_at);
      end if;
      v_last := g.id;
      v_left := v_left - v_take;
    end loop;
    if v_first then continue; end if;  -- no room anywhere: left as it was, the bill check says over-billed
    if v_left > 0.0001 then
      update supplier_bill_line_items set quantity = quantity + v_left
        where id = (select id from supplier_bill_line_items where bill_id = bl.bill_id and po_line_item_id = v_last order by created_at desc, id desc limit 1);
    end if;
  end loop;
end;
$$;
revoke all on function public.supplier_bill_settle_lines(uuid) from public, anon, authenticated;
grant execute on function public.supplier_bill_settle_lines(uuid) to service_role;

-- The reviewed save and the scan-made PO (item 51): the same two rules as the emailed save.
create or replace function public.supplier_bill_save_review(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s suppliers;
  v_num text := nullif(trim(coalesce(p->>'bill_number', '')), '');
  v_date date := nullif(p->>'bill_date', '')::date;
  v_mode text := coalesce(p->>'po_mode', 'none');
  v_po_id uuid := nullif(p->>'po_id', '')::uuid;
  v_po_open boolean := false;
  v_po_number text;
  v_dup record;
  v_bill uuid;
  v_markup numeric;
  v_line jsonb;
  v_mat uuid;
  v_po_line uuid;
  v_flag text;
  v_cost numeric;
  v_qty numeric;
  v_desc text;
  v_part text;
  v_added boolean;
  pl purchase_order_line_items;
  v_paid_method text := nullif(p->'new_po'->>'paid_method', '');
  v_po_kind text := coalesce(nullif(p->'new_po'->>'po_kind', ''), 'materials');
  v_tools_kind text := nullif(p->'new_po'->>'tools_kind', '');
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  -- item 51: anyone can save the receipt for the PO they are creating from a scan (po_mode new); the rest is pricing roles
  if not is_pricing_role() and v_mode <> 'new' then raise exception 'Only Admin, Finance or Sales can save supplier bills.'; end if;
  if v_paid_method is not null and v_paid_method not in ('card', 'cash', 'bank_transfer', 'airwallex', 'other') then raise exception 'Unknown payment method.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select * into s from suppliers where id = (p->>'supplier_id')::uuid;
  if not found then raise exception 'Supplier not found.'; end if;
  if jsonb_typeof(p->'lines') <> 'array' then raise exception 'No line items.'; end if;

  if v_num is not null then
    select id, bill_date, amount into v_dup from supplier_bills
      where supplier_id = s.id and _bill_num_norm(bill_number) = _bill_num_norm(v_num) limit 1;
    if found then
      raise exception 'Bill % from % is already in TEops (%, dated %). Not saved again.', v_num, s.name, '$' || to_char(coalesce(v_dup.amount, 0), 'FM999G999G990D00'), coalesce(to_char(v_dup.bill_date, 'DD Mon YYYY'), 'no date');
    end if;
  end if;

  if v_mode = 'existing' then
    if v_po_id is null then raise exception 'Pick the PO.'; end if;
    -- item 127: nobody picks a PO type; a PO with no lines yet takes its lines from the bill
    select (closed_at is null and (po_type = 'open' or not exists (select 1 from purchase_order_line_items x where x.po_id = purchase_orders.id))), po_number
      into v_po_open, v_po_number from purchase_orders where id = v_po_id and supplier_id = s.id;
    if not found then raise exception 'That PO is not for %.', s.name; end if;
  elsif v_mode = 'new' then
    -- the panel's own fields come along (item 51: job and stage, vehicle, tools, notes, prices, cap, document, paid on the spot)
    insert into purchase_orders (project_id, cost_centre_id, vehicle_id, po_kind, supplier_id, supplier_name, po_type, locked, status, amount, description,
                                 supplier_notes, internal_notes, show_prices, budget_cap, file_path, file_name, paid_method, paid_on, paid_reference, paid_by)
    values (nullif(p->'new_po'->>'project_id', '')::uuid, nullif(p->'new_po'->>'cost_centre_id', '')::uuid, nullif(p->'new_po'->>'vehicle_id', '')::uuid, v_po_kind,
            s.id, s.name, 'fixed', false, 'ordered', 0, coalesce(nullif(p->'new_po'->>'description', ''), 'Created from bill ' || coalesce(v_num, '')),
            nullif(p->'new_po'->>'supplier_notes', ''), nullif(p->'new_po'->>'internal_notes', ''), coalesce((p->'new_po'->>'show_prices')::boolean, false),
            nullif(p->'new_po'->>'budget_cap', '')::numeric, nullif(p->'new_po'->>'file_path', ''), nullif(p->'new_po'->>'file_name', ''),
            v_paid_method, case when v_paid_method is not null then coalesce(nullif(p->'new_po'->>'paid_on', '')::date, v_date, sydney_today()) end,
            case when v_paid_method is not null then nullif(p->'new_po'->>'paid_reference', '') end, case when v_paid_method is not null then auth.uid() end)
    returning id into v_po_id;
    perform _po_log('purchase_order', v_po_id, 'created', format('PO created from bill %s (%s)', coalesce(v_num, ''), s.name));
  else
    v_po_id := null;
  end if;

  select coalesce(default_markup_percent, 45) into v_markup from company_settings where id = 1;

  insert into supplier_bills (supplier_id, supplier_name, bill_number, bill_date, due_date, amount, po_id, file_path, file_name, created_by)
  values (s.id, s.name, v_num, v_date, calculate_bill_due_date(v_date, s.credit_terms_type, s.credit_terms_days),
          coalesce((p->>'amount')::numeric, 0), v_po_id, nullif(p->>'file_path', ''), nullif(p->>'file_name', ''), auth.uid())
  returning id into v_bill;

  for v_line in select * from jsonb_array_elements(p->'lines') loop
    v_desc := nullif(trim(coalesce(v_line->>'description', '')), '');
    if v_desc is null then continue; end if;
    v_qty := coalesce((v_line->>'quantity')::numeric, 0);
    v_cost := coalesce((v_line->>'unit_cost')::numeric, 0);
    v_part := nullif(trim(coalesce(v_line->>'part_number', '')), '');
    v_mat := nullif(v_line->>'material_id', '')::uuid;
    if v_mat is null and not _is_freight(v_desc) then v_mat := _material_for_part(s.id, v_part); end if;  -- item 121
    -- item 121: any role who may save; the item that part number or name already is, before a new one
    if v_mat is null and coalesce((v_line->>'create_material')::boolean, false) and not _is_freight(v_desc) then
      v_mat := coalesce(_material_for_part(s.id, v_part), (select id from materials where lower(trim(name)) = lower(v_desc) order by created_at limit 1));
    end if;
    if v_mat is null and coalesce((v_line->>'create_material')::boolean, false) and not _is_freight(v_desc) then
      insert into materials (name, part_number, cost_price, sell_price, supplier_id, supplier)
      values (v_desc, v_part, v_cost, round(v_cost * (1 + v_markup / 100), 2), s.id, s.name)
      returning id into v_mat;
      perform _po_log('material', v_mat, 'created', format('Added to Stock from bill %s (%s)', coalesce(v_num, ''), s.name));
    end if;

    v_po_line := null;
    v_flag := null;
    v_added := false;
    if v_mode = 'new' and not _is_freight(v_desc) then
      insert into purchase_order_line_items (po_id, material_id, description, quantity, unit_cost, added_by, is_tool, tool_kind, part_number)  -- item 121: part_number
      values (v_po_id, case when v_po_kind = 'tools' then null else v_mat end, v_desc, v_qty, v_cost, auth.uid(), v_po_kind = 'tools', case when v_po_kind = 'tools' then coalesce(v_tools_kind, 'tool') end, v_part)
      returning id into v_po_line;
    elsif v_po_id is not null then
      if _is_freight(v_desc) then
        v_flag := 'Freight / delivery charge';
      else
        v_po_line := nullif(v_line->>'replace_po_line_id', '')::uuid;
        if v_po_line is not null then
          select * into pl from purchase_order_line_items where id = v_po_line and po_id = v_po_id for update;
          if not found then
            v_po_line := null;
          else
            update purchase_order_line_items set material_id = coalesce(v_mat, material_id), description = v_desc where id = pl.id;
            -- already on the shelf or the job under its old identity: the count and the cost rows follow the new item (F37)
            if v_mat is not null and v_mat is distinct from pl.material_id and pl.received then
              if pl.destination_type in ('warehouse', 'vehicle') then
                if pl.material_id is not null then perform _stock_adjust(pl.material_id, pl.destination_type, pl.destination_vehicle_id, -pl.quantity, true); end if;
                perform _stock_adjust(v_mat, pl.destination_type, pl.destination_vehicle_id, pl.quantity);
                perform _po_log('material', v_mat, 'received', format('%s added to %s: PO %s line "%s" set to this item from bill %s', _po_qty(pl.quantity), _po_place_label(pl.destination_type, null, pl.destination_vehicle_id), coalesce(v_po_number, ''), v_desc, coalesce(v_num, '')));
                perform _po_log('purchase_order', v_po_id, 'line_item_set', format('"%s" x%s set to the Stock item from bill %s and added to the %s count', v_desc, _po_qty(pl.quantity), coalesce(v_num, ''), _po_place_label(pl.destination_type, null, pl.destination_vehicle_id)));
              elsif pl.destination_type = 'job' then
                update job_material_usage set material_id = v_mat where po_line_item_id = pl.id and material_id is not distinct from pl.material_id;
              end if;
            end if;
          end if;
        end if;
        if v_po_line is null then
          select * into pl from purchase_order_line_items
            where po_id = v_po_id and ((v_mat is not null and material_id = v_mat) or lower(description) = lower(v_desc))
            order by (material_id = v_mat) desc nulls last, created_at limit 1;
          if found then
            v_po_line := pl.id;
            if v_cost > pl.unit_cost * 1.01 + 0.005 then
              v_flag := format('Charged $%s, PO expected $%s', to_char(v_cost, 'FM999G999G990D00'), to_char(pl.unit_cost, 'FM999G999G990D00'));
            end if;
          elsif v_po_open then
            insert into purchase_order_line_items (po_id, material_id, description, quantity, unit_cost, added_by, part_number)  -- item 121: part_number
            values (v_po_id, v_mat, v_desc, v_qty, v_cost, auth.uid(), v_part) returning id into v_po_line;
            v_added := true;
          else
            v_flag := 'Not on the linked PO';
          end if;
        end if;
      end if;
    end if;

    insert into supplier_bill_line_items (bill_id, material_id, description, part_number, quantity, unit_cost, po_line_item_id, flag_reason, resolution)
    values (v_bill, v_mat, v_desc, v_part, v_qty, v_cost, v_po_line, v_flag, case when v_added then 'added' end);
  end loop;
  perform supplier_bill_settle_lines(v_bill);  -- item 127: split lines and lines priced by the bill
  perform supplier_bill_price_lines(v_bill, is_pricing_role());

  perform _po_log('supplier', s.id, 'bill_added', format('Bill %s ($%s) saved%s', coalesce(v_num, ''), to_char(coalesce((p->>'amount')::numeric, 0), 'FM999G999G990D00'),
    case when v_po_id is not null then ' against ' || coalesce((select po_number from purchase_orders where id = v_po_id), 'a PO') else '' end));
  if v_po_id is not null then
    perform _po_log('purchase_order', v_po_id, 'bill_added', format('Bill %s ($%s) from %s saved against this PO%s', coalesce(v_num, ''), to_char(coalesce((p->>'amount')::numeric, 0), 'FM999G999G990D00'), s.name,
      case when v_po_open then ' (open PO: its lines were filled in from the bill)' else '' end));
  end if;
  -- the PO was paid at the counter (item 51): this bill is approved and paid with the PO's details
  if v_po_id is not null then perform _bill_paid_from_po(v_bill, v_po_id); end if;
  return v_bill;
end;
$$;
revoke all on function public.supplier_bill_save_review(jsonb) from public, anon;
grant execute on function public.supplier_bill_save_review(jsonb) to authenticated;

-- ---------- 8. closing by hand ----------
create or replace function public.po_set_closed(p_po_id uuid, p_closed boolean, p_note text default null, p_cancel_backorders boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  po purchase_orders;
  v_bo text;
  v_bo_n integer;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select * into po from purchase_orders where id = p_po_id for update;
  if not found then raise exception 'PO not found.'; end if;
  if p_closed then
    -- item 121: closing approves the PO's bills for payment
    if not is_pricing_role() then raise exception 'Only Admin, Finance or Sales can close a PO: closing approves its bills for payment.'; end if;
    if po.closed_at is not null then return; end if;
    -- item 127: nobody marks a back order by hand, so anything not received is still to come
    select count(*), string_agg(description || ' x' || _po_qty(quantity), ', ' order by created_at) into v_bo_n, v_bo
      from purchase_order_line_items where po_id = po.id and not received;
    if v_bo_n > 0 then
      if not coalesce(p_cancel_backorders, false) then
        raise exception 'Still to come: %. Wait for it, or close now and cancel it off the PO.', v_bo;
      end if;
      -- bill lines that pointed at a cancelled line come off it first (F12); they show red until a person decides
      -- their bills are not approved by this close (the line is red): they wait for a person to decide
      with unlinked as (
        update supplier_bill_line_items set po_line_item_id = null, flag_reason = coalesce(flag_reason, 'Back order cancelled off ' || po.po_number)
          where po_line_item_id in (select id from purchase_order_line_items where po_id = po.id and not received)
          returning bill_id)
      update supplier_bills set check_status = 'problems'
        where id in (select bill_id from unlinked) and not paid;
      delete from purchase_order_line_items where po_id = po.id and not received;
      perform _po_log('purchase_order', po.id, 'backorders_cancelled', format('Lines still to come cancelled off PO %s at close: %s', po.po_number, v_bo));
      if po.project_id is not null then perform _po_log('project', po.project_id, 'po_backorders_cancelled', format('PO %s: lines still to come cancelled at close: %s', po.po_number, v_bo)); end if;
    end if;
    update purchase_orders set closed_at = now(), closed_by = auth.uid(), locked = true, status = 'closed',
      approved_for_payment = true, approved_by = auth.uid(), approved_at = now()
      where id = po.id;
    perform _po_approve_bills(po.id);
    perform _po_log('purchase_order', po.id, 'closed', format('PO %s closed and approved for payment%s', po.po_number, coalesce(': ' || nullif(trim(p_note), ''), '')));
    if po.project_id is not null then perform _po_log('project', po.project_id, 'po_closed', format('PO %s closed and approved for payment', po.po_number)); end if;
  else
    if not is_finance_role() then raise exception 'Only Admin or Finance can reopen a closed PO.'; end if;
    if nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Add a note saying why it is being reopened.'; end if;
    if po.closed_at is null then return; end if;
    update purchase_orders set closed_at = null, closed_by = null, locked = false,
      approved_for_payment = false, approved_by = null, approved_at = null
      where id = po.id;
    update supplier_bills set approved_for_payment = false, approved_by = null, approved_at = null, pay_on = null
      where po_id = po.id and not paid and approved_for_payment;
    perform _po_sync_received(po.id);
    perform _po_log('purchase_order', po.id, 'reopened', format('PO %s reopened: %s', po.po_number, trim(p_note)));
    if po.project_id is not null then perform _po_log('project', po.project_id, 'po_reopened', format('PO %s reopened: %s', po.po_number, trim(p_note))); end if;
  end if;
end;
$$;
revoke all on function public.po_set_closed(uuid, boolean, text, boolean) from public, anon;
grant execute on function public.po_set_closed(uuid, boolean, text, boolean) to authenticated;

-- ---------- 9. what goes, and the switch ----------
drop function if exists public.po_set_backorder(uuid, boolean, date);

-- Bills that are sure of their PO (our PO number on them, or the invoice named on a delivery note)
-- save themselves (owner's yes, 6 Dec 2026).
insert into public.api_keys (key_name, key_value) values ('supplier_bill_auto_save', 'on')
on conflict (key_name) do update set key_value = 'on', updated_at = now();
