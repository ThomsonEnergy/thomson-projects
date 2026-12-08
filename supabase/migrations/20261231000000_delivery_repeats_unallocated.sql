-- Backlog item 129 parts 7 and 9 (owner, 8 Dec 2026).
-- 7. The same packing slip cannot be received twice: a delivery carries the paper's own key (docket
--    number, or invoice number with the "already supplied" figures) and the photo file's hash, and
--    po_receive_delivery refuses a paper already received from that supplier on any PO.
-- 9. Gear that arrived but nobody knows what it is for: a PO line can be arrived and not allocated.
--    It is on no stock count and no job's costs until a person sends it somewhere, and its PO does
--    not close (by itself or by hand) while it waits. Admin, Finance and Sales get a notification.
-- Safe to run twice.

-- ---------- 1. columns ----------
alter table public.po_deliveries add column if not exists paper_key text;
alter table public.po_deliveries add column if not exists file_hash text;
create index if not exists idx_po_deliveries_supplier_paper on public.po_deliveries(supplier_id, paper_key) where paper_key is not null;
create index if not exists idx_po_deliveries_supplier_file on public.po_deliveries(supplier_id, file_hash) where file_hash is not null;
create index if not exists idx_po_deliveries_supplier_fp on public.po_deliveries(supplier_id, fingerprint) where fingerprint is not null;
comment on column public.po_deliveries.paper_key is 'The paper''s own numbers (docket, or invoice plus already-supplied figures). The same key from the same supplier is the same paper.';
comment on column public.po_deliveries.file_hash is 'sha1 of the photo file: the same file picked again is caught before it is read.';

alter table public.purchase_order_line_items add column if not exists arrived_at timestamptz;
-- who: a plain id, not a second link to profiles (a second one breaks every embed between the two)
alter table public.purchase_order_line_items add column if not exists arrived_by uuid;
create index if not exists idx_po_line_items_unallocated on public.purchase_order_line_items(po_id) where arrived_at is not null and not received;
comment on column public.purchase_order_line_items.arrived_at is 'Arrived but not allocated (when not received): on no stock count and no job until a person sends it somewhere.';

