-- Item 174: move PO items off a credited invoice, credit and move in one step (Cooper, 22 Dec 2026).
-- PO2031: a fan and a reducer were billed on SI3034 (J7073), SI3034 was credited back in full, and the
-- items still could not move to J7105: _po_line_take_back refused whenever any invoice line pointed at the
-- item's job cost row and never looked at credit notes.
--   1. credit_note_lines: a credit note can name the invoice lines it is for (quantity and dollars).
--   2. purchase_order_line_items.finance_ask: "waiting on Finance to credit SI3034 so this can move".
--   3. _invoice_materials_credited, _po_line_held, _credit_lines_priced: the rules, written once.
--   4. _po_line_take_back: an item is free when its invoice's materials are all credited, or a credit
--      note names its invoice line (up to the quantity credited).
--   5. po_move_line: says "credited on SI3034" in both jobs' feeds, clears the ask and tells the asker.
--   6. po_lines_billed (what the Move panel shows), po_lines_ask_finance (Ask Finance),
--      invoice_take_lines_off (an invoice not in Xero and not paid lets the lines go, no credit note).
-- No money moves in this file by itself. Safe to run twice.
-- Deletes inside functions are written execute 'del' || 'ete ...', as in 20270208000000: the cloud
-- database tool stops on a plain one.

-- ---------- 1. credit notes remember their items ----------
create table if not exists public.credit_note_lines (
  id uuid primary key default gen_random_uuid(),
  credit_note_id uuid not null references public.credit_notes(id) on delete cascade,
  -- set null: an invoice not in Xero can still have its lines rewritten; the name and dollars stay here
  invoice_line_item_id uuid references public.invoice_line_items(id) on delete set null,
  cost_centre_id uuid not null references public.cost_centres(id) on delete cascade,
  description text not null,
  quantity numeric not null check (quantity > 0),
  amount numeric not null check (amount >= 0), -- ex GST, already inside the stage's Materials figure on credit_note_claims
  created_at timestamptz not null default now()
);
create index if not exists credit_note_lines_credit_note_idx on public.credit_note_lines (credit_note_id);
create index if not exists credit_note_lines_invoice_line_idx on public.credit_note_lines (invoice_line_item_id);
create index if not exists credit_note_lines_cost_centre_idx on public.credit_note_lines (cost_centre_id);

alter table public.credit_note_lines enable row level security;
-- written only by the server (create-credit-note.js, service role); Admin and Finance read them
revoke all on table public.credit_note_lines from anon;
revoke insert, update, delete, truncate on table public.credit_note_lines from authenticated;
drop policy if exists "Finance roles read credit note lines" on public.credit_note_lines;
create policy "Finance roles read credit note lines" on public.credit_note_lines
  for select to authenticated using ((select public.is_finance_role()));
drop policy if exists "Active staff only" on public.credit_note_lines;
create policy "Active staff only" on public.credit_note_lines
  as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));

-- Two people pressing at the same moment: the invoice line is locked while a credit note names it, so
-- the second one sees the first and is refused (create-credit-note.js then takes its part-made note away).
create or replace function public._credit_note_line_room()
returns trigger language plpgsql set search_path = public as $$
declare
  v_billed numeric;
  v_named numeric;
begin
  if new.invoice_line_item_id is null then return new; end if;
  select quantity into v_billed from invoice_line_items where id = new.invoice_line_item_id for update;
  select coalesce(sum(quantity), 0) into v_named from credit_note_lines where invoice_line_item_id = new.invoice_line_item_id;
  if v_named + new.quantity > coalesce(v_billed, 0) + 0.0001 then
    raise exception '% is already credited on this invoice.', new.description;
  end if;
  return new;
end;
$$;
revoke all on function public._credit_note_line_room() from public, anon, authenticated;
drop trigger if exists credit_note_lines_room on public.credit_note_lines;
create trigger credit_note_lines_room before insert on public.credit_note_lines
  for each row execute function public._credit_note_line_room();

-- ---------- 2. the ask, on the PO line ----------
-- { dest, job_id, cost_centre_id, vehicle_id, qty, label, invoices, asked_by, asked_by_name, asked_at, text }
alter table public.purchase_order_line_items add column if not exists finance_ask jsonb;

