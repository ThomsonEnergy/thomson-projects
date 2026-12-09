-- Data fix, 9 Dec 2026 (owner's yes "let's build"). Production, one step, safe to run twice.
-- J7081, found when the owner looked at its POs:
-- 1. Solar Agent S24004 on PO2026: the bill reader had no idea of a discount, so the lines were saved at
--    list price ($7,173.00 ex GST) while the invoice charges $5,880.00 ex GST ($6,468.00 inc). The
--    $1,293.00 discount is spread across the two lines in proportion (the reader's new rule), on the bill
--    lines, the PO lines and what was costed to the job.
-- 2. O'Connor's C606776 on PO2065: the pallet freight line ($112.52) waited for Accept because any
--    "freight" line did, so only the fuel levy was on the PO and nothing was costed. Both lines are now
--    on PO2065 and costed to J7081 (a carrier's bill lands whole, the intake's new rule).
-- 3. Both bills checked again by hand, as the new bill check would: S24004 keeps one red line (the
--    invoice says it is already paid), C606776 matches.
-- The rows as they were are kept in public.backup_20261209_j7081.
create table if not exists public.backup_20261209_j7081 (tbl text, row jsonb, saved_at timestamptz default now());
alter table public.backup_20261209_j7081 enable row level security;

do $$
declare
  v_freight uuid;
begin
  perform set_config('teops.po_step', 'on', true);
  if not exists (select 1 from public.backup_20261209_j7081) then
    insert into public.backup_20261209_j7081 (tbl, row)
    select 'supplier_bills', to_jsonb(b) from public.supplier_bills b where b.id in ('5dfde93a-3046-4264-89d7-70f0f94ff18a', 'f28998a4-b585-4797-8bff-a2e567ff910b')
    union all select 'supplier_bill_line_items', to_jsonb(l) from public.supplier_bill_line_items l where l.bill_id in ('5dfde93a-3046-4264-89d7-70f0f94ff18a', 'f28998a4-b585-4797-8bff-a2e567ff910b')
    union all select 'purchase_order_line_items', to_jsonb(l) from public.purchase_order_line_items l where l.po_id in ('95c73ad3-a962-4366-8ab5-1448611ae846', '59e90965-d154-4f2e-84bc-7e30799dab09')
    union all select 'job_material_usage', to_jsonb(u) from public.job_material_usage u where u.po_line_item_id in ('cf67fbed-e1de-4fd3-9005-66075928b85e', '21de2b0e-e891-4260-9728-a0cf069b68e4');
  end if;

  -- 1. S24004: 5 x 983.6888 + 961.5558 = 5,879.9998
  update public.supplier_bill_line_items set unit_cost = 983.6888 where id = '1a7586cd-9397-48c4-b5aa-416514630413' and unit_cost = 1200;
  update public.supplier_bill_line_items set unit_cost = 961.5558 where id = '8fcce0da-cea9-4654-a59e-d250661d2a39' and unit_cost = 1173;
  update public.purchase_order_line_items set unit_cost = 983.6888 where id = 'cf67fbed-e1de-4fd3-9005-66075928b85e' and unit_cost = 1200;
  update public.purchase_order_line_items set unit_cost = 961.5558 where id = '21de2b0e-e891-4260-9728-a0cf069b68e4' and unit_cost = 1173;
  update public.job_material_usage set unit_cost = 983.6888 where po_line_item_id = 'cf67fbed-e1de-4fd3-9005-66075928b85e' and unit_cost = 1200;
  update public.job_material_usage set unit_cost = 961.5558 where po_line_item_id = '21de2b0e-e891-4260-9728-a0cf069b68e4' and unit_cost = 1173;

  -- 2. C606776: the freight line onto PO2065, then both lines costed to the job
  if exists (select 1 from public.supplier_bill_line_items where id = '81cab9b4-de77-4af9-b7ff-e07a4a249a0d' and po_line_item_id is null) then
    insert into public.purchase_order_line_items (po_id, description, quantity, unit_cost, part_number)
    select '59e90965-d154-4f2e-84bc-7e30799dab09', l.description, l.quantity, l.unit_cost, l.part_number
      from public.supplier_bill_line_items l where l.id = '81cab9b4-de77-4af9-b7ff-e07a4a249a0d'
    returning id into v_freight;
    update public.supplier_bill_line_items set po_line_item_id = v_freight, flag_reason = null, resolution = 'added', resolved_at = now()
     where id = '81cab9b4-de77-4af9-b7ff-e07a4a249a0d';
    perform public._po_line_land(v_freight, 'job', 'b129f71d-918c-48ab-a01f-f55643eb7e5c', null, null, false);
  end if;
  if exists (select 1 from public.purchase_order_line_items where id = '3e6bdf63-2011-42e2-aa79-552452b898cd' and not received) then
    perform public._po_line_land('3e6bdf63-2011-42e2-aa79-552452b898cd', 'job', 'b129f71d-918c-48ab-a01f-f55643eb7e5c', null, null, false);
  end if;
  perform public._po_sync_received('59e90965-d154-4f2e-84bc-7e30799dab09');

  -- 3. the bill check, by hand
  update public.supplier_bills
     set check_status = 'problems', checked_at = now(),
         check_issues = '[{"kind": "already_paid", "text": "The invoice says it is already paid. Mark it paid (Bill checks, or the supplier''s page) with how it was paid, so it is not paid twice"}]'::jsonb
   where id = '5dfde93a-3046-4264-89d7-70f0f94ff18a' and not paid;
  update public.supplier_bills set check_status = 'matches', check_issues = '[]'::jsonb, checked_at = now()
   where id = 'f28998a4-b585-4797-8bff-a2e567ff910b';

  insert into public.activity_log (entity_type, entity_id, action, description)
  select 'purchase_order', '95c73ad3-a962-4366-8ab5-1448611ae846', 'bill_line_accepted', 'Bill S24004: the $1,293.00 discount the reader missed is now on the lines. PO2026 is $5,880.00 ex GST, as invoiced (data fix, 9 Dec 2026)'
   where not exists (select 1 from public.activity_log where entity_id = '95c73ad3-a962-4366-8ab5-1448611ae846' and description like 'Bill S24004: the $1,293.00 discount%')
  union all
  select 'purchase_order', '59e90965-d154-4f2e-84bc-7e30799dab09', 'bill_line_accepted', 'Bill C606776: the pallet freight line ($112.52) added to PO2065 and both lines costed to J7081 (data fix, 9 Dec 2026)'
   where not exists (select 1 from public.activity_log where entity_id = '59e90965-d154-4f2e-84bc-7e30799dab09' and description like 'Bill C606776: the pallet freight line%');
end $$;