-- ---------- 2. has this paper been received before? ----------
-- Returns { message, po_id } for the first time it was received, or null. Same supplier (or the same
-- PO when the supplier is not known, or anyone's when neither is: the photo file read before the
-- supplier is known): same paper key or same photo file at any time, or the same lines and
-- quantities in the last 60 days.
create or replace function public._po_delivery_seen(p_supplier uuid, p_po uuid, p_paper text, p_file text, p_fp text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('po_id', po.id, 'message',
           format('This delivery note was already received on PO %s by %s on %s. Nothing was received again.',
             po.po_number, coalesce(pr.full_name, 'someone'),
             to_char(d.created_at at time zone 'Australia/Sydney', 'FMDD Mon FMHH12:MI am')))
  from po_deliveries d
  join purchase_orders po on po.id = d.po_id
  left join profiles pr on pr.id = d.received_by
  where (case when p_supplier is not null then d.supplier_id = p_supplier when p_po is not null then d.po_id = p_po else true end)
    and ((p_paper is not null and d.paper_key = p_paper)
      or (p_file is not null and d.file_hash = p_file)
      or (p_fp is not null and d.fingerprint = p_fp and d.created_at > now() - interval '60 days'))
  order by d.created_at
  limit 1
$$;
revoke all on function public._po_delivery_seen(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public._po_delivery_seen(uuid, uuid, text, text, text) to service_role;

-- ---------- 3. a split piece keeps "arrived" ----------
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
      line_group, for_type, for_job_id, for_cost_centre_id, for_vehicle_id, price_pending, arrived_at, arrived_by)
  values (li.po_id, li.material_id, li.description, p_qty, li.unit_cost, auth.uid(), li.part_number, li.is_tool, li.tool_kind,
      coalesce(li.line_group, li.id), li.for_type, li.for_job_id, li.for_cost_centre_id, li.for_vehicle_id, li.price_pending, li.arrived_at, li.arrived_by)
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

-- ---------- 4. sending an unallocated line receives it there ----------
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
      if li.arrived_at is not null then
        -- item 129: arrived, not allocated. Sending it somewhere receives it there now.
        perform po_receive_line(v_target, 'planned', null);
      else
        perform _po_log('purchase_order', po.id, 'item_planned', format('%s x%s is for %s', li.description, _po_qty(v_qty), _po_place_label(v_dest, v_job, v_vehicle)));
      end if;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.po_lines_send(jsonb) from public, anon;
grant execute on function public.po_lines_send(jsonb) to authenticated;

-- ---------- 5. receiving a delivery: repeats refused, Don't know ----------
-- Receive a delivery: what a delivery note (or a person, with no note) says arrived.
-- p: { po_id, new_po: { supplier_id, description },
--      delivery: { docket_number, invoice_number, note_date, file_path, file_name, fingerprint, paper_key, file_hash, extracted },
--      lines: [{ line_id, qty, dest (job | warehouse | vehicle | unallocated), job_id, cost_centre_id, vehicle_id,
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
  v_paper text := nullif(d->>'paper_key', '');
  v_file text := nullif(d->>'file_hash', '');
  v_seen jsonb;
  v_unalloc integer := 0;
  r record;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Tick what arrived first.'; end if;
  perform set_config('teops.po_step', 'on', true);

  -- item 129: the same paper from the same supplier is never received twice, on any PO
  if p ? 'delivery' then
    v_seen := _po_delivery_seen(
      case when v_po_id is null then nullif(p->'new_po'->>'supplier_id', '')::uuid else (select supplier_id from purchase_orders where id = v_po_id) end,
      v_po_id, v_paper, v_file, v_fp);
    if v_seen is not null then raise exception '%', v_seen->>'message'; end if;
  end if;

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
    insert into po_deliveries (po_id, supplier_id, docket_number, invoice_number, note_date, file_path, file_name, fingerprint, paper_key, file_hash, extracted, received_by)
    values (po.id, po.supplier_id, nullif(d->>'docket_number', ''), nullif(d->>'invoice_number', ''), nullif(d->>'note_date', '')::date,
            nullif(d->>'file_path', ''), nullif(d->>'file_name', ''), v_fp, v_paper, v_file, d->'extracted', auth.uid())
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
    if li.arrived_at is not null then raise exception '% has already arrived and is waiting to be allocated. Reload the page.', li.description; end if;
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

    -- item 129: "Don't know". It has arrived, and waits on the PO for someone to send it somewhere.
    if v_dest = 'unallocated' and not (li.is_tool or po.po_kind = 'tools') then
      update purchase_order_line_items set arrived_at = now(), arrived_by = auth.uid(),
        for_type = null, for_job_id = null, for_cost_centre_id = null, for_vehicle_id = null where id = v_recv;
      perform _po_log('purchase_order', po.id, 'item_arrived', format('%s x%s arrived, not allocated yet%s', li.description, _po_qty(v_qty),
        case when v_qty < li.quantity then format(' (%s of %s, the rest back ordered)', _po_qty(v_qty), _po_qty(li.quantity)) else '' end));
      if v_delivery is not null then
        insert into po_delivery_lines (delivery_id, po_line_item_id, description, part_number, qty_ordered, qty_delivered, qty_backordered, sent_to)
        values (v_delivery, v_recv, coalesce(v_desc, li.description), coalesce(v_part, li.part_number), coalesce(v_ordered, li.quantity), v_qty, nullif(v->>'qty_backordered', '')::numeric, 'Not allocated');
      end if;
      v_unalloc := v_unalloc + 1;
      v_n := v_n + 1;
      continue;
    end if;
    if v_dest not in ('job', 'warehouse', 'vehicle') then v_dest := null; end if;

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
    update purchase_order_line_items set is_backordered = true where po_id = po.id and not received and not is_backordered and arrived_at is null;
    get diagnostics v_bo = row_count;
  end if;
  if v_delivery is not null then
    perform _po_log('purchase_order', po.id, 'delivery_received', format('Delivery note%s: %s line%s received%s', coalesce(' ' || nullif(d->>'docket_number', ''), ' for invoice ' || nullif(d->>'invoice_number', ''), ''),
      v_n, case when v_n = 1 then '' else 's' end, case when v_bo > 0 then format(', %s back ordered', v_bo) else '' end));
  end if;
  if v_unalloc > 0 then
    for r in select id from profiles where active and role in ('admin', 'finance', 'sales') loop
      perform create_notification(r.id, 'po_unallocated', format('Gear arrived, not allocated: PO %s', po.po_number),
        format('%s line%s from %s arrived and nobody knew where they go. Send them to a job or Stock.', v_unalloc, case when v_unalloc = 1 then '' else 's' end, coalesce(po.supplier_name, 'the supplier')),
        '/purchase-order.html?id=' || po.id, auth.uid(), 'po_unallocated:' || coalesce(v_delivery::text, po.id::text || ':' || now()::text));
    end loop;
  end if;
  perform _po_sync_received(po.id);
  v_closed := _po_auto_close(po.id);
  return jsonb_build_object('po_id', po.id, 'po_number', po.po_number, 'delivery_id', v_delivery, 'received', v_n - v_unalloc, 'unallocated', v_unalloc, 'backordered', v_bo, 'closed', v_closed);
end;
$$;
revoke all on function public.po_receive_delivery(jsonb) from public, anon;
grant execute on function public.po_receive_delivery(jsonb) to authenticated;

-- ---------- 6. closing by hand waits for unallocated gear ----------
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
    -- item 129: gear that arrived with no home keeps the PO open (and its bills unapproved)
    select string_agg(description || ' x' || _po_qty(quantity), ', ' order by created_at) into v_bo
      from purchase_order_line_items where po_id = po.id and arrived_at is not null and not received;
    if v_bo is not null then
      raise exception 'Arrived, not allocated: %. Send it to a job or Stock before closing PO %.', v_bo, po.po_number;
    end if;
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