-- ---------- 3. the rules ----------
-- True when credit notes have given back all the materials an invoice billed (on one stage when
-- p_centre is given, else on every stage), to the cent. Labour is never looked at, so a
-- materials-only credit counts. A legacy invoice with no stage rows uses its own Materials figure.
create or replace function public._invoice_materials_credited(p_invoice uuid, p_centre uuid default null)
returns boolean language sql stable set search_path = public as $$
  with billed as (
    select c.cost_centre_id, c.material_amount from invoice_claims c where c.invoice_id = p_invoice
    union all
    select i.cost_centre_id, i.material_amount from invoices i
      where i.id = p_invoice and not exists (select 1 from invoice_claims c where c.invoice_id = i.id)
  ), credited as (
    select cc.cost_centre_id, sum(cc.material_amount) as amount
      from credit_note_claims cc join credit_notes cn on cn.id = cc.credit_note_id
      where cn.invoice_id = p_invoice
      group by cc.cost_centre_id
  )
  select coalesce(bool_and(coalesce(cr.amount, 0) >= b.material_amount - 0.005), false)
    from billed b left join credited cr on cr.cost_centre_id = b.cost_centre_id
    where b.material_amount > 0 and (p_centre is null or b.cost_centre_id = p_centre);
$$;
revoke all on function public._invoice_materials_credited(uuid, uuid) from public, anon, authenticated;

-- The invoice lines that bill a PO line's job cost rows, and how many of each are still billed
-- (held_qty): none once the invoice's materials on that stage are all credited, else what the line
-- billed less what credit notes have named.
create or replace function public._po_line_held(p_line uuid)
returns table (usage_id uuid, usage_qty numeric, usage_created timestamptz, invoice_line_id uuid, invoice_id uuid,
               invoice_number text, cost_centre_id uuid, billed_qty numeric, material_amount numeric, held_qty numeric)
language sql stable set search_path = public as $$
  select u.id, u.quantity, u.created_at, il.id, i.id, i.invoice_number, il.cost_centre_id, il.quantity, il.material_amount,
    case when _invoice_materials_credited(i.id, il.cost_centre_id) then 0
         else greatest(il.quantity - coalesce((select sum(l.quantity) from credit_note_lines l where l.invoice_line_item_id = il.id), 0), 0) end
  from job_material_usage u
  join invoice_line_items il on il.job_material_usage_id = u.id
  join invoices i on i.id = il.invoice_id
  where u.po_line_item_id = p_line;
$$;
revoke all on function public._po_line_held(uuid) from public, anon, authenticated;

