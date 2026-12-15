-- Item 133: battery options on a proposal (product sheets, brand points, alternatives, the AI pick).
--
-- 1. products: one row per exact part (a battery module, an inverter, a gateway): brand, part
--    number, the name a client reads, nominal and usable kWh, and whether it is on the CEC approved
--    list (with the date someone checked). Kept in Settings. Staff read; only Admin writes.
-- 2. brand_points: the pros and cons of a brand, one point a row: where it came from (the maker's
--    document, or our experience), when it matters (tags), and a "checked" tick. Only a checked
--    point can reach a client. Staff read; only Admin writes.
-- 3. company_settings.bstc_rules: the battery STC factor for each period and the size tiers, so
--    TEops can work out a battery's STCs from its usable kWh. A date no period covers gives no
--    figure (staff type the count, as before). Only the two periods the CER has published are
--    seeded: May to December 2026 (6.8) and January to June 2027 (5.7).
-- 4. projects: system_products (the parts picked on the quote, a snapshot of their sheet rows with
--    a quantity each), alternative_of (this quote is an alternative shown on that quote's
--    proposal), option_label (what the option is called on the proposal), recommended_option_id
--    (on the main quote: which of the group we recommend, blank means the main quote itself) and
--    option_advice (on the main quote: the AI's draft of which option suits this job, the points
--    that apply and its questions, with who looked at it and when).
--    An alternative is a whole quote of its own (its own stages, credits and savings), so every
--    existing total, deposit and job copy works on it unchanged. It shares the main quote's number.
--    Deleting a quote deletes its alternatives (a trigger, see below). chosen_option_id and
--    chosen_option_at (on the main quote) are the option an acceptance holds the quote for and
--    when, so two options can never both be accepted. A hold only counts for two minutes: an
--    acceptance that stopped before its job was made never blocks the other option for good.
-- 5. get_quote_by_token also returns system_products, alternative_of and option_label.
-- 6. quote_option_on_proposal(option): an alternative is on the client's proposal only once it has
--    been put there (option_ready_at: at once on a quote not yet sent, by a person's click on one
--    the client already has), has a price, and its price, parts or battery size differ from the
--    main quote it was copied from.
--    get_quote_options(token): for the client's proposal, every open option of the quote's group
--    (each as get_quote_by_token returns it), which one is recommended, and the reviewed advice
--    with its checked points in words (only while it is about the option recommended now and the
--    options as they were when it was reviewed: move the mark, rename an option or change its
--    parts and the reasons come off). null for a quote that never had an alternative. Public by
--    the quote's own random token, like the proposal.
-- 7. claim_quote_option(quote) and settle_quote_options(quote): only the server calls them, when a
--    quote is approved. The first holds the quote for one option (or says another option has it);
--    the second, once that option is approved, declines the others and makes the approved option
--    the quote itself. Each is one step: all of it happens or none of it.
--    quote_option_take_lead(quote): an accepted alternative takes the quote's lead and referrer once
--    its job exists, so the lead reward, the link bonus and the lead's status follow it.
--
-- Safe to run twice. No existing row changes: the new columns start empty.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  part_number text not null,
  name text not null,
  kind text not null default 'battery' check (kind in ('battery', 'inverter', 'gateway', 'panel', 'ev_charger', 'other')),
  nominal_kwh numeric check (nominal_kwh is null or nominal_kwh > 0),
  usable_kwh numeric check (usable_kwh is null or usable_kwh > 0),
  cec_listed boolean not null default false,
  cec_checked_on date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists products_brand_part_key on public.products (lower(brand), lower(part_number));
create index if not exists products_created_by_idx on public.products (created_by);

alter table public.products enable row level security;

drop policy if exists "Staff read products" on public.products;
create policy "Staff read products" on public.products
  for select to authenticated using (true);

drop policy if exists "Admin adds products" on public.products;
create policy "Admin adds products" on public.products
  for insert to authenticated with check ((select is_admin()));

drop policy if exists "Admin changes products" on public.products;
create policy "Admin changes products" on public.products
  for update to authenticated using ((select is_admin())) with check ((select is_admin()));

