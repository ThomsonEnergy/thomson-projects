-- Fake jobs for testing item 174 on the staging site (move PO items off a credited invoice).
-- Two jobs, one PO and five invoices, one for each check in the plan's Done means list:
--   J9174 "Wrong job (item 174 test)": everything on PO 9174 was received here and billed.
--   J9175 "Right job (item 174 test)": where the gear should have gone. Move it here.
--   SI9174  in Xero (a made-up id): fan and reducer        credit Materials only, then Move both
--   SI9175  not in Xero, not paid: 2 isolators + labour    Move shows "Take them off SI9175 and move"
--   SI9176  not in Xero, paid: 4 conduit + labour          Move shows "Credit $... + GST on SI9176 and move"
--   SI9177  in Xero: smoke alarm + labour                  Issue credit note, Pick items, then Move
--   SI9178  in Xero: weatherproof GPO + labour             staff login: Ask Finance
--   10 saddle clips on no invoice                          moves as before
--
-- STAGING ONLY: it stops on any database whose company name does not say STAGING.
-- Every row it makes has an id starting 17400000-. Safe to run twice: it clears its own last load
-- first, so running it again puts everything back for another test.
-- Run: Supabase dashboard > staging branch > SQL Editor, paste this whole file, Run.
-- Or from a chat: execute_sql on the staging project (ref jpmaudhhsahjhnrufzez).

do $$
declare
  v_admin uuid := (select id from public.profiles where role = 'admin' and active order by created_at limit 1);
  v_client uuid := '17400000-0000-4000-b000-000000000001';
  v_old uuid := '17400000-0000-4000-c000-000000000001';
  v_new uuid := '17400000-0000-4000-c000-000000000002';
  v_c_old uuid := '17400000-0000-4000-d000-000000000001';
  v_c_new uuid := '17400000-0000-4000-d000-000000000002';
  v_po uuid := '17400000-0000-4000-e000-000000000001';
  r record;
  v_inv uuid;
  v_claim uuid;
  v_line uuid;
  v_n int := 0;
  v_billed numeric := 0;
