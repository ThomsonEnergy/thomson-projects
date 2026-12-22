-- Subcontract solar install rate card (backlog item 165, owner 21 Dec 2026).
-- A second price list on the engine built for disconnect and reconnect (20261220000000): a solar
-- company supplies the gear, we install it, and the job is billed from one card of prebuilds counted
-- on the crew's sheet. One visit, one cost centre. What is different about each list lives in
-- public/js/service-lists.js; the prices, questions, words and photo list are data, set here once.
--
--  * projects.service_list: which price list the job is billed from. Every price list job so far
--    is a disconnect and reconnect, so those are filled with 'reconnect'.
--  * service_price_items: list (which price list the row is on), heading and label (for a prebuild
--    from another category put on the card), follows_prebuild (the price is the prebuild's own),
--    crew_counts (off: only the office fills it in). fills_from takes every booking answer in
--    SERVICE_STARTS (service-lists.js).
--  * inspection_checklist_templates.service_list: which list a job sheet's photos belong to.
--  * company_settings: the rate card link's token, the install booking questions, and the words on
--    the card (who supplies what, the note under each heading, the terms).
--  * Seeded so it works on day one: the card's 50 rows with their prebuilds, and the crew's photo
--    list. Both only when none exist yet, so a second run never overwrites the owner's later edits.
-- Disconnect and reconnect rows, jobs and sheets keep every value they have: the only writes to
-- existing rows are the new columns. No new tables, policies or functions. Safe to run twice.

-- ---------------------------------------------------------------- which list a job is billed from
alter table public.projects add column if not exists service_list text check (service_list in ('reconnect', 'install'));
comment on column public.projects.service_list is 'Which price list the job is billed from (reconnect or install, see public/js/service-lists.js). Null when the job is not billed from a price list.';
update public.projects set service_list = 'reconnect' where service_price_job and service_list is null;

-- ---------------------------------------------------------------- the price list rows
alter table public.service_price_items add column if not exists list text not null default 'reconnect' check (list in ('reconnect', 'install')); -- which price list the row is on
alter table public.service_price_items add column if not exists heading text;      -- the card heading the row sits under; null = the prebuild's subcategory
alter table public.service_price_items add column if not exists label text;        -- the card's own words for a prebuild made for something else; null = the prebuild's name
alter table public.service_price_items add column if not exists follows_prebuild boolean not null default false; -- the price is the prebuild's own price, unit_price is not used
alter table public.service_price_items add column if not exists crew_counts boolean not null default true;       -- false = only the office fills it in
create index if not exists service_price_items_list_sort on public.service_price_items (list, sort_order);

-- fills_from: exactly the keys of SERVICE_STARTS in public/js/service-lists.js. Done inside a block
-- so the constraint swap is one statement.
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'service_price_items_fills_from_check' and conrelid = 'public.service_price_items'::regclass) then
    execute 'alter table public.service_price_items drop constraint service_price_items_fills_from_check';
  end if;
  execute 'alter table public.service_price_items add constraint service_price_items_fills_from_check check (fills_from in (
    ''panel_count'', ''roof_change'', ''dc_metres'', ''inverter_count'', ''three_phase'', ''tile_feet'', ''klip_lok'', ''steep_roof'',
    ''double_storey'', ''tilt_frames'', ''extra_faces'', ''edge_metres'', ''microinverters'', ''optimisers'', ''meter_single'', ''meter_three'',
    ''battery_count'', ''battery_metres'', ''old_panels'', ''travel_100'', ''travel_150'', ''gear_pickup''))';
end $$;

-- ---------------------------------------------------------------- which list a job sheet's photos are for
alter table public.inspection_checklist_templates add column if not exists service_list text check (service_list in ('reconnect', 'install'));
update public.inspection_checklist_templates set service_list = 'reconnect' where checklist_type = 'job_sheet' and service_list is null;

-- ---------------------------------------------------------------- the link, the questions, the words
alter table public.company_settings add column if not exists install_card_token uuid not null default gen_random_uuid();

