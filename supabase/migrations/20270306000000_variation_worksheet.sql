-- Item 192 (PR 2): the Variations worksheet keeps its prices, changes a quantity in place and takes line notes.
--   job_variation_pricing              the markup and the rates or costs typed on a schedule of rates (do and charge)
--                                      variation, saved with it so the tab and the invoice panel show the same figures.
--                                      Its own table, so Staff can never read a price: Admin, Finance and Sales read it,
--                                      and nothing writes to it from the browser
--   variation_set_pricing()            saves that markup and those figures: pricing roles, an open variation only
--   job_variation_materials.note       a note on a material line, office only. From here a logged in person changes only
--                                      the note on a row directly: a quantity goes through the function below, because a
--                                      plain update never moved Stock
--   variation_material_set_quantity()  changes one row's quantity and moves the Warehouse count by the difference, all or nothing
--   get_variation_by_token()           a quoted price line may now carry a note (office only): the client's page and PDF
--                                      never get it (_variation_lines_for_client takes it off every line)
-- Safe to run twice.

-- 1. The saved prices of a schedule of rates variation ------------------------------------------------

create table if not exists public.job_variation_pricing (
  variation_id uuid primary key references public.job_variation_entries(id) on delete cascade,
  markup_percent numeric check (markup_percent is null or (markup_percent >= 0 and markup_percent <= 1000)),
  overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.job_variation_pricing is 'Item 192: the markup and the rates or costs typed on a schedule of rates variation. Pricing roles read it; variation_set_pricing() and the server write it.';
comment on column public.job_variation_pricing.markup_percent is 'The markup on this variation''s materials. Null means the company default.';
comment on column public.job_variation_pricing.overrides is 'The rate or cost each typed for a line, by the line key _shared/variation-lines.js gives it: staff:<profile id>, staff:unknown, legacy, mat:<job_variation_materials id>.';
create index if not exists idx_job_variation_pricing_updated_by on public.job_variation_pricing (updated_by);

alter table public.job_variation_pricing enable row level security;
drop policy if exists "Active staff only" on public.job_variation_pricing;
create policy "Active staff only" on public.job_variation_pricing as restrictive for all to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
drop policy if exists "Pricing roles read variation pricing" on public.job_variation_pricing;
create policy "Pricing roles read variation pricing" on public.job_variation_pricing for select to authenticated
  using ((select public.is_pricing_role()));
-- no insert, update or delete rule, and no right to either: the function below and the server are the only writers
revoke all on public.job_variation_pricing from anon, authenticated;
grant select on public.job_variation_pricing to authenticated;

-- p_patch holds only what was typed, so two people on one variation never save over each other:
--   {"markup": 30}                      the markup on its materials (null: the company default again)
--   {"overrides": {"<line key>": 95}}   a rate or cost for a line (null takes it off)
-- A key left out stays as it is. A prebuild's components are priced on the Prebuilds page, not here.
-- (The first cut of this function took the markup on every call; it only ever ran on the test site.)
drop function if exists public.variation_set_pricing(uuid, numeric, jsonb);
create or replace function public.variation_set_pricing(p_variation_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e job_variation_entries;
  v_overrides jsonb;
  v_markup numeric;
  v_key text;
  v_val jsonb;
  v_num numeric;
  v_all jsonb;
begin
  if auth.uid() is null or not coalesce(is_pricing_role(), false) then
    raise exception 'Only Admin, Finance or Sales can price a variation.';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'The prices were not sent in a form that can be saved.';
  end if;
  if p_patch ? 'markup' and jsonb_typeof(p_patch -> 'markup') not in ('number', 'null') then
    raise exception 'The markup must be a number.';
  end if;
  v_markup := (p_patch ->> 'markup')::numeric;
  -- written this way round so a value that is not a real number (NaN) is turned away too
  if v_markup is not null and not (v_markup >= 0 and v_markup <= 1000) then
    raise exception 'The markup must be between 0 and 1000 percent.';
  end if;
  v_overrides := case when jsonb_typeof(p_patch -> 'overrides') in ('null') or not p_patch ? 'overrides' then '{}'::jsonb else p_patch -> 'overrides' end;
  if jsonb_typeof(v_overrides) <> 'object' then
    raise exception 'The rates and costs were not sent in a form that can be saved.';
  end if;
  for v_key, v_val in select o.key, o.value from jsonb_each(v_overrides) o loop
    if v_key !~ '^(staff:([0-9a-f-]{36}|unknown)|legacy|mat:[0-9a-f-]{36})$' then
      raise exception 'A rate or cost was sent for a line that cannot carry one.';
    end if;
    if jsonb_typeof(v_val) = 'null' then continue; end if;
    if jsonb_typeof(v_val) <> 'number' then
      raise exception 'A rate or cost must be a number.';
    end if;
    v_num := (v_val #>> '{}')::numeric;
    if v_num < 0 or v_num > 9999999 then
      raise exception 'A rate or cost must be between 0 and 9,999,999.';
    end if;
  end loop;

  -- One save at a time on a variation: a second one waits here, then reads what the first saved.
  select * into e from job_variation_entries where id = p_variation_id for no key update;
  if e.id is null then raise exception 'Variation not found.'; end if;
  if e.variation_type <> 'do_and_charge' then
    raise exception 'A quoted price variation is priced on its own lines, not here.';
  end if;
  if e.status <> 'to_bill' then
    raise exception 'This variation is no longer open, so its prices cannot change.';
  end if;
  if e.cost_centre_id is not null and exists (select 1 from cost_centres c where c.id = e.cost_centre_id and c.quoted_amount <> 0) then
    raise exception 'This variation has already been priced for an invoice, so its prices cannot change here.';
  end if;

  v_all := jsonb_strip_nulls(coalesce((select pr.overrides from job_variation_pricing pr where pr.variation_id = e.id), '{}'::jsonb) || v_overrides);
  if (select count(*) from jsonb_object_keys(v_all)) > 500 then
    raise exception 'Too many rates and costs are saved on this variation.';
  end if;
  insert into job_variation_pricing (variation_id, markup_percent, overrides, updated_by, updated_at)
  values (e.id, v_markup, v_all, auth.uid(), now())
  on conflict (variation_id) do update
    set markup_percent = case when p_patch ? 'markup' then excluded.markup_percent else job_variation_pricing.markup_percent end,
        overrides = excluded.overrides, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end $$;
revoke execute on function public.variation_set_pricing(uuid, jsonb) from public, anon;
grant execute on function public.variation_set_pricing(uuid, jsonb) to authenticated;

-- 2. A note on a material line, and the quantity changed in one step ------------------------------------

alter table public.job_variation_materials add column if not exists note text;
comment on column public.job_variation_materials.note is 'Item 192: a note on this line, office only (never shown to the client).';
-- Until now the update rule let a browser change the quantity on a row without the Warehouse count moving.
-- A logged in person now changes the note only; the row's own rules (who, and on which rows) stay as they are.
revoke update on public.job_variation_materials from authenticated;
grant update (note) on public.job_variation_materials to authenticated;

create or replace function public.variation_material_set_quantity(p_id uuid, p_quantity numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r job_variation_materials;
  e job_variation_entries;
  v_diff numeric;
  v_have numeric;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if p_quantity is null or p_quantity = 0 then
    raise exception 'Enter the quantity. To take it off, remove the row.';
  end if;
  -- written this way round so a value that is not a real number (NaN, Infinity) is turned away too:
  -- one of those would wreck the Warehouse count
  if not (abs(p_quantity) <= 1000000) then
    raise exception 'Enter a quantity up to 1,000,000.';
  end if;

  -- Locks go on in the order variation_material_add takes them: the Stock item, the variation, its row,
  -- then the count. The first read takes no lock (it only says what to lock); the row is read again once
  -- everything is held. The variation gets the lock an update takes: one change here at a time, and a
  -- delete of the variation waits, but not someone adding hours or materials. Two things it does not
  -- stop (backlog item 233): removing a row of the same Stock item at the same moment takes its locks the
  -- other way round, so the database may turn one of the two away to try again (nothing half done); and
  -- an invoice being made for this variation at the same moment reads its lines without waiting here.
  select * into r from job_variation_materials where id = p_id;
  if r.id is null then raise exception 'That material has already been removed.'; end if;
  if r.kind = 'material' and r.stock_deducted and r.material_id is not null then
    -- one change to a Stock item's count at a time, as variation_material_add
    perform 1 from materials where id = r.material_id for update;
  end if;
  select * into e from job_variation_entries where id = r.variation_id for no key update;
  select * into r from job_variation_materials where id = p_id for update;
  if r.id is null or e.id is null or r.variation_id <> e.id then raise exception 'That material has already been removed.'; end if;

  if r.kind = 'discount' then raise exception 'A discount has no quantity.'; end if;
  if r.quantity > 0 and p_quantity < 0 then
    raise exception 'A charge cannot become a credit. Remove it and add a credit instead.';
  end if;
  if r.quantity < 0 and p_quantity > 0 then
    raise exception 'A credit cannot become a charge. Remove it and add the item instead.';
  end if;
  -- a credit line and an Other item carry money typed by the office, as in variation_material_delete
  if (r.quantity < 0 or r.kind = 'other') and not coalesce(is_pricing_role(), false) then
    raise exception 'Only Admin, Finance or Sales can change this line.';
  end if;
  -- and a row is its own adder's to change, as it is theirs to remove (the office can change any)
  if not coalesce(is_pricing_role(), false) and not coalesce(r.created_by = auth.uid(), false) then
    raise exception 'Only the person who added this, or the office, can change it.';
  end if;
  -- for everyone, pricing roles too: once it is billed its materials are already costed to the job
  if e.status <> 'to_bill' or coalesce(e.variation_type, '') = 'fixed' then
    raise exception 'This variation is no longer open, so its quantities cannot change.';
  end if;
  if e.cost_centre_id is not null and exists (select 1 from cost_centres c where c.id = e.cost_centre_id and c.quoted_amount <> 0) then
    raise exception 'This variation has already been priced for an invoice, so its quantities cannot change here.';
  end if;

  v_diff := p_quantity - r.quantity;
  if v_diff = 0 then return; end if;

  -- Only a Stock item that came off the shelf moves the count (a credit, a prebuild and an Other item never did)
  if r.kind = 'material' and r.stock_deducted and r.material_id is not null then
    if v_diff > 0 then
      -- more used: off the shelf as variation_material_add takes it, the count never below 0
      select coalesce(sum(quantity), 0) into v_have from material_stock_by_location where material_id = r.material_id and location_type = 'warehouse';
      perform _stock_adjust(r.material_id, 'warehouse', null, -v_diff, true);
      if v_have < v_diff then
        perform _po_log('material', r.material_id, 'stock_count_corrected', format('Warehouse count set to 0: app had %s, %s more taken for a variation on %s', _po_qty(v_have), _po_qty(v_diff), _po_job_ref(e.project_id)));
      end if;
    else
      -- fewer used: back on the shelf as variation_material_delete puts it
      perform _stock_adjust(r.material_id, 'warehouse', null, -v_diff);
    end if;
  end if;

  update job_variation_materials set quantity = p_quantity where id = r.id;
end $$;
revoke execute on function public.variation_material_set_quantity(uuid, numeric) from public, anon;
grant execute on function public.variation_material_set_quantity(uuid, numeric) to authenticated;

-- 3. Line notes never reach the client ------------------------------------------------------------------

-- A variation's lines as the client may read them: every line as saved, in order, without its note.
create or replace function public._variation_lines_for_client(p_lines jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(l.elem) = 'object' then l.elem - 'note' else l.elem end order by l.ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_lines) = 'array' then p_lines else '[]'::jsonb end) with ordinality as l(elem, ord);
$$;
-- only get_variation_by_token calls it
revoke execute on function public._variation_lines_for_client(jsonb) from public, anon, authenticated;

-- As it is live (20270119000000), with the two 'lines' it hands out passed through the function above.
create or replace function public.get_variation_by_token(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  ve job_variation_entries%rowtype;
  p projects%rowtype;
  src_token text;
  v_pct numeric;
begin
  -- a fixed-price one from its draft on; a do and charge one only once it has been put up for signing
  -- (variation-sign.js makes it a draft before it is emailed, or sends it straight to a device on site)
  select * into ve from job_variation_entries
  where variation_token = p_token
    and ((variation_type = 'fixed' and coalesce(approval_status, 'draft') in ('draft', 'sent', 'approved', 'declined'))
      or (variation_type = 'do_and_charge' and approval_status in ('draft', 'sent', 'approved', 'declined')));
  if not found then
    return null;
  end if;
  select * into p from projects where id = ve.project_id;
  select coalesce((select s.quote_token from projects s where s.id = p.source_quote_id), p.quote_token) into src_token;
  select rc.percent into v_pct from rate_cards rc where rc.id = p.rate_card_id;

  return jsonb_build_object(
    'variation', jsonb_build_object(
      'id', ve.id, 'number', ve.variation_number, 'description', ve.description, 'reason', ve.reason,
      'type', ve.variation_type, 'on_site', ve.on_site_by is not null,
      'lines', _variation_lines_for_client(ve.fixed_lines), 'approval_status', ve.approval_status, 'sent_at', ve.sent_at,
      'approved_at', ve.approved_at, 'signed_by_name', ve.signed_by_name,
      'signature_data_url', case when ve.approval_status = 'approved' then ve.signature_data_url else null end,
      'approval_method', ve.approval_method, 'approval_note', ve.approval_note,
      'declined_at', ve.declined_at, 'decline_reason', ve.decline_reason,
      'valid_until', ve.valid_until, 'expired', ve.expired,
      'job_number', p.job_number, 'job_name', p.name, 'client_name', p.client_name
    ),
    'quote', get_quote_by_token(src_token)::jsonb,
    -- the rates a do and charge variation is charged at: the job's level when it is over 100%, as quotes show it
    'rates', case when ve.variation_type = 'do_and_charge' then (
      select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'sell_rate', round(t.sell_rate * greatest(coalesce(v_pct, 100), 100) / 100, 2)) order by t.sort_order), '[]'::jsonb)
      from billable_rate_tiers t) else null end,
    'rates_reviewed_on', (select s.rates_reviewed_on from company_settings s where s.id = 1),
    'other_variations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'number', o.variation_number, 'description', o.description, 'reason', o.reason,
        'lines', _variation_lines_for_client(o.fixed_lines), 'approved_at', o.approved_at
      ) order by o.variation_number), '[]'::jsonb)
      from job_variation_entries o
      where o.project_id = ve.project_id and o.variation_type = 'fixed' and o.approval_status = 'approved' and o.id <> ve.id
    )
  );
end;
$$;
-- public by its token on purpose (the client's page), as it is live
revoke execute on function public.get_variation_by_token(uuid) from public;
grant execute on function public.get_variation_by_token(uuid) to anon, authenticated;
