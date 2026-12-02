-- Item 121: Stock prices that keep themselves current, Add to Stock from every screen, and field
-- staff doing every purchase order step except closing one (owner, 30 Nov and 1 Dec 2026).
--
-- What was wrong (checked on production 30 Nov 2026): no supplier bill had moved a price since 5 Nov
-- because a bill line only priced a Stock item it was linked to at the moment of saving, and a PO
-- line that became a Stock item later (received to the Warehouse, or Add to Stock) never got the
-- bill's part number or that supplier's price. A cost typed on a PO went nowhere. A PO line had no
-- part number at all. A field staff login could not save a PO from a scanned receipt, and could close
-- a PO (which approves its bills).
--
-- One rule now, in material_supplier_price_set: a supplier's price lands on the item, with its part
-- number, from (1) a bill, (2) a price list, (3) a cost we type on a PO line or a one-off item.
--   1. purchase_order_line_items.part_number; supplier_price_items.last_bill_id; 'typed' as a source
--   2. _part_is_makers, _material_for_part
--   3. material_supplier_price_set (typed costs, the item's own part number, callable by the
--      database's own steps for any role)
--   4. supplier_bill_price_lines (lines find their Stock item through the PO line or the part number;
--      a part not in Stock is remembered per supplier)
--   5. trigger: a PO line that is or becomes a Stock item lands its bill price or its typed cost
--   6. trigger: an item given a part number picks up every supplier's remembered price
--   7. stock_item_from_line: Add to Stock from any typed line, any role
--   8. po_line_add_to_stock (any role, part number, no second item of the same name), po_lines_edit
--   9. po_line_delete, po_line_set_tool: any logged-in staff. po_set_closed: closing is Admin,
--      Finance and Sales only. supplier_bill_save_review, _po_line_autolink: part numbers.
--  10. stock_supplier_prices: each supplier's price for the pickers; supplier_names and
--      supplier_add_named: a field staff login can pick or name a supplier on a PO
--  11. job_material_costs: materials on a variation count in the job's cost
--  12. backfill: the bill lines missed since 5 Nov, and bill parts not in Stock remembered
-- Read only for prices already set: nothing here changes a cost price except step 12, which runs the
-- missed bill lines through the same 20% rule (a big move waits under Price lists, Changes made).

-- ---------------------------------------------------------------------------------------------------
-- 1. Schema
-- ---------------------------------------------------------------------------------------------------
alter table public.purchase_order_line_items add column if not exists part_number text;
alter table public.supplier_price_items add column if not exists last_bill_id uuid references public.supplier_bills(id) on delete set null;
create index if not exists supplier_price_items_last_bill_id_idx on public.supplier_price_items (last_bill_id);

alter table public.material_supplier_links drop constraint if exists material_supplier_links_source_check;
alter table public.material_supplier_links add constraint material_supplier_links_source_check
  check (last_cost_source is null or last_cost_source in ('price_list', 'bill', 'typed'));
alter table public.price_changes drop constraint if exists price_changes_source_check;
alter table public.price_changes add constraint price_changes_source_check check (source in ('price_list', 'bill', 'manual', 'typed'));

-- ---------------------------------------------------------------------------------------------------
-- 2. Part number helpers
-- ---------------------------------------------------------------------------------------------------
-- A maker's catalogue number (ADC916T, WPP1H-15V2) has a letter in it and is shared by every supplier
-- who sells the part. A short all-digit code (13350) is one supplier's own stock code: two suppliers
-- can use the same digits for different products, so it never becomes the item's own part number by
-- itself. It still sits on that supplier's link, where it matches that supplier's next bill or list.
create or replace function public._part_is_makers(p text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(length(_part_norm(p)) >= 4 and _part_norm(p) ~ '[a-z]', false);
$$;
revoke all on function public._part_is_makers(text) from public, anon;
grant execute on function public._part_is_makers(text) to authenticated, service_role;

-- Which Stock item a supplier's part number is, safest match first: that supplier's own link (their
-- code for it); a maker's number against any item's own part number; a supplier's own all-digit code
-- against an item's part number only when that supplier is the item's Buy from one; a barcode (8 or
-- more characters) exactly. So Solar Juice's 13350 never lands on another supplier's 13350.
-- Read by the scan panel and the bill reader too (granted): it returns an id, nothing else.
create or replace function public._material_for_part(p_supplier_id uuid, p_part text)
returns uuid language sql stable set search_path = public as $$
  select coalesce(
    (select k.material_id from material_supplier_links k
      where p_supplier_id is not null and k.supplier_id = p_supplier_id
        and _part_norm(p_part) is not null and _part_norm(k.part_number) = _part_norm(p_part)
      order by k.last_cost_at desc nulls last, k.material_id limit 1),
    (select m.id from materials m
      where _part_norm(p_part) is not null
        and ((_part_norm(m.part_number) = _part_norm(p_part) and (_part_is_makers(p_part) or (p_supplier_id is not null and m.supplier_id = p_supplier_id)))
          or (length(trim(p_part)) >= 8 and m.barcode = trim(p_part)))
      order by (m.barcode = trim(p_part)) desc nulls last, m.created_at limit 1));
$$;
revoke all on function public._material_for_part(uuid, text) from public, anon;
grant execute on function public._material_for_part(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- 3. One supplier's price for one item
-- ---------------------------------------------------------------------------------------------------
-- Same as migration 20261130000000 plus (item 121):
--  * source 'typed': a cost we typed on a PO line or a one-off item (p_from says where). Treated like
--    a price list price: a $0 item takes it, a move under 20% applies, 20% or more waits for a person.
--    The same price we already hold from that supplier changes nothing (its source and date stand, and
--    a cost set by hand is not undone). The 20% is measured from where a run of typed changes began;
--  * the item takes the part number when it has none and the number is a maker's (see 2);
--  * one open question per item and supplier: a price already waiting is not listed twice, and a newer
--    price from the same supplier replaces an older one still waiting;
--  * the database's own steps (a bill being saved, a PO line, Add to Stock) run it for any role by
--    setting teops.price_step for the transaction. A person calling it directly is still a pricing role.
drop function if exists public.material_supplier_price_set(uuid, uuid, numeric, text, text, text, uuid, uuid, uuid, boolean, numeric, text);
create or replace function public.material_supplier_price_set(
  p_material_id uuid, p_supplier_id uuid, p_cost numeric, p_source text,
  p_part_number text default null, p_description text default null,
  p_bill_id uuid default null, p_import_id uuid default null,
  p_price_item_id uuid default null, p_checked boolean default true,
  p_qty numeric default null, p_unit text default null, p_from text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m materials;
  s suppliers;
  v_key text;
  v_link material_supplier_links;
  v_new_link boolean := false;
  v_buy boolean := false;
  v_old numeric;
  v_pct numeric;
  v_apply boolean := false;
  v_from text;
  v_reason text;
  v_unit text := lower(trim(coalesce(p_unit, '')));
  v_per_drum boolean;
  v_cable_unknown boolean := false;
  v_part text := nullif(trim(coalesce(p_part_number, '')), '');
  v_base numeric;
  v_walked boolean := false;
  v_result jsonb := jsonb_build_object('applied', false, 'waiting', false);
begin
  if auth.uid() is not null and not is_pricing_role() and coalesce(current_setting('teops.price_step', true), '') <> 'on' then
    raise exception 'Only Admin, Finance or Sales can set prices.';
  end if;
  if p_source not in ('price_list', 'bill', 'typed') then raise exception 'Unknown price source.'; end if;
  if p_cost is null or p_cost <= 0 then return v_result; end if;
  select * into m from materials where id = p_material_id for update;
  if not found then raise exception 'Stock item not found.'; end if;
  select * into s from suppliers where id = p_supplier_id;
  if not found then raise exception 'Supplier not found.'; end if;
  p_cost := round(p_cost, 4);
  v_key := case when _part_norm(v_part) is not null then 'p:' || _part_norm(v_part)
                else 'd:' || trim(regexp_replace(lower(coalesce(nullif(p_description, ''), m.name)), '[^a-z0-9]+', ' ', 'g')) end;
  v_from := case p_source
    when 'bill' then 'bill ' || coalesce((select bill_number from supplier_bills where id = p_bill_id), '')
    when 'typed' then 'cost typed on ' || coalesce(nullif(trim(coalesce(p_from, '')), ''), 'a PO or invoice')
    else 'price list' end;

  -- cable: the price kept is per metre
  if m.kind = 'cable' and coalesce(m.pack_qty, 0) > 0 then
    if v_unit ~ '^(m|mt|mtr|mtrs|metre|metres|meter|meters|lm|/m|per m|per metre)$' then v_per_drum := false;
    elsif v_unit ~ '^(drum|drums|roll|rolls|coil|coils|reel|reels|each|ea|unit|units|pc|pcs)$' then v_per_drum := true;
    elsif p_qty is not null and p_qty >= m.pack_qty then v_per_drum := false;
    elsif p_qty is not null then v_per_drum := true;
    elsif p_source = 'bill' then v_per_drum := true;
    else v_cable_unknown := true; v_per_drum := p_cost >= 20; end if;
    if v_per_drum then p_cost := round(p_cost / m.pack_qty, 4); end if;
  end if;

  <<pricing>>
  begin
    select * into v_link from material_supplier_links where material_id = m.id and supplier_id = s.id for update;
    if not found then
      insert into material_supplier_links (material_id, supplier_id, item_key, part_number, supplier_description, confirmed_by, last_cost, last_cost_at, last_cost_source, last_bill_id)
      values (m.id, s.id, v_key, v_part, nullif(left(coalesce(p_description, ''), 500), ''), auth.uid(), p_cost, now(), p_source, p_bill_id)
      returning * into v_link;
      v_new_link := true;
    elsif p_source = 'typed' and v_link.last_cost is not null and abs(v_link.last_cost - p_cost) < 0.005 then
      -- the price we already hold from this supplier (the picker filled it in): only a missing part number
      -- is added. Our cost is left alone too: a cost set by hand is not undone by ordering at their price.
      if v_part is not null and v_link.part_number is null then
        update material_supplier_links set part_number = v_part, item_key = v_key where id = v_link.id;
      end if;
      exit pricing;
    else
      update material_supplier_links set
        item_key = case when v_key like 'p:%' then v_key else item_key end,
        part_number = coalesce(v_part, part_number),
        supplier_description = coalesce(nullif(left(coalesce(p_description, ''), 500), ''), supplier_description),
        last_cost = p_cost, last_cost_at = now(), last_cost_source = p_source, last_bill_id = coalesce(p_bill_id, last_bill_id)
      where id = v_link.id;
    end if;

    -- whose price is our cost price: the item's Buy from supplier, the first one to price it, or anyone
    -- while the item is still at $0 (a part added from site waits for its first price)
    v_old := coalesce(m.cost_price, 0);
    if m.supplier_id is null then
      update materials set supplier_id = s.id, supplier = s.name where id = m.id;
      v_buy := true;
    elsif m.supplier_id = s.id then
      v_buy := true;
    elsif v_old <= 0 then
      v_buy := true;
    end if;

    if not v_buy then
      if v_new_link or v_link.last_cost is null or abs(v_link.last_cost - p_cost) >= 0.005 then
        perform _po_log('material', m.id, 'supplier_price', format('%s: $%s from %s (we buy from %s at $%s)', s.name, to_char(p_cost, 'FM999G999G990D00'), v_from,
          coalesce((select name from suppliers where id = m.supplier_id), 'another supplier'), to_char(v_old, 'FM999G999G990D00')));
      end if;
      exit pricing;
    end if;
    if abs(p_cost - v_old) < 0.005 then exit pricing; end if;

    v_pct := case when v_old > 0 then round((p_cost - v_old) / v_old * 100, 1) end;
    -- typed costs are measured from where the run of typed changes started, so small steps cannot
    -- walk a price further than one step could (1000, 810, 660 ... each under 20% of the last)
    if p_source = 'typed' and v_old > 0 then
      select c.old_cost into v_base from price_changes c
       where c.material_id = m.id and c.status = 'applied' and c.source = 'typed' and c.old_cost > 0
         and c.created_at > coalesce((select max(x.created_at) from price_changes x
                                       where x.material_id = m.id and x.status in ('applied', 'undone') and x.source <> 'typed'), '-infinity')
       order by c.created_at limit 1;
      if v_base is not null and abs(p_cost - v_base) / v_base * 100 >= 20 then v_walked := true; end if;
    end if;
    if v_cable_unknown then
      v_reason := format('Cable: $%s on the %s read as per %s. Check it is per metre before applying', to_char(case when v_per_drum then p_cost * m.pack_qty else p_cost end, 'FM999G999G990D00'), v_from, case when v_per_drum then 'drum' else 'metre' end);
    elsif p_source = 'bill' and p_checked then
      v_apply := true; v_reason := format('What we paid on %s from %s', v_from, s.name);
    elsif v_old = 0 then
      v_apply := true; v_reason := format('First price, from %s''s %s', s.name, v_from);
    elsif abs(v_pct) < 20 and not v_walked then
      v_apply := true; v_reason := format('Small change (%s%s%%), applied automatically', case when v_pct > 0 then '+' else '' end, v_pct);
    elsif v_walked and abs(v_pct) < 20 then
      v_reason := format('Typed costs have moved this from $%s to $%s in steps (%s%s%% in all), %s, check before applying', to_char(v_base, 'FM999G999G990D00'), to_char(p_cost, 'FM999G999G990D00'),
        case when p_cost > v_base then '+' else '' end, round((p_cost - v_base) / v_base * 100, 1), v_from);
    else
      v_reason := format('Big change (%s%s%%)%s, check before applying', case when v_pct > 0 then '+' else '' end, v_pct,
        case p_source when 'bill' then ' on ' || v_from || ', saved with nobody looking' when 'typed' then ', ' || v_from else '' end);
    end if;
    if v_new_link and v_key like 'p:%' then v_reason := v_reason || format('. Linked by part number %s', v_part); end if;
    if m.kind = 'cable' and coalesce(m.pack_qty, 0) > 0 and not v_cable_unknown then v_reason := v_reason || case when v_per_drum then format(' (per drum of %sm, kept per metre)', _po_qty(m.pack_qty)) else ' (per metre)' end; end if;

    -- one open question per item and supplier: the same price already waiting is not asked again, and
    -- an older waiting price from this supplier is out of date now
    if not v_apply and exists (select 1 from price_changes c where c.material_id = m.id and c.supplier_id = s.id and c.status = 'waiting'
                                 and c.kind in ('price', 'match') and abs(c.new_cost - p_cost) < 0.005) then
      v_result := jsonb_build_object('applied', false, 'waiting', true);
      exit pricing;
    end if;
    update price_changes c set status = 'skipped', resolved_at = now(), reason = c.reason || '. Replaced by a newer price from ' || s.name
     where c.material_id = m.id and c.supplier_id = s.id and c.status = 'waiting' and c.kind in ('price', 'match');

    insert into price_changes (import_id, bill_id, source, supplier_price_item_id, material_id, supplier_id, kind, old_cost, new_cost, change_pct, old_name, new_name, reason, status, resolved_at, resolved_by)
    values (p_import_id, p_bill_id, p_source, p_price_item_id, m.id, s.id, case when v_new_link then 'match' else 'price' end, v_old, p_cost, v_pct, m.name,
            case when v_new_link then coalesce(nullif(p_description, ''), v_part, m.name) end, v_reason,
            case when v_apply then 'applied' else 'waiting' end, case when v_apply then now() end, case when v_apply then auth.uid() end);

    if v_apply then
      update materials set cost_price = p_cost where id = m.id;  -- trg_materials_price_fill clears needs_price and fills $0 lines
      perform _po_log('material', m.id, 'priced', format('Cost $%s -> $%s from %s''s %s%s', to_char(v_old, 'FM999G999G990D00'), to_char(p_cost, 'FM999G999G990D00'), s.name, v_from,
        case when m.kind = 'cable' then ' (per metre)' else '' end));
    end if;
    v_result := jsonb_build_object('applied', v_apply, 'waiting', not v_apply);
  end;

  -- The item takes a maker's part number when it has none, so the next bill or list from any supplier
  -- finds it (last, so this supplier's price is settled before trg_materials_part_prices brings the others)
  if _part_norm(m.part_number) is null and _part_is_makers(v_part)
     and not exists (select 1 from materials x where x.id <> m.id and _part_norm(x.part_number) = _part_norm(v_part)) then
    update materials set part_number = v_part where id = m.id;
    perform _po_log('material', m.id, 'part_number', format('Part number %s, from %s''s %s', v_part, s.name, v_from));
  end if;
  return v_result;
end;
$$;
revoke all on function public.material_supplier_price_set(uuid, uuid, numeric, text, text, text, uuid, uuid, uuid, boolean, numeric, text, text) from public, anon;
grant execute on function public.material_supplier_price_set(uuid, uuid, numeric, text, text, text, uuid, uuid, uuid, boolean, numeric, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- 4. A saved bill prices its lines
-- ---------------------------------------------------------------------------------------------------
-- Same as migration 20261130000000 plus (item 121):
--  * no role refusal: the functions that save a bill decide who may (a field staff login saving a PO
--    from a scanned receipt failed here). Nobody but a pricing role counts as "checked", so a move of
--    20% or more by anyone else waits for a person;
--  * a line with no Stock item takes its PO line's, else the one its part number points at;
--  * a part that is not in Stock is remembered for that supplier (supplier_price_items), so an item
--    added to Stock later starts with this price beside it.
create or replace function public.supplier_bill_price_lines(p_bill_id uuid, p_checked boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  b supplier_bills;
  l supplier_bill_line_items;
begin
  if auth.uid() is not null and not is_pricing_role() then p_checked := false; end if;
  select * into b from supplier_bills where id = p_bill_id;
  if not found then raise exception 'Bill not found.'; end if;
  if b.kind = 'credit_note' then return; end if;
  perform set_config('teops.price_step', 'on', true);

  update supplier_bill_line_items bl
     set material_id = coalesce((select pl.material_id from purchase_order_line_items pl where pl.id = bl.po_line_item_id and not coalesce(pl.is_tool, false)),
                                _material_for_part(b.supplier_id, bl.part_number))
   where bl.bill_id = b.id and bl.material_id is null and not _is_freight(bl.description)
     and (bl.po_line_item_id is not null or _part_norm(bl.part_number) is not null);

  for l in select * from supplier_bill_line_items where bill_id = b.id and material_id is not null and unit_cost > 0 and not _is_freight(description) order by created_at loop
    perform material_supplier_price_set(l.material_id, b.supplier_id, l.unit_cost, 'bill', l.part_number, l.description, b.id, null, null, p_checked, l.quantity, l.unit);
  end loop;

  insert into supplier_price_items (supplier_id, item_key, part_number, description, unit_cost, last_bill_id, last_seen_at)
  select distinct on (_part_norm(x.part_number))
         b.supplier_id, 'p:' || _part_norm(x.part_number), trim(x.part_number), left(x.description, 500), round(x.unit_cost, 4), b.id, now()
    from supplier_bill_line_items x
   where x.bill_id = b.id and x.material_id is null and x.unit_cost > 0 and _part_norm(x.part_number) is not null and not _is_freight(x.description)
   order by _part_norm(x.part_number), x.created_at desc
  on conflict (supplier_id, item_key) do update
     set previous_cost = case when supplier_price_items.unit_cost is distinct from excluded.unit_cost then supplier_price_items.unit_cost else supplier_price_items.previous_cost end,
         unit_cost = excluded.unit_cost, description = excluded.description, part_number = excluded.part_number,
         last_bill_id = excluded.last_bill_id, last_seen_at = excluded.last_seen_at;
end;
$$;
-- Run only by the functions that save a bill and by the bill reader (service role): a login calling it
-- directly could re-run an old bill's prices.
revoke all on function public.supplier_bill_price_lines(uuid, boolean) from public, anon, authenticated;
grant execute on function public.supplier_bill_price_lines(uuid, boolean) to service_role;

-- ---------------------------------------------------------------------------------------------------
-- 5. A PO line that is, or becomes, a Stock item
-- ---------------------------------------------------------------------------------------------------
-- Fires when a line is added with a Stock item, when a line becomes one (received to the Warehouse or
-- a van, Add to Stock, a bill review) and when its unit cost or part number is edited. The bill on
-- that line is what we paid; with no bill yet, the cost a person typed on the PO is that supplier's
-- price. It runs at the end of the step that changed the line (a deferred constraint trigger), so a
-- PO line and its bill line saved together are priced once, from the bill. A line added by the bill
-- reader (nobody logged in) sets no typed price: its bill prices it. Stock POs (gear pulled from the
-- Warehouse or a van, no supplier) and tools are left alone. A fault here never stops the PO being
-- saved: it is written to the PO's log instead.
create or replace function public.po_line_stock_price()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  bl record;
  v_became boolean;
begin
  if new.material_id is null or coalesce(new.is_tool, false) then return null; end if;
  v_became := tg_op = 'INSERT' or new.material_id is distinct from old.material_id;
  if not v_became and new.unit_cost is not distinct from old.unit_cost and new.part_number is not distinct from old.part_number then return null; end if;
  -- the line as it stands now (this runs after the whole step)
  select * into li from purchase_order_line_items where id = new.id;
  if not found or li.material_id is null or coalesce(li.is_tool, false) then return null; end if;
  select * into po from purchase_orders where id = li.po_id;
  if po.supplier_id is null or po.stock_source is not null or po.po_kind = 'tools' then return null; end if;
  begin
    perform set_config('teops.price_step', 'on', true);
    if v_became then
      update supplier_bill_line_items set material_id = li.material_id where po_line_item_id = li.id and material_id is null;
    end if;
    select l.unit_cost, l.part_number, l.description, l.quantity, l.unit, l.bill_id into bl
      from supplier_bill_line_items l join supplier_bills b on b.id = l.bill_id
     where l.po_line_item_id = li.id and b.supplier_id = po.supplier_id and b.kind is distinct from 'credit_note'
       and coalesce(l.resolution, '') <> 'denied' and l.unit_cost > 0
     order by b.bill_date desc nulls last, l.created_at desc limit 1;
    if found then
      if v_became then
        perform material_supplier_price_set(li.material_id, po.supplier_id, bl.unit_cost, 'bill', coalesce(nullif(trim(coalesce(bl.part_number, '')), ''), li.part_number),
          bl.description, bl.bill_id, null, null, is_pricing_role(), bl.quantity, bl.unit);
      end if;
    elsif coalesce(li.unit_cost, 0) > 0 and auth.uid() is not null then
      perform material_supplier_price_set(li.material_id, po.supplier_id, li.unit_cost, 'typed', li.part_number, li.description,
        null, null, null, false, li.quantity, null, po.po_number);
    end if;
  exception when others then
    perform _po_log('purchase_order', po.id, 'price_not_recorded', format('%s: the price was not put on the Stock item (%s)', li.description, sqlerrm));
  end;
  return null;
end;
$$;
revoke all on function public.po_line_stock_price() from public, anon, authenticated;

drop trigger if exists trg_po_line_stock_price on public.purchase_order_line_items;
create constraint trigger trg_po_line_stock_price after insert or update of material_id, unit_cost, part_number on public.purchase_order_line_items
  deferrable initially deferred for each row execute function public.po_line_stock_price();

-- ---------------------------------------------------------------------------------------------------
-- 6. An item given a part number picks up every supplier's remembered price
-- ---------------------------------------------------------------------------------------------------
-- supplier_price_items holds each supplier's list lines and (from 4) bill lines for parts that were
-- not in Stock. When an item is added with a part number, or given one, each supplier who has that
-- part is linked with their price, oldest first, unless that supplier already has a newer one.
create or replace function public.materials_part_prices()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r supplier_price_items;
  v_keys text[];
begin
  if _part_norm(new.part_number) is null then return null; end if;
  if tg_op = 'UPDATE' and _part_norm(new.part_number) is not distinct from _part_norm(old.part_number) then return null; end if;
  v_keys := array['p:' || _part_norm(new.part_number)];
  begin
    perform set_config('teops.price_step', 'on', true);
    for r in
      select spi.* from supplier_price_items spi
       where spi.item_key = any (v_keys) and spi.unit_cost > 0
         and (_part_is_makers(new.part_number) or spi.supplier_id = new.supplier_id)  -- an all-digit code: its own supplier only
         and not exists (select 1 from material_supplier_links k
                          where k.material_id = new.id and k.supplier_id = spi.supplier_id and k.last_cost_at >= spi.last_seen_at)
       order by spi.last_seen_at, spi.id
    loop
      perform material_supplier_price_set(new.id, r.supplier_id, r.unit_cost, case when r.last_bill_id is not null then 'bill' else 'price_list' end,
        r.part_number, r.description, r.last_bill_id, case when r.last_bill_id is null then r.last_import_id end, r.id, false);
    end loop;
  exception when others then
    perform _po_log('material', new.id, 'price_not_recorded', format('Supplier prices for part %s were not linked (%s)', new.part_number, sqlerrm));
  end;
  return null;
end;
$$;
revoke all on function public.materials_part_prices() from public, anon, authenticated;

drop trigger if exists trg_materials_part_prices on public.materials;
create trigger trg_materials_part_prices after insert or update of part_number on public.materials
  for each row execute function public.materials_part_prices();

-- ---------------------------------------------------------------------------------------------------
-- 7. Add to Stock from any typed line (any role)
-- ---------------------------------------------------------------------------------------------------
-- The one step behind "Add to Stock" on a line typed into a new PO, an invoice, a variation, a quote,
-- a supplier quote or a prebuild. p: { name, part_number, cost, supplier_id, quantity, per_drum, from }.
-- The item that part number or exact name already is comes back instead of a second one. A new item
-- is made at the typed cost (sell price at the company markup; $0 and "needs a price" with no cost).
-- With a supplier, the cost is kept as that supplier's price (source typed). per_drum: the line is a
-- PO line, so a cable's cost is per drum and is kept per metre.
create or replace function public.stock_item_from_line(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m materials;
  v_name text := nullif(trim(coalesce(p->>'name', '')), '');
  v_part text := nullif(trim(coalesce(p->>'part_number', '')), '');
  v_cost numeric := round(coalesce(nullif(p->>'cost', '')::numeric, 0), 4);
  v_supplier uuid := nullif(p->>'supplier_id', '')::uuid;
  v_qty numeric := nullif(p->>'quantity', '')::numeric;
  v_per_drum boolean := coalesce((p->>'per_drum')::boolean, false);
  v_from text := nullif(trim(coalesce(p->>'from', '')), '');
  v_id uuid;
  v_existed boolean := false;
  v_markup numeric;
  v_sname text;
  g jsonb;
  v_pack numeric;
  v_each numeric;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if v_name is null then raise exception 'Give the Stock item a name.'; end if;
  if v_cost < 0 then raise exception 'The cost cannot be below $0.'; end if;
  if v_supplier is not null then
    select name into v_sname from suppliers where id = v_supplier;
    if not found then raise exception 'Supplier not found.'; end if;
  end if;
  perform set_config('teops.price_step', 'on', true);

  v_id := _material_for_part(v_supplier, v_part);
  if v_id is null then select id into v_id from materials where lower(trim(name)) = lower(v_name) order by created_at limit 1; end if;
  if v_id is not null then
    v_existed := true;
    select * into m from materials where id = v_id for update;
    if _part_norm(m.part_number) is null and v_part is not null
       and not exists (select 1 from materials x where x.id <> m.id and _part_norm(x.part_number) = _part_norm(v_part)) then
      update materials set part_number = v_part where id = m.id;
    end if;
  else
    select coalesce(default_markup_percent, 45) into v_markup from company_settings where id = 1;
    -- the kind is worked out before the item is made (as _po_line_autolink does), so a cable's drum
    -- price is per metre from the start and nothing divides it a second time
    g := _stock_kind_guess(v_name, null);
    v_each := v_cost;
    if g->>'kind' = 'cable' then
      v_pack := coalesce((g->>'pack_qty')::numeric, 100);
      if v_per_drum then v_each := round(v_cost / v_pack, 4); end if;
    end if;
    insert into materials (name, part_number, supplier_id, supplier, cost_price, sell_price, needs_price, kind, pack_qty, pack_label, created_by)
    values (v_name, v_part, v_supplier, v_sname, v_each, round(v_each * (1 + coalesce(v_markup, 45) / 100), case when g->>'kind' = 'cable' then 4 else 2 end), v_each <= 0,
            g->>'kind', v_pack, g->>'pack_label', auth.uid())
    returning * into m;
    perform _po_log('material', m.id, 'created', format('Added to Stock from %s%s%s', coalesce(v_from, 'a typed line'),
      coalesce(' (part ' || v_part || ')', ''), case when v_cost <= 0 then ', needs a price' else '' end));
  end if;

  if v_supplier is not null and v_cost > 0 then
    perform material_supplier_price_set(m.id, v_supplier, v_cost, 'typed', v_part, v_name, null, null, null, false,
      case when v_per_drum then coalesce(v_qty, 1) else v_qty end, case when v_per_drum then null else 'm' end, v_from);
  end if;
  select * into m from materials where id = m.id;
  return jsonb_build_object('material_id', m.id, 'existed', v_existed, 'name', m.name, 'cost_price', m.cost_price, 'needs_price', coalesce(m.needs_price, false));
end;
$$;
revoke all on function public.stock_item_from_line(jsonb) from public, anon;
grant execute on function public.stock_item_from_line(jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 8. Add to Stock from a line already on a PO, and Edit the lines
-- ---------------------------------------------------------------------------------------------------
-- Same as migration 20261130000000 plus (item 121): any logged-in staff (a field staff login makes it
-- at the line's cost and the company markup, on the PO's supplier), a part number, and the item that
-- part number or exact name already is gets the line instead of a second item being made. The
-- supplier's price and part number land through trg_po_line_stock_price.
drop function if exists public.po_line_add_to_stock(uuid, text, text, uuid, numeric, numeric, numeric);
create or replace function public.po_line_add_to_stock(p_line_id uuid, p_name text, p_category text default null, p_supplier_id uuid default null,
  p_cost numeric default null, p_sell numeric default null, p_minimum numeric default 0, p_part_number text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  m materials;
  v_mat uuid;
  v_part text := nullif(trim(coalesce(p_part_number, '')), '');
  v_markup numeric;
  v_made boolean := false;
  g jsonb;
  v_per numeric := 1;
  v_line_cost numeric;
  i integer;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line_id for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  if li.material_id is not null then raise exception 'That line is already a Stock item.'; end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then raise exception 'Give the Stock item a name.'; end if;
  select * into po from purchase_orders where id = li.po_id;
  if li.is_tool or po.po_kind = 'tools' then raise exception '% is a tool: it goes in the Tools register, not Stock.', li.description; end if;
  v_part := coalesce(v_part, nullif(trim(coalesce(li.part_number, '')), ''));
  select coalesce(default_markup_percent, 45) into v_markup from company_settings where id = 1;
  if not is_pricing_role() then
    p_cost := li.unit_cost; p_sell := null; p_minimum := 0; p_category := null; p_supplier_id := po.supplier_id;
  end if;
  p_cost := coalesce(p_cost, li.unit_cost, 0);
  p_sell := coalesce(p_sell, round(p_cost * (1 + coalesce(v_markup, 45) / 100), 2));

  v_mat := _material_for_part(po.supplier_id, v_part);
  if v_mat is null then select id into v_mat from materials where lower(trim(name)) = lower(trim(p_name)) order by created_at limit 1; end if;
  if v_mat is not null then
    select * into m from materials where id = v_mat for update;
  else
    -- Made from the line first (its cost, per metre for a cable bought by the drum), so the PO's cost
    -- goes on the supplier's row as what we paid; the office's own cost and sell price go on after.
    g := _stock_kind_guess(trim(p_name), p_category);
    if g->>'kind' = 'cable' then v_per := coalesce((g->>'pack_qty')::numeric, 100); end if;
    v_line_cost := round(coalesce(li.unit_cost, 0) / v_per, 4);
    insert into materials (name, part_number, category, supplier_id, supplier, cost_price, sell_price, minimum_quantity, needs_price, kind, pack_qty, pack_label, created_by)
    values (trim(p_name), v_part, nullif(trim(coalesce(p_category, '')), ''), p_supplier_id,
            (select name from suppliers where id = p_supplier_id),
            v_line_cost, round(v_line_cost * (1 + coalesce(v_markup, 45) / 100), 4), coalesce(p_minimum, 0), v_line_cost <= 0,
            g->>'kind', case when g->>'kind' = 'cable' then v_per end, g->>'pack_label', auth.uid())
    returning * into m;
    v_mat := m.id;
    v_made := true;
  end if;

  update purchase_order_line_items set material_id = v_mat, part_number = v_part where id = li.id;
  if v_made then
    if po.supplier_id is not null and po.stock_source is null and coalesce(li.unit_cost, 0) > 0
       and not exists (select 1 from supplier_bill_line_items bl where bl.po_line_item_id = li.id) then
      perform set_config('teops.price_step', 'on', true);
      perform material_supplier_price_set(v_mat, po.supplier_id, li.unit_cost, 'typed', v_part, li.description, null, null, null, false, li.quantity, null, po.po_number);
    end if;
    update materials set cost_price = round(p_cost / v_per, 4), sell_price = round(p_sell / v_per, 4), needs_price = (p_cost <= 0) where id = v_mat;
    select * into m from materials where id = v_mat;
  end if;
  if li.received and li.destination_type in ('warehouse', 'vehicle') then
    if m.kind = 'cable' and coalesce(m.pack_qty, 0) > 0 then
      for i in 1..greatest(1, ceil(li.quantity)::integer) loop
        insert into material_units (material_id, location_type, vehicle_id, qty_left, pack_qty, po_line_item_id, created_by)
        values (v_mat, li.destination_type, li.destination_vehicle_id, m.pack_qty, m.pack_qty, li.id, auth.uid());
      end loop;
      perform _stock_adjust(v_mat, li.destination_type, li.destination_vehicle_id, ceil(li.quantity) * m.pack_qty);
    else
      perform _stock_adjust(v_mat, li.destination_type, li.destination_vehicle_id, li.quantity);
    end if;
  elsif li.received and li.destination_type = 'job' then
    update job_material_usage set material_id = v_mat where po_line_item_id = li.id and material_id is null;
  end if;

  perform _po_log('purchase_order', po.id, case when v_made then 'added_to_stock' else 'linked_to_stock' end,
    format(case when v_made then '%s added to Stock from PO %s' else '%s on PO %s set to the Stock item of that name or part number' end, m.name, po.po_number));
  perform _po_log('material', v_mat, case when v_made then 'created' else 'linked' end, format('%s PO %s%s',
    case when v_made then 'Added to Stock from' else 'A line on' end, po.po_number,
    case when li.received and li.destination_type in ('warehouse', 'vehicle')
      then format(' (%s already received to %s)', _po_qty(li.quantity), _po_place_label(li.destination_type, null, li.destination_vehicle_id)) else '' end));
  return v_mat;
end;
$$;
revoke all on function public.po_line_add_to_stock(uuid, text, text, uuid, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.po_line_add_to_stock(uuid, text, text, uuid, numeric, numeric, numeric, text) to authenticated;

-- Edit the lines on an open PO: names, quantities, unit costs, part numbers, in one step, all or
-- nothing, logged here (the page used to update row by row, pricing roles only). Any logged-in staff.
-- A received line keeps its quantity and cost: stock and the job's cost were set when it landed.
-- p_lines: [{ id, description, quantity, unit_cost, part_number }]. Returns how many lines changed.
create or replace function public.po_lines_edit(p_po_id uuid, p_lines jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  po purchase_orders;
  li purchase_order_line_items;
  v jsonb;
  v_desc text;
  v_qty numeric;
  v_cost numeric;
  v_part text;
  v_changes text[];
  v_text text;
  v_n integer := 0;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select * into po from purchase_orders where id = p_po_id for update;
  if not found then raise exception 'PO not found.'; end if;
  if po.closed_at is not null then raise exception 'PO % is closed. Ask Admin or Finance to reopen it first.', po.po_number; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'No lines to save.'; end if;
  for v in select * from jsonb_array_elements(p_lines) loop
    select * into li from purchase_order_line_items where id = nullif(v->>'id', '')::uuid and po_id = po.id for update;
    if not found then continue; end if;
    v_desc := coalesce(nullif(trim(coalesce(v->>'description', '')), ''), li.description);
    v_qty := coalesce(nullif(v->>'quantity', '')::numeric, li.quantity);
    v_cost := coalesce(nullif(v->>'unit_cost', '')::numeric, li.unit_cost, 0);
    v_part := case when v ? 'part_number' then nullif(trim(coalesce(v->>'part_number', '')), '') else li.part_number end;
    if li.received then v_qty := li.quantity; v_cost := coalesce(li.unit_cost, 0); end if;
    if v_qty <= 0 then raise exception '% needs a quantity above 0. Delete the line instead.', v_desc; end if;
    if v_cost < 0 then raise exception '% cannot cost less than $0.', v_desc; end if;
    v_changes := '{}';
    if v_desc is distinct from li.description then v_changes := v_changes || format('name "%s" to "%s"', li.description, v_desc); end if;
    if v_qty is distinct from li.quantity then v_changes := v_changes || format('qty %s to %s', _po_qty(li.quantity), _po_qty(v_qty)); end if;
    if abs(v_cost - coalesce(li.unit_cost, 0)) >= 0.005 then
      v_changes := v_changes || format('cost $%s to $%s', to_char(coalesce(li.unit_cost, 0), 'FM999G999G990D00'), to_char(v_cost, 'FM999G999G990D00'));
    end if;
    if v_part is distinct from li.part_number then v_changes := v_changes || format('part number %s', coalesce(v_part, 'removed')); end if;
    if coalesce(array_length(v_changes, 1), 0) = 0 then continue; end if;
    update purchase_order_line_items set description = v_desc, quantity = v_qty, unit_cost = v_cost, part_number = v_part where id = li.id;
    v_text := format('PO %s: %s %s', po.po_number, v_desc, array_to_string(v_changes, ', '));
    perform _po_log('purchase_order', po.id, 'po_item_edited', v_text);
    if po.project_id is not null then perform _po_log('project', po.project_id, 'po_item_edited', v_text); end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.po_lines_edit(uuid, jsonb) from public, anon;
grant execute on function public.po_lines_edit(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 9. Who may do what on a PO (owner, 1 Dec 2026: field staff do everything except close)
-- ---------------------------------------------------------------------------------------------------
-- Each of these is its latest definition with only the lines marked "item 121" changed.

-- Deleting a line: any logged-in staff (was Admin, Finance, Sales).
create or replace function public.po_line_delete(p_line_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_bill text;
  v_text text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;  -- item 121: any logged-in staff
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line_id for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  select * into po from purchase_orders where id = li.po_id for update;
  if po.closed_at is not null then raise exception 'PO % is closed. Reopen it first.', po.po_number; end if;

  select coalesce(case when b.kind = 'credit_note' then 'credit note ' else 'bill ' end || nullif(b.bill_number, ''), 'a bill') into v_bill
    from supplier_bill_line_items bl join supplier_bills b on b.id = bl.bill_id
    where bl.po_line_item_id = li.id
    order by b.bill_date desc nulls last limit 1;
  if found then
    raise exception '% is charged on %, so it stays on the PO. If that bill is wrong, remove or move the bill first.', li.description, v_bill;
  end if;

  if li.received then perform po_undo_receive(li.id, 'deleted from the PO'); end if;
  if exists (select 1 from job_material_usage where po_line_item_id = li.id) then
    raise exception '% still has costs on a job. Check that job''s materials first.', li.description;
  end if;

  delete from purchase_order_line_items where id = li.id;

  v_text := format('%s x%s ($%s each) deleted from the PO', li.description, _po_qty(li.quantity), to_char(coalesce(li.unit_cost, 0), 'FM999G999G990D00'));
  perform _po_log('purchase_order', po.id, 'po_item_deleted', v_text);
  if po.project_id is not null then
    perform _po_log('project', po.project_id, 'po_item_deleted', format('PO %s: %s', po.po_number, v_text));
  end if;
end;
$$;
revoke execute on function public.po_line_delete(uuid) from public, anon;
grant execute on function public.po_line_delete(uuid) to authenticated;

-- Marking a line as a tool: any logged-in staff (was Admin, Finance, Sales).
create or replace function public.po_line_set_tool(p_line_id uuid, p_is_tool boolean, p_kind text default 'tool'::text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_vehicle uuid;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;  -- item 121: any logged-in staff
  perform set_config('teops.po_step', 'on', true);
  select * into li from purchase_order_line_items where id = p_line_id for update;
  if not found then raise exception 'That line no longer exists.'; end if;
  select * into po from purchase_orders where id = li.po_id;
  if po.closed_at is not null then raise exception 'This PO is closed. Reopen it first.'; end if;
  if p_is_tool and coalesce(p_kind, 'tool') not in ('tool', 'perishable') then raise exception 'Tool or perishable?'; end if;
  if li.received then
    v_vehicle := li.destination_vehicle_id;
    perform _po_line_take_back(li.id, li.quantity);
    update purchase_order_line_items set is_tool = p_is_tool, tool_kind = case when p_is_tool then coalesce(p_kind, 'tool') end, received = false where id = li.id;
    if p_is_tool then
      perform _po_line_land(li.id, 'tools', null, v_vehicle, null, false);
    else
      perform _po_line_land(li.id, case when po.project_id is not null then 'job' when v_vehicle is not null then 'vehicle' else 'warehouse' end, po.project_id, v_vehicle, po.cost_centre_id, false);
    end if;
  else
    update purchase_order_line_items set is_tool = p_is_tool, tool_kind = case when p_is_tool then coalesce(p_kind, 'tool') end where id = li.id;
  end if;
  perform _po_log('purchase_order', po.id, 'line_tool', format('%s x%s marked %s', li.description, _po_qty(li.quantity), case when p_is_tool then 'a ' || coalesce(p_kind, 'tool') || ' (goes to the Tools register, not the job or stock)' else 'not a tool' end));
  if po.project_id is not null then perform _po_log('project', po.project_id, 'po_line_tool', format('PO %s: %s marked %s', po.po_number, li.description, case when p_is_tool then 'a tool, off this job''s costs' else 'not a tool, costed to this job' end)); end if;
  perform _po_sync_received(po.id);
end;
$$;
revoke execute on function public.po_line_set_tool(uuid, boolean, text) from public, anon;
grant execute on function public.po_line_set_tool(uuid, boolean, text) to authenticated;

-- Closing a PO approves its bills for payment: Admin, Finance and Sales only (it had no role check,
-- so a field staff login could close one). Reopening stays Admin and Finance.
create or replace function public.po_set_closed(p_po_id uuid, p_closed boolean, p_note text default null, p_cancel_backorders boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  po purchase_orders;
  v_open text;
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
    select string_agg(description || ' x' || _po_qty(quantity), ', ' order by created_at) into v_open
      from purchase_order_line_items where po_id = po.id and not received and not is_backordered;
    if v_open is not null then
      raise exception 'Not received yet: %. Receive it, mark it back ordered, or move it off the PO before closing.', v_open;
    end if;
    select count(*), string_agg(description || ' x' || _po_qty(quantity), ', ' order by created_at) into v_bo_n, v_bo
      from purchase_order_line_items where po_id = po.id and not received and is_backordered;
    if v_bo_n > 0 then
      if not coalesce(p_cancel_backorders, false) then
        raise exception 'Back ordered: %. Wait for it, or close now and cancel it off the PO.', v_bo;
      end if;
      -- bill lines that pointed at a cancelled line come off it first (F12); they show red until a person decides
      -- their bills are not approved by this close (the line is red): they wait for a person to decide
      with unlinked as (
        update supplier_bill_line_items set po_line_item_id = null, flag_reason = coalesce(flag_reason, 'Back order cancelled off ' || po.po_number)
          where po_line_item_id in (select id from purchase_order_line_items where po_id = po.id and not received and is_backordered)
          returning bill_id)
      update supplier_bills set check_status = 'problems'
        where id in (select bill_id from unlinked) and not paid;
      delete from purchase_order_line_items where po_id = po.id and not received and is_backordered;
      perform _po_log('purchase_order', po.id, 'backorders_cancelled', format('Back ordered lines cancelled off PO %s at close: %s', po.po_number, v_bo));
      if po.project_id is not null then perform _po_log('project', po.project_id, 'po_backorders_cancelled', format('PO %s: back ordered lines cancelled at close: %s', po.po_number, v_bo)); end if;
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

-- Saving a bill from the review screen or a scanned receipt: "add it to Stock" on a line works for any
-- role who may save (a field staff login saving its own scanned PO), and never makes a second item
-- for a part number or name already in Stock.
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
    select (po_type = 'open' and closed_at is null), po_number into v_po_open, v_po_number from purchase_orders where id = v_po_id and supplier_id = s.id;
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

-- A line received to the Warehouse or a van with no Stock item: the item its part number points at
-- first, then the item of exactly that name, else a new one.
create or replace function public._po_line_autolink(p_line uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_mat uuid;
  v_markup numeric;
  g jsonb;
  v_cost numeric;
  v_pack numeric;
begin
  select * into li from purchase_order_line_items where id = p_line;
  if li.material_id is not null then return li.material_id; end if;
  select * into po from purchase_orders where id = li.po_id;
  -- item 121: the item its own bill line is already on, then the one its part number points at
  select bl.material_id into v_mat from supplier_bill_line_items bl where bl.po_line_item_id = li.id and bl.material_id is not null order by bl.created_at limit 1;
  if v_mat is null then v_mat := _material_for_part(po.supplier_id, li.part_number); end if;
  if v_mat is null then select id into v_mat from materials where lower(trim(name)) = lower(trim(li.description)) order by created_at limit 1; end if;
  if v_mat is null then
    select coalesce(default_markup_percent, 45) into v_markup from company_settings where id = 1;
    g := _stock_kind_guess(li.description, null);
    v_cost := coalesce(li.unit_cost, 0);
    if g->>'kind' = 'cable' then
      v_pack := coalesce((g->>'pack_qty')::numeric, 100);
      v_cost := round(v_cost / v_pack, 4);
    end if;
    insert into materials (name, supplier_id, supplier, cost_price, sell_price, needs_price, kind, pack_qty, pack_label, created_by)
    values (trim(li.description), po.supplier_id, po.supplier_name, v_cost, round(v_cost * (1 + v_markup / 100), 2), v_cost <= 0,
            g->>'kind', v_pack, g->>'pack_label', auth.uid())
    returning id into v_mat;
    perform _po_log('material', v_mat, 'created', format('Added to Stock when PO %s was received%s', po.po_number, case when v_cost <= 0 then ', needs a price' else '' end));
    perform _po_log('purchase_order', po.id, 'added_to_stock', format('%s added to Stock so the count moves', trim(li.description)));
  else
    perform _po_log('purchase_order', po.id, 'linked_to_stock', format('%s linked to the Stock item of that name', trim(li.description)));
  end if;
  update purchase_order_line_items set material_id = v_mat where id = li.id;
  return v_mat;
end;
$$;
revoke all on function public._po_line_autolink(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 10. Each supplier's price, for the pickers
-- ---------------------------------------------------------------------------------------------------
-- material_supplier_links is readable by pricing roles only; the pickers on a PO are used by everyone
-- (who already read materials.cost_price), so they read each supplier's last price through this.
create or replace function public.stock_supplier_prices()
returns table (material_id uuid, supplier_id uuid, supplier_name text, part_number text, last_cost numeric, last_cost_at timestamptz, last_cost_source text)
language sql stable security definer set search_path = public as $$
  select k.material_id, k.supplier_id, s.name, k.part_number, k.last_cost, k.last_cost_at, k.last_cost_source
    from material_supplier_links k join suppliers s on s.id = k.supplier_id
   where (select auth.uid()) is not null and k.last_cost is not null;
$$;
revoke all on function public.stock_supplier_prices() from public, anon;
grant execute on function public.stock_supplier_prices() to authenticated;

-- The Create PO panels are used by everyone, but suppliers is readable by pricing roles only (it holds
-- bank details), so a field staff login saw no suppliers and could not order from one. These two give
-- any logged-in user the names to pick from, and a way to name a supplier that is not there yet: the
-- supplier of that name if there is one, else a new one marked for the office to review.
create or replace function public.supplier_names()
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name from suppliers s where (select auth.uid()) is not null order by s.name;
$$;
revoke all on function public.supplier_names() from public, anon;
grant execute on function public.supplier_names() to authenticated;

create or replace function public.supplier_add_named(p_name text, p_email text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if v_name is null then raise exception 'Give the supplier a name.'; end if;
  if length(v_name) > 200 then raise exception 'That supplier name is too long.'; end if;
  select s.id into v_id from suppliers s where lower(trim(s.name)) = lower(v_name) order by s.created_at limit 1;
  if v_id is not null then return v_id; end if;
  insert into suppliers (name, contact_email, contact_phone, needs_review, created_from)
  values (v_name, nullif(trim(coalesce(p_email, '')), ''), nullif(trim(coalesce(p_phone, '')), ''), not is_pricing_role(), 'po')
  returning id into v_id;
  perform _po_log('supplier', v_id, 'created', format('Supplier %s added from a purchase order%s', v_name, case when is_pricing_role() then '' else ', to be checked by the office' end));
  return v_id;
end;
$$;
revoke all on function public.supplier_add_named(text, text, text) from public, anon;
grant execute on function public.supplier_add_named(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 11. Materials on a variation count in the job's cost
-- ---------------------------------------------------------------------------------------------------
-- Same as migration 20261225000000 plus the rows on a do-and-charge variation (job_variation_materials),
-- which were in no cost figure until the variation was billed: a Stock item at its cost price (it came
-- off the Warehouse count when it was added; once the variation is billed, bill-variations writes its
-- usage row and that is what counts, so it is never in twice), a prebuild at its material components'
-- cost, and a one-off item ("+ Other item") at the cost typed. They sit on the variation's own stage.
-- Stock items and prebuilds are in costed, one-off items in one_off. No such rows on production, 1 Dec 2026.
create or replace function public.job_material_costs(p_project_ids uuid[])
returns table (
  project_id uuid,
  cost_centre_id uuid,
  costed numeric,
  one_off numeric,
  sm8 numeric,
  materials numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with stages as (
    select c.project_id, c.id as cost_centre_id, coalesce(c.sm8_material_cost, 0) as amount
      from cost_centres c
     where c.project_id = any (p_project_ids)
  ),
  variation as (
    select vm.project_id, e.cost_centre_id,
           sum(case when vm.kind = 'material' and e.status <> 'billed' then vm.quantity * coalesce(m.cost_price, 0)
                    when vm.kind = 'prebuild' then vm.quantity * coalesce((select sum(pc.quantity * coalesce(pc.unit_cost, 0)) from prebuild_components pc
                                                                             where pc.prebuild_id = vm.prebuild_id and pc.item_type = 'material'), 0)
                    else 0 end) as costed,
           sum(case when vm.kind = 'other' then vm.quantity * coalesce(vm.other_unit_cost, 0) else 0 end) as one_off
      from job_variation_materials vm
      join job_variation_entries e on e.id = vm.variation_id
      left join materials m on m.id = vm.material_id
     where vm.project_id = any (p_project_ids)
     group by vm.project_id, e.cost_centre_id
  ),
  used as (
    select x.project_id, x.cost_centre_id, sum(x.amount) as amount
      from (
        select u.project_id, u.cost_centre_id, u.quantity * coalesce(u.unit_cost, 0) as amount
          from job_material_usage u
         where u.project_id = any (p_project_ids)
        union all
        select v.project_id, v.cost_centre_id, v.costed from variation v
      ) x
     group by x.project_id, x.cost_centre_id
  ),
  typed as (
    select x.project_id, x.cost_centre_id, sum(x.amount) as amount
      from (
        select i.project_id, li.cost_centre_id, li.quantity * coalesce(li.unit_cost, 0) as amount
          from invoice_line_items li
          join invoices i on i.id = li.invoice_id
         where i.project_id = any (p_project_ids) and li.kind = 'custom'
        union all
        select v.project_id, v.cost_centre_id, v.one_off from variation v
      ) x
     group by x.project_id, x.cost_centre_id
  ),
  keys as (
    select s.project_id, s.cost_centre_id from stages s
    union
    select u.project_id, u.cost_centre_id from used u
    union
    select t.project_id, t.cost_centre_id from typed t
  ),
  figures as (
    select k.project_id,
           k.cost_centre_id,
           coalesce(u.amount, 0) as costed,
           coalesce(t.amount, 0) as one_off,
           coalesce(s.amount, 0) as sm8
      from keys k
      left join stages s on s.project_id = k.project_id and s.cost_centre_id is not distinct from k.cost_centre_id
      left join used u on u.project_id = k.project_id and u.cost_centre_id is not distinct from k.cost_centre_id
      left join typed t on t.project_id = k.project_id and t.cost_centre_id is not distinct from k.cost_centre_id
  )
  select f.project_id,
         f.cost_centre_id,
         f.costed,
         f.one_off,
         f.sm8,
         f.costed + f.one_off
           + case when f.sm8 > 0
                   and row_number() over (partition by f.project_id order by (f.sm8 > 0) desc, f.cost_centre_id) = 1
                  then greatest(0, sum(f.sm8) over (partition by f.project_id)
                                   - sum(f.costed + f.one_off) over (partition by f.project_id))
                  else 0 end
    from figures f
   where (select is_pricing_role());
$$;
revoke execute on function public.job_material_costs(uuid[]) from public, anon;
grant execute on function public.job_material_costs(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- 12. Backfill
-- ---------------------------------------------------------------------------------------------------
-- (a) Bill lines whose PO line is a Stock item today but which were saved before it was one (7 lines
--     on 4 bills on production, 1 Dec 2026): the line is set to the item and the bill's price and part
--     number go through the rule, oldest bill first, as if saved with nobody looking (a move of 20% or
--     more waits under Price lists, Changes made).
-- (b) Bill lines for parts that are not in Stock (43 on production): remembered per supplier, so an
--     item added later starts with that price. A price list line for the same part is left alone.
do $$
declare
  r record;
begin
  perform set_config('teops.price_step', 'on', true);
  for r in
    select l.id, pl.material_id, b.supplier_id, l.unit_cost, l.part_number, l.description, b.id as bill_id, l.quantity, l.unit
      from supplier_bill_line_items l
      join supplier_bills b on b.id = l.bill_id
      join purchase_order_line_items pl on pl.id = l.po_line_item_id
     where l.material_id is null and pl.material_id is not null and not coalesce(pl.is_tool, false)
       and b.kind is distinct from 'credit_note' and coalesce(l.resolution, '') <> 'denied' and not _is_freight(l.description)
     order by b.bill_date nulls first, l.created_at
  loop
    update supplier_bill_line_items set material_id = r.material_id where id = r.id;
    if r.unit_cost > 0 then
      perform material_supplier_price_set(r.material_id, r.supplier_id, r.unit_cost, 'bill', r.part_number, r.description, r.bill_id, null, null, false, r.quantity, r.unit);
    end if;
  end loop;
end $$;

insert into supplier_price_items (supplier_id, item_key, part_number, description, unit_cost, last_bill_id, last_seen_at)
select distinct on (b.supplier_id, _part_norm(l.part_number))
       b.supplier_id, 'p:' || _part_norm(l.part_number), trim(l.part_number), left(l.description, 500), round(l.unit_cost, 4), b.id, coalesce(b.bill_date::timestamptz, l.created_at)
  from supplier_bill_line_items l
  join supplier_bills b on b.id = l.bill_id
 where l.material_id is null and l.unit_cost > 0 and _part_norm(l.part_number) is not null
   and b.kind is distinct from 'credit_note' and not _is_freight(l.description)
 order by b.supplier_id, _part_norm(l.part_number), b.bill_date desc nulls last, l.created_at desc
on conflict (supplier_id, item_key) do nothing;