-- The booking questions. A question: key, label, type (number, choice, date, text, longtext), options
-- for a choice, needed (the price cannot be worked out without it), default (what a blank answer
-- means), only (asked only when another answer is this, or over this number). The choices are the
-- exact words service-lists.js compares with. Each long text sits inside a block so it goes to the
-- database in one piece.
do $$
begin
  alter table public.company_settings add column if not exists install_booking_questions jsonb not null default $json$[
  {"key": "panel_count", "label": "How many solar panels?", "type": "number", "needed": true},
  {"key": "roof", "label": "What is the roof?", "type": "choice", "options": ["Tin (corrugated or Trimdek)", "Klip-Lok or standing seam", "Tile"], "needed": true},
  {"key": "tile_feet", "label": "How many tile feet (roof hooks) does the layout show?", "type": "number", "needed": true, "only": {"key": "roof", "is": "Tile"}},
  {"key": "pitch", "label": "How steep is the roof?", "type": "choice", "options": ["28 degrees or less", "Over 28 degrees"], "default": "28 degrees or less"},
  {"key": "storeys", "label": "How many storeys?", "type": "choice", "options": ["Single storey", "Double storey"], "default": "Single storey"},
  {"key": "tilt", "label": "Are the panels on tilt frames?", "type": "choice", "options": ["No", "Yes"], "default": "No"},
  {"key": "roof_faces", "label": "How many roof faces have panels?", "type": "number"},
  {"key": "edge_metres", "label": "Edge protection, in metres (0 if none)", "type": "number"},
  {"key": "inverter_count", "label": "How many inverters? (0 with microinverters)", "type": "number", "needed": true},
  {"key": "phases", "label": "Is the supply single or three phase?", "type": "choice", "options": ["Single phase", "Three phase"], "default": "Single phase"},
  {"key": "dc_metres", "label": "DC cable run from the panels to the inverter, in metres", "type": "number", "needed": true},
  {"key": "panel_electronics", "label": "Microinverters or optimisers?", "type": "choice", "options": ["None", "Microinverters", "Optimisers"], "default": "None"},
  {"key": "meter", "label": "Is there a consumption meter to fit?", "type": "choice", "options": ["No", "Yes"], "default": "No"},
  {"key": "battery_count", "label": "How many batteries? (0 if none)", "type": "number"},
  {"key": "battery_metres", "label": "How far is the battery from the main switchboard, in metres?", "type": "number", "only": {"key": "battery_count", "over": 0}},
  {"key": "old_panels", "label": "Old panels to take off first (0 if none)", "type": "number"},
  {"key": "distance", "label": "How far is the site from Fernvale?", "type": "choice", "options": ["Within 50 km", "50 to 100 km", "100 to 150 km", "Over 150 km"], "needed": true},
  {"key": "gear", "label": "How does the gear get there?", "type": "choice", "options": ["Delivered to site", "Delivered to our Fernvale shed", "Please pick it up"], "default": "Delivered to site"},
  {"key": "homeowner_name", "label": "Customer's name", "type": "text"},
  {"key": "homeowner_phone", "label": "Customer's phone", "type": "text"},
  {"key": "install_day", "label": "Day you would like it installed", "type": "date"},
  {"key": "notes", "label": "Anything else (where the inverter goes, access, parking, pets, roof damage)", "type": "longtext"}
]$json$::jsonb;
end $$;