drop policy if exists "Admin removes products" on public.products;
create policy "Admin removes products" on public.products
  for delete to authenticated using ((select is_admin()));

create table if not exists public.brand_points (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  side text not null check (side in ('pro', 'con')),
  point text not null,
  source text not null default 'experience' check (source in ('maker', 'experience')),
  source_note text,
  applies_when text[] not null default '{}',
  checked boolean not null default false,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists brand_points_checked_by_idx on public.brand_points (checked_by);
create index if not exists brand_points_created_by_idx on public.brand_points (created_by);

alter table public.brand_points enable row level security;

drop policy if exists "Staff read brand points" on public.brand_points;
create policy "Staff read brand points" on public.brand_points
  for select to authenticated using (true);

drop policy if exists "Admin adds brand points" on public.brand_points;
create policy "Admin adds brand points" on public.brand_points
  for insert to authenticated with check ((select is_admin()));

drop policy if exists "Admin changes brand points" on public.brand_points;
create policy "Admin changes brand points" on public.brand_points
  for update to authenticated using ((select is_admin())) with check ((select is_admin()));

drop policy if exists "Admin removes brand points" on public.brand_points;
create policy "Admin removes brand points" on public.brand_points
  for delete to authenticated using ((select is_admin()));

revoke all on public.products, public.brand_points from anon;

-- First fill of the brand points: the owner's own points (8 Dec 2026) and what the makers'
-- Australian documents say, as far as a web search could read them. Every one starts unchecked,
-- so none can reach a client until an Admin has read it and ticked it. Only when the table is
-- empty, so a second run adds nothing.
insert into public.brand_points (brand, side, point, source, source_note, applies_when, sort_order)
select v.brand, v.side, v.point, v.source, v.source_note, v.applies_when, v.sort_order
from (values
  ('Sigenergy', 'pro', 'Takes more solar: the panels can add up to twice the inverter''s size on single phase.', 'maker', 'SigenStor Australian brochure (DC to AC ratio up to 2). No three-phase figure found.', array['big_solar']::text[], 10),
  ('Sigenergy', 'pro', 'Five layers of protection in every battery pack, and each pack has its own fire suppression.', 'maker', 'SigenStor Australian brochure.', '{}'::text[], 20),
  ('Sigenergy', 'pro', 'With the Gateway, the backed-up circuits can draw up to 63 A while the grid is on, whatever the inverter size.', 'experience', 'Owner, 8 Dec 2026. Without the grid it is limited to the inverter. Confirm the amps on the Gateway datasheet.', array['backup']::text[], 30),
  ('Sigenergy', 'pro', 'Starts itself up again after a full shutdown in a blackout (black start), from solar or the battery.', 'maker', 'SigenStor Australian brochure: multi-source black start.', array['backup', 'off_grid']::text[], 40),
  ('Sigenergy', 'pro', 'Keeps the house running through a fault in the system (bypass).', 'experience', 'Owner, 8 Dec 2026. No maker document found yet.', array['backup']::text[], 50),
  ('Sigenergy', 'pro', 'Has a generator input.', 'maker', 'Listed by Sigenergy. SolarQuotes doubted how well it works: confirm before promising it on a job.', array['generator', 'off_grid']::text[], 60),
  ('Sigenergy', 'pro', 'Runs on the grid or fully off-grid (off-grid needs the Gateway).', 'maker', 'SigenStor Australian brochure.', array['off_grid']::text[], 70),
  ('Sigenergy', 'pro', 'More battery modules, and more whole units, can be added later.', 'maker', 'Stackable modules. A Victorian off-grid job ran seven units in parallel (336 kWh).', array['expand']::text[], 80),
  ('Sigenergy', 'pro', 'Better Australian support.', 'experience', 'Owner, 8 Dec 2026.', '{}'::text[], 90),
  ('Sigenergy', 'pro', 'A DC fast charger for an EV can be added to the same stack (12 or 25 kW).', 'maker', 'SigenStor Australian brochure.', array['ev']::text[], 100),
  ('Sigenergy', 'con', 'Warranty throughput is lower on paper than Fox ESS (about 3.04 MWh for each usable kWh, against about 4.2).', 'maker', 'Warranty documents as found by web search, 8 Dec 2026. Confirm both figures.', '{}'::text[], 110),
  ('Fox ESS', 'pro', 'Higher warranty throughput on paper (about 19.66 MWh a module).', 'maker', 'EQ4800 warranty as found by web search, 8 Dec 2026. Confirm the figure.', '{}'::text[], 120),
  ('Fox ESS', 'pro', 'Up to 9 modules in one stack (41.93 kWh).', 'maker', 'EQ4800 Australian datasheet.', array['expand']::text[], 130),
  ('Fox ESS', 'pro', 'Rated IP65, so it can be installed outside.', 'maker', 'EQ4800 Australian datasheet.', '{}'::text[], 140),
  ('Fox ESS', 'con', 'One battery stack on an inverter: a second stack cannot be added.', 'experience', 'Owner, 8 Dec 2026. No maker document found either way.', array['expand']::text[], 150),
  ('Fox ESS', 'con', 'Cannot start itself up again after a full shutdown in a blackout (no black start).', 'experience', 'Owner, 8 Dec 2026. No maker document found either way.', array['backup', 'off_grid']::text[], 160),
  ('Fox ESS', 'con', 'The backed-up circuits only get what the inverter can carry (about 43 A on the 10 kW), even with the grid on.', 'experience', 'Owner, 8 Dec 2026. Confirm on the KH inverter datasheet.', array['backup']::text[], 170),
  ('Fox ESS', 'con', 'Australian support is not as strong as Sigenergy''s.', 'experience', 'Owner, 8 Dec 2026.', '{}'::text[], 180),
  ('Victron', 'pro', 'An inverter charger built to run with or without the grid: inverter, charger and UPS in one.', 'maker', 'MultiPlus-II Australian datasheet.', array['off_grid', 'backup']::text[], 190),
  ('Victron', 'pro', 'PowerAssist: the battery tops up a weak grid supply or a small generator.', 'maker', 'MultiPlus-II Australian datasheet. Confirm the generator set-up for the job.', array['generator', 'off_grid']::text[], 200),
  ('Victron', 'pro', 'Units can run in parallel and in three phase for more power.', 'maker', 'MultiPlus-II Australian datasheet.', array['three_phase', 'expand']::text[], 210),
  ('Victron', 'pro', 'Works with many battery brands, so the battery can be chosen to suit the job.', 'maker', 'Victron publishes a battery compatibility list: confirm the battery quoted is on it.', '{}'::text[], 220),
  ('Victron', 'pro', 'Remote monitoring through Victron''s VRM portal.', 'maker', 'Victron''s website.', '{}'::text[], 230),
  ('Victron', 'con', '5 year standard warranty on the inverter charger.', 'maker', 'Victron''s website. Warranty and support go through the wholesaler.', '{}'::text[], 240),
  ('Victron', 'con', 'Only the MultiPlus-II range is on the CEC approved list for a grid-connected job.', 'maker', 'A reseller''s statement, found by web search 8 Dec 2026. Check the CEC list before relying on it.', '{}'::text[], 250),
  ('Sungrow', 'pro', 'SBH battery: 20 to 40 kWh in one stack, and up to 4 stacks together (160 kWh).', 'maker', 'Sungrow SBH datasheet and SolarQuotes, found by web search 8 Dec 2026. Confirm on the datasheet.', array['expand']::text[], 260),
  ('Sungrow', 'pro', 'The SBH pairs with Sungrow''s three-phase hybrid inverters.', 'maker', 'Found by web search 8 Dec 2026. Confirm the inverter model on the SBH compatibility list.', array['three_phase']::text[], 270),
  ('Sungrow', 'pro', '10 year product warranty on the battery.', 'maker', 'Found by web search 8 Dec 2026. Confirm the capacity guarantee on the current SBH warranty.', '{}'::text[], 280)
) as v(brand, side, point, source, source_note, applies_when, sort_order)
where not exists (select 1 from public.brand_points);

alter table public.company_settings add column if not exists bstc_rules jsonb not null default
  '{"factors": [{"from": "2026-05-01", "to": "2026-12-31", "factor": 6.8}, {"from": "2027-01-01", "to": "2027-06-30", "factor": 5.7}],
    "tiers": [{"up_to": 14, "share": 1}, {"up_to": 28, "share": 0.6}, {"up_to": 50, "share": 0.15}]}'::jsonb;

