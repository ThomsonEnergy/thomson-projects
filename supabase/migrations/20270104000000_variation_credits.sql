-- Item 136 (9 Dec 2026): credits and discounts on variations.
--   1  job_variation_materials: a quantity may be below zero (a credit line: money only, no stock
--      moves), kind gains 'discount' (dollars in other_unit_cost, or a percent of the variation's
--      total in discount_percent; never marked up).
--   2  only pricing roles may write a discount row or a credit line (staff still add Stock and
--      prebuilds at a quantity above zero).
--   3  variation_material_add: a minus quantity is a credit (pricing roles) and leaves the Warehouse
--      count alone.
--   4  job_material_costs: a credit line does not lower what the job's materials cost.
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
-- a credit line never took anything off the shelf, so removing it must never put anything back
alter table public.job_variation_materials drop constraint if exists job_variation_materials_credit_stock_check;
alter table public.job_variation_materials add constraint job_variation_materials_credit_stock_check check (quantity > 0 or not stock_deducted);

-- Staff who are not a pricing role add and remove Stock and prebuild rows only, at a quantity above
-- zero: an 'other' item (it carries a cost), a discount and a credit line are for Admin, Finance and Sales.
alter policy "variation materials insertable" on public.job_variation_materials
  with check ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and quantity > 0 and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')));
alter policy "variation materials editable" on public.job_variation_materials
  using ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and quantity > 0 and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')))
  with check ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and quantity > 0 and exists (
    select 1 from job_variation_entries e where e.id = job_variation_materials.variation_id and e.status = 'to_bill')));
alter policy "variation materials deletable" on public.job_variation_materials
  using ((select is_pricing_role()) or (created_by = (select auth.uid()) and kind in ('material', 'prebuild') and quantity > 0 and exists (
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
  if p_quantity < 0 and not coalesce(is_pricing_role(), false) then raise exception 'Only Admin, Finance or Sales can add a credit.'; end if;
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

-- job_material_costs as in migration 20261226000000, with one change: a variation's credit lines
-- (quantity below zero) are left out.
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
       and vm.quantity > 0 -- a credit line is money only: nothing went back on the shelf, so the job's cost stays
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