-- The words on the card, written to the solar company reading it. Every line of the card that is
-- not a fixed price each (by quote, cost plus, included, free, Schedule of Rates, not done) is in
-- the note under its heading. Edited under the card on the Prebuilds page.
do $$
begin
  alter table public.company_settings add column if not exists install_card jsonb not null default $json${
  "intro": "Our prices for installing solar and batteries for other solar companies. You supply the gear and we fit it with our own cable and conduit. Send us the job pack and we send back the expected price; the final price is what was installed on the day, counted on our sheet with photos.",
  "they_supply": "Panels, inverters, the rail kit (rail, mids, ends, feet, joiners), batteries and their gateway or backup box, meters and CTs, optimisers or microinverters, tilt frames and wifi dongles.",
  "we_supply": "DC and AC cable, conduit and fittings, the AC isolator, earthing, MC4 plugs, roof entry flashing, fixings and sealant, labels, and tile feet (charged each).",
  "notes": {
    "Roof extras": "These are on top of the install price. Three storey, ground mount or anything needing an engineer: by quote. We do not work on asbestos, slate, pressed metal tile, or brittle or unsafe roofs.",
    "Electrical": "Supply upgrade, service fuse or any Level 2 work: by quote. We are Level 2, so it is one booking.",
    "Battery": "Over 40 kWh, three phase or commercial: by quote.",
    "Gear short on the day": "From our stock, so the job still finishes. Anything else from our stock: cost plus 45%. If we have to leave site to get it: our Schedule of Rates for the trip. If our rail does not fit your clamps, the whole run is done in ours and charged from this list.",
    "Travel and gear": "Sites within 50 km of Fernvale: travel is included. Further than 150 km: by quote, with accommodation at cost. Gear delivered to site or to our Fernvale shed: free.",
    "When it is not our doing": "Waiting on site past 30 minutes: our Schedule of Rates, per person hour. Work on a Saturday at your request is charged at 1.5 times these prices, and on a Sunday or public holiday at 2 times. Anything not on this card: our Schedule of Rates, with materials at cost plus 45%, okayed by text first (up to $300 without asking). Wet weather or unsafe wind: we rebook, no charge either way. Our own workmanship: fixed free.",
    "Paperwork": "Included: STC photos, serial numbers, commissioning sheet, CCEW (NSW) or Qld certificate and installer sign off, sent the day we finish. You create and claim the STCs."
  },
  "terms": [
    "Prices are ex GST, good to 30 June 2027, with 30 days' notice of a change.",
    "Invoiced the day the install is finished, due in 7 days. Payment is not tied to the STC payment, your customer paying you or the meter change. A new company pays for its first three jobs before the install day. Interest on late invoices as in our terms.",
    "Send the job pack 3 business days before: address, your customer's name and phone, layout, single line diagram, gear list, grid approval, and photos of the roof, switchboard and meter. We send the expected price back from the pack; the final price is what is installed on the day, counted on our sheet with photos.",
    "Your gear is counted when it arrives, anything short or damaged is reported with photos that day, and it stays yours (your risk and insurance) until installed.",
    "Gear must be on the CEC approved lists. Our accredited installer can refuse a design or product that does not comply; the wasted trip charge then applies.",
    "Roof: damage already there is photographed before we start. Brittle tiles that break under normal care are not ours; spare tiles are your customer's to supply.",
    "Not included: the meter change (your customer's energy retailer), roof repairs, tree trimming, council approval, internet on site.",
    "Our workmanship is warranted for the minimum period under the New Energy Tech Consumer Code, 5 years today. Your gear is under its maker's warranty through you.",
    "Licences (NSW and Qld contractor, SAA) and insurance certificates on request."
  ]
}$json$::jsonb;
end $$;

-- ---------------------------------------------------------------- the card's rows (only when there are none)
-- One row of the list below per fixed price on the card, in the card's order. Each gets a prebuild in
-- the category "Subcontract solar install" (its heading is the subcategory) and a row on the list.
--   made of labour     one labour line at the price
--   made of material   one material line at the price less our 45% markup, so it comes back to the price
--   made of inverter   the parts of the live "Solar Inverter Installation" prebuild with its labour at 4 hours
--   made of dc         no new prebuild: the row is the live "Solar DC Circuit (Per Metre)" prebuild, at its own price
-- Where one of those two live prebuilds is not there (the staging database), a labour line and one
-- material lump that come to the same price stand in for it.
-- The last three headings are filled in by the office only, not on the crew's sheet.
do $$
declare
  r record;
  v_id uuid;
  v_parts integer;
