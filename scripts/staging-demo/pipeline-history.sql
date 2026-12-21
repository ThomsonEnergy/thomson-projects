-- Fake jobs for the staging site, so the Pipeline looks like a working week (Cooper, 21 Dec 2026).
-- 15 clients and 26 jobs and quotes: at least one card in every Pipeline column (23 cards), 2 finished
-- jobs under (Archived ->) and 1 declined quote, with stages, invoices and bookings that match.
--
-- STAGING ONLY: it stops on any database whose company name does not say STAGING.
-- Every row it makes has an id starting 5eed0000-, so remove.sql takes them all out again.
-- Dates count back from the day it runs, so it looks fresh whenever it is loaded.
-- Safe to run twice: it clears its own last load first.
-- Numbers: Q5001 to Q5022, J5001 to J5016, SI5001 up (staging's own next numbers are far from these).
--
-- Run: Supabase dashboard > staging branch > SQL Editor, paste this whole file, Run.
-- Or from a chat: execute_sql on the staging project (ref jpmaudhhsahjhnrufzez).

-- A time N days ago at 9:30 am Sydney (null stays null). Gone when the session ends.
create or replace function pg_temp.demo_at(p_days int) returns timestamptz language sql stable as
$f$ select ((public.sydney_today() - p_days) + time '09:30') at time zone 'Australia/Sydney' $f$;
-- A weekend day moves to the Monday after.
create or replace function pg_temp.demo_weekday(p_day date) returns date language sql immutable as
$f$ select p_day + case extract(isodow from p_day)::int when 6 then 2 when 7 then 1 else 0 end $f$;
-- The last day of p_days weekdays starting on p_start.
create or replace function pg_temp.demo_workday_end(p_start date, p_days int) returns date language sql immutable as
$f$ select d::date from generate_series(p_start, p_start + 120, interval '1 day') d
    where extract(isodow from d) < 6 order by d offset greatest(p_days, 1) - 1 limit 1 $f$;

do $$
declare
  v_today date := public.sydney_today();
  v_admin uuid := (select id from public.profiles where role = 'admin' and active order by created_at limit 1);
  v_sales uuid := (select id from public.profiles where role = 'sales' and active order by created_at limit 1);
  v_sparky uuid := (select id from public.profiles where role = 'staff' and active order by created_at limit 1);
  v_crew int := coalesce((select plan_crew_size from public.company_settings where id = 1), 2);
  v_day_hours numeric := coalesce((select plan_day_hours from public.company_settings where id = 1), 8);
  r record;
  c record;
  v_job uuid;
  v_quote uuid;
  v_centre uuid;
  v_inv uuid;
  v_hours numeric;
  v_labour numeric;
  v_material numeric;
  v_part numeric;
  v_what text;
  v_day date;
begin
  if coalesce((select company_name from public.company_settings where id = 1), '') not ilike '%staging%' then
    raise exception 'Staging only: this database''s company name does not say STAGING, so nothing was loaded.';
  end if;

  -- Clear the last load (the same as remove.sql). Projects take their stages, lines and invoices with them.
  delete from public.notifications where dedupe_key like 'sched:5eed0000-%';
  delete from public.time_entries where project_id::text like '5eed0000-%';
  delete from public.schedule_assignments where id::text like '5eed0000-%' or project_id::text like '5eed0000-%';
  delete from public.activity_log where entity_id::text like '5eed0000-%';
  delete from public.projects where id::text like '5eed0000-%';
  delete from public.clients where id::text like '5eed0000-%';

  -- Clients: homes in the Tweed, Northern Rivers and Gold Coast, plus builders, strata and businesses.
  insert into public.clients (id, name, email, phone, address, client_type, payment_terms, created_at) values
    ('5eed0000-0000-4000-b000-000000000001', 'Sarah Mitchell', 'sarah.mitchell@example.test', '0400 000 101', '14 Banksia Crescent, Kingscliff NSW 2487', 'individual', 'cod', pg_temp.demo_at(12)),
    ('5eed0000-0000-4000-b000-000000000002', 'Daniel Nguyen', 'daniel.nguyen@example.test', '0400 000 102', '7 Wattle Street, Banora Point NSW 2486', 'individual', 'cod', pg_temp.demo_at(33)),
    ('5eed0000-0000-4000-b000-000000000003', 'Emma Harris', 'emma.harris@example.test', '0400 000 103', '22 Ocean View Drive, Pottsville NSW 2489', 'individual', 'cod', pg_temp.demo_at(78)),
    ('5eed0000-0000-4000-b000-000000000004', 'Peter Kowalski', 'peter.kowalski@example.test', '0400 000 104', '3 Mangrove Lane, Tweed Heads South NSW 2486', 'individual', 'cod', pg_temp.demo_at(16)),
    ('5eed0000-0000-4000-b000-000000000005', 'Grace Bennett', 'grace.bennett@example.test', '0400 000 105', '41 Coast Road, Cabarita Beach NSW 2488', 'individual', 'cod', pg_temp.demo_at(7)),
    ('5eed0000-0000-4000-b000-000000000006', 'Raj Patel', 'raj.patel@example.test', '0400 000 106', '9 Magenta Drive, Murwillumbah NSW 2484', 'individual', 'cod', pg_temp.demo_at(38)),
    ('5eed0000-0000-4000-b000-000000000007', 'Michelle Tran', 'michelle.tran@example.test', '0400 000 107', '56 Hillcrest Avenue, Lennox Head NSW 2478', 'individual', 'cod', pg_temp.demo_at(155)),
    ('5eed0000-0000-4000-b000-000000000008', 'Tom Fletcher', 'tom.fletcher@example.test', '0400 000 108', '12 Riverside Drive, Ballina NSW 2478', 'individual', 'cod', pg_temp.demo_at(11)),
    ('5eed0000-0000-4000-b000-000000000009', 'Olivia Grant', 'olivia.grant@example.test', '0400 000 109', '5 Bay Road, Palm Beach QLD 4221', 'individual', 'cod', pg_temp.demo_at(47)),
    ('5eed0000-0000-4000-b000-000000000010', 'James Whitfield', 'james.whitfield@example.test', '0400 000 110', '27 Ridge Street, Mullumbimby NSW 2482', 'individual', 'cod', pg_temp.demo_at(52)),
    ('5eed0000-0000-4000-b000-000000000011', 'Coastline Custom Homes Pty Ltd', 'accounts@coastline-homes.example.test', '0400 000 111', 'Unit 4, 18 Industry Drive, Tweed Heads South NSW 2486', 'company', 'net_30', pg_temp.demo_at(165)),
    ('5eed0000-0000-4000-b000-000000000012', 'Tweed Strata Management', 'admin@tweed-strata.example.test', '0400 000 112', 'Suite 2, 10 Wharf Street, Tweed Heads NSW 2485', 'company', 'net_14', pg_temp.demo_at(27)),
    ('5eed0000-0000-4000-b000-000000000013', 'Harbourside Cafe Group Pty Ltd', 'accounts@harbourside-cafe.example.test', '0400 000 113', '2 Marine Parade, Coolangatta QLD 4225', 'company', 'net_14', pg_temp.demo_at(212)),
    ('5eed0000-0000-4000-b000-000000000014', 'Palm Grove Medical Centre', 'practice@palmgrove-medical.example.test', '0400 000 114', '120 Main Road, Kingscliff NSW 2487', 'company', 'net_30', pg_temp.demo_at(42)),
    ('5eed0000-0000-4000-b000-000000000015', 'Ridgeline Builders Pty Ltd', 'accounts@ridgeline-builders.example.test', '0400 000 115', '6 Trade Circuit, Burleigh Heads QLD 4220', 'company', 'net_30', pg_temp.demo_at(97));

  -- One row per job or quote. Day columns are days ago (book is days ahead): made, sent, approved,
  -- moved (into this stage), deposit paid, final invoice sent, final invoice paid. Amount is the
  -- quoted price ex GST. Stage 'declined' is a quote the client said no to. Q and J numbers are
  -- handed out oldest first.
  for r in
    with t (n, client, name, template, stage, amount, made, sent, approved, moved, deposit_paid, final_sent, final_paid, book) as (values
      ( 1,  6, 'Solar and battery enquiry',               'solar',          'lead',                   null,  2, null, null,   2, null, null, null, null),
      ( 2,  9, 'EV charger enquiry',                      'quick_estimate', 'lead',                   null,  4, null, null,   4, null, null, null, null),
      ( 3,  8, '6.6kW solar system',                      'solar',          'draft_quote',            9850,  5, null, null,   3, null, null, null, null),
      ( 4,  3, 'Kitchen and laundry renovation',          'renovation',     'draft_quote',            6420,  8, null, null,   8, null, null, null, null),
      ( 5, 12, 'Common area LED upgrade, 10 Wharf Street', 'quick_estimate', 'draft_quote',           14200, 13, null, null,   6, null, null, null, null),
      ( 6,  1, '13.2kW solar and 13.5kWh battery',        'solar',          'quote_sent',            27900,  9,    3, null,   3, null, null, null, null),
      ( 7,  4, 'Switchboard upgrade and RCBOs',           'quick_estimate', 'quote_sent',             3150, 14,   11, null,  11, null, null, null, null),
      ( 8, 15, 'New home electrical, Lot 14 Seaview Estate', 'new_build',   'quote_sent',            38500, 24,   18, null,  18, null, null, null, null),
      ( 9,  7, '10kWh battery add-on',                    'battery',        'quote_sent',            11900, 29,   26, null,  26, null, null, null, null),
      (10, 13, 'Cafe kitchen fit out power',              'renovation',     'quote_approved',        18600, 21,   15,    1,   1, null, null, null, null),
      (11,  2, '10kW solar system',                       'solar',          'deposit_paid',          14300, 30,   25,   12,   8,    8, null, null, null),
      (12, 14, 'LED lighting upgrade',                    'quick_estimate', 'awaiting_action',       22400, 40,   33,   20,   6,   15, null, null, null),
      (13, 10, 'Granny flat electrical',                  'new_build',      'awaiting_client_action', 16800, 50,  44,   30,   9,   25, null, null, null),
      (14, 11, 'New home electrical, 8 Seabreeze Close',  'new_build',      'ready_to_book',         42000, 70,   62,   40,   5,   33, null, null, null),
      (15, 12, 'Intercom and stairwell lighting repairs', 'quick_estimate', 'job_booked',             3600, 25,   20,   14,   2,   10, null, null,    8),
      (16, 15, 'Duplex rough-in, 31 Ocean Street',        'new_build',      'job_not_complete',      24800, 95,   88,   60,   3,   55, null, null, null),
      (17,  3, '8.8kW solar and 10kWh battery',           'solar',          'client_handover',       24600, 75,   68,   45,   2,   41, null, null, null),
      (18, 11, 'New home electrical, 3 Seabreeze Close',  'new_build',      'awaiting_payment',      39800, 160, 150,  120,  24,  115,   24, null, null),
      (19,  6, 'Switchboard upgrade',                     'quick_estimate', 'awaiting_payment',       2980, 35,   30,   22,   5,   20,    5, null, null),
      (20,  7, '6.6kW solar system',                      'solar',          'archived',              10400, 150, 142,  130,  88,  126,   96,   90, null),
      (21, 13, 'Shop fit out, 2 Marine Parade',           'renovation',     'archived',              21700, 210, 200,  185, 118,  180,  141,  120, null),
      (22,  5, 'EV charger and dedicated circuit',        'direct_job',     'ready_to_book',          2450,  6, null, null,   6, null, null, null, null),
      (23,  8, 'Downlights and smoke alarms',             'direct_job',     'job_booked',             1850, 10, null, null,   4, null, null, null,    1),
      (24, 14, 'Emergency and exit lighting test',        'direct_job',     'ready_to_invoice',       1320, 12, null, null,   3, null, null, null, null),
      (25, 10, 'Ceiling fans and extra power points',     'direct_job',     'complete',               1960, 20, null, null,   1, null,    6,    1, null),
      (26,  9, 'Pool pump circuit and garden lighting',   'quick_estimate', 'declined',               4750, 45,   40, null,  20, null, null, null, null)
    ),
    marked as (
      select t.*, t.template <> 'direct_job' as quoted,
             t.stage not in ('lead', 'draft_quote', 'quote_sent', 'declined') as is_job
      from t
    )
    select m.*,
           case when m.quoted then 5000 + row_number() over (partition by m.quoted order by m.made desc, m.n) end as q_no,
           case when m.is_job then 5000 + row_number() over (partition by m.is_job order by coalesce(m.approved, m.made) desc, m.n) end as j_no
    from marked m
    order by m.n
  loop
    select * into c from public.clients where id = ('5eed0000-0000-4000-b000-' || lpad(r.client::text, 12, '0'))::uuid;
    v_job := ('5eed0000-0000-4000-c000-' || lpad(r.n::text, 12, '0'))::uuid;
    v_quote := ('5eed0000-0000-4000-c100-' || lpad(r.n::text, 12, '0'))::uuid;
    v_centre := ('5eed0000-0000-4000-d000-' || lpad(r.n::text, 12, '0'))::uuid;
    -- the price as hours at $65 cost plus materials, with 20% markup on top
    v_hours := greatest(2, round(coalesce(r.amount, 0) / 1.2 * 0.45 / 65));
    v_labour := v_hours * 65;
    v_material := round(coalesce(r.amount, 0) / 1.2 - v_labour, 2);
    v_what := case r.template
      when 'solar' then 'Panels, inverter, rail and cable'
      when 'battery' then 'Battery, isolators and cable'
      when 'new_build' then 'Cable, boards, fittings and conduit'
      when 'renovation' then 'Cable, power points, lights and fittings'
      else 'Materials' end;

    if not r.is_job then
      -- a quote still with us or the client (or declined)
      insert into public.projects (id, name, client_id, client_name, client_email, client_phone, client_address,
                                   proposal_template, quote_number, status, pipeline_stage, created_by, created_at,
                                   sent_at, valid_until, declined_at, decline_reason, pipeline_stage_changed_at)
      values (v_job, r.name, c.id, c.name, c.email, c.phone, c.address, r.template, r.q_no,
              case r.stage when 'quote_sent' then 'sent' when 'declined' then 'declined' else 'draft' end,
              case when r.stage = 'declined' then 'archived' else r.stage end,
              v_sales, pg_temp.demo_at(r.made), pg_temp.demo_at(r.sent), v_today - r.sent + 30,
              case when r.stage = 'declined' then pg_temp.demo_at(r.moved) end,
              case when r.stage = 'declined' then 'Went with another quote' end,
              pg_temp.demo_at(r.moved));
      if r.amount is not null then
        insert into public.cost_centres (id, project_id, name, sort_order, estimated_labour_cost, estimated_material_cost, markup_percent, quoted_amount, invoiced_amount)
          values (v_centre, v_job, 'Labour & Materials', 1, v_labour, v_material, 20, r.amount, 0);
        insert into public.cost_centre_line_items (cost_centre_id, description, item_type, quantity, unit_cost, sort_order) values
          (v_centre, 'Electrician labour', 'labour', v_hours, 65, 1),
          (v_centre, v_what, 'material', 1, v_material, 2);
      end if;
      continue;
    end if;

    if r.quoted then
      -- the approved quote behind the job: kept as the frozen record, off the board (as Mark approved does)
      insert into public.projects (id, name, client_id, client_name, client_email, client_phone, client_address,
                                   proposal_template, quote_number, status, pipeline_stage, created_by, created_at,
                                   sent_at, valid_until, approved_at, approved_by, approval_method, accepted_at,
                                   accepted_signed_by_name, pipeline_stage_changed_at)
      values (v_quote, r.name, c.id, c.name, c.email, c.phone, c.address, r.template, r.q_no, 'approved', 'archived',
              v_sales, pg_temp.demo_at(r.made), pg_temp.demo_at(r.sent), v_today - r.sent + 30, pg_temp.demo_at(r.approved),
              case when c.client_type = 'company' then v_sales end,
              case when c.client_type = 'company' then 'email' else 'online' end,
              case when c.client_type = 'individual' then pg_temp.demo_at(r.approved) end,
              case when c.client_type = 'individual' then c.name end,
              pg_temp.demo_at(r.approved));
      insert into public.cost_centres (id, project_id, name, sort_order, estimated_labour_cost, estimated_material_cost, markup_percent, quoted_amount, invoiced_amount)
        values (('5eed0000-0000-4000-d100-' || lpad(r.n::text, 12, '0'))::uuid, v_quote, 'Labour & Materials', 1, v_labour, v_material, 20, r.amount, 0);
      insert into public.cost_centre_line_items (cost_centre_id, description, item_type, quantity, unit_cost, sort_order) values
        (('5eed0000-0000-4000-d100-' || lpad(r.n::text, 12, '0'))::uuid, 'Electrician labour', 'labour', v_hours, 65, 1),
        (('5eed0000-0000-4000-d100-' || lpad(r.n::text, 12, '0'))::uuid, v_what, 'material', 1, v_material, 2);
    end if;

    -- the job (Job Booked goes in as Ready to Book: the booking below moves it, as on the real site)
    insert into public.projects (id, name, client_id, client_name, client_email, client_phone, client_address,
                                 proposal_template, job_number, source_quote_id, status, pipeline_stage, created_by,
                                 created_at, approved_at, completed_at, pipeline_stage_changed_at)
    values (v_job, r.name, c.id, c.name, c.email, c.phone, c.address, r.template, r.j_no,
            case when r.quoted then v_quote end, 'in_progress',
            case when r.stage = 'job_booked' then 'ready_to_book' else r.stage end,
            case when r.quoted then v_sales else v_admin end,
            pg_temp.demo_at(coalesce(r.approved, r.made)), pg_temp.demo_at(r.approved),
            case when r.stage in ('complete', 'archived') then pg_temp.demo_at(r.final_paid) end,
            pg_temp.demo_at(r.moved));
    if r.quoted then
      insert into public.cost_centres (id, project_id, name, sort_order, estimated_labour_cost, estimated_material_cost, markup_percent, quoted_amount, invoiced_amount)
        values (v_centre, v_job, 'Labour & Materials', 1, v_labour, v_material, 20, r.amount, 0);
      insert into public.cost_centre_line_items (cost_centre_id, description, item_type, quantity, unit_cost, sort_order) values
        (v_centre, 'Electrician labour', 'labour', v_hours, 65, 1),
        (v_centre, v_what, 'material', 1, v_material, 2);
    else
      -- a job with no quote, made as + New job does it
      insert into public.cost_centres (id, project_id, name, sort_order, markup_percent, invoiced_amount)
        values (v_centre, v_job, 'Labour & Materials', 0, 45, 0);
    end if;

    -- Awaiting Our Action: a task that must be done before booking (without one the site moves it to Ready to Book)
    if r.stage = 'awaiting_action' then
      insert into public.job_tasks (id, project_id, description, task_type, required_before_scheduling, completed, created_by, created_at)
        values (('5eed0000-0000-4000-a100-' || lpad(r.n::text, 12, '0'))::uuid, v_job, 'Order the LED fittings (supplier quote is back)',
                'prejob', true, false, v_admin, pg_temp.demo_at(r.moved));
    end if;

    -- The final invoice (the rest of a quoted job, or all of a job with no quote) goes in before the deposit:
    -- with only a paid deposit, Awaiting Payment moves itself to Complete ("every invoice is paid").
    -- Invoices are numbered SI-demo-<id> until the end.
    if r.final_sent is not null then
      v_inv := ('5eed0000-0000-4000-e100-' || lpad(r.n::text, 12, '0'))::uuid;
      v_part := round(r.amount * case when r.quoted then 0.90 else 1 end, 2);
      insert into public.invoices (id, project_id, description, invoice_number, labour_amount, material_amount, stc_amount, bstc_amount,
                                   claim_percent, is_deposit, sent_at, due_date, paid_at, created_by, created_at)
        values (v_inv, v_job, 'Final invoice', 'SI-demo-' || v_inv, round(v_part * 0.45, 2), v_part - round(v_part * 0.45, 2), 0, 0,
                case when r.quoted then 90 else 100 end, false, pg_temp.demo_at(r.final_sent), v_today - r.final_sent + 14,
                pg_temp.demo_at(r.final_paid), v_admin, pg_temp.demo_at(r.final_sent));
      insert into public.invoice_claims (invoice_id, cost_centre_id, labour_amount, material_amount, stc_amount, bstc_amount, claim_percent)
        values (v_inv, v_centre, round(v_part * 0.45, 2), v_part - round(v_part * 0.45, 2), 0, 0, case when r.quoted then 90 else 100 end);
      insert into public.invoice_events (invoice_id, kind, detail, actor_id, actor_label, created_at) values
        (v_inv, 'created', 'Final invoice: 1 stage', v_admin, null, pg_temp.demo_at(r.final_sent)),
        (v_inv, 'emailed', 'To ' || c.email, v_admin, null, pg_temp.demo_at(r.final_sent));
      if r.final_paid is not null then
        insert into public.invoice_events (invoice_id, kind, detail, actor_id, actor_label, created_at)
          values (v_inv, 'paid', 'Paid (' || to_char(v_part * 1.1, 'FM$999,990.00') || ' received)', v_admin, null, pg_temp.demo_at(r.final_paid));
      end if;
    end if;

    -- the 10% deposit, made when the quote was approved
    if r.quoted then
      v_inv := ('5eed0000-0000-4000-e000-' || lpad(r.n::text, 12, '0'))::uuid;
      v_part := round(r.amount * 0.10, 2);
      insert into public.invoices (id, project_id, description, invoice_number, labour_amount, material_amount, stc_amount, bstc_amount,
                                   claim_percent, is_deposit, sent_at, due_date, paid_at, created_by, created_at)
        values (v_inv, v_job, 'Deposit', 'SI-demo-' || v_inv, round(v_part * 0.45, 2), v_part - round(v_part * 0.45, 2), 0, 0,
                10, true, pg_temp.demo_at(r.approved), v_today - r.approved + 7, pg_temp.demo_at(r.deposit_paid), null, pg_temp.demo_at(r.approved));
      insert into public.invoice_claims (invoice_id, cost_centre_id, labour_amount, material_amount, stc_amount, bstc_amount, claim_percent)
        values (v_inv, v_centre, round(v_part * 0.45, 2), v_part - round(v_part * 0.45, 2), 0, 0, 10);
      insert into public.invoice_events (invoice_id, kind, detail, actor_id, actor_label, created_at) values
        (v_inv, 'created', 'Deposit invoice (10%) made when the quote was approved', null, 'the quote approval', pg_temp.demo_at(r.approved)),
        (v_inv, 'emailed', 'To ' || c.email, v_sales, null, pg_temp.demo_at(r.approved));
      if r.deposit_paid is not null then
        insert into public.invoice_events (invoice_id, kind, detail, actor_id, actor_label, created_at)
          values (v_inv, 'paid', 'Paid (' || to_char(v_part * 1.1, 'FM$999,990.00') || ' received)', v_admin, null, pg_temp.demo_at(r.deposit_paid));
      end if;
    end if;

    -- Job Booked: a day on the Schedule for the test sparky (a weekday), which moves the card to Job Booked
    if r.book is not null then
      v_day := pg_temp.demo_weekday(v_today + r.book);
      insert into public.schedule_assignments (id, staff_id, project_id, assignment_date, start_time, end_time, block_type, note, created_by, client_informed_at)
        values (('5eed0000-0000-4000-f000-' || lpad(r.n::text, 12, '0'))::uuid, v_sparky, v_job, v_day, '07:00', '15:30', 'job', '', v_admin, now());
      update public.projects set pipeline_stage_changed_at = pg_temp.demo_at(r.moved) where id = v_job;
    end if;
  end loop;

  -- The Plan under the board: an approved job gets its window on the plan by itself (job-plan.js
  -- placeJobWindow), days on site from its labour hours and the crew. Jobs with no quote get none, as on
  -- the real site. Start is days from today (Job Booked on its booking day); hold puts it on hold instead;
  -- told is how many days ago the client was emailed the dates.
  insert into public.job_windows (id, project_id, onsite_days, crew_size, lead_weeks, start_date, end_date, promised_start, promised_end,
                                  client_confirmed_at, client_confirmed_how, hold_reason, hold_note, held_at, quoter_id, created_at)
  select ('5eed0000-0000-4000-9000-' || lpad(w.n::text, 12, '0'))::uuid, p.id, d.days, v_crew, 2, s.start_date, s.end_date,
         case when w.told is not null then s.start_date end, case when w.told is not null then s.end_date end, -- the dates the client was told
         pg_temp.demo_at(w.told), case when w.told is not null then 'email' end,
         w.hold, w.note, case when w.hold is not null then pg_temp.demo_at(3) end, v_sales, p.approved_at
  from (values
      (10,  21, null::text, null::text, null::int),           -- Quote Approved: first gap after the lead time
      (11,  14, null, null, 6),                               -- Deposit Paid: dates sent to the client
      (12,  28, null, null, null),                            -- Awaiting Our Action: after the fittings arrive
      (13, null, 'client', 'Waiting on the client to pick tiles and fittings', null),
      (14,   7, null, null, 4),                               -- Ready to Book
      (15,   8, null, null, 2),                               -- Job Booked: its booking day
      (16, -10, null, null, 20)                               -- Job Not Complete: started, a few days to go
    ) as w (n, start, hold, note, told)
  join public.projects p on p.id = ('5eed0000-0000-4000-c000-' || lpad(w.n::text, 12, '0'))::uuid
  cross join lateral (
    select greatest(1, ceil(coalesce(sum(li.quantity), 0) / (v_crew * v_day_hours))) as days
    from public.cost_centres cc join public.cost_centre_line_items li on li.cost_centre_id = cc.id
    where cc.project_id = p.id and li.item_type = 'labour') d
  cross join lateral (
    select case when w.hold is null then pg_temp.demo_weekday(v_today + w.start) end as start_date,
           case when w.hold is null then pg_temp.demo_workday_end(pg_temp.demo_weekday(v_today + w.start), d.days::int) end as end_date) s;

  -- SI numbers oldest first, and each stage's invoiced total
  update public.invoices i set invoice_number = 'SI' || (5000 + o.rn)
    from (select id, row_number() over (order by sent_at, id) as rn from public.invoices where id::text like '5eed0000-%') o
    where i.id = o.id;
  update public.cost_centres cc set invoiced_amount = coalesce((
      select sum(ic.labour_amount + ic.material_amount) from public.invoice_claims ic where ic.cost_centre_id = cc.id), 0)
    where cc.id::text like '5eed0000-%';

  -- The site wrote a job activity line for each invoice step and stage move as it went in, stamped now:
  -- give them the real SI number and the day it happened.
  update public.activity_log a set description = replace(a.description, 'SI-demo-' || i.id::text, i.invoice_number), created_at = e.created_at
    from public.invoices i join public.invoice_events e on e.invoice_id = i.id
    where i.id::text like '5eed0000-%' and a.entity_id = i.project_id and a.action = 'invoice_' || e.kind
      and strpos(a.description, 'SI-demo-' || i.id::text) > 0;
  update public.activity_log a set created_at = p.pipeline_stage_changed_at
    from public.projects p
    where p.id::text like '5eed0000-%' and a.entity_id = p.id and a.action = 'stage_moved';

  -- Everyone with a login has "opened" these jobs, so the new activity dots start clean (spec A44).
  insert into public.job_views (profile_id, project_id, seen_at)
    select pf.id, p.id, now() from public.profiles pf cross join public.projects p
    where pf.active and p.id::text like '5eed0000-%'
    on conflict do nothing;
end $$;