alter table public.projects add column if not exists system_products jsonb;
alter table public.projects add column if not exists alternative_of uuid;
alter table public.projects add column if not exists option_label text;
alter table public.projects add column if not exists recommended_option_id uuid;
alter table public.projects add column if not exists option_advice jsonb;
alter table public.projects add column if not exists chosen_option_id uuid;
alter table public.projects add column if not exists chosen_option_at timestamptz;
-- when an alternative was put on the proposal: at once on a quote not yet sent, by a person's click on one the client already has
alter table public.projects add column if not exists option_ready_at timestamptz;
create index if not exists projects_alternative_of_idx on public.projects (alternative_of) where alternative_of is not null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_alternative_not_self') then
    alter table public.projects add constraint projects_alternative_not_self check (alternative_of is null or alternative_of <> id);
  end if;
end $$;

-- alternative_of and recommended_option_id are plain ids, not foreign keys: projects already has
-- one link to itself (source_quote_id) and a second would make every projects-to-projects embed
-- ambiguous. This trigger does what "on delete cascade" would: a deleted quote takes its
-- alternatives with it, so none is left pointing at nothing.
create or replace function public.projects_drop_alternatives()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  delete from projects where alternative_of = old.id;
  return old;
end;
$$;
revoke execute on function public.projects_drop_alternatives() from public, anon, authenticated;

