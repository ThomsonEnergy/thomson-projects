-- Item 136 (9 Dec 2026): credits and discounts on variations.
--   1  job_variation_materials: a quantity may be below zero (a credit line: money only, no stock
--      moves), kind gains 'discount' (dollars in other_unit_cost, or a percent of the variation's
--      total in discount_percent; never marked up).
--   2  only pricing roles may write a discount row (staff still add Stock and prebuilds).
--   3  variation_material_add: a minus quantity is a credit and leaves the Warehouse count alone.
-- Safe to run twice.

alter table public.job_variation_materials drop constraint if exists job_variation_materials_quantity_check;
alter table public.job_variation_materials add constraint job_variation_materials_quantity_check check (quantity <> 0);
alter table public.job_variation_materials drop constraint if exists job_variation_materials_kind_check;
alter table public.job_variation_materials add constraint job_variation_materials_kind_check
  check (kind in ('material', 'prebuild', 'other', 'discount'));
alter table public.job_variation_materials add column if not exists discount_percent numeric;
alter table public.job_variation_materials drop constraint if exists job_variation_materials_discount_check;
alter table public.job_variation_materials add constraint job_variation_materials_discount_check
  check (case when kind = 'discount'
              then (discount_percent is not null and discount_percent > 0 and discount_percent <= 100 and other_unit_cost is null)
                or (discount_percent is null and other_unit_cost is not null and other_unit_cost > 0)
              else discount_percent is null end);

-- Staff who are not a pricing role add and remove Stock and prebuild rows only: an 'other' item
-- (it carries a cost) and a discount are for Admin, Finance and Sales.
alter policy "variation materials insertable" on public.job_variation_materials
  with check ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')));
alter policy "variation materials editable" on public.job_variation_materials
  using ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')))
  with check ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')));
alter policy "variation materials deletable" on public.job_variation_materials
  using ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')));

create or replace function public.variation_material_add(p_variation_id uuid, p_kind text, p_material_id uuid, p_prebuild_id uuid, p_description text, p_quantity numeric)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_id uuid;
  v_have numeric;
  v_takes_stock boolean;
  m materials;
  e job_variation_entries;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if p_kind not in ('material', 'prebuild') then raise exception 'Pick a Stock item or a prebuild.'; end if;
  if p_quantity is null or p_quantity = 0 then raise exception 'Enter the quantity.'; end if;
  select * into e from job_variation_entries where id = p_variation_id;
  if e.id is null then raise exception 'Variation not found.'; end if;
  v_project := e.project_id;
  if not coalesce(is_pricing_role() or (e.status = 'to_bill' and coalesce(e.variation_type, '') <> 'fixed'), false) then
    raise exception 'This variation is no longer open. Ask Admin, Finance or Sales to add to it.';
  end if;
  if p_kind = 'material' then
    select * into m from materials where id = p_material_id for update;
    if not found then raise exception 'Stock item not found.'; end if;
  end if;
  -- a credit (a minus quantity) is money only: nothing comes off or goes onto the shelf
  v_takes_stock := p_kind = 'material' and p_quantity > 0;
  insert into job_variation_materials (variation_id, project_id, kind, material_id, prebuild_id, description, quantity, created_by, stock_deducted)
  values (p_variation_id, v_project, p_kind, case when p_kind = 'material' then p_material_id end, case when p_kind = 'prebuild' then p_prebuild_id end,
          coalesce(nullif(trim(p_description), ''), m.name, 'Item'), p_quantity, auth.uid(), v_takes_stock)
  returning id into v_id;
  if v_takes_stock then
    select coalesce(sum(quantity), 0) into v_have from material_stock_by_location where material_id = m.id and location_type = 'warehouse';
    perform _stock_adjust(m.id, 'warehouse', null, -p_quantity, true);
    if v_have < p_quantity then
      perform _po_log('material', m.id, 'stock_count_corrected', format('Warehouse count set to 0: app had %s, %s taken for a variation on %s', _po_qty(v_have), _po_qty(p_quantity), _po_job_ref(v_project)));
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.variation_material_add(uuid, text, uuid, uuid, text, numeric) from public, anon;
grant execute on function public.variation_material_add(uuid, text, uuid, uuid, text, numeric) to authenticated;