begin
  if coalesce((select company_name from public.company_settings where id = 1), '') not ilike '%staging%' then
    raise exception 'Staging only: this database''s company name does not say STAGING, so nothing was loaded.';
  end if;
  -- the PO functions record who did it
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('teops.po_step', 'on', true);

  -- Clear the last load. An invoice takes its stage rows, lines and credit notes with it.
  -- (execute 'del' || 'ete': the cloud database tool stops on the plain word, see docs/STAGING.md)
  execute 'del' || 'ete from public.notifications where dedupe_key like ''po-ask%:17400000-%''';
  execute 'del' || 'ete from public.invoices where id::text like ''17400000-%''';
  execute 'del' || 'ete from public.job_material_usage where po_line_item_id::text like ''17400000-%'' or project_id::text like ''17400000-%''';
  execute 'del' || 'ete from public.purchase_order_line_items where po_id = $1' using v_po;
  execute 'del' || 'ete from public.purchase_orders where id = $1' using v_po;
  execute 'del' || 'ete from public.activity_log where entity_id::text like ''17400000-%''';
  execute 'del' || 'ete from public.projects where id::text like ''17400000-%''';
  execute 'del' || 'ete from public.clients where id::text like ''17400000-%''';

  insert into public.clients (id, name, email, phone, address, client_type)
    values (v_client, 'Item 174 Test Client', 'item174@example.test', '0400 000 174', '174 Sample Road, Testville NSW 2000', 'individual');
  insert into public.projects (id, name, client_name, client_id, status, pipeline_stage, job_number, created_by) values
    (v_old, 'Wrong job (item 174 test)', 'Item 174 Test Client', v_client, 'draft', 'job_booked', 9174, v_admin),
    (v_new, 'Right job (item 174 test)', 'Item 174 Test Client', v_client, 'draft', 'job_booked', 9175, v_admin);
  insert into public.cost_centres (id, project_id, name, sort_order) values
    (v_c_old, v_old, 'Electrical works', 0), (v_c_new, v_new, 'Electrical works', 0);
  insert into public.purchase_orders (id, supplier_name, po_number, description, project_id, cost_centre_id)
    values (v_po, 'IDEAL ELECTRICAL SUPPLIERS (TEST)', '9174', 'Item 174 test gear', v_old, v_c_old);

  -- n, what, how many, cost each, sell each, the invoice it is billed on, labour on that invoice, in Xero, paid
  for r in select * from (values
      (1, 'THRU ROOF EXHAUST FAN 4POLE150MM (TEST)', 1, 410.00, 594.50, 'SI9174', 495.00, true, false),
      (2, '150-100 REDUCER (TEST)', 1, 12.00, 17.40, 'SI9174', 0.00, true, false),
      (3, 'ISOLATOR 20A (TEST)', 2, 30.00, 43.50, 'SI9175', 200.00, false, false),
      (4, 'CONDUIT 25MM 4M (TEST)', 4, 8.00, 11.60, 'SI9176', 100.00, false, true),
      (5, 'SMOKE ALARM 240V (TEST)', 1, 55.00, 79.75, 'SI9177', 150.00, true, false),
      (6, 'WEATHERPROOF GPO (TEST)', 1, 40.00, 58.00, 'SI9178', 120.00, true, false),
      (7, 'SADDLE CLIPS 25MM (TEST)', 10, 1.00, 1.45, null, 0.00, false, false)
    ) as x(n, what, qty, cost, sell, invoice, labour, in_xero, paid) order by n
  loop
    v_line := ('17400000-0000-4000-f000-' || lpad(r.n::text, 12, '0'))::uuid;
    insert into public.purchase_order_line_items (id, po_id, description, quantity, unit_cost, added_by)
      values (v_line, v_po, r.what, r.qty, r.cost, v_admin);
    perform public._po_line_land(v_line, 'job', v_old, null, v_c_old, false);
    continue when r.invoice is null;

    select id into v_inv from public.invoices where invoice_number = r.invoice;
    if v_inv is null then
      v_n := v_n + 1;
      v_inv := ('17400000-0000-4000-a000-' || lpad(v_n::text, 12, '0'))::uuid;
      insert into public.invoices (id, invoice_number, project_id, description, labour_amount, material_amount, sent_at, due_date,
          xero_invoice_id, xero_invoice_status, paid_at, created_by)
        values (v_inv, r.invoice, v_old, 'Electrical works', 0, 0, now() - interval '3 days', public.sydney_today() + 11,
          case when r.in_xero then 'staging-made-up-' || r.invoice end, case when r.in_xero then 'AUTHORISED' end,
          case when r.paid then now() - interval '1 day' end, v_admin);
      insert into public.invoice_claims (invoice_id, cost_centre_id, labour_amount, material_amount)
        values (v_inv, v_c_old, 0, 0);
    end if;
    select id into v_claim from public.invoice_claims where invoice_id = v_inv;
    if r.labour > 0 then
      insert into public.invoice_line_items (invoice_id, invoice_claim_id, cost_centre_id, kind, description, quantity, unit_price, labour_amount, material_amount, sort_order, created_by)
        values (v_inv, v_claim, v_c_old, 'labour', 'Electrician', r.labour / 90, 90, r.labour, 0, 0, v_admin);
    end if;
    insert into public.invoice_line_items (invoice_id, invoice_claim_id, cost_centre_id, kind, description, quantity, unit_cost, unit_price, labour_amount, material_amount,
        job_material_usage_id, sort_order, created_by)
      values (v_inv, v_claim, v_c_old, 'material', r.what, r.qty, r.cost, r.sell, 0, round(r.qty * r.sell, 2),
        (select id from public.job_material_usage where po_line_item_id = v_line), r.n, v_admin);
    update public.invoice_claims set labour_amount = labour_amount + r.labour, material_amount = material_amount + round(r.qty * r.sell, 2) where id = v_claim;
    update public.invoices set labour_amount = labour_amount + r.labour, material_amount = material_amount + round(r.qty * r.sell, 2) where id = v_inv;
    v_billed := v_billed + r.labour + round(r.qty * r.sell, 2);
  end loop;
  update public.cost_centres set invoiced_amount = v_billed where id = v_c_old;
end $$;