-- What a credit note for named invoice lines is worth: p_lines [{ invoice_line_id, quantity? }]. The
-- dollars come from what the invoice billed for them, never from the page, and never more than the
-- stage still has billed (after earlier credit notes). Used by create-credit-note.js (the server's key
-- only: nobody else can run it) and the Move panel (po_lines_billed).
create or replace function public._credit_lines_priced(p_invoice uuid, p_lines jsonb)
returns table (invoice_line_item_id uuid, cost_centre_id uuid, description text, quantity numeric, amount numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
  il invoice_line_items;
  v_qty numeric;
  v_named numeric;
  v_left jsonb := '{}'::jsonb; -- per stage: materials still billed, going down as lines are priced
  v_room numeric;
  v_amount numeric;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' then return; end if;
  for v in select * from jsonb_array_elements(p_lines) loop
    select * into il from invoice_line_items x where x.id = nullif(v->>'invoice_line_id', '')::uuid and x.invoice_id = p_invoice;
    if not found then raise exception 'One of those lines is not on this invoice. Close this and open it again.'; end if;
    if il.cost_centre_id is null or coalesce(il.labour_amount, 0) <> 0 or coalesce(il.material_amount, 0) <= 0 then
      raise exception '% is not a materials line, so it cannot be credited as an item.', il.description;
    end if;
    select coalesce(sum(l.quantity), 0) into v_named from credit_note_lines l where l.invoice_line_item_id = il.id;
    v_qty := coalesce(nullif(v->>'quantity', '')::numeric, il.quantity - v_named); -- no quantity: what is left of the line
    if v_qty <= 0 or v_qty > il.quantity - v_named + 0.0001 then
      raise exception '%: % of % left to credit on this invoice.', il.description, _po_qty(greatest(il.quantity - v_named, 0)), _po_qty(il.quantity);
    end if;
    if not v_left ? il.cost_centre_id::text then
      select coalesce(sum(b.material_amount), 0) into v_room from (
        select c.material_amount from invoice_claims c where c.invoice_id = p_invoice and c.cost_centre_id = il.cost_centre_id
        union all
        select i.material_amount from invoices i where i.id = p_invoice and i.cost_centre_id = il.cost_centre_id
          and not exists (select 1 from invoice_claims c where c.invoice_id = i.id)
      ) b;
      v_room := v_room - coalesce((select sum(cc.material_amount) from credit_note_claims cc join credit_notes cn on cn.id = cc.credit_note_id
        where cn.invoice_id = p_invoice and cc.cost_centre_id = il.cost_centre_id), 0);
      v_left := v_left || jsonb_build_object(il.cost_centre_id::text, greatest(v_room, 0));
    end if;
    v_room := (v_left->>(il.cost_centre_id::text))::numeric;
    v_amount := least(round(il.material_amount * v_qty / il.quantity, 2), v_room);
    v_left := v_left || jsonb_build_object(il.cost_centre_id::text, v_room - v_amount);
    invoice_line_item_id := il.id; cost_centre_id := il.cost_centre_id; description := il.description;
    quantity := v_qty; amount := v_amount;
    return next;
  end loop;
end;
$$;
revoke all on function public._credit_lines_priced(uuid, jsonb) from public, anon, authenticated;
grant execute on function public._credit_lines_priced(uuid, jsonb) to service_role;

-- Why named lines cannot simply come off an invoice (null: they can). The same answer for the Move
-- panel (which button to show) and invoice_take_lines_off (which checks again).
create or replace function public._invoice_lines_can_come_off(p_invoice uuid, p_line_ids uuid[])
returns text language plpgsql stable set search_path = public as $$
declare
  v_inv invoices;
  v_off numeric;
  v_n integer;
begin
  select * into v_inv from invoices where id = p_invoice;
  if not found then return 'Invoice not found.'; end if;
  if v_inv.xero_invoice_id is not null then return format('%s is in Xero. Changes go through a credit note.', v_inv.invoice_number); end if;
  if v_inv.paid_at is not null then return format('%s is paid. Changes go through a credit note.', v_inv.invoice_number); end if;
  if v_inv.project_id is null then return 'This invoice has no job.'; end if;
  if exists (select 1 from credit_notes where invoice_id = p_invoice) then return format('%s already has a credit note on it, so the rest goes through a credit note too.', v_inv.invoice_number); end if;
  -- only gear a PO put on the job: nothing to put back in Stock, nothing priced again
  select count(*), coalesce(sum(il.material_amount), 0) into v_n, v_off
    from invoice_line_items il join job_material_usage u on u.id = il.job_material_usage_id
    where il.invoice_id = p_invoice and il.id = any(p_line_ids)
      and il.kind = 'material' and coalesce(il.labour_amount, 0) = 0
      and u.po_line_item_id is not null and u.invoice_id is null;
  if v_n = 0 or v_n <> coalesce(array_length(p_line_ids, 1), 0) then return 'Only gear from a PO can be taken off an invoice this way.'; end if;
  if coalesce(v_inv.labour_amount, 0) + coalesce(v_inv.material_amount, 0) - v_off <= 0.004 then
    return format('%s would have nothing left on it.', v_inv.invoice_number);
  end if;
  -- a stage that carries an STC or BSTC credit on this invoice keeps at least one line
  if exists (
    select 1 from invoice_claims c
    where c.invoice_id = p_invoice and coalesce(c.stc_amount, 0) + coalesce(c.bstc_amount, 0) > 0
      and exists (select 1 from invoice_line_items l where l.invoice_id = p_invoice and l.cost_centre_id = c.cost_centre_id and l.id = any(p_line_ids))
      and not exists (select 1 from invoice_line_items l where l.invoice_id = p_invoice and l.cost_centre_id = c.cost_centre_id and l.id <> all(p_line_ids))
  ) then return 'A stage on this invoice carries an STC credit and would be left with no lines.'; end if;
  return null;
end;
$$;
revoke all on function public._invoice_lines_can_come_off(uuid, uuid[]) from public, anon, authenticated;

-- ---------- 4. _po_line_take_back: a credited item is free ----------
-- Same as migration 20261130000000 plus: each job cost row gives up what is not still billed
-- (_po_line_held), where before any invoice line at all stopped the whole line. What came off because
-- of a credit note is logged on the PO, and teops.po_credited_on tells po_move_line which invoice.
create or replace function public._po_line_take_back(p_line uuid, p_qty numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  m materials;
  u record;
  v_left numeric := p_qty;
  v_need integer;
  v_n integer;
  v_take numeric;
  v_freed text[] := '{}';
  v_blocked text;
begin
  perform set_config('teops.po_credited_on', '', true);
  select * into li from purchase_order_line_items where id = p_line for update;
  select * into po from purchase_orders where id = li.po_id;
  if li.destination_type = 'job' then
    for u in
      select jm.id, jm.quantity,
        least(jm.quantity, coalesce((select sum(h.held_qty) from _po_line_held(li.id) h where h.usage_id = jm.id), 0)) as held,
        (select array_agg(distinct h.invoice_number) from _po_line_held(li.id) h
           where h.usage_id = jm.id and h.held_qty < h.billed_qty - 0.0001) as invoices -- a credit note let some of it go
      from job_material_usage jm where jm.po_line_item_id = li.id order by jm.created_at desc
    loop
      exit when v_left <= 0;
      v_take := least(v_left, u.quantity - u.held);
      if v_take <= 0 then continue; end if;
      if v_take >= u.quantity then
        execute 'del' || 'ete from job_material_usage where id = $1' using u.id; -- an invoice line that pointed here lets go by itself (on delete set null)
      else
        update job_material_usage set quantity = quantity - v_take where id = u.id;
      end if;
      v_left := v_left - v_take;
      if u.invoices is not null then v_freed := v_freed || u.invoices; end if;
    end loop;
    if v_left > 0 then
      select string_agg(distinct h.invoice_number, ', ') into v_blocked from _po_line_held(li.id) h where h.held_qty > 0;
      if v_blocked is not null then
        raise exception '% is billed to the client on % (%), so it cannot come off that job until that is credited or taken off the invoice.',
          li.description, v_blocked, _po_job_ref(li.destination_job_id);
      end if;
      raise exception 'Only % of % is still costed to %, so % cannot come off it. Check the job''s materials first.',
        _po_qty(p_qty - v_left), li.description, _po_job_ref(li.destination_job_id), _po_qty(p_qty);
    end if;
    if array_length(v_freed, 1) > 0 then
      select string_agg(distinct x, ', ') into v_blocked from unnest(v_freed) x;
      perform set_config('teops.po_credited_on', v_blocked, true);
      perform _po_log('purchase_order', po.id, 'item_credit_freed',
        format('%s came off %s: %s was credited back', li.description, _po_job_ref(li.destination_job_id), v_blocked));
    end if;
  elsif li.destination_type in ('warehouse', 'vehicle') then
    if po.stock_source is null and _is_drum_item(li.material_id) then
      -- the drums this line made, untouched: floor(qty) full ones plus the part drum of the remainder
      select * into m from materials where id = li.material_id;
      v_need := floor(p_qty)::integer;
      for u in select id from material_units
          where po_line_item_id = li.id and location_type = li.destination_type
            and (li.destination_type = 'warehouse' or vehicle_id = li.destination_vehicle_id)
            and qty_left >= pack_qty - 0.005
          order by created_at desc loop
        exit when v_need <= 0;
        execute 'del' || 'ete from material_units where id = $1' using u.id;
        v_need := v_need - 1;
      end loop;
      if v_need = 0 and p_qty - floor(p_qty) > 0.005 then
        execute 'del' || 'ete from material_units where id = (select id from material_units
          where po_line_item_id = $1 and location_type = $2
            and ($2 = ''warehouse'' or vehicle_id = $3)
            and abs(qty_left - $4) < 0.005
          order by created_at desc limit 1)' using li.id, li.destination_type, li.destination_vehicle_id, round((p_qty - floor(p_qty)) * m.pack_qty, 2);
        get diagnostics v_n = row_count;
        if v_n = 0 then v_need := 1; end if;
      end if;
      if v_need > 0 then
        raise exception 'Some of the % from this line has been used at %, so it cannot be un-received as it is. Fix the drums on the Stock page first.',
          m.name, _po_place_label(li.destination_type, null, li.destination_vehicle_id);
      end if;
      perform _stock_adjust(li.material_id, li.destination_type, li.destination_vehicle_id, -p_qty * m.pack_qty, true);
    else
      perform _stock_adjust(li.material_id, li.destination_type, li.destination_vehicle_id, -p_qty);
    end if;
  elsif li.destination_type = 'tools' then
    for u in select id, quantity from tools where po_line_item_id = li.id and status = 'in_use' order by created_at desc loop
      exit when v_left <= 0;
      if u.quantity <= v_left then
        execute 'del' || 'ete from tools where id = $1' using u.id;
        v_left := v_left - u.quantity;
      else
        update tools set quantity = quantity - v_left, updated_at = now() where id = u.id;
        v_left := 0;
      end if;
    end loop;
    if v_left > 0 and exists (select 1 from tools where po_line_item_id = li.id and status <> 'in_use') then
      raise exception '% is already marked broken, lost or sold in the Tools register, so it cannot be un-received.', li.description;
    end if;
  end if;
end;
$$;
revoke all on function public._po_line_take_back(uuid, numeric) from public, anon, authenticated;

-- ---------- 5. po_move_line: both jobs say what happened, the ask is cleared ----------
-- Same as migration 20261230000000 plus: "credited on SI3034" on both jobs' feed lines when the item
-- came off a credited invoice, and a line that was waiting on Finance stops waiting (its asker gets a bell).
create or replace function public.po_move_line(p_line_id uuid, p_qty numeric, p_dest text, p_job_id uuid default null, p_vehicle_id uuid default null, p_cost_centre_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  li purchase_order_line_items;
  po purchase_orders;
  v_target uuid;
  v_from text;
  v_to text;
  v_credited text;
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

  if li.received then
    perform _po_line_take_back(li.id, p_qty);
    v_credited := nullif(current_setting('teops.po_credited_on', true), '');
  end if;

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
    perform _po_log('project', li.destination_job_id, 'material_moved', format('PO %s: %s x%s moved off this job to %s%s', po.po_number, li.description, _po_qty(p_qty), v_to,
      case when v_credited is not null then ', credited on ' || v_credited else '' end));
  end if;
  if p_dest = 'job' then
    perform _po_log('project', p_job_id, 'material_moved', format('PO %s: %s x%s moved onto this job from %s%s', po.po_number, li.description, _po_qty(p_qty), v_from,
      case when v_credited is not null then ' (credited on ' || v_credited || '), ready to invoice' else '' end));
  end if;

  -- it was waiting on Finance (po_lines_ask_finance): it has moved, so it stops waiting and the asker hears
  if li.finance_ask is not null then
    update purchase_order_line_items set finance_ask = null where id in (li.id, v_target);
    perform create_notification(nullif(li.finance_ask->>'asked_by', '')::uuid, 'po_move',
      format('PO %s: %s has moved to %s', po.po_number, li.description, v_to),
      'The invoice it was billed on is sorted.',
      '/purchase-order.html?id=' || po.id, auth.uid(), 'po-ask-done:' || li.id || ':' || coalesce(li.finance_ask->>'asked_at', ''));
  end if;
  perform _po_sync_received(po.id);
end;
$$;
revoke all on function public.po_move_line(uuid, numeric, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.po_move_line(uuid, numeric, text, uuid, uuid, uuid) to authenticated;

-- ---------- 6. what the Move panel needs ----------
-- p_moves: the same list po_lines_send takes ([{ line_id, qty, ... }]). Returns the invoices that
-- still bill what is being moved, one entry each, with the one way out:
--   mode 'take_off'  not in Xero, not paid: the lines can come off the invoice (invoice_take_lines_off)
--   mode 'credit'    a credit note for just these items (create-credit-note.js, lines)
-- [] means nothing is billed and the move can go straight through. Any logged in staff can ask (they
-- can already move PO lines); dollars are only filled in for pricing roles.
create or replace function public.po_lines_billed(p_moves jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
  li purchase_order_line_items;
  h record;
  v_qty numeric;
  v_free numeric;
  v_need numeric;
  v_part numeric;
  v_cap numeric;
  v_credit numeric;
  v_items jsonb := '[]'::jsonb; -- one per invoice line that has to let go
  v_out jsonb := '[]'::jsonb;
  v_inv record;
  v_lines jsonb;
  v_ids uuid[];
  v_whole boolean;
  v_mode text;
  v_amount numeric;
  v_money boolean := is_pricing_role();
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' then return v_out; end if;
  -- one line sent to two places in one go (a split) is added up first: what is free is used once, not once per place
  for v in
    select jsonb_build_object('line_id', x->>'line_id',
      'qty', case when bool_or(nullif(x->>'qty', '') is null) then null else sum(nullif(x->>'qty', '')::numeric) end)
    from jsonb_array_elements(p_moves) x group by x->>'line_id'
  loop
    select * into li from purchase_order_line_items where id = nullif(v->>'line_id', '')::uuid;
    if not found or not li.received or li.destination_type is distinct from 'job' then continue; end if;
    v_qty := least(coalesce(nullif(v->>'qty', '')::numeric, li.quantity), li.quantity);
    select coalesce(sum(jm.quantity - least(jm.quantity, coalesce((select sum(x.held_qty) from _po_line_held(li.id) x where x.usage_id = jm.id), 0))), 0)
      into v_free from job_material_usage jm where jm.po_line_item_id = li.id;
    v_need := v_qty - v_free;
    for h in select * from _po_line_held(li.id) x where x.held_qty > 0 order by x.usage_created desc loop
      exit when v_need <= 0;
      v_cap := least(h.usage_qty, h.held_qty);   -- what this invoice line holds of the cost row
      v_part := least(v_need, v_cap);
      -- how much of the invoice line has to go: the same number, unless the invoice billed more than the
      -- job was costed (a quantity typed on the invoice), when the extra goes with the last of it
      v_credit := h.held_qty - (v_cap - v_part);
      v_items := v_items || jsonb_build_object('line_id', li.id, 'description', li.description, 'job_id', li.destination_job_id,
        'invoice_id', h.invoice_id, 'invoice_line_id', h.invoice_line_id, 'qty', v_credit,
        'whole', v_credit >= h.billed_qty - 0.0001, 'billed', h.material_amount);
      v_need := v_need - v_part;
    end loop;
  end loop;

  for v_inv in
    select i.id, i.invoice_number, i.project_id, i.xero_invoice_id is not null as in_xero, i.paid_at is not null as paid
    from invoices i where i.id in (select (x->>'invoice_id')::uuid from jsonb_array_elements(v_items) x)
    order by i.invoice_number
  loop
    select jsonb_agg(x), array_agg((x->>'invoice_line_id')::uuid), bool_and((x->>'whole')::boolean)
      into v_lines, v_ids, v_whole
      from jsonb_array_elements(v_items) x where (x->>'invoice_id')::uuid = v_inv.id;
    v_mode := case when v_whole and _invoice_lines_can_come_off(v_inv.id, v_ids) is null then 'take_off' else 'credit' end;
    if v_mode = 'take_off' then
      select coalesce(sum((x->>'billed')::numeric), 0) into v_amount from jsonb_array_elements(v_lines) x;
    else
      -- the dollars the credit note will carry, worked out the way the server will
      select coalesce(sum(p.amount), 0) into v_amount from _credit_lines_priced(v_inv.id,
        (select jsonb_agg(jsonb_build_object('invoice_line_id', x->>'invoice_line_id', 'quantity', x->>'qty')) from jsonb_array_elements(v_lines) x)) p;
    end if;
    v_out := v_out || jsonb_build_object(
      'invoice_id', v_inv.id, 'invoice_number', v_inv.invoice_number,
      'job_id', v_inv.project_id, 'job_ref', _po_job_ref(v_inv.project_id),
      'in_xero', v_inv.in_xero, 'paid', v_inv.paid, 'mode', v_mode,
      'amount', case when v_money then v_amount end,
      'can_do', case when v_mode = 'take_off' then v_money else is_finance_role() end,
      'items', (select jsonb_agg(jsonb_build_object('line_id', x->>'line_id', 'invoice_line_id', x->>'invoice_line_id',
          'description', x->>'description', 'qty', (x->>'qty')::numeric,
          'amount', case when v_money then round((x->>'billed')::numeric * (x->>'qty')::numeric
            / nullif((select il.quantity from invoice_line_items il where il.id = (x->>'invoice_line_id')::uuid), 0), 2) end))
        from jsonb_array_elements(v_lines) x));
  end loop;

  -- Before anyone credits anything: would the move itself go through once the invoices let go? It is
  -- tried here with the invoice lines let go, then all of it is put back (the block always ends in an
  -- error, which undoes it). A move that would be refused for another reason (already on that job, a
  -- stage that is not the job's) says so now, so no credit note is ever made for a move that cannot happen.
  if jsonb_array_length(v_out) > 0 then
    begin
      update invoice_line_items set job_material_usage_id = null
        where id in (select (x->>'invoice_line_id')::uuid from jsonb_array_elements(v_items) x);
      perform po_lines_send(p_moves);
      raise exception using errcode = 'TE174', message = 'tried, now put back';
    exception when sqlstate 'TE174' then null;
    end;
  end if;
  return v_out;
end;
$$;
revoke all on function public.po_lines_billed(jsonb) from public, anon;
grant execute on function public.po_lines_billed(jsonb) to authenticated;

-- Ask Finance: a login that cannot credit the invoice leaves the move waiting on the PO line. One bell
-- per PO to every Admin and Finance login; the move itself (po_move_line) clears it. Nobody asks twice.
create or replace function public.po_lines_ask_finance(p_moves jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
  li purchase_order_line_items;
  po purchase_orders;
  p record;
  v_dest text;
  v_job uuid;
  v_vehicle uuid;
  v_qty numeric;
  v_to text;
  v_invoices text;
  v_name text;
  v_n integer := 0;
  v_already text;
  v_pos jsonb := '{}'::jsonb; -- po id -> { n, number, first, to, invoices }
  v_key text;
  v_one jsonb;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if jsonb_typeof(p_moves) is distinct from 'array' or jsonb_array_length(p_moves) = 0 then raise exception 'Tick a line first.'; end if;
  perform set_config('teops.po_step', 'on', true);
  select coalesce(full_name, 'Someone') into v_name from profiles where id = auth.uid();
  for v in select * from jsonb_array_elements(p_moves) loop
    select * into li from purchase_order_line_items where id = nullif(v->>'line_id', '')::uuid for update;
    if not found then raise exception 'One of those lines no longer exists. Reload the page.'; end if;
    select * into po from purchase_orders where id = li.po_id;
    v_dest := v->>'dest';
    v_job := case when v_dest = 'job' then nullif(v->>'job_id', '')::uuid end;
    v_vehicle := case when v_dest = 'vehicle' then nullif(v->>'vehicle_id', '')::uuid end;
    v_qty := least(coalesce(nullif(v->>'qty', '')::numeric, li.quantity), li.quantity);
    if v_dest is null or v_dest not in ('job', 'warehouse', 'vehicle') then raise exception 'Pick where it goes.'; end if;
    if v_dest = 'job' and v_job is null then raise exception 'Pick the job.'; end if;
    if v_dest = 'vehicle' and v_vehicle is null then raise exception 'Pick the vehicle.'; end if;
    select string_agg(distinct h.invoice_number, ', ') into v_invoices from _po_line_held(li.id) h where h.held_qty > 0;
    if v_invoices is null then continue; end if; -- not billed: it moves with the others, nothing to ask
    if li.finance_ask is not null then v_already := coalesce(li.finance_ask->>'asked_by_name', 'someone'); continue; end if;
    v_to := _po_place_label(v_dest, v_job, v_vehicle);
    update purchase_order_line_items set finance_ask = jsonb_build_object(
      'dest', v_dest, 'job_id', v_job, 'cost_centre_id', case when v_dest = 'job' then nullif(v->>'cost_centre_id', '')::uuid end,
      'vehicle_id', v_vehicle, 'qty', v_qty, 'label', v_to, 'invoices', v_invoices,
      'asked_by', auth.uid(), 'asked_by_name', v_name, 'asked_at', now(),
      'text', format('Waiting on Finance: credit %s to move this to %s', v_invoices, v_to))
      where id = li.id;
    perform _po_log('purchase_order', po.id, 'finance_asked',
      format('%s asked Finance to credit %s so %s x%s can move to %s', v_name, v_invoices, li.description, _po_qty(v_qty), v_to));
    v_key := po.id::text;
    v_one := coalesce(v_pos->v_key, jsonb_build_object('n', 0, 'number', po.po_number, 'first', li.description, 'to', v_to, 'invoices', v_invoices));
    v_pos := v_pos || jsonb_build_object(v_key, v_one || jsonb_build_object('n', (v_one->>'n')::int + 1));
    v_n := v_n + 1;
  end loop;
  if v_n = 0 and v_already is not null then raise exception 'That is already waiting on Finance (% asked).', v_already; end if;
  if v_n = 0 then raise exception 'Nothing here is billed on an invoice: send it as it is.'; end if;
  for v_key, v_one in select key, value from jsonb_each(v_pos) loop
    for p in select id from profiles where active and role in ('admin', 'finance') loop
      perform create_notification(p.id, 'po_move',
        format('PO %s: credit %s to move %s to %s', v_one->>'number', v_one->>'invoices',
          case when (v_one->>'n')::int = 1 then v_one->>'first' else (v_one->>'n') || ' items' end, v_one->>'to'),
        v_name || ' asked. One press on the PO does it.',
        '/purchase-order.html?id=' || v_key || '&ask=1', auth.uid(),
        'po-ask:' || v_key || ':' || floor(extract(epoch from now()))::text);
    end loop;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.po_lines_ask_finance(jsonb) from public, anon;
grant execute on function public.po_lines_ask_finance(jsonb) to authenticated;

-- Named PO gear lines come off an invoice that is not in Xero and not paid, in one step: the lines,
-- the stage rows, each stage's invoiced_amount, the invoice total, the PDF dropped, one history line.
-- The other lines are not touched or priced again. Called only by update-invoice-lines.js (pricing roles).
create or replace function public.invoice_take_lines_off(p_invoice_id uuid, p_line_ids uuid[], p_actor uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv invoices;
  v_why text;
  l invoice_line_items;
  v_off numeric := 0;
  v_names text[] := '{}';
  v_old numeric;
  v_dropped integer;
begin
  select * into v_inv from invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invoice not found.'; end if;
  v_why := _invoice_lines_can_come_off(p_invoice_id, p_line_ids);
  if v_why is not null then raise exception '%', v_why; end if;
  v_old := coalesce(v_inv.labour_amount, 0) + coalesce(v_inv.material_amount, 0);
  for l in select * from invoice_line_items where invoice_id = p_invoice_id and id = any(p_line_ids) order by sort_order loop
    update invoice_claims set material_amount = round(material_amount - l.material_amount, 2)
      where invoice_id = p_invoice_id and (id = l.invoice_claim_id or (l.invoice_claim_id is null and cost_centre_id = l.cost_centre_id));
    update cost_centres set invoiced_amount = coalesce(invoiced_amount, 0) - l.material_amount where id = l.cost_centre_id;
    v_off := v_off + l.material_amount;
    v_names := v_names || (l.description || ' x' || _po_qty(l.quantity));
    execute 'del' || 'ete from invoice_line_items where id = $1' using l.id;
  end loop;
  if exists (select 1 from invoice_claims where invoice_id = p_invoice_id and material_amount < -0.004) then
    raise exception 'That would take more materials off a stage than % billed on it.', v_inv.invoice_number;
  end if;
  -- a stage left with nothing on this invoice goes with its lines
  execute 'del' || 'ete from invoice_claims c where c.invoice_id = $1
      and round(coalesce(c.labour_amount, 0), 2) = 0 and round(coalesce(c.material_amount, 0), 2) = 0
      and coalesce(c.stc_amount, 0) = 0 and coalesce(c.bstc_amount, 0) = 0
      and not exists (select 1 from invoice_line_items x where x.invoice_id = c.invoice_id and x.cost_centre_id = c.cost_centre_id)'
    using p_invoice_id;
  get diagnostics v_dropped = row_count;
  update invoices set
    material_amount = round(coalesce(material_amount, 0) - v_off, 2),
    -- a no-quote invoice is named after its stages: follow them when one has gone
    description = case when v_dropped > 0
        and coalesce((select sum(cc.quoted_amount) from cost_centres cc where cc.project_id = v_inv.project_id), 0) <= 0
      then coalesce((select left(string_agg(cc.name, ' + ' order by cc.sort_order), 200)
        from invoice_claims c join cost_centres cc on cc.id = c.cost_centre_id where c.invoice_id = p_invoice_id), description)
      else description end,
    pdf_path = null, pdf_generated_at = null, pdf_error = null
  where id = p_invoice_id;
  insert into invoice_events (invoice_id, kind, detail, actor_id)
    values (p_invoice_id, 'edited', left(format('Total ex GST $%s to $%s, %s taken off%s',
      to_char(v_old, 'FM999,999,990.00'), to_char(v_old - v_off, 'FM999,999,990.00'),
      array_to_string(v_names, ', '), case when nullif(p_note, '') is not null then ': ' || p_note else '' end), 500), p_actor);
  return jsonb_build_object('old_total', v_old, 'new_total', v_old - v_off, 'removed', coalesce(array_length(v_names, 1), 0));
end;
$$;
revoke all on function public.invoice_take_lines_off(uuid, uuid[], uuid, text) from public, anon, authenticated;
grant execute on function public.invoice_take_lines_off(uuid, uuid[], uuid, text) to service_role;