begin
  if exists (select 1 from public.service_price_items where list = 'install') then
    return;
  end if;

  for r in
    select * from (values
      -- n, heading, name, what is included, made of, price ex GST, per, minimum charged, starts from (booking answer), follows the prebuild's price
      (1, 'The install', 'Panel install', 'Your rail and panels fitted on a tin roof, single storey, pitch to 28 degrees, commissioned and handed over.', 'labour', 99.98, 'panel', 16, 'panel_count', false),
      (2, 'The install', 'Solar DC circuit, our cable in conduit', 'Our DC cable in conduit, from the panels to the inverter.', 'dc', 24.31, 'metre', null, 'dc_metres', true),
      (3, 'The install', 'Inverter install', '4 hours, with our 6 m of AC cable, isolator and plugs.', 'inverter', 712.73, 'each', null, 'inverter_count', false),

      (4, 'Roof extras', 'Tile roof: tile feet', 'Supplied and fitted.', 'labour', 80, 'each', null, 'tile_feet', false),
      (5, 'Roof extras', 'Roof over 28 degrees', '', 'labour', 50, 'panel', null, 'steep_roof', false),
      (6, 'Roof extras', 'Edge protection', '', 'labour', 26, 'metre', null, 'edge_metres', true),
      (7, 'Roof extras', 'Klip-Lok or standing seam', '', 'labour', 10, 'panel', null, 'klip_lok', false),
      (8, 'Roof extras', 'Tilt frames', 'Fitting your tilt frames.', 'labour', 35, 'panel', null, 'tilt_frames', false),
      (9, 'Roof extras', 'Double storey', '', 'labour', 20, 'panel', null, 'double_storey', false),
      (10, 'Roof extras', 'Roof face after the second', 'Each roof face with panels after the first two.', 'labour', 120, 'each', null, 'extra_faces', false),

      (11, 'Electrical', 'Switchboard: RCBO', '', 'labour', 120, 'each', null, null, false),
      (12, 'Electrical', 'Switchboard: 12 pole enclosure', '', 'labour', 150, 'each', null, null, false),
      (13, 'Electrical', 'Three phase inverter', 'On top of the inverter install.', 'labour', 150, 'each', null, 'three_phase', false),
      (14, 'Electrical', 'Microinverters', '', 'labour', 20, 'panel', null, 'microinverters', false),
      (15, 'Electrical', 'Optimisers', '', 'labour', 12, 'each', null, 'optimisers', false),
      (16, 'Electrical', 'Consumption meter and CTs, single phase', '', 'labour', 120, 'each', null, 'meter_single', false),
      (17, 'Electrical', 'Consumption meter and CTs, three phase', '', 'labour', 180, 'each', null, 'meter_three', false),
      (18, 'Electrical', 'Generation signalling device', 'Queensland, 10 kVA and over.', 'labour', 150, 'each', null, null, false),
      (19, 'Electrical', 'AC run past 6 m', 'Each metre past the 6 m in the inverter install.', 'labour', 18, 'metre', null, null, false),
      (20, 'Electrical', 'Trench by hand in soil', 'Conduit laid and backfilled.', 'labour', 70, 'metre', null, null, false),
      (21, 'Electrical', 'Main switch replaced', '', 'labour', 180, 'each', null, null, false),
      (22, 'Electrical', 'Earth stake and main earth', '', 'labour', 180, 'each', null, null, false),
      (23, 'Electrical', 'EV charger', 'Within 10 m of the switchboard.', 'labour', 600, 'each', null, null, false),

      (24, 'Battery', 'Battery install', 'Blackout protection included.', 'labour', 1500, 'each', null, 'battery_count', false),
      (25, 'Battery', 'Battery more than 3 m from the main switchboard', 'Each metre past 3 m.', 'labour', 50, 'metre', null, 'battery_metres', false),
      (26, 'Battery', 'Bollard', '', 'labour', 100, 'each', null, null, false),
      (27, 'Battery', 'FC sheet behind the battery', '', 'labour', 250, 'each', null, null, false),
      (28, 'Battery', 'Extra battery module in the stack', '', 'labour', 80, 'each', null, null, false),
      (29, 'Battery', 'Extra battery stack or cabinet', '', 'labour', 450, 'each', null, null, false),
      (30, 'Battery', 'Backup circuit after the fourth', '', 'labour', 60, 'each', null, null, false),
      (31, 'Battery', 'Smoke alarm by the battery', 'Supplied and fitted.', 'labour', 160, 'each', null, null, false),

      (32, 'Old system', 'Remove old panels and rail', 'Holes sealed.', 'labour', 35, 'panel', null, 'old_panels', false),
      (33, 'Old system', 'Take away and recycle old panels', '', 'labour', 20, 'panel', null, null, false),
      (34, 'Old system', 'Remove old inverter and isolators', '', 'labour', 80, 'each', null, null, false),

      (35, 'Gear short on the day', 'Rail from our stock', '', 'material', 20, 'metre', null, null, false),
      (36, 'Gear short on the day', 'Mid clamp from our stock', '', 'material', 6, 'each', null, null, false),
      (37, 'Gear short on the day', 'End clamp from our stock', '', 'material', 6, 'each', null, null, false),
      (38, 'Gear short on the day', 'Rail joiner from our stock', '', 'material', 12, 'each', null, null, false),
      (39, 'Gear short on the day', 'Roof foot (tin) from our stock', '', 'material', 8, 'each', null, null, false),
      (40, 'Gear short on the day', 'Klip-Lok clamp from our stock', '', 'material', 12, 'each', null, null, false),

      (41, 'Travel and gear', 'Travel, 50 to 100 km', 'Sites 50 to 100 km from Fernvale.', 'labour', 180, 'visit', null, 'travel_100', false),
      (42, 'Travel and gear', 'Travel, 100 to 150 km', 'Sites 100 to 150 km from Fernvale.', 'labour', 360, 'visit', null, 'travel_150', false),
      (43, 'Travel and gear', 'We pick the gear up', 'From Tweed or the Gold Coast.', 'labour', 120, 'pickup', null, 'gear_pickup', false),
      (44, 'Travel and gear', 'Gear stored with us past 14 days', '', 'labour', 25, 'pallet a week', null, null, false),
      (45, 'Travel and gear', 'Site check before the job', 'A check from photos is free.', 'labour', 180, 'visit', null, null, false),

      (46, 'When it is not our doing', 'Wasted trip', 'Nobody home, no access, gear missing or wrong, design cannot be built, no grid approval or an unsafe roof.', 'labour', 450, 'visit', null, null, false),
      (47, 'When it is not our doing', 'Cancelled or moved inside 2 business days', '', 'labour', 300, 'job', null, null, false),
      (48, 'When it is not our doing', 'Return visit for your gear, wifi or monitoring', 'For your gear, your customer''s wifi or monitoring. The first hour is included, then our Schedule of Rates.', 'labour', 180, 'visit', null, null, false),

      (49, 'Paperwork', 'Design sign off by our accredited designer', '', 'labour', 150, 'job', null, null, false),
      (50, 'Paperwork', 'Grid application lodged by us', '', 'labour', 120, 'each', null, null, false)
    ) as card (n, heading, name, about, made_of, price, per, minimum, starts, follows)
    order by n
  loop
    v_id := null;
    if r.made_of = 'dc' then
      select p.id into v_id from public.prebuilds p where p.name = 'Solar DC Circuit (Per Metre)' order by p.created_at limit 1;
    end if;

    if v_id is null and r.made_of = 'dc' then
      insert into public.prebuilds (name, client_description, category) values ('Solar DC Circuit (Per Metre)', r.about, 'Electrical') returning id into v_id;
      insert into public.prebuild_components (prebuild_id, item_type, description, quantity, unit_cost, sort_order) values
        (v_id, 'labour', 'Licensed Electrical Specialist', 0.14, 122.73, 0),
        (v_id, 'material', 'Our cable and conduit', 1, 4.9148, 1);
    elsif v_id is null then
      insert into public.prebuilds (name, client_description, category, subcategory) values (r.name, r.about, 'Subcontract solar install', r.heading) returning id into v_id;
      if r.made_of = 'inverter' then
        insert into public.prebuild_components (prebuild_id, item_type, description, quantity, unit_cost, sort_order)
          select v_id, c.item_type, c.description, case when c.item_type = 'labour' then 4 else c.quantity end, c.unit_cost, c.sort_order
          from public.prebuild_components c
          where c.prebuild_id = (select p.id from public.prebuilds p where p.name = 'Solar Inverter Installation' order by p.created_at limit 1);
        get diagnostics v_parts = row_count;
        if v_parts = 0 then
          insert into public.prebuild_components (prebuild_id, item_type, description, quantity, unit_cost, sort_order) values
            (v_id, 'labour', 'Licensed Electrical Specialist', 4, 122.73, 0),
            (v_id, 'material', 'Our cable, isolator and plugs', 1, 152.9724, 1);
        end if;
      else
        insert into public.prebuild_components (prebuild_id, item_type, description, quantity, unit_cost, sort_order) values
          (v_id, r.made_of, r.name || case when r.per = 'each' then ', each' else ', per ' || r.per end, 1,
           case when r.made_of = 'material' then round(r.price / 1.45, 4) else r.price end, 0);
      end if;
    end if;

    -- heading and label only where the prebuild sits in another category (the DC circuit): for the
    -- rest the heading is the prebuild's subcategory, which the editor changes
    insert into public.service_price_items (prebuild_id, list, heading, label, shown, unit_price, unit_label, min_quantity, disconnect_share, fills_from, follows_prebuild, crew_counts, sort_order)
    values (v_id, 'install',
      case when r.made_of = 'dc' then r.heading end,
      case when r.made_of = 'dc' then r.name end,
      true, r.price, r.per, r.minimum, 0, r.starts, r.follows,
      r.heading not in ('Travel and gear', 'When it is not our doing', 'Paperwork'),
      r.n)
    on conflict (prebuild_id) do nothing;
  end loop;