drop trigger if exists projects_drop_alternatives on public.projects;
create trigger projects_drop_alternatives
  after delete on public.projects
  for each row execute function public.projects_drop_alternatives();

-- get_quote_by_token: as in 20261201010000_site_sun.sql, plus system_products, alternative_of and
-- option_label in the project's fields. Nothing else changes.
create or replace function public.get_quote_by_token(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'project', (
      (select jsonb_object_agg(e.key, e.value)
       from jsonb_each(to_jsonb(p)) e
       where e.key = any (array['id', 'name', 'client_name', 'client_address', 'status', 'quote_token', 'quote_number', 'job_number',
         'terms_text', 'cover_photos', 'reference_photos', 'created_at', 'sent_at', 'sow_text', 'proposal_subtitle', 'deposit_percent',
         'pylon_link', 'proposal_template', 'estimate_disclaimer_text', 'approved_at', 'approval_method', 'approval_note',
         'accepted_signed_by_name', 'accepted_signature_data_url', 'declined_at', 'valid_until', 'expired', 'show_investment_breakdown',
         'stc_quantity', 'stc_total', 'bstc_quantity', 'bstc_total', 'stc_system_kw', 'stc_zone_rating', 'show_roi', 'battery_kwh', 'site_sun',
         'system_products', 'alternative_of', 'option_label']))
      || jsonb_build_object(
        'client_office_address', (select cl.address from clients cl where cl.id = p.client_id),
        'bill_reading', case when p.bill_reading is null then null else (
          select jsonb_object_agg(e.key, e.value) from jsonb_each(p.bill_reading) e
          where e.key = any (array['retailer', 'billing_days', 'bill_total', 'total_kwh', 'daily_average_kwh', 'peak_kwh', 'off_peak_kwh',
            'shoulder_kwh', 'controlled_load_kwh', 'solar_export_kwh', 'solar_soak_kwh', 'feed_in_c_per_kwh', 'usage_rate_c_per_kwh',
            'usage_rates', 'supply_charge_c_per_day', 'tariff_type', 'tou_hours', 'tou_other', 'tou_schedule',
            'usage_discount_percent', 'bill_discount_percent', 'fixed_credits_total', 'other_charges_total'])) end,
        'pylon_data', case when p.pylon_data is null then null else jsonb_build_object(
          'module_types', p.pylon_data -> 'module_types',
          'inverter_types', p.pylon_data -> 'inverter_types',
          'storage_types', p.pylon_data -> 'storage_types',
          'summary', jsonb_build_object('dc_output_kw', p.pylon_data -> 'summary' -> 'dc_output_kw')) end,
        'roi_inputs', case when p.roi_inputs is null then null else (
          select jsonb_object_agg(e.key, case
            -- an override goes out as its switch and its figures only: the reason and who set it stay with staff
            when e.key = 'overrides' then (
              select coalesce(jsonb_object_agg(o.key, jsonb_build_object('on', o.value -> 'on', 'values', o.value -> 'values')), '{}'::jsonb)
              from jsonb_each(case when jsonb_typeof(e.value) = 'object' then e.value else '{}'::jsonb end) o
              where jsonb_typeof(o.value) = 'object')
            else e.value end)
          from jsonb_each(p.roi_inputs) e
          where e.key = any (array['solar_price', 'battery_price', 'current', 'alt', 'plan_options',
            'export', 'grid_charge', 'bill_gst', 'assumptions', 'overrides'])) end
      )
    ),
    -- the pre-quote answers the savings estimate needs (never the whole set: it holds private notes)
    'roi_answers', jsonb_build_object(
      'existing_system', p.template_answers ->> 'existing_system',
      'existing_system_detail', p.template_answers ->> 'existing_system_detail',
      'existing_pv', p.template_answers ->> 'existing_pv',
      'with_battery', p.template_answers ->> 'with_battery',
      'battery_kwh_wanted', p.template_answers ->> 'battery_kwh_wanted',
      'export_limit', p.template_answers ->> 'export_limit'
    ),
    'client_type', coalesce((select cl.client_type from clients cl where cl.id = p.client_id), 'individual'),
    'client_office_address', (select cl.address from clients cl where cl.id = p.client_id),
    'prepared_by', (select pr.full_name from profiles pr where pr.id = p.created_by),
    'cost_centres', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'description', c.description,
          'sort_order', c.sort_order,
          'quoted_amount', c.quoted_amount,
          'stc_total', c.stc_total,
          'is_variation', (c.variation_entry_id is not null),
          'photo_groups', (
            select coalesce(jsonb_agg(
              jsonb_build_object('description', g.description, 'photos', g.photos)
              order by g.sort_order
            ), '[]'::jsonb)
            from cost_centre_photo_groups g
            where g.cost_centre_id = c.id
          ),
          'line_items', (
            select coalesce(jsonb_agg(
              jsonb_build_object('description', li.description, 'amount', li.amount, 'quantity', li.quantity, 'item_type', li.item_type)
              order by li.sort_order
            ), '[]'::jsonb)
            from (
              select cli.description as description,
                (case when cli.item_type = 'labour' then cli.quantity * cli.unit_cost
                      else cli.quantity * cli.unit_cost * (1 + coalesce(c.markup_percent, 45) / 100.0)
                 end) as amount,
                cli.quantity as quantity,
                cli.item_type as item_type,
                cli.sort_order as sort_order
              from cost_centre_line_items cli
              where cli.cost_centre_id = c.id and cli.prebuild_group_id is null

              union all

              select max(cli.prebuild_client_description) as description,
                sum(case when cli.item_type = 'labour' then cli.quantity * cli.unit_cost
                         else cli.quantity * cli.unit_cost * (1 + coalesce(c.markup_percent, 45) / 100.0)
                    end) as amount,
                (array_agg(cli.quantity / nullif(cli.prebuild_base_quantity, 0) order by cli.sort_order))[1] as quantity,
                null::text as item_type,
                min(cli.sort_order) as sort_order
              from cost_centre_line_items cli
              where cli.cost_centre_id = c.id and cli.prebuild_group_id is not null
              group by cli.prebuild_group_id
            ) li
          )
        ) order by c.sort_order
      ), '[]'::jsonb)
      from cost_centres c
      left join job_variation_entries ve on ve.id = c.variation_entry_id
      where c.project_id = p.id
        and (c.variation_entry_id is null or (ve.variation_type = 'fixed' and ve.approval_status = 'approved'))
    ),
    'payment_milestones', (
      select coalesce(jsonb_agg(
        jsonb_build_object('label', m.label, 'percent', m.percent)
        order by m.sort_order
      ), '[]'::jsonb)
      from payment_milestones m where m.project_id = p.id
    ),
    'schedule_of_rates', (
      case when p.proposal_template = 'quick_estimate' then (
        select coalesce(jsonb_agg(
          jsonb_build_object('name', t.name, 'sell_rate', round(t.sell_rate * greatest(_rate_factor(p.id), 1), 2))
          order by t.sort_order
        ), '[]'::jsonb)
        from billable_rate_tiers t
      ) else null end
    ),
    'rate_card_name', (select rc.name from rate_cards rc where rc.id = p.rate_card_id and rc.percent > 100),
    'agreement', (select jsonb_build_object('name', rc.name, 'percent_off', round(100 - rc.percent, 1)) from rate_cards rc where rc.id = p.rate_card_id and rc.percent < 100)
  ) into result
  from projects p
  where p.quote_token = p_token;

  return result::json;