end $$;

-- ---------------------------------------------------------------- the crew's photo list (only when there is none)
-- It goes after the sheets already there, so the code live before this release, which takes the
-- first job sheet it finds, still gets the disconnect and reconnect one.
do $$
declare
  v_template uuid;
begin
  if not exists (select 1 from public.inspection_checklist_templates where service_list = 'install') then
    insert into public.inspection_checklist_templates (name, checklist_type, active, service_list, sort_order)
      select 'Subcontract install sheet', 'job_sheet', true, 'install', coalesce(max(t.sort_order), 0) + 1
      from public.inspection_checklist_templates t where t.checklist_type = 'job_sheet'
      returning id into v_template;
    insert into public.inspection_checklist_items (template_id, item_type, label, description, required, sort_order) values
      (v_template, 'photo', 'Roof before we start', 'Any damage already there, close up', true, 1),
      (v_template, 'photo', 'Installer on site: start', 'A photo with the accredited installer in it, for the STC claim', true, 2),
      (v_template, 'photo', 'Installer on site: during', 'A photo with the accredited installer in it, for the STC claim', true, 3),
      (v_template, 'photo', 'Installer on site: finished', 'A photo with the accredited installer in it, for the STC claim', true, 4),
      (v_template, 'photo', 'Panel serial numbers', 'Every serial readable: a photo of the sheet or the labels', true, 5),
      (v_template, 'photo', 'Panel nameplate', 'Brand, model and watts must be readable', true, 6),
      (v_template, 'photo', 'Rail and roof fixings', 'Before the panels cover them', true, 7),
      (v_template, 'photo', 'Finished array', 'The whole array, wide', true, 8),
      (v_template, 'photo', 'Inverter nameplate', 'Brand, model and serial number', true, 9),
      (v_template, 'photo', 'Inverter, isolators and labels', 'The finished inverter with its isolators and labels in view', true, 10),
      (v_template, 'photo', 'Switchboard', 'Door open, solar breaker and labels in view', true, 11),
      (v_template, 'photo', 'Battery nameplate', 'If there is a battery: brand, model and serial number', false, 12),
      (v_template, 'photo', 'Battery installed', 'If there is a battery: the finished install', false, 13),
      (v_template, 'photo', 'Gear short or damaged', 'If anything was: what was short or damaged', false, 14);
  end if;
end $$;