end;
$$;

revoke execute on function public.get_quote_by_token(text) from public;
grant execute on function public.get_quote_by_token(text) to anon, authenticated;

-- The parts of a quote as one line of text (brand, part number and quantity of each, in order, exactly
-- as stored), to tell whether an alternative still has the parts it was copied with. Not the whole
-- snapshot: a CEC tick refreshed on one copy is not a different system. js/quote-option-pick.js
-- (pickPartsKey) builds the same text.
create or replace function public.quote_parts_key(p_parts jsonb)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(string_agg(coalesce(x ->> 'brand', '') || '|' || coalesce(x ->> 'part_number', '') || '|' || coalesce(x ->> 'qty', ''), ';' order by n), '')
  from jsonb_array_elements(case when jsonb_typeof(p_parts) = 'array' then p_parts else '[]'::jsonb end) with ordinality as t(x, n);
$$;
revoke execute on function public.quote_parts_key(jsonb) from public, anon, authenticated;
grant execute on function public.quote_parts_key(jsonb) to service_role;

-- Is this alternative on the client's proposal? Only once it has been put there (option_ready_at:
-- set when it is made on a quote not yet sent, and by a person's click on a quote the client already
-- has, so a half-changed one never shows), has a price, and is no longer a plain copy of its main
-- quote (it starts as one: same stages, parts and battery size).
-- js/quote-option-pick.js (optionOnProposal) has the same rule for the staff's strip.
create or replace function public.quote_option_on_proposal(p_option_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select o.status <> 'declined'
    and o.option_ready_at is not null
    and exists (select 1 from cost_centres c where c.project_id = o.id and c.quoted_amount > 0)
    and ((select coalesce(sum(c.quoted_amount), 0) from cost_centres c where c.project_id = o.id)
           is distinct from (select coalesce(sum(c.quoted_amount), 0) from cost_centres c where c.project_id = m.id)
      or quote_parts_key(o.system_products) is distinct from quote_parts_key(m.system_products)
      or coalesce(o.battery_kwh, 0) is distinct from coalesce(m.battery_kwh, 0))
  from projects o join projects m on m.id = o.alternative_of
  where o.id = p_option_id;
$$;
revoke execute on function public.quote_option_on_proposal(uuid) from public, anon, authenticated;
grant execute on function public.quote_option_on_proposal(uuid) to service_role;

-- Every open option of a quote's group for the client's proposal. The token is the quote's own
-- random token (the main quote's or an alternative's); it gives what the proposal already shows
-- for each option and nothing else. Once one option is approved the others are declined, so an
-- approved group comes back as that one option. An alternative follows its main quote: main_status
-- and main_expired (with its valid-until, sent and declined dates) say whether the quote is still
-- open, whichever option's link was opened. A quote that never had an alternative returns null, so
-- an ordinary proposal is not built a second time.
create or replace function public.get_quote_options(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_main uuid;
  v_rec uuid;
  v_key text;
  result jsonb;
begin
  if p_token is null or length(p_token) < 16 then return null; end if;
  select coalesce(q.alternative_of, q.id) into v_main from projects q where q.quote_token = p_token and q.job_number is null;
  if v_main is null or not exists (select 1 from projects o where o.alternative_of = v_main) then return null; end if;

  -- the options the client sees, as one line of text (each one's id, name and parts): the reasons
  -- are stored with the line they were checked against (js/quote-option-pick.js, optionsKey)
  select string_agg(o.id::text || '|' || coalesce(o.option_label, '') || '|' || quote_parts_key(o.system_products), '~' order by o.id)
    into v_key
  from projects o
  where (o.id = v_main or o.alternative_of = v_main) and o.job_number is null and o.status <> 'declined'
    and (o.id = v_main or quote_option_on_proposal(o.id));

  -- the option we recommend: the one marked, while the client can still see it, else the main quote
  select coalesce(
    (select r.id from projects r where r.id = m.recommended_option_id and r.alternative_of = m.id and quote_option_on_proposal(r.id)), m.id)
    into v_rec from projects m where m.id = v_main;

  select jsonb_build_object(
    'main_id', m.id,
    'main_status', m.status,
    'main_expired', coalesce(m.expired, false),
    'main_valid_until', m.valid_until,
    'main_sent_at', m.sent_at,
    'main_declined_at', m.declined_at,
    'recommended_id', v_rec,
    'options', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', o.id,
          'label', o.option_label,
          'is_main', (o.id = m.id),
          'quote', get_quote_by_token(o.quote_token)::jsonb)
        order by (o.id = m.id) desc, o.created_at), '[]'::jsonb)
      from projects o
      where (o.id = m.id or o.alternative_of = m.id) and o.job_number is null and o.status <> 'declined'
        -- an alternative with no price yet, or still a plain copy of the main quote, is not shown to the client
        and (o.id = m.id or quote_option_on_proposal(o.id))),
    -- the reasons show only once a person has reviewed them, and only while they are about the
    -- option recommended now and the options as they were when reviewed (move the mark, rename an
    -- option or change its parts and they come off by themselves)
    'advice', case when m.option_advice ->> 'reviewed_at' is null
        or (m.option_advice ->> 'recommended_id') is distinct from v_rec::text
        or (m.option_advice ->> 'options_key') is distinct from v_key then null else jsonb_build_object(
      'why', m.option_advice ->> 'why',
      'points', (
        select coalesce(jsonb_agg(jsonb_build_object('brand', bp.brand, 'side', bp.side, 'point', bp.point)
          order by lower(bp.brand), bp.side desc, bp.sort_order, bp.created_at), '[]'::jsonb)
        from brand_points bp
        where bp.checked
          and bp.id::text in (select jsonb_array_elements_text(
            case when jsonb_typeof(m.option_advice -> 'points_on') = 'array' then m.option_advice -> 'points_on' else '[]'::jsonb end)))
    ) end
  ) into result
  from projects m where m.id = v_main;

  return result::json;
end;
$$;

revoke execute on function public.get_quote_options(text) from public;
-- accept-quote (the server) also reads it, to check the client chose an option
grant execute on function public.get_quote_options(text) to anon, authenticated, service_role;

-- Holds a quote for one of its options, just before the job is made from it. Returns 'ok' when
-- this option now holds the quote (or the quote has no options), 'taken' when another option has
-- been accepted or holds it, 'declined' when the quote itself was declined, 'missing' when it is
-- not a quote. The main quote's row is locked while it decides, so two options accepted in the
-- same second cannot both get through. A hold counts for two minutes (the job is made within
-- seconds, and from then on "another option has a job" is what refuses), so an acceptance that
-- stopped before its job was made cannot block the other option for good. Only the server calls it.
create or replace function public.claim_quote_option(p_quote_id uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_main uuid;
  v_main_status text;
  v_held uuid;
  v_held_at timestamptz;
begin
  select coalesce(q.alternative_of, q.id) into v_main from projects q where q.id = p_quote_id and q.job_number is null;
  if v_main is null then return 'missing'; end if;
  if not exists (select 1 from projects o where o.alternative_of = v_main) then return 'ok'; end if;

  select m.status, m.chosen_option_id, m.chosen_option_at into v_main_status, v_held, v_held_at
  from projects m where m.id = v_main for update;
  if p_quote_id <> v_main and v_main_status = 'declined' then return 'declined'; end if;
  if exists (
    select 1 from projects o
    where (o.id = v_main or o.alternative_of = v_main) and o.id <> p_quote_id
      and (o.status = 'approved' or exists (select 1 from projects j where j.source_quote_id = o.id))
  ) then return 'taken'; end if;
  if v_held is not null and v_held <> p_quote_id and v_held_at > now() - interval '2 minutes' then return 'taken'; end if;

  update projects set chosen_option_id = p_quote_id, chosen_option_at = now() where id = v_main;
  return 'ok';
end;
$$;

revoke execute on function public.claim_quote_option(uuid) from public, anon, authenticated;
grant execute on function public.claim_quote_option(uuid) to service_role;

-- The lead a quote came from and who referred it sit on one quote (one quote per lead: the lead
-- reward, the link bonus, the lead's own status and the referrer's page all follow the lead to its
-- quote and on to the job). An alternative is made without them, so when an alternative is the
-- option accepted it takes them from the rest of the quote, once its job exists. Does nothing for
-- a quote with no options, or before the job is made. Safe to run again. Only the server calls it.
create or replace function public.quote_option_take_lead(p_quote_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_main uuid;
  v_from uuid;
  v_lead uuid;
  v_referrer uuid;
begin
  select coalesce(q.alternative_of, q.id) into v_main from projects q where q.id = p_quote_id and q.job_number is null;
  if v_main is null or not exists (select 1 from projects j where j.source_quote_id = p_quote_id) then return; end if;

  select o.id, o.lead_id, o.referrer_client_id into v_from, v_lead, v_referrer
  from projects o
  where (o.id = v_main or o.alternative_of = v_main) and o.id <> p_quote_id and o.job_number is null
    and (o.lead_id is not null or o.referrer_client_id is not null)
  order by (o.id = v_main) desc, o.created_at
  limit 1
  for update;
  if v_from is null then return; end if;

  update projects set lead_id = null, referrer_client_id = null where id = v_from;
  update projects set lead_id = coalesce(lead_id, v_lead), referrer_client_id = coalesce(referrer_client_id, v_referrer)
  where id = p_quote_id;
end;
$$;

revoke execute on function public.quote_option_take_lead(uuid) from public, anon, authenticated;
grant execute on function public.quote_option_take_lead(uuid) to service_role;

-- Once an option is approved: every other option of the quote is declined, and the approved
-- option becomes the quote itself (the others now hang off it), so the quotes list shows Q1047
-- as approved whichever option the client chose. Does nothing for a quote with no options or one
-- not yet approved. Safe to run again. Only the server calls it.
create or replace function public.settle_quote_options(p_quote_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_main uuid;
  v_label text;
begin
  select coalesce(q.alternative_of, q.id), q.option_label into v_main, v_label
  from projects q where q.id = p_quote_id and q.job_number is null and q.status = 'approved';
  if v_main is null then return; end if;

  update projects o set
    status = case when o.status = 'approved' then o.status else 'declined' end,
    pipeline_stage = 'archived',
    declined_at = case when o.status in ('approved', 'declined') then o.declined_at else now() end,
    decline_reason = case when o.status in ('approved', 'declined') then o.decline_reason
      else 'The client chose ' || coalesce('the "' || nullif(btrim(v_label), '') || '" option', 'another option') end,
    alternative_of = p_quote_id
  where (o.id = v_main or o.alternative_of = v_main) and o.id <> p_quote_id and o.job_number is null;

  update projects set alternative_of = null, chosen_option_id = p_quote_id, chosen_option_at = now() where id = p_quote_id;
  -- the lead follows the approved option (the job's own steps do this first; this is the backstop)
  perform quote_option_take_lead(p_quote_id);
end;
$$;

revoke execute on function public.settle_quote_options(uuid) from public, anon, authenticated;
grant execute on function public.settle_quote_options(uuid) to service_role;
